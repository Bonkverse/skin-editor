// Exporting the skin as images (RFC-0005 2C, owner 2026-12-13): PNG with a
// transparent background or SVG, drawn the way bonk.io draws it
// (renderNativePreview), in any mix of the normal and team colour versions.
// Several versions come as separate files in a .zip, or side by side in one
// PNG. Hidden shapes are left out, like everything else the skin becomes.
import { TEAMS } from "../engine/bonk/nativePreview.js";

export const SIZES = [256, 512, 1024];
export const VERSIONS = TEAMS.map((t) => ({ team: t.team, label: t.team === 1 ? "Normal" : t.label }));

/** A file name from the skin's name: letters, numbers and dashes. */
export function fileBase(name) {
  const base = (name || "")
    .trim()
    .replace(/[^A-Za-z0-9 _-]+/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 40);
  return base || "skin";
}

/** "skin-red.png"; the normal version has no suffix. */
export function fileName(name, team, ext) {
  const v = VERSIONS.find((x) => x.team === team);
  return `${fileBase(name)}${team === 1 ? "" : `-${v.label.toLowerCase()}`}.${ext}`;
}

/** The plan for an export: which files, or one combined image. */
export function plan({ name, format, teams, together }) {
  const chosen = VERSIONS.filter((v) => teams.includes(v.team)).map((v) => v.team);
  if (chosen.length === 0) return { files: [] };
  if (chosen.length > 1 && together && format === "png") {
    return { combined: { teams: chosen, name: `${fileBase(name)}-teams.png` } };
  }
  const files = chosen.map((team) => ({ team, name: fileName(name, team, format) }));
  return files.length > 1 ? { files, zip: `${fileBase(name)}-${format}.zip` } : { files };
}

/**
 * The SVG for one version, cropped to the ball (bonk's preview has a margin
 * for its shadow). `render` is renderNativePreview (passed in, so this file
 * stays loadable in Node tests).
 */
export function skinSvg(render, skin, { size, team, idPrefix }) {
  const { svg } = render(skin, { physical: size, team, idPrefix });
  return svg.replace('viewBox="-18 -18 36 36"', 'viewBox="-15 -15 30 30"');
}
