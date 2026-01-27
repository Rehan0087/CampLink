const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { resolveDbPath } = require('../src/config');

const dbPath = resolveDbPath();
console.log('Migrating database at:', dbPath);

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Could not connect to database', err);
        process.exit(1);
    }
    console.log('Connected to database');
});

const columnsToAdd = [
    "ADD COLUMN game_name TEXT"
];

db.serialize(() => {
    columnsToAdd.forEach(col => {
        const sql = `ALTER TABLE activities ${col}`;
        db.run(sql, (err) => {
            if (err) {
                if (err.message.includes('duplicate column name')) {
                    console.log(`Column already exists: ${col.split(' ')[2]}`);
                } else {
                    console.warn(`Error adding column: ${err.message}`);
                }
            } else {
                console.log(`Added column: ${col.split(' ')[2]}`);
            }
        });
    });
});

db.close((err) => {
    if (err) console.error(err);
    else console.log('Migration completed.');
});
