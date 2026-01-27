const express = require('express');

const { dbAllL, dbGetL, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');

const router = express.Router();

router.get('/invitations', authenticate, async (req, res) => {
  try {
    // List pending invitations for the current user, including sender name and activity title/start_time.
    // Params: (1) receiver_id (current user).
    const rows = await dbAllL(
      'routes.invitations.listPendingForUser',
      `
            SELECT i.*, 
                   u.name as sender_name, 
                   a.title as activity_title, a.start_time
            FROM invitations i
            JOIN users u ON i.sender_id = u.id
            JOIN activities a ON i.activity_id = a.id
            WHERE i.receiver_id = ? AND i.status = 'pending'
        `,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/invitations/:id/respond', authenticate, async (req, res) => {
  const { action } = req.body; // 'accepted', 'declined'
  try {
    // Fetch the invitation row (used to validate + get activity_id for auto-RSVP).
    // Params: (1) invitation_id.
    const invite = await dbGetL('routes.invitations.respond.selectInvite', 'SELECT * FROM invitations WHERE id = ?', [req.params.id]);
    if (!invite) return res.status(404).json({ error: 'Invitation not found' });

    // Update invitation status (accepted/declined).
    // Params: (1) next_status, (2) invitation_id.
    await dbRunL('routes.invitations.respond.updateStatus', `UPDATE invitations SET status = ? WHERE id = ?`, [action, req.params.id]);

    if (action === 'accepted') {
      // Auto RSVP
      // Ensure the receiver becomes an accepted participant (idempotent).
      // Params: (1) user_id, (2) activity_id.
      await dbRunL('routes.invitations.respond.autoAcceptParticipant', `INSERT OR IGNORE INTO participants (user_id, activity_id, status) VALUES (?, ?, 'accepted')`, [
        req.user.id,
        invite.activity_id
      ]);
      // Small engagement metric bump when user accepts an invite.
      // Params: (1) user_id.
      await dbRunL('routes.invitations.respond.incrementParticipationScore', `UPDATE users SET participation_score = participation_score + 1 WHERE id = ?`, [req.user.id]);
    }
    res.json({ message: `Invitation ${action}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
