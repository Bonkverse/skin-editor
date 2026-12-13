// src/beta/draft.js: browser autosave for the beta editor.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_BASE, DEFAULT_NAME, parseDraft, readDraft, writeDraft, toDraft, isEmptyDraft, sameSkin,
} from "../src/beta/draft.js";

const shape = (over) => ({
  id: 13, x: 10, y: -5, angle: 0.5, scale: 1, flipX: false, flipY: true, locked: false, hidden: false, color: "#ff0000", ...over,
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test("a draft round-trips through storage", () => {
  const storage = memoryStorage();
  const state = { name: "Sunny", baseColor: "#123456", shapes: [shape(), shape({ id: 14, color: "#00ff00" })] };
  assert.equal(writeDraft(state, "k", storage), true);
  assert.deepEqual(readDraft("k", storage), { ...state, published: null, origin: null });
});

test("a remix keeps where it came from; anything else is dropped", async () => {
  const { readOrigin, originText } = await import("../src/beta/draft.js");
  const storage = memoryStorage();
  const state = { name: "Mine", baseColor: "#123456", shapes: [shape()], origin: { skin: 5, name: "Purple Alien", creator: "Calibarn" } };
  writeDraft(state, "k", storage);
  assert.deepEqual(readDraft("k", storage).origin, { skin: 5, name: "Purple Alien", creator: "Calibarn" });
  assert.deepEqual(readOrigin({ link: "https://bonkleagues.io/s/AbC1234", name: "G", creator: 3 }), { link: "https://bonkleagues.io/s/AbC1234", name: "G", creator: "" });
  assert.equal(readOrigin({ link: "https://evil.example/" }), null);
  assert.equal(readOrigin({ skin: -1 }), null);
  assert.equal(originText({ skin: 5, name: "Purple Alien", creator: "Calibarn" }), "Remix of “Purple Alien” by Calibarn");
  assert.equal(originText({ link: "https://bonkleagues.io/s/x", name: "", creator: "B" }), "Remix of a skin by B on BonkLeagues");
});

test("nothing stored, junk, or another version reads as no draft", () => {
  assert.equal(parseDraft(null), null);
  assert.equal(parseDraft("{not json"), null);
  assert.equal(parseDraft(JSON.stringify({ v: 99, shapes: [] })), null);
  assert.equal(parseDraft(JSON.stringify({ v: 1 })), null);
});

test("bad shapes are dropped, the rest kept; bad name and colour get defaults", () => {
  const raw = JSON.stringify({
    v: 1, name: "  ", baseColor: "blue",
    shapes: [shape(), { ...shape(), id: 999 }, { ...shape(), x: "1" }, { ...shape(), color: "red" }, null, shape({ id: 115 })],
  });
  const d = parseDraft(raw);
  assert.equal(d.name, DEFAULT_NAME);
  assert.equal(d.baseColor, DEFAULT_BASE);
  assert.deepEqual(d.shapes.map((s) => s.id), [13, 115]);
});

test("blocked storage fails quietly", () => {
  const blocked = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("quota"); } };
  assert.equal(readDraft("k", blocked), null);
  assert.equal(writeDraft({ name: "a", baseColor: "#000000", shapes: [] }, "k", blocked), false);
});

test("sameSkin ignores the name and extra shape fields; isEmptyDraft", () => {
  const a = { name: "a", baseColor: "#000000", shapes: [shape()] };
  const b = { name: "b", baseColor: "#000000", shapes: [{ ...shape(), extra: 1 }] };
  assert.equal(sameSkin(a, b), true);
  assert.equal(sameSkin(a, { ...b, baseColor: "#111111" }), false);
  assert.equal(isEmptyDraft({ shapes: [] }), true);
  assert.equal(isEmptyDraft(toDraft(a)), false);
});
