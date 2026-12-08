'use strict';

const { Router } = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

const authRoutes = require('./auth.routes');
const approachesRoutes = require('./approaches.routes');
const watchlistRoutes = require('./watchlist.routes');

const router = Router();

// Health check for Render. Reports 503 when the database is unreachable.
router.get(
  '/health',
  asyncHandler(async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', database: 'ok' });
    } catch (err) {
      res.status(503).json({ status: 'degraded', database: 'unreachable' });
    }
  }),
);

router.use('/auth', authRoutes);
router.use('/approaches', approachesRoutes);
router.use('/watchlist', watchlistRoutes);

module.exports = router;
