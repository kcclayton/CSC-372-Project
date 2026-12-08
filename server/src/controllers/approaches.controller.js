'use strict';

const nasaCad = require('../services/nasaCad.service');
const { validateApproachQuery } = require('../utils/validate');

/** GET /api/approaches?dateMin=&dateMax=&distMax= */
async function list(req, res) {
  const query = validateApproachQuery(req.query);
  const result = await nasaCad.fetchCloseApproaches(query);

  return res.json({
    source: 'NASA JPL SSD/CNEOS Close-Approach Data API',
    query,
    count: result.items.length,
    fetchedAt: result.fetchedAt,
    cached: result.cached,
    items: result.items,
  });
}

module.exports = { list };
