-- Migration 004: remove the "email" field from residents (owners' login emails are not touched).
-- Run once in the Supabase SQL Editor on an existing database.
-- (A fresh setup with the current schema.sql does not need this.)
-- Note: any resident emails already saved are deleted for good.

ALTER TABLE residents DROP COLUMN IF EXISTS email;
