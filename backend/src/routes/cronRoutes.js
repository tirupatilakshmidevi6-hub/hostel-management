// /api/cron - scheduled jobs (Vercel Cron). Protected by CRON_SECRET, not by a user login.
const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const cron = require('../controllers/cronController');

const router = express.Router();

router.get('/daily', asyncHandler(cron.daily));

module.exports = router;
