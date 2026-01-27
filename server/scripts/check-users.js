const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const serverRoot = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../src/config');
const dbPath = resolveDbPath();
const db = new sqlite3.Database(dbPath);

db.all(`SELECT id, name, email, university_id FROM users LIMIT 5`, (err, rows) => {
    if (err) console.error(err);
    else console.log('Users:', rows);
});

db.all(`SELECT * FROM participants LIMIT 5`, (err, rows) => {
    if (err) console.error(err);
    else console.log('Participants:', rows);
});

db.close();

