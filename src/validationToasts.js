// What the editor tells people about bonk.io problems, as toasts.
// The checks themselves are in src/engine/bonk/validate.js.
import { toast } from "./utils/toast";
import { validateSkin, BONK_MAX_LAYERS } from "./engine/bonk/validate";

// ── Gate (Wear/Publish): one summary toast, returns `ok` ────────────────────
// `ok` is false only on DESTRUCTIVE issues (errors or >16 layers); soft
// warnings inform but don't flip it.
export function warnBeforeBonk(shapeList, svgCache) {
  const { errors, warnings, ok } = validateSkin(shapeList, svgCache);

  if (shapeList.length > BONK_MAX_LAYERS) {
    toast(`Your skin has exceeded the max limit of ${BONK_MAX_LAYERS} shapes. Skin cannot be worn in-game`, { type: "error", duration: 5000 });
  } else if (errors.length) {
    const n = errors.length;
    toast(`${n} shape${n > 1 ? "s" : ""} will break in bonk — check Layers`, { type: "error", duration: 4000 });
  } else if (warnings.length) {
    const n = warnings.length;
    toast(`${n} shape${n > 1 ? "s" : ""} may not show in bonk`, { type: "warn", duration: 3500 });
  }
  return ok;
}

// ── Live toasts: fire only on NEW / increased problems vs previous counts ────
// Pass a mutable ref's `.current` as `prev`; this mutates and returns it so a
// standing problem never re-toasts and fixing one stays silent.
export function emitLiveToasts(shapeList, counts, prev) {
  const n = shapeList.length;
  const atLimit = n === BONK_MAX_LAYERS;   // exactly 16
  const overLimit = n > BONK_MAX_LAYERS;   // 17+

  // Fire only on the transition INTO each state, not every tick while there.
  // Dropping below 16 clears both flags, so reaching 16 again re-toasts.
  if (atLimit && !prev.atLimit)
    toast(`Your skin has reached the max limit of ${BONK_MAX_LAYERS} shapes. Skin can still be worn in-game`, { type: "info", duration: 5000 });

  if (overLimit && !prev.overLimit)
    toast(`Your skin has exceeded the max limit of ${BONK_MAX_LAYERS} shapes. Skin cannot be worn in-game`, { type: "error", duration: 5000 });

  if (counts.large > prev.large)
    toast(`${counts.large} shape${counts.large > 1 ? "s" : ""} too large. Make ${counts.large > 1 ? "them" : "it"} smaller to be visible in-game`, { type: "error", duration: 5000 });

  if (counts.off > prev.off)
    toast(`${counts.off} shape${counts.off > 1 ? "s" : ""} off canvas. Move ${counts.off > 1 ? "them" : "it"} in canvas to show in-game`, { type: "warn", duration: 5000 });

  if (counts.small > prev.small)
    toast(`${counts.small} shape${counts.small > 1 ? "s" : ""} too small. Bonk won't draw ${counts.small > 1 ? "them" : "it"}`, { type: "warn", duration: 5000 });

  // Persist all state for next tick. counts carries {large, off, small, tooMany};
  // we add the two layer flags so they survive into the next comparison.
  return Object.assign(prev, counts, { atLimit, overLimit });
}