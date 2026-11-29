// Separate scale and rotate handles, and snapping (RFC-0005 phase 1, Karol's
// list #7). Pure geometry in world units (editor pixels), so it can be
// tested without a canvas.
//
// - Four corner handles scale about the centre (bonk.io scales are uniform).
// - A round handle above the top edge rotates; Shift snaps to 15° steps.
// - Moving snaps a shape's centre to the ball's middle lines and to other
//   shapes' centres; Alt turns snapping off.

export const HANDLE_PX = 7; // drawn radius / half-size, in screen pixels
export const ROTATE_GAP_PX = 26; // rotate handle's distance above the top edge
export const SNAP_PX = 6; // how close, on screen, a centre must come to snap
export const ANGLE_STEP = Math.PI / 12; // 15°

/** World corners [TL, TR, BR, BL] of a shape's box, rotated with it. */
export function shapeCorners(shape, meta) {
  const hw = (meta.w / 2) * shape.scale;
  const hh = (meta.h / 2) * shape.scale;
  const cos = Math.cos(shape.angle);
  const sin = Math.sin(shape.angle);
  const p = (lx, ly) => ({ x: shape.x + lx * cos - ly * sin, y: shape.y + lx * sin + ly * cos });
  return [p(-hw, -hh), p(hw, -hh), p(hw, hh), p(-hw, hh)];
}

/** Handles for one selected shape: corners, the top-edge midpoint, rotate. */
export function singleHandles(shape, meta, zoom) {
  const corners = shapeCorners(shape, meta);
  const top = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
  // "Up" in the shape's own frame.
  const ux = Math.sin(shape.angle);
  const uy = -Math.cos(shape.angle);
  const gap = ROTATE_GAP_PX / zoom;
  return {
    center: { x: shape.x, y: shape.y },
    corners,
    top,
    rotate: { x: top.x + ux * gap, y: top.y + uy * gap },
  };
}

/** Handles for a group: the axis-aligned box {minX, minY, maxX, maxY}. */
export function groupHandles(b, zoom) {
  const corners = [
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.minY },
    { x: b.maxX, y: b.maxY },
    { x: b.minX, y: b.maxY },
  ];
  const top = { x: (b.minX + b.maxX) / 2, y: b.minY };
  return {
    center: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 },
    corners,
    top,
    rotate: { x: top.x, y: top.y - ROTATE_GAP_PX / zoom },
  };
}

/**
 * Which handle is at (wx, wy): { kind: "rotate" }, { kind: "corner", point },
 * or null. hitScale enlarges the target (3 for a finger).
 */
export function hitHandle(wx, wy, handles, zoom, hitScale = 1) {
  const r = (HANDLE_PX * hitScale) / zoom;
  if (Math.hypot(wx - handles.rotate.x, wy - handles.rotate.y) <= r) return { kind: "rotate" };
  for (const c of handles.corners) {
    if (Math.hypot(wx - c.x, wy - c.y) <= r) return { kind: "corner", point: c };
  }
  return null;
}

/** An angle rounded to the nearest 15°. */
export function snapAngle(angle, step = ANGLE_STEP) {
  return Math.round(angle / step) * step;
}

/** The scale after dragging a corner from `from` to `to` around `center`. */
export function scaleFromCorner(startScale, center, from, to, min = 0.05) {
  const d0 = Math.hypot(from.x - center.x, from.y - center.y);
  if (d0 === 0) return startScale;
  return Math.max(min, startScale * (Math.hypot(to.x - center.x, to.y - center.y) / d0));
}

/**
 * Snaps a point to the nearest target x and y within `threshold`.
 * targets: { xs: number[], ys: number[] }. Returns the snapped point and the
 * guide lines to draw: [{ axis: "x", at }, { axis: "y", at }].
 */
export function snapPoint(x, y, targets, threshold) {
  const pick = (v, list) => {
    let best = null;
    for (const t of list) {
      const d = Math.abs(v - t);
      if (d <= threshold && (best === null || d < Math.abs(v - best))) best = t;
    }
    return best;
  };
  const sx = pick(x, targets.xs);
  const sy = pick(y, targets.ys);
  const guides = [];
  if (sx !== null) guides.push({ axis: "x", at: sx });
  if (sy !== null) guides.push({ axis: "y", at: sy });
  return { x: sx ?? x, y: sy ?? y, guides };
}

/** Snap targets: the ball's middle lines and other visible shapes' centres. */
export function snapTargets(shapes, exclude) {
  const xs = [0];
  const ys = [0];
  shapes.forEach((s, i) => {
    if (exclude.has(i) || s.hidden) return;
    xs.push(s.x);
    ys.push(s.y);
  });
  return { xs, ys };
}
