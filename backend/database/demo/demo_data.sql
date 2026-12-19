-- =====================================================================
-- DEMO DATA for one owner's hostel
-- =====================================================================
-- How to use:
--   1. Change v_email below to the owner's login email.
--      The owner must be approved and must have created their hostel in the app.
--   2. Supabase -> SQL Editor -> New query -> paste this whole file -> Run.
--
-- What it adds (only to THAT owner's hostel):
--   * 10 rooms on floors 1-3 (101-104, 201-203, 301-303), 1/2/3/4 sharing, ₹6,000-₹12,000 per bed
--     - full rooms, half-filled rooms (103, 302) and 2 completely empty rooms (203, 303)
--   * 22 active residents (2 joined this month) + 2 residents who left
--   * Rent for the last 3 months: mostly paid (cash / UPI / bank), a few partial, a few pending
--   * Rent for this month: about 40% paid, 20% partial, 40% pending
--   * A receipt for every amount received (some partial payments in 2 parts),
--     numbered <prefix>-0001, <prefix>-0002, ... and 1 cancelled receipt
--
-- Running it twice: rooms are not duplicated (ON CONFLICT DO NOTHING). If the hostel already
-- has residents, residents / rent / receipts are NOT added again (a notice tells you).
-- To start over, run clear_demo_data.sql first (it deletes ALL rooms, residents and payments
-- of the hostel).
-- =====================================================================

DO $$
DECLARE
  v_email   TEXT := 'owner@example.com';          -- <<< CHANGE THIS to the owner's email

  v_owner   UUID;
  v_hostel  INT;
  v_name    TEXT;
  v_prefix  TEXT;
  v_counter INT;
  v_today   DATE := current_date;
  v_start   DATE := date_trunc('month', current_date)::date;   -- 1st of this month

  rec       RECORD;
  v_room    INT;
  v_rent    NUMERIC(10,2);
  v_join    DATE;
  v_leave   DATE;
  v_res     INT;
  v_pay     INT;
  v_first_pay INT;
  m         INT;
  k         INT := 0;          -- running number of rent entries (decides paid / partial / pending)
  v_month   TEXT;
  v_mstart  DATE;
  v_plan    TEXT;
  v_tmp     INT := 0;          -- temporary receipt numbers, renumbered at the end
  v_receipts INT;
  v_residents INT;
BEGIN
  -- ---------- Find the owner and their hostel ----------
  SELECT id INTO v_owner FROM profiles WHERE lower(email) = lower(trim(v_email));
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'No account found with email "%". Change v_email at the top of demo_data.sql.', v_email;
  END IF;

  SELECT id, name, receipt_prefix, receipt_counter
    INTO v_hostel, v_name, v_prefix, v_counter
    FROM hostels WHERE owner_id = v_owner;
  IF v_hostel IS NULL THEN
    RAISE EXCEPTION 'The account "%" has no hostel yet. Log in as this owner and create the hostel first.', v_email;
  END IF;

  -- Default receipt prefix = first letter of every word of the hostel name (same as the app)
  IF v_prefix IS NULL OR trim(v_prefix) = '' THEN
    v_prefix := COALESCE(NULLIF(left(upper(array_to_string(ARRAY(
                  SELECT left(regexp_replace(w, '[^A-Za-z0-9]', '', 'g'), 1)
                    FROM regexp_split_to_table(trim(v_name), '\s+') AS w), '')), 10), ''), 'RCPT');
  END IF;

  -- ---------- Rooms ----------
  INSERT INTO rooms (hostel_id, room_no, floor, capacity, rent_per_bed) VALUES
    (v_hostel, '101', 1, 1, 12000),
    (v_hostel, '102', 1, 2,  9500),
    (v_hostel, '103', 1, 3,  8000),
    (v_hostel, '104', 1, 4,  6500),
    (v_hostel, '201', 2, 3,  8500),
    (v_hostel, '202', 2, 4,  7000),
    (v_hostel, '203', 2, 1, 11000),
    (v_hostel, '301', 3, 4,  6000),
    (v_hostel, '302', 3, 4,  6000),
    (v_hostel, '303', 3, 2,  9000)
  ON CONFLICT (hostel_id, room_no) DO NOTHING;

  -- ---------- Stop here if the hostel already has residents ----------
  SELECT COUNT(*) INTO v_residents FROM residents WHERE hostel_id = v_hostel;
  IF v_residents > 0 THEN
    RAISE NOTICE 'Hostel "%" already has % resident(s). Rooms checked; residents, rent and receipts were NOT added again. Run clear_demo_data.sql first to load the demo again.', v_name, v_residents;
    RETURN;
  END IF;

  -- ---------- Residents, rent and receipts ----------
  -- days_ago: join date = today - days_ago.  NULL = 1st of this month.
  -- left_days_ago: only for residents who left.
  FOR rec IN
    SELECT * FROM (VALUES
      ( 1, 'Lakshmi Prasanna',  '9848012345', '101', 175, 24000, 'active', NULL::int),
      ( 2, 'Divya Reddy',       '9866123456', '102', 168, 19000, 'active', NULL),
      ( 3, 'Sravani Naidu',     '8008234567', '102', 150,     0, 'active', NULL),
      ( 4, 'Keerthana Rao',     '9949345678', '103', 142, 16000, 'active', NULL),
      ( 5, 'Anusha Varma',      '7032456789', '103',  60,  8000, 'active', NULL),
      ( 6, 'Bhavya Sree',       '9177567890', '104', 160, 13000, 'active', NULL),
      ( 7, 'Harika Chowdary',   '8885678901', '104', 133,     0, 'active', NULL),
      ( 8, 'Swathi Kumari',     '6301789012', '104', 120,  6500, 'active', NULL),
      ( 9, 'Pavani Reddy',      '9000890123', '104',  95, 13000, 'active', NULL),
      (10, 'Sindhu Priya',      '9391901234', '201', 158, 17000, 'active', NULL),
      (11, 'Meghana Rao',       '7989012345', '201', 110,     0, 'active', NULL),
      (12, 'Tejaswini Goud',    '8121123456', '201',   0,  8500, 'active', NULL),
      (13, 'Mounika Yadav',     '9701234567', '202', 172, 14000, 'active', NULL),
      (14, 'Sahithi Varma',     '9550345678', '202', 128,  7000, 'active', NULL),
      (15, 'Navya Sri',         '8297456789', '202',  88,     0, 'active', NULL),
      (16, 'Akhila Reddy',      '6281567890', '202',  45, 14000, 'active', NULL),
      (17, 'Ramya Krishna',     '9989678901', '301', 165, 12000, 'active', NULL),
      (18, 'Deepika Naidu',     '7416789012', '301', 138,  6000, 'active', NULL),
      (19, 'Gayathri Devi',     '9603890123', '301',  75,     0, 'active', NULL),
      (20, 'Kavya Sree',        '8686901234', '301', NULL, 6000, 'active', NULL),
      (21, 'Priyanka Raju',     '9441012345', '302', 145, 12000, 'active', NULL),
      (22, 'Haritha Reddy',     '7702123456', '302',  52,     0, 'active', NULL),
      -- Moved out (their old rooms 203 / 303 are now empty)
      (23, 'Sowmya Rao',        '9908234567', '203', 178, 11000, 'left',   40),
      (24, 'Jyothi Lakshmi',    '8019345678', '303', 170,  9000, 'left',   70)
    ) AS t(n, name, phone, room_no, days_ago, deposit, status, left_days_ago)
    ORDER BY n
  LOOP
    SELECT id, rent_per_bed INTO v_room, v_rent
      FROM rooms WHERE hostel_id = v_hostel AND room_no = rec.room_no;

    v_join  := CASE WHEN rec.days_ago IS NULL THEN v_start ELSE v_today - rec.days_ago END;
    v_leave := CASE WHEN rec.left_days_ago IS NULL THEN NULL ELSE v_today - rec.left_days_ago END;

    INSERT INTO residents (hostel_id, name, phone, email, emergency_contact, room_id, join_date,
                           monthly_rent, deposit, status, leave_date)
    VALUES (v_hostel, rec.name, rec.phone, NULL, NULL, v_room, v_join,
            v_rent, rec.deposit, rec.status, v_leave)
    RETURNING id INTO v_res;

    -- Rent: 3, 2, 1 months ago and this month (m = 0)
    FOR m IN REVERSE 3..0 LOOP
      v_mstart := (v_start - make_interval(months => m))::date;
      v_month  := to_char(v_mstart, 'YYYY-MM');
      CONTINUE WHEN to_char(v_join, 'YYYY-MM') > v_month;                       -- not joined yet
      CONTINUE WHEN v_leave IS NOT NULL AND to_char(v_leave, 'YYYY-MM') < v_month; -- already left
      CONTINUE WHEN m = 0 AND rec.status <> 'active';

      INSERT INTO payments (hostel_id, resident_id, month, amount_due, amount_paid, status)
      VALUES (v_hostel, v_res, v_month, v_rent, 0, 'pending')
      ON CONFLICT (resident_id, month) DO NOTHING
      RETURNING id INTO v_pay;
      CONTINUE WHEN v_pay IS NULL;
      k := k + 1;
      IF v_first_pay IS NULL AND m = 2 THEN v_first_pay := v_pay; END IF;

      -- Plan for this entry
      IF m > 0 THEN
        v_plan := CASE WHEN k % 10 = 9 THEN 'pending'
                       WHEN k % 10 IN (4, 8) THEN 'partial'
                       ELSE 'paid' END;
      ELSE
        v_plan := CASE WHEN rec.n % 5 IN (1, 2) THEN 'paid'
                       WHEN rec.n % 5 = 3 THEN 'partial'
                       ELSE 'pending' END;
      END IF;

      IF v_plan = 'paid' THEN
        v_tmp := v_tmp + 1;
        INSERT INTO payment_receipts (hostel_id, payment_id, resident_id, receipt_no, amount, paid_date,
                                      mode, reference, created_at)
        VALUES (v_hostel, v_pay, v_res, 'DEMO-TMP-' || v_tmp, v_rent,
                GREATEST(LEAST(v_mstart + (1 + k % 7), v_today), v_join),
                (ARRAY['cash','upi','bank'])[1 + k % 3],
                CASE k % 3 WHEN 1 THEN '4' || lpad(((k * 7919) % 100000000)::text, 11, '0')
                           WHEN 2 THEN 'NEFT' || lpad(((k * 4271) % 1000000)::text, 8, '0')
                           ELSE NULL END,
                GREATEST(LEAST(v_mstart + (1 + k % 7), v_today), v_join) + interval '10 hours' + make_interval(mins => k));
      ELSIF v_plan = 'partial' THEN
        IF k % 2 = 0 THEN
          -- Paid in 2 parts
          v_tmp := v_tmp + 1;
          INSERT INTO payment_receipts (hostel_id, payment_id, resident_id, receipt_no, amount, paid_date, mode, reference, note, created_at)
          VALUES (v_hostel, v_pay, v_res, 'DEMO-TMP-' || v_tmp, round(v_rent * 0.3),
                  GREATEST(LEAST(v_mstart + 2, v_today), v_join), 'cash', NULL, 'First part',
                  GREATEST(LEAST(v_mstart + 2, v_today), v_join) + interval '9 hours' + make_interval(mins => k));
          v_tmp := v_tmp + 1;
          INSERT INTO payment_receipts (hostel_id, payment_id, resident_id, receipt_no, amount, paid_date, mode, reference, note, created_at)
          VALUES (v_hostel, v_pay, v_res, 'DEMO-TMP-' || v_tmp, round(v_rent * 0.2),
                  GREATEST(LEAST(v_mstart + 12, v_today), v_join), 'upi',
                  '4' || lpad(((k * 3571) % 100000000)::text, 11, '0'), 'Second part',
                  GREATEST(LEAST(v_mstart + 12, v_today), v_join) + interval '18 hours' + make_interval(mins => k));
        ELSE
          v_tmp := v_tmp + 1;
          INSERT INTO payment_receipts (hostel_id, payment_id, resident_id, receipt_no, amount, paid_date, mode, reference, note, created_at)
          VALUES (v_hostel, v_pay, v_res, 'DEMO-TMP-' || v_tmp, round(v_rent * 0.5),
                  GREATEST(LEAST(v_mstart + 4, v_today), v_join), 'upi',
                  '4' || lpad(((k * 6151) % 100000000)::text, 11, '0'), 'Rest next week',
                  GREATEST(LEAST(v_mstart + 4, v_today), v_join) + interval '11 hours' + make_interval(mins => k));
        END IF;
      END IF;
    END LOOP;
  END LOOP;

  -- One cancelled receipt (entered by mistake), on a rent entry from 2 months ago
  IF v_first_pay IS NOT NULL THEN
    v_tmp := v_tmp + 1;
    INSERT INTO payment_receipts (hostel_id, payment_id, resident_id, receipt_no, amount, paid_date, mode,
                                  note, status, cancel_reason, created_at)
    SELECT v_hostel, p.id, p.resident_id, 'DEMO-TMP-' || v_tmp, 500,
           to_date(p.month, 'YYYY-MM') + 6, 'cash', NULL, 'cancelled', 'Entered twice by mistake',
           to_date(p.month, 'YYYY-MM') + 6 + interval '12 hours'
      FROM payments p WHERE p.id = v_first_pay;
  END IF;

  -- ---------- Real receipt numbers, in date order: PREFIX-0001, PREFIX-0002, ... ----------
  WITH ordered AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY paid_date, created_at, id) AS n
      FROM payment_receipts
     WHERE hostel_id = v_hostel AND receipt_no LIKE 'DEMO-TMP-%'
  )
  UPDATE payment_receipts pr
     SET receipt_no = v_prefix || '-' || CASE WHEN v_counter + o.n < 10000
                                              THEN lpad((v_counter + o.n)::text, 4, '0')
                                              ELSE (v_counter + o.n)::text END
    FROM ordered o
   WHERE pr.id = o.id;
  GET DIAGNOSTICS v_receipts = ROW_COUNT;

  UPDATE hostels
     SET receipt_prefix = v_prefix,
         receipt_counter = v_counter + v_receipts
   WHERE id = v_hostel;

  -- ---------- Payment totals from the VALID receipts (same rule as the app) ----------
  UPDATE payments p
     SET amount_paid = s.total,
         status = CASE WHEN s.total <= 0 THEN 'pending'
                       WHEN s.total >= p.amount_due THEN 'paid'
                       ELSE 'partial' END,
         paid_date = s.last_date,
         mode = s.last_mode
    FROM (
      SELECT p2.id,
             COALESCE((SELECT SUM(x.amount) FROM payment_receipts x
                        WHERE x.payment_id = p2.id AND x.status = 'valid'), 0) AS total,
             (SELECT x.paid_date FROM payment_receipts x
               WHERE x.payment_id = p2.id AND x.status = 'valid'
               ORDER BY x.paid_date DESC, x.id DESC LIMIT 1) AS last_date,
             (SELECT x.mode FROM payment_receipts x
               WHERE x.payment_id = p2.id AND x.status = 'valid'
               ORDER BY x.paid_date DESC, x.id DESC LIMIT 1) AS last_mode
        FROM payments p2
       WHERE p2.hostel_id = v_hostel
    ) s
   WHERE p.id = s.id;

  RAISE NOTICE 'Demo data added to "%": 10 rooms, 24 residents (22 active), % rent entries, % receipts (%-%  to %-%).',
    v_name, k, v_receipts, v_prefix, lpad((v_counter + 1)::text, 4, '0'), v_prefix, lpad((v_counter + v_receipts)::text, 4, '0');
END $$;
