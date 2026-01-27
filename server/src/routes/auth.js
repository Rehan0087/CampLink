const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const { SECRET_KEY } = require('../config');
const { dbAllL, dbGetL, dbRunL } = require('../db');
const { listForResponse, normalizeSkillLevel, safeTimeZone, userInterestsCsvSql } = require('../shared');
const { setUserInterests } = require('../services/lookups');

const router = express.Router();

router.post('/auth/register', async (req, res) => {
  const {
    name,
    email,
    password,
    role,
    admin_secret,
    department,
    university_id,
    phone,
    interests,
    timezone,
    language,
    platform,
    skill_level,
  } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Missing fields' });

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const tz = safeTimeZone(timezone);
    const lang = typeof language === 'string' && language.trim() ? language.trim() : 'en';
    const plat = typeof platform === 'string' && platform.trim() ? platform.trim() : null;
    const skill = normalizeSkillLevel(skill_level) || 'intermediate';

    const requestedRole = typeof role === 'string' ? role.trim().toLowerCase() : '';
    const allowAdmin =
      requestedRole === 'admin' &&
      typeof process.env.ADMIN_REGISTER_SECRET === 'string' &&
      process.env.ADMIN_REGISTER_SECRET.trim() &&
      admin_secret === process.env.ADMIN_REGISTER_SECRET;
    const safeRole = allowAdmin ? 'admin' : 'student';

    const safePhone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;

    // Create a new user row (role is forced to student unless correct admin secret is provided).
    // Params: (1) name, (2) email, (3) password_hash, (4) role, (5) department, (6) university_id,
    //         (7) phone, (8) timezone, (9) language, (10) platform, (11) skill_level.
    const insert = await dbRunL(
      'routes.auth.register.insertUser',
      `INSERT INTO users (name, email, password, role, department, university_id, phone, timezone, language, platform, skill_level)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, email, hashedPassword, safeRole, department, university_id, safePhone, tz, lang, plat, skill]
    );

    if (safePhone) {
      await dbRunL(
        'routes.auth.register.insertUserPhonePrimary',
        // Save primary phone in the normalized user_phones table (idempotent).
        // Params: (1) user_id, (2) phone, (3) label.
        `INSERT OR IGNORE INTO user_phones (user_id, phone, label, is_primary) VALUES (?, ?, ?, 1)`,
        [insert.lastID, safePhone, 'Primary']
      );
    }
    if (interests !== undefined) await setUserInterests(insert.lastID, interests);
    res.status(201).json({ message: 'User registered successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Error registering user: ' + err.message });
  }
});

router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    // Fetch user by email (includes aggregated interests as CSV).
    // Params: (1) email.
    const user = await dbGetL(
      'routes.auth.login.selectUserByEmail',
      `SELECT u.*, ${userInterestsCsvSql('u')} as interests
             FROM users u
             WHERE u.email = ?`,
      [email]
    );
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ error: 'Invalid credentials' });

    const isSuspended = Number(user.is_suspended) === 1;
    const suspendedUntil = user.suspended_until ? new Date(user.suspended_until) : null;
    const suspensionActive =
      isSuspended && (!suspendedUntil || Number.isNaN(suspendedUntil.getTime()) || suspendedUntil.getTime() > Date.now());
    if (suspensionActive) {
      return res.status(403).json({
        error: 'Account suspended',
        suspended_until: user.suspended_until || null,
        reason: user.suspend_reason || null
      });
    }

    const token = jwt.sign({ id: user.id, role: user.role, name: user.name }, SECRET_KEY, { expiresIn: '1h' });

    // Fetch phone list for the user (primary first).
    // Params: (1) user_id.
    const phoneRows = await dbAllL(
      'routes.auth.login.listUserPhones',
      `SELECT phone, is_primary FROM user_phones WHERE user_id = ? ORDER BY is_primary DESC, id ASC`,
      [user.id]
    );
    const phones = phoneRows.map((r) => r.phone).filter(Boolean);
    const primaryPhone = phones[0] || user.phone || null;
    const phonesForResponse = phones.length > 0 ? phones : primaryPhone ? [primaryPhone] : [];
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        department: user.department,
        university_id: user.university_id,
        phone: primaryPhone,
        phones: phonesForResponse,
        avatar_url: user.avatar_url || null,
        participation_score: user.participation_score,
        is_suspended: Number(user.is_suspended) === 1,
        suspended_until: user.suspended_until || null,
        is_messaging_blocked: Number(user.is_messaging_blocked) === 1,
        interests: listForResponse(user.interests),
        timezone: user.timezone,
        language: user.language,
        platform: user.platform,
        skill_level: user.skill_level
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
