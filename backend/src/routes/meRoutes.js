const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const { requireApproved } = require('../middleware/auth');
const me = require('../controllers/meController');

const router = express.Router();

// GET works for every status, so the app can show "pending" / "blocked" pages
router.get('/', asyncHandler(me.getMe));
router.put('/', requireApproved, asyncHandler(me.updateMe));

module.exports = router;
