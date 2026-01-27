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

const get = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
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
  const rows = await all(`PRAGMA table_info(${table})`);
  return rows.some((r) => r.name === column);
}

async function hasIndex(name) {
  const rows = await all(`SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?`, [name]);
  return rows.length > 0;
}

async function hasTable(name) {
  const rows = await all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`, [name]);
  return rows.length > 0;
}

async function hasTrigger(name) {
  const rows = await all(`SELECT name FROM sqlite_master WHERE type = 'trigger' AND name = ?`, [name]);
  return rows.length > 0;
}

async function ensureColumns() {
  if (!(await hasColumn('users', 'participation_score'))) {
    console.log('Adding participation_score to users...');
    await run(`ALTER TABLE users ADD COLUMN participation_score INTEGER DEFAULT 100`);
    await run(`UPDATE users SET participation_score = 100 WHERE participation_score IS NULL`);
  }

  if (!(await hasColumn('users', 'avatar_url'))) {
    console.log('Adding avatar_url to users...');
    await run(`ALTER TABLE users ADD COLUMN avatar_url TEXT`);
  }

  if (!(await hasColumn('users', 'is_suspended'))) {
    console.log('Adding is_suspended to users...');
    await run(`ALTER TABLE users ADD COLUMN is_suspended BOOLEAN DEFAULT 0`);
    await run(`UPDATE users SET is_suspended = 0 WHERE is_suspended IS NULL`);
  }

  if (!(await hasColumn('users', 'suspended_until'))) {
    console.log('Adding suspended_until to users...');
    await run(`ALTER TABLE users ADD COLUMN suspended_until DATETIME`);
  }

  if (!(await hasColumn('users', 'suspend_reason'))) {
    console.log('Adding suspend_reason to users...');
    await run(`ALTER TABLE users ADD COLUMN suspend_reason TEXT`);
  }

  if (!(await hasColumn('users', 'is_messaging_blocked'))) {
    console.log('Adding is_messaging_blocked to users...');
    await run(`ALTER TABLE users ADD COLUMN is_messaging_blocked BOOLEAN DEFAULT 0`);
    await run(`UPDATE users SET is_messaging_blocked = 0 WHERE is_messaging_blocked IS NULL`);
  }

  if (!(await hasColumn('activities', 'auto_team_formation'))) {
    console.log('Adding auto_team_formation to activities...');
    await run(`ALTER TABLE activities ADD COLUMN auto_team_formation BOOLEAN DEFAULT 0`);
    await run(`UPDATE activities SET auto_team_formation = 0 WHERE auto_team_formation IS NULL`);
  }

  if (!(await hasColumn('activities', 'cancelled_at'))) {
    console.log('Adding cancelled_at to activities...');
    await run(`ALTER TABLE activities ADD COLUMN cancelled_at DATETIME`);
  }

  if (!(await hasColumn('activities', 'cancelled_by'))) {
    console.log('Adding cancelled_by to activities...');
    await run(`ALTER TABLE activities ADD COLUMN cancelled_by INTEGER`);
  }

  if (!(await hasColumn('activities', 'cancel_reason'))) {
    console.log('Adding cancel_reason to activities...');
    await run(`ALTER TABLE activities ADD COLUMN cancel_reason TEXT`);
  }

  if (!(await hasColumn('participants', 'skill_level'))) {
    console.log('Adding skill_level to participants...');
    await run(`ALTER TABLE participants ADD COLUMN skill_level TEXT DEFAULT 'intermediate'`);
    await run(`UPDATE participants SET skill_level = 'intermediate' WHERE skill_level IS NULL`);
  }

  if (!(await hasColumn('participants', 'attendance_status'))) {
    console.log('Adding attendance_status to participants...');
    await run(`ALTER TABLE participants ADD COLUMN attendance_status TEXT DEFAULT 'unknown'`);
    await run(`UPDATE participants SET attendance_status = 'unknown' WHERE attendance_status IS NULL`);
  }

  if (!(await hasColumn('participants', 'attendance_marked_at'))) {
    console.log('Adding attendance_marked_at to participants...');
    await run(`ALTER TABLE participants ADD COLUMN attendance_marked_at DATETIME`);
  }

  if (!(await hasColumn('participants', 'attendance_marked_by'))) {
    console.log('Adding attendance_marked_by to participants...');
    await run(`ALTER TABLE participants ADD COLUMN attendance_marked_by INTEGER`);
  }

  if (!(await hasColumn('users', 'timezone'))) {
    console.log('Adding timezone to users...');
    await run(`ALTER TABLE users ADD COLUMN timezone TEXT DEFAULT 'UTC'`);
    await run(`UPDATE users SET timezone = 'UTC' WHERE timezone IS NULL`);
  }

  if (!(await hasColumn('users', 'language'))) {
    console.log('Adding language to users...');
    await run(`ALTER TABLE users ADD COLUMN language TEXT DEFAULT 'en'`);
    await run(`UPDATE users SET language = 'en' WHERE language IS NULL`);
  }

  if (!(await hasColumn('users', 'platform'))) {
    console.log('Adding platform to users...');
    await run(`ALTER TABLE users ADD COLUMN platform TEXT`);
  }

  if (!(await hasColumn('users', 'skill_level'))) {
    console.log('Adding skill_level to users...');
    await run(`ALTER TABLE users ADD COLUMN skill_level TEXT DEFAULT 'intermediate'`);
    await run(`UPDATE users SET skill_level = 'intermediate' WHERE skill_level IS NULL`);
  }

  if (!(await hasColumn('activities', 'platform'))) {
    console.log('Adding platform to activities...');
    await run(`ALTER TABLE activities ADD COLUMN platform TEXT`);
  }

  if (!(await hasColumn('activities', 'language'))) {
    console.log('Adding language to activities...');
    await run(`ALTER TABLE activities ADD COLUMN language TEXT`);
  }

  if (!(await hasColumn('activities', 'timezone'))) {
    console.log('Adding timezone to activities...');
    await run(`ALTER TABLE activities ADD COLUMN timezone TEXT`);
  }

  if (!(await hasColumn('activities', 'skill_level'))) {
    console.log('Adding skill_level to activities...');
    await run(`ALTER TABLE activities ADD COLUMN skill_level TEXT`);
  }

  if (!(await hasColumn('activities', 'department'))) {
    console.log('Adding department to activities...');
    await run(`ALTER TABLE activities ADD COLUMN department TEXT`);
  }

  if (!(await hasColumn('activities', 'type'))) {
    console.log('Adding type to activities...');
    await run(`ALTER TABLE activities ADD COLUMN type TEXT DEFAULT 'standard'`);
    await run(`UPDATE activities SET type = 'standard' WHERE type IS NULL`);
  }
}

async function ensureTables() {
  if (!(await hasTable('availability'))) {
    console.log('Creating availability table...');
    await run(`
      CREATE TABLE availability (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        day_of_week TEXT NOT NULL CHECK(day_of_week IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
  }

  if (!(await hasTable('interests'))) {
    console.log('Creating interests table...');
    await run(`
      CREATE TABLE interests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE
      )
    `);
  }

  if (!(await hasTable('user_interests'))) {
    console.log('Creating user_interests table...');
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
    console.log('Creating tags table...');
    await run(`
      CREATE TABLE tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE
      )
    `);
  }

  if (!(await hasTable('activity_tags'))) {
    console.log('Creating activity_tags table...');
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

  if (!(await hasTable('channels'))) {
    console.log('Creating channels table...');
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

  if (!(await hasTable('channel_bans'))) {
    console.log('Creating channel_bans table...');
    await run(`
      CREATE TABLE channel_bans (
        channel_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        banned_by INTEGER,
        reason TEXT,
        banned_until DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(channel_id, user_id),
        FOREIGN KEY(channel_id) REFERENCES channels(id) ON DELETE CASCADE,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY(banned_by) REFERENCES users(id) ON DELETE SET NULL
      )
    `);
  }

  if (!(await hasTable('channel_members'))) {
    console.log('Creating channel_members table...');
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
    console.log('Creating channel_messages table...');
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

  if (!(await hasTable('activity_reminders'))) {
    console.log('Creating activity_reminders table...');
    await run(`
      CREATE TABLE activity_reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        activity_id INTEGER NOT NULL,
        reminder_minutes INTEGER NOT NULL,
        sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
        UNIQUE(user_id, activity_id, reminder_minutes)
      )
    `);
  }

  if (!(await hasTable('user_phones'))) {
    console.log('Creating user_phones table...');
    await run(`
      CREATE TABLE user_phones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        phone TEXT NOT NULL,
        label TEXT,
        is_primary BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id, phone)
      )
    `);

    // Seed existing users.phone into user_phones as primary (best-effort).
    await run(`
      INSERT OR IGNORE INTO user_phones (user_id, phone, label, is_primary)
      SELECT id, phone, 'Primary', 1
      FROM users
      WHERE phone IS NOT NULL AND TRIM(phone) != ''
    `);
  }

  if (!(await hasTable('activity_sms_events'))) {
    console.log('Creating activity_sms_events table...');
    await run(`
      CREATE TABLE activity_sms_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        activity_id INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
        UNIQUE(user_id, activity_id, event_type)
      )
    `);
  }

  if (!(await hasTable('activity_prizes'))) {
    console.log('Creating activity_prizes table...');
    await run(`
      CREATE TABLE activity_prizes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        activity_id INTEGER NOT NULL,
        rank INTEGER DEFAULT 1 CHECK(rank >= 1),
        type TEXT NOT NULL DEFAULT 'trophy' CHECK(type IN ('trophy', 'prize')),
        title TEXT NOT NULL,
        description TEXT,
        value REAL,
        currency TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE
      )
    `);
  }

  // Normalized activity subtype tables (Tour + Esports)
  if (!(await hasTable('activity_tours'))) {
    console.log('Creating activity_tours table...');
    await run(`
      CREATE TABLE activity_tours (
        activity_id INTEGER PRIMARY KEY,
        objective TEXT,
        target_audience TEXT,
        safety_measures TEXT,
        outcomes TEXT,
        transport_mode TEXT,
        accommodation_details TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE
      )
    `);
  }

  if (!(await hasTable('activity_tour_days'))) {
    console.log('Creating activity_tour_days table...');
    await run(`
      CREATE TABLE activity_tour_days (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        activity_id INTEGER NOT NULL,
        day_number INTEGER NOT NULL CHECK(day_number > 0),
        activities TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
        UNIQUE(activity_id, day_number)
      )
    `);
  }

  if (!(await hasTable('activity_tour_budget_items'))) {
    console.log('Creating activity_tour_budget_items table...');
    await run(`
      CREATE TABLE activity_tour_budget_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        activity_id INTEGER NOT NULL,
        sort_order INTEGER NOT NULL CHECK(sort_order >= 0),
        item TEXT NOT NULL,
        cost REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
        UNIQUE(activity_id, sort_order)
      )
    `);
  }

  if (!(await hasTable('activity_esports'))) {
    console.log('Creating activity_esports table...');
    await run(`
      CREATE TABLE activity_esports (
        activity_id INTEGER PRIMARY KEY,
        game_name TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE
      )
    `);
  }
}

async function cleanupDroppedTables() {
  // User asked to remove these tables from the project/database.
  // Drop children first to avoid FK issues.
  if (await hasTable('club_members')) {
    console.log('Dropping club_members table...');
    await run(`DROP TABLE IF EXISTS club_members`);
  }
  if (await hasTable('clubs')) {
    console.log('Dropping clubs table...');
    await run(`DROP TABLE IF EXISTS clubs`);
  }
}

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

async function backfill4NF() {
  // Migrate legacy users.interests -> interests + user_interests (if the old column exists)
  if (await hasColumn('users', 'interests')) {
    const users = await all(`SELECT id, interests FROM users WHERE interests IS NOT NULL AND TRIM(interests) != ''`);
    for (const u of users) {
      const names = normalizeUnique(u.interests);
      if (names.length === 0) continue;

      for (const name of names) {
        await run(`INSERT OR IGNORE INTO interests (name) VALUES (?)`, [name]);
        const row = await get(`SELECT id FROM interests WHERE name = ?`, [name]);
        if (!row?.id) continue;
        await run(`INSERT OR IGNORE INTO user_interests (user_id, interest_id) VALUES (?, ?)`, [u.id, row.id]);
      }
    }
  }

  // Migrate legacy activities.tags -> tags + activity_tags (if the old column exists)
  if (await hasColumn('activities', 'tags')) {
    const activities = await all(`SELECT id, tags FROM activities WHERE tags IS NOT NULL AND TRIM(tags) != ''`);
    for (const a of activities) {
      const names = normalizeUnique(a.tags);
      if (names.length === 0) continue;

      for (const name of names) {
        await run(`INSERT OR IGNORE INTO tags (name) VALUES (?)`, [name]);
        const row = await get(`SELECT id FROM tags WHERE name = ?`, [name]);
        if (!row?.id) continue;
        await run(`INSERT OR IGNORE INTO activity_tags (activity_id, tag_id) VALUES (?, ?)`, [a.id, row.id]);
      }
    }
  }
}

const safeJsonArray = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  const str = String(value).trim();
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

async function backfillNormalizedActivities() {
  // Backfill tour + esports subtype tables from legacy columns if present.
  if (!(await hasTable('activity_tours'))) return;

  const tourCols = [
    'objective',
    'target_audience',
    'safety_measures',
    'outcomes',
    'transport_mode',
    'accommodation_details',
    'itinerary',
    'budget',
    'type'
  ];

  const availableTourCols = [];
  for (const col of tourCols) {
    if (await hasColumn('activities', col)) availableTourCols.push(col);
  }

  if (availableTourCols.length > 0) {
    const selectCols = availableTourCols.map((c) => `a.${c} as ${c}`).join(', ');
    const where = [];
    if (availableTourCols.includes('type')) where.push(`a.type = 'tour'`);
    const anyTourField = availableTourCols.filter((c) => !['itinerary', 'budget', 'type'].includes(c));
    for (const c of anyTourField) where.push(`(a.${c} IS NOT NULL AND TRIM(a.${c}) != '')`);
    if (availableTourCols.includes('itinerary')) where.push(`(a.itinerary IS NOT NULL AND TRIM(a.itinerary) != '')`);
    if (availableTourCols.includes('budget')) where.push(`(a.budget IS NOT NULL AND TRIM(a.budget) != '')`);

    const whereSql = where.length > 0 ? `WHERE ${where.join(' OR ')}` : '';
    const rows = await all(`SELECT a.id, ${selectCols} FROM activities a ${whereSql}`);

    for (const row of rows) {
      const activityId = row.id;

      const hasTourRow = await get(`SELECT 1 FROM activity_tours WHERE activity_id = ? LIMIT 1`, [activityId]);
      if (!hasTourRow) {
        await run(
          `INSERT OR IGNORE INTO activity_tours
            (activity_id, objective, target_audience, safety_measures, outcomes, transport_mode, accommodation_details)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            activityId,
            row.objective ?? null,
            row.target_audience ?? null,
            row.safety_measures ?? null,
            row.outcomes ?? null,
            row.transport_mode ?? null,
            row.accommodation_details ?? null
          ]
        );
      }

      if (availableTourCols.includes('itinerary')) {
        const existing = await get(`SELECT 1 FROM activity_tour_days WHERE activity_id = ? LIMIT 1`, [activityId]);
        if (!existing) {
          const days = safeJsonArray(row.itinerary);
          for (let i = 0; i < days.length; i++) {
            const d = days[i];
            const dayNumber = Number.isFinite(Number(d?.day))
              ? Math.trunc(Number(d.day))
              : Number.isFinite(Number(d?.day_number))
                ? Math.trunc(Number(d.day_number))
                : i + 1;
            const activitiesText = String(d?.activities ?? d?.description ?? '').trim();
            if (!Number.isInteger(dayNumber) || dayNumber <= 0) continue;
            if (!activitiesText) continue;
            await run(
              `INSERT OR IGNORE INTO activity_tour_days (activity_id, day_number, activities) VALUES (?, ?, ?)`,
              [activityId, dayNumber, activitiesText]
            );
          }
        }
      }

      if (availableTourCols.includes('budget')) {
        const existing = await get(`SELECT 1 FROM activity_tour_budget_items WHERE activity_id = ? LIMIT 1`, [activityId]);
        if (!existing) {
          const items = safeJsonArray(row.budget);
          for (let i = 0; i < items.length; i++) {
            const b = items[i];
            const itemName = String(b?.item ?? '').trim();
            if (!itemName) continue;
            const costRaw = b?.cost;
            const cost = costRaw === null || costRaw === undefined || costRaw === '' ? null : Number.parseFloat(costRaw);
            await run(
              `INSERT OR IGNORE INTO activity_tour_budget_items (activity_id, sort_order, item, cost) VALUES (?, ?, ?, ?)`,
              [activityId, i, itemName, Number.isFinite(cost) ? cost : null]
            );
          }
        }
      }
    }
  }

  // Backfill legacy activities.game_name -> activity_esports (if present)
  if (await hasTable('activity_esports')) {
    if (await hasColumn('activities', 'game_name')) {
      const rows = await all(
        `SELECT id, game_name FROM activities WHERE game_name IS NOT NULL AND TRIM(game_name) != ''`
      );
      for (const row of rows) {
        await run(`INSERT OR IGNORE INTO activity_esports (activity_id, game_name) VALUES (?, ?)`, [
          row.id,
          String(row.game_name).trim()
        ]);
      }
    }
  }
}

async function ensureIndexes() {
  if (!(await hasIndex('idx_participants_activity_status'))) {
    console.log('Creating idx_participants_activity_status...');
    await run(`CREATE INDEX idx_participants_activity_status ON participants(activity_id, status)`);
  }
  if (!(await hasIndex('idx_participants_user_status'))) {
    console.log('Creating idx_participants_user_status...');
    await run(`CREATE INDEX idx_participants_user_status ON participants(user_id, status)`);
  }
  if (!(await hasIndex('idx_participants_user'))) {
    console.log('Creating idx_participants_user...');
    await run(`CREATE INDEX idx_participants_user ON participants(user_id)`);
  }
  if (!(await hasIndex('idx_timetable_user_day'))) {
    console.log('Creating idx_timetable_user_day...');
    await run(`CREATE INDEX idx_timetable_user_day ON timetable(user_id, day_of_week)`);
  }
  if (!(await hasIndex('idx_timetable_user_day_time'))) {
    console.log('Creating idx_timetable_user_day_time...');
    await run(`CREATE INDEX idx_timetable_user_day_time ON timetable(user_id, day_of_week, start_time, end_time)`);
  }
  if (!(await hasIndex('idx_activities_start'))) {
    console.log('Creating idx_activities_start...');
    await run(`CREATE INDEX idx_activities_start ON activities(start_time)`);
  }
  if (!(await hasIndex('idx_activities_end'))) {
    console.log('Creating idx_activities_end...');
    await run(`CREATE INDEX idx_activities_end ON activities(end_time)`);
  }
  if (!(await hasIndex('idx_activities_active_start'))) {
    console.log('Creating idx_activities_active_start...');
    await run(`CREATE INDEX idx_activities_active_start ON activities(start_time) WHERE cancelled_at IS NULL`);
  }
  if (!(await hasIndex('idx_activities_organizer'))) {
    console.log('Creating idx_activities_organizer...');
    await run(`CREATE INDEX idx_activities_organizer ON activities(organizer_id)`);
  }

  if (!(await hasIndex('idx_users_department'))) {
    console.log('Creating idx_users_department...');
    await run(`CREATE INDEX idx_users_department ON users(department)`);
  }
  if (!(await hasIndex('idx_users_email'))) {
    console.log('Creating idx_users_email...');
    await run(`CREATE INDEX idx_users_email ON users(email)`);
  }
  if (!(await hasIndex('idx_users_university_id'))) {
    console.log('Creating idx_users_university_id...');
    await run(`CREATE INDEX idx_users_university_id ON users(university_id)`);
  }

  if (!(await hasIndex('idx_activities_cancelled_at'))) {
    console.log('Creating idx_activities_cancelled_at...');
    await run(`CREATE INDEX idx_activities_cancelled_at ON activities(cancelled_at)`);
  }

  if (!(await hasIndex('idx_availability_user_day'))) {
    console.log('Creating idx_availability_user_day...');
    await run(`CREATE INDEX idx_availability_user_day ON availability(user_id, day_of_week)`);
  }

  if (!(await hasIndex('idx_activity_reminders_lookup'))) {
    console.log('Creating idx_activity_reminders_lookup...');
    await run(`CREATE INDEX idx_activity_reminders_lookup ON activity_reminders(user_id, activity_id, reminder_minutes)`);
  }

  if (!(await hasIndex('idx_user_phones_user_primary'))) {
    console.log('Creating idx_user_phones_user_primary...');
    await run(`CREATE INDEX idx_user_phones_user_primary ON user_phones(user_id) WHERE is_primary = 1`);
  }

  if (!(await hasIndex('idx_activity_sms_events_lookup'))) {
    console.log('Creating idx_activity_sms_events_lookup...');
    await run(`CREATE INDEX idx_activity_sms_events_lookup ON activity_sms_events(user_id, activity_id, event_type)`);
  }

  if (!(await hasIndex('idx_activity_prizes_activity'))) {
    console.log('Creating idx_activity_prizes_activity...');
    await run(`CREATE INDEX idx_activity_prizes_activity ON activity_prizes(activity_id, rank)`);
  }

  if (!(await hasIndex('idx_channel_members_user'))) {
    console.log('Creating idx_channel_members_user...');
    await run(`CREATE INDEX idx_channel_members_user ON channel_members(user_id)`);
  }
  if (!(await hasIndex('idx_channel_members_channel'))) {
    console.log('Creating idx_channel_members_channel...');
    await run(`CREATE INDEX idx_channel_members_channel ON channel_members(channel_id)`);
  }
  if (!(await hasIndex('idx_channel_members_channel_active'))) {
    console.log('Creating idx_channel_members_channel_active...');
    await run(`CREATE INDEX idx_channel_members_channel_active ON channel_members(channel_id) WHERE left_at IS NULL`);
  }
  if (!(await hasIndex('idx_channel_messages_channel'))) {
    console.log('Creating idx_channel_messages_channel...');
    await run(`CREATE INDEX idx_channel_messages_channel ON channel_messages(channel_id, created_at)`);
  }

  if (!(await hasIndex('idx_channel_bans_user'))) {
    console.log('Creating idx_channel_bans_user...');
    await run(`CREATE INDEX idx_channel_bans_user ON channel_bans(user_id)`);
  }

  if (!(await hasIndex('idx_user_interests_user'))) {
    console.log('Creating idx_user_interests_user...');
    await run(`CREATE INDEX idx_user_interests_user ON user_interests(user_id)`);
  }
  if (!(await hasIndex('idx_user_interests_interest'))) {
    console.log('Creating idx_user_interests_interest...');
    await run(`CREATE INDEX idx_user_interests_interest ON user_interests(interest_id)`);
  }
  if (!(await hasIndex('idx_activity_tags_activity'))) {
    console.log('Creating idx_activity_tags_activity...');
    await run(`CREATE INDEX idx_activity_tags_activity ON activity_tags(activity_id)`);
  }
  if (!(await hasIndex('idx_activity_tags_tag'))) {
    console.log('Creating idx_activity_tags_tag...');
    await run(`CREATE INDEX idx_activity_tags_tag ON activity_tags(tag_id)`);
  }

  if (!(await hasIndex('idx_friendships_u1_status'))) {
    console.log('Creating idx_friendships_u1_status...');
    await run(`CREATE INDEX idx_friendships_u1_status ON friendships(user_id_1, status)`);
  }
  if (!(await hasIndex('idx_friendships_u2_status'))) {
    console.log('Creating idx_friendships_u2_status...');
    await run(`CREATE INDEX idx_friendships_u2_status ON friendships(user_id_2, status)`);
  }

  if (!(await hasIndex('idx_team_members_team'))) {
    console.log('Creating idx_team_members_team...');
    await run(`CREATE INDEX idx_team_members_team ON team_members(team_id)`);
  }
  if (!(await hasIndex('idx_team_members_user'))) {
    console.log('Creating idx_team_members_user...');
    await run(`CREATE INDEX idx_team_members_user ON team_members(user_id)`);
  }

  if (!(await hasIndex('idx_notifications_user_unread'))) {
    console.log('Creating idx_notifications_user_unread...');
    await run(`CREATE INDEX idx_notifications_user_unread ON notifications(user_id) WHERE is_read = 0`);
  }
  if (!(await hasIndex('idx_notifications_user_created_at'))) {
    console.log('Creating idx_notifications_user_created_at...');
    await run(`CREATE INDEX idx_notifications_user_created_at ON notifications(user_id, created_at)`);
  }

  if (!(await hasIndex('idx_invitations_receiver'))) {
    console.log('Creating idx_invitations_receiver...');
    await run(`CREATE INDEX idx_invitations_receiver ON invitations(receiver_id, status)`);
  }
  if (!(await hasIndex('idx_invitations_activity'))) {
    console.log('Creating idx_invitations_activity...');
    await run(`CREATE INDEX idx_invitations_activity ON invitations(activity_id)`);
  }
  if (!(await hasIndex('idx_invitations_activity_receiver_status'))) {
    console.log('Creating idx_invitations_activity_receiver_status...');
    await run(`CREATE INDEX idx_invitations_activity_receiver_status ON invitations(activity_id, receiver_id, status)`);
  }
  if (!(await hasIndex('ux_invitations_pending'))) {
    console.log('Creating ux_invitations_pending...');
    await run(
      `CREATE UNIQUE INDEX ux_invitations_pending ON invitations(activity_id, receiver_id) WHERE status = 'pending'`
    );
  }

  if (!(await hasIndex('idx_messages_activity'))) {
    console.log('Creating idx_messages_activity...');
    await run(`CREATE INDEX idx_messages_activity ON messages(activity_id)`);
  }
  if (!(await hasIndex('idx_messages_activity_timestamp'))) {
    console.log('Creating idx_messages_activity_timestamp...');
    await run(`CREATE INDEX idx_messages_activity_timestamp ON messages(activity_id, timestamp)`);
  }
  if (!(await hasIndex('idx_messages_direct'))) {
    console.log('Creating idx_messages_direct...');
    await run(`CREATE INDEX idx_messages_direct ON messages(sender_id, receiver_id)`);
  }
  if (!(await hasIndex('idx_messages_direct_timestamp'))) {
    console.log('Creating idx_messages_direct_timestamp...');
    await run(`CREATE INDEX idx_messages_direct_timestamp ON messages(sender_id, receiver_id, timestamp)`);
  }

  if (!(await hasIndex('idx_activity_tour_days_activity'))) {
    console.log('Creating idx_activity_tour_days_activity...');
    await run(`CREATE INDEX idx_activity_tour_days_activity ON activity_tour_days(activity_id, day_number)`);
  }

  if (!(await hasIndex('idx_activity_tour_budget_activity'))) {
    console.log('Creating idx_activity_tour_budget_activity...');
    await run(`CREATE INDEX idx_activity_tour_budget_activity ON activity_tour_budget_items(activity_id, sort_order)`);
  }
}

async function removeWaitlistedStatuses() {
  if (!(await hasTable('participants'))) return;

  const result = await run(`UPDATE participants SET status = 'cancelled' WHERE status = 'waitlisted'`);
  if (result.changes > 0) {
    console.log(`Converted ${result.changes} waitlisted RSVP(s) to cancelled.`);
  }
}

async function ensureTriggers() {
  const exists = await hasTrigger('prevent_overbooking');
  console.log(`${exists ? 'Updating' : 'Creating'} prevent_overbooking trigger...`);
  if (exists) await run(`DROP TRIGGER prevent_overbooking`);

  await run(`
    CREATE TRIGGER prevent_overbooking
    BEFORE INSERT ON participants
    WHEN NEW.status = 'accepted'
    BEGIN
        SELECT
        CASE
            WHEN (SELECT COUNT(*) FROM participants WHERE activity_id = NEW.activity_id AND status = 'accepted') >= 
                 (SELECT capacity FROM activities WHERE id = NEW.activity_id)
            THEN
                RAISE (ABORT, 'Activity is full')
        END;
    END;
  `);
}

async function migrate() {
  try {
    console.log('Running database migration for groupfinder.db');
    await ensureTables();
    await ensureColumns();
    await backfill4NF();
    await backfillNormalizedActivities();
    await removeWaitlistedStatuses();
    await cleanupDroppedTables();
    await ensureIndexes();
    await ensureTriggers();
    console.log('Migration complete.');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

migrate();
