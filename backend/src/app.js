// The Express app: routes and error handling.
//   Locally ("npm run dev" / "npm start"): checks the database, then listens on PORT.
//   On Vercel: the app is exported and Vercel runs it as a serverless function (no app.listen).
require('dotenv').config();

const express = require('express');
const cors = require('cors');

const isVercel = Boolean(process.env.VERCEL);

// Check required settings. Nothing below throws when they are missing:
//   locally  -> clear message and stop (see the bottom of this file)
//   Vercel   -> clear message in the logs, and every request gets a clear 500 answer
const REQUIRED_ENV = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
  console.error(
    `Missing environment variables: ${missingEnv.join(', ')}. ` +
      (isVercel
        ? 'Add them in Vercel -> Project -> Settings -> Environment Variables, then redeploy.'
        : 'Copy .env.example to .env and fill it in.')
  );
}

const pool = require('./config/db');
const { requireAuth, requireApproved, requireRole, requireHostel } = require('./middleware/auth');
const { notifyOwnerOnAdminChange } = require('./middleware/adminChange');

const meRoutes = require('./routes/meRoutes');
const hostelRoutes = require('./routes/hostelRoutes');
const adminRoutes = require('./routes/adminRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const roomRoutes = require('./routes/roomRoutes');
const residentRoutes = require('./routes/residentRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const ruleRoutes = require('./routes/ruleRoutes');
const receiptRoutes = require('./routes/receiptRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const pushRoutes = require('./routes/pushRoutes');
const cronRoutes = require('./routes/cronRoutes');

const app = express();

// CORS: CORS_ORIGINS = comma separated list of allowed frontend addresses, e.g.
//   "http://localhost:5173,http://192.168.1.5:5173,https://my-hostel-app.vercel.app"
// Not set -> any origin is allowed.
const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
app.use(cors(corsOrigins.length > 0 ? { origin: corsOrigins } : undefined));
app.use(express.json());

// Server not configured: answer clearly instead of crashing
if (missingEnv.length > 0) {
  app.use((req, res) => {
    res.status(500).json({
      message: `Server is not configured. Missing environment variables: ${missingEnv.join(', ')}.`,
      code: 'SERVER_NOT_CONFIGURED',
    });
  });
}

// Any logged-in user (pending / blocked users can still read their own status)
app.use('/api/me', requireAuth, meRoutes);

// Approved owner, before or after creating the hostel
app.use('/api/hostel', requireAuth, requireApproved, requireRole('owner'), hostelRoutes);

// Hostel data: everything is scoped to req.hostelId
//   owner      -> their own hostel (from the database)
//   superadmin -> the hostel in the X-Hostel-Id header
// A superadmin's change to rooms / residents / payments / receipts notifies the hostel owner.
const withHostel = [requireAuth, requireApproved, requireRole('owner', 'superadmin'), requireHostel];
app.use('/api/dashboard', withHostel, dashboardRoutes);
app.use('/api/rooms', withHostel, notifyOwnerOnAdminChange('rooms'), roomRoutes);
app.use('/api/residents', withHostel, notifyOwnerOnAdminChange('residents'), residentRoutes);
app.use('/api/payments', withHostel, notifyOwnerOnAdminChange('payments'), paymentRoutes);
app.use('/api/rules', withHostel, ruleRoutes);
app.use('/api/receipts', withHostel, notifyOwnerOnAdminChange('receipts'), receiptRoutes);

// The logged-in user's own notifications and push subscriptions (owners and superadmins)
const withUser = [requireAuth, requireApproved, requireRole('owner', 'superadmin')];
app.use('/api/notifications', withUser, notificationRoutes);
app.use('/api/push', withUser, pushRoutes);

// Daily job (Vercel Cron). Protected by CRON_SECRET instead of a login.
app.use('/api/cron', cronRoutes);

// Superadmin only: owners and hostels
app.use('/api/admin', requireAuth, requireApproved, requireRole('superadmin'), adminRoutes);

// Unknown API route
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'API route not found.', code: 'NOT_FOUND' });
});

// Central error handler. Every error response is { message, code } (+ codes / params when set).
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON in request body.', code: 'INVALID_JSON' });
  }
  if (err.status && err.code) {
    const body = { message: err.message, code: err.code };
    if (err.codes) body.codes = err.codes;
    if (err.params) body.params = err.params;
    return res.status(err.status).json(body);
  }
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server.', code: 'SERVER_ERROR' });
});

// Local server only. On Vercel the exported app is used and app.listen() is never called.
if (!isVercel) {
  if (missingEnv.length > 0) {
    process.exit(1);
  }
  const PORT = process.env.PORT || 5000;
  // Check the DB connection, then start listening
  pool
    .query('SELECT 1')
    .then(() => {
      app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
    })
    .catch((err) => {
      console.error('Could not connect to the database:', err.message);
      console.error('Check DATABASE_URL in your .env file (use the Supabase Session pooler string).');
      process.exit(1);
    });
}

module.exports = app;
