'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const session = require('express-session');
const connectPgSimple = require('connect-pg-simple');

const { env } = require('./config/env');
const pool = require('./config/db');
const apiRoutes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const PgStore = connectPgSimple(session);
const SESSION_COOKIE = 'cad.sid';

function createApp() {
  const app = express();
  app.disable('x-powered-by');

  if (env.isProduction) {
    // Render terminates TLS in front of the app; trust one proxy hop so
    // secure cookies and req.ip behave correctly.
    app.set('trust proxy', 1);
  }

  app.use(express.json({ limit: '10kb' }));

  app.use(
    session({
      store: new PgStore({ pool, tableName: 'session' }),
      name: SESSION_COOKIE,
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.isProduction,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      },
    }),
  );

  app.use('/api', apiRoutes);
  app.use('/api', notFound);

  // Serve the built React app from the same origin so cookies need no CORS.
  const indexHtml = path.join(env.clientDistPath, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(env.clientDistPath, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api(\/|$)).*/, (req, res) => res.sendFile(indexHtml));
  } else {
    app.get('/', (req, res) =>
      res
        .type('text')
        .send('API is running. The client has not been built (run `npm run build` in client/).'),
    );
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
