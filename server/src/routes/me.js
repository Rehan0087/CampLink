const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const { dbAllL, dbGetL, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');
const { listForResponse, normalizeSkillLevel, safeTimeZone, userInterestsCsvSql } = require('../shared');
const { setUserInterests } = require('../services/lookups');

const router = express.Router();

router.get('/me', authenticate, async (req, res) => {
  try {
    // Get the current user's profile details (includes aggregated interests).
    // Params: (1) user_id.
    const user = await dbGetL(
      'routes.me.getProfile',
      `SELECT u.id, u.name, u.email, u.role, u.department, u.university_id, u.participation_score,
                    u.phone,
                    u.avatar_url,
                    ${userInterestsCsvSql('u')} as interests,
                    u.timezone, u.language, u.platform, u.skill_level
             FROM users u WHERE u.id = ?`,
      [req.user.id]
    );
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Fetch phone list (primary first). This is separate from users.phone for multi-phone support.
    // Params: (1) user_id.
    const phoneRows = await dbAllL(
      'routes.me.listPhones',
      `SELECT phone, is_primary FROM user_phones WHERE user_id = ? ORDER BY is_primary DESC, id ASC`,
      [req.user.id]
    );
    const phones = phoneRows.map((r) => r.phone).filter(Boolean);
    const primaryPhone = phones[0] || user.phone || null;
    const phonesForResponse = phones.length > 0 ? phones : primaryPhone ? [primaryPhone] : [];

    res.json({
      ...user,
      phone: primaryPhone,
      phones: phonesForResponse,
      avatar_url: user.avatar_url || null,
      interests: listForResponse(user.interests)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/me/avatar', authenticate, async (req, res) => {
  const { dataUrl, url, clear } = req.body || {};

  const isHttpUrl = (v) => {
    if (typeof v !== 'string') return false;
    const s = v.trim();
    return s.startsWith('http://') || s.startsWith('https://');
  };

  const deletePreviousAvatarIfLocal = async (currentUrl) => {
    if (!currentUrl || typeof currentUrl !== 'string') return;
    const normalized = currentUrl.trim();
    const prefix = '/uploads/avatars/';
    if (!normalized.startsWith(prefix)) return;

    const fileName = normalized.slice(prefix.length);
    if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) return;

    const avatarsDir = path.resolve(__dirname, '..', '..', 'uploads', 'avatars');
    const candidate = path.resolve(avatarsDir, fileName);
    if (!candidate.startsWith(avatarsDir)) return;

    try {
      fs.unlinkSync(candidate);
    } catch {
      // ignore missing/locked
    }
  };

  try {
    // Fetch the current avatar_url so we can delete old local files when replacing.
    // Params: (1) user_id.
    const current = await dbGetL('routes.me.avatar.getCurrent', `SELECT avatar_url FROM users WHERE id = ?`, [
      req.user.id
    ]);

    if (clear === true) {
      await deletePreviousAvatarIfLocal(current?.avatar_url);
      // Clear avatar_url on the user row.
      // Params: (1) user_id.
      await dbRunL('routes.me.avatar.clear', `UPDATE users SET avatar_url = NULL WHERE id = ?`, [req.user.id]);
      return res.json({ avatar_url: null });
    }

    if (isHttpUrl(url)) {
      await deletePreviousAvatarIfLocal(current?.avatar_url);
      const next = url.trim();
      // Set avatar_url to a remote URL.
      // Params: (1) avatar_url, (2) user_id.
      await dbRunL('routes.me.avatar.setRemote', `UPDATE users SET avatar_url = ? WHERE id = ?`, [next, req.user.id]);
      return res.json({ avatar_url: next });
    }

    if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
      return res.status(400).json({ error: 'Provide {dataUrl} (data:image/..;base64,...) or {url} or {clear:true}.' });
    }

    const raw = dataUrl.trim();
    const match = raw.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i);
    if (!match) return res.status(400).json({ error: 'Invalid dataUrl format (png/jpeg/webp only).' });

    const mime = match[1].toLowerCase();
    const base64 = match[2];

    const maxBytes = Number(process.env.AVATAR_MAX_BYTES || 2 * 1024 * 1024);
    const buf = Buffer.from(base64, 'base64');
    if (!Buffer.isBuffer(buf) || buf.length === 0) return res.status(400).json({ error: 'Invalid image data.' });
    if (Number.isFinite(maxBytes) && maxBytes > 0 && buf.length > maxBytes) {
      return res.status(413).json({ error: `Image too large (max ${maxBytes} bytes).` });
    }

    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const avatarsDir = path.resolve(__dirname, '..', '..', 'uploads', 'avatars');
    fs.mkdirSync(avatarsDir, { recursive: true });

    const fileName = `${req.user.id}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const filePath = path.resolve(avatarsDir, fileName);
    fs.writeFileSync(filePath, buf);

    const publicUrl = `/uploads/avatars/${fileName}`;

    await deletePreviousAvatarIfLocal(current?.avatar_url);
    // Set avatar_url to the newly stored local file path.
    // Params: (1) avatar_url, (2) user_id.
    await dbRunL('routes.me.avatar.setLocal', `UPDATE users SET avatar_url = ? WHERE id = ?`, [publicUrl, req.user.id]);

    res.json({ avatar_url: publicUrl });
  } catch (err) {
    console.error('[AVATAR UPDATE ERROR]', err);
    res.status(500).json({ error: err.message });
  }
});

router.put('/me', authenticate, async (req, res) => {
  const { name, department, interests, timezone, language, platform, skill_level, phone, phones } = req.body;
  try {
    console.log(`[UPDATE PROFILE] User: ${req.user.id}, Body Interests:`, interests);
    console.log(`[UPDATE PROFILE] Full Body:`, req.body);

    // Ensure undefined values are explicitly null for SQLite
    const safeName = name === undefined ? null : name;
    const safeDept = department === undefined ? null : department;
    const phoneProvided = Object.prototype.hasOwnProperty.call(req.body, 'phone');
    const phonesProvided = Object.prototype.hasOwnProperty.call(req.body, 'phones');

    const parsePhoneList = (value) => {
      if (value === null) return [];
      if (value === undefined) return null;
      if (Array.isArray(value)) return value;
      if (typeof value === 'string') {
        const raw = value.trim();
        if (!raw) return [];
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          /* ignore */
        }
        return raw.split(',').map((s) => s.trim());
      }
      return [];
    };

    const safePhone =
      !phoneProvided
        ? null
        : typeof phone === 'string'
          ? (phone.trim() ? phone.trim() : null)
          : null;

    const requestedPhones = phonesProvided ? parsePhoneList(phones) : null;
    const cleanedPhones =
      requestedPhones === null
        ? null
        : [...new Set(requestedPhones.map((p) => String(p).trim()).filter((p) => p.length > 0))].slice(0, 5);

    const nextPrimaryPhone =
      phonesProvided ? (cleanedPhones && cleanedPhones.length > 0 ? cleanedPhones[0] : null) : phoneProvided ? safePhone : null;
    const shouldUpdatePhone = phonesProvided || phoneProvided;

    const safeTimezone = timezone === undefined ? null : safeTimeZone(timezone);
    const safeLanguage =
      language === undefined ? null : typeof language === 'string' && language.trim() ? language.trim() : null;
    const safePlatform =
      platform === undefined ? null : typeof platform === 'string' && platform.trim() ? platform.trim() : null;
    const safeSkill = skill_level === undefined ? null : normalizeSkillLevel(skill_level) || null;

    await dbRunL(
      'routes.me.updateProfile',
      // Update core profile fields (COALESCE keeps existing values when a field is null/undefined).
      // Phone updates only when request includes `phone` or `phones`.
      // Params: name, department, shouldUpdatePhoneFlag, nextPrimaryPhone, timezone, language, platform, skill_level, user_id.
      `UPDATE users SET 
                name = COALESCE(?, name), 
                department = COALESCE(?, department), 
                phone = CASE WHEN ? = 1 THEN ? ELSE phone END,
                timezone = COALESCE(?, timezone),
                language = COALESCE(?, language),
                platform = COALESCE(?, platform),
                skill_level = COALESCE(?, skill_level)
             WHERE id = ?`,
      [
        safeName,
        safeDept,
        shouldUpdatePhone ? 1 : 0,
        nextPrimaryPhone,
        safeTimezone,
        safeLanguage,
        safePlatform,
        safeSkill,
        req.user.id
      ]
    );

    if (phonesProvided) {
      // Replace phone list atomically (BEGIN -> DELETE -> INSERT list -> COMMIT).
      await dbRunL('routes.me.phones.begin', 'BEGIN IMMEDIATE');
      try {
        // Clear all existing phone rows for the user.
        // Params: (1) user_id.
        await dbRunL('routes.me.phones.deleteAll', `DELETE FROM user_phones WHERE user_id = ?`, [req.user.id]);

        if (cleanedPhones && cleanedPhones.length > 0) {
          for (let i = 0; i < cleanedPhones.length; i += 1) {
            const p = cleanedPhones[i];
            await dbRunL(
              'routes.me.phones.insert',
              // Insert a phone row (first one is_primary=1).
              // Params: (1) user_id, (2) phone, (3) label, (4) is_primary (0/1).
              `INSERT OR IGNORE INTO user_phones (user_id, phone, label, is_primary) VALUES (?, ?, ?, ?)`,
              [req.user.id, p, i === 0 ? 'Primary' : null, i === 0 ? 1 : 0]
            );
          }
        }

        await dbRunL('routes.me.phones.commit', 'COMMIT');
      } catch (err) {
        await dbRunL('routes.me.phones.rollback', 'ROLLBACK');
        throw err;
      }
    } else if (phoneProvided) {
      // Legacy single-phone update path (keeps normalized user_phones in sync too).
      await dbRunL('routes.me.phone.begin', 'BEGIN IMMEDIATE');
      try {
        if (!safePhone) {
          // If phone is cleared, remove all phone rows too.
          // Params: (1) user_id.
          await dbRunL('routes.me.phone.deleteAll', `DELETE FROM user_phones WHERE user_id = ?`, [req.user.id]);
        } else {
          // Clear primary flags, ensure phone exists, then mark it primary.
          await dbRunL('routes.me.phone.clearPrimary', `UPDATE user_phones SET is_primary = 0 WHERE user_id = ?`, [
            req.user.id
          ]);
          await dbRunL(
            'routes.me.phone.upsert',
            // Insert the phone if missing.
            // Params: (1) user_id, (2) phone, (3) label.
            `INSERT OR IGNORE INTO user_phones (user_id, phone, label, is_primary) VALUES (?, ?, ?, 1)`,
            [req.user.id, safePhone, 'Primary']
          );
          await dbRunL(
            'routes.me.phone.setPrimary',
            // Mark the chosen phone as primary.
            // Params: (1) user_id, (2) phone.
            `UPDATE user_phones SET is_primary = 1 WHERE user_id = ? AND phone = ?`,
            [req.user.id, safePhone]
          );
        }
        await dbRunL('routes.me.phone.commit', 'COMMIT');
      } catch (err) {
        await dbRunL('routes.me.phone.rollback', 'ROLLBACK');
        throw err;
      }
    }

    if (interests !== undefined) {
      // Ensure interests is an array of strings
      let interestsList = [];
      if (Array.isArray(interests)) {
        interestsList = interests;
      } else if (typeof interests === 'string') {
        try {
          const parsed = JSON.parse(interests);
          if (Array.isArray(parsed)) interestsList = parsed;
          else interestsList = interests.split(',');
        } catch {
          interestsList = interests.split(',');
        }
      }

      // Clean up the list: trim, unique
      const uniqueInterests = [...new Set(
        interestsList.map(i => String(i).trim()).filter(i => i.length > 0)
      )];

      await setUserInterests(req.user.id, uniqueInterests);
    }

    res.json({ message: 'Profile updated successfully' });
  } catch (err) {
    console.error('[UPDATE PROFILE ERROR]', err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/me/activities', authenticate, async (req, res) => {
  try {
    // List activities the current user RSVP'd to, including RSVP status + tags.
    // Params: (1) user_id.
    const rows = await dbAllL(
      'routes.me.listMyActivities',
      `
            SELECT a.*,
                   COALESCE(tags.tags, '') as tags,
                   CASE p.status WHEN 'waitlisted' THEN 'cancelled' ELSE p.status END as rsvp_status,
                   p.timestamp as rsvp_timestamp
            FROM participants p
            JOIN activities a ON a.id = p.activity_id
            LEFT JOIN (
                SELECT at.activity_id, group_concat(t.name, ',') as tags
                FROM activity_tags at
                JOIN tags t ON t.id = at.tag_id
                GROUP BY at.activity_id
            ) tags ON tags.activity_id = a.id
            WHERE p.user_id = ?
            ORDER BY a.start_time ASC
        `,
      [req.user.id]
    );
    res.json(rows.map((a) => ({ ...a, tags: listForResponse(a.tags) })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get activities posted/created by the current user
router.get('/me/posted-activities', authenticate, async (req, res) => {
  try {
    // List activities created by the current user, including tags + accepted participant_count.
    // Params: (1) organizer_id.
    const rows = await dbAllL(
      'routes.me.listMyPostedActivities',
      `
            SELECT a.*,
                   COALESCE(tags.tags, '') as tags,
                   COALESCE(pc.participant_count, 0) as participant_count
            FROM activities a
            LEFT JOIN (
                SELECT at.activity_id, group_concat(t.name, ',') as tags
                FROM activity_tags at
                JOIN tags t ON t.id = at.tag_id
                GROUP BY at.activity_id
            ) tags ON tags.activity_id = a.id
            LEFT JOIN (
                SELECT activity_id, COUNT(*) as participant_count
                FROM participants
                WHERE status = 'accepted'
                GROUP BY activity_id
            ) pc ON pc.activity_id = a.id
            WHERE a.organizer_id = ? AND a.cancelled_at IS NULL
            ORDER BY a.start_time DESC
        `,
      [req.user.id]
    );
    res.json(rows.map((a) => ({ ...a, tags: listForResponse(a.tags) })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
