-- Migration 001: remove the "company" field from residents.
-- Run once in the Supabase SQL Editor on an existing database.
-- (A fresh setup with the current schema.sql does not need this.)

ALTER TABLE residents DROP COLUMN IF EXISTS company;
