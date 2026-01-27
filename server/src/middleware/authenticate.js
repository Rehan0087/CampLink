const jwt = require('jsonwebtoken');

const { SECRET_KEY } = require('../config');
const { dbGetL } = require('../db');

async function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.sendStatus(401);

  let payload;
  try {
    payload = jwt.verify(token, SECRET_KEY);
  } catch {
    return res.sendStatus(403);
  }

  try {
    const user = await dbGetL(
      'authenticate.loadUser',
      `SELECT id, role, name, is_suspended, suspended_until, suspend_reason, is_messaging_blocked
             FROM users
             WHERE id = ?`,
      [payload.id]
    );
    if (!user) return res.sendStatus(401);

    const isSuspended = Number(user.is_suspended) === 1;
    const suspendedUntil = user.suspended_until ? new Date(user.suspended_until) : null;
    const suspensionActive =
      isSuspended &&
      (!suspendedUntil || Number.isNaN(suspendedUntil.getTime()) || suspendedUntil.getTime() > Date.now());
    if (suspensionActive) {
      return res.status(403).json({
        error: 'Account suspended',
        suspended_until: user.suspended_until || null,
        reason: user.suspend_reason || null
      });
    }

    req.user = {
      id: user.id,
      role: user.role,
      name: user.name,
      is_messaging_blocked: Number(user.is_messaging_blocked) === 1
    };

    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { authenticate };
