-- Migration 002: app language per user ('en' = English, 'te' = Telugu).
-- Run once in the Supabase SQL Editor on a database created before this change.
-- Safe to run again (IF NOT EXISTS).

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS language VARCHAR(5) NOT NULL DEFAULT 'en' CHECK (language IN ('en','te'));
