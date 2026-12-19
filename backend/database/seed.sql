-- Hostel Management App - seed (PostgreSQL / Supabase)
-- Run this AFTER schema.sql.
--
-- No users are created here. Owners sign up from the app.
-- This file only adds a function that inserts the default hostel rules.
-- The backend calls it automatically when an owner creates their hostel:
--   SELECT add_default_rules(<hostel_id>);

CREATE OR REPLACE FUNCTION public.add_default_rules(p_hostel_id INT)
RETURNS VOID
LANGUAGE sql
SET search_path = ''
AS $$
  INSERT INTO public.rules (hostel_id, title, description) VALUES
    (p_hostel_id, 'In-time 10:30 PM',
     'All residents must be inside the hostel by 10:30 PM. Inform the owner in advance if you will be late.'),
    (p_hostel_id, 'Visitors',
     'Visitors are allowed only in the common area and only till 8:00 PM. Visitors are not allowed inside rooms.'),
    (p_hostel_id, 'Rent due date',
     'Monthly rent must be paid before the 5th of every month.'),
    (p_hostel_id, 'Notice period',
     'Residents must give 30 days notice before leaving the hostel.'),
    (p_hostel_id, 'Deposit refund',
     'The deposit is refunded at the time of leaving, after deducting any pending dues.')
  ON CONFLICT (hostel_id, title) DO NOTHING;
$$;

-- Only the backend may call this function (not the public Supabase API)
REVOKE EXECUTE ON FUNCTION public.add_default_rules(INT) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE EXECUTE ON FUNCTION public.add_default_rules(INT) FROM anon, authenticated;
  END IF;
END $$;
