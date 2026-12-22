// Web push (phone / browser notifications) with the web-push package.
// Needs VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT in the environment.
// Without them push is simply off: in-app notifications still work.
const webpush = require('web-push');
const pool = require('../config/db');

let configured = null; // null = not checked yet

function pushConfigured() {
  if (configured !== null) return configured;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  configured = false;
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_SUBJECT) {
    try {
      webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
      configured = true;
    } catch (err) {
      console.error('Push is off: VAPID settings are not valid -', err.message);
    }
  }
  return configured;
}

// Sends { title, body, link, tag } to every device of the user.
// Devices the push service no longer knows (404 / 410) are removed.
// Never throws: a failed push must not break the request that caused it.
async function sendPushToUser(userId, message) {
  if (!pushConfigured()) return 0;
  let sent = 0;
  try {
    const subs = await pool.query('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1', [
      userId,
    ]);
    const payload = JSON.stringify(message);
    for (const sub of subs.rows) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          { TTL: 60 * 60 * 24, timeout: 8000 }
        );
        sent += 1;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
        } else {
          console.error('Push failed:', err.statusCode || '', err.message);
        }
      }
    }
  } catch (err) {
    console.error('Push failed:', err.message);
  }
  return sent;
}

module.exports = { pushConfigured, sendPushToUser };
