'use strict';

const AppError = require('./AppError');

const USERNAME_RE = /^[a-z0-9_]{3,40}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ['watching', 'observed', 'dismissed'];
const MAX_WINDOW_DAYS = 60;
const MAX_DIST_AU = 1;
const DAY_MS = 24 * 60 * 60 * 1000;

const fail = (message, details) => {
  throw new AppError(400, message, details);
};

const isBlank = (value) =>
  value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

/** Accepts numbers or numeric strings (query strings arrive as strings). */
function toNumber(value, field, { min, max, required = false } = {}) {
  if (isBlank(value)) {
    if (required) fail(`${field} is required`, { [field]: 'required' });
    return null;
  }
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) fail(`${field} must be a number`, { [field]: 'not a number' });
  if ((min !== undefined && n < min) || (max !== undefined && n > max)) {
    fail(`${field} is out of range`, { [field]: `must be between ${min ?? '-∞'} and ${max ?? '∞'}` });
  }
  return n;
}

function toText(value, field, { max, required = false } = {}) {
  if (isBlank(value)) {
    if (required) fail(`${field} is required`, { [field]: 'required' });
    return null;
  }
  if (typeof value !== 'string') fail(`${field} must be a string`, { [field]: 'not a string' });
  const trimmed = value.trim();
  if (max && trimmed.length > max) {
    fail(`${field} is too long`, { [field]: `maximum ${max} characters` });
  }
  return trimmed;
}

/** Parses YYYY-MM-DD and rejects impossible dates such as 2026-02-31. */
function parseDateOnly(value, field) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    fail(`${field} must be a date in YYYY-MM-DD format`, { [field]: 'expected YYYY-MM-DD' });
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    fail(`${field} is not a real calendar date`, { [field]: 'invalid date' });
  }
  return d;
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

function validateCredentials(body) {
  const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const details = {};
  if (!USERNAME_RE.test(username)) {
    details.username = 'use 3-40 lowercase letters, numbers or underscores';
  }
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    details.password = 'password must be 8-72 bytes long';
  }
  if (Object.keys(details).length) fail('Invalid username or password format', details);
  return { username, password };
}

function validateLogin(body) {
  const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!username || !password) fail('username and password are required');
  return { username, password };
}

function validateApproachQuery(query = {}) {
  const dateMinDate = query.dateMin ? parseDateOnly(query.dateMin, 'dateMin') : parseDateOnly(todayUtc(), 'dateMin');
  const dateMaxDate = query.dateMax
    ? parseDateOnly(query.dateMax, 'dateMax')
    : new Date(dateMinDate.getTime() + MAX_WINDOW_DAYS * DAY_MS);

  if (dateMaxDate < dateMinDate) fail('dateMax must be on or after dateMin');
  if ((dateMaxDate - dateMinDate) / DAY_MS > MAX_WINDOW_DAYS) {
    fail(`date range cannot exceed ${MAX_WINDOW_DAYS} days`);
  }

  const distMax = toNumber(query.distMax, 'distMax', { min: 0.0001, max: MAX_DIST_AU }) ?? 0.05;

  return {
    dateMin: dateMinDate.toISOString().slice(0, 10),
    dateMax: dateMaxDate.toISOString().slice(0, 10),
    distMax,
  };
}

function validateWatchlistInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    fail('Request body must be a JSON object');
  }
  const approachAt = toText(body.approachAt, 'approachAt', { required: true });
  const approachDate = new Date(approachAt);
  if (Number.isNaN(approachDate.getTime())) {
    fail('approachAt must be a valid ISO 8601 date-time', { approachAt: 'invalid date-time' });
  }

  const status = body.status === undefined ? 'watching' : body.status;
  if (!STATUSES.includes(status)) {
    fail('status is invalid', { status: `must be one of ${STATUSES.join(', ')}` });
  }

  return {
    designation: toText(body.designation, 'designation', { max: 64, required: true }),
    approachAt: approachDate.toISOString(),
    missDistanceAu: toNumber(body.missDistanceAu, 'missDistanceAu', { min: 0, max: MAX_DIST_AU, required: true }),
    velocityKms: toNumber(body.velocityKms, 'velocityKms', { min: 0 }),
    hMagnitude: toNumber(body.hMagnitude, 'hMagnitude'),
    status,
    notes: toText(body.notes, 'notes', { max: 1000 }) ?? '',
  };
}

function validateWatchlistUpdate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    fail('Request body must be a JSON object');
  }
  const update = {};
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) {
      fail('status is invalid', { status: `must be one of ${STATUSES.join(', ')}` });
    }
    update.status = body.status;
  }
  if (body.notes !== undefined) {
    update.notes = toText(body.notes, 'notes', { max: 1000 }) ?? '';
  }
  if (Object.keys(update).length === 0) {
    fail('Provide at least one of: status, notes');
  }
  return update;
}

/** Route params arrive as strings; only positive 32-bit integers are valid ids. */
function parseId(raw) {
  const n = Number(raw);
  if (!/^\d+$/.test(String(raw)) || !Number.isSafeInteger(n) || n < 1 || n > 2147483647) {
    fail('id must be a positive integer');
  }
  return n;
}

module.exports = {
  validateCredentials,
  validateLogin,
  validateApproachQuery,
  validateWatchlistInput,
  validateWatchlistUpdate,
  parseId,
  STATUSES,
};
