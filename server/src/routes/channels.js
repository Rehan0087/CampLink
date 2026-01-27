const express = require('express');

const { dbAllL, dbGetL, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');
const { createInAppNotification } = require('../services/notifications');

const router = express.Router();

const parseOptionalBoolean = (value, fallback = false) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  return fallback;
};

const parseIdList = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    const str = value.trim();
    if (!str) return [];
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      /* ignore */
    }
    return str.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
};

const normalizeIdList = (value) => {
  const raw = parseIdList(value);
  const out = [];
  const seen = new Set();
  for (const v of raw) {
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) continue;
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
};

const getChannelMembership = async (channelId, userId) =>
  // Lookup active membership for a user in a channel (left_at IS NULL means still in channel).
  // Params: (1) channel_id, (2) user_id.
  dbGetL('routes.channels.getChannelMembership', `SELECT role FROM channel_members WHERE channel_id = ? AND user_id = ? AND left_at IS NULL`, [
    channelId,
    userId
  ]);

const getActiveChannelBan = async (channelId, userId) => {
  const row = await dbGetL(
    'routes.channels.getActiveChannelBan',
    // Lookup ban record; JS code filters out expired bans based on banned_until.
    // Params: (1) channel_id, (2) user_id.
    `SELECT channel_id, user_id, banned_until FROM channel_bans WHERE channel_id = ? AND user_id = ?`,
    [channelId, userId]
  );
  if (!row) return null;
  if (!row.banned_until) return row;
  const until = new Date(row.banned_until);
  if (Number.isNaN(until.getTime())) return row;
  return until.getTime() > Date.now() ? row : null;
};

const requireNotChannelBanned = async (channelId, userId) => {
  const ban = await getActiveChannelBan(channelId, userId);
  if (!ban) return;
  const err = new Error('Banned from channel');
  err.status = 403;
  throw err;
};

const requireChannelMembership = async (channelId, userId) => {
  await requireNotChannelBanned(channelId, userId);
  const member = await getChannelMembership(channelId, userId);
  if (!member) {
    const err = new Error('Not a channel member');
    err.status = 403;
    throw err;
  }
  return member;
};

const requireChannelAdmin = async (channelId, userId) => {
  const member = await requireChannelMembership(channelId, userId);
  if (member.role !== 'Owner' && member.role !== 'Admin') {
    const err = new Error('Channel admin required');
    err.status = 403;
    throw err;
  }
  return member;
};

router.get('/channels', authenticate, async (req, res) => {
  try {
    // List channels the current user is actively a member of, with counts + last message preview.
    // Params: (1) user_id.
    const rows = await dbAllL(
      'routes.channels.listForUser',
      `
            SELECT c.id, c.name, c.is_public, c.created_at,
                   cm.role,
                   (SELECT COUNT(*) FROM channel_members m WHERE m.channel_id = c.id AND m.left_at IS NULL) as member_count,
                   (SELECT m.created_at FROM channel_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at,
                   (SELECT m.content FROM channel_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message
            FROM channels c
            JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = ? AND cm.left_at IS NULL
            ORDER BY COALESCE(
                (SELECT m.created_at FROM channel_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1),
                c.created_at
            ) DESC
        `,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/channels', authenticate, async (req, res) => {
  const { name, is_public, member_ids } = req.body || {};
  const channelName = typeof name === 'string' ? name.trim() : '';
  if (!channelName) return res.status(400).json({ error: 'Channel name required' });

  try {
    // Create a channel owned by the current user.
    // Params: (1) name, (2) created_by, (3) is_public (0/1).
    const insert = await dbRunL('routes.channels.create.insertChannel', `INSERT INTO channels (name, created_by, is_public) VALUES (?, ?, ?)`, [
      channelName,
      req.user.id,
      parseOptionalBoolean(is_public, false) ? 1 : 0
    ]);

    // Upsert the creator as Owner (left_at NULL ensures active membership).
    // Params: (1) channel_id, (2) user_id.
    await dbRunL('routes.channels.create.insertOwnerMembership', `INSERT OR REPLACE INTO channel_members (channel_id, user_id, role, left_at) VALUES (?, ?, 'Owner', NULL)`, [
      insert.lastID,
      req.user.id
    ]);

    const ids = normalizeIdList(member_ids).filter((id) => id !== req.user.id);
    for (const userId of ids) {
      // Add initial members (idempotent).
      // Params: (1) channel_id, (2) user_id.
      await dbRunL('routes.channels.create.insertMemberMembership', `INSERT OR IGNORE INTO channel_members (channel_id, user_id, role) VALUES (?, ?, 'Member')`, [
        insert.lastID,
        userId
      ]);
      // If the user previously left, reinstate membership by clearing left_at.
      // Params: (1) channel_id, (2) user_id.
      await dbRunL('routes.channels.create.reinstateMemberIfLeft', `UPDATE channel_members SET left_at = NULL WHERE channel_id = ? AND user_id = ?`, [insert.lastID, userId]);
      await createInAppNotification(userId, `You were added to channel "${channelName}".`);
    }

    // Return the created channel row to the client.
    // Params: (1) channel_id.
    const channel = await dbGetL('routes.channels.create.selectChannel', `SELECT * FROM channels WHERE id = ?`, [insert.lastID]);
    res.status(201).json(channel);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/channels/:id/members', authenticate, async (req, res) => {
  const channelId = Number(req.params.id);
  if (!Number.isInteger(channelId)) return res.status(400).json({ error: 'Invalid channel id' });

  try {
    await requireChannelMembership(channelId, req.user.id);
    // List active members for a channel, sorted by role then name.
    // Params: (1) channel_id.
    const members = await dbAllL(
      'routes.channels.listMembers',
      `
            SELECT cm.user_id, cm.role, cm.joined_at, u.name, u.email
            FROM channel_members cm
            JOIN users u ON u.id = cm.user_id
            WHERE cm.channel_id = ? AND cm.left_at IS NULL
            ORDER BY CASE cm.role WHEN 'Owner' THEN 0 WHEN 'Admin' THEN 1 ELSE 2 END, u.name
        `,
      [channelId]
    );
    res.json(members);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/channels/:id/members', authenticate, async (req, res) => {
  const channelId = Number(req.params.id);
  const memberId = Number(req.body?.user_id);
  if (!Number.isInteger(channelId)) return res.status(400).json({ error: 'Invalid channel id' });
  if (!Number.isInteger(memberId)) return res.status(400).json({ error: 'Invalid user_id' });

  try {
    await requireChannelAdmin(channelId, req.user.id);
    await requireNotChannelBanned(channelId, memberId);
    // Get channel name for notification message.
    // Params: (1) channel_id.
    const channel = await dbGetL('routes.channels.addMember.selectChannelName', `SELECT name FROM channels WHERE id = ?`, [channelId]);
    if (!channel) return res.status(404).json({ error: 'Channel not found' });

    // Insert membership row if it doesn't exist.
    // Params: (1) channel_id, (2) user_id.
    await dbRunL('routes.channels.addMember.insertMembership', `INSERT OR IGNORE INTO channel_members (channel_id, user_id, role) VALUES (?, ?, 'Member')`, [
      channelId,
      memberId
    ]);
    // Reinstate membership if previously left.
    // Params: (1) channel_id, (2) user_id.
    await dbRunL('routes.channels.addMember.reinstateMembership', `UPDATE channel_members SET left_at = NULL WHERE channel_id = ? AND user_id = ?`, [channelId, memberId]);

    await createInAppNotification(memberId, `You were added to channel "${channel.name}".`);
    res.status(201).json({ message: 'Member added' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.delete('/channels/:id/members/:userId', authenticate, async (req, res) => {
  const channelId = Number(req.params.id);
  const memberId = Number(req.params.userId);
  if (!Number.isInteger(channelId)) return res.status(400).json({ error: 'Invalid channel id' });
  if (!Number.isInteger(memberId)) return res.status(400).json({ error: 'Invalid user id' });

  try {
    if (memberId !== req.user.id) await requireChannelAdmin(channelId, req.user.id);
    // Soft-remove member by setting left_at (keeps history).
    // Params: (1) channel_id, (2) user_id.
    await dbRunL('routes.channels.removeMember.markLeft', `UPDATE channel_members SET left_at = CURRENT_TIMESTAMP WHERE channel_id = ? AND user_id = ?`, [
      channelId,
      memberId
    ]);
    res.json({ message: 'Member removed' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/channels/:id/messages', authenticate, async (req, res) => {
  const channelId = Number(req.params.id);
  if (!Number.isInteger(channelId)) return res.status(400).json({ error: 'Invalid channel id' });

  try {
    await requireChannelMembership(channelId, req.user.id);
    // List channel messages with sender names.
    // Params: (1) channel_id.
    const messages = await dbAllL(
      'routes.channels.listMessages',
      `
            SELECT m.id, m.channel_id, m.sender_id, m.content, m.created_at,
                   u.name as sender_name
            FROM channel_messages m
            JOIN users u ON u.id = m.sender_id
            WHERE m.channel_id = ?
            ORDER BY m.created_at ASC
        `,
      [channelId]
    );
    res.json(messages);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/channels/:id/messages', authenticate, async (req, res) => {
  const channelId = Number(req.params.id);
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!Number.isInteger(channelId)) return res.status(400).json({ error: 'Invalid channel id' });
  if (!content) return res.status(400).json({ error: 'Message content required' });

  try {
    if (req.user.is_messaging_blocked) return res.status(403).json({ error: 'Messaging is disabled for this account' });
    await requireChannelMembership(channelId, req.user.id);
    // Get channel name (used in notification text).
    // Params: (1) channel_id.
    const channel = await dbGetL('routes.channels.sendMessage.selectChannelName', `SELECT name FROM channels WHERE id = ?`, [channelId]);
    if (!channel) return res.status(404).json({ error: 'Channel not found' });

    // Insert a channel message.
    // Params: (1) channel_id, (2) sender_id, (3) content.
    await dbRunL('routes.channels.sendMessage.insertMessage', `INSERT INTO channel_messages (channel_id, sender_id, content) VALUES (?, ?, ?)`, [
      channelId,
      req.user.id,
      content
    ]);

    // Find notification recipients: active members except the sender.
    // Params: (1) channel_id, (2) sender_id.
    const recipients = await dbAllL('routes.channels.sendMessage.selectRecipients', `SELECT user_id FROM channel_members WHERE channel_id = ? AND left_at IS NULL AND user_id != ?`, [
      channelId,
      req.user.id
    ]);

    // Fetch sender name for notification text.
    // Params: (1) sender_id.
    const sender = await dbGetL('routes.channels.sendMessage.selectSenderName', `SELECT name FROM users WHERE id = ?`, [req.user.id]);
    const senderName = sender?.name || 'Someone';
    const snippet = content.length > 80 ? `${content.slice(0, 77)}...` : content;
    const notifMsg = `#${channel.name}: ${senderName}: ${snippet}`;

    for (const r of recipients) await createInAppNotification(r.user_id, notifMsg);

    res.status(201).json({ message: 'Message sent' });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;
