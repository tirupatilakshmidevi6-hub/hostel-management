// /api/notifications - the logged-in user's own notifications
const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const notifications = require('../controllers/notificationController');

const router = express.Router();

router.get('/', asyncHandler(notifications.getNotifications));
router.get('/unread-count', asyncHandler(notifications.getUnreadCount));
router.patch('/read-all', asyncHandler(notifications.markAllRead));
router.patch('/:id/read', asyncHandler(notifications.markRead));
router.delete('/:id', asyncHandler(notifications.deleteNotification));

module.exports = router;
