// Headless skin geometry (src/engine/geometry, engine PR 6).
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import sharp from "sharp";

import { TOTAL_BONK_SHAPES } from "../src/engine/bonk/constants.js";
import {
  shapeGeometryFromText,
  fillPaths,
  layerTransform,
  layerOutline,
  boundsOf,
  skinRaster,
  visibleMask,
  skinPixels,
  maskContours,
} from "../src/engine/geometry/index.js";
import { loadShapeGeometryNode } from "../src/engine/geometry/loadShapeGeometryNode.js";
import { renderNativePreview } from "../src/engine/render/renderNativePreview.js";
import { loadAndNormalizeSvgNode } from "../src/engine/shapes/loadSvgNode.js";
import { assetFingerprint } from "./native/assetFingerprint.js";

const native = JSON.parse(fs.readFileSync(new URL("./fixtures/native/assets.json", import.meta.url), "utf8")).shapes;
const L = (o) => ({ id: 13, scale: 1, angle: 0, x: 0, y: 0, flipX: false, flipY: false, color: 0, ...o });
const getShape = loadShapeGeometryNode;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b}`);

// The shape's parsed paths as an SVG (even-odd per path), size × size pixels
// with the shape scaled by k and its box's corner at the origin.
function geometrySVG(shape, k, size) {
  const d = (polys) =>
    polys.map((p) => "M" + p.map((v, i) => ((i % 2 ? v + shape.height / 2 : v + shape.width / 2) * k).toFixed(4)).join(" ") + "Z").join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${shape.paths
    .map((ps) => `<path fill-rule="evenodd" fill="#000" d="${d(ps)}"/>`)
    .join("")}</svg>`;
}

test("every shape's parsed outline matches bonk.io's own asset (16 × 16 fingerprint)", async () => {
  // The parsed paths, drawn by an SVG renderer, against bonk's files.
  // Measured 2026-12-12: worst cell 16/255 (shape 28, a 3.85 px tall line).
  for (let id = 1; id <= TOTAL_BONK_SHAPES; id++) {
    const shape = getShape(id);
    const svg = geometrySVG(shape, 1, 1).replace(/width="1" height="1" viewBox="0 0 1 1"/, `width="${shape.width}" height="${shape.height}"`);
    const grid = await assetFingerprint(svg);
    const worst = Math.max(...grid.map((v, i) => Math.abs(v - native[id].grid[i])));
    assert.ok(worst <= 24, `shape ${id}: a cell differs by ${worst}/255`);
  }
});

test("the engine's filler draws the same pixels as an SVG renderer", async () => {
  // Same paths, same 128 px grid. Thin features (barbed wire) differ only in
  // anti-aliasing: measured median 0.55% of ink, worst 11.8% (shape 11) at
  // 4 × 4 samples, falling to 5.8% at 16 × 16.
  const rel = [];
  for (let id = 1; id <= TOTAL_BONK_SHAPES; id++) {
    const shape = getShape(id);
    const n = 128;
    const k = n / Math.max(shape.width, shape.height);
    const { data } = await sharp(Buffer.from(geometrySVG(shape, k, n))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const paths = shape.paths.map((ps) => ps.map((p) => p.map((v, i) => (i % 2 ? v + shape.height / 2 : v + shape.width / 2) * k)));
    const mine = fillPaths(paths, n, 4);
    let diff = 0;
    let ink = 0;
    for (let i = 0; i < n * n; i++) {
      diff += Math.abs(data[4 * i + 3] - mine[i]);
      ink += Math.max(data[4 * i + 3], mine[i]);
    }
    rel.push(diff / Math.max(ink, 1));
    assert.ok(diff / Math.max(ink, 1) < 0.15, `shape ${id}: ${((100 * diff) / ink).toFixed(1)}% of ink differs`);
  }
  rel.sort((a, b) => a - b);
  assert.ok(rel[57] < 0.01, `median ${(rel[57] * 100).toFixed(2)}%`);
});

test("at a large size even the barbed wire comes out the same (difference is only anti-aliasing)", async () => {
  for (const id of [8, 11]) {
    const shape = getShape(id);
    const n = 800;
    const k = n / Math.max(shape.width, shape.height);
    const { data } = await sharp(Buffer.from(geometrySVG(shape, k, n))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const mine = fillPaths(shape.paths.map((ps) => ps.map((p) => p.map((v, i) => (i % 2 ? v + shape.height / 2 : v + shape.width / 2) * k))), n, 3);
    let wrong = 0;
    let ink = 0;
    for (let i = 0; i < n * n; i++) {
      const a = data[4 * i + 3] >= 128;
      const b = mine[i] >= 128;
      if (a || b) ink++;
      if (a !== b) wrong++;
    }
    assert.ok(wrong / ink < 0.02, `shape ${id}: ${((100 * wrong) / ink).toFixed(2)}% of pixels differ`);
  }
});

test("the parser refuses SVG it doesn't understand instead of drawing it wrong", () => {
  const svg = (inner) => `<svg width="10" height="10">${inner}</svg>`;
  assert.throws(() => shapeGeometryFromText(svg('<circle r="5"/>')), /unsupported element/);
  assert.throws(() => shapeGeometryFromText(svg('<path d="M0 0 C1 1 2 2 3 3" fill-rule="evenodd"/>')), /unsupported path data/);
  assert.throws(() => shapeGeometryFromText(svg('<path d="m0 0 l1 1 1 0"/>')), /relative path command/);
  assert.throws(() => shapeGeometryFromText(svg('<g transform="rotate(4)"><path d="M0 0 L1 1 1 0"/></g>')), /unsupported transform/);
});

test("areas come out right: circle 13 and square 85 at scale 1", () => {
  const r = skinRaster({ bc: 0, layers: [L({ id: 13, scale: 0.5 })] }, { size: 512, getShape });
  near(r.layers[0].area, Math.PI * (31 * 0.5 / 2) ** 2, 1.5, "circle"); // shape 13: 31 px across
  const sq = skinRaster({ bc: 0, layers: [L({ id: 85, scale: 0.5 })] }, { size: 512, getShape });
  const b = sq.layers[0].bounds;
  near((b.maxX - b.minX) * (b.maxY - b.minY), sq.layers[0].area, 1.5, "square fills its outline");
});

test("transforms: flip mirrors, 90° turns +x into +y (y down), negative scale = |scale|", () => {
  const m = layerTransform(L({ angle: 90, scale: 2, x: 3, y: -1 }));
  const p = [m[0] * 1 + m[4], m[1] * 1 + m[5]];
  near(p[0], 3, 1e-9);
  near(p[1], 1, 1e-9);
  const shape = getShape(4); // not symmetric left-right
  const a = boundsOf(layerOutline(L({ id: 4 }), shape));
  const f = boundsOf(layerOutline(L({ id: 4, flipX: true }), shape));
  near(a.minX, -f.maxX, 1e-9);
  near(a.maxX, -f.minX, 1e-9);
  assert.deepEqual(layerOutline(L({ id: 4, scale: -1 }), shape), layerOutline(L({ id: 4, scale: 1 }), shape));
});

test("layers[0] is on top; what a layer visibly adds is what isn't covered above it", () => {
  // A big circle under a small square in the middle.
  const skin = { bc: 0x112233, layers: [L({ id: 85, scale: 0.2, color: 0xff0000 }), L({ id: 13, scale: 0.8, color: 0x00ff00 })] };
  const r = skinRaster(skin, { size: 256, getShape });
  const centre = 128 * 256 + 128;
  assert.equal(r.top[centre], 0); // the square, on top
  near(r.layers[0].visibleArea, r.layers[0].area, 1e-9, "nothing covers the top layer");
  near(r.layers[1].visibleArea, r.layers[1].area - r.layers[0].area, 0.5, "circle minus square");
  near(r.layers[1].hiddenShare, r.layers[0].area / r.layers[1].area, 0.01);
  // Swap the order: the square is now hidden under the circle.
  const under = skinRaster({ bc: 0, layers: [skin.layers[1], skin.layers[0]] }, { size: 256, getShape });
  assert.equal(under.layers[1].visibleArea, 0);
  assert.equal(under.layers[1].hiddenShare, 1);
});

test("clipped to the ball; past 9999 from the middle isn't drawn", () => {
  const r = skinRaster({ bc: 0, layers: [L({ x: 40 }), L({ x: 10000 }), L({ x: 14, scale: 0.5 })] }, { size: 256, getShape });
  assert.equal(r.layers[0].area, 0); // off the ball
  assert.equal(r.layers[1].drawn, false);
  assert.ok(r.layers[2].area > 0 && r.layers[2].area < Math.PI * 7.75 ** 2); // half over the edge
  assert.equal(r.top[0], -2); // corner: outside the ball
});

test("contours: one loop around a blob, a second around a hole", () => {
  const size = 32;
  const mask = new Uint8Array(size * size);
  for (let y = 8; y < 24; y++) for (let x = 8; x < 24; x++) mask[y * size + x] = 1;
  assert.equal(maskContours(mask, size).length, 1);
  for (let y = 14; y < 18; y++) for (let x = 14; x < 18; x++) mask[y * size + x] = 0;
  assert.equal(maskContours(mask, size).length, 2);
  const r = skinRaster({ bc: 0, layers: [L({ id: 85, scale: 0.2 }), L({ id: 13, scale: 0.8 })] }, { size: 128, getShape });
  assert.equal(maskContours(visibleMask(r, 1), 128).length, 2); // a ring: outside and the square hole
});

test("the engine's pixels agree with the bonk.io preview renderer (bonk editor size, 245 px)", async () => {
  const ids = [4, 42, 57, 85, 13, 110];
  for (const id of ids) loadAndNormalizeSvgNode(id);
  const skin = {
    bc: 0x448aff,
    layers: [
      L({ id: 42, scale: 0.35, angle: 20, x: 2, y: 5, color: 0xff0000 }),
      L({ id: 4, scale: 0.4, angle: -35, x: -6, y: -3, flipX: true, color: 0x00ff00 }),
      L({ id: 57, scale: 0.5, angle: 70, x: 4, y: -6, flipY: true, color: 0xffff00 }),
      L({ id: 110, scale: -0.3, angle: 200, x: -2, y: 8, color: 0xff00ff }),
      L({ id: 85, scale: 0.6, angle: 45, x: 9, y: 9, color: 0x000000 }),
    ],
  };
  const size = 245;
  const { svg } = renderNativePreview(skin, { physical: size });
  // The preview is 36 units across; the engine's grid is the ball (30 units).
  const ballPx = Math.round((size * 30) / 36);
  const off = Math.round((size - ballPx) / 2);
  const { data } = await sharp(Buffer.from(svg)).extract({ left: off, top: off, width: ballPx, height: ballPx }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const raster = skinRaster(skin, { size: ballPx, samples: 1, getShape });
  const px = skinPixels(raster, skin);
  let compared = 0;
  let same = 0;
  const n = ballPx;
  const edge = (i) => {
    const x = i % n;
    const y = Math.floor(i / n);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n || raster.top[yy * n + xx] !== raster.top[i]) return true;
      }
    return false;
  };
  for (let i = 0; i < raster.top.length; i++) {
    if (raster.top[i] === -2 || edge(i)) continue; // edges are anti-aliased in the preview only
    compared++;
    const d = Math.abs(px[4 * i] - data[4 * i]) + Math.abs(px[4 * i + 1] - data[4 * i + 1]) + Math.abs(px[4 * i + 2] - data[4 * i + 2]);
    if (d < 60) same++;
  }
  assert.ok(same / compared > 0.995, `${((100 * same) / compared).toFixed(2)}% of pixels agree`);
});
