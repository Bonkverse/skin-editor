// A shape SVG's own box, read from its text: the root's width/height ("82",
// "82.0px"), else its viewBox. bonk.io anchors every shape at the centre of
// this box (not at the centre of what's drawn), so the browser loader
// (loadSvg.js) and the server loader (loadSvgNode.js) both anchor here.
// Pure; browser and Node.

/** { width, height } of the root <svg>, or null if it has no size. */
export function svgBoxFromText(raw) {
  const root = raw.match(/<svg\b[^>]*>/);
  if (!root) return null;
  const attr = (name) => (root[0].match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];
  const w = parseFloat(attr("width"));
  const h = parseFloat(attr("height"));
  if (w > 0 && h > 0) return { width: w, height: h };
  const vb = (attr("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) return { width: vb[2], height: vb[3] };
  return null;
}
