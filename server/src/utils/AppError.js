'use strict';

/**
 * An error with an HTTP status that is safe to show to the client.
 * Anything that is not an AppError becomes a generic 500.
 */
class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.details = details;
  }
}

module.exports = AppError;
