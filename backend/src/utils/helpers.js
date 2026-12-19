// Small shared helpers for validation and error handling.
//
// Every error the API returns has a machine-readable "code" (e.g. ROOM_FULL, INVALID_PHONE)
// plus an English "message". The frontend shows its own translated text for the code and
// falls back to the English message when it does not know the code.

// Wraps an async route handler so thrown errors go to the error middleware.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Code used when an error is thrown without one
const DEFAULT_CODES = {
  400: 'BAD_REQUEST',
  401: 'NOT_LOGGED_IN',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  503: 'SERVICE_UNAVAILABLE',
};

// Error with an HTTP status, an error code and optional values for the message (params).
class HttpError extends Error {
  constructor(status, message, code, params) {
    super(message);
    this.status = status;
    this.code = code || DEFAULT_CODES[status] || 'SERVER_ERROR';
    if (params) this.params = params;
  }
}

const isEmpty = (v) => v === undefined || v === null || String(v).trim() === '';

const isPhone = (v) => /^\d{10}$/.test(String(v).trim());

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());

const isPositiveNumber = (v) => !isEmpty(v) && !isNaN(v) && Number(v) > 0;

const isNonNegativeNumber = (v) => !isEmpty(v) && !isNaN(v) && Number(v) >= 0;

const isPositiveInt = (v) => isPositiveNumber(v) && Number.isInteger(Number(v));

// Checks 'YYYY-MM-DD' and that it is a real calendar date.
const isDate = (v) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === v;
};

// Checks 'YYYY-MM'.
const isMonth = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v));

// Current month as 'YYYY-MM' (server local time).
const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// Trim a string; return null when empty (for optional DB columns).
const clean = (v) => (isEmpty(v) ? null : String(v).trim());

// Checks a UUID like 'a1b2c3d4-...' (Supabase user ids).
const isUuid = (v) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v));

// Reads a numeric id from a URL param; throws 400 if it is not a positive whole number.
const toId = (v) => {
  const id = Number(v);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid id.', 'INVALID_ID');
  return id;
};

// Validation problems are collected as [code, message] pairs.
// Throws one 400 error: code = first problem, codes = all problems, message = all messages.
const assertValid = (errors) => {
  if (errors.length === 0) return;
  const err = new HttpError(400, errors.map(([, message]) => message).join(' '), errors[0][0]);
  err.codes = errors.map(([code]) => code);
  throw err;
};

// Password rule (same as the frontend): min 8 characters, at least 1 letter and 1 number.
// Returns a [code, message] pair, or null when the password is fine.
const passwordError = (v) => {
  const password = typeof v === 'string' ? v : '';
  if (password.length < 8) return ['PASSWORD_TOO_SHORT', 'Password must be at least 8 characters.'];
  if (!/[A-Za-z]/.test(password)) return ['PASSWORD_NEEDS_LETTER', 'Password must contain at least 1 letter.'];
  if (!/\d/.test(password)) return ['PASSWORD_NEEDS_NUMBER', 'Password must contain at least 1 number.'];
  return null;
};

// Month from a query string or body (default: current month). Throws INVALID_MONTH.
const readMonth = (value) => {
  const month = value || currentMonth();
  if (!isMonth(month)) throw new HttpError(400, 'Month must be in YYYY-MM format.', 'INVALID_MONTH');
  return month;
};

// Receipt prefix from a hostel name: first letter/digit of every word, in capitals (max 10).
// "Sri Vyuha Womens PG" -> "SVWP". Falls back to "RCPT".
const defaultReceiptPrefix = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, '').charAt(0))
    .join('')
    .toUpperCase()
    .slice(0, 10) || 'RCPT';

// Receipt number like "SVWP-0007" (at least 4 digits).
const formatReceiptNo = (prefix, n) => `${prefix}-${String(n).padStart(4, '0')}`;

// Runs fn(client) inside BEGIN / COMMIT. Any error rolls everything back.
const withTransaction = async (pool, fn) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

module.exports = {
  asyncHandler,
  HttpError,
  isEmpty,
  isPhone,
  isEmail,
  isPositiveNumber,
  isNonNegativeNumber,
  isPositiveInt,
  isDate,
  isMonth,
  currentMonth,
  clean,
  isUuid,
  toId,
  assertValid,
  passwordError,
  readMonth,
  defaultReceiptPrefix,
  formatReceiptNo,
  withTransaction,
};
