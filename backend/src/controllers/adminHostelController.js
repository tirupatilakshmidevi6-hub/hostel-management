// Superadmin: list, view, create, edit and delete hostels.
// (Rooms / residents / payments / rules inside a hostel use the normal routes with the X-Hostel-Id header.)
const pool = require('../config/db');
const { isUuid, toId, isEmpty, currentMonth, withTransaction, HttpError } = require('../utils/helpers');
const { validateHostel, insertHostelWithRules } = require('./hostelController');

const round2 = (n) => Math.round(n * 100) / 100;

// Hostels with owner + counts + this month's money.
// whereSql filters "h" (hostels) and uses $2, $3, ... ($1 is always the month).
async function hostelSummaries(db, whereSql = '', params = []) {
  const month = currentMonth();
  const result = await db.query(
    `SELECT h.id, h.name, h.address, h.city, h.phone, h.created_at,
            p.id AS owner_id, p.full_name AS owner_name, p.email AS owner_email, p.status AS owner_status,
            COALESCE(rm.rooms, 0)            AS rooms,
            COALESCE(rm.beds, 0)             AS beds,
            COALESCE(rs.filled, 0)           AS filled,
            COALESCE(rs.active_residents, 0) AS active_residents,
            COALESCE(rs.residents, 0)        AS residents,
            COALESCE(pm.payments, 0)         AS payments,
            COALESCE(pm.due, 0)              AS due,
            COALESCE(pm.collected, 0)        AS collected
       FROM hostels h
       JOIN profiles p ON p.id = h.owner_id
       LEFT JOIN (SELECT hostel_id, COUNT(*) AS rooms, SUM(capacity) AS beds
                    FROM rooms GROUP BY hostel_id) rm ON rm.hostel_id = h.id
       LEFT JOIN (SELECT hostel_id,
                         COUNT(*) FILTER (WHERE status = 'active' AND room_id IS NOT NULL) AS filled,
                         COUNT(*) FILTER (WHERE status = 'active')                         AS active_residents,
                         COUNT(*)                                                          AS residents
                    FROM residents GROUP BY hostel_id) rs ON rs.hostel_id = h.id
       LEFT JOIN (SELECT hostel_id,
                         COUNT(*)                                     AS payments,
                         SUM(amount_due)  FILTER (WHERE month = $1)   AS due,
                         SUM(amount_paid) FILTER (WHERE month = $1)   AS collected
                    FROM payments GROUP BY hostel_id) pm ON pm.hostel_id = h.id
      ${whereSql}
      ORDER BY h.name`,
    [month, ...params]
  );

  return result.rows.map((r) => {
    const due = Number(r.due);
    const collected = Number(r.collected);
    return {
      id: r.id,
      name: r.name,
      address: r.address,
      city: r.city,
      phone: r.phone,
      created_at: r.created_at,
      owner: { id: r.owner_id, full_name: r.owner_name, email: r.owner_email, status: r.owner_status },
      month,
      rooms: Number(r.rooms),
      beds: Number(r.beds),
      filled: Number(r.filled),
      active_residents: Number(r.active_residents),
      residents: Number(r.residents),
      payments: Number(r.payments),
      due,
      collected,
      pending: round2(due - collected),
    };
  });
}

const hostelNotFound = () => new HttpError(404, 'Hostel not found.', 'HOSTEL_NOT_FOUND');

async function findHostel(db, id) {
  const rows = await hostelSummaries(db, 'WHERE h.id = $2', [id]);
  if (rows.length === 0) throw hostelNotFound();
  return rows[0];
}

// GET /api/admin/hostels
async function getHostels(req, res) {
  res.json(await hostelSummaries(pool));
}

// GET /api/admin/hostels/:id
async function getHostelById(req, res) {
  res.json(await findHostel(pool, toId(req.params.id)));
}

// POST /api/admin/hostels  (body: owner_id, name, address, city, phone) - for an owner with no hostel
async function createHostel(req, res) {
  const { owner_id: ownerId } = req.body || {};
  if (isEmpty(ownerId) || !isUuid(ownerId)) throw new HttpError(400, 'Please choose an owner.', 'OWNER_REQUIRED');
  const h = validateHostel(req.body);

  const hostel = await withTransaction(pool, async (client) => {
    const owner = await client.query("SELECT id FROM profiles WHERE id = $1 AND role = 'owner' FOR UPDATE", [
      ownerId,
    ]);
    if (owner.rows.length === 0) throw new HttpError(404, 'Owner not found.', 'OWNER_NOT_FOUND');
    const created = await insertHostelWithRules(client, ownerId, h, 'This owner already has a hostel.');
    return findHostel(client, created.id);
  });

  res.status(201).json({ message: `Hostel "${hostel.name}" created. Default rules were added.`, hostel });
}

// PUT /api/admin/hostels/:id  (body: name, address, city, phone)
async function updateHostel(req, res) {
  const id = toId(req.params.id);
  const h = validateHostel(req.body);
  const result = await pool.query(
    `UPDATE hostels SET name = $1, address = $2, city = $3, phone = $4,
            receipt_prefix = COALESCE($5, receipt_prefix)
      WHERE id = $6 RETURNING id`,
    [h.name, h.address, h.city, h.phone, h.receipt_prefix, id]
  );
  if (result.rows.length === 0) throw hostelNotFound();
  res.json({ message: 'Hostel details updated.', hostel: await findHostel(pool, id) });
}

// DELETE /api/admin/hostels/:id - hostel + all its rooms, residents, payments and rules
async function deleteHostel(req, res) {
  const id = toId(req.params.id);

  const deleted = await withTransaction(pool, async (client) => {
    const hostel = await client.query('SELECT id, name FROM hostels WHERE id = $1 FOR UPDATE', [id]);
    if (hostel.rows.length === 0) throw hostelNotFound();

    // Children first (payments -> residents -> rooms), then the hostel
    const payments = await client.query('DELETE FROM payments WHERE hostel_id = $1', [id]);
    const residents = await client.query('DELETE FROM residents WHERE hostel_id = $1', [id]);
    const rules = await client.query('DELETE FROM rules WHERE hostel_id = $1', [id]);
    const rooms = await client.query('DELETE FROM rooms WHERE hostel_id = $1', [id]);
    await client.query('DELETE FROM hostels WHERE id = $1', [id]);

    return {
      name: hostel.rows[0].name,
      rooms: rooms.rowCount,
      residents: residents.rowCount,
      payments: payments.rowCount,
      rules: rules.rowCount,
    };
  });

  res.json({
    message: `Hostel "${deleted.name}" deleted with ${deleted.rooms} rooms, ${deleted.residents} residents and ${deleted.payments} payments.`,
    deleted,
  });
}

module.exports = { hostelSummaries, getHostels, getHostelById, createHostel, updateHostel, deleteHostel };
