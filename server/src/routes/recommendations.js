const express = require('express');

const { dbAllL, dbGetL } = require('../db');
const { authenticate } = require('../middleware/authenticate');
const {
    DAYS,
    activityTagsCsvSql,
    computeJaccard,
    computeSkillMatchScore,
    listForResponse,
    parseTagList,
    safeTimeZone,
    toKeySet,
    userInterestsCsvSql
} = require('../shared');

const router = express.Router();
// --- RECOMMENDATIONS ROUTES ---

router.get('/recommendations/activities', authenticate, async (req, res) => {
    try {
        const nowIso = new Date().toISOString();
        // Load my profile fields needed for ranking (interests/tags, skill, timezone/platform/language).
        // Params: (1) user_id.
        const user = await dbGetL(
            'routes.recommendations.activities.selectUserProfile',
            `SELECT ${userInterestsCsvSql('u')} as interests, u.skill_level, u.timezone, u.platform, u.language
             FROM users u WHERE u.id = ?`,
            [req.user.id]
        );
        if (!user) return res.status(404).json({ error: 'User not found' });

        const userTags = parseTagList(user.interests);
        const userTagList = Array.from(toKeySet(userTags));

        // Load tags from activities the user attended in the past (used to boost frequently attended topics).
        // Params: (1) user_id, (2) nowIso (only past activities where end_time < now).
        const past = await dbAllL('routes.recommendations.activities.selectPastActivityTags', `
            SELECT ${activityTagsCsvSql('a')} as tags
            FROM participants p
            JOIN activities a ON a.id = p.activity_id
            WHERE p.user_id = ? AND p.status = 'accepted' AND a.end_time < ?
        `, [req.user.id, nowIso]);

        const tagFreq = {};
        for (const row of past) {
            for (const t of toKeySet(parseTagList(row.tags))) {
                tagFreq[t] = (tagFreq[t] || 0) + 1;
            }
        }

        // Load weekly timetable blocks (busy times) for clash filtering.
        // Params: (1) user_id.
        const timetable = await dbAllL(
            'routes.recommendations.activities.selectUserTimetable',
            `SELECT day_of_week, start_time, end_time FROM timetable WHERE user_id = ?`,
            [req.user.id]
        );

        // Load weekly availability blocks for "can attend" filtering.
        // Params: (1) user_id.
        const availability = await dbAllL(
            'routes.recommendations.activities.selectUserAvailability',
            `SELECT day_of_week, start_time, end_time FROM availability WHERE user_id = ?`,
            [req.user.id]
        );

        const baseSql = `
            SELECT a.*,
                   COALESCE(tags.tags, '') as tags,
                   COALESCE(pc.participant_count, 0) as participant_count,
                   CASE myp.status WHEN 'waitlisted' THEN 'cancelled' ELSE myp.status END as my_rsvp_status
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
            LEFT JOIN participants myp ON myp.activity_id = a.id AND myp.user_id = ?
            WHERE a.end_time >= ? AND a.cancelled_at IS NULL
        `;

        const buildActivitiesSql = () => {
            // Strict Interest Filtering if user has interests
            if (userTagList.length > 0) {
                const placeholders = userTagList.map(() => '?').join(', ');
                return {
                    sql: `${baseSql}
                  AND EXISTS (
                    SELECT 1
                    FROM activity_tags at
                    JOIN tags t ON t.id = at.tag_id
                    WHERE at.activity_id = a.id
                      AND LOWER(t.name) IN (${placeholders})
                  )
                  ORDER BY a.start_time ASC
                  LIMIT 200`,
                    params: [req.user.id, nowIso, ...userTagList]
                };
            }
            // Fallback only if user has NO interests selected
            return { sql: `${baseSql} ORDER BY a.start_time ASC LIMIT 200`, params: [req.user.id, nowIso] };
        };

        let { sql: activitiesSql, params: activitiesParams } = buildActivitiesSql();
        // Load candidate upcoming activities (optionally restricted to user's selected interests).
        // Params: my_user_id, nowIso, ...(optional) interest tags.
        let activities = await dbAllL('routes.recommendations.activities.selectCandidateActivities', activitiesSql, activitiesParams);

        const parseTimeToMinutes = (t) => {
            if (!t) return null;
            const [h, m] = String(t).split(':').map(Number);
            if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
            return h * 60 + m;
        };

        const hasClash = (activity) => {
            const start = new Date(activity.start_time);
            const end = new Date(activity.end_time);
            if (isNaN(start.getTime()) || isNaN(end.getTime())) return false;

            const actDay = DAYS[start.getDay()];
            const actStartMins = start.getHours() * 60 + start.getMinutes();
            const actEndMins = end.getHours() * 60 + end.getMinutes();

            // 1. Check Timetable (Classes) - Must NOT overlap
            for (const cls of timetable) {
                if (cls.day_of_week !== actDay) continue;
                const clsStart = parseTimeToMinutes(cls.start_time);
                const clsEnd = parseTimeToMinutes(cls.end_time);
                if (clsStart === null || clsEnd === null) continue;
                // Overlap check
                if (Math.max(actStartMins, clsStart) < Math.min(actEndMins, clsEnd)) return true;
            }
            return false;
        };

        const isWithinAvailability = (activity) => {
            if (availability.length === 0) return true; // No constraints set

            const start = new Date(activity.start_time);
            const end = new Date(activity.end_time);
            if (isNaN(start.getTime()) || isNaN(end.getTime())) return false;

            const actDay = DAYS[start.getDay()];
            const actStartMins = start.getHours() * 60 + start.getMinutes();
            const actEndMins = end.getHours() * 60 + end.getMinutes();

            // Must overlap with at least one availability block for that day
            // Or strictly be contained? Usually "Available" means "I can do it then".
            // Let's go with: Must be fully contained in a free block? Or at least overlap?
            // "Not conflict" -> If I am available 9-5, an event 4-6 "conflicts" with my non-availability (6pm).
            // So strictly contained is safer.

            const dayBlocks = availability.filter(b => b.day_of_week === actDay);
            if (dayBlocks.length === 0) return false; // Not available this day

            for (const block of dayBlocks) {
                const bStart = parseTimeToMinutes(block.start_time);
                const bEnd = parseTimeToMinutes(block.end_time);
                // Check if activity is fully contained in this block
                if (actStartMins >= bStart && actEndMins <= bEnd) {
                    return true;
                }
            }
            return false;
        };

        const scored = activities
            .filter((a) => !a.my_rsvp_status || a.my_rsvp_status === 'cancelled')
            .filter((a) => !hasClash(a)) // STRICTLY EXCLUDE CLASS CLASHES
            .filter((a) => isWithinAvailability(a)) // STRICTLY EXCLUDE AVAILABILITY MISMATCH
            .map((a) => {
                const activityTags = parseTagList(a.tags);
                const similarity = computeJaccard(userTags, activityTags);

                let score = similarity * 10;
                const reasons = [];

                if (similarity > 0) reasons.push('Matches your interests');

                const activityTagKeys = toKeySet(activityTags);
                let historyBoost = 0;
                for (const tag of activityTagKeys) historyBoost += tagFreq[tag] ? Math.min(tagFreq[tag], 5) : 0;
                if (historyBoost > 0) {
                    score += historyBoost * 0.6;
                    reasons.push('Based on past attendance');
                }

                if (a.platform && user.platform) {
                    if (String(a.platform).trim().toLowerCase() === String(user.platform).trim().toLowerCase()) {
                        score += 2;
                        reasons.push('Platform match');
                    } else {
                        score -= 1;
                    }
                }

                if (a.language && user.language) {
                    if (String(a.language).trim().toLowerCase() === String(user.language).trim().toLowerCase()) {
                        score += 1;
                        reasons.push('Language match');
                    } else {
                        score -= 0.5;
                    }
                }

                if (a.timezone && user.timezone) {
                    if (safeTimeZone(a.timezone) === safeTimeZone(user.timezone)) {
                        score += 0.5;
                        reasons.push('Timezone match');
                    }
                }

                const skillBonus = computeSkillMatchScore(user.skill_level, a.skill_level);
                if (skillBonus !== 0) {
                    score += skillBonus;
                    reasons.push('Skill fit');
                }

                const capacity = Number(a.capacity) || 0;
                const count = Number(a.participant_count) || 0;
                if (capacity > 0) {
                    const fill = Math.min(count / capacity, 1);
                    score += fill * 0.5;
                }

                // No need to deduct for clash anymore as they are filtered out

                return { ...a, tags: listForResponse(activityTags), score: Number(score.toFixed(3)), reasons, schedule_clash: false };
            })
            .sort((x, y) => y.score - x.score)
            .slice(0, 10);

        res.json({ recommendations: scored, generated_at: nowIso });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/recommendations/players', authenticate, async (req, res) => {
    try {
        const nowIso = new Date().toISOString();
        // Load my profile fields needed for recommending people to connect with.
        // Params: (1) user_id.
        const me = await dbGetL(
            'routes.recommendations.players.selectMyProfile',
            `SELECT ${userInterestsCsvSql('u')} as interests, u.skill_level, u.timezone, u.platform, u.language
             FROM users u WHERE u.id = ?`,
            [req.user.id]
        );
        if (!me) return res.status(404).json({ error: 'User not found' });

        const myTags = parseTagList(me.interests);

        // Candidate users:
        // - students only (not admins)
        // - exclude myself
        // - exclude existing accepted/pending friendships
        // Also computes "common_past_attendance" by counting shared past accepted activities.
        // Params: (1) me_id, (2) nowIso, (3) me_id, (4..6) me_id for NOT IN friendships CASE/WHERE.
        const candidates = await dbAllL('routes.recommendations.players.selectCandidates', `
            SELECT u.id, u.name, u.email, u.department, u.university_id, u.avatar_url,
                   ${userInterestsCsvSql('u')} as interests,
                   u.timezone, u.language, u.platform, u.skill_level,
                   COALESCE((
                       SELECT COUNT(*)
                       FROM participants p1
                       JOIN participants p2 ON p1.activity_id = p2.activity_id
                       JOIN activities a ON a.id = p1.activity_id
                       WHERE p1.user_id = ? AND p2.user_id = u.id
                         AND p1.status = 'accepted' AND p2.status = 'accepted'
                         AND a.end_time < ?
                   ), 0) as common_past_attendance
            FROM users u
            WHERE u.id != ? AND u.role = 'student'
              AND u.id NOT IN (
                SELECT CASE
                    WHEN f.user_id_1 = ? THEN f.user_id_2
                    ELSE f.user_id_1
                END
                FROM friendships f
                WHERE (f.user_id_1 = ? OR f.user_id_2 = ?)
                  AND f.status IN ('accepted', 'pending')
              )
            LIMIT 80
        `, [req.user.id, nowIso, req.user.id, req.user.id, req.user.id, req.user.id]);

        const scored = candidates
            .map((u) => {
                const otherTags = parseTagList(u.interests);
                const similarity = computeJaccard(myTags, otherTags);

                let score = similarity * 10;
                const reasons = [];
                if (similarity > 0) reasons.push('Shared interests');

                const common = Number(u.common_past_attendance) || 0;
                if (common > 0) {
                    score += Math.min(common, 5) * 2;
                    reasons.push('You attended events together');
                }

                if (u.platform && me.platform) {
                    if (String(u.platform).trim().toLowerCase() === String(me.platform).trim().toLowerCase()) {
                        score += 1.5;
                        reasons.push('Platform match');
                    }
                }

                if (u.language && me.language) {
                    if (String(u.language).trim().toLowerCase() === String(me.language).trim().toLowerCase()) {
                        score += 1;
                        reasons.push('Language match');
                    }
                }

                if (u.timezone && me.timezone) {
                    if (safeTimeZone(u.timezone) === safeTimeZone(me.timezone)) {
                        score += 0.5;
                        reasons.push('Timezone match');
                    }
                }

                const skillBonus = computeSkillMatchScore(me.skill_level, u.skill_level);
                if (skillBonus !== 0) {
                    score += skillBonus * 0.75;
                    reasons.push('Skill fit');
                }

                return { ...u, interests: listForResponse(otherTags), score: Number(score.toFixed(3)), reasons };
            })
            .sort((a, b) => b.score - a.score)
            .slice(0, 10);

        res.json({ recommendations: scored, generated_at: nowIso });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
