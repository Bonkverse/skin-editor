// engine/overlay.js: the tracing image's colour swatches.
import assert from "node:assert/strict";
import { test } from "node:test";
import { paletteFromRGBA } from "../src/engine/overlay.js";

const rgba = (...px) => Uint8ClampedArray.from(px.flat());

test("transparent pixels are ignored", () => {
  assert.deepEqual(paletteFromRGBA(rgba([255, 0, 0, 0], [0, 0, 255, 10])), []);
});

test("two clear colours come back as two swatches", () => {
  const red = [255, 0, 0, 255], blue = [0, 0, 255, 255];
  const swatches = paletteFromRGBA(rgba(red, red, red, blue, blue, blue), 2);
  assert.deepEqual([...swatches].sort(), ["#0000ff", "#ff0000"]);
});
