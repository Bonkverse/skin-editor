// src/keymap.js: keyboard shortcuts and drag modifiers (RFC-0005 1F).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ACTION_IDS,
  DEFAULT_KEYMAP,
  PRESETS,
  bindDrag,
  bindKey,
  choosePreset,
  comboFromEvent,
  constrainMove,
  displayCombo,
  held,
  isChanged,
  keymapFromPrefs,
  matchAction,
  normalizeCombo,
  parseShortcutPrefs,
  unbindKey,
} from "../src/keymap.js";

const key = (k, mods = {}, code = "") => ({ key: k, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

test("every action has a default key, and presets cover every action", () => {
  for (const id of ACTION_IDS) assert.ok(DEFAULT_KEYMAP.keys[id]?.length, id);
  for (const p of Object.values(PRESETS)) for (const id of ACTION_IDS) assert.ok(p.keys[id], id);
});

test("combos from key events", () => {
  assert.equal(comboFromEvent(key("z", { ctrlKey: true })), "Ctrl+Z");
  assert.equal(comboFromEvent(key("z", { metaKey: true })), "Ctrl+Z"); // ⌘ on a Mac
  assert.equal(comboFromEvent(key("Z", { ctrlKey: true, shiftKey: true })), "Ctrl+Shift+Z");
  assert.equal(comboFromEvent(key("R", { shiftKey: true })), "Shift+R");
  assert.equal(comboFromEvent(key("{", { shiftKey: true })), "{"); // Shift is in the character
  assert.equal(comboFromEvent(key("ArrowLeft", { shiftKey: true })), "Shift+ArrowLeft");
  assert.equal(comboFromEvent(key("®", { altKey: true }, "KeyR")), "Alt+R"); // Option+R on a Mac
  assert.equal(comboFromEvent(key(" ")), "Space");
  assert.equal(comboFromEvent(key("Shift", { shiftKey: true })), null);
  assert.equal(comboFromEvent(key("Control", { ctrlKey: true })), null);
});

test("the default keymap does what the editor's keys always did", () => {
  const m = (k, mods) => matchAction(key(k, mods), DEFAULT_KEYMAP);
  assert.deepEqual(m("z", { ctrlKey: true }), { action: "undo", big: false });
  assert.equal(m("y", { ctrlKey: true }).action, "redo");
  assert.equal(m("Z", { ctrlKey: true, shiftKey: true }).action, "redo");
  assert.equal(m("c", { metaKey: true }).action, "copy");
  assert.equal(m("Delete").action, "delete");
  assert.equal(m("Backspace").action, "delete");
  assert.equal(m("Escape").action, "deselect");
  assert.deepEqual(m("ArrowLeft"), { action: "nudgeLeft", big: false });
  assert.deepEqual(m("ArrowLeft", { shiftKey: true }), { action: "nudgeLeft", big: true });
  assert.equal(m("r").action, "rotateCw");
  assert.equal(m("R", { shiftKey: true }).action, "rotateCcw");
  assert.equal(m("[").action, "scaleDown");
  assert.equal(m("]").action, "scaleUp");
  assert.equal(m("x").action, "flipX");
  assert.equal(m("o").action, "editImage");
  assert.equal(m("q").action, "quickAdd");
  assert.equal(m("\\").action, "togglePanels");
  assert.equal(m("p").action, "preview");
  assert.equal(m("k"), null);
  // Ctrl+X is Cut, which only the beta does (the current editor ignores it).
  assert.equal(m("x", { ctrlKey: true }).action, "cut");
  assert.equal(m("x", { altKey: true }), null);
});

test("normalizing saved combos", () => {
  assert.equal(normalizeCombo("ctrl+shift+z"), "Ctrl+Shift+Z");
  assert.equal(normalizeCombo("Shift+Ctrl+Z"), "Ctrl+Shift+Z");
  assert.equal(normalizeCombo("Shift+["), "["); // Shift isn't written for symbols
  assert.equal(normalizeCombo("Ctrl++"), "Ctrl++");
  assert.equal(normalizeCombo("Hyper+Z"), null);
  assert.equal(normalizeCombo("Ctrl+Shift"), null);
  assert.equal(normalizeCombo("Ctrl+Banana"), null);
  assert.equal(normalizeCombo(""), null);
});

test("displaying combos", () => {
  assert.equal(displayCombo("Ctrl+Shift+Z"), "Ctrl+Shift+Z");
  assert.equal(displayCombo("Ctrl+Shift+Z", true), "⌘⇧Z");
  assert.equal(displayCombo("ArrowLeft"), "←");
  assert.equal(displayCombo("Ctrl++"), "Ctrl++");
});

test("bad saved prefs fall back to the Bonkverse preset", () => {
  assert.deepEqual(parseShortcutPrefs(null), { preset: "bonkverse", keys: {}, drag: {} });
  const p = parseShortcutPrefs({ preset: "nope", keys: { undo: ["ctrl+u", 5], nope: ["X"] }, drag: { lockX: "meta", lockY: null } });
  assert.deepEqual(p, { preset: "bonkverse", keys: { undo: ["Ctrl+U"] }, drag: { lockY: null } });
});

test("rebinding moves a key off the action that had it", () => {
  const { prefs, took } = bindKey(choosePreset("bonkverse"), "flipY", "Ctrl+D");
  assert.deepEqual(took, ["duplicate"]);
  const km = keymapFromPrefs(prefs);
  assert.deepEqual(km.keys.flipY, ["Y", "Ctrl+D"]);
  assert.deepEqual(km.keys.duplicate, []);
  assert.equal(matchAction(key("d", { ctrlKey: true }), km).action, "flipY");
  assert.ok(isChanged(prefs));
});

test("replacing a slot, removing a key, and putting it back tidies up", () => {
  let p = bindKey(choosePreset("bonkverse"), "flipX", "H", 0).prefs;
  assert.deepEqual(keymapFromPrefs(p).keys.flipX, ["H"]);
  p = bindKey(p, "flipX", "X", 0).prefs;
  assert.equal(isChanged(p), false); // back to the preset's keys
  p = unbindKey(p, "delete", "Backspace");
  assert.deepEqual(keymapFromPrefs(p).keys.delete, ["Delete"]);
  assert.equal(matchAction(key("Backspace"), keymapFromPrefs(p)), null);
});

test("Shift+arrow is ×10 unless Shift+arrow is its own shortcut", () => {
  const p = bindKey(choosePreset("bonkverse"), "rotateCw", "Shift+ArrowLeft").prefs;
  const km = keymapFromPrefs(p);
  assert.equal(matchAction(key("ArrowLeft", { shiftKey: true }), km).action, "rotateCw");
  assert.deepEqual(matchAction(key("ArrowRight", { shiftKey: true }), km), { action: "nudgeRight", big: true });
});

test("Bonkverse preset: Shift while moving keeps a straight line", () => {
  const km = keymapFromPrefs(choosePreset("bonkverse"));
  const shift = { shiftKey: true, ctrlKey: false, metaKey: false, altKey: false };
  assert.deepEqual(constrainMove(shift, 30, 5, km), { dx: 30, dy: 0, keepX: false, keepY: true });
  assert.deepEqual(constrainMove(shift, 4, -20, km), { dx: 0, dy: -20, keepX: true, keepY: false });
  assert.deepEqual(constrainMove({ ...shift, shiftKey: false }, 4, -20, km), { dx: 4, dy: -20, keepX: false, keepY: false });
  assert.ok(held({ altKey: true }, "noSnap", km));
  assert.ok(held({ shiftKey: true }, "snapRotate", km));
});

test("Axis lock preset (Zorro): Shift keeps Y, Ctrl keeps X", () => {
  const km = keymapFromPrefs(choosePreset("axis"));
  const ev = (m) => ({ shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...m });
  assert.deepEqual(constrainMove(ev({ shiftKey: true }), 4, -20, km), { dx: 4, dy: 0, keepX: false, keepY: true });
  assert.deepEqual(constrainMove(ev({ ctrlKey: true }), 30, 5, km), { dx: 0, dy: 5, keepX: true, keepY: false });
  assert.deepEqual(constrainMove(ev({ metaKey: true }), 30, 5, km).dx, 0);
  assert.ok(held(ev({ shiftKey: true }), "snapRotate", km)); // rotating isn't moving, so no clash
});

test("two move modifiers can't share a key", () => {
  const { prefs, took } = bindDrag(choosePreset("axis"), "noSnap", "ctrl");
  assert.deepEqual(took, ["lockX"]);
  const km = keymapFromPrefs(prefs);
  assert.equal(km.drag.lockX, null);
  assert.equal(km.drag.noSnap, "ctrl");
  // Rotating happens apart from moving, so it may reuse a key.
  assert.deepEqual(bindDrag(choosePreset("axis"), "snapRotate", "ctrl").took, []);
});

test("choosing a preset drops changes", () => {
  const p = bindKey(choosePreset("bonkverse"), "flipX", "H").prefs;
  assert.deepEqual(choosePreset("axis"), { preset: "axis", keys: {}, drag: {} });
  assert.ok(isChanged(p));
});
