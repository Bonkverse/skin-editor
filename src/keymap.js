// Keyboard shortcuts and drag modifiers (RFC-0005 1F).
//
// A keymap is { keys: { action: [combo, …] }, drag: { name: modifier|null } }.
// - A combo is a string like "Ctrl+Shift+Z", "R", "[", "ArrowLeft".
//   Ctrl also means ⌘ on a Mac. Shift is only written for letters, digits
//   and named keys: Shift+[ is written "{", since that's the key it types.
// - Drag modifiers are "shift", "ctrl", "alt" or null (off), checked while a
//   drag is going on, so Shift+click still adds to the selection.
//
// The current editor never sets a keymap, so it always gets DEFAULT_KEYMAP,
// which matches how its keys worked before 1F. The beta sets one from the
// person's saved choice (src/beta/shortcutPrefs.js).

/** Every action a key can do, in the order the Shortcuts dialog lists them. */
export const ACTIONS = [
  { id: "undo", label: "Undo", group: "Edit" },
  { id: "redo", label: "Redo", group: "Edit" },
  { id: "cut", label: "Cut", group: "Edit", beta: true },
  { id: "copy", label: "Copy", group: "Edit" },
  { id: "paste", label: "Paste in place", group: "Edit" },
  { id: "duplicate", label: "Duplicate", group: "Edit" },
  { id: "delete", label: "Delete", group: "Edit" },
  { id: "selectAll", label: "Select all", group: "Select", beta: true },
  { id: "deselect", label: "Deselect", group: "Select" },
  { id: "nudgeLeft", label: "Move left", group: "Move", shiftBig: true },
  { id: "nudgeRight", label: "Move right", group: "Move", shiftBig: true },
  { id: "nudgeUp", label: "Move up", group: "Move", shiftBig: true },
  { id: "nudgeDown", label: "Move down", group: "Move", shiftBig: true },
  { id: "rotateCw", label: "Rotate 5° clockwise", group: "Shape" },
  { id: "rotateCcw", label: "Rotate 5° anticlockwise", group: "Shape" },
  { id: "scaleDown", label: "Smaller", group: "Shape" },
  { id: "scaleUp", label: "Bigger", group: "Shape" },
  { id: "flipX", label: "Flip horizontally", group: "Shape" },
  { id: "flipY", label: "Flip vertically", group: "Shape" },
  { id: "eyedropper", label: "Pick a colour from the screen", group: "Shape", beta: true },
  { id: "editImage", label: "Edit the reference image", group: "View" },
  { id: "quickAdd", label: "Quick add a shape", group: "View", beta: true },
  { id: "togglePanels", label: "Hide or show panels", group: "View", beta: true },
  { id: "preview", label: "bonk.io preview", group: "View", beta: true },
  { id: "save", label: "Save a version", group: "Edit", beta: true },
  { id: "openSkins", label: "Your skins", group: "View", beta: true },
  { id: "help", label: "Help", group: "View", beta: true },
];

export const ACTION_IDS = ACTIONS.map((a) => a.id);

const DEFAULT_KEYS = {
  undo: ["Ctrl+Z"],
  redo: ["Ctrl+Y", "Ctrl+Shift+Z"],
  cut: ["Ctrl+X"],
  copy: ["Ctrl+C"],
  paste: ["Ctrl+V"],
  duplicate: ["Ctrl+D"],
  delete: ["Delete", "Backspace"],
  selectAll: ["Ctrl+A"],
  deselect: ["Escape"],
  nudgeLeft: ["ArrowLeft"],
  nudgeRight: ["ArrowRight"],
  nudgeUp: ["ArrowUp"],
  nudgeDown: ["ArrowDown"],
  rotateCw: ["R"],
  rotateCcw: ["Shift+R"],
  scaleDown: ["["],
  scaleUp: ["]"],
  flipX: ["X"],
  flipY: ["Y"],
  eyedropper: ["I"],
  editImage: ["O"],
  quickAdd: ["Q"],
  togglePanels: ["\\"],
  preview: ["P"],
  save: ["Ctrl+S"],
  openSkins: ["Ctrl+O"],
  help: ["?"],
};

/** What each drag modifier does, for the dialog. */
export const DRAG_MODIFIERS = [
  { id: "straight", label: "Move in a straight line", hint: "Keeps whichever direction you've moved more in" },
  { id: "lockY", label: "Move sideways only", hint: "Keeps Y" },
  { id: "lockX", label: "Move up and down only", hint: "Keeps X" },
  { id: "noSnap", label: "Don't snap while moving", hint: "To the middle lines and other shapes" },
  { id: "snapRotate", label: "Rotate in 15° steps", hint: "On the rotate handle" },
];
export const DRAG_IDS = DRAG_MODIFIERS.map((d) => d.id);
export const MODIFIER_KEYS = ["shift", "ctrl", "alt"];
// Modifiers that act at the same time (while moving) can't share a key.
const MOVE_GROUP = ["straight", "lockY", "lockX", "noSnap"];

/**
 * Presets. "bonkverse" is the default. "axis" is Zorro's: Shift keeps Y and
 * Ctrl keeps X while moving (feedback 2026-11, owner's call 2026-12-12).
 */
export const PRESETS = {
  bonkverse: {
    label: "Bonkverse",
    note: "Shift while moving keeps you in a straight line.",
    keys: DEFAULT_KEYS,
    drag: { straight: "shift", lockY: null, lockX: null, noSnap: "alt", snapRotate: "shift" },
  },
  axis: {
    label: "Axis lock",
    note: "Shift while moving keeps Y, Ctrl keeps X (Zorro's idea).",
    keys: DEFAULT_KEYS,
    drag: { straight: null, lockY: "shift", lockX: "ctrl", noSnap: "alt", snapRotate: "shift" },
  },
};
export const PRESET_IDS = Object.keys(PRESETS);

export const DEFAULT_KEYMAP = Object.freeze({ keys: DEFAULT_KEYS, drag: PRESETS.bonkverse.drag });

// ── The active keymap (set by the beta) ───────────────────────────
let active = DEFAULT_KEYMAP;
export function setKeymap(km) {
  active = km || DEFAULT_KEYMAP;
}
export function getKeymap() {
  return active;
}

// ── Combos ─────────────────────────────────────────────────────────
const NAMED = new Set([
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape", "Enter", "Tab",
  "Backspace", "Delete", "Home", "End", "PageUp", "PageDown", "Insert", "Space",
]);
const IGNORED = new Set(["Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock", "OS", "Dead", "Unidentified", "Process"]);

/** The key part of a keyboard event: "R", "7", "[", "ArrowLeft", "F2"… */
function keyName(e) {
  let k = e.key;
  if (!k || IGNORED.has(k)) return null;
  if (k === " ") return "Space";
  if (k.length === 1) {
    if (/[a-z]/i.test(k)) return k.toUpperCase();
    // Alt on a Mac types other characters (Alt+R is "®"): use the key's place.
    const code = e.code || "";
    if (e.altKey && /^Key[A-Z]$/.test(code)) return code.slice(3);
    if (e.altKey && /^Digit\d$/.test(code)) return code.slice(5);
    return k;
  }
  return k;
}

const shiftWritten = (k) => /^[A-Z0-9]$/.test(k) || NAMED.has(k) || /^F\d{1,2}$/.test(k);

/** "Ctrl+Shift+Z" for a keyboard event, or null for a lone modifier key. */
export function comboFromEvent(e) {
  const k = keyName(e);
  if (!k) return null;
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey && shiftWritten(k)) parts.push("Shift");
  parts.push(k);
  return parts.join("+");
}

/** A tidy combo string, or null if it isn't one. */
export function normalizeCombo(s) {
  if (typeof s !== "string" || !s) return null;
  const bits = s === "+" ? ["+"] : s.split("+");
  if (s.endsWith("++")) bits.splice(-2, 2, "+");
  const key = bits.pop();
  const mods = new Set(bits.map((b) => b.toLowerCase()));
  for (const m of mods) if (!["ctrl", "alt", "shift"].includes(m)) return null;
  const k = key.length === 1 && /[a-z]/i.test(key) ? key.toUpperCase() : key;
  if (!k || IGNORED.has(k)) return null;
  if (k.length > 1 && !NAMED.has(k) && !/^F\d{1,2}$/.test(k)) return null;
  const parts = [];
  if (mods.has("ctrl")) parts.push("Ctrl");
  if (mods.has("alt")) parts.push("Alt");
  if (mods.has("shift") && shiftWritten(k)) parts.push("Shift");
  parts.push(k);
  return parts.join("+");
}

const MAC_MODS = { Ctrl: "⌘", Alt: "⌥", Shift: "⇧" };

/** For showing a combo: ⌘⇧Z on a Mac, Ctrl+Shift+Z elsewhere, arrows as arrows. */
export function displayCombo(combo, mac = false) {
  const names = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Escape: "Esc", Delete: "Del", Backspace: "⌫" };
  return combo
    .split(/\+(?!$)/)
    .map((p) => (mac && MAC_MODS[p]) || names[p] || p)
    .join(mac ? "" : "+");
}

/**
 * Which action a keyboard event does, or null.
 * big: Shift was held on an action where Shift means ×10 (the arrows).
 */
export function matchAction(e, km = active) {
  const combo = comboFromEvent(e);
  if (!combo) return null;
  for (const id of ACTION_IDS) if (km.keys[id]?.includes(combo)) return { action: id, big: false };
  if (combo.includes("Shift+")) {
    const plain = combo.replace("Shift+", "");
    for (const a of ACTIONS) if (a.shiftBig && km.keys[a.id]?.includes(plain)) return { action: a.id, big: true };
  }
  return null;
}

/** Whether a drag modifier is held during a pointer event. */
export function held(ev, name, km = active) {
  const m = km.drag[name];
  if (m === "shift") return ev.shiftKey;
  if (m === "ctrl") return ev.ctrlKey || ev.metaKey;
  if (m === "alt") return ev.altKey;
  return false;
}

/**
 * A move of (dx, dy) with the axis modifiers applied.
 * Returns { dx, dy, keepX, keepY } — keepX/keepY say which axis is held still.
 */
export function constrainMove(ev, dx, dy, km = active) {
  let keepX = held(ev, "lockX", km);
  let keepY = held(ev, "lockY", km);
  if (!keepX && !keepY && held(ev, "straight", km)) {
    if (Math.abs(dx) >= Math.abs(dy)) keepY = true;
    else keepX = true;
  }
  return { dx: keepX ? 0 : dx, dy: keepY ? 0 : dy, keepX, keepY };
}

// ── Saved choices → a keymap ──────────────────────────────────────
/**
 * The person's saved choice: { preset, keys: { action: [combos] }, drag: { name: mod|null } }
 * where keys and drag hold only what they changed from the preset.
 */
export function parseShortcutPrefs(raw) {
  const out = { preset: "bonkverse", keys: {}, drag: {} };
  if (!raw || typeof raw !== "object") return out;
  if (PRESET_IDS.includes(raw.preset)) out.preset = raw.preset;
  if (raw.keys && typeof raw.keys === "object") {
    for (const id of ACTION_IDS) {
      const list = raw.keys[id];
      if (!Array.isArray(list)) continue;
      const clean = [...new Set(list.map(normalizeCombo).filter(Boolean))].slice(0, 3);
      out.keys[id] = clean;
    }
  }
  if (raw.drag && typeof raw.drag === "object") {
    for (const id of DRAG_IDS) {
      const m = raw.drag[id];
      if (m === null || MODIFIER_KEYS.includes(m)) out.drag[id] = m;
    }
  }
  return out;
}

export function keymapFromPrefs(prefs) {
  const p = parseShortcutPrefs(prefs);
  const preset = PRESETS[p.preset];
  return { keys: { ...preset.keys, ...p.keys }, drag: { ...preset.drag, ...p.drag } };
}

/**
 * Gives `action` the combo `combo` (replacing slot `slot`, or adding one), and
 * takes it off any other action. Returns { prefs, took: [action ids] }.
 */
export function bindKey(prefs, action, combo, slot = null) {
  const p = parseShortcutPrefs(prefs);
  const km = keymapFromPrefs(p);
  const keys = { ...p.keys };
  const took = [];
  for (const id of ACTION_IDS) {
    if (id === action) continue;
    if (km.keys[id]?.includes(combo)) {
      keys[id] = km.keys[id].filter((c) => c !== combo);
      took.push(id);
    }
  }
  const mine = [...(km.keys[action] || [])];
  if (slot !== null && slot < mine.length) mine[slot] = combo;
  else mine.push(combo);
  keys[action] = [...new Set(mine)].slice(0, 3);
  return { prefs: tidy({ ...p, keys }), took };
}

/** Takes one combo off an action. */
export function unbindKey(prefs, action, combo) {
  const p = parseShortcutPrefs(prefs);
  const km = keymapFromPrefs(p);
  return tidy({ ...p, keys: { ...p.keys, [action]: km.keys[action].filter((c) => c !== combo) } });
}

/**
 * Sets a drag modifier; another modifier that acts at the same time and used
 * that key is turned off. Returns { prefs, took: [drag ids] }.
 */
export function bindDrag(prefs, name, mod) {
  const p = parseShortcutPrefs(prefs);
  const km = keymapFromPrefs(p);
  const drag = { ...p.drag, [name]: mod };
  const took = [];
  if (mod && MOVE_GROUP.includes(name)) {
    for (const other of MOVE_GROUP) {
      if (other !== name && km.drag[other] === mod) {
        drag[other] = null;
        took.push(other);
      }
    }
  }
  return { prefs: tidy({ ...p, drag }), took };
}

/** Switches preset and drops the person's changes. */
export function choosePreset(id) {
  return { preset: PRESET_IDS.includes(id) ? id : "bonkverse", keys: {}, drag: {} };
}

/** Drops changes that match the preset anyway, so "changed" stays honest. */
function tidy(p) {
  const preset = PRESETS[p.preset];
  const keys = {};
  for (const [id, list] of Object.entries(p.keys)) {
    if (JSON.stringify(list) !== JSON.stringify(preset.keys[id])) keys[id] = list;
  }
  const drag = {};
  for (const [id, m] of Object.entries(p.drag)) if (m !== preset.drag[id]) drag[id] = m;
  return { preset: p.preset, keys, drag };
}

export function isChanged(prefs) {
  const p = parseShortcutPrefs(prefs);
  return Object.keys(p.keys).length > 0 || Object.keys(p.drag).length > 0;
}

// ── Labels for hints and tooltips ─────────────────────────────────
export const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");

/** The first key for an action, ready to show ("Ctrl+Z", "⌘Z"), or null. */
export function keyFor(id, km = active, mac = IS_MAC) {
  const c = km.keys[id]?.[0];
  return c ? displayCombo(c, mac) : null;
}

/** A drag modifier's key, ready to show ("Shift", "⌘"), or null when off. */
export function modFor(name, km = active, mac = IS_MAC) {
  const m = km.drag[name];
  if (!m) return null;
  if (m === "ctrl") return mac ? "⌘" : "Ctrl";
  if (m === "alt") return mac ? "⌥" : "Alt";
  return "Shift";
}

/** "Back to the shapes · Esc or O": a label with the keys for some actions. */
export function titleWith(label, ...actions) {
  const keys = actions.map((a) => keyFor(a)).filter(Boolean);
  return keys.length ? `${label} · ${keys.join(" or ")}` : label;
}
