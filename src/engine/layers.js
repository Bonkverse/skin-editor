// Reordering layers (RFC-0005 1D). Editor shapes are bottom→top: the last
// one is drawn on top. Each function returns { shapes, selected } — the new
// list and where the given shapes ended up — and never changes its input.

/**
 * Moves the shape at `from` so it ends up at index `to`. `selected` is where
 * the shapes in `keep` (default: the moved one) end up, so a caller can keep
 * the current selection instead of selecting the moved shape.
 */
export function moveTo(shapes, from, to, keep = [from]) {
  const n = shapes.length;
  if (from < 0 || from >= n) return { shapes, selected: [] };
  const t = Math.max(0, Math.min(n - 1, to));
  const order = shapes.map((_, i) => i);
  order.splice(from, 1);
  order.splice(t, 0, from);
  const where = new Map(order.map((old, i) => [old, i]));
  return {
    shapes: order.map((i) => shapes[i]),
    selected: keep.filter((i) => where.has(i)).map((i) => where.get(i)),
  };
}

/** Puts the chosen shapes on top (front), keeping their order. */
export function toFront(shapes, indices) {
  const pick = new Set(indices);
  const rest = shapes.filter((_, i) => !pick.has(i));
  const moved = shapes.filter((_, i) => pick.has(i));
  return { shapes: [...rest, ...moved], selected: moved.map((_, k) => rest.length + k) };
}

/** Puts the chosen shapes at the bottom (back), keeping their order. */
export function toBack(shapes, indices) {
  const pick = new Set(indices);
  const rest = shapes.filter((_, i) => !pick.has(i));
  const moved = shapes.filter((_, i) => pick.has(i));
  return { shapes: [...moved, ...rest], selected: moved.map((_, k) => k) };
}

/** Shapes that go into the skin: hidden ones stay in the editor only. */
export function visibleShapes(shapes) {
  return shapes.filter((s) => !s.hidden);
}
