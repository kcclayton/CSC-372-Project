'use strict';

/**
 * Client for the NASA JPL SSD/CNEOS Close-Approach Data (CAD) API.
 * Docs: https://ssd-api.jpl.nasa.gov/doc/cad.html
 *
 * The API answers with columnar JSON: `fields` names each column and `data`
 * holds rows in that order. We map by field name so a reordered column
 * does not silently corrupt results.
 */

const { env } = require('../config/env');
const AppError = require('../utils/AppError');

const AU_IN_KM = 149597870.7;
const JD_UNIX_EPOCH = 2440587.5; // Julian Date of 1970-01-01T00:00:00Z
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 50;
const cache = new Map();

/** Converts a Julian Date (as NASA returns it, a string) to an ISO timestamp. */
function julianDateToIso(jd) {
  const ms = (Number(jd) - JD_UNIX_EPOCH) * 86400000;
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

/** Turns NASA's { fields, data } table into plain objects the UI can use. */
function parseCadResponse(json) {
  if (!json || !Array.isArray(json.fields) || !Array.isArray(json.data)) {
    throw new AppError(502, 'NASA CAD API returned an unexpected response shape');
  }
  const column = Object.fromEntries(json.fields.map((name, index) => [name, index]));

  return json.data.map((row) => {
    const raw = (name) => (column[name] === undefined ? null : row[column[name]]);
    const num = (name) => {
      const value = raw(name);
      if (value === null || value === '') return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    };

    const distAu = num('dist');
    return {
      designation: String(raw('des') ?? 'unknown').trim(),
      approachAt: julianDateToIso(raw('jd')),
      missDistanceAu: distAu,
      missDistanceKm: distAu === null ? null : Math.round(distAu * AU_IN_KM),
      minMissDistanceAu: num('dist_min'),
      velocityKms: num('v_rel'),
      hMagnitude: num('h'),
    };
  });
}

function cacheKey(query) {
  return `${query.dateMin}|${query.dateMax}|${query.distMax}`;
}

/**
 * Fetches close approaches to Earth in a date window, closer than distMax (AU).
 * Results are cached in memory for a short time to respect NASA's service.
 */
async function fetchCloseApproaches({ dateMin, dateMax, distMax }) {
  const key = cacheKey({ dateMin, dateMax, distMax });
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) {
    return { ...hit.value, cached: true };
  }

  const params = new URLSearchParams({
    'date-min': dateMin,
    'date-max': dateMax,
    'dist-max': String(distMax),
    body: 'Earth',
    sort: 'date',
  });
  if (env.nasaApiKey) {
    params.set('api_key', env.nasaApiKey);
  }
  const url = `${env.nasaCadUrl}?${params.toString()}`;

  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(env.nasaTimeoutMs),
    });
  } catch (err) {
    // Network failure or timeout: the upstream service is not reachable.
    throw new AppError(503, 'The NASA close-approach service is unavailable right now. Please try again shortly.');
  }

  if (!response.ok) {
    throw new AppError(502, `NASA CAD API responded with HTTP ${response.status}`);
  }

  let json;
  try {
    json = await response.json();
  } catch (err) {
    throw new AppError(502, 'NASA CAD API returned invalid JSON');
  }

  const value = {
    items: parseCadResponse(json),
    fetchedAt: new Date().toISOString(),
  };

  if (cache.size >= CACHE_MAX_ENTRIES) {
    cache.delete(cache.keys().next().value); // drop the oldest entry
  }
  cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });

  return { ...value, cached: false };
}

/** Used by tests to make sure one test's cache does not leak into another. */
function clearCache() {
  cache.clear();
}

module.exports = { fetchCloseApproaches, parseCadResponse, julianDateToIso, clearCache, AU_IN_KM };
