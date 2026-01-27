const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const serverRoot = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../src/config');
const dbPath = resolveDbPath();
const db = new sqlite3.Database(dbPath);

const tables = [
    'users',
    'notifications',
    'participants',
    'timetable',
    'availability',
    'activity_reminders',
    'user_phones',
    'activity_sms_events',
    'invitations',
    'friendships'
];

db.serialize(() => {
    tables.forEach(table => {
        db.get(`SELECT COUNT(*) as count FROM ${table}`, (err, row) => {
            if (err) {
                console.error(`Error counting ${table}:`, err.message);
            } else {
                console.log(`${table}: ${row.count}`);
            }
        });
    });
});

db.close();
