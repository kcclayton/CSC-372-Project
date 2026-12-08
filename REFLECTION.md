# Reflection

## Design choices

**One service, one origin.** The Express server serves the built React app as well as the API. Browsers
treat the UI and API as the same site, so session cookies are `HttpOnly` and `SameSite=Lax` with no CORS
configuration. It also means one Render web service and one database, which keeps the deployment simple to
reason about.

**Sessions in PostgreSQL, not JWTs.** A server-side session can be revoked on logout and is stored with the
rest of the data. A JWT in local storage would remain valid after logout until it expired. On login the
session id is regenerated to prevent session fixation. Login failures return the same message whether the
username exists or not, and bcrypt is run against a dummy hash for unknown users so response timing does
not reveal which accounts exist.

**Layered back end.** Routes only declare URLs and guards. Controllers decide status codes. Models own SQL
and map snake_case rows to the API's camelCase shape. The NASA client is a service, so the rest of the code
does not depend on NASA's wire format. This separation made the tests straightforward: they exercise real
routes and real SQL, and only the outbound HTTP call is replaced.

**Trusting NASA's column names, not positions.** The CAD API returns a `fields` list and rows of values.
The parser builds a name-to-index map from `fields`, so a reordered column would not silently shift values.
Unexpected shapes become a 502 instead of corrupt data.

**Errors have one shape and no leaks.** Every error is `{ error: { message, details } }`. Validation returns
field-level details. Upstream failures map to 503 (unreachable, with a friendly message) or 502 (bad
response). Unexpected errors log on the server and return a generic 500.

**Watchlist uniqueness at the database.** A unique constraint on (user, object, approach time) means two
browser tabs cannot create duplicates. The API turns the violation into a 409, which the UI treats as
"already saved".

## Challenges

- **Date handling.** NASA gives approach times as Julian Dates in TDB, a scale close to but not identical to
  UTC. I convert to ISO timestamps and label the times as approximate UTC in the UI. A hand-written test pins
  a known pair (JD 2461385.0 is 2026-12-10 12:00) because my first fixture had the wrong dates and the tests
  did not catch it. I then added an assertion on the timestamps.
- **Responsive tables.** My first mobile design turned table rows into blocks. That removes table semantics
  in some browsers, which would break screen-reader navigation. I kept real table markup and let the table
  scroll inside its wrapper on phones. An absolutely positioned visually hidden label also made the whole page
  scroll sideways until I made the wrapper its containing block. A browser test now checks for that.
- **Sandbox limits.** The environment I built in could not reach NASA's host, which its egress policy blocks.
  I did not route around that. The UI was tested against a local server that returns the same columnar format.
  The live NASA call has not been exercised from here.

## What I learned

- Tests that stub only the outside world (NASA) and run everything else for real caught more than mocked
  database tests would have. They also exposed the importance of matching fixtures to real data.
- Accessibility is easier to keep when it is built in from the start: labelled fields with `aria-describedby`
  for errors, `role="alert"` for failures versus `role="status"` for confirmations, a skip link, visible focus
  styles, and captions on data tables.
- Authentication details (session rotation, cookie flags, timing-safe failure paths) matter more than the
  login form itself.

## Known limitations and next steps

- No rate limiting on login. The next step is a per-IP limiter on `/api/auth/login`.
- Times depend on NASA's TDB to UTC approximation. Exact UTC would need a leap-second-aware conversion.
- The approaches cache is in memory per instance. A shared cache (for example Redis) would be needed if the
  service ran on several instances.
- The client has no automated browser tests in the repository. The end-to-end checks I ran are not yet part
  of the project's test suite.
