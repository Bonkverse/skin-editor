// The beta's keyboard shortcuts, remembered in this browser: a preset plus
// the keys someone changed (src/keymap.js has the model).
import { parseShortcutPrefs } from "../keymap.js";

const KEY = "bv-editor-beta:shortcuts";

export function readShortcuts() {
  try {
    return parseShortcutPrefs(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return parseShortcutPrefs(null);
  }
}

export function writeShortcuts(v) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* lasts this visit only */
  }
}
