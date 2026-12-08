# NEO Close-Approach Tracker

A full-stack web app for browsing upcoming close approaches of near-Earth objects, using NASA's
Close-Approach Data API (SSD/CNEOS). Logged-in users can save the approaches they want to follow in a
personal watchlist, then update each one's status and notes.

- **Deployed app:** https://csc-372-project.onrender.com

| Requirement | Where it lives |
| --- | --- |
| Responsive React frontend (client-side rendered) | `client/` (React 18, Vite, React Router) |
| Node.js + Express API with GET, POST, PUT, DELETE | `server/src/routes/`, `server/src/controllers/` |
| Routes → controllers → models architecture | `server/src/{routes,controllers,models}/` |
| Error handling and status codes | `server/src/middleware/errorHandler.js`, `server/src/utils/validate.js` |
| PostgreSQL with full CRUD | `server/src/db/schema.sql`, `server/src/models/watchlist.model.js` |
| External API integration | `server/src/services/nasaCad.service.js` |
| Login / logout | `server/src/controllers/auth.controller.js` (sessions stored in PostgreSQL) |
| Deployment on Render | `render.yaml` (Blueprint: web service + database) |

## Setup instructions

### Requirements

- Node.js 20 or newer
- PostgreSQL 14 or newer, running locally

### Run locally

```bash
# 1. Create the databases
createdb cad_tracker
createdb cad_tracker_test

# 2. Create your environment file and edit it
cp server/.env.example server/.env
#    Set DATABASE_URL, for example postgres://localhost/cad_tracker
#    Set SESSION_SECRET to a long random string. Generate one with:
#    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Install dependencies for the server and the client
npm run install:all

# 4. Start the API (port 3001). It creates the tables on first boot.
npm run dev:server

# 5. In a second terminal, start the UI (port 5173). It proxies /api to the API.
npm run dev:client
```

Open http://localhost:5173 in your browser.

### Run the tests

The tests run against a real PostgreSQL database. Only the outbound call to NASA is replaced with a fixture.

```bash
DATABASE_URL=postgres://localhost/cad_tracker_test npm test
```

### Deploy to Render

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint**, select the repository, and let Render read `render.yaml`. It creates the web service and the PostgreSQL database.
3. Make sure the web service's **Build Command** is:
   ```bash
   npm ci --include=dev --prefix server && npm ci --include=dev --prefix client && npm run build --prefix client
   ```
   The `--include=dev` flag is needed because Vite is a development dependency and Render sets `NODE_ENV=production` during the build.
4. Confirm the service has `DATABASE_URL` (linked to the database) and `SESSION_SECRET` set.
5. If your NASA endpoint requires a key, add `NASA_API_KEY` (and `NASA_CAD_URL`, if needed) in the service's Environment settings.
6. Wait for the deploy to finish. The health check is `/api/health`.

On the free plan, the web service sleeps after a period of inactivity, so the first request afterwards can take 30 seconds or more. The free PostgreSQL database also expires after a limited period.

### Configuration

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `SESSION_SECRET` | yes in production | Secret used to sign session cookies |
| `NODE_ENV` | no | Set to `production` to enable secure cookies and TLS to the database |
| `DATABASE_SSL` | no | Force `true` or `false` |
| `NASA_CAD_URL` | no | Defaults to `https://ssd-api.jpl.nasa.gov/cad.api`. If you use a NASA API key, set this to the endpoint your key is issued for. |
| `NASA_API_KEY` | only if your NASA endpoint requires a key | Sent as the `api_key` query parameter on each NASA request. Set it in Render's Environment settings, not in the repository. |
| `NASA_TIMEOUT_MS` | no | Defaults to 8000 |

## API

All routes are under `/api`. Errors share one shape: `{ "error": { "message", "details?" } }`.

| Method | Path | Auth | Purpose | Success | Common errors |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/health` | no | Liveness and database check | 200 | 503 |
| POST | `/api/auth/register` | no | Create account and start session | 201 | 400, 409 |
| POST | `/api/auth/login` | no | Start session | 200 | 400, 401 |
| POST | `/api/auth/logout` | no | End session | 204 | |
| GET | `/api/auth/me` | yes | Current user | 200 | 401 |
| GET | `/api/approaches?dateMin&dateMax&distMax` | yes | NASA close approaches (cached 10 minutes) | 200 | 400, 502, 503 |
| GET | `/api/watchlist` | yes | List your saved approaches | 200 | 401 |
| POST | `/api/watchlist` | yes | Save an approach (returns a `Location` header) | 201 | 400, 409 |
| PUT | `/api/watchlist/:id` | yes | Update `status` and/or `notes` | 200 | 400, 404 |
| DELETE | `/api/watchlist/:id` | yes | Remove a saved approach | 204 | 404 |

Another user's watchlist item returns 404, not 403, so the API does not reveal which IDs exist.

## Project layout

```
server/src/
  index.js            boot: config check, migrations, listen, graceful shutdown
  app.js              Express app, sessions, static client, error handling
  routes/             URL → controller wiring and auth guards
  controllers/        request handling and HTTP status decisions
  models/             SQL queries and row → API mapping
  services/           NASA CAD client (parsing, caching, timeouts)
  middleware/         requireAuth, errorHandler
  utils/              validation, AppError, asyncHandler
  db/schema.sql       idempotent schema
client/src/
  App.jsx             routes (public auth pages, protected app pages)
  context/            session state
  pages/              Auth, Dashboard (NASA search), Watchlist (CRUD)
  components/         layout, route guard, alerts
```

## Reflection

### Design choices

**Frontend: React with Vite.** The app has several interactive screens that share state, such as the
login session and the watchlist. React's component model keeps each screen's UI and logic together, and
its state handling is simple enough for a project this size. Vite gives a fast development server and a
small production build. React Router handles the split between public pages (login, register) and
protected pages (approaches, watchlist), so the route guard is one component.

**Backend: layered Express structure.** Routes only map URLs to handlers and apply the login check.
Controllers decide what HTTP status to return. Models hold the SQL and convert database rows to the API's
camelCase shape. The NASA client is a separate service. This split keeps each file focused, and it let me
test real routes and real SQL while replacing only the outbound NASA call.

**Database schema.** There are three tables:

- `users` stores a lowercase username and a bcrypt password hash. The hash is never returned by the API.
- `watchlist_items` stores each saved approach, linked to its owner with `ON DELETE CASCADE`. A unique
  constraint on (user, object, approach time) stops duplicate saves even if two browser tabs submit at
  once. A `CHECK` constraint limits `status` to `watching`, `observed`, or `dismissed`. Distances use
  `NUMERIC` so they keep their precision.
- `session` is the store used by the session middleware, so logins survive server restarts.

Sessions live in PostgreSQL rather than in a JWT, so logging out takes effect immediately on the server.

### Challenges

- **Wrong dates from my own test fixture.** NASA returns approach times as Julian Dates. My fixture had
  Julian Date values that didn't match the calendar dates beside them, and the tests passed anyway
  because they didn't check timestamps. I corrected the fixture, added a test that converts a known Julian
  Date to a known calendar date, and added assertions on the timestamps.
- **Responsive tables.** My first mobile layout turned table rows into blocks. That can remove table
  meaning for screen readers in some browsers. I kept real table markup and made the table scroll inside
  its wrapper on phones.
- **Page scrolling sideways on phones.** A visually hidden label inside the table was positioned outside
  the scroll wrapper, which widened the whole page. Making the wrapper the positioning context fixed it.
  A browser test now checks for this.
- **Deployment failures.** I hit several, each with a clear cause:
  - The app exits at startup if `DATABASE_URL` or `SESSION_SECRET` is missing. Render only provides them
    when the service is created from the Blueprint, or when they are added in the dashboard.
  - Installs failed with `ENOLOCK` until the lockfiles were committed, because Render builds from GitHub.
  - Setting `NODE_ENV=production` made `npm ci` skip Vite, a development dependency, so the client build
    failed. The build command now installs dev dependencies explicitly.
- **Secure cookies behind a proxy.** Render terminates TLS in front of the app. The app trusts one proxy
  hop, so the `Secure` cookie flag is set correctly when the request arrived over HTTPS.
- **No network access to NASA during development.** The development environment could not reach NASA's
  host, so I tested the NASA integration against a local server that returns the same format. The live
  NASA call should be checked once against the real service.

### Learning outcomes

- Tests that replace only the outside world, such as NASA, catch more problems than tests that mock the
  database. They also show that fixtures must match real data.
- Authentication details matter more than the login form. Session rotation on login, cookie flags, and
  login errors that don't reveal whether a username exists all protect users.
- Accessibility is much easier to build in from the start: labelled fields, `role="alert"` for errors,
  `role="status"` for confirmations, a skip link, visible focus styles, and captions on data tables.
- Deployment depends on details outside the code. Environment variables, committed lockfiles, and which
  dependencies are installed in production all determine whether a build succeeds.

### Future work

- **Login rate limiting.** Limit repeated failed logins per IP address to slow down password guessing.
- **Shared cache.** The approaches cache lives in memory on one instance. A shared cache such as Redis
  would be needed to run several instances.
- **Automated browser tests.** The end-to-end checks I ran should become part of the test suite, so the
  UI is checked on every change.
- **Exact UTC times.** NASA reports times in TDB, which is close to UTC but not identical. A leap-second-aware
  conversion would make the times exact.
- **More watchlist features.** Email or in-app reminders before an approach, sorting and filtering, and
  pagination for long watchlists.
- **Account management.** Password change, account deletion, and a password reset flow.
