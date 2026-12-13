// How bonk.io itself draws a skin's previews (docs/skin-engine-ai-roadmap.md,
// phase 0 PR 5). Pure; browser and Node.
//
// From bonk.io's AvatarRenderer.createImage and its skin editor's
// ContainerSkinRenderer (bonk-core in Bonkverse/ReplayRenderer):
// - The ball is 15 of 36 units across the image: radius 15 × (width / 36).
// - A layer is drawn with |scale| (a negative scale draws un-flipped), and
//   skipped if it can't be drawn (|x| or |y| over 9999, scale over 999,
//   angle over 9999, a bad id, colour or flip) or if it's too small for this
//   image: scale × (physical width / 36) < 0.08.
// - In a team (2..5) every colour gets the team's hue, keeping saturation and
//   lightness, and a ring in the team colour is drawn.
// The skin is first read back from its code (float32 values) and made safe,
// as bonk.io does when it loads it.

/**
 * Every place bonk.io shows a skin: CSS size, the multiplier bonk renders at
 * (× devicePixelRatio, except its own editor), and its drop shadow
 * (offset × radius, opacity), or none.
 */
export const PREVIEW_CONTEXTS = Object.freeze([
  { key: "chat", label: "Chat", size: 12, multiplier: 2, dpr: true, shadow: [0.1, 0.5] },
  { key: "topbar", label: "Top bar", size: 33, multiplier: 4, dpr: true, shadow: null },
  { key: "players", label: "Player list", size: 36, multiplier: 2, dpr: true, shadow: [0.08, 0.3] },
  { key: "lobby", label: "Lobby", size: 100, multiplier: 2, dpr: true, shadow: [0.05, 0.3] },
  { key: "guest", label: "Guest box", size: 150, multiplier: 1, dpr: true, shadow: null },
  { key: "winner", label: "Winner", size: 200, multiplier: 2, dpr: true, shadow: [0.04, 0.3] },
  { key: "editor", label: "bonk.io editor", size: 245, multiplier: 1, dpr: false, shadow: [0.04, 0.25] },
]);

/** Pixels bonk.io draws this context at (before the browser scales the image). */
export function physicalSize(context, devicePixelRatio = 1) {
  return context.size * context.multiplier * (context.dpr ? devicePixelRatio : 1);
}

// Teams: 1 is "no team" (free for all); 2 red, 3 blue, 4 green, 5 yellow.
export const TEAMS = Object.freeze([
  { team: 1, label: "No team", hue: null, ring: null },
  { team: 2, label: "Red", hue: 4, ring: 16007990 },
  { team: 3, label: "Blue", hue: 207, ring: 2201331 },
  { team: 4, label: "Green", hue: 122, ring: 5025616 },
  { team: 5, label: "Yellow", hue: 54, ring: 16771899 },
]);

// bonk.io's own colour conversions (AvatarRenderer.hexToHSL / HSLToHex),
// rounding included, so team colours come out to the same integer.
export function hexToHSL(color) {
  const r = ((color >> 16) & 255) / 255;
  const g = ((color >> 8) & 255) / 255;
  const b = (color & 255) / 255;
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  const d = max - min;
  let h = 0;
  if (d === 0) h = 0;
  else if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = Math.round(h * 60);
  if (h < 0) h += 360;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s: +(s * 100).toFixed(1), l: +(l * 100).toFixed(1) };
}

export function hslToColor(h, s, l) {
  s /= 100;
  l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h >= 0 && h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else if (h < 360) [r, g, b] = [c, 0, x];
  return Math.round((r + m) * 255) * 65536 + Math.round((g + m) * 255) * 256 + Math.round((b + m) * 255);
}

/** A colour as bonk.io shows it for `team` (unchanged outside teams 2..5). */
export function teamify(color, team) {
  const t = TEAMS.find((x) => x.team === team);
  if (!t || t.hue == null) return color;
  const { s, l } = hexToHSL(color);
  return hslToColor(t.hue, s, l);
}

const inRange = (v, lo, hi) => v >= lo && v <= hi;

/** bonk.io's Skin.makeSafe: what the game keeps after loading a skin. */
export function makeSafe({ bc, layers }) {
  return {
    bc: inRange(bc, 0, 16777215) ? bc : 4492031,
    layers: layers
      .filter((l) => l != null)
      .map((l) => ({
        id: inRange(l.id, 1, 115) ? l.id : 1,
        scale: inRange(l.scale, -10, 10) ? l.scale : 0.25,
        angle: inRange(l.angle, -9999, 9999) ? l.angle : 0,
        x: inRange(l.x, -99999, 99999) ? l.x : 0,
        y: inRange(l.y, -99999, 99999) ? l.y : 0,
        flipX: typeof l.flipX === "boolean" ? l.flipX : false,
        flipY: typeof l.flipY === "boolean" ? l.flipY : false,
        color: inRange(l.color, 0, 16777215) ? l.color : 0,
      })),
  };
}

/**
 * The layers bonk.io draws in an image `physical` pixels wide, bottom first,
 * each with |scale|; plus how many it skipped and why.
 */
export function previewLayers(skin, physical) {
  const unitPx = physical / 36; // pixels per skin unit
  const drawn = [];
  const skipped = { tooSmall: 0, undrawable: 0 };
  // bonk.io adds layers from the last to the first: layers[0] ends on top.
  for (let i = skin.layers.length - 1; i >= 0; i--) {
    const l = { ...skin.layers[i], scale: Math.abs(skin.layers[i].scale) };
    if (
      !(l.id >= 0 && l.id <= 115) ||
      Math.abs(l.x) > 9999 ||
      Math.abs(l.y) > 9999 ||
      l.scale > 999 ||
      l.angle > 9999 ||
      Number.isNaN(l.color) ||
      typeof l.color !== "number" ||
      typeof l.flipX !== "boolean" ||
      typeof l.flipY !== "boolean"
    ) {
      skipped.undrawable++;
      continue;
    }
    if (l.scale * unitPx < 0.08) {
      skipped.tooSmall++;
      continue;
    }
    drawn.push(l);
  }
  return { layers: drawn, skipped };
}
