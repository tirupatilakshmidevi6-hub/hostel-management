-- Hostel Management App - full schema (PostgreSQL / Supabase)
-- Paste this into the Supabase SQL Editor and click Run. Then run seed.sql.
-- WARNING: this is a clean setup. It DROPS the old app tables and all their data.

-- ---------- Clean up old objects ----------
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.add_default_rules(INT);

DROP TABLE IF EXISTS payment_receipts CASCADE;
DROP TABLE IF EXISTS payments  CASCADE;
DROP TABLE IF EXISTS residents CASCADE;
DROP TABLE IF EXISTS rules     CASCADE;
DROP TABLE IF EXISTS rooms     CASCADE;
DROP TABLE IF EXISTS hostels   CASCADE;
DROP TABLE IF EXISTS profiles  CASCADE;
DROP TABLE IF EXISTS owners    CASCADE;  -- old table from the first version

-- ---------- Users ----------
-- One profile per Supabase Auth user (created by the trigger below)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name VARCHAR(100) NOT NULL,
  phone VARCHAR(15),
  email VARCHAR(100),
  role VARCHAR(20) NOT NULL DEFAULT 'owner' CHECK (role IN ('superadmin','owner')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','blocked')),
  language VARCHAR(5) NOT NULL DEFAULT 'en' CHECK (language IN ('en','te')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- One hostel per owner in this version
CREATE TABLE IF NOT EXISTS hostels (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  address TEXT,
  city VARCHAR(50),
  phone VARCHAR(15),
  receipt_prefix VARCHAR(10),                  -- e.g. 'SVWP' (set by the backend from the hostel name)
  receipt_counter INT NOT NULL DEFAULT 0,      -- last auto receipt number used (never goes down)
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ---------- Hostel data (every row belongs to one hostel) ----------
CREATE TABLE IF NOT EXISTS rooms (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hostel_id INT NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  room_no VARCHAR(20) NOT NULL,
  floor INT,
  capacity INT NOT NULL,
  rent_per_bed NUMERIC(10,2) NOT NULL,
  UNIQUE (hostel_id, room_no)
);

CREATE TABLE IF NOT EXISTS residents (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hostel_id INT NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(15) NOT NULL,
  email VARCHAR(100),
  emergency_contact VARCHAR(15),
  room_id INT,
  join_date DATE NOT NULL,
  monthly_rent NUMERIC(10,2) NOT NULL,
  deposit NUMERIC(10,2) DEFAULT 0,
  status VARCHAR(10) DEFAULT 'active' CHECK (status IN ('active','left')),
  leave_date DATE,
  FOREIGN KEY (room_id) REFERENCES rooms(id)
);

CREATE TABLE IF NOT EXISTS payments (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hostel_id INT NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  resident_id INT NOT NULL,
  month VARCHAR(7) NOT NULL,
  amount_due NUMERIC(10,2) NOT NULL,
  amount_paid NUMERIC(10,2) DEFAULT 0,
  status VARCHAR(10) DEFAULT 'pending' CHECK (status IN ('pending','partial','paid')),
  paid_date DATE,
  mode VARCHAR(10) CHECK (mode IN ('cash','upi','bank')),
  note VARCHAR(255),
  UNIQUE (resident_id, month),
  FOREIGN KEY (resident_id) REFERENCES residents(id)
);

-- One row per amount received (a receipt). payments.amount_paid = SUM of the VALID receipts.
-- Receipts are never deleted, only cancelled.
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

CREATE TABLE IF NOT EXISTS rules (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  hostel_id INT NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  title VARCHAR(100) NOT NULL,
  description TEXT,
  UNIQUE (hostel_id, title)
);

-- Faster lookups by hostel
CREATE INDEX IF NOT EXISTS idx_residents_hostel ON residents (hostel_id);
CREATE INDEX IF NOT EXISTS idx_payments_hostel_month ON payments (hostel_id, month);
CREATE INDEX IF NOT EXISTS idx_receipts_payment ON payment_receipts (payment_id);
CREATE INDEX IF NOT EXISTS idx_receipts_hostel_created ON payment_receipts (hostel_id, created_at DESC);

-- ---------- Create a profile when someone signs up ----------
-- Reads full_name and phone from the sign-up form (raw_user_meta_data).
-- left() keeps values inside the column sizes so sign-up never fails here.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, email, role, status)
  VALUES (
    NEW.id,
    left(COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1)), 100),
    left(NULLIF(trim(NEW.raw_user_meta_data->>'phone'), ''), 15),
    left(NEW.email, 100),
    'owner',
    'pending'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Users who signed up before this script ran also get a profile
INSERT INTO profiles (id, full_name, phone, email)
SELECT u.id,
       left(COALESCE(NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1)), 100),
       left(NULLIF(trim(u.raw_user_meta_data->>'phone'), ''), 15),
       left(u.email, 100)
  FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- ---------- Row Level Security ----------
-- RLS ON with no policies: the public Supabase API (anon / authenticated keys)
-- cannot read or write these tables. Only the backend (connected as "postgres") can.
ALTER TABLE profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE hostels   ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms     ENABLE ROW LEVEL SECURITY;
ALTER TABLE residents ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments  ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE rules     ENABLE ROW LEVEL SECURITY;
