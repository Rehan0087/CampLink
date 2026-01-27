const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const serverRoot = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../src/config');
const dbPath = resolveDbPath();
const db = new sqlite3.Database(dbPath);

console.log('--- User 6 Notifications ---');
db.all(`SELECT * FROM notifications WHERE user_id = 6`, (err, rows) => {
    if (err) console.error(err);
    else console.log(rows);
});

console.log('--- User 6 Joined Activities ---');
db.all(`
    SELECT a.title, p.status 
    FROM participants p 
    JOIN activities a ON p.activity_id = a.id 
    WHERE p.user_id = 6
`, (err, rows) => {
    if (err) console.error(err);
    else console.log(rows);
});

db.close();

