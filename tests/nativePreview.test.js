// bonk.io's preview rules (src/engine/bonk/nativePreview.js), checked against
// bonk's own numbers.
import assert from "node:assert/strict";
import { test } from "node:test";

import { PREVIEW_CONTEXTS, physicalSize, previewLayers, teamify, makeSafe, hexToHSL } from "../src/engine/bonk/nativePreview.js";
import { renderNativePreview } from "../src/engine/render/renderNativePreview.js";
import { loadAndNormalizeSvgNode } from "../src/engine/shapes/loadSvgNode.js";
import { fixtures } from "./native/fixtures.js";

const L = (o) => ({ id: 13, scale: 1, angle: 0, x: 0, y: 0, flipX: false, flipY: false, color: 0, ...o });

test("bonk.io's seven preview sizes and multipliers", () => {
  assert.deepEqual(
    PREVIEW_CONTEXTS.map((c) => [c.key, physicalSize(c, 1)]),
    [["chat", 24], ["topbar", 132], ["players", 72], ["lobby", 200], ["guest", 150], ["winner", 400], ["editor", 245]]
  );
  // devicePixelRatio scales every one except bonk's own editor (fixed 245).
  const editor = PREVIEW_CONTEXTS.find((c) => c.key === "editor");
  assert.equal(physicalSize(editor, 2), 245);
  assert.equal(physicalSize(PREVIEW_CONTEXTS[0], 2), 48);
});

test("a layer is skipped when scale × (width / 36) < 0.08: small shapes vanish in small previews", () => {
  const skin = { bc: 0, layers: [L({ scale: 0.1 })] }; // 0.1 × 24/36 = 0.067 in chat; × 245/36 = 0.68 in the editor
  assert.equal(previewLayers(skin, 24).layers.length, 0);
  assert.equal(previewLayers(skin, 24).skipped.tooSmall, 1);
  assert.equal(previewLayers(skin, 245).layers.length, 1);
});

test("negative scale draws un-flipped at |scale|; past 9999 isn't drawn", () => {
  const { layers, skipped } = previewLayers({ bc: 0, layers: [L({ scale: -2 }), L({ x: 10000 }), L({ y: -9999 })] }, 245);
  assert.deepEqual(layers.map((l) => l.scale), [1, 2]); // bottom first: layers[2], then layers[0]
  assert.equal(skipped.undrawable, 1);
});

test("layers[0] is drawn last (on top), as in bonk.io", () => {
  const { layers } = previewLayers({ bc: 0, layers: [L({ id: 1 }), L({ id: 2 }), L({ id: 3 })] }, 245);
  assert.deepEqual(layers.map((l) => l.id), [3, 2, 1]);
});

test("teams keep saturation and lightness and take the team's hue (bonk's rounding)", () => {
  assert.equal(teamify(0x448aff, 1), 0x448aff); // no team: unchanged
  // Values from bonk.io's own AvatarRenderer.hexToHSL / teamify (checked on
  // 3,000 random colours × 5 teams with no difference, 2026-12-12).
  assert.deepEqual(hexToHSL(0x448aff), { h: 218, s: 100, l: 63.3 });
  assert.equal(teamify(0x448aff, 2), 0xff5044); // red (4°)
  assert.equal(teamify(0x448aff, 3), 0x44abff); // blue (207°)
  assert.equal(teamify(0x448aff, 4), 0x44ff4a); // green (122°)
  assert.equal(teamify(0x448aff, 5), 0xffec44); // yellow (54°)
  assert.equal(teamify(0x000000, 2), 0x000000); // black stays black
  assert.equal(teamify(0xffffff, 4), 0xffffff); // white stays white
});

test("makeSafe gives the values bonk.io kept for every native fixture", () => {
  for (const f of fixtures) assert.deepEqual(makeSafe(f.raw), f.safe, f.name);
});

test("the preview SVG has the ball, the drawn layers, the team ring and the shadow", () => {
  for (const id of [13, 85]) loadAndNormalizeSvgNode(id);
  const skin = { bc: 0x448aff, layers: [L({ id: 85, scale: 0.5, color: 0xff0000 }), L({ id: 13, scale: 0.001 })] };
  const { svg, skipped } = renderNativePreview(skin, { physical: 245, team: 3, shadow: [0.04, 0.25] });
  assert.equal(skipped.tooSmall, 1);
  assert.match(svg, /viewBox="-18 -18 36 36"/);
  assert.match(svg, /<circle r="15" fill="#44abff"\/>/); // base colour in blue's hue
  assert.match(svg, /stroke="#2196f3"/); // blue ring
  assert.match(svg, /fill-opacity="0.25"/); // shadow
  assert.equal((svg.match(/<use /g) || []).length, 1);
});

test("a negative scale is a warning in both checks (bonk draws it un-flipped)", async () => {
  const { nativeSkinIssues } = await import("../src/engine/bonk/native.js");
  const { editorShapeIssues } = await import("../src/engine/bonk/validate.js");
  const { bonkLayerToShape } = await import("../src/engine/bonk/convert.js");
  const layer = L({ scale: -1 });
  const issues = nativeSkinIssues({ bc: 0, layers: [layer] });
  assert.equal(issues.ok, true);
  assert.ok(issues.warnings.some((w) => w.code === "negative"));
  assert.ok(editorShapeIssues(bonkLayerToShape(layer), null).some((x) => x.code === "negative"));
});
