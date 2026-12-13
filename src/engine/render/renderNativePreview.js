// A skin as bonk.io draws it in one of its previews, as an SVG string
// (engine/bonk/nativePreview.js has the rules). Coordinates are bonk units:
// the image is 36 units across with the ball's radius 15 at its centre.
// Shapes come from svgCache (loaded by either loader), drawn once in <defs>.
import { previewLayers, teamify, TEAMS } from "../bonk/nativePreview.js";
import { renderShapeDef } from "./renderLayerToSVG.js";
import { svgCache } from "../shapes/svgCache.js";

const hex = (n) => `#${(n >>> 0).toString(16).padStart(6, "0").slice(-6)}`;

/**
 * skin: bonk.io's { bc, layers } as the game keeps it (read back from its
 * code and made safe). physical: the pixels bonk draws at. team: 1..5.
 * shadow: [offset, opacity] or null. Returns { svg, skipped }.
 */
export function renderNativePreview(skin, { physical, team = 1, shadow = null, idPrefix = "p" }) {
  const { layers, skipped } = previewLayers(skin, physical);
  const ids = [...new Set(layers.map((l) => l.id))].filter((id) => svgCache.get(id));
  const ring = TEAMS.find((t) => t.team === team)?.ring;
  const pxPerUnit = physical / 36;
  const clip = `${idPrefix}-ball`;

  const body = layers
    .filter((l) => svgCache.get(l.id))
    .map((l) => {
      const sx = l.scale * (l.flipX ? -1 : 1);
      const sy = l.scale * (l.flipY ? -1 : 1);
      // As a PIXI sprite: anchored at its centre, rotated, scaled, moved.
      return `<g transform="translate(${l.x} ${l.y}) rotate(${l.angle}) scale(${sx} ${sy})" style="color:${hex(teamify(l.color, team))}" fill="currentColor" stroke="currentColor"><use href="#${idPrefix}-${l.id}"/></g>`;
    })
    .join("");

  const defs = ids.map((id) => renderShapeDef(id).replace(/id="bv-shape-\d+"/, `id="${idPrefix}-${id}"`)).join("");
  const shadowCircle = shadow
    ? `<circle cx="${15 * shadow[0]}" cy="${15 * shadow[0]}" r="15" fill="#000" fill-opacity="${shadow[1]}"/>`
    : "";
  // bonk's team ring: line width 0.12 × radius, 1 pixel inside the edge.
  const ringCircle = ring != null
    ? `<circle r="${15 - 1 / pxPerUnit}" fill="none" stroke="${hex(ring)}" stroke-width="${0.12 * 15}"/>`
    : "";

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${physical}" height="${physical}" viewBox="-18 -18 36 36">` +
    `<defs><clipPath id="${clip}"><circle r="15"/></clipPath>${defs}</defs>` +
    shadowCircle +
    `<g clip-path="url(#${clip})"><circle r="15" fill="${hex(teamify(skin.bc, team))}"/>${body}${ringCircle}</g>` +
    `</svg>`;
  return { svg, skipped };
}
