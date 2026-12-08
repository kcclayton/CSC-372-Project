# NEO Close-Approach Tracker

A full-stack app for browsing upcoming close approaches of near-Earth objects using NASA's
Close-Approach Data API (SSD/CNEOS), and saving the ones you want to follow in a personal watchlist.

| Requirement | Where it lives |
| --- | --- |
| Responsive React frontend (client-side rendered) | `client/` (React 18 + Vite, React Router) |
| Node.js + Express API, 4+ routes incl. GET, POST, PUT, DELETE | `server/src/routes/`, `server/src/controllers/` |
| Routes → controllers → models architecture | `server/src/{routes,controllers,models}/` |
| Error handling and status codes | `server/src/middleware/errorHandler.js`, `server/src/utils/validate.js` |
| PostgreSQL with full CRUD | `server/src/db/schema.sql`, `server/src/models/watchlist.model.js` |
| External API integration | `server/src/services/nasaCad.service.js` |
| Login / logout | `server/src/controllers/auth.controller.js` (sessions in PostgreSQL) |
| Deployment on Render | `render.yaml` (Blueprint: web service + database) |

## API

All routes are under `/api`. Errors share one shape: `{ "error": { "message", "details?" } }`.

| Method | Path | Auth | Purpose | Success | Common errors |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/health` | no | Liveness and database check | 200 | 503 |
| POST | `/api/auth/register` | no | Create account and start session | 201 | 400, 409 |
| POST | `/api/auth/login` | no | Start session | 200 | 400, 401 |
| POST | `/api/auth/logout` | no | End session | 204 | |
| GET | `/api/auth/me` | yes | Current user | 200 | 401 |
| GET | `/api/approaches?dateMin&dateMax&distMax` | yes | NASA close approaches (cached 10 min) | 200 | 400, 502, 503 |
| GET | `/api/watchlist` | yes | List your saved approaches | 200 | 401 |
| POST | `/api/watchlist` | yes | Save an approach (returns `Location`) | 201 | 400, 409 |
| PUT | `/api/watchlist/:id` | yes | Update `status` and/or `notes` | 200 | 400, 404 |
| DELETE | `/api/watchlist/:id` | yes | Remove a saved approach | 204 | 404 |

Another user's watchlist item returns 404, not 403, so the API does not reveal which IDs exist.

## Running locally

Requirements: Node.js 20+ and PostgreSQL 14+.

```bash
createdb cad_tracker
cp server/.env.example server/.env        # then edit DATABASE_URL
npm run install:all
npm run dev:server                         # API on :3001 (creates tables on boot)
npm run dev:client                         # UI on :5173, proxies /api to :3001
```

Tests (integration tests against a real database; only the outbound NASA call is stubbed):

```bash
createdb cad_tracker_test
DATABASE_URL=postgres://localhost/cad_tracker_test npm test
```

## Deploying to Render

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository. Render reads `render.yaml`
   and creates the web service and the PostgreSQL database.
3. Wait for the first build to finish. The health check is `/api/health`.
4. Open the service URL. The app and the API share one origin, so session cookies need no extra setup.

Notes for the free plan: the web service sleeps after inactivity (the first request afterwards can take
30 seconds or more), and the free PostgreSQL database expires after a limited period. Upgrade either for
long-term use.

## Configuration

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Render injects it from the database in the blueprint |
| `SESSION_SECRET` | production | Render generates it in the blueprint |
| `NODE_ENV` | no | `production` enables secure cookies and TLS to the database |
| `DATABASE_SSL` | no | Force `true` or `false` |
| `NASA_CAD_URL` | no | Defaults to `https://ssd-api.jpl.nasa.gov/cad.api` |
| `NASA_TIMEOUT_MS` | no | Defaults to 8000 |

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
  db/schema.sql      idempotent schema
client/src/
  App.jsx             routes (public auth pages, protected app pages)
  context/            session state
  pages/              Auth, Dashboard (NASA search), Watchlist (CRUD)
  components/         layout, route guard, alerts
```

See [REFLECTION.md](REFLECTION.md) for design decisions and trade-offs.
