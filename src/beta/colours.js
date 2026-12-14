// Colour helpers for the beta's Colours panel (RFC-0005 phase 3A): the
// colours a skin uses, shifting many colours together, and the recent
// colours list. Pure (no React, no browser), so Node tests can load it.

const HEX = /^#[0-9a-f]{6}$/;

/** "#ABC123" → "#abc123"; null for anything that isn't a 6-digit hex. */
export function normalHex(value) {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  return HEX.test(v) ? v : null;
}

/**
 * The colours this skin uses, for the "In this skin" swatches: the ball's
 * base colour first, then the shapes' colours, most used first (ties keep
 * layer order from the top). Hidden shapes aren't in the skin, so they're
 * left out. At most `max`.
 */
export function skinColours(shapes, baseColor, max = 16) {
  const counts = new Map();
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    if (s.hidden) continue;
    const c = normalHex(s.color);
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const base = normalHex(baseColor);
  const byUse = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const out = base ? [base, ...byUse.filter((c) => c !== base)] : byUse;
  return out.slice(0, max);
}

// ── HSB (hue 0–360, saturation and brightness 0–100) ─────────────────

export function hexToHsb(hex) {
  const v = normalHex(hex) ?? "#000000";
  const r = parseInt(v.slice(1, 3), 16) / 255;
  const g = parseInt(v.slice(3, 5), 16) / 255;
  const b = parseInt(v.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? (d / max) * 100 : 0, b: max * 100 };
}

export function hsbToHex({ h, s, b }) {
  const sat = s / 100;
  const val = b / 100;
  const c = val * sat;
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const [r, g, bl] =
    hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  const m = val - c;
  const part = (n) => Math.round((n + m) * 255).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(bl)}`;
}

const clamp = (n) => Math.min(100, Math.max(0, n));

/**
 * One colour moved by `shift` = { hue: degrees, sat: points, bright:
 * points } (each may be 0 or missing). Hue goes round the wheel;
 * saturation and brightness stop at 0 and 100. Greys have no hue, so a hue
 * shift leaves them grey.
 */
export function shiftHex(hex, shift) {
  const { hue = 0, sat = 0, bright = 0 } = shift ?? {};
  const c = normalHex(hex);
  if (!c || (!hue && !sat && !bright)) return c ?? hex;
  const { h, s, b } = hexToHsb(c);
  return hsbToHex({ h: h + hue, s: clamp(s + sat), b: clamp(b + bright) });
}

export function isNoShift(shift) {
  return !shift || (!shift.hue && !shift.sat && !shift.bright);
}

/**
 * The shapes with the colours of `indices` (all of them when null) shifted.
 * Locked shapes stay as they are. Returns the same array when nothing
 * changed.
 */
export function shiftShapes(shapes, indices, shift) {
  if (isNoShift(shift)) return shapes;
  const pick = indices ? new Set(indices) : null;
  let changed = false;
  const next = shapes.map((s, i) => {
    if ((pick && !pick.has(i)) || s.locked) return s;
    const color = shiftHex(s.color, shift);
    if (color === s.color) return s;
    changed = true;
    return { ...s, color };
  });
  return changed ? next : shapes;
}

/** How many of `indices` (all when null) a shift would change: not locked. */
export function shiftableCount(shapes, indices) {
  const list = indices ? indices.map((i) => shapes[i]).filter(Boolean) : shapes;
  return list.filter((s) => !s.locked).length;
}

// ── Recent colours ──────────────────────────────────────────────────

export const MAX_RECENT = 10;

/** Clean a stored or received list: hex colours, no repeats, newest 10. */
export function cleanRecent(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    const c = normalHex(item);
    if (c && !out.includes(c)) out.push(c);
  }
  return out.slice(0, MAX_RECENT);
}

/**
 * Signing in: the account's list first (it's what this person used last,
 * anywhere), then any of this browser's colours it doesn't have.
 */
export function mergeRecent(account, browser) {
  return cleanRecent([...cleanRecent(account), ...cleanRecent(browser)]);
}

export function sameList(a, b) {
  return a.length === b.length && a.every((c, i) => c === b[i]);
}
