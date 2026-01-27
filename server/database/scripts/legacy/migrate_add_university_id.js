const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const serverRoot = path.resolve(__dirname, '..', '..', '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../../../src/config');
const dbPath = resolveDbPath();
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    db.run("ALTER TABLE users ADD COLUMN university_id TEXT", (err) => {
        if (err) {
            if (err.message.includes('duplicate column name')) {
                console.log('Column university_id already exists.');
            } else {
                console.error('Error adding column:', err.message);
            }
        } else {
            console.log('Successfully added university_id column to users table.');
        }
    });
});

db.close();
