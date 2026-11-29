// src/engine/layers.js: reordering and which shapes go into the skin.
import assert from "node:assert/strict";
import { test } from "node:test";
import { moveTo, toBack, toFront, visibleShapes } from "../src/engine/layers.js";

const L = ["a", "b", "c", "d", "e"];

test("moveTo moves one shape and reports where it went", () => {
  assert.deepEqual(moveTo(L, 0, 4), { shapes: ["b", "c", "d", "e", "a"], selected: [4] });
  assert.deepEqual(moveTo(L, 3, 1), { shapes: ["a", "d", "b", "c", "e"], selected: [1] });
  assert.deepEqual(moveTo(L, 2, 99).shapes, ["a", "b", "d", "e", "c"]);
  assert.equal(moveTo(L, 9, 0).shapes, L);
  assert.deepEqual(L, ["a", "b", "c", "d", "e"], "input unchanged");
});

test("to front / to back keep the chosen shapes' own order", () => {
  assert.deepEqual(toFront(L, [3, 1]), { shapes: ["a", "c", "e", "b", "d"], selected: [3, 4] });
  assert.deepEqual(toBack(L, [4, 2]), { shapes: ["c", "e", "a", "b", "d"], selected: [0, 1] });
});

test("hidden shapes stay out of the skin", () => {
  assert.deepEqual(visibleShapes([{ id: 1 }, { id: 2, hidden: true }, { id: 3, hidden: false }]), [{ id: 1 }, { id: 3, hidden: false }]);
});

test("moveTo can keep the current selection instead of selecting the moved shape", () => {
  // Nothing selected: still nothing selected.
  assert.deepEqual(moveTo(L, 0, 3, []), { shapes: ["b", "c", "d", "a", "e"], selected: [] });
  // "c" (2) and "e" (4) selected while "a" moves up: they follow their shapes.
  const r = moveTo(L, 0, 3, [2, 4]);
  assert.deepEqual(r.selected.map((i) => r.shapes[i]), ["c", "e"]);
});
