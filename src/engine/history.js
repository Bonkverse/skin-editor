// Undo / redo for the editor's shape list, as plain functions.
//
// History is a list of earlier shape lists (oldest first); future is the list
// of undone ones (next redo first). The editor's hook (useShapesEditor) keeps
// them in React state and calls these. A drag or a colour-picker drag is
// recorded once, when it ends, so it undoes in one step.

/** Most undo steps kept; older ones are dropped. */
export const HISTORY_LIMIT = 50;

/** History with `previous` added as the newest undo step. */
export function record(history, previous) {
  return [...history.slice(-HISTORY_LIMIT), previous];
}

/**
 * One undo step, or null when there is nothing to undo.
 * Returns the new { history, future, present }.
 */
export function undo({ history, future, present }) {
  if (history.length === 0) return null;
  return {
    history: history.slice(0, -1),
    future: [present, ...future],
    present: history[history.length - 1],
  };
}

/**
 * One redo step, or null when there is nothing to redo.
 * Returns the new { history, future, present }.
 */
export function redo({ history, future, present }) {
  if (future.length === 0) return null;
  return {
    history: [...history, present],
    future: future.slice(1),
    present: future[0],
  };
}

/**
 * Indices in `after` whose shape is new or changed since `before` (shapes
 * are replaced, never edited in place, so a changed shape is a new object).
 * When only the order changed, the shapes that moved. Used to show what an
 * undo or redo changed.
 */
export function changedIndices(before, after) {
  const old = new Set(before);
  const out = [];
  after.forEach((s, i) => {
    if (!old.has(s)) out.push(i);
  });
  if (out.length || before.length !== after.length) return out;
  // Only the order changed: the shapes that moved.
  return after.flatMap((s, i) => (s !== before[i] ? [i] : []));
}
