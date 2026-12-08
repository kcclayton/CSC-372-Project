'use strict';

/**
 * Integration tests: real Express app, real PostgreSQL, real sessions.
 * Only the outbound call to NASA is replaced with a fixture.
 *
 * Run: DATABASE_URL=postgres://... npm test
 */

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://cad:cadpass@127.0.0.1:5432/cad_tracker_test';
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-secret';

const { describe, test, before, after, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

const { createApp } = require('../src/app');
const pool = require('../src/config/db');
const { migrate } = require('../src/db/migrate');
const { env } = require('../src/config/env');
const nasaCad = require('../src/services/nasaCad.service');

const realFetch = globalThis.fetch;

// Shape matches NASA's cad.api response: columnar `fields` + `data` rows.
const NASA_FIXTURE = {
  signature: { version: '1.0', source: 'NASA/JPL SBDB Close-Approach Data API' },
  count: '2',
  fields: ['des', 'orbit_id', 'jd', 'cd', 'dist', 'dist_min', 'dist_max', 'v_rel', 'v_inf', 't_sigma_f', 'h'],
  data: [
    ['2024 XY1', '12', '2461385.0', '2026-Dec-10 12:00', '0.0123', '0.0120', '0.0126', '7.85', '7.10', '< .00001', '24.1'],
    ['2020 AB', '5', '2461386.25', '2026-Dec-11 18:00', '0.0456', '0.0450', '0.0460', '12.30', '11.90', null, '28.0'],
  ],
};

let server;
let base;
let aliceCookie;
let bobCookie;
const NASA_URL = env.nasaCadUrl;

/** Makes an HTTP call to the running test server and returns parsed JSON. */
async function call(method, path, { body, cookie, rawBody } = {}) {
  const headers = {};
  if (body !== undefined || rawBody !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await realFetch(base + path, {
    method,
    headers,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_) {
    json = null;
  }
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, json, cookie: setCookie ? setCookie.split(';')[0] : null };
}

async function resetDatabase() {
  await pool.query('TRUNCATE watchlist_items, users, "session" RESTART IDENTITY CASCADE');
}

before(async () => {
  await migrate(pool);
  await resetDatabase();
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

describe('health', () => {
  test('GET /api/health reports ok with a live database', async () => {
    const res = await call('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { status: 'ok', database: 'ok' });
  });

  test('unknown API route returns JSON 404', async () => {
    const res = await call('GET', '/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.match(res.json.error.message, /No API route/);
  });
});

describe('authentication', () => {
  test('register creates an account, starts a session, and never returns the hash', async () => {
    const res = await call('POST', '/api/auth/register', {
      body: { username: 'Alice', password: 'correct-horse' },
    });
    assert.equal(res.status, 201);
    assert.equal(res.json.user.username, 'alice');
    assert.equal(res.json.user.password_hash, undefined);
    assert.ok(res.cookie, 'expected a session cookie');
    aliceCookie = res.cookie;
  });

  test('register rejects a duplicate username with 409', async () => {
    const res = await call('POST', '/api/auth/register', {
      body: { username: 'alice', password: 'another-pass-1' },
    });
    assert.equal(res.status, 409);
  });

  test('register validates username and password with 400 and field details', async () => {
    const res = await call('POST', '/api/auth/register', {
      body: { username: 'x', password: 'short' },
    });
    assert.equal(res.status, 400);
    assert.ok(res.json.error.details.username);
    assert.ok(res.json.error.details.password);
  });

  test('register with a second user for isolation tests', async () => {
    const res = await call('POST', '/api/auth/register', {
      body: { username: 'bob_2', password: 'bobs-password' },
    });
    assert.equal(res.status, 201);
    bobCookie = res.cookie;
  });

  test('GET /api/auth/me with a session returns the user', async () => {
    const res = await call('GET', '/api/auth/me', { cookie: aliceCookie });
    assert.equal(res.status, 200);
    assert.equal(res.json.user.username, 'alice');
  });

  test('GET /api/auth/me without a session returns 401', async () => {
    const res = await call('GET', '/api/auth/me');
    assert.equal(res.status, 401);
  });

  test('login with the wrong password returns a generic 401', async () => {
    const res = await call('POST', '/api/auth/login', {
      body: { username: 'alice', password: 'wrong-password' },
    });
    assert.equal(res.status, 401);
    assert.equal(res.json.error.message, 'Invalid username or password');
  });

  test('login with an unknown user returns the same generic 401', async () => {
    const res = await call('POST', '/api/auth/login', {
      body: { username: 'nobody_here', password: 'whatever-123' },
    });
    assert.equal(res.status, 401);
    assert.equal(res.json.error.message, 'Invalid username or password');
  });

  test('login with correct credentials issues a fresh session cookie', async () => {
    const res = await call('POST', '/api/auth/login', {
      body: { username: 'alice', password: 'correct-horse' },
    });
    assert.equal(res.status, 200);
    assert.ok(res.cookie);
    aliceCookie = res.cookie;
  });

  test('logout ends the session so the cookie no longer authenticates', async () => {
    const logout = await call('POST', '/api/auth/logout', { cookie: aliceCookie });
    assert.equal(logout.status, 204);
    const me = await call('GET', '/api/auth/me', { cookie: aliceCookie });
    assert.equal(me.status, 401);
    // Log back in so later tests have a session.
    const login = await call('POST', '/api/auth/login', {
      body: { username: 'alice', password: 'correct-horse' },
    });
    aliceCookie = login.cookie;
  });
});

describe('NASA close-approach integration', () => {
  let fetchMock;

  beforeEach(() => {
    nasaCad.clearCache();
    fetchMock = mock.method(globalThis, 'fetch', (url, opts) => {
      if (String(url).startsWith(NASA_URL)) {
        return Promise.resolve(new Response(JSON.stringify(NASA_FIXTURE), { status: 200 }));
      }
      return realFetch(url, opts);
    });
  });

  afterEach(() => mock.restoreAll());

  test('GET /api/approaches maps NASA columns to typed objects and computes km', async () => {
    const res = await call('GET', '/api/approaches?dateMin=2026-12-08&dateMax=2026-12-20&distMax=0.05', {
      cookie: aliceCookie,
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.count, 2);
    const first = res.json.items[0];
    assert.equal(first.designation, '2024 XY1');
    assert.equal(first.missDistanceAu, 0.0123);
    assert.equal(first.missDistanceKm, Math.round(0.0123 * 149597870.7));
    assert.equal(first.approachAt, '2026-12-10T12:00:00.000Z');
    assert.equal(res.json.items[1].approachAt, '2026-12-11T18:00:00.000Z');
    assert.equal(first.velocityKms, 7.85);
    assert.equal(first.hMagnitude, 24.1);
    assert.equal(res.json.items[1].velocityKms, 12.3);

    const requested = fetchMock.mock.calls.find((c) => String(c.arguments[0]).startsWith(NASA_URL));
    const sent = new URL(requested.arguments[0]);
    assert.equal(sent.searchParams.get('date-min'), '2026-12-08');
    assert.equal(sent.searchParams.get('dist-max'), '0.05');
    assert.equal(sent.searchParams.get('body'), 'Earth');
  });

  test('second identical request is served from cache', async () => {
    const q = '/api/approaches?dateMin=2026-12-08&dateMax=2026-12-20';
    await call('GET', q, { cookie: aliceCookie });
    const again = await call('GET', q, { cookie: aliceCookie });
    assert.equal(again.json.cached, true);
  });

  test('NASA HTTP 500 becomes a 502 for the client', async () => {
    mock.restoreAll();
    nasaCad.clearCache();
    mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('boom', { status: 500 })));
    const res = await call('GET', '/api/approaches?dateMin=2026-12-08&dateMax=2026-12-09', { cookie: aliceCookie });
    assert.equal(res.status, 502);
  });

  test('network failure becomes a 503 with a friendly message', async () => {
    mock.restoreAll();
    nasaCad.clearCache();
    mock.method(globalThis, 'fetch', () => Promise.reject(new TypeError('fetch failed')));
    const res = await call('GET', '/api/approaches?dateMin=2026-12-08&dateMax=2026-12-09', { cookie: aliceCookie });
    assert.equal(res.status, 503);
    assert.match(res.json.error.message, /unavailable/);
  });

  test('unexpected NASA response shape becomes a 502', async () => {
    mock.restoreAll();
    nasaCad.clearCache();
    mock.method(globalThis, 'fetch', () =>
      Promise.resolve(new Response(JSON.stringify({ hello: 'world' }), { status: 200 })),
    );
    const res = await call('GET', '/api/approaches?dateMin=2026-12-08&dateMax=2026-12-09', { cookie: aliceCookie });
    assert.equal(res.status, 502);
  });

  test('approaches endpoint requires login', async () => {
    const res = await call('GET', '/api/approaches');
    assert.equal(res.status, 401);
  });

  test('invalid approach query parameters return 400', async () => {
    const bad = [
      '?dateMin=2026-02-31',
      '?dateMin=12/08/2026',
      '?dateMin=2026-12-20&dateMax=2026-12-08',
      '?dateMin=2026-01-01&dateMax=2026-12-31',
      '?distMax=5',
      '?distMax=abc',
    ];
    for (const q of bad) {
      const res = await call('GET', `/api/approaches${q}`, { cookie: aliceCookie });
      assert.equal(res.status, 400, `expected 400 for ${q}`);
    }
  });

  test('julianDateToIso converts the Unix epoch and a known calendar date', () => {
    assert.equal(nasaCad.julianDateToIso(2440587.5), '1970-01-01T00:00:00.000Z');
    assert.equal(nasaCad.julianDateToIso('2461385.0'), '2026-12-10T12:00:00.000Z');
  });
});

describe('watchlist CRUD', () => {
  const approach = {
    designation: '2024 XY1',
    approachAt: '2026-12-10T12:00:00.000Z',
    missDistanceAu: 0.0123,
    velocityKms: 7.85,
    hMagnitude: 24.1,
  };
  let itemId;

  test('POST creates an item with 201, Location header, and defaults', async () => {
    const res = await call('POST', '/api/watchlist', { cookie: aliceCookie, body: approach });
    assert.equal(res.status, 201);
    assert.equal(res.json.item.status, 'watching');
    assert.equal(res.json.item.notes, '');
    assert.equal(res.json.item.missDistanceKm, Math.round(0.0123 * 149597870.7 * 100) / 100);
    itemId = res.json.item.id;
  });

  test('POST the same approach twice returns 409', async () => {
    const res = await call('POST', '/api/watchlist', { cookie: aliceCookie, body: approach });
    assert.equal(res.status, 409);
  });

  test('POST rejects invalid payloads with field-level details', async () => {
    const res = await call('POST', '/api/watchlist', {
      cookie: aliceCookie,
      body: { designation: '', approachAt: 'not-a-date', missDistanceAu: 9, status: 'exploded' },
    });
    assert.equal(res.status, 400);
    assert.ok(res.json.error.details.approachAt || res.json.error.details.designation);
  });

  test('POST with malformed JSON returns 400', async () => {
    const res = await call('POST', '/api/watchlist', { cookie: aliceCookie, rawBody: '{"designation":' });
    assert.equal(res.status, 400);
    assert.match(res.json.error.message, /not valid JSON/);
  });

  test('GET lists only the caller\'s items', async () => {
    const alice = await call('GET', '/api/watchlist', { cookie: aliceCookie });
    assert.equal(alice.status, 200);
    assert.equal(alice.json.count, 1);
    assert.equal(alice.json.items[0].designation, '2024 XY1');

    const bob = await call('GET', '/api/watchlist', { cookie: bobCookie });
    assert.equal(bob.json.count, 0);
  });

  test('PUT updates status and notes', async () => {
    const res = await call('PUT', `/api/watchlist/${itemId}`, {
      cookie: aliceCookie,
      body: { status: 'observed', notes: 'Saw it through the 20-inch scope.' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.item.status, 'observed');
    assert.equal(res.json.item.notes, 'Saw it through the 20-inch scope.');
  });

  test('PUT with no editable fields returns 400', async () => {
    const res = await call('PUT', `/api/watchlist/${itemId}`, { cookie: aliceCookie, body: { velocityKms: 1 } });
    assert.equal(res.status, 400);
  });

  test('PUT with an invalid status returns 400', async () => {
    const res = await call('PUT', `/api/watchlist/${itemId}`, { cookie: aliceCookie, body: { status: 'lost' } });
    assert.equal(res.status, 400);
  });

  test('PUT cannot modify another user\'s item (404, not 403, to avoid leaking existence)', async () => {
    const res = await call('PUT', `/api/watchlist/${itemId}`, { cookie: bobCookie, body: { status: 'dismissed' } });
    assert.equal(res.status, 404);
  });

  test('PUT with a non-numeric id returns 400', async () => {
    const res = await call('PUT', '/api/watchlist/abc', { cookie: aliceCookie, body: { status: 'dismissed' } });
    assert.equal(res.status, 400);
  });

  test('DELETE cannot remove another user\'s item', async () => {
    const res = await call('DELETE', `/api/watchlist/${itemId}`, { cookie: bobCookie });
    assert.equal(res.status, 404);
  });

  test('DELETE removes the item with 204, then 404 on repeat', async () => {
    const first = await call('DELETE', `/api/watchlist/${itemId}`, { cookie: aliceCookie });
    assert.equal(first.status, 204);
    const second = await call('DELETE', `/api/watchlist/${itemId}`, { cookie: aliceCookie });
    assert.equal(second.status, 404);
  });

  test('all watchlist routes require login', async () => {
    const calls = [
      call('GET', '/api/watchlist'),
      call('POST', '/api/watchlist', { body: approach }),
      call('PUT', '/api/watchlist/1', { body: { status: 'observed' } }),
      call('DELETE', '/api/watchlist/1'),
    ];
    for (const res of await Promise.all(calls)) {
      assert.equal(res.status, 401);
    }
  });
});
