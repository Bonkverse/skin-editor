// Cloud drafts (RFC-0005 2B): the skin being edited, saved to the person's
// Bonkverse account as well as this browser, with versions to go back to.
// The server side is bonkverse skins/views/drafts.py (/api/drafts/).
//
// - The link: which cloud draft this browser's skin is, and the rev it last
//   saw, kept per account in localStorage. `dirty` means changes here haven't
//   reached the account yet (a closed tab, no connection).
// - On opening: `decideOnOpen` compares the link with the account's copy.
// - While editing: saves a moment after changes stop (the server keeps a
//   version every 10 minutes), and on Save (Ctrl+S) and Publish.
// - A save from an out-of-date copy (another tab or device) comes back as a
//   conflict: the person picks which copy to keep.
import { parseDraft, readOrigin, toDraft } from "./draft.js";

const LINK_KEY = "bv-editor-beta:cloud";
export const SAVE_DELAY = 2500; // ms after the last change

// ── The link ────────────────────────────────────────────────────────────
/** { id, rev, dirty } for this account, or null. */
export function readLink(account, storage = globalThis.localStorage) {
  try {
    const all = JSON.parse(storage.getItem(LINK_KEY)) || {};
    const l = all[account];
    return l && Number.isInteger(l.id) && Number.isInteger(l.rev) ? { id: l.id, rev: l.rev, dirty: !!l.dirty } : null;
  } catch {
    return null;
  }
}

export function writeLink(account, link, storage = globalThis.localStorage) {
  try {
    const all = JSON.parse(storage.getItem(LINK_KEY)) || {};
    if (link) all[account] = link;
    else delete all[account];
    storage.setItem(LINK_KEY, JSON.stringify(all));
  } catch {
    /* lasts this visit only */
  }
}

// ── What's sent and what comes back ─────────────────────────────────────
/** The editor's state as the server stores it. */
export function draftFields(state, code) {
  const body = new URLSearchParams();
  body.set("data", JSON.stringify(toDraft({ ...state, published: null, origin: null })));
  body.set("name", state.name);
  body.set("skin_code", code);
  if (state.published?.id) body.set("published", String(state.published.id));
  // Remix credit: the server keeps it from the draft's first save only.
  if (state.origin) body.set("origin", JSON.stringify(state.origin));
  return body;
}

/** A draft from the server as editor state ({ name, baseColor, shapes, published }), or null. */
export function fromServer(draft) {
  const parsed = draft?.data ? parseDraft(JSON.stringify(draft.data)) : null;
  if (!parsed) return null;
  return { ...parsed, name: draft.name || parsed.name, published: draft.published ?? null, origin: readOrigin(draft.origin) };
}

/** The skin itself (shapes and base colour), without its name or links. */
export function contentKey(state) {
  return JSON.stringify(toDraft({ ...state, name: "", published: null, origin: null }));
}

// A skin opened from a link (or new) isn't saved to the account until it's
// changed (owner, 2026-12-13). Its content when opened is kept here, so the
// Skins page doesn't upload an untouched copy from this browser either.
const FRESH_KEY = "bv-editor-beta:fresh";

export function markFresh(state, storage = globalThis.localStorage) {
  try {
    if (state) storage.setItem(FRESH_KEY, contentKey(state));
    else storage.removeItem(FRESH_KEY);
  } catch {
    // Storage blocked: an untouched copy may be saved; nothing is lost.
  }
}

/** True if `state` is still exactly the skin as it was opened. */
export function isUntouched(state, storage = globalThis.localStorage) {
  try {
    return !!state && storage.getItem(FRESH_KEY) === contentKey(state);
  } catch {
    return false;
  }
}

/** A key for "is this the same skin", to tell edits from loads. */
export function stateKey(state) {
  // Not the origin: it's filled in after opening (a lookup) and isn't an edit.
  return JSON.stringify(toDraft({ ...state, published: state.published ?? null, origin: null }));
}

/**
 * On opening the editor signed in: what to do with this browser's skin.
 * - link: this browser's link (or null); server: the account's copy of that
 *   draft (null if it's gone); hasWork: this browser's skin isn't empty.
 * Returns one of:
 *   { do: "create" }               upload this browser's skin as a new draft
 *   { do: "nothing" }              empty skin, nothing to upload yet
 *   { do: "push" }                 ours is newer: save it
 *   { do: "in-sync" }              same rev, nothing changed here
 *   { do: "take", draft }          changed elsewhere, not here: load theirs
 *   { do: "conflict", draft }      changed in both places: ask
 */
export function decideOnOpen({ link, server, hasWork }) {
  if (!link || !server) return hasWork ? { do: "create" } : { do: "nothing" };
  if (server.rev === link.rev) return link.dirty ? { do: "push" } : { do: "in-sync" };
  return link.dirty ? { do: "conflict", draft: server } : { do: "take", draft: server };
}
