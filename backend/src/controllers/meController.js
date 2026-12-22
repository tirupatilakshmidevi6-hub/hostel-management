const pool = require('../config/db');
const { isEmpty, isPhone, assertValid } = require('../utils/helpers');
const { notifySafe } = require('../utils/notify');

const LANGUAGES = ['en', 'te'];

// Profile fields that are safe to send to the frontend
const toProfile = (p) => ({
  id: p.id,
  full_name: p.full_name,
  phone: p.phone,
  email: p.email,
  role: p.role,
  status: p.status,
  language: p.language || 'en',
  notify_push: p.notify_push !== false,
  created_at: p.created_at,
});

// A new owner is waiting for approval: tell every approved superadmin, once.
// Runs when the new profile is first loaded, so no database trigger is needed.
// (The key = the owner's id, so each superadmin gets it only one time.)
async function notifyNewOwnerSignup(owner) {
  const already = await pool.query(
    "SELECT 1 FROM notifications WHERE type = 'NEW_OWNER_SIGNUP' AND params->>'key' = $1 LIMIT 1",
    [owner.id]
  );
  if (already.rows.length > 0) return;
  const admins = await pool.query("SELECT id FROM profiles WHERE role = 'superadmin' AND status = 'approved'");
  for (const admin of admins.rows) {
    await notifySafe({
      userId: admin.id,
      type: 'NEW_OWNER_SIGNUP',
      params: { key: owner.id, name: owner.full_name, email: owner.email },
      link: '/admin/owners?status=pending',
    });
  }
}

// GET /api/me - logged-in user's profile + their hostel (null if none yet)
async function getMe(req, res) {
  if (req.user.role === 'owner' && req.user.status === 'pending') {
    await notifyNewOwnerSignup(req.user).catch((err) => console.error('Could not notify superadmins:', err.message));
  }
  const hostel = await pool.query('SELECT * FROM hostels WHERE owner_id = $1', [req.user.id]);
  res.json({ profile: toProfile(req.user), hostel: hostel.rows[0] || null });
}

// PUT /api/me  (body: { full_name, phone, language })
// - { language } alone   -> only the language is saved (used by the language switcher)
// - { full_name, phone } -> name and phone are validated and saved (language optional)
async function updateMe(req, res) {
  const body = req.body || {};
  const { full_name, phone, language } = body;
  const languageOnly = full_name === undefined && phone === undefined;

  const errors = [];
  if (languageOnly || language !== undefined) {
    if (!LANGUAGES.includes(language)) errors.push(['INVALID_LANGUAGE', 'Language must be en or te.']);
  }
  if (!languageOnly) {
    if (isEmpty(full_name)) errors.push(['FULL_NAME_REQUIRED', 'Full name is required.']);
    else if (String(full_name).trim().length > 100) errors.push(['FULL_NAME_TOO_LONG', 'Full name is too long (max 100).']);
    if (isEmpty(phone)) errors.push(['PHONE_REQUIRED', 'Phone is required.']);
    else if (!isPhone(phone)) errors.push(['INVALID_PHONE', 'Phone must be exactly 10 digits.']);
  }
  assertValid(errors);

  if (languageOnly) {
    const result = await pool.query('UPDATE profiles SET language = $1 WHERE id = $2 RETURNING *', [
      language,
      req.user.id,
    ]);
    return res.json({ message: 'Language updated.', profile: toProfile(result.rows[0]) });
  }

  const result = await pool.query(
    `UPDATE profiles SET full_name = $1, phone = $2, language = COALESCE($3, language)
      WHERE id = $4 RETURNING *`,
    [String(full_name).trim(), String(phone).trim(), language === undefined ? null : language, req.user.id]
  );
  res.json({ message: 'Profile updated.', profile: toProfile(result.rows[0]) });
}

module.exports = { getMe, updateMe };
