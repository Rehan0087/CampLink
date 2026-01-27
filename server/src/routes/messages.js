const express = require('express');

const { dbAllL, dbGetL, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');
const { createInAppNotification } = require('../services/notifications');

const router = express.Router();
// --- CHAT ROUTES ---

router.get('/messages/activity/:activityId', authenticate, async (req, res) => {
    try {
        // Verify user is a participant or organizer
        const participant = await dbGetL(
            'routes.messages.activityChat.canViewAsParticipant',
            // Check if current user is an accepted participant in the activity (authorization).
            // Params: (1) activity_id, (2) user_id.
            `SELECT 1 FROM participants WHERE activity_id = ? AND user_id = ? AND status = 'accepted'`,
            [req.params.activityId, req.user.id]
        );
        const activity = await dbGetL(
            'routes.messages.activityChat.selectOrganizer',
            // Get activity organizer id (organizer can read chat even if not in participants).
            // Params: (1) activity_id.
            `SELECT organizer_id FROM activities WHERE id = ?`,
            [req.params.activityId]
        );

        if (!participant && activity?.organizer_id !== req.user.id) {
            return res.status(403).json({ error: 'You must be a participant to view group chat' });
        }

        // Load group chat messages for an activity, with sender display names.
        // Params: (1) activity_id.
        const messages = await dbAllL('routes.messages.activityChat.listMessages', `
            SELECT m.*, u.name as sender_name 
            FROM messages m
            JOIN users u ON m.sender_id = u.id
            WHERE m.activity_id = ?
            ORDER BY m.timestamp ASC
        `, [req.params.activityId]);
        res.json(messages);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/messages/friend/:friendId', authenticate, async (req, res) => {
    try {
        // Load direct chat messages between the current user and another user (friendId).
        // Params: (1) me_id, (2) friend_id, (3) friend_id, (4) me_id.
        const messages = await dbAllL('routes.messages.friendChat.listMessages', `
            SELECT m.*, u.name as sender_name 
            FROM messages m
            JOIN users u ON m.sender_id = u.id
            WHERE (m.sender_id = ? AND m.receiver_id = ?) 
               OR (m.sender_id = ? AND m.receiver_id = ?)
            ORDER BY m.timestamp ASC
        `, [req.user.id, req.params.friendId, req.params.friendId, req.user.id]);
        res.json(messages);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/messages', authenticate, async (req, res) => {
    const { activity_id, receiver_id, content } = req.body;
    if (!content) return res.status(400).json({ error: 'Message content required' });

    try {
        if (req.user.is_messaging_blocked) return res.status(403).json({ error: 'Messaging is disabled for this account' });
        const activityId =
            activity_id === undefined || activity_id === null || activity_id === ''
                ? null
                : Number(activity_id);
        const receiverId =
            receiver_id === undefined || receiver_id === null || receiver_id === ''
                ? null
                : Number(receiver_id);

        if (activityId !== null && !Number.isInteger(activityId)) {
            return res.status(400).json({ error: 'activity_id must be an integer' });
        }
        if (receiverId !== null && !Number.isInteger(receiverId)) {
            return res.status(400).json({ error: 'receiver_id must be an integer' });
        }
        if ((activityId === null) === (receiverId === null)) {
            return res.status(400).json({ error: 'Provide exactly one of activity_id or receiver_id' });
        }

        // Insert a chat message (either activity chat OR direct chat).
        // Params: (1) sender_id, (2) activity_id|null, (3) receiver_id|null, (4) content.
        await dbRunL(
            'routes.messages.send.insertMessage',
            `INSERT INTO messages (sender_id, activity_id, receiver_id, content) VALUES (?, ?, ?, ?)`,
            [req.user.id, activityId, receiverId, content]
        );

        // Fetch sender name for notification text.
        // Params: (1) sender_id.
        const sender = await dbGetL('routes.messages.send.selectSenderName', `SELECT name FROM users WHERE id = ?`, [req.user.id]);
        const senderName = sender?.name || 'Someone';
        const snippet = content.length > 80 ? `${content.slice(0, 77)}...` : content;

        if (receiverId !== null) {
            await createInAppNotification(receiverId, `New message from ${senderName}: ${snippet}`);
        } else if (activityId !== null) {
            // Get activity details for the notification title + include organizer if needed.
            // Params: (1) activity_id.
            const activity = await dbGetL('routes.messages.send.selectActivityTitleAndOrganizer', `SELECT title, organizer_id FROM activities WHERE id = ?`, [activityId]);
            const title = activity?.title || 'an activity';
            // Notify all accepted participants except the sender.
            // Params: (1) activity_id, (2) sender_id.
            const recipients = await dbAllL(
                'routes.messages.send.selectChatRecipients',
                `SELECT user_id FROM participants WHERE activity_id = ? AND status = 'accepted' AND user_id != ?`,
                [activityId, req.user.id]
            );

            const unique = new Set(recipients.map((r) => r.user_id));
            if (activity?.organizer_id && activity.organizer_id !== req.user.id) unique.add(activity.organizer_id);

            const msg = `${senderName} in "${title}": ${snippet}`;
            for (const userId of unique) await createInAppNotification(userId, msg);
        }

        res.status(201).json({ message: 'Message sent' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;

