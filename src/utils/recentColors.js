// src/utils/recentColors.js
// Module-level ring buffer of the colours last used, most recent first, max 10.
// The current editor keeps it for the session only; the beta loads and saves
// it (browser, and the account when signed in) with setRecentColors and
// subscribeRecentColors (src/beta/useRecentColours.js).

const MAX = 10;
const recent = [];
const listeners = new Set();

export function pushRecentColor(hex) {
  if (!hex || hex.length < 4) return;
  const norm = hex.toLowerCase();
  const idx = recent.indexOf(norm);
  if (idx !== -1) recent.splice(idx, 1);
  recent.unshift(norm);
  if (recent.length > MAX) recent.pop();
  listeners.forEach(fn => fn([...recent]));
}

/** Replace the whole list (the beta, loading a saved one). */
export function setRecentColors(list) {
  recent.splice(0, recent.length, ...list.slice(0, MAX));
  listeners.forEach(fn => fn([...recent]));
}

export function getRecentColors() {
  return [...recent];
}

export function subscribeRecentColors(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}