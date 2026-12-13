// engine/history.js: undo and redo.
import assert from "node:assert/strict";
import { test } from "node:test";
import { record, undo, redo, HISTORY_LIMIT } from "../src/engine/history.js";

test("undo then redo returns to where you were", () => {
  const a = ["a"], b = ["a", "b"];
  let state = { history: record([], a), future: [], present: b };
  state = undo(state);
  assert.equal(state.present, a);
  assert.deepEqual(state.future, [b]);
  state = redo(state);
  assert.equal(state.present, b);
  assert.deepEqual(state.history, [a]);
  assert.deepEqual(state.future, []);
});

test("nothing to undo or redo returns null", () => {
  assert.equal(undo({ history: [], future: [], present: [] }), null);
  assert.equal(redo({ history: [], future: [], present: [] }), null);
});

test("history keeps the newest steps only", () => {
  let h = [];
  for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = record(h, [i]);
  assert.equal(h.length, HISTORY_LIMIT + 1);
  assert.deepEqual(h[h.length - 1], [HISTORY_LIMIT + 19]);
});

test("changedIndices: what an undo or redo changed", async () => {
  const { changedIndices } = await import("../src/engine/history.js");
  const a = { id: 1 }, b = { id: 2 }, c = { id: 3 };
  const b2 = { ...b, x: 5 };
  assert.deepEqual(changedIndices([a, b, c], [a, b2, c]), [1]); // moved
  assert.deepEqual(changedIndices([a, c], [a, b, c]), [1]); // a delete undone
  assert.deepEqual(changedIndices([a, b, c], [a, b]), []); // an add undone
  assert.deepEqual(changedIndices([a, b, c], [b, a, c]), [0, 1]); // order only
  assert.deepEqual(changedIndices([a, b], [a, b]), []);
});
