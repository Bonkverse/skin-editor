// src/engine/canvas/handles.js: separate scale/rotate handles and snapping.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ANGLE_STEP, HANDLE_PX, ROTATE_GAP_PX, groupHandles, hitHandle, scaleFromCorner,
  shapeCorners, singleHandles, snapAngle, snapPoint, snapTargets,
} from "../src/engine/canvas/handles.js";

const meta = { w: 100, h: 50 };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test("corners and handles of an unrotated shape", () => {
  const s = { x: 10, y: 20, scale: 2, angle: 0 };
  const [tl, tr, br, bl] = shapeCorners(s, meta);
  assert.deepEqual([tl, tr, br, bl], [{ x: -90, y: -30 }, { x: 110, y: -30 }, { x: 110, y: 70 }, { x: -90, y: 70 }]);
  const h = singleHandles(s, meta, 2);
  assert.deepEqual(h.top, { x: 10, y: -30 });
  close(h.rotate.x, 10);
  close(h.rotate.y, -30 - ROTATE_GAP_PX / 2); // the gap is in screen px
});

test("the rotate handle turns with the shape", () => {
  const h = singleHandles({ x: 0, y: 0, scale: 1, angle: Math.PI / 2 }, meta, 1);
  // Turned 90° clockwise, "up" points right.
  close(h.top.x, 25);
  close(h.top.y, 0);
  close(h.rotate.x, 25 + ROTATE_GAP_PX);
  close(h.rotate.y, 0);
});

test("hitHandle finds rotate, then corners; a finger gets a bigger target", () => {
  const h = singleHandles({ x: 0, y: 0, scale: 1, angle: 0 }, meta, 1);
  assert.deepEqual(hitHandle(h.rotate.x, h.rotate.y + 3, h, 1), { kind: "rotate" });
  assert.equal(hitHandle(52, -27, h, 1).kind, "corner");
  assert.deepEqual(hitHandle(52, -27, h, 1).point, { x: 50, y: -25 });
  assert.equal(hitHandle(0, 0, h, 1), null);
  const near = 50 + HANDLE_PX * 2;
  assert.equal(hitHandle(near, -25, h, 1), null);
  assert.equal(hitHandle(near, -25, h, 1, 3).kind, "corner");
});

test("group handles sit on the box", () => {
  const h = groupHandles({ minX: 0, minY: 0, maxX: 100, maxY: 40 }, 1);
  assert.deepEqual(h.center, { x: 50, y: 20 });
  assert.deepEqual(h.rotate, { x: 50, y: -ROTATE_GAP_PX });
  assert.equal(h.corners.length, 4);
});

test("Shift rounds angles to 15°", () => {
  close(snapAngle((14 * Math.PI) / 180), ANGLE_STEP);
  close(snapAngle((-8 * Math.PI) / 180), -ANGLE_STEP);
  close(snapAngle((7 * Math.PI) / 180), 0);
});

test("a corner dragged twice as far from the centre doubles the scale", () => {
  const c = { x: 0, y: 0 };
  close(scaleFromCorner(0.5, c, { x: 10, y: 10 }, { x: 20, y: 20 }), 1);
  close(scaleFromCorner(0.5, c, { x: 10, y: 10 }, { x: 0, y: 0 }), 0.05); // floor
  close(scaleFromCorner(0.5, c, c, { x: 5, y: 5 }), 0.5);
});

test("snapping: nearest target within the threshold, with guides", () => {
  const t = snapTargets([{ x: 40, y: 7 }, { x: 99, y: 99, hidden: true }, { x: 3, y: 3 }], new Set([2]));
  assert.deepEqual(t, { xs: [0, 40], ys: [0, 7] });
  assert.deepEqual(snapPoint(42, 30, t, 5), { x: 40, y: 30, guides: [{ axis: "x", at: 40 }] });
  assert.deepEqual(snapPoint(2, 5, t, 5), { x: 0, y: 7, guides: [{ axis: "x", at: 0 }, { axis: "y", at: 7 }] });
  assert.deepEqual(snapPoint(20, 20, t, 5), { x: 20, y: 20, guides: [] });
});
