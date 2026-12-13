// src/engine/shapes/loadSvgNode.js
// Node loader for the server renderer (render API, gallery images).
import process from "process";
import fs from "fs";
import path from "path";
import { svgCache } from "./svgCache.js";
import { svgBoxFromText } from "./svgBox.js";

export function loadAndNormalizeSvgNode(id) {
  if (svgCache.has(id)) return;

  const filePath = path.resolve(process.cwd(), "public/output_shapes", `${id}.svg`);
  const raw = fs.readFileSync(filePath, "utf-8");

  // Force all fills & strokes to use currentColor: bonk's shapes are all
  // plain white, tinted by the layer colour, so the colour replaces it.
  const normalized = raw
    .replace(/fill="(?!none)[^"]*"/g, 'fill="currentColor"')
    .replace(/stroke="(?!none)[^"]*"/g, 'stroke="currentColor"');

  // Anchored at the centre of the SVG's box, like bonk.io and the browser
  // loader (svgBox.js). This used to read shapeCenters.json, centres of the
  // drawn bounds, which put some shapes up to half a percent of their size
  // off from where bonk.io and the editor draw them.
  const box = svgBoxFromText(raw);
  if (!box) throw new Error(`shape ${id}: the SVG has no size`);
  const cx = box.width / 2;
  const cy = box.height / 2;

  const html = `
    <g transform="translate(${-cx}, ${-cy})">
      ${normalized}
    </g>
  `;

  svgCache.set(id, { html, w: box.width, h: box.height });
}
