const express = require('express');

const { dbAllL, dbRunL } = require('../db');
const { authenticate } = require('../middleware/authenticate');

const router = express.Router();

router.get('/timetable', authenticate, async (req, res) => {
  try {
    // List the current user's saved class timetable blocks (used for clash detection).
    // Params: (1) user_id.
    const rows = await dbAllL(
      'routes.timetable.listForUser',
      `SELECT * FROM timetable WHERE user_id = ? ORDER BY day_of_week, start_time`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/timetable', authenticate, async (req, res) => {
  const { course_code, day_of_week, start_time, end_time } = req.body;
  if (!course_code || !day_of_week || !start_time || !end_time) {
    return res.status(400).json({ error: 'Missing fields' });
  }

  try {
    // Insert a new timetable row for the current user.
    // Params: (1) user_id, (2) course_code, (3) day_of_week, (4) start_time, (5) end_time.
    await dbRunL(
      'routes.timetable.createForUser',
      `INSERT INTO timetable (user_id, course_code, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, course_code, day_of_week, start_time, end_time]
    );
    res.status(201).json({ message: 'Class added to timetable' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
