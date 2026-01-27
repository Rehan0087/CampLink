const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const serverRoot = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../src/config');

const openDb = (dbPath) =>
  new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, (err) => {
      if (err) reject(err);
      else resolve(db);
    });
  });

const run = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });

const get = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });

const close = (db) =>
  new Promise((resolve) => {
    db.close(() => resolve());
  });

async function main() {
  const dbPath = resolveDbPath();
  console.log(`Using SQLite DB: ${dbPath}`);

  const message = `verify-db-save ${new Date().toISOString()}`;

  let notificationId = null;
  {
    const db = await openDb(dbPath);
    try {
      await run(db, 'PRAGMA foreign_keys = ON');

      const user = await get(db, 'SELECT id FROM users ORDER BY id ASC LIMIT 1');
      if (!user?.id) {
        throw new Error('No users found. Run `npm run init-db` to create schema + demo data first.');
      }

      await run(db, 'BEGIN');
      try {
        const insert = await run(db, `INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [
          user.id,
          message
        ]);
        notificationId = insert.lastID;
        await run(db, 'COMMIT');
      } catch (err) {
        try {
          await run(db, 'ROLLBACK');
        } catch {
          /* ignore */
        }
        throw err;
      }
    } finally {
      await close(db);
    }
  }

  {
    const db = await openDb(dbPath);
    try {
      const row = await get(db, 'SELECT id, user_id, message FROM notifications WHERE id = ?', [notificationId]);
      if (!row || row.message !== message) {
        throw new Error('Persistence check failed: inserted row not found after reopen.');
      }

      await run(db, 'DELETE FROM notifications WHERE id = ?', [notificationId]);
      console.log('OK: write -> close -> reopen -> read worked (and cleanup deleted the test row).');
    } finally {
      await close(db);
    }
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exitCode = 1;
});

