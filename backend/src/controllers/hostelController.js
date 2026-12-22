// Owner's own hostel: create (once) and update.
// validateHostel and insertHostelWithRules are also used by the superadmin hostel routes.
const pool = require('../config/db');
const {
  isEmpty,
  isPhone,
  clean,
  assertValid,
  withTransaction,
  defaultReceiptPrefix,
  HttpError,
} = require('../utils/helpers');

// PostgreSQL error code for a UNIQUE constraint violation (hostels.owner_id is UNIQUE)
const UNIQUE_VIOLATION = '23505';

// receipt_prefix is optional: not sent -> null (keep the current one / use the default).
// rent_due_day is optional (1-28): not sent -> null (keep the current one / default 5).
function validateHostel(body = {}) {
  const errors = [];
  if (isEmpty(body.name)) errors.push(['HOSTEL_NAME_REQUIRED', 'Hostel name is required.']);
  else if (String(body.name).trim().length > 100) errors.push(['HOSTEL_NAME_TOO_LONG', 'Hostel name is too long (max 100).']);
  if (!isEmpty(body.city) && String(body.city).trim().length > 50) errors.push(['CITY_TOO_LONG', 'City is too long (max 50).']);
  if (!isEmpty(body.phone) && !isPhone(body.phone)) errors.push(['INVALID_PHONE', 'Hostel phone must be exactly 10 digits.']);
  const prefix = isEmpty(body.receipt_prefix) ? null : String(body.receipt_prefix).trim().toUpperCase();
  if (prefix !== null && !/^[A-Z0-9]{1,10}$/.test(prefix)) {
    errors.push(['INVALID_RECEIPT_PREFIX', 'Receipt prefix must be 1 to 10 letters or numbers.']);
  }
  const dueDay = isEmpty(body.rent_due_day) ? null : Number(body.rent_due_day);
  if (dueDay !== null && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28)) {
    errors.push(['INVALID_RENT_DUE_DAY', 'Rent due day must be a day from 1 to 28.']);
  }
  assertValid(errors);

  return {
    name: String(body.name).trim(),
    address: clean(body.address),
    city: clean(body.city),
    phone: clean(body.phone),
    receipt_prefix: prefix,
    rent_due_day: dueDay,
  };
}

// Inserts a hostel + the default rules using an open transaction client.
// Throws 409 HOSTEL_EXISTS if the owner already has a hostel.
async function insertHostelWithRules(client, ownerId, h, alreadyHasMessage) {
  try {
    const result = await client.query(
      `INSERT INTO hostels (owner_id, name, address, city, phone, receipt_prefix)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [ownerId, h.name, h.address, h.city, h.phone, h.receipt_prefix || defaultReceiptPrefix(h.name)]
    );
    const hostel = result.rows[0];
    // Function from seed.sql
    await client.query('SELECT add_default_rules($1)', [hostel.id]);
    return hostel;
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw new HttpError(409, alreadyHasMessage, 'HOSTEL_EXISTS');
    throw err;
  }
}

// POST /api/hostel - owner creates their (only) hostel, with the default rules
async function createHostel(req, res) {
  const h = validateHostel(req.body);
  const hostel = await withTransaction(pool, (client) =>
    insertHostelWithRules(client, req.user.id, h, 'You already have a hostel.')
  );
  res.status(201).json({ message: 'Hostel created.', hostel });
}

// PUT /api/hostel - owner updates their hostel details (and optionally the receipt prefix
// and the rent due day)
async function updateHostel(req, res) {
  const h = validateHostel(req.body);
  const result = await pool.query(
    `UPDATE hostels SET name = $1, address = $2, city = $3, phone = $4,
            receipt_prefix = COALESCE($5, receipt_prefix),
            rent_due_day = COALESCE($6, rent_due_day)
      WHERE owner_id = $7
      RETURNING *`,
    [h.name, h.address, h.city, h.phone, h.receipt_prefix, h.rent_due_day, req.user.id]
  );
  if (result.rows.length === 0) throw new HttpError(404, 'Please create your hostel first.', 'HOSTEL_REQUIRED');
  res.json({ message: 'Hostel details updated.', hostel: result.rows[0] });
}

module.exports = { createHostel, updateHostel, validateHostel, insertHostelWithRules };
