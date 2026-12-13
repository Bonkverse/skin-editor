// src/beta/cloud.js: cloud drafts in the editor (RFC-0005 2B).
import assert from "node:assert/strict";
import { test } from "node:test";
import { decideOnOpen, draftFields, fromServer, readLink, stateKey, writeLink } from "../src/beta/cloud.js";

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const shape = { id: 13, x: 1, y: 2, angle: 0, scale: 1, color: "#ff0000", flipX: false, flipY: false, locked: false, hidden: true };
const state = { name: "Fire", baseColor: "#448aff", shapes: [shape], published: { id: 9, name: "Fire" } };

test("links are kept per account", () => {
  const s = memory();
  writeLink("Maker", { id: 4, rev: 2, dirty: true }, s);
  writeLink("Alt", { id: 7, rev: 1, dirty: false }, s);
  assert.deepEqual(readLink("Maker", s), { id: 4, rev: 2, dirty: true });
  assert.deepEqual(readLink("Alt", s), { id: 7, rev: 1, dirty: false });
  writeLink("Maker", null, s);
  assert.equal(readLink("Maker", s), null);
  assert.equal(readLink("Nobody", s), null);
  s.setItem("bv-editor-beta:cloud", "{junk");
  assert.equal(readLink("Alt", s), null);
});

test("what's sent: the draft, its name, the code and the published link", () => {
  const body = draftFields(state, "CODE");
  const data = JSON.parse(body.get("data"));
  assert.equal(data.v, 1);
  assert.equal(data.shapes[0].hidden, true);
  assert.equal(data.published, undefined); // the link goes separately
  assert.equal(body.get("name"), "Fire");
  assert.equal(body.get("skin_code"), "CODE");
  assert.equal(body.get("published"), "9");
  assert.equal(draftFields({ ...state, published: null }, "").get("published"), null);
  // Remix credit goes as its own field, not inside the data.
  const remix = draftFields({ ...state, origin: { skin: 3, name: "A", creator: "B" } }, "");
  assert.deepEqual(JSON.parse(remix.get("origin")), { skin: 3, name: "A", creator: "B" });
  assert.equal(JSON.parse(remix.get("data")).origin, undefined);
  assert.equal(draftFields(state, "").get("origin"), null);
});

test("what comes back becomes editor state; junk doesn't", () => {
  const server = { id: 4, rev: 3, name: "Fire v2", published: { id: 9, name: "Fire" }, data: { v: 1, name: "old", baseColor: "#448aff", shapes: [shape] } };
  assert.deepEqual(fromServer(server), { name: "Fire v2", baseColor: "#448aff", shapes: [shape], published: { id: 9, name: "Fire" }, origin: null });
  assert.deepEqual(fromServer({ ...server, origin: { skin: 3, name: "A", creator: "B" } }).origin, { skin: 3, name: "A", creator: "B" });
  assert.equal(fromServer({ data: { v: 9 } }), null);
  assert.equal(fromServer(null), null);
});

test("the same skin has the same key; any change changes it", () => {
  assert.equal(stateKey(state), stateKey({ ...state, shapes: [{ ...shape }] }));
  assert.notEqual(stateKey(state), stateKey({ ...state, shapes: [{ ...shape, x: 1.5 }] }));
  assert.notEqual(stateKey(state), stateKey({ ...state, name: "Ice" }));
  assert.notEqual(stateKey(state), stateKey({ ...state, published: null }));
});

test("opening signed in: create, push, take theirs, or ask", () => {
  const server = { id: 4, rev: 5 };
  assert.deepEqual(decideOnOpen({ link: null, server: null, hasWork: true }), { do: "create" });
  assert.deepEqual(decideOnOpen({ link: null, server: null, hasWork: false }), { do: "nothing" });
  assert.deepEqual(decideOnOpen({ link: { id: 4, rev: 5, dirty: false }, server, hasWork: true }), { do: "in-sync" });
  assert.deepEqual(decideOnOpen({ link: { id: 4, rev: 5, dirty: true }, server, hasWork: true }), { do: "push" });
  assert.deepEqual(decideOnOpen({ link: { id: 4, rev: 3, dirty: false }, server, hasWork: true }), { do: "take", draft: server });
  assert.deepEqual(decideOnOpen({ link: { id: 4, rev: 3, dirty: true }, server, hasWork: true }), { do: "conflict", draft: server });
  // The draft was deleted elsewhere: this browser's skin becomes a new one.
  assert.deepEqual(decideOnOpen({ link: { id: 4, rev: 3, dirty: true }, server: null, hasWork: true }), { do: "create" });
});

test("an opened skin stays untouched until its shapes or colour change", async () => {
  const { markFresh, isUntouched } = await import("../src/beta/cloud.js");
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  markFresh(state, storage);
  assert.equal(isUntouched({ ...state, name: "Renamed by the lookup", origin: { skin: 3 } }, storage), true);
  assert.equal(isUntouched({ ...state, shapes: [{ ...shape, x: 9 }] }, storage), false);
  markFresh(null, storage);
  assert.equal(isUntouched(state, storage), false);
});
