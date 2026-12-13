// Regenerates tests/fixtures/native/assets.json from bonk.io's own shape
// assets (GameResources.svgStrings).
//
//   node scripts/native-assets.mjs --game-resources <ReplayRenderer>/public/vendor/GameResources.js
//
// GameResources.js holds bonk.io's 115 shape SVGs as data: URIs. bonk's files
// aren't copied here; for each shape this writes only:
//   box    its SVG box (width, height): bonk anchors the shape at its centre
//   fills  every fill/stroke colour it uses (all plain white: the layer colour
//          tints it, so the editor can replace it with that colour)
//   alpha  whether it uses any opacity (none do)
//   grid   assetFingerprint: 16 × 16 mean alpha at 128 px, to compare
//          geometry with public/output_shapes/<id>.svg
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { svgBoxFromText } from "../src/engine/shapes/svgBox.js";
import { assetFingerprint } from "../tests/native/assetFingerprint.js";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "../tests/fixtures/native/assets.json");
const i = process.argv.indexOf("--game-resources");
const path = i > 0 ? process.argv[i + 1] : null;
if (!path) {
  console.error("usage: node scripts/native-assets.mjs --game-resources <ReplayRenderer>/public/vendor/GameResources.js");
  process.exit(1);
}

const src = readFileSync(path, "utf8");
const svgs = [...src.matchAll(/svgStrings\.push\("data:image\/svg\+xml;base64,([^"]+)"\)/g)].map((m) =>
  Buffer.from(m[1], "base64").toString("utf8")
);
if (svgs.length !== 115) throw new Error(`expected 115 shapes in ${path}, found ${svgs.length}`);

const shapes = {};
for (const [k, svg] of svgs.entries()) {
  const box = svgBoxFromText(svg);
  const fills = [...new Set([...svg.matchAll(/\s(?:fill|stroke)="([^"]*)"/g)].map((m) => m[1]).filter((c) => c !== "none"))];
  shapes[k + 1] = {
    box: [box.width, box.height],
    fills,
    alpha: /opacity="/.test(svg),
    grid: await assetFingerprint(svg),
  };
}

mkdirSync(dirname(OUT), { recursive: true });
const lines = Object.entries(shapes).map(([id, s]) => `  ${JSON.stringify(id)}: ${JSON.stringify(s)}`);
writeFileSync(
  OUT,
  `{\n "generatedBy": "scripts/native-assets.mjs",\n "source": "bonk.io GameResources.svgStrings (ReplayRenderer public/vendor/GameResources.js)",\n "shapes": {\n${lines.join(",\n")}\n }\n}\n`
);
console.log(`wrote ${Object.keys(shapes).length} shapes to ${OUT}`);
