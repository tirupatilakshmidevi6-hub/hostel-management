// Superadmin: stats and user accounts (owners and superadmins).
//
// Safety rules:
//   - A superadmin cannot block, delete or change the role of their own account.
//   - There must always be at least one approved superadmin. Superadmin rows are locked
//     (SELECT ... FOR UPDATE) so two superadmins acting at the same time cannot remove each other.
//   - A superadmin account must be made an owner before it can be deleted.
const pool = require('../config/db');
const supabaseAdmin = require('../config/supabase');
const {
  isEmpty,
  isUuid,
  isEmail,
  isPhone,
  currentMonth,
  assertValid,
  passwordError,
  withTransaction,
  HttpError,
} = require('../utils/helpers');
const { hostelSummaries } = require('./adminHostelController');
const { notifySafe } = require('../utils/notify');

const STATUSES = ['pending', 'approved', 'blocked'];
const ROLES = ['owner', 'superadmin'];

const round2 = (n) => Math.round(n * 100) / 100;

// Profile fields returned to the frontend
const PROFILE_COLUMNS = 'id, full_name, email, phone, role, status, created_at';

// Turns a Supabase Auth admin error into a clear HttpError.
function authServiceError(error) {
  const code = error.code || '';
  const msg = error.message || '';
  if (code === 'email_exists' || code === 'user_already_exists' || /already (been )?registered|already exists/i.test(msg)) {
    return new HttpError(409, 'An account with this email already exists.', 'EMAIL_EXISTS');
  }
  if (code === 'weak_password') {
    return new HttpError(400, 'Password is too weak. Please choose a stronger password.', 'WEAK_PASSWORD');
  }
  if (code === 'user_not_found' || error.status === 404) {
    return new HttpError(404, 'User not found in Supabase Auth.', 'USER_NOT_FOUND');
  }
  if (!error.status || error.status >= 500) {
    return new HttpError(503, 'Cannot reach the login service. Please try again.', 'AUTH_SERVICE_DOWN');
  }
  return new HttpError(400, msg || 'The login service rejected this change.', 'AUTH_REJECTED');
}

function checkId(id) {
  if (!isUuid(id)) throw new HttpError(400, 'Invalid user id.', 'INVALID_ID');
}

// Locks the approved superadmins. Throws if the request comes from someone who is no longer one,
// or if targetId is the last approved superadmin.
async function assertNotLastSuperadmin(client, targetId, requesterId) {
  const result = await client.query(
    "SELECT id FROM profiles WHERE role = 'superadmin' AND status = 'approved' ORDER BY id FOR UPDATE"
  );
  const ids = result.rows.map((r) => r.id);
  if (requesterId && !ids.includes(requesterId)) {
    throw new HttpError(403, 'You do not have access to this.', 'FORBIDDEN');
  }
  if (ids.includes(targetId) && ids.length <= 1) {
    throw new HttpError(400, 'There must always be at least one superadmin.', 'LAST_SUPERADMIN');
  }
}

const userNotFound = () => new HttpError(404, 'User not found.', 'USER_NOT_FOUND');

// Loads one profile with a row lock (inside a transaction). 404 if missing.
async function lockProfile(client, id) {
  const result = await client.query(`SELECT ${PROFILE_COLUMNS} FROM profiles WHERE id = $1 FOR UPDATE`, [id]);
  if (result.rows.length === 0) throw userNotFound();
  return result.rows[0];
}

function validateDetails(body) {
  const errors = [];
  if (isEmpty(body.full_name)) errors.push(['FULL_NAME_REQUIRED', 'Full name is required.']);
  else if (String(body.full_name).trim().length > 100) errors.push(['FULL_NAME_TOO_LONG', 'Full name is too long (max 100).']);
  if (isEmpty(body.phone)) errors.push(['PHONE_REQUIRED', 'Phone is required.']);
  else if (!isPhone(body.phone)) errors.push(['INVALID_PHONE', 'Phone must be exactly 10 digits.']);
  if (isEmpty(body.email)) errors.push(['EMAIL_REQUIRED', 'Email is required.']);
  else if (!isEmail(body.email) || String(body.email).trim().length > 100) {
    errors.push(['INVALID_EMAIL', 'Please enter a valid email.']);
  }
  return {
    errors,
    details: {
      full_name: String(body.full_name ?? '').trim(),
      phone: String(body.phone ?? '').trim(),
      email: String(body.email ?? '').trim().toLowerCase(),
    },
  };
}

// GET /api/admin/stats - counts and this month's money across all hostels
async function getStats(req, res) {
  const month = currentMonth();
  const owners = await pool.query(
    `SELECT COUNT(*)                                     AS total_owners,
            COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
            COUNT(*) FILTER (WHERE status = 'approved')  AS approved,
            COUNT(*) FILTER (WHERE status = 'blocked')   AS blocked
       FROM profiles
      WHERE role = 'owner'`
  );
  const hostels = await pool.query('SELECT COUNT(*) AS total_hostels FROM hostels');
  const beds = await pool.query('SELECT COALESCE(SUM(capacity), 0) AS total_beds FROM rooms');
  const residents = await pool.query(
    `SELECT COUNT(*) FILTER (WHERE status = 'active')                         AS active,
            COUNT(*) FILTER (WHERE status = 'active' AND room_id IS NOT NULL) AS filled
       FROM residents`
  );
  const money = await pool.query(
    `SELECT COALESCE(SUM(amount_due), 0)  AS due,
            COALESCE(SUM(amount_paid), 0) AS collected
       FROM payments WHERE month = $1`,
    [month]
  );

  const o = owners.rows[0];
  const due = Number(money.rows[0].due);
  const collected = Number(money.rows[0].collected);
  res.json({
    total_owners: Number(o.total_owners),
    pending: Number(o.pending),
    approved: Number(o.approved),
    blocked: Number(o.blocked),
    total_hostels: Number(hostels.rows[0].total_hostels),
    total_beds: Number(beds.rows[0].total_beds),
    filled_beds: Number(residents.rows[0].filled),
    total_residents: Number(residents.rows[0].active),
    month,
    total_due: due,
    total_collected: collected,
    total_pending: round2(due - collected),
  });
}

// GET /api/admin/owners?status=&search=  - all accounts (owners and superadmins)
async function getOwners(req, res) {
  const { status, search } = req.query;
  const where = [];
  const params = [];

  if (!isEmpty(status)) {
    if (!STATUSES.includes(status)) {
      throw new HttpError(400, 'Status must be pending, approved or blocked.', 'INVALID_STATUS');
    }
    params.push(status);
    where.push(`p.status = $${params.length}`);
  }
  if (!isEmpty(search)) {
    params.push(`%${String(search).trim()}%`);
    where.push(`(p.full_name ILIKE $${params.length} OR p.email ILIKE $${params.length})`);
  }

  const result = await pool.query(
    `SELECT p.id, p.full_name, p.email, p.phone, p.role, p.status, p.created_at,
            h.id AS hostel_id, h.name AS hostel_name
       FROM profiles p
       LEFT JOIN hostels h ON h.owner_id = p.id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY p.created_at DESC`,
    params
  );
  res.json(result.rows);
}

// GET /api/admin/owners/:id - account + hostel (with counts)
async function getOwnerById(req, res) {
  const { id } = req.params;
  checkId(id);

  const owner = await pool.query(`SELECT ${PROFILE_COLUMNS} FROM profiles WHERE id = $1`, [id]);
  if (owner.rows.length === 0) throw new HttpError(404, 'Owner not found.', 'OWNER_NOT_FOUND');

  const hostels = await hostelSummaries(pool, 'WHERE h.owner_id = $2', [id]);
  const hostel = hostels[0] || null;
  const counts = hostel
    ? {
        rooms: hostel.rooms,
        active_residents: hostel.active_residents,
        month: hostel.month,
        collected: hostel.collected,
        pending: hostel.pending,
      }
    : { rooms: 0, active_residents: 0, month: currentMonth(), collected: 0, pending: 0 };

  res.json({ owner: owner.rows[0], hostel, counts });
}

// POST /api/admin/owners  (body: full_name, phone, email, password, status)
async function createOwner(req, res) {
  const body = req.body || {};
  const { errors, details } = validateDetails(body);
  const pwError = passwordError(body.password);
  if (pwError) errors.push(pwError);
  if (!['approved', 'pending'].includes(body.status)) {
    errors.push(['INVALID_STATUS', 'Status must be approved or pending.']);
  }
  assertValid(errors);

  // Supabase creates the auth user; the sign-up trigger creates the profile
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: details.email,
    password: body.password,
    email_confirm: true,
    user_metadata: { full_name: details.full_name, phone: details.phone },
  });
  if (error) throw authServiceError(error);
  const userId = data.user.id;

  try {
    const result = await pool.query(
      `UPDATE profiles SET full_name = $1, phone = $2, email = $3, status = $4
        WHERE id = $5
        RETURNING ${PROFILE_COLUMNS}`,
      [details.full_name, details.phone, details.email, body.status, userId]
    );
    if (result.rows.length === 0) throw new Error('Profile was not created by the sign-up trigger.');
    res.status(201).json({ message: `Owner ${details.full_name} created.`, owner: result.rows[0] });
  } catch (err) {
    // Undo the auth user so the email can be used again
    await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => {});
    throw err;
  }
}

// PUT /api/admin/owners/:id  (body: full_name, phone, email) - email also changes in Supabase Auth
async function updateOwner(req, res) {
  const { id } = req.params;
  checkId(id);
  const { errors, details } = validateDetails(req.body || {});
  assertValid(errors);

  const owner = await withTransaction(pool, async (client) => {
    const current = await lockProfile(client, id);
    const result = await client.query(
      `UPDATE profiles SET full_name = $1, phone = $2, email = $3
        WHERE id = $4
        RETURNING ${PROFILE_COLUMNS}`,
      [details.full_name, details.phone, details.email, id]
    );
    // Change the login email last: if Supabase refuses, the profile change is rolled back
    if ((current.email || '').toLowerCase() !== details.email) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(id, {
        email: details.email,
        email_confirm: true,
      });
      if (error) throw authServiceError(error);
    }
    return result.rows[0];
  });

  res.json({ message: 'Details updated.', owner });
}

// PATCH /api/admin/owners/:id/status  (body: { status: 'approved' | 'blocked' })
async function updateOwnerStatus(req, res) {
  const { id } = req.params;
  const { status } = req.body || {};
  checkId(id);
  if (!['approved', 'blocked'].includes(status)) {
    throw new HttpError(400, 'Status must be approved or blocked.', 'INVALID_STATUS');
  }
  if (id === req.user.id) throw new HttpError(400, 'You cannot change your own status.', 'SELF_STATUS');

  let changed = false;
  const owner = await withTransaction(pool, async (client) => {
    const target = await lockProfile(client, id);
    if (target.role === 'superadmin' && status === 'blocked') {
      await assertNotLastSuperadmin(client, id, req.user.id);
    }
    changed = target.status !== status;
    const result = await client.query(
      `UPDATE profiles SET status = $1 WHERE id = $2 RETURNING ${PROFILE_COLUMNS}`,
      [status, id]
    );
    return result.rows[0];
  });

  // Tell the user (in-app + push), only when the status really changed
  if (changed) {
    await notifySafe({
      userId: id,
      type: status === 'approved' ? 'ACCOUNT_APPROVED' : 'ACCOUNT_BLOCKED',
      params: {},
      link: status === 'approved' ? '/dashboard' : null,
    });
  }

  res.json({
    message: status === 'approved' ? `${owner.full_name} is approved.` : `${owner.full_name} is blocked.`,
    owner,
  });
}

// PATCH /api/admin/owners/:id/role  (body: { role: 'superadmin' | 'owner' })
async function updateOwnerRole(req, res) {
  const { id } = req.params;
  const { role } = req.body || {};
  checkId(id);
  if (!ROLES.includes(role)) throw new HttpError(400, 'Role must be superadmin or owner.', 'INVALID_ROLE');
  if (id === req.user.id) throw new HttpError(400, 'You cannot change your own role.', 'SELF_ROLE');

  const owner = await withTransaction(pool, async (client) => {
    const target = await lockProfile(client, id);
    if (target.role === role) return target;
    if (role === 'superadmin' && target.status !== 'approved') {
      throw new HttpError(400, 'Approve this account before making it a superadmin.', 'APPROVE_FIRST');
    }
    if (role === 'owner') await assertNotLastSuperadmin(client, id, req.user.id);

    const result = await client.query(`UPDATE profiles SET role = $1 WHERE id = $2 RETURNING ${PROFILE_COLUMNS}`, [
      role,
      id,
    ]);
    return result.rows[0];
  });

  res.json({
    message: role === 'superadmin' ? `${owner.full_name} is now a superadmin.` : `${owner.full_name} is now an owner.`,
    owner,
  });
}

// POST /api/admin/owners/:id/password  (body: { password })
async function setOwnerPassword(req, res) {
  const { id } = req.params;
  const { password } = req.body || {};
  checkId(id);
  const pwError = passwordError(password);
  if (pwError) throw new HttpError(400, pwError[1], pwError[0]);

  const owner = await pool.query('SELECT full_name FROM profiles WHERE id = $1', [id]);
  if (owner.rows.length === 0) throw userNotFound();

  const { error } = await supabaseAdmin.auth.admin.updateUserById(id, { password });
  if (error) throw authServiceError(error);

  res.json({ message: `New password set for ${owner.rows[0].full_name}.` });
}

// DELETE /api/admin/owners/:id - deletes the auth user; profile, hostel and all hostel data
// are removed by ON DELETE CASCADE in one database statement.
async function deleteOwner(req, res) {
  const { id } = req.params;
  checkId(id);
  if (id === req.user.id) throw new HttpError(400, 'You cannot delete your own account.', 'SELF_DELETE');

  const owner = await pool.query(`SELECT ${PROFILE_COLUMNS} FROM profiles WHERE id = $1`, [id]);
  if (owner.rows.length === 0) throw userNotFound();
  if (owner.rows[0].role === 'superadmin') {
    throw new HttpError(400, 'Make this account an owner before deleting it.', 'MAKE_OWNER_FIRST');
  }

  const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
  if (error) throw authServiceError(error);

  // Safety net: if the cascade did not remove the profile, remove it here
  await pool.query('DELETE FROM profiles WHERE id = $1', [id]);

  res.json({ message: `${owner.rows[0].full_name} and all their hostel data were deleted.` });
}

module.exports = {
  getStats,
  getOwners,
  getOwnerById,
  createOwner,
  updateOwner,
  updateOwnerStatus,
  updateOwnerRole,
  setOwnerPassword,
  deleteOwner,
  assertNotLastSuperadmin,
};
