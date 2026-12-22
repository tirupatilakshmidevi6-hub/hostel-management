// The logged-in user's own notifications. Every query filters by user_id = req.user.id.
const pool = require('../config/db');
const { isEmpty, toId, HttpError } = require('../utils/helpers');

const notFound = () => new HttpError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');

const toNotification = (n) => ({
  id: Number(n.id),
  type: n.type,
  params: n.params || {},
  link: n.link,
  is_read: n.is_read,
  created_at: n.created_at,
});

// GET /api/notifications?limit=20&before=<id>  (newest first; "before" = load older ones)
async function getNotifications(req, res) {
  const limit = isEmpty(req.query.limit) ? 20 : Number(req.query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new HttpError(400, 'Limit must be 1 to 50.', 'INVALID_LIMIT');
  }
  const params = [req.user.id];
  let olderThan = '';
  if (!isEmpty(req.query.before)) {
    params.push(toId(req.query.before));
    olderThan = `AND id < $${params.length}`;
  }
  params.push(limit + 1); // one extra row tells us if there are more
  const result = await pool.query(
    `SELECT id, type, params, link, is_read, created_at
       FROM notifications
      WHERE user_id = $1 ${olderThan}
      ORDER BY id DESC
      LIMIT $${params.length}`,
    params
  );
  const rows = result.rows.slice(0, limit);
  res.json({ notifications: rows.map(toNotification), has_more: result.rows.length > limit });
}

// GET /api/notifications/unread-count
async function getUnreadCount(req, res) {
  const result = await pool.query(
    'SELECT COUNT(*) AS count FROM notifications WHERE user_id = $1 AND is_read = false',
    [req.user.id]
  );
  res.json({ count: Number(result.rows[0].count) });
}

// PATCH /api/notifications/:id/read
async function markRead(req, res) {
  const id = toId(req.params.id);
  const result = await pool.query(
    'UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2 RETURNING id',
    [id, req.user.id]
  );
  if (result.rows.length === 0) throw notFound();
  res.json({ message: 'Marked as read.' });
}

// PATCH /api/notifications/read-all
async function markAllRead(req, res) {
  const result = await pool.query(
    'UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false',
    [req.user.id]
  );
  res.json({ message: 'All marked as read.', updated: result.rowCount });
}

// DELETE /api/notifications/:id
async function deleteNotification(req, res) {
  const id = toId(req.params.id);
  const result = await pool.query('DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id', [
    id,
    req.user.id,
  ]);
  if (result.rows.length === 0) throw notFound();
  res.json({ message: 'Notification deleted.' });
}

module.exports = { getNotifications, getUnreadCount, markRead, markAllRead, deleteNotification };
