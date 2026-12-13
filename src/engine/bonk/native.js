// Strict checks on the final bonk.io skin (docs/skin-engine-ai-roadmap.md,
// phase 0 PR 3). Pure; browser and Node.
//
// Three kinds of rule, kept apart (docs/native-compatibility-audit.md):
// - Draft: the editor may hold anything (17+ shapes, hidden shapes, a
//   reference image). That's validate.js, which checks editor shapes.
// - Serialization: encodeSkin writes whatever it's given (drafts, share links).
// - Wearable: what this file checks, on the final { bc, layers } that would be
//   encoded. A skin is wearable only if bonk would keep every value as it is
//   (Skin.makeSafe changes nothing) and other players would see its layers
//   (Skin.fromObject keeps 0..16). Owner decision 2026-12-12: Wear refuses
//   anything else, with no "wear anyway"; 17+ shapes can still be copied and
//   published, for viewing.
//
// Warnings don't stop Wear: they're things bonk keeps but doesn't draw.
import { encodeSkin } from "./encodeSkin.js";

export const NATIVE = Object.freeze({
  MAX_LAYERS: 16,
  ID_MIN: 1,
  ID_MAX: 115,
  SCALE_MAX: 10, // |scale|; makeSafe → 0.25
  POS_MAX: 99999, // |x|, |y|; makeSafe → 0
  ANGLE_MAX: 9999, // |angle| in degrees; makeSafe → 0
  COLOR_MAX: 0xffffff, // colours 0..0xffffff; makeSafe → black (layers), #448aff (base)
  DRAW_POS_MAX: 9999, // the renderer skips a layer with |x| or |y| past this
  PREVIEW_SCALE_MIN: 0.08 / (245 / 36), // smallest scale bonk's biggest menu preview draws (≈0.0118)
});

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v, max) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max;

/**
 * Problems with one bonk layer: [{ level: "error" | "warn", field, code, msg }].
 * Errors are values bonk's makeSafe would change.
 */
export function nativeLayerIssues(l) {
  const out = [];
  const err = (field, code, msg) => out.push({ level: "error", field, code, msg });
  const warn = (field, code, msg) => out.push({ level: "warn", field, code, msg });

  if (!isInt(l.id, NATIVE.ID_MIN, NATIVE.ID_MAX)) err("id", "id", `shape ${l.id} doesn't exist (1–115); bonk shows shape 1`);
  if (!isNum(l.scale, NATIVE.SCALE_MAX)) err("scale", "scale", `scale ${l.scale} is outside ±10; bonk resets it to 0.25`);
  if (!isNum(l.angle, NATIVE.ANGLE_MAX)) err("angle", "angle", `angle ${l.angle}° is outside ±9999°; bonk resets it to 0°`);
  for (const k of ["x", "y"]) {
    if (!isNum(l[k], NATIVE.POS_MAX)) err(k, "pos", `${k} ${l[k]} is outside ±99999; bonk moves it to 0`);
  }
  for (const k of ["flipX", "flipY"]) {
    if (typeof l[k] !== "boolean") err(k, "flip", `${k} isn't true or false; bonk makes it false`);
  }
  if (!isInt(l.color, 0, NATIVE.COLOR_MAX)) err("color", "color", `colour ${l.color} isn't a colour; bonk makes it black`);

  if (out.length === 0) {
    if (Math.abs(l.x) > NATIVE.DRAW_POS_MAX || Math.abs(l.y) > NATIVE.DRAW_POS_MAX) {
      warn("x", "undrawn", `more than 9999 from the middle; bonk keeps it but doesn't draw it`);
    }
    if (l.scale < 0) warn("scale", "negative", "negative scale: bonk.io draws it un-flipped (use Flip H/V instead)");
    if (l.scale === 0) warn("scale", "zero", "scale 0: bonk keeps it but it's invisible");
    else if (Math.abs(l.scale) < NATIVE.PREVIEW_SCALE_MIN) warn("scale", "small", "tiny: it may not show in bonk's menu previews");
  }
  return out;
}

/**
 * The final skin { bc, layers } (bonk's order, layers[0] on top) →
 * { ok, errors, warnings }. Each issue has `layer` (index in `layers`, or
 * null for the whole skin). ok = wearable.
 */
export function nativeSkinIssues(skin) {
  const errors = [];
  const warnings = [];
  if (!skin || typeof skin !== "object" || !Array.isArray(skin.layers)) {
    errors.push({ level: "error", layer: null, field: "skin", code: "skin", msg: "not a skin" });
    return { ok: false, errors, warnings };
  }
  if (!isInt(skin.bc, 0, NATIVE.COLOR_MAX)) {
    errors.push({ level: "error", layer: null, field: "bc", code: "color", msg: `base colour ${skin.bc} isn't a colour; bonk uses #448aff` });
  }
  if (skin.layers.length > NATIVE.MAX_LAYERS) {
    errors.push({
      level: "error",
      layer: null,
      field: "layers",
      code: "count",
      msg: `${skin.layers.length} shapes: bonk shows other players only your base colour past ${NATIVE.MAX_LAYERS}`,
    });
  }
  skin.layers.forEach((l, layer) => {
    if (!l || typeof l !== "object") {
      errors.push({ level: "error", layer, field: "layer", code: "layer", msg: "not a layer" });
      return;
    }
    for (const issue of nativeLayerIssues(l)) (issue.level === "error" ? errors : warnings).push({ ...issue, layer });
  });
  return { ok: errors.length === 0, errors, warnings };
}

/** Thrown by encodeWearable; `issues` is nativeSkinIssues's result. */
export class NotWearableError extends Error {
  constructor(issues) {
    super(issues.errors[0]?.msg ?? "not wearable");
    this.name = "NotWearableError";
    this.issues = issues;
  }
}

/** The skin code for Wear, or a NotWearableError. Drafts use encodeSkin. */
export function encodeWearable(skin) {
  const issues = nativeSkinIssues(skin);
  if (!issues.ok) throw new NotWearableError(issues);
  return encodeSkin(skin);
}
