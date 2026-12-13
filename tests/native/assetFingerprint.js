// A shape SVG's fingerprint for comparing it with bonk.io's own asset:
// drawn in black at 128 px on its longer side (its own box, as bonk.io
// rasterizes it into a texture), then the mean alpha of each cell of a
// 16 × 16 grid (0..255). Used by scripts/native-assets.mjs and
// tests/nativeAssets.test.js. Node only (sharp).
import sharp from "sharp";
import { svgBoxFromText } from "../../src/engine/shapes/svgBox.js";

export const GRID = 16;
const SIZE = 128;

/** Every fill and stroke black, so only the geometry counts. */
const blacken = (svg) =>
  svg
    .replace(/fill="(?!none)[^"]*"/g, 'fill="#000000"')
    .replace(/stroke="(?!none)[^"]*"/g, 'stroke="#000000"');

export async function assetFingerprint(svgText) {
  const box = svgBoxFromText(svgText);
  const k = SIZE / Math.max(box.width, box.height);
  const w = Math.max(1, Math.round(box.width * k));
  const h = Math.max(1, Math.round(box.height * k));
  const { data, info } = await sharp(Buffer.from(blacken(svgText)), { density: 72 * k })
    .resize(w, h, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sum = new Float64Array(GRID * GRID);
  const count = new Float64Array(GRID * GRID);
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const cell = Math.min(GRID - 1, Math.floor((y * GRID) / info.height)) * GRID + Math.min(GRID - 1, Math.floor((x * GRID) / info.width));
      sum[cell] += data[(y * info.width + x) * 4 + 3];
      count[cell] += 1;
    }
  }
  return Array.from(sum, (s, i) => (count[i] ? Math.round(s / count[i]) : 0));
}

/**
 * How much of a shape's ink (0..1) lies outside its own SVG box: it's drawn
 * at 300 px on the longer side, inside a canvas three times the box, box in
 * the middle. bonk.io rasterizes each shape into a texture the size of its
 * box, so anything outside would be cut off there but not in the editor.
 */
export async function inkOutsideBox(svgText) {
  const { width: w, height: h } = svgBoxFromText(svgText);
  const inner = svgText.replace(/^[\s\S]*?<svg\b[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const k = 300 / Math.max(w, h);
  const W = Math.round(3 * w * k);
  const H = Math.round(3 * h * k);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="${-w} ${-h} ${3 * w} ${3 * h}">${blacken(inner)}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [x0, x1, y0, y1] = [info.width / 3 - 1, (2 * info.width) / 3 + 1, info.height / 3 - 1, (2 * info.height) / 3 + 1];
  let out = 0;
  let total = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const a = data[(y * info.width + x) * 4 + 3];
      total += a;
      if (a > 8 && (x < x0 || x > x1 || y < y0 || y > y1)) out += a;
    }
  }
  return total ? out / total : 0;
}
