const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const { PORT } = require('./config');
const { createApp } = require('./app');
const { closeDb, dbCheckpoint } = require('./db');
const { startReminderScheduler } = require('./jobs/reminders');
const { startActivityStartSmsScheduler } = require('./jobs/activityStartSms');

const app = createApp();

const server = app.listen(PORT, '0.0.0.0');

server.on('listening', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
  startReminderScheduler();
  startActivityStartSmsScheduler();
});

server.on('error', (err) => {
  if (err?.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use.`);
    console.error('Stop the other process using it, or change `PORT` in `server/.env`.');
    process.exit(1);
  }

  console.error('Server failed to start:', err);
  process.exit(1);
});

let shuttingDown = false;
const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`\nShutting down (${signal})...`);

  await new Promise((resolve) => server.close(resolve));

  try {
    await dbCheckpoint('TRUNCATE');
  } catch {
    // ignore checkpoint errors during shutdown
  }

  try {
    await closeDb();
  } catch {
    // ignore close errors during shutdown
  }

  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
