// PostgreSQL (Supabase) connection pool, shared by all controllers.
//
// Locally: a normal pool (10 connections) to the Supabase SESSION pooler (port 5432).
// On Vercel (serverless): every function instance keeps its own pool, so use 1 connection per
// instance and the Supabase TRANSACTION pooler (port 6543). The transaction pooler does not
// support named prepared statements; this app only sends plain parameterized queries
// (text + $1, $2 values), which work there.
const { Pool, types } = require('pg');

// pg returns some types as strings by default. Fix them once here:
// DATE (1082): keep the plain 'YYYY-MM-DD' string so dates never shift by timezone
types.setTypeParser(1082, (value) => value);
// NUMERIC (1700): money columns and SUM() of them -> number
types.setTypeParser(1700, (value) => parseFloat(value));
// BIGINT / INT8 (20): COUNT() and SUM() of INT columns -> number
types.setTypeParser(20, (value) => parseInt(value, 10));

const defaultMax = process.env.VERCEL ? 1 : 10;
const envMax = parseInt(process.env.PG_POOL_MAX, 10);
const max = Number.isInteger(envMax) && envMax > 0 ? envMax : defaultMax;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max,
  idleTimeoutMillis: 10000,
});

// An idle connection dropped by the server should not crash the app
pool.on('error', (err) => {
  console.error('Unexpected database error:', err.message);
});

module.exports = pool;
