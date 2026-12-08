'use strict';

const AppError = require('../utils/AppError');

/** 404 for unknown /api paths. Mounted after all API routes. */
function notFound(req, res, next) {
  next(new AppError(404, `No API route for ${req.method} ${req.originalUrl}`));
}

/**
 * Single place that turns errors into JSON responses.
 * Shape: { error: { message, details? } }
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { message: err.message, ...(err.details && { details: err.details }) },
    });
  }

  // Malformed JSON body from express.json().
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Request body is not valid JSON' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { message: 'Request body is too large' } });
  }

  // Unique-constraint violation that was not handled more specifically.
  if (err.code === '23505') {
    return res.status(409).json({ error: { message: 'This record already exists' } });
  }

  // Never leak database or stack details to the client.
  console.error('Unhandled error:', err);
  return res.status(500).json({ error: { message: 'Something went wrong on the server' } });
}

module.exports = { notFound, errorHandler };
