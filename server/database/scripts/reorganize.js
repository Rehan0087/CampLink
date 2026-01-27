const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const serverRoot = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../../src/config');
const dbPath = resolveDbPath();
const db = new sqlite3.Database(dbPath);

const run = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) reject(err);
            else resolve(this);
        });
    });

const all = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });

async function hasColumn(table, column) {
    try {
        const rows = await all(`PRAGMA table_info(${table})`);
        return rows.some((r) => r.name === column);
    } catch (e) { return false; }
}

async function hasIndex(name) {
    const rows = await all(`SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?`, [name]);
    return rows.length > 0;
}

async function hasTable(name) {
    const rows = await all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`, [name]);
    return rows.length > 0;
}

async function organize() {
    try {
        console.log('--- STARTING DATABASE REORGANIZATION ---');

        // 1. Core Profile Columns
        const userCols = {
            university_id: 'TEXT UNIQUE',
            phone: 'TEXT',
            participation_score: 'INTEGER DEFAULT 100',
            timezone: "TEXT DEFAULT 'UTC'",
            language: "TEXT DEFAULT 'en'",
            platform: 'TEXT',
            skill_level: "TEXT DEFAULT 'intermediate'"
        };

        for (const [col, type] of Object.entries(userCols)) {
            if (!(await hasColumn('users', col))) {
                console.log(`[users] Adding missing column: ${col} (${type})`);
                await run(`ALTER TABLE users ADD COLUMN ${col} ${type}`);
            }
        }

        // 2. Data Integrity Cleanup
        console.log('[users] Enforcing role restrictions...');
        await run(`UPDATE users SET role = 'student' WHERE role NOT IN ('student', 'admin')`);

        // 3. Performance Indexes (The heart of efficiency)
        const indexes = [
            // User Search & Auth
            { name: 'idx_users_univ', table: 'users', cols: 'university_id' },
            { name: 'idx_users_email', table: 'users', cols: 'email' },

            // Activity Discovering
            { name: 'idx_activities_start_time', table: 'activities', cols: 'start_time' },
            { name: 'idx_activities_org', table: 'activities', cols: 'organizer_id' },

            // Social Features (Friends & Invites)
            { name: 'idx_friendships_u1_stat', table: 'friendships', cols: 'user_id_1, status' },
            { name: 'idx_friendships_u2_stat', table: 'friendships', cols: 'user_id_2, status' },
            { name: 'idx_invitations_recv_stat', table: 'invitations', cols: 'receiver_id, status' },

            // RSVP & Participation
            { name: 'idx_participants_act_stat', table: 'participants', cols: 'activity_id, status' },
            { name: 'idx_participants_usr_stat', table: 'participants', cols: 'user_id, status' },

            // Scheduling & Teams
            { name: 'idx_timetable_usr_day', table: 'timetable', cols: 'user_id, day_of_week' },
            { name: 'idx_availability_usr_day', table: 'availability', cols: 'user_id, day_of_week' },
            { name: 'idx_team_members_tm', table: 'team_members', cols: 'team_id' },
            { name: 'idx_team_members_usr', table: 'team_members', cols: 'user_id' },

            // Notifications (Unread optimization)
            { name: 'idx_notifications_unread', table: 'notifications', cols: 'user_id', where: 'WHERE is_read = 0' },

            // Reminders
            { name: 'idx_activity_reminders_lookup', table: 'activity_reminders', cols: 'user_id, activity_id, reminder_minutes' }
        ];

        for (const idx of indexes) {
            if (!(await hasTable(idx.table))) continue;
            if (!(await hasIndex(idx.name))) {
                console.log(`[index] Creating ${idx.name} on ${idx.table}...`);
                const whereClause = idx.where || '';
                await run(`CREATE INDEX ${idx.name} ON ${idx.table}(${idx.cols}) ${whereClause}`);
            }
        }

        // 3.5 4NF Lookup/Junction Tables (interests + tags)
        if (!(await hasTable('interests'))) {
            console.log('[4NF] Creating interests table...');
            await run(`
                CREATE TABLE interests (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL COLLATE NOCASE UNIQUE
                )
            `);
        }

        if (!(await hasTable('user_interests'))) {
            console.log('[4NF] Creating user_interests table...');
            await run(`
                CREATE TABLE user_interests (
                    user_id INTEGER NOT NULL,
                    interest_id INTEGER NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY(user_id, interest_id),
                    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
                    FOREIGN KEY(interest_id) REFERENCES interests(id) ON DELETE CASCADE
                )
            `);
        }

        if (!(await hasTable('tags'))) {
            console.log('[4NF] Creating tags table...');
            await run(`
                CREATE TABLE tags (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL COLLATE NOCASE UNIQUE
                )
            `);
        }

        if (!(await hasTable('activity_tags'))) {
            console.log('[4NF] Creating activity_tags table...');
            await run(`
                CREATE TABLE activity_tags (
                    activity_id INTEGER NOT NULL,
                    tag_id INTEGER NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY(activity_id, tag_id),
                    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
                    FOREIGN KEY(tag_id) REFERENCES tags(id) ON DELETE CASCADE
                )
            `);
        }

        const nfIndexes = [
            { name: 'idx_user_interests_user', table: 'user_interests', cols: 'user_id' },
            { name: 'idx_user_interests_interest', table: 'user_interests', cols: 'interest_id' },
            { name: 'idx_activity_tags_activity', table: 'activity_tags', cols: 'activity_id' },
            { name: 'idx_activity_tags_tag', table: 'activity_tags', cols: 'tag_id' }
        ];

        for (const idx of nfIndexes) {
            if (!(await hasTable(idx.table))) continue;
            if (!(await hasIndex(idx.name))) {
                console.log(`[index] Creating ${idx.name} on ${idx.table}...`);
                await run(`CREATE INDEX ${idx.name} ON ${idx.table}(${idx.cols})`);
            }
        }

        // 3.6 Channels (4NF): channels + members + messages
        if (!(await hasTable('channels'))) {
            console.log('[4NF] Creating channels table...');
            await run(`
                CREATE TABLE channels (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    created_by INTEGER,
                    is_public BOOLEAN DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
                )
            `);
        }

        if (!(await hasTable('channel_members'))) {
            console.log('[4NF] Creating channel_members table...');
            await run(`
                CREATE TABLE channel_members (
                    channel_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    role TEXT DEFAULT 'Member' CHECK(role IN ('Owner', 'Admin', 'Member')),
                    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    left_at DATETIME,
                    PRIMARY KEY(channel_id, user_id),
                    FOREIGN KEY(channel_id) REFERENCES channels(id) ON DELETE CASCADE,
                    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
                )
            `);
        }

        if (!(await hasTable('channel_messages'))) {
            console.log('[4NF] Creating channel_messages table...');
            await run(`
                CREATE TABLE channel_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    channel_id INTEGER NOT NULL,
                    sender_id INTEGER NOT NULL,
                    content TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(channel_id) REFERENCES channels(id) ON DELETE CASCADE,
                    FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE
                )
            `);
        }

        const channelIndexes = [
            { name: 'idx_channel_members_user', table: 'channel_members', cols: 'user_id' },
            { name: 'idx_channel_members_channel', table: 'channel_members', cols: 'channel_id' },
            { name: 'idx_channel_messages_channel', table: 'channel_messages', cols: 'channel_id, created_at' }
        ];

        for (const idx of channelIndexes) {
            if (!(await hasTable(idx.table))) continue;
            if (!(await hasIndex(idx.name))) {
                console.log(`[index] Creating ${idx.name} on ${idx.table}...`);
                await run(`CREATE INDEX ${idx.name} ON ${idx.table}(${idx.cols})`);
            }
        }

        // 4. Foreign Key Check
        console.log('--- DB REORGANIZATION COMPLETE ---');
        console.log('Database is now structured for high performance and better data integrity.');

    } catch (err) {
        console.error('[ERROR] Reorganization failed:', err.message);
        process.exitCode = 1;
    } finally {
        db.close();
    }
}

organize();
