// A skin's geometry without React or a browser (docs/skin-engine-ai-roadmap.md,
// phase 0 PR 6): each layer's transform and outline in bonk units, its mask
// on a pixel grid, what it visibly adds once the layers above it cover it, the
// outlines of that visible part, and the skin's colours per pixel. This is
// what search, compression and the AI work build on. Pure; browser and Node.
//
// Conventions (docs/bonk-skin-specification.md):
// - bonk units: the ball's radius is 15, x right, y down, angle in degrees.
// - A skin is bonk's { bc, layers }: layers[0] is on top.
// - A layer: the shape (centred on its SVG box) is flipped, scaled by
//   |scale| (bonk's previews draw a negative scale un-flipped), rotated, then
//   moved to (x, y). A layer more than 9999 from the middle isn't drawn.
// - Everything is clipped to the ball.
// Pass skins as bonk keeps them (makeSafe in bonk/nativePreview.js).
import { fillPaths } from "./raster.js";

export const BALL_RADIUS = 15;
const DRAW_LIMIT = 9999;

/** The 2×3 matrix taking a layer's shape pixels to bonk units. */
export function layerTransform(layer) {
  const s = Math.abs(layer.scale);
  const sx = s * (layer.flipX ? -1 : 1);
  const sy = s * (layer.flipY ? -1 : 1);
  const a = (layer.angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return [cos * sx, sin * sx, -sin * sy, cos * sy, layer.x, layer.y];
}

const apply = (m, p) => {
  const out = new Array(p.length);
  for (let k = 0; k < p.length; k += 2) {
    out[k] = m[0] * p[k] + m[2] * p[k + 1] + m[4];
    out[k + 1] = m[1] * p[k] + m[3] * p[k + 1] + m[5];
  }
  return out;
};

/**
 * A layer's outline in bonk units: its shape's paths (each a list of
 * polygons, filled even-odd; paths add up), transformed.
 */
export function layerOutline(layer, shape) {
  const m = layerTransform(layer);
  return shape.paths.map((polygons) => polygons.map((p) => apply(m, p)));
}

/** { minX, minY, maxX, maxY } of an outline (paths of polygons), or null. */
export function boundsOf(paths) {
  const polygons = paths.flat();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygons) {
    for (let k = 0; k < p.length; k += 2) {
      if (p[k] < minX) minX = p[k];
      if (p[k] > maxX) maxX = p[k];
      if (p[k + 1] < minY) minY = p[k + 1];
      if (p[k + 1] > maxY) maxY = p[k + 1];
    }
  }
  return minX === Infinity ? null : { minX, minY, maxX, maxY };
}

/**
 * The skin on a size × size grid covering the ball (−15..15 on both axes).
 * samples × samples points per pixel give coverage; a layer is on top of a
 * pixel when it covers at least half of it (an odd `samples` avoids exact
 * ties).
 * getShape(id) → shapeGeometryFromText result (see loadShapeGeometryNode.js).
 *
 * Returns {
 *   size, unitsPerPixel, pixelArea (units² per pixel),
 *   ball: Uint8Array (1 inside the ball),
 *   top: Int16Array (per pixel: index in skin.layers of the layer on top,
 *        −1 for the base colour, −2 outside the ball),
 *   layers: [{ index, drawn, outline (paths of polygons, units), bounds,
 *              coverage: Uint8Array 0..255 (clipped to the ball),
 *              area, visibleArea (units²: pixels where it's on top),
 *              hiddenShare (0..1 of its own area covered by layers above) }]
 * }
 */
export function skinRaster(skin, { size = 256, samples = 3, getShape }) {
  const unitsPerPixel = (2 * BALL_RADIUS) / size;
  const toPx = (p) => {
    const out = new Array(p.length);
    for (let k = 0; k < p.length; k++) out[k] = (p[k] + BALL_RADIUS) / unitsPerPixel;
    return out;
  };
  const ball = new Uint8Array(size * size);
  const centre = size / 2;
  const r2 = (BALL_RADIUS / unitsPerPixel) ** 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - centre;
      const dy = y + 0.5 - centre;
      if (dx * dx + dy * dy <= r2) ball[y * size + x] = 1;
    }
  }

  const top = new Int16Array(size * size);
  for (let i = 0; i < top.length; i++) top[i] = ball[i] ? -1 : -2;
  const pixelArea = unitsPerPixel * unitsPerPixel;
  const layers = skin.layers.map((layer, index) => ({ index, drawn: false, outline: [], bounds: null, coverage: null, area: 0, visibleArea: 0, hiddenShare: 0 }));

  // Bottom first: the last layer is drawn first, layers[0] last (on top).
  for (let index = skin.layers.length - 1; index >= 0; index--) {
    const layer = skin.layers[index];
    const info = layers[index];
    if (Math.abs(layer.x) > DRAW_LIMIT || Math.abs(layer.y) > DRAW_LIMIT) continue;
    const shape = getShape(layer.id);
    if (!shape) continue;
    info.drawn = true;
    info.outline = layerOutline(layer, shape);
    info.bounds = boundsOf(info.outline);
    const coverage = fillPaths(info.outline.map((polygons) => polygons.map(toPx)), size, samples);
    for (let i = 0; i < coverage.length; i++) {
      if (!ball[i]) coverage[i] = 0;
      else if (coverage[i] >= 128) top[i] = index;
    }
    info.coverage = coverage;
  }

  for (const info of layers) {
    if (!info.coverage) continue;
    let own = 0;
    for (let i = 0; i < info.coverage.length; i++) if (info.coverage[i] >= 128) own++;
    info.area = own * pixelArea;
  }
  for (let i = 0; i < top.length; i++) if (top[i] >= 0) layers[top[i]].visibleArea += pixelArea;
  for (const info of layers) info.hiddenShare = info.area > 0 ? 1 - info.visibleArea / info.area : 0;

  return { size, unitsPerPixel, pixelArea, ball, top, layers };
}

/** A 0/1 mask of where layer `index` is the one on top (its visible part). */
export function visibleMask(raster, index) {
  const out = new Uint8Array(raster.top.length);
  for (let i = 0; i < out.length; i++) out[i] = raster.top[i] === index ? 1 : 0;
  return out;
}

/** RGBA pixels of the skin: each pixel takes the colour of the layer on top. */
export function skinPixels(raster, skin, colorOf = (c) => c) {
  const out = new Uint8ClampedArray(raster.top.length * 4);
  for (let i = 0; i < raster.top.length; i++) {
    const t = raster.top[i];
    if (t === -2) continue; // outside the ball: transparent
    const c = colorOf(t === -1 ? skin.bc : skin.layers[t].color);
    out[4 * i] = (c >> 16) & 255;
    out[4 * i + 1] = (c >> 8) & 255;
    out[4 * i + 2] = c & 255;
    out[4 * i + 3] = 255;
  }
  return out;
}

/**
 * Outlines of a 0/1 mask (marching squares on pixel centres) as closed loops
 * of points in bonk units. Holes come out as loops too.
 */
export function maskContours(mask, size, unitsPerPixel = (2 * BALL_RADIUS) / size) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < size && y < size ? mask[y * size + x] : 0);
  // Edge midpoints keyed as "x,y" in half-pixel units; segments go from → to,
  // with the inside on the left, so loops can be followed one way.
  const next = new Map();
  const add = (a, b) => next.set(`${a[0]},${a[1]}`, b);
  for (let y = -1; y < size; y++) {
    for (let x = -1; x < size; x++) {
      const tl = at(x, y);
      const tr = at(x + 1, y);
      const br = at(x + 1, y + 1);
      const bl = at(x, y + 1);
      const T = [2 * x + 2, 2 * y + 1];
      const R = [2 * x + 3, 2 * y + 2];
      const B = [2 * x + 2, 2 * y + 3];
      const L = [2 * x + 1, 2 * y + 2];
      switch (tl * 8 + tr * 4 + br * 2 + bl) {
        case 1: add(L, B); break;
        case 2: add(B, R); break;
        case 3: add(L, R); break;
        case 4: add(R, T); break;
        case 5: add(L, T); add(R, B); break;
        case 6: add(B, T); break;
        case 7: add(L, T); break;
        case 8: add(T, L); break;
        case 9: add(T, B); break;
        case 10: add(T, R); add(B, L); break;
        case 11: add(T, R); break;
        case 12: add(R, L); break;
        case 13: add(R, B); break;
        case 14: add(B, L); break;
        default: break;
      }
    }
  }
  const loops = [];
  const toUnits = (h) => ((h / 2) * unitsPerPixel) - BALL_RADIUS; // half-pixel index → units
  while (next.size) {
    const [startKey] = next.keys();
    const loop = [];
    let key = startKey;
    while (next.has(key)) {
      const [hx, hy] = key.split(",").map(Number);
      loop.push(toUnits(hx), toUnits(hy));
      const to = next.get(key);
      next.delete(key);
      key = `${to[0]},${to[1]}`;
    }
    if (loop.length >= 6) loops.push(loop);
  }
  return loops;
}
