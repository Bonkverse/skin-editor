// Shape assets vs bonk.io's own (docs/skin-engine-ai-roadmap.md, phase 0 PR 4).
//
// tests/fixtures/native/assets.json comes from bonk.io's GameResources.svgStrings
// (scripts/native-assets.mjs): each shape's SVG box, colours and a 16 × 16
// fingerprint of its geometry. public/output_shapes/<id>.svg must match.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { TOTAL_BONK_SHAPES } from "../src/engine/bonk/constants.js";
import { svgBoxFromText } from "../src/engine/shapes/svgBox.js";
import { svgCache } from "../src/engine/shapes/svgCache.js";
import { loadAndNormalizeSvgNode } from "../src/engine/shapes/loadSvgNode.js";
import { assetFingerprint, GRID, inkOutsideBox } from "./native/assetFingerprint.js";

const native = JSON.parse(fs.readFileSync(new URL("./fixtures/native/assets.json", import.meta.url), "utf8")).shapes;
const ours = (id) => fs.readFileSync(path.join("public/output_shapes", `${id}.svg`), "utf8");
const ids = Array.from({ length: TOTAL_BONK_SHAPES }, (_, k) => k + 1);

test("bonk.io has exactly the shapes the editor offers", () => {
  assert.deepEqual(Object.keys(native).map(Number), ids);
});

test("every shape's SVG box is bonk.io's (bonk anchors a shape at its box's centre)", () => {
  for (const id of ids) {
    const box = svgBoxFromText(ours(id));
    assert.deepEqual([box.width, box.height], native[id].box, `shape ${id}`);
  }
});

test("the server loader anchors every shape at its box's centre, like the browser loader", () => {
  for (const id of ids) {
    svgCache.delete(id);
    loadAndNormalizeSvgNode(id);
    const [w, h] = native[id].box;
    const meta = svgCache.get(id);
    assert.match(meta.html, new RegExp(`translate\\(${-w / 2}, ${-h / 2}\\)`), `shape ${id}`);
    assert.deepEqual([meta.w, meta.h], [w, h], `shape ${id}`);
  }
});

test("bonk.io's shapes are plain white with no opacity, so the layer colour replaces the fill", () => {
  // bonk.io tints a white texture with the layer colour: white × colour = colour.
  // That's why both loaders can set every fill to the layer colour.
  for (const id of ids) {
    for (const c of native[id].fills) assert.ok(["#ffffff", "rgb(255,255,255)"].includes(c), `shape ${id}: ${c}`);
    assert.equal(native[id].alpha, false, `shape ${id}`);
    assert.doesNotMatch(ours(id), /opacity="/, `shape ${id}`);
  }
});

test("every shape draws the same geometry as bonk.io's (16 × 16 fingerprint at 128 px)", async () => {
  // Measured 2026-12-12: 0 for every shape after 74, 76 and 77 were replaced.
  // A few units allow for anti-aliasing differences between path encodings.
  const TOLERANCE = 6; // out of 255, per cell
  for (const id of ids) {
    const grid = await assetFingerprint(ours(id));
    assert.equal(grid.length, GRID * GRID);
    const worst = Math.max(...grid.map((v, i) => Math.abs(v - native[id].grid[i])));
    assert.ok(worst <= TOLERANCE, `shape ${id}: a cell differs by ${worst}/255 from bonk.io's`);
  }
});

test("no shape draws outside its box (bonk.io's texture is the box; the editor doesn't clip to it)", async () => {
  for (const id of ids) assert.equal(await inkOutsideBox(ours(id)), 0, `shape ${id}`);
});
