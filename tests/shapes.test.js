// Run: npm test
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { TOTAL_BONK_SHAPES } from "../src/engine/bonk/constants.js";
import { decodeSkinCode } from "../src/engine/bonk/decode/decodeSkinNode.js";
import { renderSkinToSVGFromBonk } from "../src/engine/render/renderSkinToSVGFromBonk.js";
import { loadAndNormalizeSvgNode } from "../src/engine/shapes/loadSvgNode.js";
import { svgBoxFromText } from "../src/engine/shapes/svgBox.js";

// The renderer skips a layer whose shape it doesn't have, without an error,
// so a missing file or center shows up only as a skin with a layer gone.
test("every shape the editor offers has an SVG file with a size", () => {
  for (let id = 1; id <= TOTAL_BONK_SHAPES; id++) {
    const file = path.join("public/output_shapes", `${id}.svg`);
    assert.ok(fs.existsSync(file), `shape ${id}: no SVG`);
    assert.ok(svgBoxFromText(fs.readFileSync(file, "utf8")), `shape ${id}: no width/height or viewBox`);
  }
});

test("the whisp (shape 115) renders", () => {
  for (let id = 1; id <= TOTAL_BONK_SHAPES; id++) loadAndNormalizeSvgNode(id);
  // Skin with one layer (shape 13); change its shape id to 115.
  const bytes = Buffer.from(
    "CgcDYQACCQMBCgcFYWwAAQANPhmZmgAAAAAAAAAAAAAAAAAAAPr6+gAAAAA=",
    "base64",
  );
  assert.equal(bytes.readUInt16BE(16), 13);
  bytes.writeUInt16BE(115, 16);

  const skin = decodeSkinCode(bytes.toString("base64"));
  assert.deepEqual(skin.layers.map((layer) => layer.id), [115]);
  const svg = renderSkinToSVGFromBonk(skin);
  assert.match(svg, /<path d="M20\.25 -17\.2/); // the whisp's outline
});

// bonk.io anchors each shape at the centre of its SVG box. These six used to
// have a different box from bonk's (GameResources.svgStrings), so they sat in
// the wrong place or at the wrong size.
test("shapes 14, 72, 75, 79, 81 and 85 use bonk's SVG boxes", () => {
  const boxes = { 14: [82, 54], 72: [38.9, 100], 75: [19, 100], 79: [100, 100], 81: [57.1, 100], 85: [33, 33] };
  for (const [id, [w, h]] of Object.entries(boxes)) {
    const svg = fs.readFileSync(path.join("public/output_shapes", `${id}.svg`), "utf8");
    assert.equal(parseFloat(svg.match(/width="([\d.]+)/)[1]), w, `shape ${id} width`);
    assert.equal(parseFloat(svg.match(/height="([\d.]+)/)[1]), h, `shape ${id} height`);
  }
});
