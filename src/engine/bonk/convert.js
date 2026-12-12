// Converting between bonk.io's skin format and the editor's shapes.
//
// bonk.io:  { bc: 0xRRGGBB, layers: [...] }, layers top→bottom (layers[0] is drawn on top), scale and
//           x/y in bonk units (the ball's radius is 15), angle in degrees,
//           colors as integers.
// Editor:   { baseColor: "#rrggbb", shapes: [...] }, shapes bottom→top (the last one is drawn on top),
//           scale and x/y in editor pixels (BONK_UNIT_PX per bonk unit),
//           angle in radians, colors as "#rrggbb".
//
// Every conversion in the editor goes through here, so the two directions
// can't drift apart. Validation of untrusted input stays in importSkin.js.
import { BONK_SCALE_FACTOR, BONK_X_POS_FACTOR, BONK_Y_POS_FACTOR } from "./constants.js";

/** 0xRRGGBB → "#rrggbb" */
export function colorToHex(n) {
  return `#${n.toString(16).padStart(6, "0")}`;
}

/** "#rrggbb" → 0xRRGGBB */
export function hexToColor(hex) {
  return parseInt(hex.replace("#", ""), 16);
}

/** A shape's scale and position in bonk units (no rounding). */
export function toBonkUnits(shape) {
  return {
    scale: shape.scale / BONK_SCALE_FACTOR,
    x: shape.x / BONK_X_POS_FACTOR,
    y: shape.y / BONK_Y_POS_FACTOR,
  };
}

/** One bonk.io layer → one editor shape. */
export function bonkLayerToShape(layer) {
  return {
    id: layer.id,
    scale: layer.scale * BONK_SCALE_FACTOR,
    angle: (layer.angle * Math.PI) / 180,
    x: layer.x * BONK_X_POS_FACTOR,
    y: layer.y * BONK_Y_POS_FACTOR,
    flipX: !!layer.flipX,
    flipY: !!layer.flipY,
    color: colorToHex(layer.color),
  };
}

/**
 * The shortest decimal with the same float32 value as `v`.
 *
 * bonk.io stores scale, angle, x and y as float32, so that's the precision
 * that matters. Rounding to a fixed number of decimals (this used to be 6)
 * changed values people never edited: an imported x of 1/3 (float32
 * 0.33333334) came back as 0.333333. The shortest float32-exact decimal
 * keeps every imported value and still reads cleanly in exported files.
 * NaN, ±Infinity and ±0 come back unchanged.
 */
export function float32Decimal(v) {
  if (!Number.isFinite(v) || v === 0) return v;
  const target = Math.fround(v);
  for (let digits = 1; digits <= 9; digits++) {
    const n = Number(v.toPrecision(digits));
    if (Math.fround(n) === target) return n;
  }
  return target; // 9 significant digits always suffice for float32
}

/** One editor shape → one bonk.io layer, in float32-exact shortest decimals. */
export function shapeToBonkLayer(shape) {
  const { scale, x, y } = toBonkUnits(shape);
  return {
    id: shape.id,
    scale: float32Decimal(scale),
    angle: float32Decimal((shape.angle * 180) / Math.PI),
    x: float32Decimal(x),
    y: float32Decimal(y),
    flipX: !!shape.flipX,
    flipY: !!shape.flipY,
    color: hexToColor(shape.color),
  };
}

/** bonk.io skin → { baseColor, shapes } (shapes bottom→top). */
export function skinToEditor(skin) {
  return {
    baseColor: colorToHex(skin.bc),
    shapes: [...skin.layers].reverse().map(bonkLayerToShape),
  };
}

/** Editor shapes (bottom→top) and base color → bonk.io skin (layers top→bottom). */
export function editorToSkin(shapes, baseColor) {
  return {
    bc: hexToColor(baseColor),
    layers: [...shapes].reverse().map(shapeToBonkLayer),
  };
}
