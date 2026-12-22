-- Migration 005: notifications (in-app bell + phone / browser push).
-- Run once in the Supabase SQL Editor on an existing database. Safe to run more than once.
-- (A fresh setup with the current schema.sql does not need this.)

-- Day of the month rent is due (reminders are sent on this day and 3 days later)
ALTER TABLE hostels ADD COLUMN IF NOT EXISTS rent_due_day INT NOT NULL DEFAULT 5;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hostels_rent_due_day_check') THEN
    ALTER TABLE hostels ADD CONSTRAINT hostels_rent_due_day_check CHECK (rent_due_day BETWEEN 1 AND 28);
  END IF;
END $$;

-- Push notifications on / off for the user (all their devices)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS notify_push BOOLEAN NOT NULL DEFAULT true;

-- One row per notification. Only the type + values are stored; the app shows the text
-- in the user's language. params.key (e.g. '2026-12' or '2026-12-05') stops duplicates.
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  hostel_id INT REFERENCES hostels(id) ON DELETE CASCADE,
  type VARCHAR(40) NOT NULL,
  params JSONB NOT NULL DEFAULT '{}',
  link VARCHAR(200),
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, is_read, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_key ON notifications (user_id, type, (params->>'key'));

-- Browser / phone push subscriptions (one per device)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions (user_id);

-- RLS ON with no policies: only the backend can read / write these tables
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
