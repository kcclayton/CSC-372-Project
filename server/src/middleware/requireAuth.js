'use strict';

const AppError = require('../utils/AppError');

/** Rejects requests that do not carry a logged-in session. */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return next(new AppError(401, 'Authentication required'));
  }
  return next();
}

module.exports = requireAuth;
