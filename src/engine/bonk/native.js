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
// - Adjusted (owner, 2026-12-13, RFC-0005 2D): a scale, angle or position
//   that's a number but past bonk's limit is still an error here (so `ok`
//   and the current editor are unchanged), marked `adjust: true`. The beta
//   wears these with a warning (`wearable`, encodeWearable's allowAdjusted),
//   as bonkverse.io does; it resets the value. Over 16 shapes, and values
//   that aren't numbers, are never wearable.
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
  // A number past the limit: bonk resets it, but the skin can still be worn.
  const fix = (field, code, msg) => out.push({ level: "error", adjust: true, field, code, msg });
  const past = (v, max) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) > max;
  const warn = (field, code, msg) => out.push({ level: "warn", field, code, msg });

  if (!isInt(l.id, NATIVE.ID_MIN, NATIVE.ID_MAX)) err("id", "id", `shape ${l.id} doesn't exist (1–115); bonk shows shape 1`);
  if (!isNum(l.scale, NATIVE.SCALE_MAX)) (past(l.scale, NATIVE.SCALE_MAX) ? fix : err)("scale", "scale", `scale ${l.scale} is outside ±10; bonk resets it to 0.25`);
  if (!isNum(l.angle, NATIVE.ANGLE_MAX)) (past(l.angle, NATIVE.ANGLE_MAX) ? fix : err)("angle", "angle", `angle ${l.angle}° is outside ±9999°; bonk resets it to 0°`);
  for (const k of ["x", "y"]) {
    if (!isNum(l[k], NATIVE.POS_MAX)) (past(l[k], NATIVE.POS_MAX) ? fix : err)(k, "pos", `${k} ${l[k]} is outside ±99999; bonk moves it to 0`);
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
 * { ok, errors, warnings, adjusted, wearable }. Each issue has `layer`
 * (index in `layers`, or null for the whole skin). ok = bonk keeps it as it
 * is; wearable = ok, or only `adjusted` errors (numbers bonk resets).
 */
export function nativeSkinIssues(skin) {
  const errors = [];
  const warnings = [];
  if (!skin || typeof skin !== "object" || !Array.isArray(skin.layers)) {
    errors.push({ level: "error", layer: null, field: "skin", code: "skin", msg: "not a skin" });
    return result(errors, warnings);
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
  return result(errors, warnings);
}

function result(errors, warnings) {
  const adjusted = errors.filter((e) => e.adjust);
  return { ok: errors.length === 0, errors, warnings, adjusted, wearable: adjusted.length === errors.length };
}

/**
 * What to tell someone wearing a skin bonk adjusts, or null. Matches
 * bonkverse.io's wording (skins/wearing.py describe_adjusted); shapes are
 * numbered from the top, as bonk lists them.
 */
export function describeAdjusted(issues) {
  const shapes = [...new Set((issues?.adjusted ?? []).map((e) => e.layer))];
  if (shapes.length === 0) return null;
  const which = shapes.length === 1 ? `shape ${shapes[0] + 1}` : `${shapes.length} shapes`;
  return `bonk.io adjusts ${which} (too big, too small or too far out), so it may not look exactly as shown`;
}

/** Thrown by encodeWearable; `issues` is nativeSkinIssues's result. */
export class NotWearableError extends Error {
  constructor(issues) {
    super(issues.errors[0]?.msg ?? "not wearable");
    this.name = "NotWearableError";
    this.issues = issues;
  }
}

/**
 * The skin code for Wear, or a NotWearableError. Drafts use encodeSkin.
 * allowAdjusted (the beta): numbers bonk resets don't stop it.
 */
export function encodeWearable(skin, { allowAdjusted = false } = {}) {
  const issues = nativeSkinIssues(skin);
  if (!(allowAdjusted ? issues.wearable : issues.ok)) {
    throw new NotWearableError({ ...issues, errors: allowAdjusted ? issues.errors.filter((e) => !e.adjust) : issues.errors });
  }
  return encodeSkin(skin);
}
