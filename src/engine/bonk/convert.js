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

/** One editor shape → one bonk.io layer, rounded to 6 decimals as Export writes. */
export function shapeToBonkLayer(shape) {
  const { scale, x, y } = toBonkUnits(shape);
  return {
    id: shape.id,
    scale: +scale.toFixed(6),
    angle: +((shape.angle * 180) / Math.PI).toFixed(6),
    x: +x.toFixed(6),
    y: +y.toFixed(6),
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
