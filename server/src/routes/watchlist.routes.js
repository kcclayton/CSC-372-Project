'use strict';

const { Router } = require('express');
const watchlistController = require('../controllers/watchlist.controller');
const requireAuth = require('../middleware/requireAuth');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();

// Every watchlist operation is scoped to the signed-in user.
router.use(requireAuth);

router.get('/', asyncHandler(watchlistController.list));
router.post('/', asyncHandler(watchlistController.create));
router.put('/:id', asyncHandler(watchlistController.update));
router.delete('/:id', asyncHandler(watchlistController.remove));

module.exports = router;
