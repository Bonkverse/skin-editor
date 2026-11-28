// What the beta shows people: bonk.io units (the ball's radius is 15) and
// degrees, as in bonk.io and BonkLeagues, not editor pixels and radians.
import { BONK_UNIT_PX } from "../engine/bonk/constants.js";

const round = (v, places) => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};

/** Editor shape → the numbers the inspector shows. */
export function shapeFields(s) {
  return {
    x: round(s.x / BONK_UNIT_PX, 2),
    y: round(s.y / BONK_UNIT_PX, 2),
    scale: round(s.scale / BONK_UNIT_PX, 3),
    angle: round(((s.angle || 0) * 180) / Math.PI, 1),
  };
}

/** One edited inspector field → the patch for the editor shape. */
export function fieldPatch(field, value) {
  switch (field) {
    case "x":
      return { x: value * BONK_UNIT_PX };
    case "y":
      return { y: value * BONK_UNIT_PX };
    case "scale":
      return { scale: value * BONK_UNIT_PX };
    case "angle":
      return { angle: (value * Math.PI) / 180 };
    default:
      throw new Error(`unknown field ${field}`);
  }
}
