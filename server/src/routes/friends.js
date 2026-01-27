const express = require('express');

const { dbAllL, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');
const { listForResponse } = require('../shared');
const { getUserStatuses } = require('../services/userStatus');

const router = express.Router();
// --- FRIEND ROUTES ---

router.post('/friends/request', authenticate, async (req, res) => {
    const { friend_id } = req.body;
    if (req.user.id === friend_id) return res.status(400).json({ error: 'Cannot friend yourself' });

    try {
        // Enforce consistent ordering: id1 < id2 to prevent duplicates
        const id1 = Math.min(req.user.id, friend_id);
        const id2 = Math.max(req.user.id, friend_id);

        await dbRunL(
            'routes.friends.request.insertFriendship',
            // Create a pending friendship between two users.
            // Params: (1) smaller_user_id, (2) larger_user_id, (3) initiator_id.
            `INSERT INTO friendships (user_id_1, user_id_2, initiator_id, status) VALUES (?, ?, ?, 'pending')`,
            [id1, id2, req.user.id]
        );
        res.status(201).json({ message: 'Friend request sent' });
    } catch (err) {
        if (err.message.includes('UNIQUE')) {
            return res.status(400).json({ error: 'Friend request already exists' });
        }
        res.status(500).json({ error: err.message });
    }
});

router.post('/friends/respond', authenticate, async (req, res) => {
    const { friendship_id, action } = req.body; // action: 'accepted', 'rejected' (delete)
    try {
        if (action === 'accepted') {
            // Accept a pending friendship request.
            // Params: (1) friendship_id.
            await dbRunL('routes.friends.respond.accept', `UPDATE friendships SET status = 'accepted' WHERE id = ?`, [friendship_id]);
            res.json({ message: 'Friend request accepted' });
        } else {
            // Reject/remove a friendship row (used for "decline" or removing pending).
            // Params: (1) friendship_id.
            await dbRunL('routes.friends.respond.delete', `DELETE FROM friendships WHERE id = ?`, [friendship_id]);
            res.json({ message: 'Friend request removed' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/friends', authenticate, async (req, res) => {
    try {
        // List friendships for the current user, returning the "other user" as friend_* fields.
        // Also aggregates friend interests via user_interests -> interests.
        // Params: (1..3) current_user_id for CASE + WHERE.
        const friends = await dbAllL(
          'routes.friends.listForUser',
          `
            SELECT f.id as friendship_id, f.status, f.initiator_id,
                   u.id as friend_id, u.name, u.email, u.department, u.avatar_url,
                   group_concat(DISTINCT i.name) as interests,
                   u.university_id
            FROM friendships f
            JOIN users u
              ON u.id = CASE WHEN f.user_id_1 = ? THEN f.user_id_2 ELSE f.user_id_1 END
            LEFT JOIN user_interests ui ON ui.user_id = u.id
            LEFT JOIN interests i ON i.id = ui.interest_id
            WHERE (f.user_id_1 = ? OR f.user_id_2 = ?)
            GROUP BY f.id, f.status, f.initiator_id, u.id, u.name, u.email, u.department, u.university_id
          `,
          [req.user.id, req.user.id, req.user.id]
        );

        const statusByUserId = await getUserStatuses(friends.map((f) => f.friend_id));
        res.json(
          friends.map((friend) => ({
            ...friend,
            interests: listForResponse(friend.interests),
            availability: statusByUserId[friend.friend_id] || 'unknown'
          }))
        );
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;

