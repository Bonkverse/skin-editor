// Shift colours (RFC-0005 3A; owner, 2026-12-13): hue, saturation and
// brightness sliders that move many colours together, keeping their
// differences. For the selected shapes, or (nothing selected) the whole
// skin, ball included. Groups use it too (3C).
//
// Dragging a slider previews live; letting go (or, with the keyboard,
// leaving the slider) makes one undo step and the sliders go back to 0,
// ready for the next nudge. Locked shapes stay as they are.
import { useRef, useState } from "react";
import { isNoShift, shiftHex, shiftShapes, shiftableCount } from "./colours.js";
import { toast } from "../utils/toast";

const SLIDERS = [
  { key: "hue", label: "Hue", min: -180, max: 180, unit: "°" },
  { key: "sat", label: "Saturation", min: -100, max: 100, unit: "" },
  { key: "bright", label: "Brightness", min: -100, max: 100, unit: "" },
];
const ZERO = { hue: 0, sat: 0, bright: 0 };

const signed = (n, unit) => `${n > 0 ? "+" : ""}${n}${unit}`;

/**
 * shapes: the shapes API. indices: the shapes to shift, or null for every
 * shape. ball: { color, set } to shift the ball's colour too (whole skin).
 */
export default function ShiftColours({ shapes, indices, ball = null, title }) {
  const [shift, setShift] = useState(ZERO);
  const start = useRef(null); // { shapes, ball } when a slide began
  const api = useRef(shapes);
  api.current = shapes;

  const count = shiftableCount(shapes.shapes, indices);
  const locked = (indices ? indices.length : shapes.shapes.length) - count;
  const nothing = count === 0 && !ball;

  function apply(next, commit) {
    const s = start.current ?? (start.current = { shapes: api.current.shapes, ball: ball?.color ?? null });
    const moved = shiftShapes(s.shapes, indices, next);
    api.current.changeShapes(() => moved, { commit });
    if (ball && s.ball) ball.set(shiftHex(s.ball, next));
  }

  function slide(key, value) {
    const next = { ...shift, [key]: value };
    setShift(next);
    apply(next, false);
  }

  function finish() {
    const s = start.current;
    if (!s) return;
    if (isNoShift(shift)) {
      // Slid back to 0: put things back, no undo step. (The kept preview
      // start equals the shapes now, so the next edit's undo is unaffected.)
      api.current.changeShapes(() => s.shapes, { commit: false });
      if (ball && s.ball) ball.set(s.ball);
    } else {
      apply(shift, true);
      const what = indices ? `${count} shape${count === 1 ? "" : "s"}` : "the skin";
      const undoBall = ball && s.ball ? () => ball.set(s.ball) : null;
      toast(`Shifted the colours of ${what}`, {
        duration: 5000,
        action: {
          label: "Undo",
          run: () => {
            api.current.undo();
            undoBall?.();
          },
        },
      });
    }
    start.current = null;
    setShift(ZERO);
  }

  return (
    <details className="be-shift">
      <summary className="be-shift__summary">{title}</summary>
      <p className="be-panel-note">Moves every colour together, keeping their differences.</p>
      {SLIDERS.map((sl) => (
        <label key={sl.key} className="be-shift__row">
          <span className="be-shift__label">{sl.label}</span>
          <input
            type="range"
            className="be-shift__range"
            min={sl.min}
            max={sl.max}
            step={1}
            value={shift[sl.key]}
            disabled={nothing}
            onChange={(e) => slide(sl.key, Number(e.target.value))}
            onPointerUp={finish}
            onBlur={finish}
            // Arrows move the slider, not the selected shapes.
            onKeyDown={(e) => e.stopPropagation()}
          />
          <output className="be-shift__value">{signed(shift[sl.key], sl.unit)}</output>
        </label>
      ))}
      {locked > 0 && (
        <p className="be-meta">
          {locked} locked shape{locked === 1 ? "" : "s"} stay{locked === 1 ? "s" : ""} as {locked === 1 ? "it is" : "they are"}.
        </p>
      )}
      {nothing && <p className="be-meta">Every shape here is locked.</p>}
    </details>
  );
}
