const express = require('express');

const { dbAllL } = require('../db');
const { authenticate } = require('../middleware/authenticate');

const router = express.Router();

router.get('/users/search', authenticate, async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json([]);
  try {
    // Search users by name/university_id for friend invite/autocomplete.
    // Params: (1) name LIKE, (2) university_id LIKE, (3) exclude current user id.
    const users = await dbAllL(
      'routes.users.search',
      `
            SELECT id, name, email, department, university_id, avatar_url FROM users 
            WHERE (name LIKE ? OR university_id LIKE ?) AND id != ? LIMIT 10
        `,
      [`%${q}%`, `%${q}%`, req.user.id]
    );
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
