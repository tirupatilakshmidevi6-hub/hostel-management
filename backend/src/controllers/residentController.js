// Residents of the logged-in owner's hostel. Every query filters by req.hostelId.
const pool = require('../config/db');
const {
  isEmpty,
  isPhone,
  isEmail,
  isPositiveNumber,
  isNonNegativeNumber,
  isDate,
  clean,
  assertValid,
  toId,
  HttpError,
} = require('../utils/helpers');
const { receiptsJson, toReceiptList } = require('./receiptController');

// NUMERIC columns -> numbers for the frontend
const toResident = (r) => ({
  ...r,
  monthly_rent: Number(r.monthly_rent),
  deposit: Number(r.deposit),
});

const toPayment = (p) => ({
  ...p,
  amount_due: Number(p.amount_due),
  amount_paid: Number(p.amount_paid),
  receipts: toReceiptList(p.receipts),
});

const residentNotFound = () => new HttpError(404, 'Resident not found.', 'RESIDENT_NOT_FOUND');
const roomMissing = () => new HttpError(400, 'Selected room does not exist.', 'ROOM_NOT_FOUND');

// Validate resident fields from the request body; returns cleaned values.
function validateResident(body = {}) {
  const errors = [];
  if (isEmpty(body.name)) errors.push(['NAME_REQUIRED', 'Name is required.']);
  if (isEmpty(body.phone)) errors.push(['PHONE_REQUIRED', 'Phone is required.']);
  else if (!isPhone(body.phone)) errors.push(['INVALID_PHONE', 'Phone must be exactly 10 digits.']);
  if (!isEmpty(body.email) && !isEmail(body.email)) errors.push(['INVALID_EMAIL', 'Email is not valid.']);
  if (!isEmpty(body.emergency_contact) && !isPhone(body.emergency_contact)) {
    errors.push(['INVALID_EMERGENCY_CONTACT', 'Emergency contact must be exactly 10 digits.']);
  }
  if (isEmpty(body.room_id)) errors.push(['ROOM_REQUIRED', 'Room is required.']);
  else if (!Number.isInteger(Number(body.room_id)) || Number(body.room_id) <= 0) {
    errors.push(['INVALID_ROOM', 'Room is not valid.']);
  }
  if (isEmpty(body.join_date)) errors.push(['JOIN_DATE_REQUIRED', 'Join date is required.']);
  else if (!isDate(body.join_date)) errors.push(['INVALID_JOIN_DATE', 'Join date is not valid.']);
  if (!isPositiveNumber(body.monthly_rent)) errors.push(['INVALID_MONTHLY_RENT', 'Monthly rent must be greater than 0.']);
  if (!isEmpty(body.deposit) && !isNonNegativeNumber(body.deposit)) {
    errors.push(['INVALID_DEPOSIT', 'Deposit must be 0 or more.']);
  }
  assertValid(errors);

  return {
    name: String(body.name).trim(),
    phone: String(body.phone).trim(),
    email: clean(body.email),
    emergency_contact: clean(body.emergency_contact),
    room_id: Number(body.room_id),
    join_date: body.join_date,
    monthly_rent: Number(body.monthly_rent),
    deposit: isEmpty(body.deposit) ? 0 : Number(body.deposit),
  };
}

// Locks the room row and makes sure it is in this hostel and has a free bed.
// excludeResidentId: the resident being edited (they don't count against themselves).
async function ensureRoomHasSpace(client, roomId, hostelId, excludeResidentId = 0) {
  const rooms = await client.query(
    'SELECT id, room_no, capacity FROM rooms WHERE id = $1 AND hostel_id = $2 FOR UPDATE',
    [roomId, hostelId]
  );
  if (rooms.rows.length === 0) throw roomMissing();
  const room = rooms.rows[0];

  const count = await client.query(
    `SELECT COUNT(*) AS filled FROM residents
      WHERE room_id = $1 AND hostel_id = $2 AND status = 'active' AND id <> $3`,
    [roomId, hostelId, excludeResidentId]
  );
  if (Number(count.rows[0].filled) >= room.capacity) {
    throw new HttpError(400, `Room ${room.room_no} is full. Please choose another room.`, 'ROOM_FULL', {
      room_no: room.room_no,
    });
  }
}

// GET /api/residents?search=&status=
async function getResidents(req, res) {
  const { search, status } = req.query;
  const params = [req.hostelId];
  const where = ['r.hostel_id = $1'];

  if (!isEmpty(search)) {
    // ILIKE = case-insensitive search
    params.push(`%${String(search).trim()}%`);
    where.push(`(r.name ILIKE $${params.length} OR r.phone ILIKE $${params.length})`);
  }
  if (!isEmpty(status)) {
    if (!['active', 'left'].includes(status)) {
      throw new HttpError(400, 'Status must be active or left.', 'INVALID_STATUS');
    }
    params.push(status);
    where.push(`r.status = $${params.length}`);
  }

  const result = await pool.query(
    `SELECT r.id, r.hostel_id, r.name, r.phone, r.email, r.emergency_contact, r.room_id, r.join_date,
            r.monthly_rent, r.deposit, r.status, r.leave_date, rm.room_no
       FROM residents r
       LEFT JOIN rooms rm ON rm.id = r.room_id
      WHERE ${where.join(' AND ')}
      ORDER BY r.status, r.name`,
    params
  );
  res.json(result.rows.map(toResident));
}

// GET /api/residents/:id - resident details with full payment history
async function getResidentById(req, res) {
  const id = toId(req.params.id);
  const result = await pool.query(
    `SELECT r.id, r.hostel_id, r.name, r.phone, r.email, r.emergency_contact, r.room_id, r.join_date,
            r.monthly_rent, r.deposit, r.status, r.leave_date, rm.room_no
       FROM residents r
       LEFT JOIN rooms rm ON rm.id = r.room_id
      WHERE r.id = $1 AND r.hostel_id = $2`,
    [id, req.hostelId]
  );
  if (result.rows.length === 0) throw residentNotFound();

  // Every month with its receipts (receipt numbers are shown under each month)
  const payments = await pool.query(
    `SELECT p.*, ${receiptsJson('p')} AS receipts
       FROM payments p
      WHERE p.resident_id = $1 AND p.hostel_id = $2
      ORDER BY p.month DESC`,
    [id, req.hostelId]
  );
  res.json({ ...toResident(result.rows[0]), payments: payments.rows.map(toPayment) });
}

// POST /api/residents
async function createResident(req, res) {
  const r = validateResident(req.body);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureRoomHasSpace(client, r.room_id, req.hostelId);
    const result = await client.query(
      `INSERT INTO residents
         (hostel_id, name, phone, email, emergency_contact, room_id, join_date, monthly_rent, deposit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [req.hostelId, r.name, r.phone, r.email, r.emergency_contact, r.room_id, r.join_date, r.monthly_rent, r.deposit]
    );
    await client.query('COMMIT');
    res.status(201).json({ message: 'Resident added.', id: result.rows[0].id });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// PUT /api/residents/:id
async function updateResident(req, res) {
  const id = toId(req.params.id);
  const r = validateResident(req.body);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query('SELECT * FROM residents WHERE id = $1 AND hostel_id = $2', [
      id,
      req.hostelId,
    ]);
    if (existing.rows.length === 0) throw residentNotFound();
    const current = existing.rows[0];

    if (current.room_id !== r.room_id) {
      if (current.status === 'active') {
        // Active resident moving: new room must be in this hostel and have space
        await ensureRoomHasSpace(client, r.room_id, req.hostelId, id);
      } else {
        // Past resident: room must still belong to this hostel
        const room = await client.query('SELECT id FROM rooms WHERE id = $1 AND hostel_id = $2', [
          r.room_id,
          req.hostelId,
        ]);
        if (room.rows.length === 0) throw roomMissing();
      }
    }
    if (current.leave_date && r.join_date > current.leave_date) {
      throw new HttpError(400, 'Join date cannot be after the leave date.', 'JOIN_AFTER_LEAVE');
    }

    await client.query(
      `UPDATE residents
          SET name = $1, phone = $2, email = $3, emergency_contact = $4,
              room_id = $5, join_date = $6, monthly_rent = $7, deposit = $8
        WHERE id = $9 AND hostel_id = $10`,
      [r.name, r.phone, r.email, r.emergency_contact, r.room_id, r.join_date, r.monthly_rent, r.deposit, id, req.hostelId]
    );
    await client.query('COMMIT');
    res.json({ message: 'Resident updated.' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// PATCH /api/residents/:id/leave  (body: { leave_date })
// Sets status to 'left'; the bed is freed because only active residents fill beds.
async function markAsLeft(req, res) {
  const id = toId(req.params.id);
  const { leave_date } = req.body || {};

  if (isEmpty(leave_date)) throw new HttpError(400, 'Leave date is required.', 'LEAVE_DATE_REQUIRED');
  if (!isDate(leave_date)) throw new HttpError(400, 'Leave date is not valid.', 'INVALID_LEAVE_DATE');

  const result = await pool.query(
    'SELECT id, status, join_date FROM residents WHERE id = $1 AND hostel_id = $2',
    [id, req.hostelId]
  );
  if (result.rows.length === 0) throw residentNotFound();
  const resident = result.rows[0];
  if (resident.status === 'left') throw new HttpError(400, 'Resident has already left.', 'ALREADY_LEFT');
  if (leave_date < resident.join_date) {
    throw new HttpError(400, 'Leave date cannot be before the join date.', 'LEAVE_BEFORE_JOIN');
  }

  await pool.query(
    "UPDATE residents SET status = 'left', leave_date = $1 WHERE id = $2 AND hostel_id = $3",
    [leave_date, id, req.hostelId]
  );
  res.json({ message: 'Resident moved out. Bed is now free.' });
}

module.exports = { getResidents, getResidentById, createResident, updateResident, markAsLeft };
