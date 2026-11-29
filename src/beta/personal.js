// "Mine": a person's own shape categories, names and tags (RFC-0005 1B).
//
// Kept in this browser for now; it moves to the Bonkverse account with cloud
// drafts in phase 2, and the format is plain data so a set can be shared
// later. Nothing here is reviewed: it's only ever shown to its owner.
//
// Everything read back is checked, like draft.js: storage can hold an old
// format or something another script put there.
import { TOTAL_BONK_SHAPES } from "../engine/bonk/constants.js";
import { shapeName } from "../engine/shapes/catalog.js";

export const PERSONAL_KEY = "bv-editor-beta:mine";
const VERSION = 1;

export const LIMITS = { name: 40, tag: 24, tagsPerShape: 12, categories: 50, categoryName: 40 };

export const EMPTY = Object.freeze({ names: {}, tags: {}, categories: [] });

const isShape = (id) => Number.isInteger(id) && id >= 1 && id <= TOTAL_BONK_SHAPES;
const clean = (s, max) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Tags typed as "one, two , Three" → ["one", "two", "three"], no repeats. */
export function parseTags(text) {
  const out = [];
  for (const raw of String(text).split(",")) {
    const t = clean(raw, LIMITS.tag).toLowerCase();
    if (t && !out.includes(t)) out.push(t);
  }
  return out.slice(0, LIMITS.tagsPerShape);
}

/** A stored value → checked personal data (EMPTY if nothing usable). */
export function parsePersonal(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY;
  }
  if (!data || data.v !== VERSION) return EMPTY;

  const names = {};
  for (const [k, v] of Object.entries(data.names ?? {})) {
    const id = Number(k);
    const name = clean(v, LIMITS.name);
    if (isShape(id) && name) names[id] = name;
  }
  const tags = {};
  for (const [k, v] of Object.entries(data.tags ?? {})) {
    const id = Number(k);
    const list = Array.isArray(v) ? parseTags(v.join(",")) : [];
    if (isShape(id) && list.length) tags[id] = list;
  }
  const categories = [];
  const seen = new Set();
  for (const c of Array.isArray(data.categories) ? data.categories : []) {
    const name = clean(c?.name, LIMITS.categoryName);
    if (!name || typeof c.id !== "string" || seen.has(c.id)) continue;
    seen.add(c.id);
    const shapes = [...new Set((Array.isArray(c.shapes) ? c.shapes : []).filter(isShape))];
    categories.push({ id: c.id, name, shapes });
    if (categories.length === LIMITS.categories) break;
  }
  return { names, tags, categories };
}

export function readPersonal(storage = globalThis.localStorage) {
  try {
    return parsePersonal(storage.getItem(PERSONAL_KEY));
  } catch {
    return EMPTY;
  }
}

export function writePersonal(p, storage = globalThis.localStorage) {
  try {
    storage.setItem(PERSONAL_KEY, JSON.stringify({ v: VERSION, ...p }));
    return true;
  } catch {
    return false;
  }
}

/** What a shape is called for this person: their name, else Bonkverse's. */
export function displayName(id, p = EMPTY) {
  return p.names[id] || shapeName(id);
}

// ── Changes. Each returns new data; nothing is changed in place. ─────────

export function setName(p, id, name) {
  const names = { ...p.names };
  const v = clean(name, LIMITS.name);
  // The Bonkverse name typed back counts as "no name of my own".
  if (v && v !== shapeName(id)) names[id] = v;
  else delete names[id];
  return { ...p, names };
}

export function setTags(p, id, text) {
  const tags = { ...p.tags };
  const list = parseTags(text);
  if (list.length) tags[id] = list;
  else delete tags[id];
  return { ...p, tags };
}

let counter = 0;
function newId() {
  counter += 1;
  return `c${Date.now().toString(36)}${counter.toString(36)}`;
}

/** Adds a category; returns [data, its id] (id null if it can't be added). */
export function addCategory(p, name, shapes = []) {
  const n = clean(name, LIMITS.categoryName);
  if (!n || p.categories.length >= LIMITS.categories) return [p, null];
  const id = newId();
  return [{ ...p, categories: [...p.categories, { id, name: n, shapes: shapes.filter(isShape) }] }, id];
}

export function renameCategory(p, catId, name) {
  const n = clean(name, LIMITS.categoryName);
  if (!n) return p;
  return { ...p, categories: p.categories.map((c) => (c.id === catId ? { ...c, name: n } : c)) };
}

export function deleteCategory(p, catId) {
  return { ...p, categories: p.categories.filter((c) => c.id !== catId) };
}

/** Puts a shape in or takes it out of one of the person's categories. */
export function toggleInCategory(p, catId, id) {
  return {
    ...p,
    categories: p.categories.map((c) => {
      if (c.id !== catId) return c;
      return c.shapes.includes(id) ? { ...c, shapes: c.shapes.filter((x) => x !== id) } : { ...c, shapes: [...c.shapes, id] };
    }),
  };
}
