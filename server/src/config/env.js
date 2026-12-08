'use strict';

const path = require('path');
require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Central place for configuration. Anything secret must come from the
 * environment; production refuses to start without the critical values.
 */
const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number(process.env.PORT) || 3001,
  databaseUrl: process.env.DATABASE_URL,
  // Render's managed Postgres requires TLS; local Postgres usually does not.
  databaseSsl:
    process.env.DATABASE_SSL === 'true' ||
    (isProduction && process.env.DATABASE_SSL !== 'false'),
  sessionSecret: process.env.SESSION_SECRET || (isProduction ? '' : 'dev-only-insecure-secret'),
  nasaCadUrl: process.env.NASA_CAD_URL || 'https://ssd-api.jpl.nasa.gov/cad.api',
  nasaApiKey: process.env.NASA_API_KEY || '',
  nasaTimeoutMs: Number(process.env.NASA_TIMEOUT_MS) || 8000,
  clientDistPath:
    process.env.CLIENT_DIST_PATH || path.resolve(__dirname, '../../../client/dist'),
};

function assertProductionConfig() {
  const missing = [];
  if (!env.databaseUrl) missing.push('DATABASE_URL');
  if (isProduction && !env.sessionSecret) missing.push('SESSION_SECRET');
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

module.exports = { env, assertProductionConfig };
