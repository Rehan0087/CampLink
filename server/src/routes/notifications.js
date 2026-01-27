const express = require('express');

const { dbAllL, dbGetL, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');

const router = express.Router();

router.get('/notifications', authenticate, async (req, res) => {
  try {
    // Fetch all notifications for the current user (newest first).
    // Params: (1) user_id.
    const rows = await dbAllL(
      'routes.notifications.listForUser',
      `
            SELECT * FROM notifications 
            WHERE user_id = ? 
            ORDER BY created_at DESC
        `,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/notifications/read', authenticate, async (req, res) => {
  const { ids } = req.body || {};
  try {
    if (Array.isArray(ids) && ids.length > 0) {
      const placeholders = ids.map(() => '?').join(', ');
      // Mark a specific set of notifications as read (scoped to the current user).
      // Params: (1) user_id, (2..N) notification ids.
      await dbRunL(
        'routes.notifications.markReadByIds',
        `UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id IN (${placeholders})`,
        [req.user.id, ...ids]
      );
    } else {
      // Mark *all* notifications as read for the current user.
      // Params: (1) user_id.
      await dbRunL('routes.notifications.markAllReadForUser', `UPDATE notifications SET is_read = 1 WHERE user_id = ?`, [
        req.user.id
      ]);
    }
    res.json({ message: 'Notifications marked as read' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/notifications/unread-count', authenticate, async (req, res) => {
  try {
    // Count unread notifications for the navbar badge.
    // Params: (1) user_id.
    const row = await dbGetL(
      'routes.notifications.unreadCountForUser',
      `SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0`,
      [req.user.id]
    );
    res.json({ unread: row?.count || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
