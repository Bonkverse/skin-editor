// The shape panel's remembered choices in this browser: which category set
// it shows, and the shapes added most recently.
import { SETS, DEFAULT_SET } from "../engine/shapes/catalog.js";
import { TOTAL_BONK_SHAPES } from "../engine/bonk/constants.js";

const SET_KEY = "bv-editor-beta:shape-set";
const RECENT_KEY = "bv-editor-beta:recent-shapes";
export const RECENT_MAX = 8;

export function readSet(storage = globalThis.localStorage) {
  try {
    const v = storage.getItem(SET_KEY);
    return v && (v in SETS || v === "mine") ? v : DEFAULT_SET;
  } catch {
    return DEFAULT_SET;
  }
}

export function writeSet(set, storage = globalThis.localStorage) {
  try {
    storage.setItem(SET_KEY, set);
  } catch {
    // Blocked storage: the choice lasts this visit.
  }
}

export function readRecent(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list)
      ? list.filter((id) => Number.isInteger(id) && id >= 1 && id <= TOTAL_BONK_SHAPES).slice(0, RECENT_MAX)
      : [];
  } catch {
    return [];
  }
}

/** Put a shape first in Recent; returns the new list. */
export function pushRecent(list, id, storage = globalThis.localStorage) {
  const next = [id, ...list.filter((x) => x !== id)].slice(0, RECENT_MAX);
  try {
    storage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Blocked storage: Recent lasts this visit.
  }
  return next;
}
