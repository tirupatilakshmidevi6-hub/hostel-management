-- Migration 003: receipts (receipt book)
-- Run once in the Supabase SQL Editor on a database created with an older schema.sql.
-- Safe to run more than once.
--
-- 1. hostels.receipt_prefix (e.g. "Sri Vyuha Womens PG" -> "SVWP") and hostels.receipt_counter
-- 2. New table payment_receipts (one row per amount received)
-- 3. Moves existing money into receipts: every payment with amount_paid > 0 gets ONE receipt
--    with the next receipt number of its hostel (SVWP-0001, SVWP-0002, ...)

BEGIN;

-- ---------- 1. Hostel receipt settings ----------
ALTER TABLE hostels ADD COLUMN IF NOT EXISTS receipt_prefix VARCHAR(10);
ALTER TABLE hostels ADD COLUMN IF NOT EXISTS receipt_counter INT NOT NULL DEFAULT 0;

-- Default prefix = first letter (or digit) of every word of the hostel name, in capitals (max 10)
UPDATE hostels h
   SET receipt_prefix = COALESCE(
         NULLIF(
           left(upper(array_to_string(ARRAY(
             SELECT left(regexp_replace(w, '[^A-Za-z0-9]', '', 'g'), 1)
               FROM regexp_split_to_table(trim(h.name), '\s+') AS w
           ), '')), 10),
           ''),
         'RCPT')
 WHERE h.receipt_prefix IS NULL OR trim(h.receipt_prefix) = '';

-- ---------- 2. Receipts table ----------
CREATE TABLE IF NOT EXISTS payment_receipts (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hostel_id INT NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  payment_id INT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  resident_id INT NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
  receipt_no VARCHAR(30) NOT NULL,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  paid_date DATE NOT NULL,
  mode VARCHAR(10) NOT NULL CHECK (mode IN ('cash','upi','bank')),
  reference VARCHAR(50),
  note VARCHAR(255),
  status VARCHAR(10) NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','cancelled')),
  cancel_reason VARCHAR(255),
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (hostel_id, receipt_no)
);

CREATE INDEX IF NOT EXISTS idx_receipts_payment ON payment_receipts (payment_id);
CREATE INDEX IF NOT EXISTS idx_receipts_hostel_created ON payment_receipts (hostel_id, created_at DESC);

-- Same as the other tables: RLS on, no policies (only the backend can read/write)
ALTER TABLE payment_receipts ENABLE ROW LEVEL SECURITY;

-- ---------- 3. Existing payments -> one receipt each ----------
-- Only payments that do not have a receipt yet (so running this again adds nothing).
WITH todo AS (
  SELECT p.id, p.hostel_id, p.resident_id, p.amount_paid,
         COALESCE(p.paid_date, CURRENT_DATE) AS paid_date,
         COALESCE(p.mode, 'cash')           AS mode,
         left(p.note, 255)                  AS note,
         h.receipt_prefix,
         h.receipt_counter + ROW_NUMBER() OVER (
           PARTITION BY p.hostel_id ORDER BY COALESCE(p.paid_date, CURRENT_DATE), p.id
         ) AS n
    FROM payments p
    JOIN hostels h ON h.id = p.hostel_id
   WHERE p.amount_paid > 0
     AND NOT EXISTS (SELECT 1 FROM payment_receipts pr WHERE pr.payment_id = p.id)
)
INSERT INTO payment_receipts (hostel_id, payment_id, resident_id, receipt_no, amount, paid_date, mode, note)
SELECT hostel_id, id, resident_id,
       receipt_prefix || '-' || CASE WHEN n < 10000 THEN lpad(n::text, 4, '0') ELSE n::text END,
       amount_paid, paid_date, mode, note
  FROM todo;

-- Counter = highest number used with the hostel's prefix (never lowered)
UPDATE hostels h
   SET receipt_counter = GREATEST(h.receipt_counter, COALESCE((
         SELECT MAX(substring(pr.receipt_no FROM '-(\d+)$')::int)
           FROM payment_receipts pr
          WHERE pr.hostel_id = h.id
            AND pr.receipt_no LIKE h.receipt_prefix || '-%'
            AND pr.receipt_no ~ '-\d+$'
       ), 0));

COMMIT;
