// Access rules for every protected route.
//   requireAuth      -> valid Supabase token + profile exists   (sets req.user)
//   requireApproved  -> profile.status is 'approved'
//   requireRole(...) -> profile.role is one of the given roles
//   requireHostel    -> which hostel the request works on        (sets req.hostelId)
//
// requireHostel:
//   owner      -> ALWAYS their own hostel from the database. Any X-Hostel-Id header is ignored.
//   superadmin -> the hostel named in the X-Hostel-Id header (must exist).
const pool = require('../config/db');
const supabaseAdmin = require('../config/supabase');
const { asyncHandler, HttpError, isEmpty } = require('../utils/helpers');

const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Not logged in. Please log in again.', 'NOT_LOGGED_IN');
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    // Supabase could not be reached: not the user's fault, don't log them out
    if (error && (!error.status || error.status >= 500)) {
      throw new HttpError(503, 'Cannot reach the login service. Please try again.', 'AUTH_SERVICE_DOWN');
    }
    throw new HttpError(401, 'Session expired. Please log in again.', 'SESSION_EXPIRED');
  }

  const result = await pool.query('SELECT * FROM profiles WHERE id = $1', [data.user.id]);
  if (result.rows.length === 0) {
    throw new HttpError(403, 'Profile not found. Please contact the admin.', 'PROFILE_NOT_FOUND');
  }

  req.user = result.rows[0];
  next();
});

function requireApproved(req, res, next) {
  if (req.user.status === 'pending') {
    return next(new HttpError(403, 'Waiting for admin approval', 'PENDING_APPROVAL'));
  }
  if (req.user.status === 'blocked') {
    return next(new HttpError(403, 'Your account is blocked', 'ACCOUNT_BLOCKED'));
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, 'You do not have access to this.', 'FORBIDDEN'));
    }
    next();
  };
}

const requireHostel = asyncHandler(async (req, res, next) => {
  if (req.user.role === 'superadmin') {
    const header = req.headers['x-hostel-id'];
    if (isEmpty(header)) throw new HttpError(400, 'Select a hostel', 'SELECT_HOSTEL');
    const hostelId = Number(header);
    if (!Number.isInteger(hostelId) || hostelId <= 0) {
      throw new HttpError(400, 'Invalid hostel id.', 'INVALID_ID');
    }

    const result = await pool.query('SELECT id FROM hostels WHERE id = $1', [hostelId]);
    if (result.rows.length === 0) throw new HttpError(404, 'Hostel not found.', 'HOSTEL_NOT_FOUND');
    req.hostelId = hostelId;
    return next();
  }

  // Owner: never trust the request, always use their own hostel
  const result = await pool.query('SELECT id FROM hostels WHERE owner_id = $1', [req.user.id]);
  if (result.rows.length === 0) {
    throw new HttpError(403, 'Please create your hostel first.', 'HOSTEL_REQUIRED');
  }
  req.hostelId = result.rows[0].id;
  next();
});

module.exports = { requireAuth, requireApproved, requireRole, requireHostel };
