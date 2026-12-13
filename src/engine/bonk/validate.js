// "Will this survive bonk.io?" checks: the single source of truth.
// Scale/position checks convert to bonk units; off-canvas is real OBB↔circle
// geometry in editor pixels (needs each shape's svgCache meta).
// Pure: the messages people see are in src/validationToasts.js.
import { BALL_RADIUS_PX } from "./constants.js";
import { toBonkUnits } from "./convert.js";

const BONK_UNIT = 245 / 36;                     // bonk internal px per unit (≈6.80556)

export const BONK_SCALE_MAX  = 10;              // makeSafe: |scale|>10 → 0.25 (DESTRUCTIVE on load)
// Menu previews (AvatarRenderer.createImage) skip a layer when
// scale × (previewSize/36) < 0.08. This uses the largest preview (245 px), so
// it is the smallest scale that shows anywhere; smaller previews (lobby list,
// chat) drop layers a bit bigger than this too. In a match every layer draws.
export const BONK_SCALE_MIN  = 0.08 / BONK_UNIT; // ≈0.011755 (soft)
export const BONK_POS_HARD   = 99999;           // makeSafe: |x|,|y|>99999 → 0 (DESTRUCTIVE on load)
export const BONK_POS_DRAW   = 9999;            // renderers skip a layer with |x| or |y| past this (kept, not drawn)
export const BONK_ANGLE_MAX  = 9999;            // makeSafe: |angle|>9999° → 0 (DESTRUCTIVE on load)
// fromObject (how other players, the lobby and replays get your skin) keeps
// the layers only if there are 0..16 of them; otherwise they're all dropped
// and only the base colour shows. Your own skin, loaded from its code, still
// shows every layer to you.
export const BONK_MAX_LAYERS = 16;

// ── Off-canvas: oriented bounding box (rotated, scaled) vs ball circle ───────
// All in editor pixels — shape center (s.x,s.y), half-extents from svgCache,
// and BALL_RADIUS_PX share one coordinate space. Returns true only when the
// whole box is clear of the ball (closest point on box to ball center > radius).
export function isShapeOffCanvas(s, meta) {
  if (!meta) return false;                      // size unknown yet → don't warn
  const scale = Math.abs(s.scale);
  const hw = (meta.w / 2) * scale;
  const hh = (meta.h / 2) * scale;
  const ang = s.angle || 0;                     // editor angle is radians
  const cos = Math.cos(ang), sin = Math.sin(ang);

  // Ball center (0,0) expressed in the shape's local frame: R(-θ)·(−center)
  const dx = -s.x, dy = -s.y;
  const localX =  dx * cos + dy * sin;
  const localY = -dx * sin + dy * cos;

  // Closest point on the axis-aligned box (in local frame) to the ball center
  const cx = Math.max(-hw, Math.min(hw, localX));
  const cy = Math.max(-hh, Math.min(hh, localY));
  const ex = localX - cx, ey = localY - cy;

  return ex * ex + ey * ey > BALL_RADIUS_PX * BALL_RADIUS_PX;
}

// ── Per-shape issues (editor-space shape + its svgCache meta) ────────────────
export function editorShapeIssues(s, meta) {
  const out = [];
  const units = toBonkUnits(s);
  const bonkScale = Math.abs(units.scale);
  const bonkX = units.x;
  const bonkY = units.y;

  // NaN or Infinity (only from imported skins): bonk resets the value.
  if (![s.scale, s.x, s.y, s.angle ?? 0].every(Number.isFinite)) {
    out.push({ level: "error", code: "nonfinite", msg: "a number isn't a number (NaN or infinite) — bonk resets it" });
    return out;
  }

  if (units.scale < 0) {
    out.push({ level: "warn", code: "negative", msg: "negative scale — bonk.io draws it un-flipped (use Flip H/V instead)" });
  }

  if (bonkScale > BONK_SCALE_MAX) {
    out.push({ level: "error", code: "large", msg: `scale ${bonkScale.toFixed(2)} > 10 — bonk resets it to 0.25` });
  } else if (bonkScale > 0 && bonkScale < BONK_SCALE_MIN) {
    out.push({ level: "warn", code: "small", msg: `scale ${bonkScale.toFixed(4)} is tiny — it may not show in bonk's small previews` });
  }

  if (Math.abs(bonkX) > BONK_POS_HARD || Math.abs(bonkY) > BONK_POS_HARD) {
    out.push({ level: "error", code: "pos", msg: `position out of range — bonk resets it to (0,0)` });
  } else if (Math.abs(bonkX) > BONK_POS_DRAW || Math.abs(bonkY) > BONK_POS_DRAW) {
    out.push({ level: "warn", code: "undrawn", msg: `more than ${BONK_POS_DRAW} from the middle — bonk keeps it but doesn't draw it` });
  }

  const degrees = ((s.angle || 0) * 180) / Math.PI; // editor angle is radians
  if (Math.abs(degrees) > BONK_ANGLE_MAX) {
    out.push({ level: "error", code: "angle", msg: `angle ${Math.round(degrees)}° is past ±${BONK_ANGLE_MAX}° — bonk resets it to 0°` });
  }

  if (isShapeOffCanvas(s, meta)) {
    out.push({ level: "warn", code: "offcanvas", msg: `entirely off the ball — won't show until part of it overlaps` });
  }

  return out;
}

// ── Whole-skin validation (editor shapes + svgCache) ────────────────────────
export function validateSkin(shapeList, svgCache) {
  const perShape = shapeList.map((s, i) => ({
    index: i,
    issues: editorShapeIssues(s, svgCache?.get(s.id)),
  }));
  const errors   = perShape.filter((p) => p.issues.some((x) => x.level === "error"));
  const warnings = perShape.filter((p) => p.issues.some((x) => x.level === "warn"));
  const tooMany  = shapeList.length > BONK_MAX_LAYERS;

  const count = (code) => perShape.filter((p) => p.issues.some((x) => x.code === code)).length;
  const counts = { tooMany, large: count("large"), off: count("offcanvas"), small: count("small"), angle: count("angle") };

  return { perShape, errors, warnings, tooMany, counts, ok: errors.length === 0 && !tooMany };
}
