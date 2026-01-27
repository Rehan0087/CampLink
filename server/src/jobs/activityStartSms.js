const { dbAllL, dbRunL } = require('../db');
const { safeTimeZone } = require('../shared');
const { canSendSms, sendSms } = require('../services/sms');

const ACTIVITY_START_POLL_MS = Number(process.env.ACTIVITY_START_POLL_MS || 60000);
const ACTIVITY_START_LOOKBACK_MINUTES = Number(process.env.ACTIVITY_START_LOOKBACK_MINUTES || 5);

const formatDateTime = (date, timeZone) => {
  const tz = safeTimeZone(timeZone);
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' }).format(date);
  } catch {
    return date.toLocaleString();
  }
};

const startActivityStartSmsScheduler = () => {
  let running = false;
  const tick = async () => {
    if (!canSendSms()) return;
    if (running) return;
    running = true;

    try {
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      const lookbackIso = new Date(now - ACTIVITY_START_LOOKBACK_MINUTES * 60 * 1000).toISOString();

      const rows = await dbAllL(
        'jobs.activityStartSms.listRecentlyStartedAcceptedParticipants',
        `
          SELECT p.user_id, COALESCE(up.phone, u.phone) as phone, u.timezone, a.id as activity_id, a.title, a.location, a.start_time
          FROM activities a
          JOIN participants p ON p.activity_id = a.id AND p.status = 'accepted'
          JOIN users u ON u.id = p.user_id
          LEFT JOIN user_phones up ON up.user_id = u.id AND up.is_primary = 1
          WHERE a.cancelled_at IS NULL
            AND a.start_time <= ?
            AND a.start_time >= ?
        `,
        [nowIso, lookbackIso]
      );

      for (const r of rows) {
        const smsTo = process.env.SMS_OVERRIDE_TO || r.phone;
        if (!smsTo) continue;

        const start = new Date(r.start_time);
        const formattedStart = isNaN(start.getTime()) ? null : formatDateTime(start, r.timezone);

        const eventType = 'started';
        const smsGate = await dbRunL(
          'jobs.activityStartSms.insertSmsEvent',
          `INSERT OR IGNORE INTO activity_sms_events (user_id, activity_id, event_type) VALUES (?, ?, ?)`,
          [r.user_id, r.activity_id, eventType]
        );

        if (smsGate.changes === 0) continue;

        const locationSuffix = r.location ? ` @ ${r.location}` : '';
        const when = formattedStart ? ` (${formattedStart})` : '';
        const smsBody = `CampLink: Activity started${when} - ${r.title}${locationSuffix}.`;

        try {
          const result = await sendSms({ to: smsTo, body: smsBody });
          if (result?.skipped) {
            await dbRunL(
              'jobs.activityStartSms.deleteSmsEventOnSkip',
              `DELETE FROM activity_sms_events WHERE user_id = ? AND activity_id = ? AND event_type = ?`,
              [r.user_id, r.activity_id, eventType]
            );
            console.warn('[ACTIVITY START SMS SKIPPED]', result.reason || 'unknown reason');
          }
        } catch (err) {
          await dbRunL(
            'jobs.activityStartSms.deleteSmsEventOnFailure',
            `DELETE FROM activity_sms_events WHERE user_id = ? AND activity_id = ? AND event_type = ?`,
            [r.user_id, r.activity_id, eventType]
          );
          console.error('[ACTIVITY START SMS ERROR]', err.message);
        }
      }
    } catch (err) {
      console.error('[ACTIVITY START SMS JOB ERROR]', err.message);
    } finally {
      running = false;
    }
  };

  tick();
  setInterval(tick, ACTIVITY_START_POLL_MS);
};

module.exports = { startActivityStartSmsScheduler };
