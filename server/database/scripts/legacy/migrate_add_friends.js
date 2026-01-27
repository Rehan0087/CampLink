const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const serverRoot = path.resolve(__dirname, '..', '..', '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../../../src/config');
const dbPath = resolveDbPath();
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    console.log('Adding friendships and invitations tables...');

    db.run(`
        CREATE TABLE IF NOT EXISTS friendships (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id_1 INTEGER NOT NULL,
            user_id_2 INTEGER NOT NULL,
            status TEXT DEFAULT 'pending', -- pending, accepted, blocked
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id_1) REFERENCES users(id),
            FOREIGN KEY(user_id_2) REFERENCES users(id),
            UNIQUE(user_id_1, user_id_2)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS invitations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id INTEGER NOT NULL,
            receiver_id INTEGER NOT NULL,
            activity_id INTEGER NOT NULL,
            status TEXT DEFAULT 'pending', -- pending, accepted, declined
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(sender_id) REFERENCES users(id),
            FOREIGN KEY(receiver_id) REFERENCES users(id),
            FOREIGN KEY(activity_id) REFERENCES activities(id)
        )
    `, (err) => {
        if (err) {
            console.error('Error creating tables:', err.message);
        } else {
            console.log('Tables created successfully.');
        }
    });

    db.close();
});
