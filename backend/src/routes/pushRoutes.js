// /api/push - push notification subscriptions of the logged-in user
const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const push = require('../controllers/pushController');

const router = express.Router();

router.get('/public-key', asyncHandler(push.getPublicKey));
router.post('/subscribe', asyncHandler(push.subscribe));
router.delete('/subscribe', asyncHandler(push.unsubscribe));

module.exports = router;
