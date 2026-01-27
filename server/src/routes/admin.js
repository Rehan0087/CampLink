const express = require('express');

const { dbAllL, dbGetL, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');
const { requireAdmin } = require('../middleware/requireAdmin');
const { createInAppNotification } = require('../services/notifications');
const { setActivityTags } = require('../services/lookups');
const { activityTagsCsvSql, listForResponse, normalizeSkillLevel, safeTimeZone, userInterestsCsvSql } = require('../shared');

const router = express.Router();
// --- ADMIN ROUTES ---

const parseOptionalBoolean = (value, fallback = false) => {
    if (value === undefined || value === null) return fallback;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
    return fallback;
};

const clampInt = (value, fallback, min, max) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    const i = Math.trunc(n);
    return Math.max(min, Math.min(max, i));
};

const parseOptionalIsoDatetime = (value) => {
    if (value === undefined || value === null || value === '') return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
};

router.get('/admin/users', authenticate, requireAdmin, async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const email = typeof req.query.email === 'string' ? req.query.email.trim() : '';
    const universityId = typeof req.query.university_id === 'string' ? req.query.university_id.trim() : '';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const role = typeof req.query.role === 'string' ? req.query.role.trim().toLowerCase() : '';

    const limit = clampInt(req.query.limit, 50, 1, 200);
    const offset = clampInt(req.query.offset, 0, 0, 100000);

    const where = [];
    const params = [];

    if (q) {
        where.push(`(name LIKE ? OR email LIKE ? OR university_id LIKE ? OR department LIKE ?)`);
        params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (email) {
        where.push(`email LIKE ?`);
        params.push(`%${email}%`);
    }
    if (universityId) {
        where.push(`university_id LIKE ?`);
        params.push(`%${universityId}%`);
    }
    if (department) {
        where.push(`department LIKE ?`);
        params.push(`%${department}%`);
    }
    if (role === 'student' || role === 'admin') {
        where.push(`role = ?`);
        params.push(role);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    try {
        // Count total users matching the optional filters (for pagination).
        // Params: same params array used for the WHERE clause.
        const total = await dbGetL('routes.admin.users.list.total', `SELECT COUNT(*) as count FROM users ${whereSql}`, params);
        // Fetch a page of user rows for admin table.
        // Params: same params array + LIMIT + OFFSET.
        const users = await dbAllL(
            'routes.admin.users.list.rows',
            `SELECT id, name, email, department, university_id, role, participation_score,
                    avatar_url, is_suspended, suspended_until, suspend_reason, is_messaging_blocked, created_at
             FROM users
             ${whereSql}
             ORDER BY created_at DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        res.json({ total: total?.count || 0, users });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/admin/users/:id', authenticate, requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });

    try {
        // Fetch a single user's full profile details for the admin view (includes aggregated interests).
        // Params: (1) user_id.
        const user = await dbGetL(
            'routes.admin.users.get',
            `SELECT u.id, u.name, u.email, u.role, u.department, u.university_id, u.phone, u.participation_score,
                    u.is_suspended, u.suspended_until, u.suspend_reason, u.is_messaging_blocked,
                    ${userInterestsCsvSql('u')} as interests,
                    u.timezone, u.language, u.platform, u.skill_level, u.avatar_url, u.created_at
             FROM users u
             WHERE u.id = ?`,
            [userId]
        );
        if (!user) return res.status(404).json({ error: 'User not found' });

        // Count how many activities the user has joined (accepted RSVPs).
        // Params: (1) user_id.
        const joined = await dbGetL(
            'routes.admin.users.get.joinedActivitiesCount',
            `SELECT COUNT(*) as count
             FROM participants
             WHERE user_id = ? AND status = 'accepted'`,
            [userId]
        );

        res.json({ ...user, interests: listForResponse(user.interests), joined_activities_count: joined?.count || 0 });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/admin/users/:id/activities', authenticate, requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });

    try {
        // List activities the user has RSVP'd to (admin view), including tags + RSVP/attendance details.
        // Params: (1) user_id.
        const rows = await dbAllL(
            'routes.admin.users.listActivitiesForUser',
            `SELECT a.id, a.title, a.location, a.start_time, a.end_time, a.capacity,
                    a.cancelled_at, a.cancel_reason,
                    ${activityTagsCsvSql('a')} as tags,
                    CASE p.status WHEN 'waitlisted' THEN 'cancelled' ELSE p.status END as rsvp_status,
                    p.timestamp as rsvp_timestamp, p.skill_level as participant_skill_level,
                    p.attendance_status, p.attendance_marked_at
             FROM participants p
             JOIN activities a ON a.id = p.activity_id
             WHERE p.user_id = ?
             ORDER BY a.start_time DESC`,
            [userId]
        );
        res.json(rows.map((a) => ({ ...a, tags: listForResponse(a.tags) })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/admin/users/:id/suspend', authenticate, requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });

    const suspended = Boolean(req.body?.suspended);
    const untilIso = parseOptionalIsoDatetime(req.body?.until);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : null;

    try {
        // Ensure the target user exists before updating suspension fields.
        // Params: (1) user_id.
        const existing = await dbGetL('routes.admin.users.suspend.selectUserExists', `SELECT id FROM users WHERE id = ?`, [userId]);
        if (!existing) return res.status(404).json({ error: 'User not found' });

        if (suspended) {
            // Suspend the user (and optionally set suspended_until + suspend_reason).
            await dbRunL(
                'routes.admin.users.suspend.setSuspended',
                // Suspend a user (optional suspended_until + suspend_reason).
                // Params: (1) suspended_until_iso|null, (2) reason|null, (3) user_id.
                `UPDATE users
                 SET is_suspended = 1, suspended_until = ?, suspend_reason = ?
                 WHERE id = ?`,
                [untilIso, reason, userId]
            );
            await createInAppNotification(userId, `Your account has been suspended.${reason ? ` Reason: ${reason}` : ''}`);
        } else {
            // Lift suspension and clear suspension metadata.
            await dbRunL(
                'routes.admin.users.suspend.clearSuspended',
                // Lift suspension and clear suspension metadata.
                // Params: (1) user_id.
                `UPDATE users
                 SET is_suspended = 0, suspended_until = NULL, suspend_reason = NULL
                 WHERE id = ?`,
                [userId]
            );
            await createInAppNotification(userId, `Your account suspension has been lifted.`);
        }

        // Return the updated suspension fields.
        // Params: (1) user_id.
        const updated = await dbGetL(
            'routes.admin.users.suspend.selectUpdatedUser',
            `SELECT id, name, email, role, is_suspended, suspended_until, suspend_reason
             FROM users WHERE id = ?`,
            [userId]
        );
        res.json(updated);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/admin/users/:id/messaging', authenticate, requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });

    const blocked = Boolean(req.body?.blocked);

    try {
        // Ensure the target user exists before toggling messaging.
        // Params: (1) user_id.
        const existing = await dbGetL('routes.admin.users.messaging.selectUserExists', `SELECT id FROM users WHERE id = ?`, [userId]);
        if (!existing) return res.status(404).json({ error: 'User not found' });

        // Toggle messaging restriction flag.
        // Params: (1) blocked (0/1), (2) user_id.
        await dbRunL('routes.admin.users.messaging.setBlocked', `UPDATE users SET is_messaging_blocked = ? WHERE id = ?`, [blocked ? 1 : 0, userId]);
        await createInAppNotification(userId, blocked ? 'Messaging has been disabled for your account.' : 'Messaging has been re-enabled for your account.');

        // Return updated messaging flag for admin UI.
        // Params: (1) user_id.
        const updated = await dbGetL(
            'routes.admin.users.messaging.selectUpdatedUser',
            `SELECT id, name, email, is_messaging_blocked FROM users WHERE id = ?`,
            [userId]
        );
        res.json(updated);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/admin/channels', authenticate, requireAdmin, async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = clampInt(req.query.limit, 100, 1, 500);
    const offset = clampInt(req.query.offset, 0, 0, 100000);

    const whereSql = q ? `WHERE c.name LIKE ?` : '';
    const params = q ? [`%${q}%`] : [];

    try {
        // Count channels matching optional name filter (for pagination).
        // Params: optional (1) name LIKE.
        const total = await dbGetL('routes.admin.channels.list.total', `SELECT COUNT(*) as count FROM channels c ${whereSql}`, params);
        // List channels with member_count (active members only).
        // Params: optional filter params + LIMIT + OFFSET.
        const channels = await dbAllL(
            'routes.admin.channels.list.rows',
            `SELECT c.id, c.name, c.created_by, c.is_public, c.created_at,
                    (SELECT COUNT(*) FROM channel_members m WHERE m.channel_id = c.id AND m.left_at IS NULL) as member_count
             FROM channels c
             ${whereSql}
             ORDER BY c.created_at DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );
        res.json({ total: total?.count || 0, channels });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/admin/channels/:id/bans', authenticate, requireAdmin, async (req, res) => {
    const channelId = Number(req.params.id);
    if (!Number.isInteger(channelId)) return res.status(400).json({ error: 'Invalid channel id' });

    try {
        // List ban records for a channel (admin moderation view).
        // Params: (1) channel_id.
        const rows = await dbAllL(
            'routes.admin.channels.bans.list',
            `SELECT b.channel_id, b.user_id, b.banned_by, b.reason, b.banned_until, b.created_at,
                    u.name, u.email
             FROM channel_bans b
             JOIN users u ON u.id = b.user_id
             WHERE b.channel_id = ?
             ORDER BY b.created_at DESC`,
            [channelId]
        );

        const now = Date.now();
        const bans = rows.map((r) => {
            const until = r.banned_until ? new Date(r.banned_until) : null;
            const active = !until || Number.isNaN(until.getTime()) || until.getTime() > now;
            return { ...r, active };
        });

        res.json(bans);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/admin/channels/:id/ban', authenticate, requireAdmin, async (req, res) => {
    const channelId = Number(req.params.id);
    const userId = Number(req.body?.user_id);
    if (!Number.isInteger(channelId)) return res.status(400).json({ error: 'Invalid channel id' });
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user_id' });

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : null;
    const untilIso = parseOptionalIsoDatetime(req.body?.until);

    try {
        // Validate channel exists (used for notification text).
        // Params: (1) channel_id.
        const channel = await dbGetL('routes.admin.channels.ban.selectChannelName', `SELECT name FROM channels WHERE id = ?`, [channelId]);
        if (!channel) return res.status(404).json({ error: 'Channel not found' });
        // Validate user exists before banning.
        // Params: (1) user_id.
        const user = await dbGetL('routes.admin.channels.ban.selectUserExists', `SELECT id FROM users WHERE id = ?`, [userId]);
        if (!user) return res.status(404).json({ error: 'User not found' });

        // Upsert ban record (replaces existing ban if any).
        await dbRunL(
            'routes.admin.channels.ban.upsertBan',
            // Upsert a ban row for a user in a channel (banned_until may be null for permanent).
            // Params: (1) channel_id, (2) user_id, (3) banned_by_admin_id, (4) reason|null, (5) banned_until_iso|null.
            `INSERT OR REPLACE INTO channel_bans (channel_id, user_id, banned_by, reason, banned_until)
             VALUES (?, ?, ?, ?, ?)`,
            [channelId, userId, req.user.id, reason, untilIso]
        );

        // Kick the user from the channel by setting left_at on active membership.
        await dbRunL(
            'routes.admin.channels.ban.kickFromChannel',
            // Kick the user by marking membership left_at (keeps membership history).
            // Params: (1) channel_id, (2) user_id.
            `UPDATE channel_members SET left_at = CURRENT_TIMESTAMP WHERE channel_id = ? AND user_id = ? AND left_at IS NULL`,
            [channelId, userId]
        );

        await createInAppNotification(
            userId,
            `You have been banned from channel "${channel.name}".${reason ? ` Reason: ${reason}` : ''}`
        );

        res.json({ message: 'User banned from channel' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/admin/channels/:id/ban/:userId', authenticate, requireAdmin, async (req, res) => {
    const channelId = Number(req.params.id);
    const userId = Number(req.params.userId);
    if (!Number.isInteger(channelId)) return res.status(400).json({ error: 'Invalid channel id' });
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });

    try {
        // Validate channel exists (used for notification text).
        // Params: (1) channel_id.
        const channel = await dbGetL('routes.admin.channels.unban.selectChannelName', `SELECT name FROM channels WHERE id = ?`, [channelId]);
        if (!channel) return res.status(404).json({ error: 'Channel not found' });

        // Remove the ban row (unban).
        // Params: (1) channel_id, (2) user_id.
        await dbRunL('routes.admin.channels.unban.deleteBan', `DELETE FROM channel_bans WHERE channel_id = ? AND user_id = ?`, [channelId, userId]);
        await createInAppNotification(userId, `You have been unbanned from channel "${channel.name}".`);
        res.json({ message: 'User unbanned' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/admin/activities', authenticate, requireAdmin, async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = clampInt(req.query.limit, 50, 1, 200);
    const offset = clampInt(req.query.offset, 0, 0, 100000);

    const whereSql = q ? `WHERE a.title LIKE ? OR a.location LIKE ?` : '';
    const params = q ? [`%${q}%`, `%${q}%`] : [];

    try {
        // Count activities matching optional search filter (for pagination).
        // Params: optional (1) title LIKE, (2) location LIKE.
        const total = await dbGetL('routes.admin.activities.list.total', `SELECT COUNT(*) as count FROM activities a ${whereSql}`, params);
        // List activities with organizer info, tag CSV, and accepted participant_count.
        // Params: optional filter params + LIMIT + OFFSET.
        const rows = await dbAllL(
            'routes.admin.activities.list.rows',
            `SELECT a.*,
                    u.name as organizer_name,
                    u.email as organizer_email,
                    ${activityTagsCsvSql('a')} as tags,
                    (SELECT COUNT(*) FROM participants p WHERE p.activity_id = a.id AND p.status = 'accepted') as participant_count
             FROM activities a
             LEFT JOIN users u ON u.id = a.organizer_id
             ${whereSql}
             ORDER BY a.start_time ASC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );
        res.json({ total: total?.count || 0, activities: rows.map((a) => ({ ...a, tags: listForResponse(a.tags) })) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/admin/activities', authenticate, requireAdmin, async (req, res) => {
    const { title, description, location, start_time, end_time, capacity, tags, organizer_id, platform, language, timezone, skill_level, auto_team_formation, prizes } = req.body || {};
    if (!title || !start_time || !end_time || !capacity) return res.status(400).json({ error: 'Missing required fields' });

    const organizerId = Number.isInteger(Number(organizer_id)) ? Number(organizer_id) : req.user.id;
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
    const prizeList = safeJsonArray(prizes);

    try {
        const tz = timezone ? safeTimeZone(timezone) : null;
        const lang = typeof language === 'string' && language.trim() ? language.trim() : null;
        const plat = typeof platform === 'string' && platform.trim() ? platform.trim() : null;
        const skill = normalizeSkillLevel(skill_level);
        const autoTeam = parseOptionalBoolean(auto_team_formation, false) ? 1 : 0;

        // Create a new activity as admin (can set organizer_id).
        // Params: title, description|null, location|null, start_time, end_time, organizer_id, capacity,
        //         platform|null, language|null, timezone|null, skill_level|null, auto_team_formation (0/1).
        const insert = await dbRunL(
            'routes.admin.activities.create.insertActivity',
            `INSERT INTO activities (title, description, location, start_time, end_time, organizer_id, capacity, platform, language, timezone, skill_level, auto_team_formation)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [title, description || null, location || null, start_time, end_time, organizerId, capacity, plat, lang, tz, skill, autoTeam]
        );
        await setActivityTags(insert.lastID, tags);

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
                    // Insert prize/trophy for the activity.
                    await dbRunL(
                        'routes.admin.activities.create.insertPrize',
                        // Insert prize/trophy for the activity.
                        // Params: activity_id, rank, type, title, description|null, value|null, currency|null.
                        `INSERT INTO activity_prizes (activity_id, rank, type, title, description, value, currency)
                         VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [insert.lastID, rank, type, title, description, Number.isFinite(value) ? value : null, currency]
                    );
                }
            } catch (err) {
                if (!String(err?.message || '').includes('no such table')) throw err;
            }
        }

        res.status(201).json({ id: insert.lastID, message: 'Activity created' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/admin/activities/:id', authenticate, requireAdmin, async (req, res) => {
    const activityId = Number(req.params.id);
    if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });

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

    if ('organizer_id' in body) {
        const organizerId = body.organizer_id === null ? null : Number(body.organizer_id);
        if (organizerId !== null && !Number.isInteger(organizerId)) return res.status(400).json({ error: 'Invalid organizer_id' });
        setField('organizer_id', 'organizer_id', organizerId);
    }

    if ('timezone' in body) setField('timezone', 'timezone', body.timezone ? safeTimeZone(body.timezone) : null);
    if ('language' in body) setField('language', 'language', typeof body.language === 'string' && body.language.trim() ? body.language.trim() : null);
    if ('platform' in body) setField('platform', 'platform', typeof body.platform === 'string' && body.platform.trim() ? body.platform.trim() : null);
    if ('skill_level' in body) setField('skill_level', 'skill_level', normalizeSkillLevel(body.skill_level));
    if ('auto_team_formation' in body) setField('auto_team_formation', 'auto_team_formation', parseOptionalBoolean(body.auto_team_formation, false) ? 1 : 0);

    const hasTags = Object.prototype.hasOwnProperty.call(body, 'tags');
    const hasPrizes = Object.prototype.hasOwnProperty.call(body, 'prizes');

    try {
        // Load activity row for validation (exists, not cancelled) and to support capacity revert if needed.
        // Params: (1) activity_id.
        const existing = await dbGetL('routes.admin.activities.update.selectExisting', `SELECT id, title, capacity, cancelled_at FROM activities WHERE id = ?`, [activityId]);
        if (!existing) return res.status(404).json({ error: 'Activity not found' });

        if (existing.cancelled_at) return res.status(409).json({ error: 'Activity is cancelled' });

        if (updates.length > 0) {
            // Apply partial field updates for the activity.
            // Params: ...fieldValues, activity_id.
            await dbRunL('routes.admin.activities.update.updateFields', `UPDATE activities SET ${updates.join(', ')} WHERE id = ?`, [...params, activityId]);
        }
        if (hasTags) await setActivityTags(activityId, body.tags);

        if (hasPrizes) {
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
            const prizeList = safeJsonArray(body.prizes);
            try {
                // Replace prize rows for the activity (delete all then insert list).
                // Params: (1) activity_id.
                await dbRunL('routes.admin.activities.update.deletePrizes', `DELETE FROM activity_prizes WHERE activity_id = ?`, [activityId]);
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
                    // Insert prize/trophy for the activity.
                    await dbRunL(
                        'routes.admin.activities.update.insertPrize',
                        // Insert prize/trophy for the activity.
                        // Params: activity_id, rank, type, title, description|null, value|null, currency|null.
                        `INSERT INTO activity_prizes (activity_id, rank, type, title, description, value, currency)
                         VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [activityId, rank, type, title, description, Number.isFinite(value) ? value : null, currency]
                    );
                }
            } catch (err) {
                if (!String(err?.message || '').includes('no such table')) throw err;
            }
        }

        // If capacity changed, validate it isn't below accepted participants
        if ('capacity' in body) {
            // Read activity capacity after update.
            // Params: (1) activity_id.
            const activity = await dbGetL('routes.admin.activities.update.selectCapacityAfterUpdate', `SELECT title, capacity FROM activities WHERE id = ?`, [activityId]);
            // Count accepted participants (must be <= capacity).
            // Params: (1) activity_id.
            const accepted = await dbGetL(
                'routes.admin.activities.update.selectAcceptedCount',
                `SELECT COUNT(*) as count FROM participants WHERE activity_id = ? AND status = 'accepted'`,
                [activityId]
            );
            const acceptedCount = accepted?.count || 0;
            if (activity.capacity < acceptedCount) {
                // Revert capacity if it would violate accepted participant count.
                // Params: (1) previous_capacity, (2) activity_id.
                await dbRunL('routes.admin.activities.update.revertCapacity', `UPDATE activities SET capacity = ? WHERE id = ?`, [existing.capacity, activityId]);
                return res.status(409).json({ error: `Capacity cannot be below accepted participants (${acceptedCount})` });
            }
        }

        // Return the updated activity (includes tags + participant_count).
        // Params: (1) activity_id.
        const updated = await dbGetL(
            'routes.admin.activities.update.selectUpdated',
            `SELECT a.*,
                    ${activityTagsCsvSql('a')} as tags,
                    (SELECT COUNT(*) FROM participants p WHERE p.activity_id = a.id AND p.status = 'accepted') as participant_count
             FROM activities a
             WHERE a.id = ?`,
            [activityId]
        );
        res.json({ ...updated, tags: listForResponse(updated.tags) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/admin/activities/:id', authenticate, requireAdmin, async (req, res) => {
    const activityId = Number(req.params.id);
    if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });

    try {
        // Hard-delete an activity (cascades delete to related tables via FK rules).
        // Params: (1) activity_id.
        const result = await dbRunL('routes.admin.activities.delete', `DELETE FROM activities WHERE id = ?`, [activityId]);
        if (result.changes === 0) return res.status(404).json({ error: 'Activity not found' });
        res.json({ message: 'Activity deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/admin/activities/:id/cancel', authenticate, requireAdmin, async (req, res) => {
    const activityId = Number(req.params.id);
    if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : null;

    try {
        // Load activity cancellation state + title for notification.
        // Params: (1) activity_id.
        const activity = await dbGetL('routes.admin.activities.cancel.selectActivity', `SELECT id, title, cancelled_at FROM activities WHERE id = ?`, [activityId]);
        if (!activity) return res.status(404).json({ error: 'Activity not found' });
        if (activity.cancelled_at) return res.status(409).json({ error: 'Activity already cancelled' });

        // Collect users to notify (any RSVP status except already cancelled).
        // Params: (1) activity_id.
        const participants = await dbAllL(
            'routes.admin.activities.cancel.selectParticipantsToNotify',
            `SELECT user_id FROM participants WHERE activity_id = ? AND status != 'cancelled'`,
            [activityId]
        );

        // Set cancelled fields on the activity.
        await dbRunL(
            'routes.admin.activities.cancel.updateActivity',
            // Mark the activity as cancelled (who + reason).
            // Params: (1) cancelled_by_admin_id, (2) cancel_reason|null, (3) activity_id.
            `UPDATE activities
             SET cancelled_at = CURRENT_TIMESTAMP, cancelled_by = ?, cancel_reason = ?
             WHERE id = ?`,
            [req.user.id, reason, activityId]
        );

        // Cancel all participant rows for the activity.
        await dbRunL(
            'routes.admin.activities.cancel.cancelParticipants',
            // Mark all participants as cancelled (prevents further join, used for UI state).
            // Params: (1) activity_id.
            `UPDATE participants SET status = 'cancelled' WHERE activity_id = ? AND status != 'cancelled'`,
            [activityId]
        );

        const msg = `Activity cancelled: "${activity.title}".${reason ? ` Reason: ${reason}` : ''}`;
        for (const p of participants) await createInAppNotification(p.user_id, msg);

        res.json({ message: 'Activity cancelled', notified_count: participants.length });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/admin/activities/:id/capacity', authenticate, requireAdmin, async (req, res) => {
    const activityId = Number(req.params.id);
    const newCapacity = Number(req.body?.capacity);
    if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
    if (!Number.isInteger(newCapacity) || newCapacity <= 0) return res.status(400).json({ error: 'Invalid capacity' });

    try {
        // Validate activity exists and is not cancelled before changing capacity.
        // Params: (1) activity_id.
        const activity = await dbGetL('routes.admin.activities.setCapacity.selectActivity', `SELECT id, title, cancelled_at FROM activities WHERE id = ?`, [activityId]);
        if (!activity) return res.status(404).json({ error: 'Activity not found' });
        if (activity.cancelled_at) return res.status(409).json({ error: 'Activity is cancelled' });

        // Count accepted participants (capacity must not drop below this count).
        // Params: (1) activity_id.
        const accepted = await dbGetL(
            'routes.admin.activities.setCapacity.selectAcceptedCount',
            `SELECT COUNT(*) as count FROM participants WHERE activity_id = ? AND status = 'accepted'`,
            [activityId]
        );
        const acceptedCount = accepted?.count || 0;
        if (newCapacity < acceptedCount) {
            return res.status(409).json({ error: `Capacity cannot be below accepted participants (${acceptedCount})` });
        }

        // Update activity capacity.
        // Params: (1) new_capacity, (2) activity_id.
        await dbRunL('routes.admin.activities.setCapacity.updateCapacity', `UPDATE activities SET capacity = ? WHERE id = ?`, [newCapacity, activityId]);

        res.json({ message: 'Capacity updated', capacity: newCapacity });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/admin/activities/:id/participants', authenticate, requireAdmin, async (req, res) => {
    const activityId = Number(req.params.id);
    if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });

    try {
        // Validate activity exists (used for response header info).
        // Params: (1) activity_id.
        const activity = await dbGetL('routes.admin.activities.participants.selectActivity', `SELECT id, title, capacity, cancelled_at FROM activities WHERE id = ?`, [activityId]);
        if (!activity) return res.status(404).json({ error: 'Activity not found' });

        // List participants with user profile fields (admin view) and normalized RSVP/attendance fields.
        // Params: (1) activity_id.
        const rows = await dbAllL(
            'routes.admin.activities.participants.list',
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
        res.json({ activity, participants: rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/admin/activities/:id/participants', authenticate, requireAdmin, async (req, res) => {
    const activityId = Number(req.params.id);
    const userId = Number(req.body?.user_id);
    const status = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const skillLevel = normalizeSkillLevel(req.body?.skill_level) || null;
    const attendanceStatus = typeof req.body?.attendance_status === 'string' ? req.body.attendance_status.trim().toLowerCase() : null;

    if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user_id' });
    if (!['accepted', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
    if (attendanceStatus && !['unknown', 'present', 'absent', 'excused'].includes(attendanceStatus)) {
        return res.status(400).json({ error: 'Invalid attendance_status' });
    }

    try {
        // Validate activity exists (capacity + title used for logic and notifications).
        // Params: (1) activity_id.
        const activity = await dbGetL('routes.admin.activities.participants.upsert.selectActivity', `SELECT id, title, capacity, cancelled_at FROM activities WHERE id = ?`, [activityId]);
        if (!activity) return res.status(404).json({ error: 'Activity not found' });
        if (activity.cancelled_at) return res.status(409).json({ error: 'Activity is cancelled' });

        // Validate user exists.
        // Params: (1) user_id.
        const user = await dbGetL('routes.admin.activities.participants.upsert.selectUserExists', `SELECT id FROM users WHERE id = ?`, [userId]);
        if (!user) return res.status(404).json({ error: 'User not found' });

        // Check if a participant row already exists for this user/activity.
        // Params: (1) activity_id, (2) user_id.
        const existing = await dbGetL(
            'routes.admin.activities.participants.upsert.selectExistingParticipant',
            `SELECT id, status FROM participants WHERE activity_id = ? AND user_id = ?`,
            [activityId, userId]
        );

        // Count accepted participants to enforce capacity.
        // Params: (1) activity_id.
        const acceptedRow = await dbGetL(
            'routes.admin.activities.participants.upsert.selectAcceptedCount',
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
            await dbRunL('routes.admin.activities.participants.upsert.updateParticipant', `UPDATE participants SET ${updates.join(', ')} WHERE id = ?`, params);
        } else {
            // Insert a new participant row (first time this user is added to this activity).
            await dbRunL(
                'routes.admin.activities.participants.upsert.insertParticipant',
                // Insert a new participant row for this activity/user.
                // Params: user_id, activity_id, status, skill_level, attendance_status.
                `INSERT INTO participants (user_id, activity_id, status, skill_level, attendance_status)
                 VALUES (?, ?, ?, ?, ?)`,
                [userId, activityId, status, skillLevel || 'intermediate', attendanceStatus || 'unknown']
            );
        }

        if (status === 'accepted' && (!existing || existing.status !== 'accepted')) {
            // Increment participation_score when a user is newly accepted into an activity.
            // Params: (1) user_id.
            await dbRunL('routes.admin.activities.participants.upsert.incrementParticipationScore', `UPDATE users SET participation_score = participation_score + 1 WHERE id = ?`, [userId]);
            await createInAppNotification(userId, `You have been added as accepted to "${activity.title}".`);
        } else if (status === 'cancelled') {
            await createInAppNotification(userId, `You have been removed from "${activity.title}".`);
        }

        // Return the updated participant list after upsert (for UI refresh).
        // Params: (1) activity_id.
        const participants = await dbAllL(
            'routes.admin.activities.participants.listAfterUpsert',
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
        res.status(500).json({ error: err.message });
    }
});

router.post('/admin/activities/:id/participants/:userId/attendance', authenticate, requireAdmin, async (req, res) => {
    const activityId = Number(req.params.id);
    const userId = Number(req.params.userId);
    const attendanceStatus = typeof req.body?.attendance_status === 'string' ? req.body.attendance_status.trim().toLowerCase() : '';

    if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });
    if (!['unknown', 'present', 'absent', 'excused'].includes(attendanceStatus)) {
        return res.status(400).json({ error: 'Invalid attendance_status' });
    }

    try {
        // Lookup participant row id for an activity/user pair.
        // Params: (1) activity_id, (2) user_id.
        const participant = await dbGetL(
            'routes.admin.activities.attendance.selectParticipant',
            `SELECT id FROM participants WHERE activity_id = ? AND user_id = ?`,
            [activityId, userId]
        );
        if (!participant) return res.status(404).json({ error: 'Participant not found' });

        // Write attendance fields (admin-marked) to the participant row.
        await dbRunL(
            'routes.admin.activities.attendance.updateParticipantAttendance',
            // Update attendance fields for a participant (admin-marked).
            // Params: (1) attendance_status, (2) marked_by_admin_id, (3) participant_row_id.
            `UPDATE participants
             SET attendance_status = ?, attendance_marked_at = CURRENT_TIMESTAMP, attendance_marked_by = ?
             WHERE id = ?`,
            [attendanceStatus, req.user.id, participant.id]
        );

        res.json({ message: 'Attendance updated' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/admin/activities/:id/participants/export', authenticate, requireAdmin, async (req, res) => {
    const activityId = Number(req.params.id);
    if (!Number.isInteger(activityId)) return res.status(400).json({ error: 'Invalid activity id' });

    const csvEscape = (value) => {
        if (value === null || value === undefined) return '';
        const str = String(value);
        if (/[\",\n\r]/.test(str)) return `"${str.replace(/\"/g, '\"\"')}"`;
        return str;
    };

    try {
        // Validate activity exists before exporting participant CSV.
        // Params: (1) activity_id.
        const activity = await dbGetL('routes.admin.activities.export.selectActivity', `SELECT id, title FROM activities WHERE id = ?`, [activityId]);
        if (!activity) return res.status(404).json({ error: 'Activity not found' });

        // Export participant list for this activity (joined with users for profile fields).
        // Params: (1) activity_id.
        const rows = await dbAllL(
            'routes.admin.activities.export.selectParticipants',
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
            lines.push([
                csvEscape(r.user_id),
                csvEscape(r.name),
                csvEscape(r.email),
                csvEscape(r.university_id),
                csvEscape(r.department),
                csvEscape(r.status),
                csvEscape(r.skill_level),
                csvEscape(r.attendance_status),
                csvEscape(r.rsvp_timestamp)
            ].join(','));
        }

        const filename = `participants_activity_${activityId}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename=\"${filename}\"`);
        res.send(lines.join('\n'));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;

