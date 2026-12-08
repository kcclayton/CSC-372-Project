import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../components/Alert';
import { api } from '../api/client';
import {
  formatApproachDate,
  formatAu,
  formatKm,
  formatLunar,
  formatVelocity,
} from '../utils/format';

const STATUS_OPTIONS = [
  { value: 'watching', label: 'Watching' },
  { value: 'observed', label: 'Observed' },
  { value: 'dismissed', label: 'Dismissed' },
];
const NOTES_MAX = 1000;

function WatchlistRow({ item, onChanged, onRemoved, onError }) {
  const [editing, setEditing] = useState(false);
  const [notesDraft, setNotesDraft] = useState(item.notes);
  const [busy, setBusy] = useState(false);
  const statusId = `status-${item.id}`;
  const notesId = `notes-${item.id}`;

  async function updateStatus(status) {
    setBusy(true);
    try {
      const data = await api(`/watchlist/${item.id}`, { method: 'PUT', body: { status } });
      onChanged(data.item);
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await api(`/watchlist/${item.id}`, { method: 'PUT', body: { notes: notesDraft } });
      onChanged(data.item);
      setEditing(false);
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove ${item.designation} from your watchlist?`)) return;
    setBusy(true);
    try {
      await api(`/watchlist/${item.id}`, { method: 'DELETE' });
      onRemoved(item.id);
    } catch (err) {
      onError(err);
      setBusy(false);
    }
  }

  return (
    <tr>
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
      <td>
        <label htmlFor={statusId} className="visually-hidden">
          Status for {item.designation}
        </label>
        <select
          id={statusId}
          value={item.status}
          onChange={(e) => updateStatus(e.target.value)}
          disabled={busy}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </td>
      <td>
        {editing ? (
          <form onSubmit={saveNotes} className="notes-form">
            <label htmlFor={notesId} className="visually-hidden">
              Notes for {item.designation}
            </label>
            <textarea
              id={notesId}
              value={notesDraft}
              maxLength={NOTES_MAX}
              rows={3}
              onChange={(e) => setNotesDraft(e.target.value)}
            />
            <p className="hint">
              {notesDraft.length}/{NOTES_MAX}
            </p>
            <div className="row-actions">
              <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
                Save notes
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-small"
                onClick={() => {
                  setNotesDraft(item.notes);
                  setEditing(false);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <p className="notes-text">{item.notes || <span className="muted">No notes yet</span>}</p>
            <button type="button" className="btn btn-secondary btn-small" onClick={() => setEditing(true)}>
              Edit notes<span className="visually-hidden"> for {item.designation}</span>
            </button>
          </>
        )}
      </td>
      <td>
        <button type="button" className="btn btn-danger btn-small" onClick={remove} disabled={busy}>
          Remove<span className="visually-hidden"> {item.designation}</span>
        </button>
      </td>
    </tr>
  );
}

export default function WatchlistPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api('/watchlist')
      .then((data) => {
        if (active) setItems(data.items);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleChanged(updated) {
    setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setNotice(`Updated ${updated.designation}.`);
    setError(null);
  }

  function handleRemoved(id) {
    setItems((prev) => prev.filter((item) => item.id !== id));
    setNotice('Removed from your watchlist.');
    setError(null);
  }

  return (
    <>
      <header className="page-header">
        <h1>My watchlist</h1>
        <p className="muted">Approaches you saved. Update the status and notes as you follow each one.</p>
      </header>

      <Alert kind="error">{error && error.message}</Alert>
      <Alert kind="success">{notice}</Alert>

      <section className="card" aria-labelledby="watchlist-heading" aria-busy={loading}>
        <h2 id="watchlist-heading" className="visually-hidden">
          Saved approaches
        </h2>

        {loading && <p className="page-status">Loading your watchlist…</p>}

        {!loading && items.length === 0 && !error && (
          <div className="empty-state">
            <p>Your watchlist is empty.</p>
            <p>
              <Link to="/">Find upcoming approaches</Link> and save the ones you want to follow.
            </p>
          </div>
        )}

        {items.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <caption className="visually-hidden">Approaches saved to your watchlist</caption>
              <thead>
                <tr>
                  <th scope="col">Object</th>
                  <th scope="col">Closest approach</th>
                  <th scope="col">Miss distance</th>
                  <th scope="col">Speed</th>
                  <th scope="col">Status</th>
                  <th scope="col">Notes</th>
                  <th scope="col">
                    <span className="visually-hidden">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <WatchlistRow
                    key={item.id}
                    item={item}
                    onChanged={handleChanged}
                    onRemoved={handleRemoved}
                    onError={setError}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
