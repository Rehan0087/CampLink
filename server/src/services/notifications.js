const { dbRunL } = require('../db');

const createInAppNotification = async (userId, message) => {
  await dbRunL('notifications.createInAppNotification', `INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [
    userId,
    message
  ]);
};

module.exports = { createInAppNotification };
