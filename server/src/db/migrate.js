'use strict';

const fs = require('fs');
const path = require('path');
const pool = require('../config/db');

const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

/**
 * Applies schema.sql. Accepts a pool or client so tests can reuse it.
 */
async function migrate(db = pool) {
  await db.query(schemaSql);
}

module.exports = { migrate };

// Allow `npm run migrate` as a standalone command.
if (require.main === module) {
  migrate()
    .then(() => {
      console.log('Database schema is up to date.');
      return pool.end();
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
