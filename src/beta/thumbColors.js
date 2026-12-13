// A shape's thumbnail in lists (Layers, the inspector) shows it in its colour
// on the skin's base colour. When the two are too close (a black shape on a
// dark base), the shape would vanish, so it gets a plain light or dark tile
// instead (Karol #12).

function luminance(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio of two "#rrggbb" colours (1..21). */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const MIN_THUMB_CONTRAST = 1.6;
const LIGHT_TILE = "#e9edf1";
const DARK_TILE = "#2a323b";

/** The background for a shape thumbnail: the base colour if the shape shows on it. */
export function thumbBackground(color, baseColor) {
  if (contrast(color, baseColor) >= MIN_THUMB_CONTRAST) return baseColor;
  return luminance(color) < 0.25 ? LIGHT_TILE : DARK_TILE;
}
