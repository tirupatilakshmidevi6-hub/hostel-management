const pool = require('../config/db');
const { readMonth } = require('../utils/helpers');

// GET /api/dashboard?month=YYYY-MM  (only this hostel: req.hostelId)
// Everything the dashboard shows, in ONE SQL query:
//   collection      money for the selected month
//   occupancy       beds now
//   rent_due        up to 5 residents who still owe for the month (largest balance first) + count
//   recent_payments last 5 receipts for the month's rent (valid only)
//   vacant_rooms    rooms with empty beds
//   last_6_months   due vs collected, the selected month and the 5 before it
const DASHBOARD_SQL = `
WITH
pay AS (
  SELECT p.*, GREATEST(p.amount_due - p.amount_paid, 0) AS balance
    FROM payments p
   WHERE p.hostel_id = $1 AND p.month = $2
),
collection AS (
  SELECT COUNT(*)                                          AS entries,
         COALESCE(SUM(amount_due), 0)                      AS total_due,
         COALESCE(SUM(amount_paid), 0)                     AS collected,
         COALESCE(SUM(balance), 0)                         AS balance,
         COUNT(*) FILTER (WHERE status <> 'paid')          AS due_count
    FROM pay
),
beds AS (
  SELECT COALESCE(SUM(capacity), 0) AS total_beds FROM rooms WHERE hostel_id = $1
),
occupants AS (
  SELECT COUNT(*) FILTER (WHERE room_id IS NOT NULL) AS filled_beds,
         COUNT(*)                                   AS active_residents
    FROM residents
   WHERE hostel_id = $1 AND status = 'active'
),
rent_due AS (
  SELECT pay.id AS payment_id, pay.resident_id, r.name, r.phone, rm.room_no,
         pay.amount_due, pay.amount_paid, pay.balance, pay.status
    FROM pay
    JOIN residents r ON r.id = pay.resident_id
    LEFT JOIN rooms rm ON rm.id = r.room_id
   WHERE pay.status <> 'paid'
   ORDER BY pay.balance DESC, r.name
   LIMIT 5
),
recent AS (
  SELECT pr.id, pr.receipt_no, pr.amount, pr.mode, pr.paid_date, pr.payment_id,
         pr.resident_id, r.name, rm.room_no
    FROM payment_receipts pr
    JOIN pay ON pay.id = pr.payment_id
    JOIN residents r ON r.id = pr.resident_id
    LEFT JOIN rooms rm ON rm.id = r.room_id
   WHERE pr.status = 'valid'
   ORDER BY pr.created_at DESC, pr.id DESC
   LIMIT 5
),
vacant_list AS (
  SELECT rm.id, rm.room_no, rm.capacity - COUNT(r.id) AS vacant
    FROM rooms rm
    LEFT JOIN residents r ON r.room_id = rm.id AND r.status = 'active'
   WHERE rm.hostel_id = $1
   GROUP BY rm.id, rm.room_no, rm.capacity
  HAVING rm.capacity - COUNT(r.id) > 0
),
months AS (
  SELECT to_char(d, 'YYYY-MM') AS month
    FROM generate_series(to_date($2::text, 'YYYY-MM') - interval '5 months',
                         to_date($2::text, 'YYYY-MM'),
                         interval '1 month') AS d
),
history AS (
  SELECT m.month,
         COALESCE(SUM(p.amount_due), 0)  AS due,
         COALESCE(SUM(p.amount_paid), 0) AS collected
    FROM months m
    LEFT JOIN payments p ON p.hostel_id = $1 AND p.month = m.month
   GROUP BY m.month
)
SELECT json_build_object(
  'collection', (SELECT row_to_json(collection) FROM collection),
  'beds',       (SELECT total_beds FROM beds),
  'occupants',  (SELECT row_to_json(occupants) FROM occupants),
  'rent_due',        COALESCE((SELECT json_agg(rent_due) FROM rent_due), '[]'::json),
  'recent_payments', COALESCE((SELECT json_agg(recent) FROM recent), '[]'::json),
  'vacant_rooms',    COALESCE((SELECT json_agg(vacant_list ORDER BY vacant_list.room_no) FROM vacant_list), '[]'::json),
  'last_6_months',   COALESCE((SELECT json_agg(history ORDER BY history.month) FROM history), '[]'::json)
) AS data`;

const num = (v) => Number(v || 0);

async function getDashboard(req, res) {
  const month = readMonth(req.query.month);
  const result = await pool.query(DASHBOARD_SQL, [req.hostelId, month]);
  const raw = result.rows[0].data;
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;

  const c = data.collection;
  const totalDue = num(c.total_due);
  const collected = num(c.collected);
  const totalBeds = num(data.beds);
  const filledBeds = num(data.occupants.filled_beds);

  res.json({
    month,
    collection: {
      generated: num(c.entries) > 0,
      total_due: totalDue,
      collected,
      balance: num(c.balance),
      due_count: num(c.due_count),
      percent: totalDue > 0 ? Math.round((collected / totalDue) * 100) : 0,
    },
    occupancy: {
      total_beds: totalBeds,
      filled_beds: filledBeds,
      vacant_beds: Math.max(totalBeds - filledBeds, 0),
      active_residents: num(data.occupants.active_residents),
      percent: totalBeds > 0 ? Math.round((filledBeds / totalBeds) * 100) : 0,
    },
    rent_due: data.rent_due.map((p) => ({
      ...p,
      amount_due: num(p.amount_due),
      amount_paid: num(p.amount_paid),
      balance: num(p.balance),
    })),
    rent_due_count: num(c.due_count),
    recent_payments: data.recent_payments.map((p) => ({ ...p, amount: num(p.amount) })),
    vacant_rooms: data.vacant_rooms.map((r) => ({ ...r, vacant: num(r.vacant) })),
    last_6_months: data.last_6_months.map((m) => ({
      month: m.month,
      due: num(m.due),
      collected: num(m.collected),
    })),
  });
}

module.exports = { getDashboard };
