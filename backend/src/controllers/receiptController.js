// Receipts (receipt book). Every amount received is one receipt with a unique number per hostel.
// payments.amount_paid / status / paid_date / mode are always worked out from the VALID receipts.
// Every query filters by req.hostelId (owner: own hostel, superadmin: X-Hostel-Id).
const pool = require('../config/db');
const {
  isEmpty,
  isDate,
  isPositiveNumber,
  clean,
  assertValid,
  toId,
  withTransaction,
  defaultReceiptPrefix,
  formatReceiptNo,
  HttpError,
} = require('../utils/helpers');

const MODES = ['cash', 'upi', 'bank'];
const UNIQUE_VIOLATION = '23505';

const round2 = (n) => Math.round(Number(n) * 100) / 100;

const paymentNotFound = () => new HttpError(404, 'Payment entry not found.', 'PAYMENT_NOT_FOUND');
const receiptNotFound = () => new HttpError(404, 'Receipt not found.', 'RECEIPT_NOT_FOUND');
const receiptExists = (receiptNo) =>
  new HttpError(409, `Receipt number ${receiptNo} is already used.`, 'RECEIPT_NO_EXISTS', { receipt_no: receiptNo });

const toReceipt = (r) => ({ ...r, amount: Number(r.amount) });

// SQL for the receipts of one payment as a JSON array (alias = the payments table alias).
// Used by the payments list and the resident profile.
const receiptsJson = (alias) => `COALESCE((
    SELECT json_agg(json_build_object(
             'id', pr.id, 'receipt_no', pr.receipt_no, 'amount', pr.amount, 'paid_date', pr.paid_date,
             'mode', pr.mode, 'reference', pr.reference, 'note', pr.note, 'status', pr.status,
             'cancel_reason', pr.cancel_reason
           ) ORDER BY pr.paid_date, pr.id)
      FROM payment_receipts pr
     WHERE pr.payment_id = ${alias}.id
  ), '[]'::json)`;

// Receipts from json_agg -> numbers for amounts
const toReceiptList = (list) => {
  const rows = typeof list === 'string' ? JSON.parse(list) : list;
  return (Array.isArray(rows) ? rows : []).map((r) => ({ ...r, amount: Number(r.amount) }));
};

// Sets amount_paid, status, paid_date and mode of a payment from its valid receipts.
async function recalcPayment(db, paymentId) {
  const result = await db.query(
    `WITH s AS (
       SELECT COALESCE(SUM(amount), 0) AS total
         FROM payment_receipts WHERE payment_id = $1 AND status = 'valid'
     ),
     latest AS (
       SELECT paid_date, mode
         FROM payment_receipts WHERE payment_id = $1 AND status = 'valid'
        ORDER BY paid_date DESC, id DESC LIMIT 1
     )
     UPDATE payments p
        SET amount_paid = s.total,
            status = CASE WHEN s.total <= 0 THEN 'pending'
                          WHEN s.total >= p.amount_due THEN 'paid'
                          ELSE 'partial' END,
            paid_date = (SELECT paid_date FROM latest),
            mode = (SELECT mode FROM latest)
       FROM s
      WHERE p.id = $1
     RETURNING p.*`,
    [paymentId]
  );
  const p = result.rows[0];
  return { ...p, amount_due: Number(p.amount_due), amount_paid: Number(p.amount_paid) };
}

// Next free auto number: receipt_counter + 1, skipping numbers already used (typed by hand,
// cancelled, ...). Numbers are never reused.
async function nextAutoNumber(db, hostel) {
  const prefix = hostel.receipt_prefix || defaultReceiptPrefix(hostel.name);
  // Prefix only has A-Z / 0-9 (checked when saved), so it is safe inside LIKE
  const used = await db.query(
    'SELECT receipt_no FROM payment_receipts WHERE hostel_id = $1 AND receipt_no LIKE $2',
    [hostel.id, `${prefix}-%`]
  );
  const taken = new Set(used.rows.map((r) => r.receipt_no));
  let n = Number(hostel.receipt_counter) + 1;
  while (taken.has(formatReceiptNo(prefix, n))) n += 1;
  return { n, prefix, receipt_no: formatReceiptNo(prefix, n) };
}

// GET /api/receipts/next-number - suggested number for the next receipt
async function getNextNumber(req, res) {
  const hostel = await pool.query(
    'SELECT id, name, receipt_prefix, receipt_counter FROM hostels WHERE id = $1',
    [req.hostelId]
  );
  const next = await nextAutoNumber(pool, hostel.rows[0]);
  res.json({ receipt_no: next.receipt_no, prefix: next.prefix });
}

// GET /api/payments/:id/receipts - all receipts of one payment (valid and cancelled)
async function getPaymentReceipts(req, res) {
  const paymentId = toId(req.params.id);
  const payment = await pool.query('SELECT id FROM payments WHERE id = $1 AND hostel_id = $2', [
    paymentId,
    req.hostelId,
  ]);
  if (payment.rows.length === 0) throw paymentNotFound();

  const result = await pool.query(
    `SELECT id, payment_id, resident_id, receipt_no, amount, paid_date, mode, reference, note,
            status, cancel_reason, created_at
       FROM payment_receipts
      WHERE payment_id = $1 AND hostel_id = $2
      ORDER BY paid_date, id`,
    [paymentId, req.hostelId]
  );
  res.json(result.rows.map(toReceipt));
}

// POST /api/payments/:id/receipts
// body: { amount, paid_date, mode, reference, note, receipt_no }
// amount = money received NOW (not the total). It cannot be more than the balance.
async function addReceipt(req, res) {
  const paymentId = toId(req.params.id);
  const body = req.body || {};

  const errors = [];
  if (!isPositiveNumber(body.amount)) errors.push(['INVALID_AMOUNT', 'Amount must be greater than 0.']);
  if (isEmpty(body.paid_date)) errors.push(['PAID_DATE_REQUIRED', 'Paid date is required.']);
  else if (!isDate(body.paid_date)) errors.push(['INVALID_PAID_DATE', 'Paid date is not valid.']);
  if (!MODES.includes(body.mode)) errors.push(['INVALID_MODE', 'Mode must be cash, upi or bank.']);
  if (!isEmpty(body.reference) && String(body.reference).trim().length > 50) {
    errors.push(['REFERENCE_TOO_LONG', 'Reference is too long (max 50 characters).']);
  }
  if (!isEmpty(body.note) && String(body.note).trim().length > 255) {
    errors.push(['NOTE_TOO_LONG', 'Note is too long (max 255 characters).']);
  }
  if (!isEmpty(body.receipt_no) && String(body.receipt_no).trim().length > 30) {
    errors.push(['RECEIPT_NO_TOO_LONG', 'Receipt number is too long (max 30 characters).']);
  }
  assertValid(errors);

  const amount = round2(body.amount);
  const reference = body.mode === 'cash' ? null : clean(body.reference);
  const typedNo = isEmpty(body.receipt_no) ? null : String(body.receipt_no).trim().toUpperCase();

  const saved = await withTransaction(pool, async (client) => {
    // Lock the hostel row: two receipts at the same time never get the same number
    const hostelResult = await client.query(
      'SELECT id, name, receipt_prefix, receipt_counter FROM hostels WHERE id = $1 FOR UPDATE',
      [req.hostelId]
    );
    const hostel = hostelResult.rows[0];

    const paymentResult = await client.query(
      'SELECT * FROM payments WHERE id = $1 AND hostel_id = $2 FOR UPDATE',
      [paymentId, req.hostelId]
    );
    if (paymentResult.rows.length === 0) throw paymentNotFound();
    const payment = paymentResult.rows[0];

    const balance = round2(Number(payment.amount_due) - Number(payment.amount_paid));
    if (amount > balance) {
      throw new HttpError(
        400,
        `Amount cannot be more than the balance (${Math.max(balance, 0)}).`,
        'AMOUNT_MORE_THAN_BALANCE',
        { amount: Math.max(balance, 0) }
      );
    }

    const auto = await nextAutoNumber(client, hostel);
    const receiptNo = typedNo || auto.receipt_no;
    const usesAutoNumber = receiptNo === auto.receipt_no;
    if (!usesAutoNumber) {
      const exists = await client.query(
        'SELECT 1 FROM payment_receipts WHERE hostel_id = $1 AND receipt_no = $2',
        [hostel.id, receiptNo]
      );
      if (exists.rows.length > 0) throw receiptExists(receiptNo);
    }

    let inserted;
    try {
      inserted = await client.query(
        `INSERT INTO payment_receipts
           (hostel_id, payment_id, resident_id, receipt_no, amount, paid_date, mode, reference, note, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, payment_id, resident_id, receipt_no, amount, paid_date, mode, reference, note,
                   status, cancel_reason, created_at`,
        [
          hostel.id,
          payment.id,
          payment.resident_id,
          receiptNo,
          amount,
          body.paid_date,
          body.mode,
          reference,
          clean(body.note),
          req.user.id,
        ]
      );
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw receiptExists(receiptNo);
      throw err;
    }

    // Auto number used -> move the counter on. Also save the default prefix the first time.
    if (usesAutoNumber || !hostel.receipt_prefix) {
      await client.query(
        'UPDATE hostels SET receipt_counter = $1, receipt_prefix = $2 WHERE id = $3',
        [usesAutoNumber ? auto.n : hostel.receipt_counter, auto.prefix, hostel.id]
      );
    }

    const updated = await recalcPayment(client, payment.id);
    return { receipt: toReceipt(inserted.rows[0]), payment: updated };
  });

  res.status(201).json({
    message: `Receipt ${saved.receipt.receipt_no} saved.`,
    receipt: saved.receipt,
    payment: saved.payment,
  });
}

// GET /api/receipts/:id - one receipt with hostel, resident and payment details (for the receipt view)
async function getReceipt(req, res) {
  const id = toId(req.params.id);
  const result = await pool.query(
    `SELECT pr.id, pr.payment_id, pr.resident_id, pr.receipt_no, pr.amount, pr.paid_date, pr.mode,
            pr.reference, pr.note, pr.status, pr.cancel_reason, pr.created_at,
            p.month, p.amount_due, p.amount_paid AS month_paid,
            r.name AS resident_name, r.phone AS resident_phone, rm.room_no,
            h.name AS hostel_name, h.address AS hostel_address, h.city AS hostel_city, h.phone AS hostel_phone,
            -- paid for the month up to and including this receipt (as it was when it was given)
            (SELECT COALESCE(SUM(x.amount), 0)
               FROM payment_receipts x
              WHERE x.payment_id = pr.payment_id
                AND x.id <= pr.id
                AND (x.status = 'valid' OR x.id = pr.id)) AS paid_till_now
       FROM payment_receipts pr
       JOIN payments p ON p.id = pr.payment_id
       JOIN residents r ON r.id = pr.resident_id
       LEFT JOIN rooms rm ON rm.id = r.room_id
       JOIN hostels h ON h.id = pr.hostel_id
      WHERE pr.id = $1 AND pr.hostel_id = $2`,
    [id, req.hostelId]
  );
  if (result.rows.length === 0) throw receiptNotFound();
  const r = result.rows[0];
  const amountDue = Number(r.amount_due);
  const paidTillNow = Number(r.paid_till_now);

  res.json({
    receipt: {
      id: r.id,
      payment_id: r.payment_id,
      resident_id: r.resident_id,
      receipt_no: r.receipt_no,
      amount: Number(r.amount),
      paid_date: r.paid_date,
      mode: r.mode,
      reference: r.reference,
      note: r.note,
      status: r.status,
      cancel_reason: r.cancel_reason,
      created_at: r.created_at,
    },
    hostel: { name: r.hostel_name, address: r.hostel_address, city: r.hostel_city, phone: r.hostel_phone },
    resident: { id: r.resident_id, name: r.resident_name, phone: r.resident_phone, room_no: r.room_no },
    payment: {
      id: r.payment_id,
      month: r.month,
      amount_due: amountDue,
      amount_paid: Number(r.month_paid),
      paid_till_now: paidTillNow,
      balance: round2(Math.max(amountDue - paidTillNow, 0)),
    },
  });
}

// PATCH /api/receipts/:id/cancel  (body: { reason })
// Receipts are never deleted. A cancelled receipt no longer counts in the totals.
async function cancelReceipt(req, res) {
  const id = toId(req.params.id);
  const reason = clean((req.body || {}).reason);
  if (!reason) throw new HttpError(400, 'Please enter a reason.', 'CANCEL_REASON_REQUIRED');
  if (reason.length > 255) throw new HttpError(400, 'Reason is too long (max 255 characters).', 'CANCEL_REASON_TOO_LONG');

  const saved = await withTransaction(pool, async (client) => {
    const found = await client.query(
      'SELECT id, payment_id, receipt_no, status FROM payment_receipts WHERE id = $1 AND hostel_id = $2 FOR UPDATE',
      [id, req.hostelId]
    );
    if (found.rows.length === 0) throw receiptNotFound();
    const receipt = found.rows[0];
    if (receipt.status === 'cancelled') {
      throw new HttpError(409, 'This receipt is already cancelled.', 'RECEIPT_ALREADY_CANCELLED');
    }

    await client.query('SELECT id FROM payments WHERE id = $1 FOR UPDATE', [receipt.payment_id]);
    await client.query(
      "UPDATE payment_receipts SET status = 'cancelled', cancel_reason = $1 WHERE id = $2",
      [reason, id]
    );
    const payment = await recalcPayment(client, receipt.payment_id);
    return { receipt_no: receipt.receipt_no, payment };
  });

  res.json({ message: `Receipt ${saved.receipt_no} cancelled.`, payment: saved.payment });
}

module.exports = {
  getNextNumber,
  getPaymentReceipts,
  addReceipt,
  getReceipt,
  cancelReceipt,
  receiptsJson,
  toReceiptList,
};
