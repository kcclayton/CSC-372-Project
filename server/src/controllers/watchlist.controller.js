'use strict';

const watchlistModel = require('../models/watchlist.model');
const AppError = require('../utils/AppError');
const {
  parseId,
  validateWatchlistInput,
  validateWatchlistUpdate,
} = require('../utils/validate');

/** GET /api/watchlist: the signed-in user's saved approaches. */
async function list(req, res) {
  const items = await watchlistModel.findAllByUser(req.session.userId);
  return res.json({ count: items.length, items });
}

/** POST /api/watchlist: save an approach. Duplicates return 409. */
async function create(req, res) {
  const input = validateWatchlistInput(req.body);
  const item = await watchlistModel.insert(req.session.userId, input).catch((err) => {
    if (err.code === '23505') {
      throw new AppError(409, 'This approach is already on your watchlist');
    }
    throw err;
  });
  return res.status(201).location(`/api/watchlist/${item.id}`).json({ item });
}

/** PUT /api/watchlist/:id: update status and/or notes. */
async function update(req, res) {
  const id = parseId(req.params.id);
  const changes = validateWatchlistUpdate(req.body);
  const item = await watchlistModel.updateForUser(id, req.session.userId, changes);
  if (!item) throw new AppError(404, 'Watchlist item not found');
  return res.json({ item });
}

/** DELETE /api/watchlist/:id */
async function remove(req, res) {
  const id = parseId(req.params.id);
  const deleted = await watchlistModel.deleteForUser(id, req.session.userId);
  if (!deleted) throw new AppError(404, 'Watchlist item not found');
  return res.status(204).end();
}

module.exports = { list, create, update, remove };
