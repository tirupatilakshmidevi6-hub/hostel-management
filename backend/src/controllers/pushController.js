// Push subscriptions of the logged-in user (one per device / browser).
//   POST   /api/push/subscribe  -> save this device + turn push ON for the user
//   DELETE /api/push/subscribe  -> remove this device + turn push OFF for the user
//   GET    /api/push/public-key -> VAPID public key the browser needs to subscribe
const pool = require('../config/db');
const { isEmpty, HttpError } = require('../utils/helpers');
const { pushConfigured } = require('../utils/push');

function readEndpoint(body) {
  const endpoint = body?.endpoint;
  let ok = false;
  try {
    ok = !isEmpty(endpoint) && String(endpoint).length <= 1000 && new URL(endpoint).protocol === 'https:';
  } catch {
    ok = false;
  }
  if (!ok) throw new HttpError(400, 'Push subscription is not valid.', 'INVALID_SUBSCRIPTION');
  return String(endpoint);
}

// GET /api/push/public-key
async function getPublicKey(req, res) {
  if (!pushConfigured()) {
    throw new HttpError(503, 'Push notifications are not set up on the server.', 'PUSH_NOT_CONFIGURED');
  }
  res.json({ key: process.env.VAPID_PUBLIC_KEY });
}

// POST /api/push/subscribe  (body: the browser's PushSubscription: { endpoint, keys: { p256dh, auth } })
async function subscribe(req, res) {
  const endpoint = readEndpoint(req.body);
  const keys = req.body.keys || {};
  const valid = (v) => !isEmpty(v) && String(v).length <= 200;
  if (!valid(keys.p256dh) || !valid(keys.auth)) {
    throw new HttpError(400, 'Push subscription is not valid.', 'INVALID_SUBSCRIPTION');
  }

  // An endpoint belongs to one device; if another account used it before, it moves to this user
  await pool.query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
    [req.user.id, endpoint, String(keys.p256dh), String(keys.auth)]
  );
  await pool.query('UPDATE profiles SET notify_push = true WHERE id = $1', [req.user.id]);
  res.status(201).json({ message: 'Push notifications are on.', notify_push: true });
}

// DELETE /api/push/subscribe  (body: { endpoint })
async function unsubscribe(req, res) {
  const body = req.body || {};
  if (!isEmpty(body.endpoint)) {
    await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [
      readEndpoint(body),
      req.user.id,
    ]);
  }
  await pool.query('UPDATE profiles SET notify_push = false WHERE id = $1', [req.user.id]);
  res.json({ message: 'Push notifications are off.', notify_push: false });
}

module.exports = { getPublicKey, subscribe, unsubscribe };
