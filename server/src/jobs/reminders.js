const { dbAllL, dbRunL } = require('../db');
const { safeTimeZone } = require('../shared');
const { canSendSms, sendSms } = require('../services/sms');

const parseWindows = (value, fallback) => {
  const raw = value === undefined ? fallback : String(value);
  return raw
    .split(',')
    .map((s) => Number(String(s).trim()))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => b - a);
};

const REMINDER_WINDOWS_MINUTES = parseWindows(process.env.REMINDER_WINDOWS_MINUTES, '1440,60');
const SMS_REMINDER_WINDOWS_MINUTES = process.env.SMS_REMINDER_WINDOWS_MINUTES === undefined
  ? null
  : parseWindows(process.env.SMS_REMINDER_WINDOWS_MINUTES, '');
const SMS_WINDOW_SET = new Set((SMS_REMINDER_WINDOWS_MINUTES ?? REMINDER_WINDOWS_MINUTES).map((n) => Number(n)));

const REMINDER_POLL_MS = Number(process.env.REMINDER_POLL_MS || 60000);

const formatDateTime = (date, timeZone) => {
  const tz = safeTimeZone(timeZone);
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' }).format(date);
  } catch {
    return date.toLocaleString();
  }
};

const startReminderScheduler = () => {
  if (REMINDER_WINDOWS_MINUTES.length === 0) return;

  const maxWindow = REMINDER_WINDOWS_MINUTES[0];
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      const horizonIso = new Date(now + (maxWindow * 60 + 10) * 1000).toISOString();

      const rows = await dbAllL(
        'jobs.reminders.listUpcomingAcceptedParticipants',
        `
                SELECT p.user_id, COALESCE(up.phone, u.phone) as phone, u.timezone, a.id as activity_id, a.title, a.location, a.start_time
                FROM activities a
                JOIN participants p ON p.activity_id = a.id AND p.status = 'accepted'
                JOIN users u ON u.id = p.user_id
                LEFT JOIN user_phones up ON up.user_id = u.id AND up.is_primary = 1
                WHERE a.start_time >= ?
                  AND a.start_time <= ?
                  AND a.cancelled_at IS NULL
            `,
        [nowIso, horizonIso]
      );

      for (const r of rows) {
        const start = new Date(r.start_time);
        if (isNaN(start.getTime())) continue;

        const diffMs = start.getTime() - now;
        if (diffMs <= 0) continue;

        const diffMinutes = diffMs / 60000;
        const formattedStart = formatDateTime(start, r.timezone);

        for (const windowMinutes of REMINDER_WINDOWS_MINUTES) {
          if (diffMinutes > windowMinutes) continue;

          const insert = await dbRunL(
            'jobs.reminders.insertReminderWindow',
            `INSERT OR IGNORE INTO activity_reminders (user_id, activity_id, reminder_minutes) VALUES (?, ?, ?)`,
            [r.user_id, r.activity_id, windowMinutes]
          );

          if (insert.changes === 0) continue;

          const friendly = windowMinutes >= 60 ? `${Math.round(windowMinutes / 60)}h` : `${windowMinutes}m`;

          await dbRunL('jobs.reminders.insertNotification', `INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [
            r.user_id,
            `Reminder (${friendly}): "${r.title}" starts at ${formattedStart}.`
          ]);

          if (!SMS_WINDOW_SET.has(windowMinutes)) continue;
          if (!canSendSms()) continue;
          const smsTo = process.env.SMS_OVERRIDE_TO || r.phone;
          if (!smsTo) continue;

          const eventType = `reminder_${windowMinutes}`;
          const smsGate = await dbRunL(
            'jobs.reminders.insertSmsEvent',
            `INSERT OR IGNORE INTO activity_sms_events (user_id, activity_id, event_type) VALUES (?, ?, ?)`,
            [r.user_id, r.activity_id, eventType]
          );

          if (smsGate.changes === 0) continue;

          const locationSuffix = r.location ? ` @ ${r.location}` : '';
          const smsBody = `CampLink reminder (${friendly}): ${r.title} starts at ${formattedStart}${locationSuffix}.`;

          try {
            const result = await sendSms({ to: smsTo, body: smsBody });
            if (result?.skipped) {
              await dbRunL(
                'jobs.reminders.deleteSmsEventOnSkip',
                `DELETE FROM activity_sms_events WHERE user_id = ? AND activity_id = ? AND event_type = ?`,
                [r.user_id, r.activity_id, eventType]
              );
              console.warn('[REMINDER SMS SKIPPED]', result.reason || 'unknown reason');
            }
          } catch (err) {
            await dbRunL(
              'jobs.reminders.deleteSmsEventOnFailure',
              `DELETE FROM activity_sms_events WHERE user_id = ? AND activity_id = ? AND event_type = ?`,
              [r.user_id, r.activity_id, eventType]
            );
            console.error('[REMINDER SMS ERROR]', err.message);
          }
        }
      }
    } catch (err) {
      console.error('[REMINDER JOB ERROR]', err.message);
    } finally {
      running = false;
    }
  };

  tick();
  setInterval(tick, REMINDER_POLL_MS);
};

module.exports = { startReminderScheduler };
