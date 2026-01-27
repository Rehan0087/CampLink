const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');

const { resolveDbPath } = require('./config');
const { withSqlComment } = require('./sql');

const dbPath = resolveDbPath();
if (dbPath !== ':memory:') {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Could not connect to database', err);
    process.exit(1);
  } else {
    console.log(`Connected to SQLite database (${dbPath})`);
  }
});

db.serialize(() => {
  db.run('PRAGMA foreign_keys = ON');
  db.run('PRAGMA journal_mode = WAL');
  db.run('PRAGMA synchronous = NORMAL');
  db.run('PRAGMA busy_timeout = 5000');
  db.run('PRAGMA temp_store = MEMORY');
  // Keep WAL from growing forever and help external tools that read only the main .db file.
  db.run('PRAGMA wal_autocheckpoint = 200');
});

const dbRun = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });

const dbGet = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });

const dbAll = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

const dbRunL = (label, sql, params = []) => dbRun(withSqlComment(label, sql), params);
const dbGetL = (label, sql, params = []) => dbGet(withSqlComment(label, sql), params);
const dbAllL = (label, sql, params = []) => dbAll(withSqlComment(label, sql), params);

const dbCheckpoint = (mode = 'PASSIVE') =>
  new Promise((resolve, reject) => {
    db.get(`PRAGMA wal_checkpoint(${mode});`, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });

const closeDb = () =>
  new Promise((resolve, reject) => {
    db.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });

const checkpointIntervalMs = Number(process.env.DB_CHECKPOINT_INTERVAL_MS ?? 60000);
if (Number.isFinite(checkpointIntervalMs) && checkpointIntervalMs > 0) {
  const timer = setInterval(() => {
    dbCheckpoint('PASSIVE').catch(() => {
      /* ignore background checkpoint errors */
    });
  }, checkpointIntervalMs);
  timer.unref?.();
}

module.exports = {
  db,
  dbAll,
  dbAllL,
  dbGet,
  dbGetL,
  dbPath,
  dbCheckpoint,
  dbRun,
  dbRunL,
  closeDb
};

