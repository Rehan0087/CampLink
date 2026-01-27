# DBMS Lab Project Report — CampLink (GroupFinder)

## Project Title
CampLink (GroupFinder): Campus Activity + Group Finding App with Schedule Clash Detection

## Team Information
- Member 1: **[Name]** — **[ID]**
- Member 2: **[Name]** — **[ID]**
- Member 3: **[Name]** — **[ID]**

## Video Demonstration Link
- **[YouTube link here]**

## Project Code Link
- **[GitHub repository link here]**

---

# Main Body

## 1) Introduction / Overview
CampLink is a campus social platform that helps students **create**, **discover**, and **join** campus activities (study groups, sports, esports, tours, etc.) while reducing coordination friction and avoiding schedule conflicts.  

The system is implemented as a full-stack web application:
- **Frontend:** React + Vite (client-side routing, pages for activities, calendar, chat, admin, etc.)
- **Backend:** Node.js (Express) REST API
- **Database:** SQLite (relational DB, normalized schema, constraints, indexes, and a safety trigger)

The database is the core of the project: activities, RSVPs, schedules, availability blocks, messaging, invitations, notifications, friendships, interests/tags, teams, and admin actions are all persisted and queried from the relational schema.

## 2) Motivation
In many campuses, event discovery and group coordination are fragmented across multiple tools (WhatsApp/Telegram groups, Discord, posters, informal chats). This causes:
- missed activities due to **schedule clashes**
- poor visibility of events outside one’s social circle
- manual, error-prone coordination (who is going? is it full? where is it?)

CampLink addresses this with a DB-driven workflow where:
- a student’s **timetable** is stored in the database
- the system performs **overlap checks** before accepting RSVPs
- the system tracks participation, attendance, and messaging per activity

## 3) Related / Similar Projects (if any)
- **Meetup / Eventbrite / Facebook Events:** strong discovery and RSVP flows, but they do not natively model a student’s recurring class timetable for automatic clash checks.
- **Discord / Slack / MS Teams:** strong communication, but they are not structured around event scheduling, RSVP capacity control, and timetable-aware conflict detection.
- **University portals / LMS systems:** formal class schedules exist, but social activity discovery and participation tracking are limited.

## 4) Benchmark Analysis
Compared with general event platforms, CampLink adds DBMS-focused capabilities that are central to the lab outcomes:
- **Schedule Clash Detection:** RSVP checks the student timetable for time overlap (relational query-based validation).
- **Capacity Control:** capacity stored in `activities.capacity`, enforced by application logic and a DB trigger to prevent overbooking.
- **Normalized Interests/Tags:** interests and tags use lookup tables + junction tables (4NF-style modeling).
- **Persistent Collaboration Data:** invitations, notifications, messages, channels, friendships, and teams are stored relationally to support queries and reporting.

Trade-offs vs larger platforms:
- SQLite is simpler to deploy and demo, but less suitable than PostgreSQL/MySQL for heavy concurrency and complex analytics at large scale.

## 5) Complete Feature List (Implemented)

### Authentication & Profiles
- Register and login (JWT-based session)
- User profile management (name, email, university id, department, timezone/language/platform)
- Avatar upload (stored as a server file + URL)
- Participation score tracking

### Activities
- List/search activities
- Create activities (including optional esports metadata, tags, prizes)
- Update activities
- Cancel activities (records `cancelled_at`, `cancelled_by`, `cancel_reason`)
- Set capacity and validate against accepted RSVPs

### RSVP + Attendance
- RSVP to an activity with **schedule clash detection** against weekly timetable
- Cancel RSVP (keeps history; late cancellation may reduce participation score)
- Participant management (organizer/admin can add/update participants)
- Attendance marking and export of participant list

### Timetable + Availability
- CRUD weekly timetable entries (course schedule)
- CRUD availability blocks
- Availability-based time suggestions (filters out clashes)

### Social + Messaging
- Friend requests and responses
- Direct messages between friends
- Activity chat (messages linked to activity)
- Public/private channels: create channel, manage members, ban/unban, post messages

### Invitations + Notifications
- Invite users to activities
- Accept/decline invitations
- Notifications list, unread count, mark-read
- Background reminder jobs (notifications + optional SMS)

### Teams + Recommendations
- Team generation per activity + manual moving between teams
- Recommended activities (interest-based + timetable/availability constraints)
- Recommended players (matching logic using skills/interests)

### Admin
- User management: view details, suspend users, block messaging
- Channel management: list channels, manage bans
- Activity management: admin CRUD/cancel/capacity/participants/attendance/export

## 6) Database Design Approach

### Methodology
1. **Identify entities** from requirements (Users, Activities, RSVPs, Timetable, Messages, etc.)
2. **Model relationships** (one-to-many, many-to-many) using foreign keys and junction tables
3. **Normalize** repeating/multi-valued attributes into lookup + junction tables (e.g., interests, tags)
4. **Enforce integrity** using:
   - primary keys / unique constraints
   - foreign keys with appropriate `ON DELETE` behavior
   - `CHECK` constraints for enumerations (roles, status values, days of week)
5. **Improve performance** using indexes on query hotspots (time-based queries, membership lookups, unread notifications, etc.)
6. **Add safety trigger** to prevent invalid states (overbooking accepted participants beyond capacity)

### Storage engine and configuration (SQLite)
Backend enables common SQLite performance + safety settings per connection:
- `PRAGMA foreign_keys = ON`
- `PRAGMA journal_mode = WAL`
- `PRAGMA synchronous = NORMAL`
- periodic WAL checkpointing to keep the log from growing indefinitely

## 7) Entity–Relationship Diagram (ERD)

> The ERD below is written in Mermaid ERD syntax (many Markdown viewers can render it).

```mermaid
erDiagram
  USERS ||--o{ ACTIVITIES : organizes
  USERS ||--o{ PARTICIPANTS : joins
  ACTIVITIES ||--o{ PARTICIPANTS : has

  USERS ||--o{ TIMETABLE : has
  USERS ||--o{ AVAILABILITY : has

  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ INVITATIONS : sends
  USERS ||--o{ INVITATIONS : receives
  ACTIVITIES ||--o{ INVITATIONS : invites_to

  USERS ||--o{ USER_INTERESTS : has
  INTERESTS ||--o{ USER_INTERESTS : includes

  ACTIVITIES ||--o{ ACTIVITY_TAGS : has
  TAGS ||--o{ ACTIVITY_TAGS : includes

  ACTIVITIES ||--o{ TEAMS : has
  TEAMS ||--o{ TEAM_MEMBERS : has
  USERS ||--o{ TEAM_MEMBERS : joins

  USERS ||--o{ MESSAGES : sends
  USERS ||--o{ MESSAGES : receives
  ACTIVITIES ||--o{ MESSAGES : activity_chat

  CHANNELS ||--o{ CHANNEL_MEMBERS : has
  USERS ||--o{ CHANNEL_MEMBERS : joins
  CHANNELS ||--o{ CHANNEL_MESSAGES : has
  USERS ||--o{ CHANNEL_MESSAGES : sends
```

## 8) Schema Diagram (Database Schema)

The authoritative schema is defined in `server/database/schema.sql`. Key tables:

### Core
- `users(id, name, email, password, role, department, participation_score, …)`
- `activities(id, title, start_time, end_time, organizer_id, capacity, type, cancelled_at, …)`
- `participants(id, user_id, activity_id, status, skill_level, attendance_status, …)`

### Scheduling
- `timetable(id, user_id, course_code, day_of_week, start_time, end_time)`
- `availability(id, user_id, day_of_week, start_time, end_time)`

### Interests and tags (normalized lookups)
- `interests(id, name)`, `user_interests(user_id, interest_id)`
- `tags(id, name)`, `activity_tags(activity_id, tag_id)`

### Social, messaging, and notifications
- `friendships(id, user_id_1, user_id_2, initiator_id, status, …)`
- `messages(id, sender_id, receiver_id?, activity_id?, content, timestamp)` (direct OR activity chat)
- `channels`, `channel_members`, `channel_messages`, `channel_bans`
- `notifications(id, user_id, message, is_read, created_at)`
- `invitations(id, sender_id, receiver_id, activity_id, status, created_at)`

### Teams and specialized activity data
- `teams(id, activity_id, name)`, `team_members(id, team_id, user_id, role)`
- `activity_tours(activity_id, …)`, `activity_tour_days`, `activity_tour_budget_items`
- `activity_esports(activity_id, game_name)`
- `activity_prizes(activity_id, rank, type, title, …)`

### Safety + auditing helpers
- `activity_reminders` and `activity_sms_events` prevent duplicate reminder sends
- `user_phones` supports multiple phone numbers per user

### Table summary (data dictionary)
| Table | Purpose | Primary key | Foreign keys (→) |
|---|---|---|---|
| `users` | User accounts + profile | `id` | — |
| `user_phones` | Multiple phone numbers per user | `id` | `user_id` → `users.id` |
| `interests` | Interest lookup | `id` | — |
| `user_interests` | User↔interest junction | (`user_id`, `interest_id`) | `user_id` → `users.id`, `interest_id` → `interests.id` |
| `friendships` | Friend relationships | `id` | `user_id_1`/`user_id_2`/`initiator_id` → `users.id` |
| `activities` | Activities/events | `id` | `organizer_id` → `users.id`, `cancelled_by` → `users.id` |
| `activity_prizes` | Prizes/trophies per activity | `id` | `activity_id` → `activities.id` |
| `activity_tours` | Tour-only details | `activity_id` | `activity_id` → `activities.id` |
| `activity_tour_days` | Tour itinerary by day | `id` | `activity_id` → `activities.id` |
| `activity_tour_budget_items` | Tour budget items | `id` | `activity_id` → `activities.id` |
| `activity_esports` | Esports-only metadata | `activity_id` | `activity_id` → `activities.id` |
| `tags` | Activity tag lookup | `id` | — |
| `activity_tags` | Activity↔tag junction | (`activity_id`, `tag_id`) | `activity_id` → `activities.id`, `tag_id` → `tags.id` |
| `participants` | RSVPs + attendance | `id` | `user_id` → `users.id`, `activity_id` → `activities.id`, `attendance_marked_by` → `users.id` |
| `timetable` | Weekly class schedule | `id` | `user_id` → `users.id` |
| `availability` | Weekly availability blocks | `id` | `user_id` → `users.id` |
| `teams` | Teams per activity | `id` | `activity_id` → `activities.id` |
| `team_members` | Team↔user junction | `id` | `team_id` → `teams.id`, `user_id` → `users.id` |
| `notifications` | User notifications | `id` | `user_id` → `users.id` |
| `invitations` | Activity invitations | `id` | `sender_id`/`receiver_id` → `users.id`, `activity_id` → `activities.id` |
| `messages` | Direct or activity chat | `id` | `sender_id`/`receiver_id` → `users.id`, `activity_id` → `activities.id` |
| `activity_reminders` | Reminder de-duplication | `id` | `user_id` → `users.id`, `activity_id` → `activities.id` |
| `activity_sms_events` | SMS event de-duplication | `id` | `user_id` → `users.id`, `activity_id` → `activities.id` |
| `channels` | Chat channels | `id` | `created_by` → `users.id` |
| `channel_members` | Channel↔user membership | (`channel_id`, `user_id`) | `channel_id` → `channels.id`, `user_id` → `users.id` |
| `channel_messages` | Messages in channels | `id` | `channel_id` → `channels.id`, `sender_id` → `users.id` |
| `channel_bans` | Channel bans | (`channel_id`, `user_id`) | `channel_id` → `channels.id`, `user_id` → `users.id`, `banned_by` → `users.id` |

## 9) Queries for Feature Implementation (SQL)
All SQL queries in the backend are executed via labelled helpers (`dbAllL`, `dbGetL`, `dbRunL`). Each query is prefixed with a searchable SQL comment label. This makes it easy to locate the exact SQL per feature in `server/src/routes/*` and `server/src/jobs/*`.

Below are representative queries used for core features (copied from the backend, with minor formatting only).

### A) Activity listing (with tags + participant counts)
```sql
/* routes.activities.list */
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
ORDER BY a.start_time ASC;
```

### B) RSVP schedule clash detection (time overlap against timetable)
```sql
/* routes.activities.rsvp.selectScheduleClashes */
SELECT * FROM timetable
WHERE user_id = ?
  AND day_of_week = ?
  AND (
    (start_time <= ? AND end_time > ?) OR
    (start_time < ? AND end_time >= ?) OR
    (start_time >= ? AND end_time <= ?)
  );
```

### C) Capacity enforcement (count accepted RSVPs)
```sql
/* routes.activities.rsvp.selectAcceptedCount */
SELECT COUNT(*) as count
FROM participants
WHERE activity_id = ? AND status = 'accepted';
```

### C.1) Safety trigger (prevents overbooking at DB level)
```sql
/* server/database/schema.sql: prevent_overbooking */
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
```

### D) Notification creation (DB-backed alerts)
```sql
/* routes.activities.rsvp.insertNotification */
INSERT INTO notifications (user_id, message)
VALUES (?, ?);
```

### E) Direct chat between friends
```sql
/* routes.messages.friendChat.listMessages */
SELECT m.*, u.name as sender_name
FROM messages m
JOIN users u ON u.id = m.sender_id
WHERE (m.sender_id = ? AND m.receiver_id = ?)
   OR (m.sender_id = ? AND m.receiver_id = ?)
ORDER BY m.timestamp ASC;
```

### F) Channel membership + messages
```sql
/* routes.channels.listForUser */
SELECT c.id, c.name, c.is_public, c.created_at,
       cm.role,
       (SELECT COUNT(*) FROM channel_members m WHERE m.channel_id = c.id AND m.left_at IS NULL) as member_count,
       (SELECT m.created_at FROM channel_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at,
       (SELECT m.content FROM channel_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message
FROM channels c
JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = ? AND cm.left_at IS NULL
ORDER BY COALESCE(
    (SELECT m.created_at FROM channel_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1),
    c.created_at
) DESC;
```

```sql
/* routes.channels.sendMessage.insertMessage */
INSERT INTO channel_messages (channel_id, sender_id, content)
VALUES (?, ?, ?);
```

### G) Recommendations (candidate activities filtered by interests and time)
```sql
/* routes.recommendations.activities.selectCandidateActivities */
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
ORDER BY a.start_time ASC
LIMIT 200;
```

## 10) Application Screenshots
How to run for screenshots:
- Windows dev mode: run `run.bat` and open `http://localhost:5173`
- Docker (hosted build): run `docker compose up --build` and open `http://localhost:3000`

Add screenshots of the running application (at minimum):
- Login/Register page
- Home / activity list page
- Activity details page (RSVP + tags)
- Calendar or Timetable page
- Availability page
- Chat (channels or activity chat)
- Admin page (if implemented)

Suggested folder: `docs/screenshots/`

Example Markdown embeds:
- `![Home](screenshots/home.png)`
- `![Activity Details](screenshots/activity-details.png)`

## 11) Limitations (if any)
- SQLite is excellent for demos and local hosting, but multi-user write concurrency is limited compared to server-grade DBMSs.
- No real-time WebSocket chat (messages are stored and fetched via REST).
- Schedule clash detection is based on weekly timetable entries; it does not import official calendars automatically.
- Some recommendation features are heuristic-based (not ML), tuned for a small-to-medium campus demo dataset.

## 12) Future Work (if any)
- Add real-time messaging via WebSockets (still persisting messages in DB).
- Improve recommendation scoring (hybrid collaborative filtering + content-based).
- Add official timetable import (CSV/ICS) and calendar sync.
- Add finer-grained roles (organizer/moderator) and audit logs.
- Add reporting dashboards for admins and clubs.
- Consider migrating to PostgreSQL/MySQL for production-scale concurrency and analytics.

## 13) Conclusion
CampLink demonstrates a DBMS-focused campus activity system where the relational database drives the application’s core workflows: activity management, RSVP tracking, timetable-aware clash detection, messaging, notifications, and team formation. The design emphasizes normalized modeling for many-to-many relationships (tags/interests), referential integrity via foreign keys, and performance through indexes and a safety trigger to prevent overbooking.
