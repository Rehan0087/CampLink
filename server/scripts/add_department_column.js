const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { resolveDbPath } = require('../src/config');

const dbPath = resolveDbPath();
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    console.log('Running migration: Add department to activities table');

    db.run(`ALTER TABLE activities ADD COLUMN department TEXT`, (err) => {
        if (err) {
            if (err.message.includes('duplicate column name')) {
                console.log('Column "department" already exists. Skipping.');
            } else {
                console.error('Error adding column:', err.message);
            }
        } else {
            console.log('Successfully added "department" column to "activities" table.');
        }
    });

    db.close();
});
