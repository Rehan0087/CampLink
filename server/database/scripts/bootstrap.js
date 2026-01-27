const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const serverRoot = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.resolve(serverRoot, '.env') });

const { resolveDbPath } = require('../../src/config');

const dbPath = resolveDbPath();
const schemaPath = path.resolve(__dirname, '..', 'schema.sql');

const dbGet = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });

const dbExec = (db, sql) =>
  new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });

async function bootstrap() {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new sqlite3.Database(dbPath);
  try {
    await dbExec(db, 'PRAGMA foreign_keys = ON;');
    const anyUserTable = await dbGet(
      db,
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1`
    );

    if (anyUserTable) {
      const usersTable = await dbGet(
        db,
        `SELECT name FROM sqlite_master WHERE type='table' AND name='users' LIMIT 1`
      );
      if (!usersTable) {
        throw new Error(
          `Database at ${dbPath} has tables but is missing "users". Refusing to run schema.sql (it drops tables).`
        );
      }
      console.log('Database already initialized; skipping schema bootstrap.');
      return;
    }

    console.log('Bootstrapping empty database via schema.sql...');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    await dbExec(db, 'PRAGMA foreign_keys = OFF;');
    await dbExec(db, schema);
    await dbExec(db, 'PRAGMA foreign_keys = ON;');
    console.log('Schema bootstrap complete.');
  } finally {
    db.close();
  }
}

bootstrap().catch((err) => {
  console.error('Database bootstrap failed:', err.message);
  process.exitCode = 1;
});

