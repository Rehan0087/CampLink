const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

const activitiesRoutes = require('./routes/activities');
const adminRoutes = require('./routes/admin');
const authRoutes = require('./routes/auth');
const availabilityRoutes = require('./routes/availability');
const channelsRoutes = require('./routes/channels');
const friendsRoutes = require('./routes/friends');
const invitationsRoutes = require('./routes/invitations');
const meRoutes = require('./routes/me');
const messagesRoutes = require('./routes/messages');
const notificationsRoutes = require('./routes/notifications');
const recommendationsRoutes = require('./routes/recommendations');
const timetableRoutes = require('./routes/timetable');
const usersRoutes = require('./routes/users');

const createApp = () => {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '6mb' }));

  const uploadsDir = path.resolve(__dirname, '..', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir));

  app.use('/api', authRoutes);
  app.use('/api', meRoutes);

  app.use('/api', activitiesRoutes);
  app.use('/api', recommendationsRoutes);
  app.use('/api', timetableRoutes);
  app.use('/api', availabilityRoutes);

  app.use('/api', channelsRoutes);
  app.use('/api', friendsRoutes);
  app.use('/api', messagesRoutes);
  app.use('/api', usersRoutes);

  app.use('/api', invitationsRoutes);
  app.use('/api', notificationsRoutes);

  app.use('/api', adminRoutes);

  const distIndexPath = path.resolve(__dirname, '..', '..', 'client', 'dist', 'index.html');
  if (process.env.SERVE_CLIENT !== 'false' && fs.existsSync(distIndexPath)) {
    const distDir = path.dirname(distIndexPath);
    app.use(express.static(distDir, { index: false }));

    app.get('*', (req, res, next) => {
      if (req.method !== 'GET') return next();
      if (path.extname(req.path)) return next();
      if (req.path === '/api' || req.path.startsWith('/api/')) return next();
      res.sendFile(distIndexPath);
    });
  }

  return app;
};

module.exports = { createApp };
