'use strict';

/**
 * Express 4 does not forward rejected promises to error middleware.
 * Wrapping async handlers makes every thrown error reach errorHandler.
 */
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
