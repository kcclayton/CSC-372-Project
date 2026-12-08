const LUNAR_DISTANCE_KM = 384400;

export function formatApproachDate(iso) {
  if (!iso) return 'Unknown';
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }) + ' UTC';
}

export function formatAu(value) {
  return value === null || value === undefined ? '—' : `${value.toFixed(4)} AU`;
}

export function formatLunar(km) {
  if (km === null || km === undefined) return '—';
  return `${(km / LUNAR_DISTANCE_KM).toFixed(2)} LD`;
}

export function formatKm(km) {
  return km === null || km === undefined ? '—' : `${Math.round(km).toLocaleString()} km`;
}

export function formatVelocity(kms) {
  return kms === null || kms === undefined ? '—' : `${kms.toFixed(2)} km/s`;
}

export function formatMagnitude(h) {
  return h === null || h === undefined ? '—' : h.toFixed(1);
}

/** Stable key used to know whether an approach is already on the watchlist. */
export const approachKey = (item) => `${item.designation}|${item.approachAt}`;

/** yyyy-mm-dd in local time, for <input type="date">. */
export function toInputDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}
