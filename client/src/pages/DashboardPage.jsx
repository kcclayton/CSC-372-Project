import { useCallback, useEffect, useState } from 'react';
import Alert from '../components/Alert';
import { api } from '../api/client';
import {
  addDays,
  approachKey,
  formatApproachDate,
  formatAu,
  formatKm,
  formatLunar,
  formatMagnitude,
  formatVelocity,
  toInputDate,
} from '../utils/format';

const DEFAULT_DIST_AU = '0.05';
const WINDOW_DAYS = 30;

export default function DashboardPage() {
  const [today] = useState(() => new Date());
  const [form, setForm] = useState(() => ({
    dateMin: toInputDate(today),
    dateMax: toInputDate(addDays(today, WINDOW_DAYS)),
    distMax: DEFAULT_DIST_AU,
  }));

  const [search, setSearch] = useState(null); // last successful response
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [savedKeys, setSavedKeys] = useState(() => new Set());
  const [notice, setNotice] = useState('');
  const [savingKey, setSavingKey] = useState(null);

  const runSearch = useCallback(async (query) => {
    setLoading(true);
    setError(null);
    setNotice('');
    try {
      const params = new URLSearchParams(query);
      const data = await api(`/approaches?${params.toString()}`);
      setSearch(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load the default window and the user's existing watchlist on first render.
  useEffect(() => {
    runSearch({ dateMin: form.dateMin, dateMax: form.dateMax, distMax: form.distMax });
    api('/watchlist')
      .then((data) => setSavedKeys(new Set(data.items.map(approachKey))))
      .catch(() => {
        /* Non-fatal: the save buttons will still work and report conflicts. */
      });
    // Runs once on mount by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    runSearch(form);
  }

  async function handleSave(item) {
    const key = approachKey(item);
    setSavingKey(key);
    setNotice('');
    setError(null);
    try {
      await api('/watchlist', {
        method: 'POST',
        body: {
          designation: item.designation,
          approachAt: item.approachAt,
          missDistanceAu: item.missDistanceAu,
          velocityKms: item.velocityKms,
          hMagnitude: item.hMagnitude,
        },
      });
      setSavedKeys((prev) => new Set(prev).add(key));
      setNotice(`Saved ${item.designation} to your watchlist.`);
    } catch (err) {
      if (err.status === 409) {
        setSavedKeys((prev) => new Set(prev).add(key));
        setNotice(`${item.designation} is already on your watchlist.`);
      } else {
        setError(err);
      }
    } finally {
      setSavingKey(null);
    }
  }

  const items = search?.items ?? [];

  return (
    <>
      <header className="page-header">
        <h1>Upcoming close approaches</h1>
        <p className="muted">
          Asteroids and comets passing Earth within the distance you choose, from NASA's Close-Approach Data
          service. Save the ones you want to follow.
        </p>
      </header>

      <section className="card" aria-labelledby="filter-heading">
        <h2 id="filter-heading">Search filters</h2>
        <form className="filter-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="dateMin">From</label>
            <input id="dateMin" name="dateMin" type="date" value={form.dateMin} onChange={handleChange} required />
          </div>
          <div className="field">
            <label htmlFor="dateMax">To</label>
            <input id="dateMax" name="dateMax" type="date" value={form.dateMax} onChange={handleChange} required />
          </div>
          <div className="field">
            <label htmlFor="distMax">Closest distance (AU)</label>
            <select id="distMax" name="distMax" value={form.distMax} onChange={handleChange}>
              <option value="0.01">0.01 AU (≈ 4 LD)</option>
              <option value="0.05">0.05 AU (≈ 19 LD)</option>
              <option value="0.1">0.1 AU (≈ 39 LD)</option>
              <option value="0.2">0.2 AU (≈ 78 LD)</option>
            </select>
          </div>
          <div className="filter-actions">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Searching…' : 'Search'}
            </button>
          </div>
        </form>
        <p className="hint">The search window can be up to 60 days.</p>
      </section>

      <Alert kind="error">{error && error.message}</Alert>
      <Alert kind="success">{notice}</Alert>

      <section className="card" aria-labelledby="results-heading" aria-busy={loading}>
        <div className="results-header">
          <h2 id="results-heading">Results</h2>
          {search && !loading && (
            <p className="muted" role="status">
              {search.count} {search.count === 1 ? 'approach' : 'approaches'} found
              {search.cached ? ' (from cache)' : ''}.
            </p>
          )}
        </div>

        {loading && !search && <p className="page-status">Loading approaches from NASA…</p>}

        {search && items.length === 0 && !loading && (
          <p className="empty-state">
            No approaches match these filters. Try a wider date range or a larger distance.
          </p>
        )}

        {items.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <caption className="visually-hidden">
                Close approaches from {search.query.dateMin} to {search.query.dateMax} within{' '}
                {search.query.distMax} AU
              </caption>
              <thead>
                <tr>
                  <th scope="col">Object</th>
                  <th scope="col">Closest approach</th>
                  <th scope="col">Miss distance</th>
                  <th scope="col">Speed</th>
                  <th scope="col">H magnitude</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const key = approachKey(item);
                  const saved = savedKeys.has(key);
                  const canSave = Boolean(item.designation && item.approachAt && item.missDistanceAu !== null);
                  return (
                    <tr key={key}>
                      <th scope="row">
                        {item.designation}
                      </th>
                      <td>{formatApproachDate(item.approachAt)}</td>
                      <td>
                        {formatAu(item.missDistanceAu)}
                        <span className="sub">
                          {formatKm(item.missDistanceKm)} · {formatLunar(item.missDistanceKm)}
                        </span>
                      </td>
                      <td>{formatVelocity(item.velocityKms)}</td>
                      <td>{formatMagnitude(item.hMagnitude)}</td>
                      <td>
                        {saved ? (
                          <span className="badge">Saved</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-small"
                            onClick={() => handleSave(item)}
                            disabled={!canSave || savingKey === key}
                            aria-label={`Save ${item.designation} approach on ${formatApproachDate(item.approachAt)} to watchlist`}
                          >
                            {savingKey === key ? 'Saving…' : 'Save'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {search && (
          <p className="hint">
            Source: {search.source}. Retrieved {formatApproachDate(search.fetchedAt)}.
          </p>
        )}
      </section>
    </>
  );
}
