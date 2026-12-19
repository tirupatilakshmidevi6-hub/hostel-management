// Payments of the logged-in owner's hostel. Every query filters by req.hostelId.
// Money is added only through receipts (see receiptController.js).
const pool = require('../config/db');
const { isEmpty, readMonth, HttpError } = require('../utils/helpers');
const { receiptsJson, toReceiptList } = require('./receiptController');

const STATUSES = ['pending', 'partial', 'paid'];

// GET /api/payments?month=YYYY-MM&status=
// Each payment includes its receipts (valid and cancelled), so the app can show them and
// search by receipt number.
async function getPayments(req, res) {
  const month = readMonth(req.query.month);
  const status = req.query.status;
  if (!isEmpty(status) && status !== 'all' && !STATUSES.includes(status)) {
    throw new HttpError(400, 'Status must be all, paid, partial or pending.', 'INVALID_STATUS');
  }

  const params = [req.hostelId, month];
  let statusFilter = '';
  if (!isEmpty(status) && status !== 'all') {
    params.push(status);
    statusFilter = `AND p.status = $${params.length}`;
  }

  const payments = await pool.query(
    `SELECT p.*, r.name AS resident_name, r.phone, rm.room_no, ${receiptsJson('p')} AS receipts
       FROM payments p
       JOIN residents r ON r.id = p.resident_id
       LEFT JOIN rooms rm ON rm.id = r.room_id
      WHERE p.hostel_id = $1 AND p.month = $2 ${statusFilter}
      ORDER BY r.name`,
    params
  );

  // Totals for the whole month (not affected by the status filter)
  const totals = await pool.query(
    `SELECT COALESCE(SUM(amount_due), 0)  AS total_due,
            COALESCE(SUM(amount_paid), 0) AS total_collected
       FROM payments WHERE hostel_id = $1 AND month = $2`,
    [req.hostelId, month]
  );
  const totalDue = Number(totals.rows[0].total_due);
  const totalCollected = Number(totals.rows[0].total_collected);

  res.json({
    month,
    totals: {
      total_due: totalDue,
      total_collected: totalCollected,
      total_pending: totalDue - totalCollected,
    },
    payments: payments.rows.map((p) => ({
      ...p,
      amount_due: Number(p.amount_due),
      amount_paid: Number(p.amount_paid),
      receipts: toReceiptList(p.receipts),
    })),
  });
}

// POST /api/payments/generate  (body: { month })
// Creates a rent entry for every active resident of this hostel who joined on/before that month.
// Residents who already have an entry for the month are skipped.
async function generateRent(req, res) {
  const { month } = req.body || {};
  if (isEmpty(month)) throw new HttpError(400, 'Month is required.', 'MONTH_REQUIRED');
  readMonth(month);

  const result = await pool.query(
    `INSERT INTO payments (hostel_id, resident_id, month, amount_due, amount_paid, status)
     SELECT r.hostel_id, r.id, $1::text, r.monthly_rent, 0, 'pending'
       FROM residents r
      WHERE r.hostel_id = $2
        AND r.status = 'active'
        AND TO_CHAR(r.join_date, 'YYYY-MM') <= $1::text
     ON CONFLICT (resident_id, month) DO NOTHING`,
    [month, req.hostelId]
  );

  const created = result.rowCount;
  res.status(201).json({
    message: created > 0
      ? `Rent generated for ${created} resident(s).`
      : 'No new entries. Rent is already generated for all active residents this month.',
    created,
  });
}

module.exports = { getPayments, generateRent };
