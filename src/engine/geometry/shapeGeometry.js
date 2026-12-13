// A shape's outline as polygons, from its SVG text. Pure; browser and Node.
//
// bonk.io's 115 shape SVGs (and ours, checked against them in
// tests/nativeAssets.test.js) use one small part of SVG: <g> with matrix()
// transforms around <path>s of M, L, Q and Z/z, filled even-odd, no strokes.
// This reads exactly that and refuses anything else, so a new kind of file
// can't be silently drawn wrong.
//
// Polygons are in the shape's own pixels with the origin at the centre of its
// SVG box, because bonk.io anchors a shape there (svgBox.js). They're kept per
// <path>: even-odd applies inside one path, and separate paths add up (where
// two paths overlap, the shape is filled, not cut out).
import { svgBoxFromText } from "../shapes/svgBox.js";

const IDENTITY = [1, 0, 0, 1, 0, 0];
// Curves are cut into straight pieces about this long (in the shape's own
// pixels; most boxes are 100 px on the longer side), at least 2 and at most
// 64 per curve. Checked against bonk's own assets in tests/geometry.test.js.
export const CURVE_STEP = 0.5;

const mul = (a, b) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

function parseTransform(attr) {
  if (!attr) return IDENTITY;
  const m = attr.match(/^\s*matrix\(([^)]*)\)\s*$/);
  if (!m) throw new Error(`unsupported transform "${attr}"`);
  const v = m[1].split(/[\s,]+/).filter(Boolean).map(Number);
  if (v.length !== 6 || v.some((n) => !Number.isFinite(n))) throw new Error(`bad matrix "${attr}"`);
  return v;
}

/** Path data (M, L, Q, Z only) → closed polygons as flat [x0, y0, x1, y1, …]. */
export function pathToPolygons(d, step = CURVE_STEP) {
  const tokens = d.match(/[MLQZmlqz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
  const leftover = d.replace(/[MLQZmlqz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|[\s,]/gi, "");
  if (leftover) throw new Error(`unsupported path data "${leftover.slice(0, 20)}"`);
  const polygons = [];
  let poly = null;
  let cmd = null;
  let x = 0;
  let y = 0;
  let i = 0;
  const num = () => {
    const n = Number(tokens[i++]);
    if (!Number.isFinite(n)) throw new Error("path ends early");
    return n;
  };
  const close = () => {
    if (poly && poly.length >= 6) polygons.push(poly);
    poly = null;
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) {
      cmd = tokens[i++];
      // z and Z are the same; other lower-case (relative) commands aren't used.
      if (cmd === "z") cmd = "Z";
      if (cmd !== cmd.toUpperCase()) throw new Error(`relative path command "${cmd}" isn't supported`);
      if (cmd === "Z") {
        close();
        continue;
      }
    }
    if (cmd === "M") {
      close();
      x = num();
      y = num();
      poly = [x, y];
      cmd = "L"; // further pairs after M are lines
    } else if (cmd === "L") {
      x = num();
      y = num();
      poly.push(x, y);
    } else if (cmd === "Q") {
      const cx = num();
      const cy = num();
      const ex = num();
      const ey = num();
      // The control polygon's length bounds the curve's.
      const length = Math.hypot(cx - x, cy - y) + Math.hypot(ex - cx, ey - cy);
      const segments = Math.min(64, Math.max(2, Math.ceil(length / step)));
      for (let k = 1; k <= segments; k++) {
        const t = k / segments;
        const u = 1 - t;
        poly.push(u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey);
      }
      x = ex;
      y = ey;
    } else {
      throw new Error(`unexpected path data at "${tokens[i]}"`);
    }
  }
  close();
  return polygons;
}

/**
 * A shape SVG → { width, height, paths } centred on the SVG box: paths is
 * one list of polygons per <path>, each filled even-odd, all added together.
 */
export function shapeGeometryFromText(raw, { step = CURVE_STEP } = {}) {
  const box = svgBoxFromText(raw);
  if (!box) throw new Error("the SVG has no size");
  const body = raw.replace(/<\?xml[^>]*\?>/, "").replace(/<!--[\s\S]*?-->/g, "");
  const paths = [];
  const stack = [IDENTITY];
  for (const tag of body.matchAll(/<(\/?)([a-zA-Z]+)\b([^>]*?)(\/?)>/g)) {
    const [, closing, name, attrs, selfClosing] = tag;
    const attr = (n) => (attrs.match(new RegExp(`\\s${n}="([^"]*)"`)) || [])[1];
    if (name === "svg") continue;
    if (name === "g") {
      if (closing) stack.pop();
      else if (!selfClosing) stack.push(mul(stack[stack.length - 1], parseTransform(attr("transform"))));
      continue;
    }
    if (name !== "path") throw new Error(`unsupported element <${name}>`);
    if (closing) continue;
    const rule = attr("fill-rule");
    if (rule && rule !== "evenodd") throw new Error(`unsupported fill-rule "${rule}"`);
    if (attr("fill") === "none") continue;
    const m = mul(stack[stack.length - 1], parseTransform(attr("transform")));
    const polygons = [];
    for (const p of pathToPolygons(attr("d") || "", step)) {
      const out = new Array(p.length);
      for (let k = 0; k < p.length; k += 2) {
        // into the SVG box, then centred on it
        out[k] = m[0] * p[k] + m[2] * p[k + 1] + m[4] - box.width / 2;
        out[k + 1] = m[1] * p[k] + m[3] * p[k + 1] + m[5] - box.height / 2;
      }
      polygons.push(out);
    }
    if (polygons.length) paths.push(polygons);
  }
  return { width: box.width, height: box.height, paths };
}
