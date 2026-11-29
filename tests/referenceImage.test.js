// src/engine/overlay.js: the beta's reference image placement and saved settings.
import assert from "node:assert/strict";
import { test } from "node:test";
import { IMAGE_DEFAULTS, imageBox, imageSettings, parseImageSettings, sameSettings } from "../src/engine/overlay.js";
import { hitHandle, singleHandles } from "../src/engine/canvas/handles.js";

test("imageBox fits the longer side to the ball's width", () => {
  assert.deepEqual(imageBox(1000, 500, 50), { w: 100, h: 50 });
  assert.deepEqual(imageBox(200, 400, 50), { w: 50, h: 100 });
  assert.deepEqual(imageBox(0, 0, 50), { w: 100, h: 100 }); // unknown size: square
});

test("imageSettings keeps placement only, and sameSettings compares it", () => {
  const o = { ...IMAGE_DEFAULTS, x: 3, src: "blob:x", _img: {}, sampledColors: ["#000000"] };
  assert.deepEqual(imageSettings(o), { ...IMAGE_DEFAULTS, x: 3 });
  assert.equal(sameSettings(o, { ...IMAGE_DEFAULTS, x: 3 }), true);
  assert.equal(sameSettings(o, { ...IMAGE_DEFAULTS, x: 3, behind: true }), false);
});

test("parseImageSettings keeps good fields and drops bad ones", () => {
  assert.deepEqual(parseImageSettings(null), IMAGE_DEFAULTS);
  const p = parseImageSettings({ x: 10, y: "a", scale: 0, angle: 1, opacity: 4, visible: false, behind: true, extra: 1 });
  assert.deepEqual(p, { ...IMAGE_DEFAULTS, x: 10, angle: 1, opacity: 1, visible: false, behind: true });
});

test("the image uses a shape's handles: corners and the rotate dot", () => {
  const box = imageBox(100, 100, 50); // 100 × 100 at scale 1
  const hs = singleHandles({ x: 0, y: 0, scale: 1, angle: 0 }, box, 1);
  assert.deepEqual(hitHandle(50, 50, hs, 1), { kind: "corner", point: { x: 50, y: 50 } });
  assert.equal(hitHandle(0, -76, hs, 1)?.kind, "rotate");
  assert.equal(hitHandle(0, 0, hs, 1), null);
});
