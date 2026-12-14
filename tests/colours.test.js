// src/beta/colours.js: skin colours, shifting colours, recent colours (RFC-0005 3A).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanRecent,
  hexToHsb,
  hsbToHex,
  mergeRecent,
  normalHex,
  shiftHex,
  shiftShapes,
  shiftableCount,
  skinColours,
} from "../src/beta/colours.js";

const shape = (color, extra = {}) => ({ id: 1, x: 0, y: 0, angle: 0, scale: 1, color, locked: false, hidden: false, ...extra });

test("normalHex accepts only 6-digit hex", () => {
  assert.equal(normalHex("#ABCDEF"), "#abcdef");
  assert.equal(normalHex(" #abcdef "), "#abcdef");
  assert.equal(normalHex("#abc"), null);
  assert.equal(normalHex("red"), null);
  assert.equal(normalHex(null), null);
});

test("skin colours: base first, then most used, hidden left out", () => {
  const shapes = [shape("#00FF00"), shape("#ff0000"), shape("#ff0000"), shape("#0000ff", { hidden: true }), shape("#448aff")];
  assert.deepEqual(skinColours(shapes, "#448AFF"), ["#448aff", "#ff0000", "#00ff00"]);
  assert.deepEqual(skinColours([], "#448aff"), ["#448aff"]);
  assert.equal(skinColours(Array.from({ length: 30 }, (_, i) => shape(`#0000${i.toString(16).padStart(2, "0")}`)), null).length, 16);
});

test("hex ↔ HSB round trips", () => {
  for (const hex of ["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#123456", "#c0ffee", "#808080"]) {
    assert.equal(hsbToHex(hexToHsb(hex)), hex);
  }
  assert.deepEqual(hexToHsb("#ff0000"), { h: 0, s: 100, b: 100 });
});

test("shiftHex moves hue round the wheel and clamps saturation/brightness", () => {
  assert.equal(shiftHex("#ff0000", { hue: 120 }), "#00ff00");
  assert.equal(shiftHex("#ff0000", { hue: -120 }), "#0000ff");
  assert.equal(shiftHex("#ff0000", { hue: 360 }), "#ff0000");
  assert.equal(shiftHex("#ff0000", { bright: -100 }), "#000000");
  assert.equal(shiftHex("#ff0000", { bright: 50 }), "#ff0000"); // already full
  assert.equal(shiftHex("#ff0000", { sat: -100 }), "#ffffff");
  assert.equal(shiftHex("#808080", { hue: 90 }), "#808080"); // greys have no hue
  assert.equal(shiftHex("#ABCDEF", {}), "#abcdef");
});

test("shiftShapes shifts the picked shapes, skips locked, keeps the array when nothing changes", () => {
  const shapes = [shape("#ff0000"), shape("#ff0000", { locked: true }), shape("#ff0000")];
  const all = shiftShapes(shapes, null, { hue: 120 });
  assert.deepEqual(all.map((s) => s.color), ["#00ff00", "#ff0000", "#00ff00"]);
  const one = shiftShapes(shapes, [2], { hue: 120 });
  assert.deepEqual(one.map((s) => s.color), ["#ff0000", "#ff0000", "#00ff00"]);
  assert.equal(one[0], shapes[0]);
  assert.equal(shiftShapes(shapes, null, { hue: 0 }), shapes);
  assert.equal(shiftShapes(shapes, [1], { hue: 120 }), shapes);
  assert.equal(shiftableCount(shapes, null), 2);
  assert.equal(shiftableCount(shapes, [0, 1]), 1);
});

test("recent colours: cleaned, account first when merging", () => {
  assert.deepEqual(cleanRecent(["#AAAAAA", "#aaaaaa", "bad", 3, "#bbbbbb"]), ["#aaaaaa", "#bbbbbb"]);
  assert.deepEqual(cleanRecent("nope"), []);
  assert.equal(cleanRecent(Array.from({ length: 20 }, (_, i) => `#0000${i.toString(16).padStart(2, "0")}`)).length, 10);
  assert.deepEqual(mergeRecent(["#111111", "#222222"], ["#333333", "#111111"]), ["#111111", "#222222", "#333333"]);
});
