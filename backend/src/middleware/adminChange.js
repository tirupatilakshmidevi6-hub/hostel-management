// When a SUPERADMIN adds / edits / deletes something in an owner's hostel (rooms, residents,
// payments, receipts), the owner gets one CHANGED_BY_ADMIN notification per action.
// Used on the hostel routes after requireHostel (needs req.user and req.hostelId).
// The notification is created after the change succeeded (2xx), before the answer is sent,
// so it also works on Vercel (no work after the response).
const pool = require('../config/db');
const { notifySafe } = require('../utils/notify');

const ACTIONS = { POST: 'add', PUT: 'edit', PATCH: 'edit', DELETE: 'delete' };

// Page the owner opens when tapping the notification
function linkFor(area, path, action) {
  const id = /^\/(\d+)(\/|$)/.exec(path)?.[1];
  if (id && action !== 'delete' && ['rooms', 'residents', 'receipts'].includes(area)) return `/${area}/${id}`;
  return area === 'receipts' ? '/payments' : `/${area}`;
}

function notifyOwnerOnAdminChange(area) {
  return (req, res, next) => {
    const action = ACTIONS[req.method];
    if (!action || req.user?.role !== 'superadmin') return next();

    const path = req.path; // e.g. '/12' or '/12/cancel' (taken now: routing changes it later)
    const send = res.json.bind(res);
    res.json = (body) => {
      res.json = send;
      if (res.statusCode >= 300) return send(body);
      (async () => {
        const hostel = await pool.query('SELECT owner_id FROM hostels WHERE id = $1', [req.hostelId]);
        const ownerId = hostel.rows[0]?.owner_id;
        if (ownerId && ownerId !== req.user.id) {
          await notifySafe({
            userId: ownerId,
            hostelId: req.hostelId,
            type: 'CHANGED_BY_ADMIN',
            params: { area, action },
            link: linkFor(area, path, action),
          });
        }
      })()
        .catch((err) => console.error('Could not notify owner:', err.message))
        .finally(() => send(body));
      return res;
    };
    next();
  };
}

module.exports = { notifyOwnerOnAdminChange };
