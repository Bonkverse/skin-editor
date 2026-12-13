// src/beta/openSource.js: opening a pasted skin code or link (RFC-0005 2C).
import assert from "node:assert/strict";
import { test } from "node:test";
import { describe, looksLikeSkin, routeFor } from "../src/beta/openSource.js";

const CODE = "CgcDYQACCQMBCgcFYWwAAQANPhmZmgAAAAAAAAAAAAAAAAAAAPr6%2BgAAAAA%3D";

test("pasting offers to open skins, not other text", () => {
  for (const t of [CODE, decodeURIComponent(CODE), "https://editor.bonkverse.io/?skin=" + CODE, "https://bonkverse.io/skins/detail/12", "https://bonkleagues.io/s/AbC1234"]) {
    assert.equal(looksLikeSkin(t), true, t);
  }
  for (const t of ["", "hello there", "https://youtube.com/watch?v=x", "#ff0000", "12", "x".repeat(20000)]) {
    assert.equal(looksLikeSkin(t), false, t);
  }
});

test("where a looked-up skin opens: yours updates, someone else's is a remix", () => {
  const skin = { id: 7, name: "Purple Alien", creator: "Calibarn", mine: false };
  assert.deepEqual(routeFor({ skin_code: "C", skin }), { view: "edit", skin: "C", from: 7, name: "Purple Alien" });
  assert.deepEqual(routeFor({ skin_code: "C", skin: { ...skin, mine: true } }), { view: "edit", skin: "C", published: 7, name: "Purple Alien" });
  assert.deepEqual(routeFor({ skin_code: "C", skin: null, bonkleagues: { link: "https://bonkleagues.io/s/Z", name: "Green", creator: "B" } }), {
    view: "edit",
    skin: "C",
    bl: "https://bonkleagues.io/s/Z",
    name: "Green",
  });
  assert.deepEqual(routeFor({ skin_code: "C", skin: null, bonkleagues: null }), { view: "edit", skin: "C" });
});

test("the Open box says what it found", () => {
  assert.match(describe({ skin: { name: "A", creator: "B", mine: false } }).title, /“A” by B/);
  assert.match(describe({ skin: { name: "A", creator: "B", mine: false } }).note, /remix/);
  assert.match(describe({ skin: { name: "A", creator: "me", mine: true } }).note, /updates it/);
  assert.match(describe({ skin: null, bonkleagues: { name: "G", creator: "B" } }).title, /on BonkLeagues/);
  assert.equal(describe({ skin: null, bonkleagues: null }).title, "A skin code");
});
