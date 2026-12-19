// Rules of the logged-in owner's hostel. Every query filters by req.hostelId.
const pool = require('../config/db');
const { isEmpty, clean, assertValid, toId, HttpError } = require('../utils/helpers');

// PostgreSQL error code for a UNIQUE constraint violation (title is unique per hostel)
const UNIQUE_VIOLATION = '23505';

const duplicateRule = () => new HttpError(409, 'A rule with this title already exists.', 'DUPLICATE_RULE');
const ruleNotFound = () => new HttpError(404, 'Rule not found.', 'RULE_NOT_FOUND');

function validateRule(body = {}) {
  const errors = [];
  if (isEmpty(body.title)) errors.push(['TITLE_REQUIRED', 'Title is required.']);
  else if (String(body.title).trim().length > 100) errors.push(['TITLE_TOO_LONG', 'Title is too long (max 100).']);
  assertValid(errors);
  return { title: String(body.title).trim(), description: clean(body.description) };
}

// GET /api/rules
async function getRules(req, res) {
  const result = await pool.query('SELECT * FROM rules WHERE hostel_id = $1 ORDER BY id', [req.hostelId]);
  res.json(result.rows);
}

// POST /api/rules
async function createRule(req, res) {
  const rule = validateRule(req.body);
  try {
    const result = await pool.query(
      'INSERT INTO rules (hostel_id, title, description) VALUES ($1, $2, $3) RETURNING *',
      [req.hostelId, rule.title, rule.description]
    );
    res.status(201).json({ message: 'Rule added.', id: result.rows[0].id });
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw duplicateRule();
    throw err;
  }
}

// PUT /api/rules/:id
async function updateRule(req, res) {
  const id = toId(req.params.id);
  const rule = validateRule(req.body);
  try {
    const result = await pool.query(
      'UPDATE rules SET title = $1, description = $2 WHERE id = $3 AND hostel_id = $4',
      [rule.title, rule.description, id, req.hostelId]
    );
    if (result.rowCount === 0) throw ruleNotFound();
    res.json({ message: 'Rule updated.' });
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw duplicateRule();
    throw err;
  }
}

// DELETE /api/rules/:id
async function deleteRule(req, res) {
  const id = toId(req.params.id);
  const result = await pool.query('DELETE FROM rules WHERE id = $1 AND hostel_id = $2', [id, req.hostelId]);
  if (result.rowCount === 0) throw ruleNotFound();
  res.json({ message: 'Rule deleted.' });
}

module.exports = { getRules, createRule, updateRule, deleteRule };
