// Creates notifications (one row per user) and sends the push notification.
// Only type + params are stored; the frontend shows the text in the user's language.
// params.key (when set) makes the notification unique per user + type, so running the
// same job twice never creates a duplicate (and never sends a second push).
const pool = require('../config/db');
const { pushText } = require('./notificationText');
const { sendPushToUser } = require('./push');

// Returns the new notification, or null when it already existed.
async function notify({ userId, hostelId = null, type, params = {}, link = null }) {
  const result = await pool.query(
    `INSERT INTO notifications (user_id, hostel_id, type, params, link)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, type, (params->>'key')) DO NOTHING
     RETURNING id, user_id, type, params, link`,
    [userId, hostelId, type, JSON.stringify(params), link]
  );
  const row = result.rows[0];
  if (!row) return null;

  // Push only when the user wants it (profiles.notify_push), in their language
  const profile = await pool.query('SELECT language, notify_push FROM profiles WHERE id = $1', [userId]);
  const p = profile.rows[0];
  if (p && p.notify_push) {
    const text = pushText(type, params, p.language);
    if (text) await sendPushToUser(userId, { ...text, link: link || '/', tag: `n-${row.id}` });
  }
  return row;
}

// Same as notify(), but never throws: used after the main change is already saved.
async function notifySafe(options) {
  try {
    return await notify(options);
  } catch (err) {
    console.error('Could not create notification:', err.message);
    return null;
  }
}

module.exports = { notify, notifySafe };
