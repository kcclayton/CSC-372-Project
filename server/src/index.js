'use strict';

const { env, assertProductionConfig } = require('./config/env');
const pool = require('./config/db');
const { migrate } = require('./db/migrate');
const { createApp } = require('./app');

async function start() {
  assertProductionConfig();
  await migrate(pool);

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`NASA CAD tracker listening on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
