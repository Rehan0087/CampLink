-- CampLink Optimized Database Schema (Updated with Chat)
-- SQLite-compatible

-- NOTE: SQLite foreign key enforcement is configured per-connection.
-- The server bootstrap/init scripts toggle `PRAGMA foreign_keys` around applying this schema.

DROP TABLE IF EXISTS activity_reminders;
DROP TABLE IF EXISTS user_phones;
DROP TABLE IF EXISTS activity_sms_events;
DROP TABLE IF EXISTS activity_prizes;
DROP TABLE IF EXISTS activity_tour_budget_items;
DROP TABLE IF EXISTS activity_tour_days;
DROP TABLE IF EXISTS activity_tours;
DROP TABLE IF EXISTS activity_esports;
DROP TABLE IF EXISTS availability;
DROP TABLE IF EXISTS channel_messages;
DROP TABLE IF EXISTS channel_members;
DROP TABLE IF EXISTS channel_bans;
DROP TABLE IF EXISTS channels;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS invitations;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS team_members;
DROP TABLE IF EXISTS teams;
DROP TABLE IF EXISTS activity_tags;
DROP TABLE IF EXISTS tags;
DROP TABLE IF EXISTS timetable;
DROP TABLE IF EXISTS participants;
DROP TABLE IF EXISTS activities;
DROP TABLE IF EXISTS friendships;
DROP TABLE IF EXISTS user_interests;
DROP TABLE IF EXISTS interests;
DROP TABLE IF EXISTS users;

-- Users Table: Core user profile
CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    university_id TEXT UNIQUE,
    role TEXT DEFAULT 'student',
    department TEXT,
    phone TEXT,
    avatar_url TEXT,
    participation_score INTEGER DEFAULT 100,
    is_suspended BOOLEAN DEFAULT 0,
    suspended_until DATETIME,
    suspend_reason TEXT,
    is_messaging_blocked BOOLEAN DEFAULT 0,
    timezone TEXT DEFAULT 'UTC',
    language TEXT DEFAULT 'en',
    platform TEXT,
    skill_level TEXT DEFAULT 'intermediate',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT users_role_check CHECK (role IN ('student', 'admin')),
    CONSTRAINT users_skill_level_check CHECK (
        skill_level IN ('beginner', 'intermediate', 'advanced')
    )
);

-- User Phones: Allow multiple phone numbers per user (primary + extras)
CREATE TABLE user_phones (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    phone TEXT NOT NULL,
    label TEXT,
    is_primary BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, phone)
);

-- Interests (4NF): Lookup + junction for users
CREATE TABLE interests (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE
);

CREATE TABLE user_interests (
    user_id INTEGER NOT NULL,
    interest_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id, interest_id),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(interest_id) REFERENCES interests(id) ON DELETE CASCADE
);

-- Friendships Table: Bi-directional relationships
CREATE TABLE friendships (
    id INTEGER PRIMARY KEY,
    user_id_1 INTEGER NOT NULL,
    user_id_2 INTEGER NOT NULL,
    initiator_id INTEGER NOT NULL,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT friendships_status_check CHECK (status IN ('pending', 'accepted', 'blocked')),
    FOREIGN KEY(user_id_1) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id_2) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(initiator_id) REFERENCES users(id) ON DELETE CASCADE,
    CHECK(user_id_1 < user_id_2),
    CHECK(initiator_id = user_id_1 OR initiator_id = user_id_2),
    UNIQUE(user_id_1, user_id_2)
);

-- Activities Table: Events and gatherings
CREATE TABLE activities (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    location TEXT,
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    organizer_id INTEGER,
    capacity INTEGER NOT NULL,
    platform TEXT,
    language TEXT,
    timezone TEXT,
    skill_level TEXT,
    auto_team_formation BOOLEAN DEFAULT 0,
    cancelled_at DATETIME,
    cancelled_by INTEGER,
    cancel_reason TEXT,
    department TEXT,
    type TEXT DEFAULT 'standard',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT activities_capacity_check CHECK (capacity > 0),
    CONSTRAINT activities_skill_level_check CHECK (
        skill_level IN ('beginner', 'intermediate', 'advanced')
    ),
    CONSTRAINT activities_type_check CHECK (type IN ('standard', 'tour')),
    FOREIGN KEY(organizer_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY(cancelled_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Activity Prizes: Optional trophies/prizes for an activity
CREATE TABLE activity_prizes (
    id INTEGER PRIMARY KEY,
    activity_id INTEGER NOT NULL,
    rank INTEGER DEFAULT 1,
    type TEXT NOT NULL DEFAULT 'trophy',
    title TEXT NOT NULL,
    description TEXT,
    value REAL,
    currency TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT activity_prizes_rank_check CHECK (rank >= 1),
    CONSTRAINT activity_prizes_type_check CHECK (type IN ('trophy', 'prize')),
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE
);

-- Activity Tours (Normalized): Tour-specific details + itinerary + budget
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
);

CREATE TABLE activity_tour_days (
    id INTEGER PRIMARY KEY,
    activity_id INTEGER NOT NULL,
    day_number INTEGER NOT NULL,
    activities TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT activity_tour_days_day_number_check CHECK (day_number > 0),
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    UNIQUE(activity_id, day_number)
);

CREATE TABLE activity_tour_budget_items (
    id INTEGER PRIMARY KEY,
    activity_id INTEGER NOT NULL,
    sort_order INTEGER NOT NULL,
    item TEXT NOT NULL,
    cost REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT activity_tour_budget_items_sort_order_check CHECK (sort_order >= 0),
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    UNIQUE(activity_id, sort_order)
);

-- Activity Esports (Normalized): Optional game metadata for esports-tagged activities
CREATE TABLE activity_esports (
    activity_id INTEGER PRIMARY KEY,
    game_name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE
);

-- Tags (4NF): Lookup + junction for activities
CREATE TABLE tags (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE
);

CREATE TABLE activity_tags (
    activity_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(activity_id, tag_id),
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    FOREIGN KEY(tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

-- Participants Table: RSVPs and Skill Tracking
CREATE TABLE participants (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    activity_id INTEGER NOT NULL,
    status TEXT DEFAULT 'accepted',
    skill_level TEXT DEFAULT 'intermediate',
    attendance_status TEXT DEFAULT 'unknown',
    attendance_marked_at DATETIME,
    attendance_marked_by INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT participants_status_check CHECK (status IN ('accepted', 'cancelled')),
    CONSTRAINT participants_skill_level_check CHECK (
        skill_level IN ('beginner', 'intermediate', 'advanced')
    ),
    CONSTRAINT participants_attendance_status_check CHECK (
        attendance_status IN ('unknown', 'present', 'absent', 'excused')
    ),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    FOREIGN KEY(attendance_marked_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE(user_id, activity_id)
);

-- Timetable Table: Class schedules for Clash Detection
CREATE TABLE timetable (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    course_code TEXT NOT NULL,
    day_of_week TEXT NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    CONSTRAINT timetable_day_of_week_check CHECK (
        day_of_week IN (
            'Monday',
            'Tuesday',
            'Wednesday',
            'Thursday',
            'Friday',
            'Saturday',
            'Sunday'
        )
    ),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Availability Table: Weekly availability blocks (recurring)
CREATE TABLE availability (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    day_of_week TEXT NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT availability_day_of_week_check CHECK (
        day_of_week IN (
            'Monday',
            'Tuesday',
            'Wednesday',
            'Thursday',
            'Friday',
            'Saturday',
            'Sunday'
        )
    ),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Teams Table: Auto-generated groups for activities
CREATE TABLE teams (
    id INTEGER PRIMARY KEY,
    activity_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE
);

-- Team Members Table: Junction for teams and users
CREATE TABLE team_members (
    id INTEGER PRIMARY KEY,
    team_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT DEFAULT 'Member',
    CONSTRAINT team_members_role_check CHECK (role IN ('Leader', 'Member')),
    FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(team_id, user_id)
);

-- Notifications Table: User alerts and updates
CREATE TABLE notifications (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Invitations Table: Direct peer-to-peer invites
CREATE TABLE invitations (
    id INTEGER PRIMARY KEY,
    sender_id INTEGER NOT NULL,
    receiver_id INTEGER NOT NULL,
    activity_id INTEGER NOT NULL,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT invitations_status_check CHECK (status IN ('pending', 'accepted', 'declined')),
    FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(receiver_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    CHECK(sender_id != receiver_id)
);

-- Messages Table: Chat for activities and friends
CREATE TABLE messages (
    id INTEGER PRIMARY KEY,
    sender_id INTEGER NOT NULL,
    receiver_id INTEGER,
    activity_id INTEGER,
    content TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(receiver_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    CHECK(
        (
            receiver_id IS NOT NULL
            AND activity_id IS NULL
        )
        OR (
            receiver_id IS NULL
            AND activity_id IS NOT NULL
        )
    )
);

-- Activity Reminders: Prevent duplicate reminders
CREATE TABLE activity_reminders (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    activity_id INTEGER NOT NULL,
    reminder_minutes INTEGER NOT NULL,
    sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    UNIQUE(user_id, activity_id, reminder_minutes)
);

-- Activity SMS Events: Prevent duplicate SMS sends
CREATE TABLE activity_sms_events (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    activity_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(activity_id) REFERENCES activities(id) ON DELETE CASCADE,
    UNIQUE(user_id, activity_id, event_type)
);

-- Channels (4NF): standalone chat channels + membership + messages
CREATE TABLE channels (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    created_by INTEGER,
    is_public BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
);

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
);

CREATE TABLE channel_members (
    channel_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT DEFAULT 'Member',
    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    left_at DATETIME,
    CONSTRAINT channel_members_role_check CHECK (role IN ('Owner', 'Admin', 'Member')),
    PRIMARY KEY(channel_id, user_id),
    FOREIGN KEY(channel_id) REFERENCES channels(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE channel_messages (
    id INTEGER PRIMARY KEY,
    channel_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(channel_id) REFERENCES channels(id) ON DELETE CASCADE,
    FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE
);

-- PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_users_university_id ON users(university_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department);

CREATE INDEX IF NOT EXISTS idx_activities_start ON activities(start_time);
CREATE INDEX IF NOT EXISTS idx_activities_end ON activities(end_time);
CREATE INDEX IF NOT EXISTS idx_activities_organizer ON activities(organizer_id);
CREATE INDEX IF NOT EXISTS idx_activities_cancelled_at ON activities(cancelled_at);
CREATE INDEX IF NOT EXISTS idx_activities_active_start ON activities(start_time) WHERE cancelled_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_activity_tour_days_activity ON activity_tour_days(activity_id, day_number);
CREATE INDEX IF NOT EXISTS idx_activity_tour_budget_activity ON activity_tour_budget_items(activity_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_channel_members_user ON channel_members(user_id);
CREATE INDEX IF NOT EXISTS idx_channel_members_channel ON channel_members(channel_id);
CREATE INDEX IF NOT EXISTS idx_channel_members_channel_active ON channel_members(channel_id) WHERE left_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_channel_bans_user ON channel_bans(user_id);
CREATE INDEX IF NOT EXISTS idx_channel_messages_channel ON channel_messages(channel_id, created_at);

CREATE INDEX IF NOT EXISTS idx_user_interests_user ON user_interests(user_id);
CREATE INDEX IF NOT EXISTS idx_user_interests_interest ON user_interests(interest_id);

CREATE INDEX IF NOT EXISTS idx_activity_tags_activity ON activity_tags(activity_id);
CREATE INDEX IF NOT EXISTS idx_activity_tags_tag ON activity_tags(tag_id);

CREATE INDEX IF NOT EXISTS idx_friendships_u1_status ON friendships(user_id_1, status);
CREATE INDEX IF NOT EXISTS idx_friendships_u2_status ON friendships(user_id_2, status);

CREATE INDEX IF NOT EXISTS idx_participants_activity_status ON participants(activity_id, status);
CREATE INDEX IF NOT EXISTS idx_participants_user ON participants(user_id);
CREATE INDEX IF NOT EXISTS idx_participants_user_status ON participants(user_id, status);

CREATE INDEX IF NOT EXISTS idx_timetable_user_day ON timetable(user_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_timetable_user_day_time ON timetable(user_id, day_of_week, start_time, end_time);

CREATE INDEX IF NOT EXISTS idx_availability_user_day ON availability(user_id, day_of_week);

CREATE INDEX IF NOT EXISTS idx_team_members_team ON team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id) WHERE is_read = 0;
CREATE INDEX IF NOT EXISTS idx_notifications_user_created_at ON notifications(user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_user_phones_user_primary ON user_phones(user_id) WHERE is_primary = 1;

CREATE INDEX IF NOT EXISTS idx_invitations_receiver ON invitations(receiver_id, status);
CREATE INDEX IF NOT EXISTS idx_invitations_activity ON invitations(activity_id);
CREATE INDEX IF NOT EXISTS idx_invitations_activity_receiver_status ON invitations(activity_id, receiver_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS ux_invitations_pending ON invitations(activity_id, receiver_id) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_messages_activity ON messages(activity_id);
CREATE INDEX IF NOT EXISTS idx_messages_activity_timestamp ON messages(activity_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_messages_direct ON messages(sender_id, receiver_id);
CREATE INDEX IF NOT EXISTS idx_messages_direct_timestamp ON messages(sender_id, receiver_id, timestamp);

CREATE INDEX IF NOT EXISTS idx_activity_reminders_lookup ON activity_reminders(user_id, activity_id, reminder_minutes);
CREATE INDEX IF NOT EXISTS idx_activity_sms_events_lookup ON activity_sms_events(user_id, activity_id, event_type);

CREATE INDEX IF NOT EXISTS idx_activity_prizes_activity ON activity_prizes(activity_id, rank);

-- SAFETY TRIGGERS
CREATE TRIGGER IF NOT EXISTS prevent_overbooking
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
