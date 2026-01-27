const { dbAllL, dbGetL } = require('../db');
const { DAYS } = require('../shared');

const getUserStatus = async (userId) => {
  try {
    const now = new Date();
    const currentDay = DAYS[now.getDay()];
    const currentTime = now.toTimeString().slice(0, 5); // "HH:MM"

    const clash = await dbGetL(
      'services.userStatus.getUserStatus.clash',
      `
            SELECT * FROM timetable 
            WHERE user_id = ? 
            AND day_of_week = ? 
            AND start_time <= ? 
            AND end_time > ?
        `,
      [userId, currentDay, currentTime, currentTime]
    );

    return clash ? 'in class' : 'free';
  } catch (err) {
    console.error('Error fetching status:', err);
    return 'unknown';
  }
};

const getUserStatuses = async (userIds) => {
  const ids = (Array.isArray(userIds) ? userIds : [])
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0);

  const unique = Array.from(new Set(ids));
  if (unique.length === 0) return {};

  try {
    const now = new Date();
    const currentDay = DAYS[now.getDay()];
    const currentTime = now.toTimeString().slice(0, 5); // "HH:MM"

    const placeholders = unique.map(() => '?').join(', ');
    const inClassRows = await dbAllL(
      'services.userStatus.getUserStatuses.inClassUsers',
      `
        SELECT DISTINCT user_id
        FROM timetable
        WHERE user_id IN (${placeholders})
          AND day_of_week = ?
          AND start_time <= ?
          AND end_time > ?
      `,
      [...unique, currentDay, currentTime, currentTime]
    );

    const inClass = new Set(inClassRows.map((r) => r.user_id));
    const out = {};
    for (const id of unique) out[id] = inClass.has(id) ? 'in class' : 'free';
    return out;
  } catch (err) {
    console.error('Error fetching statuses:', err);
    const out = {};
    for (const id of unique) out[id] = 'unknown';
    return out;
  }
};

module.exports = { getUserStatus, getUserStatuses };
