-- Idempotent schema. Safe to run on every boot.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(40)  NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- A user's saved close approaches ("watchlist").
CREATE TABLE IF NOT EXISTS watchlist_items (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  designation     VARCHAR(64)  NOT NULL,
  approach_at     TIMESTAMPTZ  NOT NULL,
  miss_distance_au NUMERIC(10,6) NOT NULL CHECK (miss_distance_au >= 0),
  miss_distance_km NUMERIC(14,2),
  velocity_kms    NUMERIC(10,3),
  h_magnitude     NUMERIC(6,2),
  status          VARCHAR(20)  NOT NULL DEFAULT 'watching'
                    CHECK (status IN ('watching', 'observed', 'dismissed')),
  notes           TEXT         NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  -- One user cannot save the same object's approach twice.
  CONSTRAINT watchlist_unique_approach UNIQUE (user_id, designation, approach_at)
);

CREATE INDEX IF NOT EXISTS idx_watchlist_items_user_id ON watchlist_items(user_id);

-- Session store used by connect-pg-simple (same DDL the library ships with).
CREATE TABLE IF NOT EXISTS "session" (
  "sid"    VARCHAR NOT NULL PRIMARY KEY,
  "sess"   JSON    NOT NULL,
  "expire" TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
