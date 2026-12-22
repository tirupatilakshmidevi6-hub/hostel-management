// GET /api/cron/daily - run once a day by Vercel Cron (backend/vercel.json, 03:30 UTC = 9:00 AM India).
// Protected with "Authorization: Bearer <CRON_SECRET>" (Vercel Cron sends this automatically
// when the CRON_SECRET environment variable is set in the project).
//
// Uses today's date in India (Asia/Kolkata) and, for every hostel, creates:
//   RENT_NOT_GENERATED - on the 1st, if the hostel has active residents but no rent for this month yet
//   RENT_DUE_REMINDER  - on the hostel's rent_due_day and 3 days later, if anyone still has a balance
// Each notification has a key (month or date), so running the job twice the same day creates
// nothing new and sends no second push.
// ?date=YYYY-MM-DD runs the job as if it were that day (for testing; still needs the secret).
const crypto = require('crypto');
const pool = require('../config/db');
const { isEmpty, isDate, HttpError } = require('../utils/helpers');
const { notify } = require('../utils/notify');

function checkSecret(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(500, 'CRON_SECRET is not set on the server.', 'CRON_NOT_CONFIGURED');
  const given = Buffer.from(req.headers.authorization || '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    throw new HttpError(401, 'Not allowed.', 'NOT_LOGGED_IN');
  }
}

// Today in India as 'YYYY-MM-DD'
const indiaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

// '2026-12-05' + n days
function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const round2 = (n) => Math.round(Number(n) * 100) / 100;

async function daily(req, res) {
  checkSecret(req);
  const today = isEmpty(req.query.date) ? indiaToday() : String(req.query.date);
  if (!isDate(today)) throw new HttpError(400, 'Date must be YYYY-MM-DD.', 'INVALID_DATE');

  let created = 0;
  const month = today.slice(0, 7);

  // 1st of the month: rent not generated yet
  if (today.endsWith('-01')) {
    const hostels = await pool.query(
      `SELECT h.id, h.owner_id
         FROM hostels h
        WHERE EXISTS (SELECT 1 FROM residents r WHERE r.hostel_id = h.id AND r.status = 'active')
          AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.hostel_id = h.id AND p.month = $1)`,
      [month]
    );
    for (const h of hostels.rows) {
      const row = await notify({
        userId: h.owner_id,
        hostelId: h.id,
        type: 'RENT_NOT_GENERATED',
        params: { key: month, month },
        link: `/payments?month=${month}`,
      });
      if (row) created += 1;
    }
  }

  // Rent due day (today) and 3 days after it (the due day was 3 days ago)
  for (const dueDate of [today, addDays(today, -3)]) {
    const dueDay = Number(dueDate.slice(8, 10));
    if (dueDay > 28) continue; // rent_due_day is 1..28
    const dueMonth = dueDate.slice(0, 7);
    const hostels = await pool.query(
      `SELECT h.id, h.owner_id,
              COUNT(p.id)                       AS count,
              SUM(p.amount_due - p.amount_paid) AS amount
         FROM hostels h
         JOIN payments p ON p.hostel_id = h.id AND p.month = $1 AND p.amount_due > p.amount_paid
        WHERE h.rent_due_day = $2
        GROUP BY h.id, h.owner_id`,
      [dueMonth, dueDay]
    );
    for (const h of hostels.rows) {
      const row = await notify({
        userId: h.owner_id,
        hostelId: h.id,
        type: 'RENT_DUE_REMINDER',
        params: { key: today, month: dueMonth, count: Number(h.count), amount: round2(h.amount) },
        link: `/payments?month=${dueMonth}&status=due`,
      });
      if (row) created += 1;
    }
  }

  res.json({ message: 'Daily job done.', date: today, created });
}

module.exports = { daily };
