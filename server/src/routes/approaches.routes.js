'use strict';

const { Router } = require('express');
const approachesController = require('../controllers/approaches.controller');
const requireAuth = require('../middleware/requireAuth');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();

router.get('/', requireAuth, asyncHandler(approachesController.list));

module.exports = router;
