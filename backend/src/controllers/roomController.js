// Rooms of the logged-in owner's hostel. Every query filters by req.hostelId.
const pool = require('../config/db');
const {
  isEmpty,
  isPositiveInt,
  isPositiveNumber,
  assertValid,
  readMonth,
  toId,
  HttpError,
} = require('../utils/helpers');

// PostgreSQL error code for a UNIQUE constraint violation
const UNIQUE_VIOLATION = '23505';

// Validate room fields from the request body; returns cleaned values.
function validateRoom(body = {}) {
  const errors = [];
  if (isEmpty(body.room_no)) errors.push(['ROOM_NO_REQUIRED', 'Room number is required.']);
  else if (String(body.room_no).trim().length > 20) errors.push(['ROOM_NO_TOO_LONG', 'Room number is too long (max 20).']);
  if (!isEmpty(body.floor) && !Number.isInteger(Number(body.floor))) {
    errors.push(['INVALID_FLOOR', 'Floor must be a whole number.']);
  }
  if (!isPositiveInt(body.capacity)) errors.push(['INVALID_CAPACITY', 'Capacity must be a whole number greater than 0.']);
  if (!isPositiveNumber(body.rent_per_bed)) errors.push(['INVALID_RENT', 'Rent per bed must be greater than 0.']);
  assertValid(errors);

  return {
    room_no: String(body.room_no).trim(),
    floor: isEmpty(body.floor) ? null : Number(body.floor),
    capacity: Number(body.capacity),
    rent_per_bed: Number(body.rent_per_bed),
  };
}

const duplicateRoom = (roomNo) =>
  new HttpError(409, `Room ${roomNo} already exists.`, 'DUPLICATE_ROOM', { room_no: roomNo });

// Throws 404 unless the room exists in this hostel.
async function ensureRoomInHostel(id, hostelId) {
  const result = await pool.query('SELECT id FROM rooms WHERE id = $1 AND hostel_id = $2', [id, hostelId]);
  if (result.rows.length === 0) throw new HttpError(404, 'Room not found.', 'ROOM_NOT_FOUND');
}

// Number of active residents in a room.
async function countActive(roomId, hostelId) {
  const result = await pool.query(
    "SELECT COUNT(*) AS filled FROM residents WHERE room_id = $1 AND hostel_id = $2 AND status = 'active'",
    [roomId, hostelId]
  );
  return Number(result.rows[0].filled);
}

// GET /api/rooms?month=YYYY-MM
// Every room with bed counts and the payment status of its active residents for the month.
// One query: payments are unique per (resident, month), so the joins never double-count.
async function getRooms(req, res) {
  const month = readMonth(req.query.month);
  const result = await pool.query(
    `SELECT rm.id, rm.room_no, rm.floor, rm.capacity, rm.rent_per_bed,
            COUNT(r.id)                                                  AS filled,
            COUNT(p.id) FILTER (WHERE p.status = 'paid')                 AS paid_count,
            COUNT(p.id) FILTER (WHERE p.status IN ('pending','partial')) AS pending_count,
            COUNT(p.id) > 0                                              AS has_payments
       FROM rooms rm
       LEFT JOIN residents r
              ON r.room_id = rm.id AND r.hostel_id = rm.hostel_id AND r.status = 'active'
       LEFT JOIN payments p
              ON p.resident_id = r.id AND p.hostel_id = rm.hostel_id AND p.month = $2
      WHERE rm.hostel_id = $1
      GROUP BY rm.id
      ORDER BY rm.floor NULLS FIRST, rm.room_no`,
    [req.hostelId, month]
  );

  const rooms = result.rows.map((room) => {
    const filled = Number(room.filled);
    return {
      id: room.id,
      room_no: room.room_no,
      floor: room.floor,
      capacity: room.capacity,
      rent_per_bed: Number(room.rent_per_bed),
      filled,
      empty: Math.max(room.capacity - filled, 0),
      paid_count: Number(room.paid_count),
      pending_count: Number(room.pending_count),
      has_payments: Boolean(room.has_payments),
    };
  });
  res.json({ month, rooms });
}

// GET /api/rooms/:id?month=YYYY-MM
// Room details + active residents with their payment entry for the month (or null).
async function getRoomById(req, res) {
  const id = toId(req.params.id);
  const month = readMonth(req.query.month);

  const roomResult = await pool.query(
    'SELECT id, room_no, floor, capacity, rent_per_bed FROM rooms WHERE id = $1 AND hostel_id = $2',
    [id, req.hostelId]
  );
  if (roomResult.rows.length === 0) throw new HttpError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  const room = roomResult.rows[0];

  const residentsResult = await pool.query(
    `SELECT r.id, r.name, r.phone, r.join_date, r.monthly_rent,
            p.id AS payment_id, p.amount_due, p.amount_paid, p.status AS payment_status,
            p.paid_date, p.mode, p.note
       FROM residents r
       LEFT JOIN payments p
              ON p.resident_id = r.id AND p.hostel_id = r.hostel_id AND p.month = $3
      WHERE r.room_id = $1 AND r.hostel_id = $2 AND r.status = 'active'
      ORDER BY r.join_date, r.name`,
    [id, req.hostelId, month]
  );

  const residents = residentsResult.rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    join_date: r.join_date,
    monthly_rent: Number(r.monthly_rent),
    payment: r.payment_id
      ? {
          id: r.payment_id,
          month,
          amount_due: Number(r.amount_due),
          amount_paid: Number(r.amount_paid),
          status: r.payment_status,
          paid_date: r.paid_date,
          mode: r.mode,
          note: r.note,
        }
      : null,
  }));

  const filled = residents.length;
  res.json({
    month,
    room: {
      id: room.id,
      room_no: room.room_no,
      floor: room.floor,
      capacity: room.capacity,
      rent_per_bed: Number(room.rent_per_bed),
      filled,
      empty: Math.max(room.capacity - filled, 0),
    },
    residents,
  });
}

// POST /api/rooms
async function createRoom(req, res) {
  const room = validateRoom(req.body);
  try {
    const result = await pool.query(
      `INSERT INTO rooms (hostel_id, room_no, floor, capacity, rent_per_bed)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.hostelId, room.room_no, room.floor, room.capacity, room.rent_per_bed]
    );
    res.status(201).json({ message: 'Room added.', id: result.rows[0].id });
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw duplicateRoom(room.room_no);
    throw err;
  }
}

// PUT /api/rooms/:id
async function updateRoom(req, res) {
  const id = toId(req.params.id);
  const room = validateRoom(req.body);
  await ensureRoomInHostel(id, req.hostelId);

  // Capacity cannot go below the number of people already living there
  const filled = await countActive(id, req.hostelId);
  if (room.capacity < filled) {
    throw new HttpError(
      400,
      `Capacity cannot be less than ${filled} (active residents in this room).`,
      'CAPACITY_BELOW_OCCUPIED',
      { count: filled }
    );
  }

  try {
    await pool.query(
      `UPDATE rooms SET room_no = $1, floor = $2, capacity = $3, rent_per_bed = $4
        WHERE id = $5 AND hostel_id = $6`,
      [room.room_no, room.floor, room.capacity, room.rent_per_bed, id, req.hostelId]
    );
    res.json({ message: 'Room updated.' });
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw duplicateRoom(room.room_no);
    throw err;
  }
}

// DELETE /api/rooms/:id
async function deleteRoom(req, res) {
  const id = toId(req.params.id);
  await ensureRoomInHostel(id, req.hostelId);

  if ((await countActive(id, req.hostelId)) > 0) {
    throw new HttpError(400, 'Cannot delete a room that has active residents.', 'ROOM_HAS_RESIDENTS');
  }

  // Past residents keep their history; just unlink them from this room
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE residents SET room_id = NULL WHERE room_id = $1 AND hostel_id = $2', [
      id,
      req.hostelId,
    ]);
    await client.query('DELETE FROM rooms WHERE id = $1 AND hostel_id = $2', [id, req.hostelId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  res.json({ message: 'Room deleted.' });
}

module.exports = { getRooms, getRoomById, createRoom, updateRoom, deleteRoom };
