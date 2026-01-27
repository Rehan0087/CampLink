const express = require('express');

const { dbAllL, dbGetL, dbRun, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');
const { setActivityTags } = require('../services/lookups');
const { createInAppNotification } = require('../services/notifications');
const {
  DAYS,
  listForResponse,
  normalizeSkillLevel,
  safeTimeZone
} = require('../shared');

const router = express.Router();

const parseOptionalBoolean = (value, fallback = false) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  return fallback;
};

const safeJsonArray = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const parsePositiveInt = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const i = Math.trunc(n);
  if (i <= 0) return null;
  return i;
};

const requireOrganizerOrAdmin = async (activityId, req) => {
  // Authorization helper: load activity row and ensure requester is organizer or admin.
  // Params: (1) activity_id.
  const activity = await dbGetL('routes.activities.requireOrganizerOrAdmin.selectActivity', `SELECT id, title, organizer_id, capacity, cancelled_at FROM activities WHERE id = ?`, [
    activityId
  ]);
  if (!activity) {
    const err = new Error('Activity not found');
    err.status = 404;
    throw err;
  }
  if (req.user.id !== activity.organizer_id && req.user.role !== 'admin') {
    const err = new Error('Only the activity creator or admin can manage this activity');
    err.status = 403;
    throw err;
  }
  return activity;
};

router.get('/activities', async (req, res) => {
  try {
    // List all non-cancelled activities with tags (CSV) and accepted participant_count.
    const rows = await dbAllL('routes.activities.list', `
            SELECT a.*,
                   COALESCE(tags.tags, '') as tags,
                   COALESCE(pc.participant_count, 0) as participant_count
            FROM activities a
            LEFT JOIN (
                SELECT at.activity_id, group_concat(t.name, ',') as tags
                FROM activity_tags at
                JOIN tags t ON t.id = at.tag_id
                GROUP BY at.activity_id
            ) tags ON tags.activity_id = a.id
            LEFT JOIN (
                SELECT activity_id, COUNT(*) as participant_count
                FROM participants
                WHERE status = 'accepted'
                GROUP BY activity_id
            ) pc ON pc.activity_id = a.id
            WHERE a.cancelled_at IS NULL
            ORDER BY a.start_time ASC
        `);
    res.json(rows.map((a) => ({ ...a, tags: listForResponse(a.tags) })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/activities', authenticate, async (req, res) => {
  // Only student or admin can create
  if (req.user.role !== 'student' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied' });
  }

  const { title, description, location, start_time, end_time, capacity, tags, platform, language, timezone, skill_level, department,
    type, objective, targetAudience, days, budget, safetyMeasures, outcomes, transportMode, accommodationDetails, gameName, prizes } = req.body;
  try {
    const tz = timezone ? safeTimeZone(timezone) : null;
    const lang = typeof language === 'string' && language.trim() ? language.trim() : null;
    const plat = typeof platform === 'string' && platform.trim() ? platform.trim() : null;
    const dept = typeof department === 'string' && department.trim() ? department.trim() : null;
    const skill = normalizeSkillLevel(skill_level);

    const normalizedType = type === 'tour' ? 'tour' : 'standard';
    const isTour = normalizedType === 'tour';

    const tourDays = isTour ? safeJsonArray(days) : [];
    const tourBudget = isTour ? safeJsonArray(budget) : [];
    const prizeList = safeJsonArray(prizes);

    // Transaction: create activity + related normalized rows (tags, prizes, tour details, esports).
    await dbRun('BEGIN');
    try {
      // Insert new activity.
      // Params: title, description, location, start_time, end_time, organizer_id, capacity,
      //         platform|null, language|null, timezone|null, skill_level|null, department|null, type.
      const insert = await dbRunL(
        'routes.activities.create.insertActivity',
        `INSERT INTO activities (title, description, location, start_time, end_time, organizer_id, capacity, platform, language, timezone, skill_level, department, type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          title,
          description,
          location,
          start_time,
          end_time,
          req.user.id,
          capacity,
          plat,
          lang,
          tz,
          skill,
          dept,
          normalizedType
        ]
      );

      const activityId = insert.lastID;

      await setActivityTags(activityId, tags);

      if (prizeList.length > 0) {
        try {
          for (let i = 0; i < prizeList.length; i++) {
            const p = prizeList[i];
            const title = String(p?.title ?? '').trim();
            if (!title) continue;
            const type = String(p?.type ?? '').trim().toLowerCase() === 'prize' ? 'prize' : 'trophy';
            const rank = Number.isInteger(Number(p?.rank)) && Number(p.rank) > 0 ? Math.trunc(Number(p.rank)) : i + 1;
            const description = typeof p?.description === 'string' && p.description.trim() ? p.description.trim() : null;
            const currency = typeof p?.currency === 'string' && p.currency.trim() ? p.currency.trim() : null;
            const rawValue = p?.value;
            const value = rawValue === null || rawValue === undefined || rawValue === '' ? null : Number.parseFloat(rawValue);
            // Insert prize/trophy row for this activity.
            await dbRunL(
              'routes.activities.create.insertPrize',
              `INSERT INTO activity_prizes (activity_id, rank, type, title, description, value, currency)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [activityId, rank, type, title, description, Number.isFinite(value) ? value : null, currency]
            );
          }
        } catch (err) {
          if (!String(err?.message || '').includes('no such table')) throw err;
        }
      }

      if (isTour) {
        try {
          // Insert tour metadata for an activity of type 'tour'.
          await dbRunL(
            'routes.activities.create.insertTourDetails',
            `INSERT OR IGNORE INTO activity_tours
               (activity_id, objective, target_audience, safety_measures, outcomes, transport_mode, accommodation_details)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [activityId, objective ?? null, targetAudience ?? null, safetyMeasures ?? null, outcomes ?? null, transportMode ?? null, accommodationDetails ?? null]
          );

          for (let i = 0; i < tourDays.length; i++) {
            const d = tourDays[i];
            const dayNumber = Number.isFinite(Number(d?.day)) ? Math.trunc(Number(d.day)) : i + 1;
            const activitiesText = String(d?.activities ?? '').trim();
            if (!Number.isInteger(dayNumber) || dayNumber <= 0) continue;
            if (!activitiesText) continue;
            // Insert tour day itinerary line.
            await dbRunL(
              'routes.activities.create.insertTourDay',
              `INSERT OR IGNORE INTO activity_tour_days (activity_id, day_number, activities) VALUES (?, ?, ?)`,
              [activityId, dayNumber, activitiesText]
            );
          }

          for (let i = 0; i < tourBudget.length; i++) {
            const b = tourBudget[i];
            const item = String(b?.item ?? '').trim();
            if (!item) continue;
            const costRaw = b?.cost;
            const cost = costRaw === null || costRaw === undefined || costRaw === '' ? null : Number.parseFloat(costRaw);
            // Insert tour budget item.
            await dbRunL(
              'routes.activities.create.insertTourBudgetItem',
              `INSERT OR IGNORE INTO activity_tour_budget_items (activity_id, sort_order, item, cost) VALUES (?, ?, ?, ?)`,
              [activityId, i, item, Number.isFinite(cost) ? cost : null]
            );
          }
        } catch (err) {
          if (!String(err?.message || '').includes('no such table')) throw err;
        }
      }

      if (typeof gameName === 'string' && gameName.trim()) {
        try {
          // Upsert esports metadata for this activity.
          await dbRunL('routes.activities.create.upsertEsports', `INSERT OR REPLACE INTO activity_esports (activity_id, game_name) VALUES (?, ?)`, [
            activityId,
            gameName.trim()
          ]);
        } catch (err) {
          if (!String(err?.message || '').includes('no such table')) throw err;
        }
      }

      // Commit the creation transaction.
      await dbRun('COMMIT');
      res.status(201).json({ message: 'Activity created' });
    } catch (err) {
      // Roll back partial inserts on any failure.
      try { await dbRun('ROLLBACK'); } catch { /* ignore */ }
      throw err;
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/activities/:id', async (req, res) => {
  try {
    // Fetch activity by id with tags (CSV) and accepted participant_count.
    // Params: (1) activity_id for tags subquery, (2) activity_id for participant_count subquery, (3) activity_id for main WHERE.
    const activity = await dbGetL(
      'routes.activities.getById.selectActivity',
      `
            SELECT a.*,
                   COALESCE(tags.tags, '') as tags,
                   COALESCE(pc.participant_count, 0) as participant_count
            FROM activities a
            LEFT JOIN (
                SELECT at.activity_id, group_concat(t.name, ',') as tags
                FROM activity_tags at
                JOIN tags t ON t.id = at.tag_id
                WHERE at.activity_id = ?
                GROUP BY at.activity_id
            ) tags ON tags.activity_id = a.id
            LEFT JOIN (
                SELECT activity_id, COUNT(*) as participant_count
                FROM participants
                WHERE activity_id = ? AND status = 'accepted'
                GROUP BY activity_id
            ) pc ON pc.activity_id = a.id
            WHERE a.id = ?
      `,
      [req.params.id, req.params.id, req.params.id]
    );
    if (!activity) return res.status(404).json({ error: 'Not found' });
    const response = { ...activity, tags: listForResponse(activity.tags) };

    if (activity.type === 'tour') {
      try {
        // Fetch tour metadata + itinerary + budget for tour activities.
        // Params: (1) activity_id (reused for each query).
        const tour = await dbGetL(
          'routes.activities.getById.selectTourDetails',
          `SELECT objective, target_audience, safety_measures, outcomes, transport_mode, accommodation_details
           FROM activity_tours WHERE activity_id = ?`,
          [req.params.id]
        );
        // Fetch tour day list.
        const days = await dbAllL(
          'routes.activities.getById.selectTourDays',
          `SELECT day_number as day, activities FROM activity_tour_days WHERE activity_id = ? ORDER BY day_number ASC`,
          [req.params.id]
        );
        // Fetch tour budget items.
        const budget = await dbAllL(
          'routes.activities.getById.selectTourBudget',
          `SELECT item, cost FROM activity_tour_budget_items WHERE activity_id = ? ORDER BY sort_order ASC`,
          [req.params.id]
        );
        response.tour = {
          ...(tour || {}),
          days,
          budget
        };
      } catch (err) {
        if (!String(err?.message || '').includes('no such table')) throw err;
      }
    }

    try {
      // Fetch esports game name (if this activity has esports metadata).
      // Params: (1) activity_id.
      const esports = await dbGetL('routes.activities.getById.selectEsports', `SELECT game_name FROM activity_esports WHERE activity_id = ?`, [req.params.id]);
      if (esports?.game_name) response.game_name = esports.game_name;
    } catch (err) {
      if (!String(err?.message || '').includes('no such table')) throw err;
    }

    try {
      // Fetch prize/trophy list for this activity.
      // Params: (1) activity_id.
      const prizes = await dbAllL(
        'routes.activities.getById.selectPrizes',
        `SELECT rank, type, title, description, value, currency
         FROM activity_prizes
         WHERE activity_id = ?
         ORDER BY rank ASC, id ASC`,
        [req.params.id]
      );
      response.prizes = prizes;
    } catch (err) {
      if (!String(err?.message || '').includes('no such table')) throw err;
    }

    res.json(response);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Host controls: organizer (student) can manage their own activity (same as admin permissions)
router.put('/activities/:id', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });

  try {
    const activity = await requireOrganizerOrAdmin(activityId, req);
    if (activity.cancelled_at) return res.status(409).json({ error: 'Activity is cancelled' });

    const updates = [];
    const params = [];

    const setField = (key, sqlName, value) => {
      if (!(key in (req.body || {}))) return;
      updates.push(`${sqlName} = ?`);
      params.push(value);
    };

    const body = req.body || {};

    if ('capacity' in body) {
      const newCapacity = Number(body.capacity);
      if (!Number.isInteger(newCapacity) || newCapacity <= 0) return res.status(400).json({ error: 'Invalid capacity' });
      setField('capacity', 'capacity', newCapacity);
    }

    if ('title' in body) setField('title', 'title', body.title || null);
    if ('description' in body) setField('description', 'description', body.description || null);
    if ('location' in body) setField('location', 'location', body.location || null);
    if ('start_time' in body) setField('start_time', 'start_time', body.start_time || null);
    if ('end_time' in body) setField('end_time', 'end_time', body.end_time || null);
    if ('timezone' in body) setField('timezone', 'timezone', body.timezone ? safeTimeZone(body.timezone) : null);
    if ('language' in body) setField('language', 'language', typeof body.language === 'string' && body.language.trim() ? body.language.trim() : null);
    if ('platform' in body) setField('platform', 'platform', typeof body.platform === 'string' && body.platform.trim() ? body.platform.trim() : null);
    if ('skill_level' in body) setField('skill_level', 'skill_level', normalizeSkillLevel(body.skill_level));
    if ('department' in body) setField('department', 'department', typeof body.department === 'string' && body.department.trim() ? body.department.trim() : null);
    if ('auto_team_formation' in body) setField('auto_team_formation', 'auto_team_formation', parseOptionalBoolean(body.auto_team_formation, false) ? 1 : 0);

    const hasTags = Object.prototype.hasOwnProperty.call(body, 'tags');
    const hasPrizes = Object.prototype.hasOwnProperty.call(body, 'prizes');

    if (updates.length > 0) {
      // Apply partial updates to the activity row (host controls).
      // Params: ...fieldValues, activity_id.
      await dbRunL('routes.activities.update.updateFields', `UPDATE activities SET ${updates.join(', ')} WHERE id = ?`, [...params, activityId]);
    }
    if (hasTags) await setActivityTags(activityId, body.tags);

    if (hasPrizes) {
      const prizeList = safeJsonArray(body.prizes);
      try {
        // Replace prize rows (delete all then insert list).
        // Params: (1) activity_id.
        await dbRunL('routes.activities.update.deletePrizes', `DELETE FROM activity_prizes WHERE activity_id = ?`, [activityId]);
        for (let i = 0; i < prizeList.length; i++) {
          const p = prizeList[i];
          const title = String(p?.title ?? '').trim();
          if (!title) continue;
          const type = String(p?.type ?? '').trim().toLowerCase() === 'prize' ? 'prize' : 'trophy';
          const rank = Number.isInteger(Number(p?.rank)) && Number(p.rank) > 0 ? Math.trunc(Number(p.rank)) : i + 1;
          const description = typeof p?.description === 'string' && p.description.trim() ? p.description.trim() : null;
          const currency = typeof p?.currency === 'string' && p.currency.trim() ? p.currency.trim() : null;
          const rawValue = p?.value;
          const value = rawValue === null || rawValue === undefined || rawValue === '' ? null : Number.parseFloat(rawValue);
          // Insert prize/trophy row for this activity.
          await dbRunL(
            'routes.activities.update.insertPrize',
            `INSERT INTO activity_prizes (activity_id, rank, type, title, description, value, currency)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [activityId, rank, type, title, description, Number.isFinite(value) ? value : null, currency]
          );
        }
      } catch (err) {
        if (!String(err?.message || '').includes('no such table')) throw err;
      }
    }

    if ('capacity' in body) {
      // Count accepted participants to ensure new capacity doesn't go below already-accepted users.
      // Params: (1) activity_id.
      const accepted = await dbGetL('routes.activities.update.selectAcceptedCount', `SELECT COUNT(*) as count FROM participants WHERE activity_id = ? AND status = 'accepted'`, [
        activityId
      ]);
      const acceptedCount = accepted?.count || 0;
      const updatedCapacity = Number(body.capacity);
      if (updatedCapacity < acceptedCount) {
        // Revert capacity if it violates participant count.
        // Params: (1) previous_capacity, (2) activity_id.
        await dbRunL('routes.activities.update.revertCapacity', `UPDATE activities SET capacity = ? WHERE id = ?`, [activity.capacity, activityId]);
        return res.status(409).json({ error: `Capacity cannot be below accepted participants (${acceptedCount})` });
      }
    }

    // Return updated activity view (tags + participant_count) for UI refresh.
    // Params: (1) activity_id for tags subquery, (2) activity_id for participant_count subquery, (3) activity_id for WHERE.
    const updated = await dbGetL(
      'routes.activities.update.selectUpdated',
      `SELECT a.*,
              COALESCE(tags.tags, '') as tags,
              COALESCE(pc.participant_count, 0) as participant_count
       FROM activities a
       LEFT JOIN (
          SELECT at.activity_id, group_concat(t.name, ',') as tags
          FROM activity_tags at
          JOIN tags t ON t.id = at.tag_id
          WHERE at.activity_id = ?
          GROUP BY at.activity_id
       ) tags ON tags.activity_id = a.id
       LEFT JOIN (
          SELECT activity_id, COUNT(*) as participant_count
          FROM participants
          WHERE activity_id = ? AND status = 'accepted'
          GROUP BY activity_id
       ) pc ON pc.activity_id = a.id
       WHERE a.id = ?`,
      [activityId, activityId, activityId]
    );

    res.json({ ...updated, tags: listForResponse(updated.tags) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/activities/:id/cancel', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : null;

  try {
    const activity = await requireOrganizerOrAdmin(activityId, req);
    if (activity.cancelled_at) return res.status(409).json({ error: 'Activity already cancelled' });

    // Collect users to notify (any RSVP status except already cancelled).
    // Params: (1) activity_id.
    const participants = await dbAllL('routes.activities.cancel.selectParticipantsToNotify', `SELECT user_id FROM participants WHERE activity_id = ? AND status != 'cancelled'`, [
      activityId
    ]);

    // Mark the activity as cancelled (who + reason).
    // Params: cancelled_by_user_id, cancel_reason|null, activity_id.
    await dbRunL(
      'routes.activities.cancel.updateActivity',
      `UPDATE activities
       SET cancelled_at = CURRENT_TIMESTAMP, cancelled_by = ?, cancel_reason = ?
       WHERE id = ?`,
      [req.user.id, reason, activityId]
    );

    // Cancel all participant rows for the activity.
    // Params: (1) activity_id.
    await dbRunL('routes.activities.cancel.cancelParticipants', `UPDATE participants SET status = 'cancelled' WHERE activity_id = ? AND status != 'cancelled'`, [
      activityId
    ]);

    const msg = `Activity cancelled: "${activity.title}".${reason ? ` Reason: ${reason}` : ''}`;
    for (const p of participants) await createInAppNotification(p.user_id, msg);

    res.json({ message: 'Activity cancelled', notified_count: participants.length });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/activities/:id/capacity', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  const newCapacity = Number(req.body?.capacity);
  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
  if (!Number.isInteger(newCapacity) || newCapacity <= 0) return res.status(400).json({ error: 'Invalid capacity' });

  try {
    const activity = await requireOrganizerOrAdmin(activityId, req);
    if (activity.cancelled_at) return res.status(409).json({ error: 'Activity is cancelled' });

    // Count accepted participants (capacity cannot go below this).
    // Params: (1) activity_id.
    const accepted = await dbGetL(
      'routes.activities.setCapacity.selectAcceptedCount',
      `SELECT COUNT(*) as count FROM participants WHERE activity_id = ? AND status = 'accepted'`,
      [activityId]
    );
    const acceptedCount = accepted?.count || 0;
    if (newCapacity < acceptedCount) {
      return res.status(409).json({ error: `Capacity cannot be below accepted participants (${acceptedCount})` });
    }

    // Update activity capacity.
    // Params: (1) new_capacity, (2) activity_id.
    await dbRunL('routes.activities.setCapacity.updateCapacity', `UPDATE activities SET capacity = ? WHERE id = ?`, [newCapacity, activityId]);
    res.json({ message: 'Capacity updated', capacity: newCapacity });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/activities/:id/participants', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });

  try {
    const activity = await requireOrganizerOrAdmin(activityId, req);

    // List participants with user profile fields (host/admin view).
    // Params: (1) activity_id.
    const participants = await dbAllL(
      'routes.activities.participants.list',
      `SELECT p.user_id,
              CASE p.status WHEN 'waitlisted' THEN 'cancelled' ELSE p.status END as status,
              p.skill_level, p.attendance_status, p.attendance_marked_at, p.timestamp as rsvp_timestamp,
              u.name, u.email, u.university_id, u.department
       FROM participants p
       JOIN users u ON u.id = p.user_id
       WHERE p.activity_id = ?
       ORDER BY CASE (CASE p.status WHEN 'waitlisted' THEN 'cancelled' ELSE p.status END)
              WHEN 'accepted' THEN 0 ELSE 1 END, p.timestamp ASC`,
      [activityId]
    );

    res.json({ activity: { id: activity.id, title: activity.title, capacity: activity.capacity, cancelled_at: activity.cancelled_at }, participants });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/activities/:id/participants', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  const userId = Number(req.body?.user_id);
  const status = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
  const skillLevel = normalizeSkillLevel(req.body?.skill_level) || null;
  const attendanceStatus = typeof req.body?.attendance_status === 'string' ? req.body.attendance_status.trim().toLowerCase() : '';

  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user_id' });
  if (!['accepted', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  if (attendanceStatus && !['unknown', 'present', 'absent', 'excused'].includes(attendanceStatus)) {
    return res.status(400).json({ error: 'Invalid attendance_status' });
  }

  try {
    const activity = await requireOrganizerOrAdmin(activityId, req);
    if (activity.cancelled_at) return res.status(409).json({ error: 'Activity is cancelled' });

    // Validate user exists before adding/updating them in participants.
    // Params: (1) user_id.
    const user = await dbGetL('routes.activities.participants.upsert.selectUserExists', `SELECT id FROM users WHERE id = ?`, [userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Check if participant row already exists for this user/activity.
    // Params: (1) activity_id, (2) user_id.
    const existing = await dbGetL('routes.activities.participants.upsert.selectExistingParticipant', `SELECT id, status FROM participants WHERE activity_id = ? AND user_id = ?`, [
      activityId,
      userId
    ]);

    // Count accepted participants to enforce capacity.
    // Params: (1) activity_id.
    const acceptedRow = await dbGetL(
      'routes.activities.participants.upsert.selectAcceptedCount',
      `SELECT COUNT(*) as count FROM participants WHERE activity_id = ? AND status = 'accepted'`,
      [activityId]
    );
    const acceptedCount = acceptedRow?.count || 0;

    if (status === 'accepted' && (!existing || existing.status !== 'accepted') && acceptedCount >= activity.capacity) {
      return res.status(409).json({ error: 'Activity is full' });
    }

    if (existing) {
      const updates = [`status = ?`, `timestamp = CURRENT_TIMESTAMP`];
      const params = [status];

      if (skillLevel) {
        updates.push(`skill_level = ?`);
        params.push(skillLevel);
      }

      if (attendanceStatus) {
        updates.push(`attendance_status = ?`, `attendance_marked_at = CURRENT_TIMESTAMP`, `attendance_marked_by = ?`);
        params.push(attendanceStatus, req.user.id);
      }

      params.push(existing.id);
      // Update existing participant RSVP/skill/attendance fields.
      // Params: status, (optional) skill_level, (optional) attendance fields, participant_row_id.
      await dbRunL('routes.activities.participants.upsert.updateParticipant', `UPDATE participants SET ${updates.join(', ')} WHERE id = ?`, params);
    } else {
      // Insert a new participant row for this user/activity.
      // Params: user_id, activity_id, status, skill_level, attendance_status.
      await dbRunL(
        'routes.activities.participants.upsert.insertParticipant',
        `INSERT INTO participants (user_id, activity_id, status, skill_level, attendance_status)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, activityId, status, skillLevel || 'intermediate', attendanceStatus || 'unknown']
      );
    }

    if (status === 'accepted' && (!existing || existing.status !== 'accepted')) {
      // Increment participation_score when newly accepted.
      // Params: (1) user_id.
      await dbRunL('routes.activities.participants.upsert.incrementParticipationScore', `UPDATE users SET participation_score = participation_score + 1 WHERE id = ?`, [userId]);
      await createInAppNotification(userId, `You have been added as accepted to "${activity.title}".`);
    } else if (status === 'cancelled') {
      await createInAppNotification(userId, `You have been removed from "${activity.title}".`);
    }

    // Return participant list after upsert (for UI refresh).
    // Params: (1) activity_id.
    const participants = await dbAllL(
      'routes.activities.participants.listAfterUpsert',
      `SELECT p.user_id,
              CASE p.status WHEN 'waitlisted' THEN 'cancelled' ELSE p.status END as status,
              p.skill_level, p.attendance_status, p.attendance_marked_at, p.timestamp as rsvp_timestamp,
              u.name, u.email, u.university_id, u.department
       FROM participants p
       JOIN users u ON u.id = p.user_id
       WHERE p.activity_id = ?
       ORDER BY CASE (CASE p.status WHEN 'waitlisted' THEN 'cancelled' ELSE p.status END)
              WHEN 'accepted' THEN 0 ELSE 1 END, p.timestamp ASC`,
      [activityId]
    );

    res.json({ message: 'Participant updated', participants });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/activities/:id/participants/:userId/attendance', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  const userId = Number(req.params.userId);
  const attendanceStatus = typeof req.body?.attendance_status === 'string' ? req.body.attendance_status.trim().toLowerCase() : '';

  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });
  if (!['unknown', 'present', 'absent', 'excused'].includes(attendanceStatus)) {
    return res.status(400).json({ error: 'Invalid attendance_status' });
  }

  try {
    await requireOrganizerOrAdmin(activityId, req);

    // Lookup participant row id for activity/user pair.
    // Params: (1) activity_id, (2) user_id.
    const participant = await dbGetL('routes.activities.attendance.selectParticipant', `SELECT id FROM participants WHERE activity_id = ? AND user_id = ?`, [activityId, userId]);
    if (!participant) return res.status(404).json({ error: 'Participant not found' });

    // Update attendance fields (host/admin-marked).
    // Params: attendance_status, marked_by_user_id, participant_row_id.
    await dbRunL(
      'routes.activities.attendance.updateParticipantAttendance',
      `UPDATE participants
       SET attendance_status = ?, attendance_marked_at = CURRENT_TIMESTAMP, attendance_marked_by = ?
       WHERE id = ?`,
      [attendanceStatus, req.user.id, participant.id]
    );

    res.json({ message: 'Attendance updated' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/activities/:id/participants/export', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });

  const csvEscape = (value) => {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (/[\",\n\r]/.test(str)) return `"${str.replace(/\"/g, '\"\"')}"`;
    return str;
  };

  try {
    const activity = await requireOrganizerOrAdmin(activityId, req);

    // Export participant list for this activity (joined with users for profile fields).
    // Params: (1) activity_id.
    const rows = await dbAllL(
      'routes.activities.export.selectParticipants',
      `SELECT p.user_id, u.name, u.email, u.university_id, u.department,
              CASE p.status WHEN 'waitlisted' THEN 'cancelled' ELSE p.status END as status,
              p.skill_level, p.attendance_status, p.timestamp as rsvp_timestamp
       FROM participants p
       JOIN users u ON u.id = p.user_id
       WHERE p.activity_id = ?
       ORDER BY p.timestamp ASC`,
      [activityId]
    );

    const header = [
      'user_id',
      'name',
      'email',
      'university_id',
      'department',
      'rsvp_status',
      'skill_level',
      'attendance_status',
      'rsvp_timestamp'
    ];
    const lines = [header.join(',')];
    for (const r of rows) {
      lines.push(
        [
          csvEscape(r.user_id),
          csvEscape(r.name),
          csvEscape(r.email),
          csvEscape(r.university_id),
          csvEscape(r.department),
          csvEscape(r.status),
          csvEscape(r.skill_level),
          csvEscape(r.attendance_status),
          csvEscape(r.rsvp_timestamp)
        ].join(',')
      );
    }

    const filename = `participants_activity_${activityId}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=\"${filename}\"`);
    res.send(lines.join('\n'));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/activities/:id/participants', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });

  try {
    await requireOrganizerOrAdmin(activityId, req);

    try {
      // List accepted participants with avatar_url (preferred).
      // Params: (1) activity_id.
      const rows = await dbAllL(
        'routes.activities.participants.listJoined',
        `
          SELECT p.user_id, u.name, u.email, u.avatar_url, p.skill_level, p.timestamp as rsvp_timestamp
          FROM participants p
          JOIN users u ON u.id = p.user_id
          WHERE p.activity_id = ? AND p.status = 'accepted'
          ORDER BY p.timestamp ASC
        `,
        [activityId]
      );
      return res.json(rows);
    } catch (err) {
      if (!String(err?.message || '').includes('no such column: u.avatar_url')) throw err;
      // Fallback query for older DBs without users.avatar_url.
      // Params: (1) activity_id.
      const rows = await dbAllL(
        'routes.activities.participants.listJoined.noAvatarFallback',
        `
          SELECT p.user_id, u.name, u.email, p.skill_level, p.timestamp as rsvp_timestamp
          FROM participants p
          JOIN users u ON u.id = p.user_id
          WHERE p.activity_id = ? AND p.status = 'accepted'
          ORDER BY p.timestamp ASC
        `,
        [activityId]
      );
      return res.json(rows.map((r) => ({ ...r, avatar_url: null })));
    }
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

 // RSVP Route with CLASH DETECTION
 router.post('/activities/:id/rsvp', authenticate, async (req, res) => {
  const { skill_level } = req.body; // 'beginner', 'intermediate', 'advanced'
  const normalizedSkillLevel = normalizeSkillLevel(skill_level) || 'intermediate';
  try {
    // 1. Check if user already RSVP'd
    // Lookup existing participant row for this user/activity.
    // Params: (1) user_id, (2) activity_id.
    const existing = await dbGetL('routes.activities.rsvp.selectExistingRsvp', `SELECT * FROM participants WHERE user_id = ? AND activity_id = ?`, [
      req.user.id,
      req.params.id
    ]);
    if (existing && existing.status !== 'cancelled') return res.status(400).json({ error: 'Already RSVPed' });

    // 2. Fetch activity details
    // Fetch activity timing + capacity for clash detection and capacity enforcement.
    // Params: (1) activity_id.
    const activity = await dbGetL('routes.activities.rsvp.selectActivity', `SELECT title, start_time, end_time, capacity, cancelled_at FROM activities WHERE id = ?`, [
      req.params.id
    ]);
    if (!activity) return res.status(404).json({ error: 'Activity not found' });
    if (activity.cancelled_at) return res.status(409).json({ error: 'Activity has been cancelled' });

    // 3. CLASH DETECTION LOGIC
    // Convert activity date (ISO) to Day of Week
    const actStart = new Date(activity.start_time);
    const actEnd = new Date(activity.end_time);

    if (isNaN(actStart.getTime()) || isNaN(actEnd.getTime())) {
      console.error(`[RSVP ERROR] Invalid date for activity ${req.params.id}: ${activity.start_time}`);
      return res.status(500).json({ error: 'Invalid activity date configuration' });
    }

    const actDay = DAYS[actStart.getDay()];

    // Format activity times as HH:MM for comparison
    const actStartTimeStr = actStart.toTimeString().slice(0, 5); // "14:00"
    const actEndTimeStr = actEnd.toTimeString().slice(0, 5); // "16:00"

    // Check against user's weekly timetable
    // Find any timetable blocks that overlap with the activity time on the same weekday.
    // Params: user_id, day_of_week, and activity start/end times (HH:MM) for overlap checks.
    const clashes = await dbAllL(
      'routes.activities.rsvp.selectScheduleClashes',
      `
            SELECT * FROM timetable 
            WHERE user_id = ? 
            AND day_of_week = ? 
            AND (
                (start_time <= ? AND end_time > ?) OR  -- Activity starts during class
                (start_time < ? AND end_time >= ?) OR  -- Activity ends during class
                (start_time >= ? AND end_time <= ?)    -- Class is inside activity
            )
        `,
      [req.user.id, actDay, actStartTimeStr, actStartTimeStr, actEndTimeStr, actEndTimeStr, actStartTimeStr, actEndTimeStr]
    );

    if (clashes && clashes.length > 0) {
      return res.status(409).json({
        error: `Schedule Clash! You have ${clashes[0].course_code} on ${actDay}s from ${clashes[0].start_time} to ${clashes[0].end_time}.`
      });
    }

    // 4. Capacity check
    // Count accepted participants for capacity check.
    // Params: (1) activity_id.
    const acceptedCount = await dbGetL(
      'routes.activities.rsvp.selectAcceptedCount',
      `
            SELECT COUNT(*) as count 
            FROM participants 
            WHERE activity_id = ? AND status = 'accepted'
        `,
      [req.params.id]
    );
    const isFull = (acceptedCount?.count || 0) >= activity.capacity;
    if (isFull) return res.status(409).json({ error: 'Activity is full' });

    const status = 'accepted';

    // 5. Proceed to RSVP / re-activate cancelled RSVP
    if (existing && existing.status === 'cancelled') {
      // Reactivate a previously-cancelled RSVP.
      // Params: status, skill_level, participant_row_id.
      await dbRunL('routes.activities.rsvp.reactivateRsvp', `UPDATE participants SET status = ?, skill_level = ?, timestamp = CURRENT_TIMESTAMP WHERE id = ?`, [
        status,
        normalizedSkillLevel,
        existing.id
      ]);
    } else {
      // Insert a new RSVP row.
      // Params: user_id, activity_id, status, skill_level.
      await dbRunL('routes.activities.rsvp.insertRsvp', `INSERT INTO participants (user_id, activity_id, status, skill_level) VALUES (?, ?, ?, ?)`, [
        req.user.id,
        req.params.id,
        status,
        normalizedSkillLevel
      ]);
    }

    // Reward: +1 Participation Score when accepted
    // Update engagement score for RSVP.
    // Params: (1) user_id.
    await dbRunL('routes.activities.rsvp.incrementParticipationScore', `UPDATE users SET participation_score = participation_score + 1 WHERE id = ?`, [req.user.id]);
    // Insert an in-app notification confirming RSVP.
    // Params: (1) user_id, (2) message.
    await dbRunL('routes.activities.rsvp.insertNotification', `INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [req.user.id, `RSVP confirmed for "${activity.title}".`]);

    res.status(200).json({ message: 'RSVP accepted', status });
  } catch (err) {
    if (err.message && err.message.includes('Activity is full')) return res.status(409).json({ error: 'Activity is full' });

    console.error('[RSVP FAILURE]', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/activities/:id/cancel-rsvp', authenticate, async (req, res) => {
  try {
    // Late cancellation check (Mock: < 24h)
    const activity = await dbGetL('routes.activities.cancelRsvp.selectActivityStart', `SELECT start_time, title FROM activities WHERE id = ?`, [req.params.id]);
    if (activity) {
      const now = new Date();
      const start = new Date(activity.start_time);
      const hoursDiff = (start - now) / 36e5;

      if (hoursDiff < 24 && hoursDiff > 0) {
        // Penalty for late cancellation
        await dbRunL('routes.activities.cancelRsvp.penalizeLateCancellation', `UPDATE users SET participation_score = participation_score - 5 WHERE id = ?`, [req.user.id]);
      }
    }

    // Cancel instead of delete to keep history
    const result = await dbRunL(
      'routes.activities.cancelRsvp.updateParticipantStatus',
      `UPDATE participants SET status = 'cancelled' WHERE user_id = ? AND activity_id = ? AND status != 'cancelled'`,
      [req.user.id, req.params.id]
    );
    if (result.changes === 0) {
      return res.status(404).json({ error: 'RSVP not found' });
    }

    res.json({ message: 'RSVP cancelled successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/activities/:id/teams', async (req, res) => {
  try {
    // List team rows for an activity.
    // Params: (1) activity_id.
    const teams = await dbAllL('routes.activities.teams.listTeams', `SELECT * FROM teams WHERE activity_id = ?`, [req.params.id]);
    // List all members across teams for this activity (joined with users; includes participant skill if present).
    // Params: (1) activity_id.
    const members = await dbAllL(
      'routes.activities.teams.listMembers',
      `
            SELECT tm.*, u.name, u.email, u.avatar_url, p.skill_level
            FROM team_members tm
            JOIN teams t ON tm.team_id = t.id
            JOIN users u ON tm.user_id = u.id
            LEFT JOIN participants p ON (p.user_id = u.id AND p.activity_id = t.activity_id)
            WHERE t.activity_id = ?
        `,
      [req.params.id]
    );

    // Structure: [{id, name, members: []}]
    const result = teams.map((t) => ({
      ...t,
      members: members.filter((m) => m.team_id === t.id)
    }));

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/activities/:id/teams/move', authenticate, async (req, res) => {
  const activityId = Number(req.params.id);
  const toTeamId = Number(req.body?.to_team_id);
  const userId = Number(req.body?.user_id);

  if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
  if (!Number.isInteger(toTeamId)) return res.status(400).json({ error: 'Invalid to_team_id' });
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user_id' });

  try {
    // Load activity organizer and cancellation state for authorization.
    // Params: (1) activity_id.
    const activity = await dbGetL(
      'routes.activities.teams.move.selectActivityOwner',
      'SELECT organizer_id, cancelled_at FROM activities WHERE id = ?',
      [activityId]
    );
    if (!activity) return res.status(404).json({ error: 'Activity not found' });
    if (activity.cancelled_at) return res.status(409).json({ error: 'Cannot modify teams for a cancelled activity' });

    if (req.user.id !== activity.organizer_id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only the activity creator or admin can modify teams' });
    }

    // Validate destination team belongs to this activity.
    // Params: (1) dest_team_id, (2) activity_id.
    const destTeam = await dbGetL(
      'routes.activities.teams.move.selectDestTeam',
      `SELECT id FROM teams WHERE id = ? AND activity_id = ?`,
      [toTeamId, activityId]
    );
    if (!destTeam) return res.status(404).json({ error: 'Destination team not found for this activity' });

    // Find the user's current team assignment for this activity.
    // Params: (1) user_id, (2) activity_id.
    const currentMembership = await dbGetL(
      'routes.activities.teams.move.selectCurrentMembership',
      `
        SELECT tm.team_id, tm.role
        FROM team_members tm
        JOIN teams t ON t.id = tm.team_id
        WHERE tm.user_id = ? AND t.activity_id = ?
        LIMIT 1
      `,
      [userId, activityId]
    );
    if (!currentMembership) return res.status(404).json({ error: 'User is not assigned to a team for this activity' });

    if (currentMembership.team_id === toTeamId) return res.json({ ok: true });

    // Transaction: move a user between teams and keep leader roles consistent.
    await dbRunL('routes.activities.teams.move.begin', 'BEGIN IMMEDIATE');
    try {
      // Remove user from their current team (within this activity) before inserting into destination team.
      // Params: (1) user_id, (2) activity_id.
      await dbRunL(
        'routes.activities.teams.move.deleteCurrent',
        `DELETE FROM team_members WHERE user_id = ? AND team_id IN (SELECT id FROM teams WHERE activity_id = ?)`,
        [userId, activityId]
      );

      // Ensure destination has a leader; if it doesn't, promote the moved user to leader.
      // Params: (1) dest_team_id.
      const destHasLeader = await dbGetL(
        'routes.activities.teams.move.destHasLeader',
        `SELECT 1 as ok FROM team_members WHERE team_id = ? AND role = 'Leader' LIMIT 1`,
        [toTeamId]
      );
      const insertedRole = destHasLeader ? 'Member' : 'Leader';

      // Insert user into destination team (as Leader if destination has no leader yet).
      // Params: (1) dest_team_id, (2) user_id, (3) role.
      await dbRunL(
        'routes.activities.teams.move.insertNew',
        `INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)`,
        [toTeamId, userId, insertedRole]
      );

      // If the user was a leader in their old team, promote someone else there to leader (if any members remain).
      if (String(currentMembership.role) === 'Leader') {
        // Pick the next remaining member (if any) to become the new leader.
        // Params: (1) old_team_id.
        const nextLeader = await dbGetL(
          'routes.activities.teams.move.selectReplacementLeader',
          `SELECT user_id FROM team_members WHERE team_id = ? ORDER BY id ASC LIMIT 1`,
          [currentMembership.team_id]
        );
        if (nextLeader?.user_id) {
          // Promote replacement leader.
          // Params: (1) old_team_id, (2) new_leader_user_id.
          await dbRunL(
            'routes.activities.teams.move.promoteReplacementLeader',
            `UPDATE team_members SET role = 'Leader' WHERE team_id = ? AND user_id = ?`,
            [currentMembership.team_id, nextLeader.user_id]
          );
        }
      }

      // Commit team move transaction.
      await dbRunL('routes.activities.teams.move.commit', 'COMMIT');
    } catch (err) {
      // Rollback team move transaction on error.
      await dbRunL('routes.activities.teams.move.rollback', 'ROLLBACK');
      throw err;
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/activities/:id/teams/generate', authenticate, async (req, res) => {
  try {
    // Load activity owner + cancellation state for authorization.
    // Params: (1) activity_id.
    const activity = await dbGetL('routes.activities.teams.generate.selectActivityOwner', 'SELECT organizer_id, cancelled_at FROM activities WHERE id = ?', [req.params.id]);
    if (!activity) return res.status(404).json({ error: 'Activity not found' });
    if (activity.cancelled_at) return res.status(409).json({ error: 'Cannot generate teams for a cancelled activity' });

    // Allow only the creator (organizer_id) or admin
    if (req.user.id !== activity.organizer_id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only the activity creator or admin can generate teams' });
    }

    // Clear existing
    // Delete existing team members for this activity.
    // Params: (1) activity_id.
    await dbRunL('routes.activities.teams.generate.clearTeamMembers', `DELETE FROM team_members WHERE team_id IN (SELECT id FROM teams WHERE activity_id = ?)`, [req.params.id]);
    // Delete existing teams for this activity.
    // Params: (1) activity_id.
    await dbRunL('routes.activities.teams.generate.clearTeams', `DELETE FROM teams WHERE activity_id = ?`, [req.params.id]);

    // Fetch participants with skills
    // Load accepted participants (used to assign teams).
    // Params: (1) activity_id.
    const participants = await dbAllL(
      'routes.activities.teams.generate.selectAcceptedParticipants',
      `
            SELECT p.user_id, p.skill_level 
            FROM participants p 
            WHERE p.activity_id = ? AND p.status = 'accepted'
        `,
      [req.params.id]
    );

    if (participants.length === 0) return res.status(400).json({ error: 'No participants to form teams' });

    const teamSizeInput = parsePositiveInt(req.body?.team_size);
    const numTeamsInput = parsePositiveInt(req.body?.num_teams);

    if (teamSizeInput !== null && numTeamsInput !== null) {
      return res.status(400).json({ error: 'Provide either team_size or num_teams (not both)' });
    }

    const shuffleInPlace = (arr) => {
      for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    };

    let numTeams;
    let mode;
    if (numTeamsInput !== null) {
      if (numTeamsInput > participants.length) {
        return res.status(400).json({ error: 'num_teams cannot exceed accepted participant count' });
      }
      numTeams = numTeamsInput;
      mode = 'num_teams';
    } else {
      const teamSize = teamSizeInput ?? 3;
      numTeams = Math.ceil(participants.length / teamSize);
      numTeams = Math.max(1, Math.min(numTeams, participants.length));
      mode = 'team_size';
    }
    const teams = [];

    // Create Teams
    for (let i = 0; i < numTeams; i++) {
      // Insert a team row.
      // Params: (1) activity_id, (2) team_name.
      await dbRunL('routes.activities.teams.generate.insertTeam', `INSERT INTO teams (activity_id, name) VALUES (?, ?)`, [req.params.id, `Team ${i + 1}`]);
      // Read back the team id (used for inserting team_members).
      // Params: (1) activity_id, (2) team_name.
      const team = await dbGetL('routes.activities.teams.generate.selectTeamId', `SELECT id FROM teams WHERE activity_id = ? AND name = ?`, [req.params.id, `Team ${i + 1}`]);
      teams.push(team.id);
    }

    // Skill-based distribution:
    // - Shuffle within each skill bucket to avoid deterministic ordering
    // - Allocate via "snake" draft so high-skill users are evenly spread
    const bucket = { advanced: [], intermediate: [], beginner: [] };
    for (const p of participants) {
      const key = p.skill_level === 'advanced' ? 'advanced' : p.skill_level === 'beginner' ? 'beginner' : 'intermediate';
      bucket[key].push(p);
    }
    shuffleInPlace(bucket.advanced);
    shuffleInPlace(bucket.intermediate);
    shuffleInPlace(bucket.beginner);

    const ordered = [...bucket.advanced, ...bucket.intermediate, ...bucket.beginner];

    const snakeIndex = (i) => {
      if (numTeams <= 1) return 0;
      const period = 2 * numTeams - 2;
      const t = i % period;
      return t < numTeams ? t : period - t;
    };

    const hasLeader = new Set();
    for (let i = 0; i < ordered.length; i += 1) {
      const teamIdx = snakeIndex(i);
      const teamId = teams[teamIdx];
      const role = hasLeader.has(teamId) ? 'Member' : 'Leader';
      hasLeader.add(teamId);
      await dbRunL(
        'routes.activities.teams.generate.insertTeamMember',
        `INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)`,
        [teamId, ordered[i].user_id, role]
      );
    }

    res.json({ message: `Successfully formed ${numTeams} teams`, num_teams: numTeams, mode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/activities/:id/participation-status', authenticate, async (req, res) => {
  try {
    const participants = await dbAllL('routes.activities.participationStatus.selectParticipants', `SELECT user_id, status FROM participants WHERE activity_id = ?`, [req.params.id]);
    const invitations = await dbAllL('routes.activities.participationStatus.selectInvitations', `SELECT receiver_id as user_id, status FROM invitations WHERE activity_id = ?`, [req.params.id]);

    const statusMap = {};
    participants.forEach((p) => {
      if (p.status === 'accepted') statusMap[p.user_id] = 'joined';
    });
    invitations.forEach((i) => {
      if (!statusMap[i.user_id] && i.status === 'pending') statusMap[i.user_id] = 'invited';
    });

    res.json(statusMap);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/activities/:id/invite', authenticate, async (req, res) => {
  const { friend_id } = req.body;
  try {
    const activity = await dbGetL('routes.activities.invite.selectActivityTitle', 'SELECT title FROM activities WHERE id = ?', [req.params.id]);
    if (!activity) return res.status(404).json({ error: 'Activity not found' });

    // Check if already participant
    const participant = await dbGetL(
      'routes.activities.invite.selectExistingParticipant',
      'SELECT 1 FROM participants WHERE activity_id = ? AND user_id = ? AND status = \"accepted\"',
      [req.params.id, friend_id]
    );
    if (participant) return res.status(400).json({ error: 'User already joined this activity' });

    // Check if already invited
    const existingInvite = await dbGetL('routes.activities.invite.selectExistingInvite', 'SELECT 1 FROM invitations WHERE activity_id = ? AND receiver_id = ? AND status = "pending"', [
      req.params.id,
      friend_id
    ]);
    if (existingInvite) return res.status(400).json({ error: 'User already invited' });

    await dbRunL('routes.activities.invite.insertInvitation', `INSERT INTO invitations (sender_id, receiver_id, activity_id) VALUES (?, ?, ?)`, [
      req.user.id,
      friend_id,
      req.params.id
    ]);

    // Notify
    await dbRunL('routes.activities.invite.insertNotification', `INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [friend_id, `${req.user.name} invited you to "${activity.title}"`]);

    res.status(201).json({ message: 'Invitation sent' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
