// Browser autosave for the beta editor (RFC-0005 phase 0.4).
//
// The skin being edited (name, base colour, shapes) is kept in localStorage,
// so it survives a refresh or a closed tab without an account. Cloud drafts
// with versions come in phase 2. Undo history isn't saved.
//
// Anything read back is checked shape by shape: storage can hold an old
// format, a half-written value or something another script put there.
import { TOTAL_BONK_SHAPES } from "../engine/bonk/constants.js";
import { MAX_IMPORT_LAYERS } from "../engine/bonk/importSkin.js";

export const DRAFT_KEY = "bv-editor-beta:draft";
export const PREVIOUS_KEY = "bv-editor-beta:previous-draft";
const VERSION = 1;

export const DEFAULT_NAME = "Untitled Skin";
export const DEFAULT_BASE = "#448aff"; // bonk.io's default base colour

const HEX = /^#[0-9a-f]{6}$/i;
const finite = (v) => typeof v === "number" && Number.isFinite(v);

/** The parts of an editor shape worth keeping. */
function keepShape(s) {
  return {
    id: s.id,
    x: s.x,
    y: s.y,
    angle: s.angle,
    scale: s.scale,
    flipX: !!s.flipX,
    flipY: !!s.flipY,
    locked: !!s.locked,
    hidden: !!s.hidden,
    color: s.color,
    // A layer's own name (right-click → Rename), never in the skin code.
    ...(typeof s.label === "string" && s.label.trim() ? { label: s.label.trim().slice(0, 40) } : {}),
  };
}

/**
 * Shapes from a skin code, without any bonk.io doesn't have (a damaged code,
 * e.g. shape 1404; bonk.io would show a circle there). { shapes, unknown }:
 * `unknown` lists the left-out shape numbers, for a note.
 */
export function withoutUnknownShapes(shapes) {
  const known = (s) => Number.isInteger(s.id) && s.id >= 1 && s.id <= TOTAL_BONK_SHAPES;
  return { shapes: shapes.filter(known), unknown: shapes.filter((s) => !known(s)).map((s) => s.id) };
}

/** What to say about shapes left out by withoutUnknownShapes, or null. */
export function unknownShapesNote(unknown) {
  if (!unknown.length) return null;
  const which = unknown.length === 1 ? `shape ${unknown[0]}` : `${unknown.length} shapes (${unknown.join(", ")})`;
  return `Left out ${which}: bonk.io has no such shape, so this skin's code is damaged`;
}

/** One stored shape, checked; null if it can't be a shape. */
function readShape(s) {
  if (!s || typeof s !== "object") return null;
  if (!Number.isInteger(s.id) || s.id < 1 || s.id > TOTAL_BONK_SHAPES) return null;
  if (![s.x, s.y, s.angle, s.scale].every(finite)) return null;
  if (typeof s.color !== "string" || !HEX.test(s.color)) return null;
  return keepShape(s);
}

/**
 * The published skin a draft is linked to (RFC-0005 2A): after Publish, the
 * next Publish can update it. { id, name } or null.
 */
function readPublished(p) {
  if (!p || typeof p !== "object" || !Number.isInteger(p.id) || p.id < 1) return null;
  return { id: p.id, name: typeof p.name === "string" ? p.name.slice(0, 100) : "" };
}

/**
 * Where a skin opened from someone else's started (RFC-0005 2C): remix
 * credit. { skin: id, name, creator } for a Bonkverse skin, or
 * { link, name, creator } for a BonkLeagues one; null otherwise.
 */
export function readOrigin(o) {
  if (!o || typeof o !== "object") return null;
  const text = (v) => (typeof v === "string" ? v.slice(0, 100) : "");
  if (Number.isInteger(o.skin) && o.skin > 0) return { skin: o.skin, name: text(o.name), creator: text(o.creator) };
  if (typeof o.link === "string" && /^https:\/\/bonkleagues\.io\//.test(o.link) && o.link.length <= 500)
    return { link: o.link, name: text(o.name), creator: text(o.creator) };
  return null;
}

/** "Remix of “Name” by Creator" (on BonkLeagues), for an origin. */
export function originText(o) {
  if (!o) return "";
  const name = o.name ? `“${o.name}”` : "a skin";
  return `Remix of ${name}${o.creator ? ` by ${o.creator}` : ""}${o.link ? " on BonkLeagues" : ""}`;
}

/** Editor state → what's stored. */
export function toDraft({ name, baseColor, shapes, published = null, origin = null }) {
  const out = { v: VERSION, name, baseColor, shapes: shapes.map(keepShape) };
  const link = readPublished(published);
  if (link) out.published = link;
  const from = readOrigin(origin);
  if (from) out.origin = from;
  return out;
}

/**
 * A stored value → { name, baseColor, shapes, published, origin }, or null if there's nothing
 * usable. Bad shapes are dropped and the rest kept.
 */
export function parseDraft(raw) {
  if (typeof raw !== "string" || raw === "") return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || data.v !== VERSION || !Array.isArray(data.shapes)) return null;
  return {
    name: typeof data.name === "string" && data.name.trim() ? data.name.slice(0, 40) : DEFAULT_NAME,
    baseColor: typeof data.baseColor === "string" && HEX.test(data.baseColor) ? data.baseColor.toLowerCase() : DEFAULT_BASE,
    shapes: data.shapes.slice(0, MAX_IMPORT_LAYERS).map(readShape).filter(Boolean),
    published: readPublished(data.published),
    origin: readOrigin(data.origin),
  };
}

/** True if the draft has nothing in it worth keeping. */
export function isEmptyDraft(d) {
  return !d || d.shapes.length === 0;
}

/** True if two drafts would draw the same skin (name aside). */
export function sameSkin(a, b) {
  return (
    !!a &&
    !!b &&
    a.baseColor === b.baseColor &&
    JSON.stringify(a.shapes.map(keepShape)) === JSON.stringify(b.shapes.map(keepShape))
  );
}

/** Read a draft; null if none, unusable or storage is blocked. */
export function readDraft(key = DRAFT_KEY, storage = globalThis.localStorage) {
  try {
    return parseDraft(storage.getItem(key));
  } catch {
    return null;
  }
}

/** Save a draft; false if storage is blocked or full. */
export function writeDraft(state, key = DRAFT_KEY, storage = globalThis.localStorage) {
  try {
    storage.setItem(key, JSON.stringify(toDraft(state)));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(key, storage = globalThis.localStorage) {
  try {
    storage.removeItem(key);
  } catch {
    // Blocked storage has nothing to clear.
  }
}
