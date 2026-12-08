'use strict';

const pool = require('../config/db');

/** Only the fields the rest of the app should see. Never returns the hash. */
const toPublicUser = (row) => ({
  id: row.id,
  username: row.username,
  createdAt: row.created_at.toISOString(),
});

async function createUser({ username, passwordHash }) {
  const { rows } = await pool.query(
    'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username, created_at',
    [username, passwordHash],
  );
  return toPublicUser(rows[0]);
}

/** Returns the raw row (including password_hash) for login verification only. */
async function findByUsername(username) {
  const { rows } = await pool.query(
    'SELECT id, username, password_hash, created_at FROM users WHERE username = $1',
    [username],
  );
  return rows[0] || null;
}

async function findPublicById(id) {
  const { rows } = await pool.query(
    'SELECT id, username, created_at FROM users WHERE id = $1',
    [id],
  );
  return rows[0] ? toPublicUser(rows[0]) : null;
}

module.exports = { createUser, findByUsername, findPublicById, toPublicUser };
