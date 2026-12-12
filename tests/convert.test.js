// engine/bonk/convert.js: bonk.io skin ↔ editor shapes.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  colorToHex, hexToColor, toBonkUnits, bonkLayerToShape, shapeToBonkLayer, float32Decimal,
  skinToEditor, editorToSkin,
} from "../src/engine/bonk/convert.js";
import { BONK_UNIT_PX } from "../src/engine/bonk/constants.js";

const skin = {
  bc: 0xffb84d,
  layers: [
    { id: 13, scale: 0.5, angle: 0, x: -3, y: 2.5, flipX: false, flipY: false, color: 0xffffff },
    { id: 14, scale: 1.25, angle: 90, x: 0, y: 6, flipX: true, flipY: false, color: 0x7a2e1d },
  ],
};

test("colours round-trip", () => {
  assert.equal(colorToHex(0x00ff0a), "#00ff0a");
  assert.equal(hexToColor("#00ff0a"), 0x00ff0a);
});

test("a layer becomes a shape in editor pixels and radians", () => {
  const s = bonkLayerToShape(skin.layers[1]);
  assert.equal(s.scale, 1.25 * BONK_UNIT_PX);
  assert.equal(s.angle, Math.PI / 2);
  assert.equal(s.y, 6 * BONK_UNIT_PX);
  assert.equal(s.color, "#7a2e1d");
  assert.equal(s.flipX, true);
});

test("editor order is the reverse of bonk.io's", () => {
  const { baseColor, shapes } = skinToEditor(skin);
  assert.equal(baseColor, "#ffb84d");
  assert.deepEqual(shapes.map((s) => s.id), [14, 13]);
});

test("skin → editor → skin gives back the same skin", () => {
  const { baseColor, shapes } = skinToEditor(skin);
  assert.deepEqual(editorToSkin(shapes, baseColor), skin);
});

test("export writes the shortest decimal with the same float32 value", () => {
  const layer = shapeToBonkLayer({ id: 1, scale: BONK_UNIT_PX / 3, angle: 0.1, x: 1, y: 0, color: "#000000" });
  assert.equal(layer.scale, 0.33333333); // same float32 as 1/3; 6 decimals (0.333333) was a different float32
  assert.equal(Math.fround(layer.scale), Math.fround(1 / 3));
  assert.equal(layer.angle, 5.729578); // already shortest
  assert.equal(layer.x, 0.042857143);
});

test("float32Decimal keeps exact values, and NaN, ±Infinity and -0 as they are", () => {
  for (const v of [0.1, 2.75, 127.35, 9999, -99999, 0.000123456, 1e-7]) {
    assert.equal(Math.fround(float32Decimal(v)), Math.fround(v), String(v));
  }
  assert.equal(float32Decimal(0.1), 0.1);
  assert.equal(float32Decimal(Math.fround(0.1)), 0.1); // 0.10000000149… reads back as 0.1
  assert.ok(Number.isNaN(float32Decimal(NaN)));
  assert.equal(float32Decimal(Infinity), Infinity);
  assert.ok(Object.is(float32Decimal(-0), -0));
});

test("toBonkUnits does not round", () => {
  const u = toBonkUnits({ scale: BONK_UNIT_PX * 0.1234567, x: BONK_UNIT_PX, y: -BONK_UNIT_PX });
  assert.ok(Math.abs(u.scale - 0.1234567) < 1e-12);
  assert.deepEqual([u.x, u.y], [1, -1]);
});
