# CampLink – Project Summary
CampLink is a DBMS‑centric campus social platform designed to help students create, discover, and join campus activities while avoiding timetable clashes. The system centralizes informal events such as sports, study groups, club meetings, and tours into one organized platform integrated with student schedules.
Problem Statement
Students often rely on fragmented social apps and manual coordination to organize campus activities. This leads to schedule conflicts, poor attendance, lack of fairness in participation, and no centralized record.
Project Objectives
- Centralize campus activities and groups
- Prevent schedule clashes using timetable data
- Manage capacity and waitlists fairly
- Improve event discovery and participation
- Demonstrate strong DBMS design principles
System Architecture
The system uses a relational database (PostgreSQL/MySQL) as its core. Business rules such as clash detection, capacity control, and waitlist promotion are enforced using constraints and triggers. A REST or GraphQL API connects the database with the frontend, while background workers handle notifications and heavy processing tasks.
Core Features (Current)
- User authentication and student profiles
- Activity creation and management
- RSVP system with organizer approval
- Automatic clash detection with class schedules
- Capacity limits and waitlist auto‑promotion
- Activity discovery using filters (date, tags, clubs)
- Notification system (email / in‑app)
- Admin dashboard and audit logs
Database Design Highlights
Key tables include Students, Courses, Class_Schedules, Activities, Activity_Participants, Clubs, Tags, Availability_Overrides, and Notifications. Triggers enforce business rules, while indexes and materialized views optimize performance.
Proposed Feature Upgrades
1. Smart Recommendations – suggest activities based on interests and history
2. AI‑based clash resolution suggestions
3. Attendance prediction to optimize capacity
4. Automated tagging using NLP
5. Calendar sync with Google / Outlook
6. Role‑based permissions (organizer, moderator, admin)
7. Analytics dashboard for clubs and admins
8. Mobile app integration
9. Gamification (badges, participation score)
10. Chatbot for quick activity creation
Future Scope
The platform can be scaled to multiple campuses, integrated with official university systems, and enhanced using machine learning models for better engagement and automation.
Conclusion
CampLink is a practical, scalable, and DBMS‑focused project that demonstrates real‑world application of database design, triggers, and system integration. With advanced features and AI enhancements, it can evolve into a full‑fledged campus engagement platform.


Here’s a **full, organized plan** for your **Frontend + Backend + all pages (design summary)** for the **CampLink** project. 

---

## 1) Tech Stack Plan (Simple + DBMS-focused)

### Frontend (choose one)

* **Option A (best):** React + Tailwind + React Router
* **Option B (easy):** HTML/CSS/Bootstrap + JS
* **Option C (full-stack simple):** PHP (views) + Bootstrap

### Backend (choose one)

* **Option A (best):** Node.js (Express) / Python (Django/Flask) + PostgreSQL
* **Option B (simple DBMS demo):** PHP + MySQL/PostgreSQL

### Core DB

* PostgreSQL (recommended) or MySQL
* Use **triggers/constraints** for: clash check, capacity, waitlist autopromotion, audit logs.

---

## 2) Backend Full Plan (Modules + Responsibilities)

### A) Auth & User Module

**Features**

* Register/Login/Logout
* Role-based access: Student, Organizer, Club Admin, System Admin
* Profile edit

**Tables**

* users, students, roles, user_roles

**Endpoints**

* POST /auth/register
* POST /auth/login
* GET /me
* PUT /me/profile

---

### B) Timetable & Availability Module (Clash Detection Core)

**Features**

* Add/Import class schedule
* Availability overrides (busy/free blocks)
* Clash check engine

**Tables**

* courses, class_schedules, availability_overrides

**Endpoints**

* GET /timetable
* POST /timetable/import
* POST /availability/override
* GET /activities/:id/clash-check

**Important DB Rule**

* On RSVP acceptance → trigger checks clash with schedules + overrides.

---

### C) Activities Module (Main)

**Features**

* Create/edit/delete activity
* Activity types: sports/study/club/tour etc.
* Tags + club association
* Capacity, waitlist, approval mode

**Tables**

* activities, tags, activity_tags, clubs

**Endpoints**

* POST /activities
* GET /activities (filters: date, tag, club, free-slots)
* GET /activities/:id
* PUT /activities/:id
* DELETE /activities/:id

---

### D) RSVP + Waitlist Module

**Features**

* RSVP request
* Organizer approval (optional)
* Auto waitlist when full
* Auto promotion from waitlist when a seat frees

**Tables**

* activity_participants (status: pending/accepted/waitlisted/rejected/cancelled)

**Endpoints**

* POST /activities/:id/rsvp
* POST /activities/:id/cancel-rsvp
* POST /activities/:id/approve/:userId
* POST /activities/:id/reject/:userId
* GET /activities/:id/participants

**DB Rules**

* trigger: enforce capacity
* trigger: if accepted cancels → promote next waitlist

---

### E) Discovery + Search Module

**Features**

* Search by keyword
* Filter by: date, tag, club, location, “only show free time”
* Recommended activities (later)

**Endpoints**

* GET /search?query=
* GET /activities?tag=&date=&club=&freeSlot=true

---

### F) Notifications Module

**Features**

* In-app notifications
* Optional email/push later
* Preferences per user

**Tables**

* notifications, notification_preferences

**Endpoints**

* GET /notifications
* POST /notifications/read
* PUT /notification-preferences

**Background Worker**

* Sends notifications on RSVP updates, reminders, waitlist promotions.

---

### G) Admin & Moderation Module

**Features**

* Manage users/clubs/activities
* Reported content
* Audit logs

**Tables**

* audit_logs, reports, admin_actions

**Endpoints**

* GET /admin/dashboard
* GET /admin/users
* PUT /admin/user/:id/status
* GET /admin/reports
* POST /admin/action

---

## 3) Frontend Full Plan (Pages + UI Design Summary)

### Global Layout (All Pages)

* **Top Navbar:** Search bar + Create Activity + Notifications + Profile
* **Sidebar (desktop):** Home, Calendar, Clubs, My Activities, Settings, Admin (if role)
* **Reusable UI components**

  * ActivityCard, TagChip, ClubBadge
  * FilterPanel, DatePicker
  * RSVPButton (shows status)
  * ClashWarningModal
  * WaitlistBadge + CapacityBar

---

## 4) Full Page List (All Pages + What’s inside)

### 1. Landing Page (Public)

**Goal:** show platform + login/register buttons
**Sections**

* Hero + “Find activities without schedule conflicts”
* Features list
* Screenshots area (optional)

---

### 2. Register Page

* Name, email, student ID
* Password
* Department/semester
* “Import timetable now” (optional step)

---

### 3. Login Page

* Email + password
* Forgot password (optional)

---

### 4. Home / Activity Feed (Main)

**This is your most important UI**

* Filter bar: Date, Tag, Club, “Show only free time”
* Activity list cards (capacity + time)
* “Recommended for you” section (future)

ActivityCard shows:

* Title, time, location
* Organizer + club
* Seats left, tags
* Clash status badge (✅ free / ⚠️ clashes)

---

### 5. Activity Details Page

**Sections**

* Activity header (title, tags, organizer, time)
* Capacity bar + seats left
* RSVP button (Pending/Accepted/Waitlisted)
* Clash warning panel (shows which class conflicts)
* Participants list (organizer can view)
* Comments/updates (optional)

---

### 6. Create Activity Page (Organizer)

Form fields:

* Title, description
* Date/time (start-end)
* Location (text + optional map later)
* Capacity
* Approval mode: auto-accept or organizer approval
* Tags selection
* Club (optional)

---

### 7. Edit Activity Page (Organizer)

Same as create but prefilled + “Cancel activity” action.

---

### 8. My Activities Page

Tabs:

* Going (Accepted)
* Pending
* Waitlisted
* Hosted (created by me)

Each item: quick actions (cancel RSVP / manage)

---

### 9. Calendar View Page

* Month/Week toggle
* Shows:

  * Class schedule blocks
  * Accepted activities
  * Waitlisted/pending (lighter color)
* Button: “Find activities in my free slots”

---

### 10. Timetable Import / Manage Page

* Manual add class schedule
* Import CSV/ICS
* View schedule table
* Add availability override (busy/free exceptions)

---

### 11. Clubs Page

* Club list + search
* Join/Leave club
* Club activities list

---

### 12. Club Details Page

* Club info + admins
* Upcoming events
* Members list (admin only)
* Create activity under club

---

### 13. Notifications Page

* List notifications (RSVP approved, reminder, promoted)
* Mark read / clear

---

### 14. Settings Page

* Profile info
* Notification preferences
* Privacy toggles (show profile to others or not)

---

### 15. Admin Dashboard (Admin only)

Cards:

* Total users, activities, clubs
* Reports count
* Recent audit logs
  Tables:
* Users management
* Reported activities

---

## 5) Frontend Navigation Map (Quick)

* Landing → Login/Register
* Home → Activity Details → RSVP
* Home → Create Activity
* My Activities → Details / Manage
* Calendar → Find free-slot activities
* Clubs → Club Details → Club Activities
* Admin → Dashboard → Users/Reports

---

## 6) API + Frontend Integration Plan (Simple)

Frontend screens call backend:

* Home: GET /activities + filters
* Details: GET /activities/:id
* RSVP: POST /activities/:id/rsvp
* Calendar: GET /timetable + GET accepted activities
* Notifications: GET /notifications

---

## 7) Extra “Upgrade Features” (Nice for marks)

* Google Calendar sync
* Map integration for location
* Chat inside activity (simple realtime later)
* AI recommendations + smart tagging
* Attendance prediction + auto adjust waitlist rules
* QR attendance check-in at event

---

If you want, I can also **make a Word/PDF “UI Pages Design Summary”** with:

* page-by-page layout
* components list
* navigation flow diagram
* backend module diagram
  Just say: **“make doc”** and I’ll generate it.
