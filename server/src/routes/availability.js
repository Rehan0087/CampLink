const express = require('express');

const { dbAllL, dbGetL, dbRun, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');
const { safeTimeZone } = require('../shared');

const router = express.Router();
// --- AVAILABILITY ROUTES ---

const isValidDay = (day) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].includes(day);
const isValidTime = (t) => typeof t === 'string' && /^\d{2}:\d{2}$/.test(t);

const timeToMinutes = (t) => {
    const [h, m] = String(t).split(':').map(Number);
    return h * 60 + m;
};

router.get('/availability', authenticate, async (req, res) => {
    try {
        // List availability blocks for the current user.
        // Params: (1) user_id.
        const rows = await dbAllL(
            'routes.availability.listForUser',
            `SELECT * FROM availability WHERE user_id = ? ORDER BY day_of_week, start_time`,
            [req.user.id]
        );
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/availability', authenticate, async (req, res) => {
    const { day_of_week, start_time, end_time } = req.body;
    if (!isValidDay(day_of_week) || !isValidTime(start_time) || !isValidTime(end_time)) {
        return res.status(400).json({ error: 'Invalid day/time format' });
    }

    const startMins = timeToMinutes(start_time);
    const endMins = timeToMinutes(end_time);
    if (!(startMins < endMins)) return res.status(400).json({ error: 'start_time must be before end_time' });

    try {
        // Check for an overlapping availability block for the same user/day.
        // Overlap logic: NOT (existing ends before new starts OR existing starts after new ends).
        // Params: (1) user_id, (2) day_of_week, (3) new_start_time, (4) new_end_time.
        const overlap = await dbGetL('routes.availability.create.checkOverlap', `
            SELECT 1
            FROM availability
            WHERE user_id = ? AND day_of_week = ?
              AND NOT (end_time <= ? OR start_time >= ?)
            LIMIT 1
        `, [req.user.id, day_of_week, start_time, end_time]);

        if (overlap) return res.status(409).json({ error: 'Availability overlaps an existing block' });

        const result = await dbRunL(
            'routes.availability.create.insert',
            // Insert a new availability block.
            // Params: (1) user_id, (2) day_of_week, (3) start_time, (4) end_time.
            `INSERT INTO availability (user_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)`,
            [req.user.id, day_of_week, start_time, end_time]
        );
        res.status(201).json({ message: 'Availability added', id: result.lastID });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/availability/:id', authenticate, async (req, res) => {
    try {
        const result = await dbRunL(
            'routes.availability.deleteForUser',
            // Delete one availability block, but only if it belongs to the current user.
            // Params: (1) availability_id, (2) user_id.
            `DELETE FROM availability WHERE id = ? AND user_id = ?`,
            [req.params.id, req.user.id]
        );
        if (result.changes === 0) return res.status(404).json({ error: 'Not found' });
        res.json({ message: 'Availability removed' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/availability/replace', authenticate, async (req, res) => {
    const { blocks } = req.body || {};
    if (!Array.isArray(blocks)) return res.status(400).json({ error: 'blocks must be an array' });

    for (const b of blocks) {
        if (!isValidDay(b.day_of_week) || !isValidTime(b.start_time) || !isValidTime(b.end_time)) {
            return res.status(400).json({ error: 'Invalid block format' });
        }
        if (!(timeToMinutes(b.start_time) < timeToMinutes(b.end_time))) {
            return res.status(400).json({ error: 'All blocks must have start_time < end_time' });
        }
    }

    try {
        // Replace all availability blocks for the current user in one transaction.
        // This avoids partial updates if any insert fails.
        await dbRun('BEGIN');
        // Clear existing blocks first.
        // Params: (1) user_id.
        await dbRunL('routes.availability.replace.clear', `DELETE FROM availability WHERE user_id = ?`, [req.user.id]);

        for (const b of blocks) {
            await dbRunL(
                'routes.availability.replace.insert',
                // Insert a replacement block.
                // Params: (1) user_id, (2) day_of_week, (3) start_time, (4) end_time.
                `INSERT INTO availability (user_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)`,
                [req.user.id, b.day_of_week, b.start_time, b.end_time]
            );
        }

        await dbRun('COMMIT');
        res.json({ message: 'Availability replaced' });
    } catch (err) {
        try { await dbRun('ROLLBACK'); } catch { /* ignore */ }
        res.status(500).json({ error: err.message });
    }
});

router.post('/availability/suggestions', authenticate, async (req, res) => {
    const {
        user_ids,
        activity_id,
        duration_minutes = 60,
        days_ahead = 7,
        step_minutes = 30,
        time_zone
    } = req.body || {};

    const duration = Number(duration_minutes);
    const daysAhead = Number(days_ahead);
    const step = Number(step_minutes);

    if (!Number.isFinite(duration) || duration <= 0 || duration > 8 * 60) {
        return res.status(400).json({ error: 'duration_minutes must be between 1 and 480' });
    }
    if (!Number.isFinite(daysAhead) || daysAhead <= 0 || daysAhead > 30) {
        return res.status(400).json({ error: 'days_ahead must be between 1 and 30' });
    }
    if (!Number.isFinite(step) || step <= 0 || step > 180) {
        return res.status(400).json({ error: 'step_minutes must be between 1 and 180' });
    }

    try {
        // Read the current user's timezone (fallback for output formatting).
        // Params: (1) user_id.
        const me = await dbGetL('routes.availability.suggestions.selectMyTimezone', `SELECT timezone FROM users WHERE id = ?`, [req.user.id]);
        const outputTz = safeTimeZone(time_zone || me?.timezone || 'UTC');

        const ids = new Set();
        ids.add(req.user.id);

        if (activity_id) {
            // If activity_id is provided, include the organizer + accepted participants as the "group" to schedule.
            // Params: (1) activity_id.
            const activity = await dbGetL('routes.availability.suggestions.selectActivityOrganizer', `SELECT organizer_id FROM activities WHERE id = ?`, [activity_id]);
            if (!activity) return res.status(404).json({ error: 'Activity not found' });

            if (activity.organizer_id) ids.add(activity.organizer_id);
            // Load accepted participants for the activity.
            // Params: (1) activity_id.
            const participants = await dbAllL(
                'routes.availability.suggestions.selectAcceptedParticipants',
                `SELECT user_id FROM participants WHERE activity_id = ? AND status = 'accepted'`,
                [activity_id]
            );
            for (const p of participants) ids.add(p.user_id);
        } else if (Array.isArray(user_ids)) {
            for (const id of user_ids) {
                const n = Number(id);
                if (Number.isFinite(n) && n > 0) ids.add(n);
            }
        } else {
            return res.status(400).json({ error: 'Provide user_ids (array) or activity_id' });
        }

        const idList = Array.from(ids);
        const placeholders = idList.map(() => '?').join(', ');

        const users = await dbAllL(
            'routes.availability.suggestions.selectUsersById',
            // Fetch user display info (name + timezone) for each participant considered.
            // Params: (1..N) user ids.
            `SELECT id, name, timezone FROM users WHERE id IN (${placeholders})`,
            idList
        );

        const availabilityRows = await dbAllL(
            'routes.availability.suggestions.selectAvailabilityByUserId',
            // Fetch each user's availability blocks (recurring weekly).
            // Params: (1..N) user ids.
            `SELECT user_id, day_of_week, start_time, end_time FROM availability WHERE user_id IN (${placeholders})`,
            idList
        );

        const timetableRows = await dbAllL(
            'routes.availability.suggestions.selectTimetableByUserId',
            // Fetch each user's busy/class timetable blocks (recurring weekly).
            // Params: (1..N) user ids.
            `SELECT user_id, day_of_week, start_time, end_time FROM timetable WHERE user_id IN (${placeholders})`,
            idList
        );

        const buildMap = (rows) => {
            const map = new Map(); // userId -> day -> blocks
            for (const r of rows) {
                const userId = Number(r.user_id);
                if (!map.has(userId)) map.set(userId, new Map());
                const dayMap = map.get(userId);
                if (!dayMap.has(r.day_of_week)) dayMap.set(r.day_of_week, []);
                dayMap.get(r.day_of_week).push({
                    start: timeToMinutes(r.start_time),
                    end: timeToMinutes(r.end_time)
                });
            }
            for (const [, dayMap] of map) {
                for (const [day, blocks] of dayMap) {
                    dayMap.set(day, blocks.sort((a, b) => a.start - b.start));
                }
            }
            return map;
        };

        const availabilityMap = buildMap(availabilityRows);
        const busyMap = buildMap(timetableRows);

        const usersMissingAvailability = users
            .filter((u) => !(availabilityMap.get(u.id) && Array.from(availabilityMap.get(u.id).values()).some((v) => v.length > 0)))
            .map((u) => u.id);

        const dtfCache = new Map();
        const getZonedInfo = (date, tz) => {
            const zone = safeTimeZone(tz);
            if (!dtfCache.has(zone)) {
                dtfCache.set(zone, new Intl.DateTimeFormat('en-US', {
                    timeZone: zone,
                    weekday: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false
                }));
            }
            const parts = dtfCache.get(zone).formatToParts(date);
            const get = (type) => parts.find((p) => p.type === type)?.value;
            const weekday = get('weekday');
            const hour = Number(get('hour'));
            const minute = Number(get('minute'));
            return { weekday, minutes: hour * 60 + minute, timeZone: zone };
        };

        const fmtCache = new Map();
        const formatInTz = (date, tz) => {
            const zone = safeTimeZone(tz);
            if (!fmtCache.has(zone)) {
                fmtCache.set(zone, new Intl.DateTimeFormat('sv-SE', {
                    timeZone: zone,
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false
                }));
            }
            return fmtCache.get(zone).format(date).replace(' ', 'T');
        };

        const now = Date.now();
        const end = now + daysAhead * 24 * 60 * 60 * 1000;
        const stepMs = step * 60 * 1000;
        const durationMs = duration * 60 * 1000;

        const roundedStart = Math.ceil(now / stepMs) * stepMs;
        const suggestions = [];

        for (let t = roundedStart; t + durationMs <= end; t += stepMs) {
            const start = new Date(t);
            const endDate = new Date(t + durationMs);

            const availableUserIds = [];

            for (const u of users) {
                const tz = safeTimeZone(u.timezone || 'UTC');
                const startInfo = getZonedInfo(start, tz);
                const endInfo = getZonedInfo(endDate, tz);
                if (startInfo.weekday !== endInfo.weekday) continue;

                const dayAvail = availabilityMap.get(u.id)?.get(startInfo.weekday) || [];
                if (dayAvail.length === 0) continue;

                const slotStart = startInfo.minutes;
                const slotEnd = endInfo.minutes;
                if (!(slotStart < slotEnd)) continue;

                let fits = false;
                for (const b of dayAvail) {
                    if (b.start <= slotStart && b.end >= slotEnd) {
                        fits = true;
                        break;
                    }
                }
                if (!fits) continue;

                const dayBusy = busyMap.get(u.id)?.get(startInfo.weekday) || [];
                let clashes = false;
                for (const b of dayBusy) {
                    if (Math.max(slotStart, b.start) < Math.min(slotEnd, b.end)) {
                        clashes = true;
                        break;
                    }
                }
                if (clashes) continue;

                availableUserIds.push(u.id);
            }

            if (availableUserIds.length === 0) continue;
            suggestions.push({
                start_time_utc: start.toISOString(),
                end_time_utc: endDate.toISOString(),
                start_time_local: formatInTz(start, outputTz),
                end_time_local: formatInTz(endDate, outputTz),
                time_zone: outputTz,
                available_user_ids: availableUserIds,
                available_count: availableUserIds.length
            });

            if (suggestions.length >= 250) break;
        }

        suggestions.sort((a, b) => b.available_count - a.available_count || a.start_time_utc.localeCompare(b.start_time_utc));

        res.json({
            suggestions: suggestions.slice(0, 20),
            users: users.map((u) => ({ id: u.id, name: u.name, timezone: safeTimeZone(u.timezone || 'UTC') })),
            users_missing_availability: usersMissingAvailability
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;

