const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');
const serverRoot = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../../src/config');
const dbPath = resolveDbPath();
const schemaPath = path.resolve(__dirname, '..', 'schema.sql');

console.log(`Connected to the SQLite database at ${dbPath}`);
const db = new sqlite3.Database(dbPath);

const run = (sql, params = []) => new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
        if (err) reject(err);
        else resolve(this);
    });
});

const get = (sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
    });
});

const all = (sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
    });
});

const exec = (sql) => new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
        if (err) reject(err);
        else resolve();
    });
});

const parseList = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);

    const str = String(value).trim();
    if (!str) return [];

    try {
        const parsed = JSON.parse(str);
        if (Array.isArray(parsed)) return parsed.map(String).map((s) => s.trim()).filter(Boolean);
    } catch { /* ignore */ }

    return str.split(',').map((s) => s.trim()).filter(Boolean);
};

const normalizeUnique = (value) => {
    const raw = parseList(value);
    const out = [];
    const seen = new Set();
    for (const item of raw) {
        const name = String(item).trim();
        if (!name) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(name);
    }
    return out;
};

async function init() {
    try {
        const seedOnly = String(process.env.SEED_ONLY || '').trim().toLowerCase() === 'true';
        const seedIfEmpty = String(process.env.SEED_IF_EMPTY || '').trim().toLowerCase() === 'true';
        const forceSeed = String(process.env.FORCE_SEED || '').trim().toLowerCase() === 'true';

        if (seedOnly) {
            console.log('SEED_ONLY=true; skipping schema reset.');
            await exec('PRAGMA foreign_keys = ON;');
        } else {
            // 1. Apply Schema (reset + recreate)
            console.log('Applying schema...');
            const schema = fs.readFileSync(schemaPath, 'utf8');
            await exec('PRAGMA foreign_keys = OFF;');
            await exec(schema);
            await exec('PRAGMA foreign_keys = ON;');
            console.log('Tables created successfully.');
        }

        if (seedOnly && seedIfEmpty && !forceSeed) {
            const usersTable = await get(
                `SELECT name FROM sqlite_master WHERE type='table' AND name='users' LIMIT 1`
            );
            if (!usersTable) {
                console.log('No users table found; run bootstrap/migrate before seeding.');
                return;
            }

            const existing = await get(`SELECT COUNT(*) as count FROM users`);
            if ((existing?.count || 0) > 0) {
                console.log('Database already has users; skipping demo seed.');
                return;
            }
        }

        // 2. Seed Users
        console.log('Seeding users...');
        const passwordHash = await bcrypt.hash('password123', 10);
        const timezones = ['UTC', 'Asia/Dhaka'];
        const platforms = ['In-person', 'Discord', 'Zoom', 'Google Meet'];
        const languages = ['en', 'bn'];
        const skillLevels = ['beginner', 'intermediate', 'advanced'];
        const users = [
            { name: 'Admin User', email: 'admin@uni.edu', role: 'admin', department: 'Administration', university_id: 'ADM-001', timezone: 'UTC', language: 'en', platform: 'In-person', skill_level: 'advanced' },
            { name: 'John Doe', email: 'john@uni.edu', role: 'student', department: 'Computer Science', university_id: '0112330001', timezone: timezones[1], language: 'en', platform: 'Discord', skill_level: 'intermediate' },
            { name: 'Jane Smith', email: 'jane@uni.edu', role: 'student', department: 'Physics', university_id: '0112330002', timezone: timezones[1], language: 'en', platform: 'Zoom', skill_level: 'advanced' },
            { name: 'Alice Johnson', email: 'alice@uni.edu', role: 'student', department: 'Mathematics', university_id: '0112330003', timezone: timezones[1], language: 'en', platform: 'In-person', skill_level: 'intermediate' },
            { name: 'Bob Williams', email: 'bob@uni.edu', role: 'student', department: 'Computer Science', university_id: '0112330004', timezone: timezones[1], language: 'en', platform: 'Discord', skill_level: 'beginner' },
            { name: 'Charlie Brown', email: 'charlie@uni.edu', role: 'student', department: 'BBA', university_id: '0112330005', timezone: timezones[1], language: 'en', platform: 'Google Meet', skill_level: 'intermediate' },
            { name: 'David Lee', email: 'david@uni.edu', role: 'student', department: 'EEE', university_id: '0112330006', timezone: timezones[1], language: 'en', platform: 'In-person', skill_level: 'intermediate' },
            { name: 'Eva Green', email: 'eva@uni.edu', role: 'student', department: 'Bio-Chem', university_id: '0112330007', timezone: timezones[1], language: 'en', platform: 'Zoom', skill_level: 'beginner' }
        ];

        // Add some random users
        const depts = ['Computer Science', 'Physics', 'BBA', 'EEE', 'ARCH', 'English', 'Economics'];
        for (let i = 8; i <= 20; i++) {
            users.push({
                name: `Student ${i}`,
                email: `student${i}@uni.edu`,
                role: 'student',
                department: depts[i % depts.length],
                university_id: `01123300${i < 10 ? '0' + i : i}`,
                timezone: timezones[i % timezones.length],
                language: languages[i % languages.length],
                platform: platforms[i % platforms.length],
                skill_level: skillLevels[i % skillLevels.length]
            });
        }

        for (const user of users) {
            await run(
                'INSERT OR IGNORE INTO users (name, email, password, role, department, university_id, participation_score, timezone, language, platform, skill_level) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    user.name,
                    user.email,
                    passwordHash,
                    user.role,
                    user.department,
                    user.university_id,
                    Math.floor(Math.random() * 20) + 80,
                    user.timezone ?? 'UTC',
                    user.language ?? 'en',
                    user.platform ?? null,
                    user.skill_level ?? 'intermediate'
                ]
            );
        }
        console.log(`Users seeded (${users.length}).`);

        // Get IDs for reference
        const john = await get("SELECT id FROM users WHERE email = 'john@uni.edu'");
        const jane = await get("SELECT id FROM users WHERE email = 'jane@uni.edu'");
        const admin = await get("SELECT id FROM users WHERE email = 'admin@uni.edu'");
        const allUsers = await all("SELECT id, name, email FROM users WHERE role = 'student'");

        const userIdByEmail = new Map(allUsers.map((u) => [u.email, u.id]));
        if (admin?.id) userIdByEmail.set('admin@uni.edu', admin.id);

        const requireUserId = (email) => {
            const id = userIdByEmail.get(email);
            if (!id) throw new Error(`Missing seeded user for ${email}`);
            return id;
        };

        // 2.5 Seed Interests
        console.log('Seeding interests...');
        const ensureUserInterests = async (userId, interests) => {
            const names = normalizeUnique(interests);
            for (const name of names) {
                await run(`INSERT OR IGNORE INTO interests (name) VALUES (?)`, [name]);
                await run(
                    `INSERT OR IGNORE INTO user_interests (user_id, interest_id)
                     SELECT ?, id FROM interests WHERE name = ?`,
                    [userId, name]
                );
            }
        };

        const interestPool = [
            'Sports',
            'Football',
            'Basketball',
            'Education',
            'Workshop',
            'Study',
            'Social',
            'Arts',
            'Music',
            'Business',
            'Health',
            'Yoga',
            'Esports',
            'Gaming',
            'Tour',
            'Travel',
            'Photography'
        ];

        await ensureUserInterests(admin.id, ['Administration', 'Sports', 'Education']);
        await ensureUserInterests(john.id, ['Sports', 'Football', 'Education', 'Esports', 'Gaming']);
        await ensureUserInterests(jane.id, ['Education', 'Arts', 'Health', 'Yoga']);
        await ensureUserInterests(requireUserId('alice@uni.edu'), ['Education', 'Study', 'Arts']);
        await ensureUserInterests(requireUserId('bob@uni.edu'), ['Sports', 'Basketball', 'Esports', 'Gaming']);
        await ensureUserInterests(requireUserId('charlie@uni.edu'), ['Business', 'Social']);
        await ensureUserInterests(requireUserId('david@uni.edu'), ['Education', 'Gaming', 'Esports']);
        await ensureUserInterests(requireUserId('eva@uni.edu'), ['Health', 'Arts', 'Social']);

        for (const u of allUsers) {
            if (['john@uni.edu', 'jane@uni.edu', 'alice@uni.edu', 'bob@uni.edu', 'charlie@uni.edu', 'david@uni.edu', 'eva@uni.edu'].includes(u.email)) continue;
            const num = 2 + Math.floor(Math.random() * 3);
            const picked = [...interestPool].sort(() => 0.5 - Math.random()).slice(0, num);
            await ensureUserInterests(u.id, picked);
        }
        console.log('Interests seeded.');

        // 2.6 Seed moderation flags (admin features)
        console.log('Seeding moderation flags...');
        const suspendedUserId = requireUserId('student20@uni.edu');
        const suspendedUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        await run(
            `UPDATE users
             SET is_suspended = 1, suspended_until = ?, suspend_reason = ?
             WHERE id = ?`,
            [suspendedUntil, 'Demo: policy violation', suspendedUserId]
        );
        const messagingBlockedUserId = requireUserId('student19@uni.edu');
        await run(`UPDATE users SET is_messaging_blocked = 1 WHERE id = ?`, [messagingBlockedUserId]);
        console.log('Moderation flags seeded.');

        // 3. Seed Activities
        console.log('Seeding activities...');
        const now = new Date();
        const dayIndex = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
        const nextDayAt = (dayName, hour, minute = 0, weekOffset = 0) => {
            const idx = dayIndex[dayName];
            if (!Number.isInteger(idx)) throw new Error(`Invalid day name: ${dayName}`);
            const base = new Date(now);
            const current = base.getDay();
            let delta = (idx - current + 7) % 7;
            if (delta === 0) delta = 7;
            delta += weekOffset * 7;
            base.setDate(base.getDate() + delta);
            base.setHours(hour, minute, 0, 0);
            return base;
        };

        const addHours = (d, hours) => {
            const out = new Date(d);
            out.setHours(out.getHours() + hours);
            return out;
        };

        const makePastAt = (daysAgo, hour, durationHours) => {
            const start = new Date(now);
            start.setDate(start.getDate() - daysAgo);
            start.setHours(hour, 0, 0, 0);
            return { start, end: addHours(start, durationHours) };
        };

        const activitiesToSeed = [
            {
                title: 'Varsity Football Match',
                desc: 'Inter-department friendly football match. Bring your gear!',
                location: 'Main Field',
                tags: ['Sports', 'Football'],
                slot: { start: nextDayAt('Monday', 14, 0), end: addHours(nextDayAt('Monday', 14, 0), 2) },
                capacity: 22,
                organizerId: requireUserId('john@uni.edu'),
                autoTeam: true,
                department: 'Sports',
                skill_level: 'intermediate',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard'
            },
            {
                title: 'Intro to Python Workshop',
                desc: 'Learn the basics of Python programming. Laptop required.',
                location: 'Room 402',
                tags: ['Education', 'Workshop'],
                slot: { start: nextDayAt('Wednesday', 14, 0), end: addHours(nextDayAt('Wednesday', 14, 0), 2) },
                capacity: 30,
                organizerId: requireUserId('alice@uni.edu'),
                autoTeam: false,
                department: 'Computer Science',
                skill_level: 'beginner',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard'
            },
            {
                title: 'Debate Club Meetup',
                desc: 'Weekly debate practice session. Topic: AI Ethics.',
                location: 'Auditorium',
                tags: ['Social'],
                slot: { start: nextDayAt('Thursday', 15, 0), end: addHours(nextDayAt('Thursday', 15, 0), 2) },
                capacity: 40,
                organizerId: requireUserId('charlie@uni.edu'),
                autoTeam: false,
                department: 'Arts',
                skill_level: 'intermediate',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard'
            },
            {
                title: 'Basketball Tournament',
                desc: '3v3 Basketball tournament. Winners get prizes!',
                location: 'Indoor Court',
                tags: ['Sports', 'Basketball'],
                slot: { start: nextDayAt('Friday', 10, 30), end: addHours(nextDayAt('Friday', 10, 30), 3) },
                capacity: 24,
                organizerId: requireUserId('bob@uni.edu'),
                autoTeam: true,
                department: 'Sports',
                skill_level: 'intermediate',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard',
                prizes: [
                    { rank: 1, type: 'trophy', title: 'Champion Trophy', description: 'Gold trophy + medals', value: null, currency: null },
                    { rank: 2, type: 'prize', title: 'Runner-up Prize', description: 'Gift hamper', value: 1000, currency: 'BDT' },
                    { rank: 3, type: 'prize', title: 'Best Player Award', description: 'Certificate + small gift', value: 500, currency: 'BDT' }
                ]
            },
            {
                title: 'Physics Study Group',
                desc: 'Group study for the upcoming midterm. Bring questions and past papers.',
                location: 'Library 2nd Floor',
                tags: ['Education', 'Study'],
                slot: { start: nextDayAt('Monday', 16, 0), end: addHours(nextDayAt('Monday', 16, 0), 2) },
                capacity: 12,
                organizerId: requireUserId('jane@uni.edu'),
                autoTeam: false,
                department: 'Physics',
                skill_level: 'intermediate',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard'
            },
            {
                title: 'Music Jam Session',
                desc: 'Open mic night for musicians and singers.',
                location: 'Student Lounge',
                tags: ['Arts', 'Music', 'Social'],
                slot: { start: nextDayAt('Saturday', 17, 0), end: addHours(nextDayAt('Saturday', 17, 0), 2) },
                capacity: 30,
                organizerId: requireUserId('eva@uni.edu'),
                autoTeam: false,
                department: 'Arts',
                skill_level: 'beginner',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard'
            },
            {
                title: 'Startup Pitch Night',
                desc: 'Pitch your ideas to industry experts.',
                location: 'Convention Center',
                tags: ['Business', 'Social'],
                slot: { start: nextDayAt('Tuesday', 16, 0), end: addHours(nextDayAt('Tuesday', 16, 0), 2) },
                capacity: 60,
                organizerId: requireUserId('charlie@uni.edu'),
                autoTeam: false,
                department: 'BBA',
                skill_level: 'intermediate',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard',
                prizes: [
                    { rank: 1, type: 'trophy', title: 'Best Pitch Trophy', description: 'Trophy + certificate', value: null, currency: null },
                    { rank: 1, type: 'prize', title: 'Seed Grant (Demo)', description: 'Demo prize amount', value: 5000, currency: 'BDT' }
                ]
            },
            {
                title: 'Yoga & Meditation',
                desc: 'Relax and de-stress before finals.',
                location: 'Gym',
                tags: ['Health', 'Yoga'],
                slot: { start: nextDayAt('Wednesday', 16, 0), end: addHours(nextDayAt('Wednesday', 16, 0), 1) },
                capacity: 25,
                organizerId: requireUserId('eva@uni.edu'),
                autoTeam: false,
                department: 'Health',
                skill_level: 'beginner',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard'
            },
            {
                title: 'Valorant Scrim Night',
                desc: 'Casual Valorant scrims. Voice chat required.',
                location: 'Online',
                tags: ['Esports', 'Gaming', 'Social'],
                slot: { start: nextDayAt('Friday', 13, 0), end: addHours(nextDayAt('Friday', 13, 0), 2) },
                capacity: 10,
                organizerId: requireUserId('david@uni.edu'),
                autoTeam: true,
                department: 'Computer Science',
                skill_level: 'intermediate',
                platform: 'Discord',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard',
                esports: { game_name: 'Valorant' },
                prizes: [
                    { rank: 1, type: 'trophy', title: 'Scrim Winners (Badge)', description: 'Demo trophy/badge', value: null, currency: null }
                ]
            },
            {
                title: 'Weekend City Tour (2D1N)',
                desc: 'A short 2-day city tour with food, museums, and photography spots.',
                location: 'Downtown + Museum District',
                tags: ['Tour', 'Travel', 'Photography', 'Social'],
                slot: { start: nextDayAt('Saturday', 8, 0, 1), end: addHours(nextDayAt('Saturday', 8, 0, 1), 30) },
                capacity: 18,
                organizerId: requireUserId('admin@uni.edu'),
                autoTeam: false,
                department: 'Administration',
                skill_level: 'beginner',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'tour',
                tour: {
                    objective: 'Build community through shared travel experiences.',
                    target_audience: 'All departments',
                    safety_measures: 'Buddy system, emergency contact list, first-aid kit, group check-ins.',
                    outcomes: 'New friends, photos, and memories.',
                    transport_mode: 'Bus',
                    accommodation_details: '1 night at a budget hotel (shared rooms).',
                    days: [
                        { day: 1, activities: 'Meet at campus gate • Museum tour • Street food crawl • Sunset photo walk' },
                        { day: 2, activities: 'Breakfast • City park • Local market • Return to campus' }
                    ],
                    budget: [
                        { item: 'Transport (bus)', cost: 600 },
                        { item: 'Hotel (shared room)', cost: 1200 },
                        { item: 'Museum tickets', cost: 200 },
                        { item: 'Snacks + water', cost: 150 }
                    ]
                }
            },
            {
                title: 'Last Week: Football Practice (Past)',
                desc: 'Practice session (seeded past activity for recommendations).',
                location: 'Main Field',
                tags: ['Sports', 'Football'],
                slot: makePastAt(6, 15, 2),
                capacity: 18,
                organizerId: requireUserId('john@uni.edu'),
                autoTeam: true,
                department: 'Sports',
                skill_level: 'beginner',
                platform: 'In-person',
                language: 'en',
                timezone: 'Asia/Dhaka',
                type: 'standard'
            }
        ];

        const createdActivities = [];
        for (const item of activitiesToSeed) {
            const insert = await run(
                `
                INSERT INTO activities
                    (title, description, location, start_time, end_time, capacity, organizer_id, auto_team_formation, platform, language, timezone, skill_level, department, type)
                VALUES
                    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
                [
                    item.title,
                    item.desc,
                    item.location,
                    item.slot.start.toISOString(),
                    item.slot.end.toISOString(),
                    item.capacity,
                    item.organizerId,
                    item.autoTeam ? 1 : 0,
                    item.platform ?? null,
                    item.language ?? null,
                    item.timezone ?? null,
                    item.skill_level ?? null,
                    item.department ?? null,
                    item.type === 'tour' ? 'tour' : 'standard'
                ]
            );

            const activityId = insert.lastID;
            createdActivities.push({ ...item, id: activityId });

            const tagNames = normalizeUnique(item.tags);
            for (const tagName of tagNames) {
                await run(`INSERT OR IGNORE INTO tags (name) VALUES (?)`, [tagName]);
                const tagRow = await get(`SELECT id FROM tags WHERE name = ?`, [tagName]);
                if (!tagRow?.id) continue;
                await run(`INSERT OR IGNORE INTO activity_tags (activity_id, tag_id) VALUES (?, ?)`, [activityId, tagRow.id]);
            }

            if (item.type === 'tour' && item.tour) {
                await run(
                    `INSERT OR REPLACE INTO activity_tours
                        (activity_id, objective, target_audience, safety_measures, outcomes, transport_mode, accommodation_details)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                        activityId,
                        item.tour.objective ?? null,
                        item.tour.target_audience ?? null,
                        item.tour.safety_measures ?? null,
                        item.tour.outcomes ?? null,
                        item.tour.transport_mode ?? null,
                        item.tour.accommodation_details ?? null
                    ]
                );

                const days = Array.isArray(item.tour.days) ? item.tour.days : [];
                for (let i = 0; i < days.length; i++) {
                    const day = days[i];
                    const dayNumber = Number.isInteger(day?.day) ? day.day : i + 1;
                    const activitiesText = String(day?.activities ?? '').trim();
                    if (!activitiesText) continue;
                    await run(`INSERT OR IGNORE INTO activity_tour_days (activity_id, day_number, activities) VALUES (?, ?, ?)`, [
                        activityId,
                        dayNumber,
                        activitiesText
                    ]);
                }

                const budget = Array.isArray(item.tour.budget) ? item.tour.budget : [];
                for (let i = 0; i < budget.length; i++) {
                    const b = budget[i];
                    const label = String(b?.item ?? '').trim();
                    if (!label) continue;
                    const costRaw = b?.cost;
                    const cost = costRaw === null || costRaw === undefined || costRaw === '' ? null : Number.parseFloat(costRaw);
                    await run(
                        `INSERT OR IGNORE INTO activity_tour_budget_items (activity_id, sort_order, item, cost) VALUES (?, ?, ?, ?)`,
                        [activityId, i, label, Number.isFinite(cost) ? cost : null]
                    );
                }
            }

            if (item.esports?.game_name) {
                await run(`INSERT OR REPLACE INTO activity_esports (activity_id, game_name) VALUES (?, ?)`, [activityId, item.esports.game_name]);
            }

            const prizes = Array.isArray(item.prizes) ? item.prizes : [];
            for (let i = 0; i < prizes.length; i++) {
                const p = prizes[i];
                const title = String(p?.title ?? '').trim();
                if (!title) continue;
                const type = String(p?.type ?? '').trim().toLowerCase() === 'prize' ? 'prize' : 'trophy';
                const rank = Number.isInteger(Number(p?.rank)) && Number(p.rank) > 0 ? Math.trunc(Number(p.rank)) : i + 1;
                const description = typeof p?.description === 'string' && p.description.trim() ? p.description.trim() : null;
                const currency = typeof p?.currency === 'string' && p.currency.trim() ? p.currency.trim() : null;
                const rawValue = p?.value;
                const value = rawValue === null || rawValue === undefined || rawValue === '' ? null : Number.parseFloat(rawValue);
                await run(
                    `INSERT INTO activity_prizes (activity_id, rank, type, title, description, value, currency)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [activityId, rank, type, title, description, Number.isFinite(value) ? value : null, currency]
                );
            }
        }
        console.log('Activities seeded.');

        // 4. Seed Participants
        console.log('Seeding participants...');
        const activities = await all("SELECT id, capacity FROM activities");
        for (const activity of activities) {
            // Randomly add 3-8 participants per activity
            const numParticipants = 3 + Math.floor(Math.random() * 5);

            const acceptedRow = await get(
                `SELECT COUNT(*) as count FROM participants WHERE activity_id = ? AND status = 'accepted'`,
                [activity.id]
            );
            let remaining = Math.max(0, (activity.capacity || 0) - (acceptedRow?.count || 0));
            if (remaining === 0) continue;

            const shuffledUsers = [...allUsers].sort(() => 0.5 - Math.random());
            const selectedUsers = shuffledUsers.slice(0, Math.min(numParticipants, shuffledUsers.length));

            for (const user of selectedUsers) {
                if (remaining <= 0) break;
                const skill = ['beginner', 'intermediate', 'advanced'][Math.floor(Math.random() * 3)];
                const inserted = await run(`
                    INSERT OR IGNORE INTO participants (user_id, activity_id, status, skill_level)
                    VALUES (?, ?, 'accepted', ?)
                `, [user.id, activity.id, skill]);
                if (inserted?.changes > 0) remaining -= 1;
            }
        }
        console.log('Participants seeded.');

        // Ensure key users are participants in a few activities for demos (chat, teams, reminders, invites)
        const idByTitle = new Map(createdActivities.map((a) => [a.title, a.id]));
        const ensureParticipant = async (userId, activityId, skill = 'intermediate') => {
            if (!userId || !activityId) return;
            const capRow = await get(`SELECT capacity FROM activities WHERE id = ?`, [activityId]);
            const acceptedRow = await get(
                `SELECT COUNT(*) as count FROM participants WHERE activity_id = ? AND status = 'accepted'`,
                [activityId]
            );
            if ((capRow?.capacity || 0) > 0 && (acceptedRow?.count || 0) >= capRow.capacity) return;
            await run(
                `INSERT OR IGNORE INTO participants (user_id, activity_id, status, skill_level) VALUES (?, ?, 'accepted', ?)`,
                [userId, activityId, skill]
            );
        };

        const footballId = idByTitle.get('Varsity Football Match');
        const pythonId = idByTitle.get('Intro to Python Workshop');
        const valorantId = idByTitle.get('Valorant Scrim Night');
        const tourId = idByTitle.get('Weekend City Tour (2D1N)');

        if (footballId) {
            await ensureParticipant(john.id, footballId, 'intermediate');
            await ensureParticipant(jane.id, footballId, 'beginner');
            await ensureParticipant(requireUserId('bob@uni.edu'), footballId, 'intermediate');
        }
        if (pythonId) {
            await ensureParticipant(john.id, pythonId, 'beginner');
            await ensureParticipant(jane.id, pythonId, 'intermediate');
        }
        if (valorantId) {
            await ensureParticipant(john.id, valorantId, 'intermediate');
            await ensureParticipant(requireUserId('bob@uni.edu'), valorantId, 'beginner');
        }
        if (tourId) {
            await ensureParticipant(john.id, tourId, 'beginner');
            await ensureParticipant(jane.id, tourId, 'beginner');
        }

        // Seed a bit of attendance data (admin-marked)
        if (admin?.id && footballId) {
            await run(
                `UPDATE participants
                 SET attendance_status = 'present', attendance_marked_at = CURRENT_TIMESTAMP, attendance_marked_by = ?
                 WHERE activity_id = ? AND user_id = ?`,
                [admin.id, footballId, john.id]
            );
            await run(
                `UPDATE participants
                 SET attendance_status = 'absent', attendance_marked_at = CURRENT_TIMESTAMP, attendance_marked_by = ?
                 WHERE activity_id = ? AND user_id = ?`,
                [admin.id, footballId, jane.id]
            );
        }

        // 5. Seed Timetable (Schedule)
        console.log('Seeding timetable for John & Jane...');
        // John's Schedule (CS Student)
        const johnSchedule = [
            { code: 'CSE101', day: 'Monday', start: '08:30', end: '10:00' },
            { code: 'MAT201', day: 'Monday', start: '10:30', end: '12:00' },
            { code: 'ENG101', day: 'Tuesday', start: '09:00', end: '10:30' },
            { code: 'CSE101', day: 'Wednesday', start: '08:30', end: '10:00' },
            { code: 'PHY101', day: 'Thursday', start: '14:00', end: '15:30' },
        ];

        for (const cls of johnSchedule) {
            await run('INSERT INTO timetable (user_id, course_code, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?, ?)',
                [john.id, cls.code, cls.day, cls.start, cls.end]);
        }

        // Jane's Schedule (Physics Student)
        const janeSchedule = [
            { code: 'PHY201', day: 'Monday', start: '09:00', end: '10:30' },
            { code: 'PHY202', day: 'Tuesday', start: '11:00', end: '12:30' },
            { code: 'MAT201', day: 'Wednesday', start: '10:30', end: '12:00' },
            { code: 'CHE101', day: 'Friday', start: '09:00', end: '12:00' },
        ];

        for (const cls of janeSchedule) {
            await run('INSERT INTO timetable (user_id, course_code, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?, ?)',
                [jane.id, cls.code, cls.day, cls.start, cls.end]);
        }
        console.log('Timetables seeded.');

        // 5.5 Seed Availability (Weekly)
        console.log('Seeding availability for John & Jane...');
        const johnAvailability = [
            { day: 'Monday', start: '13:00', end: '18:00' },
            { day: 'Wednesday', start: '13:00', end: '18:00' },
            { day: 'Friday', start: '10:00', end: '16:00' }
        ];
        const janeAvailability = [
            { day: 'Monday', start: '12:00', end: '17:00' },
            { day: 'Thursday', start: '10:00', end: '16:00' },
            { day: 'Saturday', start: '14:00', end: '19:00' }
        ];

        for (const block of johnAvailability) {
            await run(
                'INSERT INTO availability (user_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)',
                [john.id, block.day, block.start, block.end]
            );
        }
        for (const block of janeAvailability) {
            await run(
                'INSERT INTO availability (user_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)',
                [jane.id, block.day, block.start, block.end]
            );
        }
        console.log('Availability seeded.');

        // 6. Seed Friendships (John's network)
        console.log('Seeding friendships...');
        // John is friends with Jane, Alice, and Bob
        const friends = [jane.id, allUsers.find(u => u.email === 'alice@uni.edu').id, allUsers.find(u => u.email === 'bob@uni.edu').id];

        for (const friendId of friends) {
            await run("INSERT OR IGNORE INTO friendships (user_id_1, user_id_2, initiator_id, status) VALUES (?, ?, ?, 'accepted')",
                [Math.min(john.id, friendId), Math.max(john.id, friendId), john.id]);
        }

        // Pending request from Charlie to John
        const charlieId = allUsers.find(u => u.email === 'charlie@uni.edu').id;
        await run("INSERT OR IGNORE INTO friendships (user_id_1, user_id_2, initiator_id, status) VALUES (?, ?, ?, 'pending')",
            [Math.min(john.id, charlieId), Math.max(john.id, charlieId), charlieId]);

        console.log('Friendships seeded.');

        // 7. Seed Notifications
        console.log('Seeding notifications...');
        await run(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [john.id, 'Welcome to CampLink! Complete your profile to get started.']);
        await run(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [john.id, 'Charlie Brown sent you a friend request.']);
        await run(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [john.id, 'New activity: Varsity Football Match matches your interests!']);
        await run(`INSERT INTO notifications (user_id, message, is_read) VALUES (?, ?, 1)`, [john.id, 'Tip: Use "For You" to see recommendations.']);
        await run(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [jane.id, 'Welcome to CampLink! Pick interests to get better recommendations.']);
        await run(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [admin.id, 'Admin tools are available under the Admin page.']);
        await run(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [messagingBlockedUserId, 'Demo: Messaging is disabled for this account.']);
        await run(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [suspendedUserId, 'Demo: Your account is suspended. Contact support if this is a mistake.']);

        console.log('Notifications seeded.');

        // 8. Seed Invitations
        console.log('Seeding invitations...');
        if (footballId) {
            await run(
                `INSERT OR IGNORE INTO invitations (sender_id, receiver_id, activity_id, status)
                 VALUES (?, ?, ?, 'pending')`,
                [jane.id, john.id, footballId]
            );
        }
        if (tourId) {
            await run(
                `INSERT OR IGNORE INTO invitations (sender_id, receiver_id, activity_id, status)
                 VALUES (?, ?, ?, 'pending')`,
                [admin.id, john.id, tourId]
            );
        }
        if (pythonId) {
            await run(
                `INSERT OR IGNORE INTO invitations (sender_id, receiver_id, activity_id, status)
                 VALUES (?, ?, ?, 'pending')`,
                [requireUserId('alice@uni.edu'), requireUserId('bob@uni.edu'), pythonId]
            );
        }
        console.log('Invitations seeded.');

        // 9. Seed Messages (direct + activity chat)
        console.log('Seeding messages...');
        const minutesAgoIso = (minutesAgo) => new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();

        // Direct chat between John and Jane
        const direct = [
            { sender: john.id, receiver: jane.id, content: 'Hey Jane! Are you joining the football match?' },
            { sender: jane.id, receiver: john.id, content: 'Maybe! I am a beginner though.' },
            { sender: john.id, receiver: jane.id, content: 'No worries. We will keep it fun and balanced.' },
            { sender: jane.id, receiver: john.id, content: 'Also, the Python workshop looks good.' },
            { sender: john.id, receiver: jane.id, content: 'Yep. Want me to save you a seat?' }
        ];
        for (let i = 0; i < direct.length; i++) {
            const msg = direct[i];
            await run(
                `INSERT INTO messages (sender_id, receiver_id, activity_id, content, timestamp) VALUES (?, ?, NULL, ?, ?)`,
                [msg.sender, msg.receiver, msg.content, minutesAgoIso(600 - i * 25)]
            );
        }

        // Activity group chat for football match
        if (footballId) {
            const group = [
                { sender: john.id, content: 'Welcome everyone! Match starts at 2 PM. Bring water.' },
                { sender: requireUserId('bob@uni.edu'), content: 'Got it. Do we need jerseys?' },
                { sender: john.id, content: 'If you have one, yes. Otherwise any sportswear is fine.' },
                { sender: jane.id, content: 'I will come to watch and maybe play a bit too.' }
            ];
            for (let i = 0; i < group.length; i++) {
                const msg = group[i];
                await run(
                    `INSERT INTO messages (sender_id, receiver_id, activity_id, content, timestamp) VALUES (?, NULL, ?, ?, ?)`,
                    [msg.sender, footballId, msg.content, minutesAgoIso(300 - i * 10)]
                );
            }
        }
        console.log('Messages seeded.');

        // 10. Seed Channels + channel chat + a sample ban (admin feature)
        console.log('Seeding channels...');
        const createChannel = async (name, createdBy, isPublic) => {
            const insert = await run(`INSERT INTO channels (name, created_by, is_public) VALUES (?, ?, ?)`, [name, createdBy, isPublic ? 1 : 0]);
            return insert.lastID;
        };
        const upsertMember = async (channelId, userId, role) => {
            await run(
                `INSERT OR REPLACE INTO channel_members (channel_id, user_id, role, left_at) VALUES (?, ?, ?, NULL)`,
                [channelId, userId, role]
            );
        };
        const addChannelMessage = async (channelId, senderId, content, minutesAgo) => {
            await run(
                `INSERT INTO channel_messages (channel_id, sender_id, content, created_at) VALUES (?, ?, ?, ?)`,
                [channelId, senderId, content, minutesAgoIso(minutesAgo)]
            );
        };

        const generalId = await createChannel('General', admin.id, true);
        await upsertMember(generalId, admin.id, 'Owner');
        await upsertMember(generalId, john.id, 'Member');
        await upsertMember(generalId, jane.id, 'Admin');
        await upsertMember(generalId, requireUserId('bob@uni.edu'), 'Member');
        await upsertMember(generalId, charlieId, 'Member');

        await addChannelMessage(generalId, admin.id, 'Welcome to CampLink! Use #General for announcements and questions.', 180);
        await addChannelMessage(generalId, john.id, 'Hi everyone. Excited for the football match this week!', 175);
        await addChannelMessage(generalId, jane.id, 'Do not forget the Python workshop on Wednesday.', 170);

        const csId = await createChannel('CS Study Group', john.id, false);
        await upsertMember(csId, john.id, 'Owner');
        await upsertMember(csId, requireUserId('bob@uni.edu'), 'Admin');
        await upsertMember(csId, requireUserId('student10@uni.edu'), 'Member');
        await addChannelMessage(csId, john.id, 'Share resources and questions for CSE101 here.', 120);
        await addChannelMessage(csId, requireUserId('bob@uni.edu'), 'I will post a recursion cheatsheet later.', 110);

        // Example ban: Charlie from General
        await run(
            `INSERT OR REPLACE INTO channel_bans (channel_id, user_id, banned_by, reason, banned_until)
             VALUES (?, ?, ?, ?, NULL)`,
            [generalId, charlieId, admin.id, 'Demo ban: repeated spam messages']
        );
        console.log('Channels seeded.');

        // 11. Seed Teams for a sports activity (teams feature)
        console.log('Seeding teams...');
        if (footballId) {
            await run(`DELETE FROM team_members WHERE team_id IN (SELECT id FROM teams WHERE activity_id = ?)`, [footballId]);
            await run(`DELETE FROM teams WHERE activity_id = ?`, [footballId]);

            const participantRows = await all(
                `SELECT user_id FROM participants WHERE activity_id = ? AND status = 'accepted' ORDER BY user_id ASC`,
                [footballId]
            );
            const participantIds = participantRows.map((r) => r.user_id);
            if (participantIds.length >= 4) {
                const t1 = (await run(`INSERT INTO teams (activity_id, name) VALUES (?, ?)`, [footballId, 'Team 1'])).lastID;
                const t2 = (await run(`INSERT INTO teams (activity_id, name) VALUES (?, ?)`, [footballId, 'Team 2'])).lastID;

                for (let i = 0; i < participantIds.length; i++) {
                    const teamId = i % 2 === 0 ? t1 : t2;
                    const role = i === 0 || i === 1 ? 'Leader' : 'Member';
                    await run(`INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)`, [teamId, participantIds[i], role]);
                }
            }
        }
        console.log('Teams seeded.');

        // 12. Seed a sample reminder record (reminders feature)
        console.log('Seeding activity reminders...');
        if (footballId) {
            await run(`INSERT OR IGNORE INTO activity_reminders (user_id, activity_id, reminder_minutes) VALUES (?, ?, ?)`, [
                john.id,
                footballId,
                60
            ]);
        }
        console.log('Activity reminders seeded.');

        // 13. Seed user phones + SMS send log (phone/SMS features)
        console.log('Seeding user phones & SMS events...');
        const ensureUserPhone = async (userId, phone, label = 'Mobile', isPrimary = true) => {
            if (!userId || !phone) return;
            if (isPrimary) {
                await run(`UPDATE user_phones SET is_primary = 0 WHERE user_id = ?`, [userId]);
            }
            await run(
                `INSERT OR IGNORE INTO user_phones (user_id, phone, label, is_primary) VALUES (?, ?, ?, ?)`,
                [userId, phone, label, isPrimary ? 1 : 0]
            );
        };

        await ensureUserPhone(admin.id, '+15550000001', 'Admin', true);
        await ensureUserPhone(john.id, '+15550000002', 'Mobile', true);
        await ensureUserPhone(jane.id, '+15550000003', 'Mobile', true);
        await ensureUserPhone(requireUserId('bob@uni.edu'), '+15550000004', 'Mobile', true);
        await ensureUserPhone(charlieId, '+15550000005', 'Mobile', true);

        // A couple of non-primary extras
        await ensureUserPhone(john.id, '+15550001002', 'WhatsApp', false);
        await ensureUserPhone(jane.id, '+15550001003', 'Home', false);

        const smsEvent = async (userId, activityId, eventType, minutesAgo) => {
            if (!userId || !activityId) return;
            await run(
                `INSERT OR IGNORE INTO activity_sms_events (user_id, activity_id, event_type, sent_at) VALUES (?, ?, ?, ?)`,
                [userId, activityId, eventType, minutesAgoIso(minutesAgo)]
            );
        };

        if (footballId) {
            await smsEvent(john.id, footballId, 'reminder_60m', 55);
            await smsEvent(jane.id, footballId, 'reminder_60m', 54);
        }
        if (pythonId) {
            await smsEvent(john.id, pythonId, 'reminder_15m', 12);
        }
        console.log('User phones & SMS events seeded.');

        console.log('Database initialization complete.');
    } catch (err) {
        console.error('Initialization error:', err);
    } finally {
        db.close();
    }
}

if (require.main === module) {
    init();
}

module.exports = { init };
