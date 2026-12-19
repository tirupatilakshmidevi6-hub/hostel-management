-- =====================================================================
-- !!!!!!!!!!!!!!!!!!!!!!!!!!!!!  WARNING  !!!!!!!!!!!!!!!!!!!!!!!!!!!!!
-- =====================================================================
-- This DELETES EVERYTHING in the hostel of the owner below:
--   ALL receipts, ALL payments (rent entries), ALL residents and ALL rooms
--   - not only the demo data. Real data in that hostel is deleted too.
-- It also resets the receipt counter to 0 (numbers start again at <prefix>-0001).
-- It does NOT delete the owner account, the hostel itself or the hostel rules.
-- There is NO undo.
-- =====================================================================
-- How to use:
--   1. Change v_email below to the owner's login email.
--   2. Supabase -> SQL Editor -> New query -> paste this whole file -> Run.
-- =====================================================================

DO $$
DECLARE
  v_email     TEXT := 'owner@example.com';        -- <<< CHANGE THIS to the owner's email

  v_owner     UUID;
  v_hostel    INT;
  v_name      TEXT;
  v_receipts  INT;
  v_payments  INT;
  v_residents INT;
  v_rooms     INT;
BEGIN
  SELECT id INTO v_owner FROM profiles WHERE lower(email) = lower(trim(v_email));
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'No account found with email "%". Change v_email at the top of clear_demo_data.sql.', v_email;
  END IF;

  SELECT id, name INTO v_hostel, v_name FROM hostels WHERE owner_id = v_owner;
  IF v_hostel IS NULL THEN
    RAISE EXCEPTION 'The account "%" has no hostel. Nothing to delete.', v_email;
  END IF;

  -- Children first: receipts -> payments -> residents -> rooms
  DELETE FROM payment_receipts WHERE hostel_id = v_hostel;
  GET DIAGNOSTICS v_receipts = ROW_COUNT;
  DELETE FROM payments WHERE hostel_id = v_hostel;
  GET DIAGNOSTICS v_payments = ROW_COUNT;
  DELETE FROM residents WHERE hostel_id = v_hostel;
  GET DIAGNOSTICS v_residents = ROW_COUNT;
  DELETE FROM rooms WHERE hostel_id = v_hostel;
  GET DIAGNOSTICS v_rooms = ROW_COUNT;

  UPDATE hostels SET receipt_counter = 0 WHERE id = v_hostel;

  RAISE NOTICE 'Hostel "%": deleted % receipts, % payments, % residents and % rooms. Receipt counter reset to 0.',
    v_name, v_receipts, v_payments, v_residents, v_rooms;
END $$;
