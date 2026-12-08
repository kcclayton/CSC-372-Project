'use strict';

const pool = require('../config/db');
const { AU_IN_KM } = require('../services/nasaCad.service');

/** Maps a database row (snake_case, strings for NUMERIC) to the API shape. */
function toDto(row) {
  const toNum = (v) => (v === null ? null : Number(v));
  return {
    id: row.id,
    designation: row.designation,
    approachAt: row.approach_at.toISOString(),
    missDistanceAu: toNum(row.miss_distance_au),
    missDistanceKm: toNum(row.miss_distance_km),
    velocityKms: toNum(row.velocity_kms),
    hMagnitude: toNum(row.h_magnitude),
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function findAllByUser(userId) {
  const { rows } = await pool.query(
    'SELECT * FROM watchlist_items WHERE user_id = $1 ORDER BY approach_at ASC, id ASC',
    [userId],
  );
  return rows.map(toDto);
}

async function insert(userId, item) {
  const missDistanceKm = Math.round(item.missDistanceAu * AU_IN_KM * 100) / 100;
  const { rows } = await pool.query(
    `INSERT INTO watchlist_items
       (user_id, designation, approach_at, miss_distance_au, miss_distance_km,
        velocity_kms, h_magnitude, status, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      userId,
      item.designation,
      item.approachAt,
      item.missDistanceAu,
      missDistanceKm,
      item.velocityKms,
      item.hMagnitude,
      item.status,
      item.notes,
    ],
  );
  return toDto(rows[0]);
}

/**
 * Updates only the editable columns, and only for rows the user owns.
 * Returns null when no row matches (missing or someone else's).
 */
async function updateForUser(id, userId, changes) {
  const columns = { status: 'status', notes: 'notes' };
  const sets = [];
  const values = [id, userId];

  for (const [field, column] of Object.entries(columns)) {
    if (changes[field] !== undefined) {
      values.push(changes[field]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  sets.push('updated_at = NOW()');

  const { rows } = await pool.query(
    `UPDATE watchlist_items SET ${sets.join(', ')}
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    values,
  );
  return rows[0] ? toDto(rows[0]) : null;
}

async function deleteForUser(id, userId) {
  const { rowCount } = await pool.query(
    'DELETE FROM watchlist_items WHERE id = $1 AND user_id = $2',
    [id, userId],
  );
  return rowCount > 0;
}

module.exports = { findAllByUser, insert, updateForUser, deleteForUser, toDto };
