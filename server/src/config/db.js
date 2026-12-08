'use strict';

const { Pool } = require('pg');
const { env } = require('./env');

const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: env.databaseSsl ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
});

pool.on('error', (err) => {
  // An idle client errored (e.g. the server restarted). The pool discards it.
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

module.exports = pool;
