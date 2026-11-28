// The inspector: the selected shape's colour, position, size and angle in
// bonk.io units, flips and order. With nothing selected, the ball's base
// colour. Eyedropper, palette and layer labels come in phase 3 (RFC-0005).
import { useState } from "react";
import ShapeThumbnail from "../components/ShapeThumbnail";
import { shapeFields, fieldPatch } from "./units.js";
import Icon from "./Icon.jsx";

const HEX = /^#[0-9a-f]{6}$/i;

/** Colour: a swatch that opens the system picker, and the hex to type. */
function ColorField({ label, value, onChange }) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? value.toUpperCase();
  function commit() {
    if (draft === null) return;
    const v = draft.startsWith("#") ? draft : `#${draft}`;
    if (HEX.test(v)) onChange(v.toLowerCase());
    setDraft(null);
  }
  return (
    <div className="be-color">
      <label className="be-color__swatch" style={{ background: value }}>
        <span className="bv-visually-hidden">{label}</span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <label>
        <span className="bv-visually-hidden">{label}, hex</span>
        <input
          className="bv-input be-hex"
          value={shown}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
      </label>
    </div>
  );
}

/** A number typed in bonk units; applied on Enter or when focus leaves. */
function NumberField({ label, value, onCommit }) {
  const [draft, setDraft] = useState(null);
  function commit() {
    if (draft === null) return;
    const n = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(n)) onCommit(n);
    setDraft(null);
  }
  return (
    <label className="be-field">
      <span>{label}</span>
      <input
        className="bv-input"
        inputMode="decimal"
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(null);
        }}
      />
    </label>
  );
}

export default function Inspector({ shapes, baseColor, setBaseColor }) {
  const sel = shapes.selectedIndices;

  if (sel.length === 0) {
    return (
      <section className="be-inspector" aria-label="Ball">
        <h2 className="be-panel-title">Ball</h2>
        <ColorField label="Base colour" value={baseColor} onChange={setBaseColor} />
        <p className="be-panel-note">Select a shape on the ball or in Layers to edit it.</p>
      </section>
    );
  }

  if (sel.length > 1) {
    const first = shapes.shapes[sel[0]];
    return (
      <section className="be-inspector" aria-label="Selected shapes">
        <h2 className="be-panel-title">{sel.length} shapes selected</h2>
        <ColorField label="Colour" value={first.color} onChange={(color) => shapes.updateSelectedShapes({ color })} />
        <div className="be-row">
          <button className="bv-btn be-btn--sm" type="button" onClick={() => shapes.updateSelectedShapes({ flipX: !first.flipX })}>
            Flip H
          </button>
          <button className="bv-btn be-btn--sm" type="button" onClick={() => shapes.updateSelectedShapes({ flipY: !first.flipY })}>
            Flip V
          </button>
          <button className="bv-btn be-btn--sm bv-btn--danger-outline" type="button" onClick={shapes.deleteSelected}>
            <Icon name="trash" size={16} /> Delete
          </button>
        </div>
      </section>
    );
  }

  const index = sel[0];
  const s = shapes.shapes[index];
  if (!s) return null;
  const f = shapeFields(s);
  const set = (field) => (v) => shapes.updateShape(index, fieldPatch(field, v));
  const top = index === shapes.shapes.length - 1;
  const bottom = index === 0;

  return (
    // key: typed-but-unapplied values belong to this shape only.
    <section className="be-inspector" aria-label="Selected shape" key={index}>
      <div className="be-inspector__head">
        <span className="be-thumb" style={{ color: s.color, background: baseColor }}>
          <ShapeThumbnail id={s.id} size={30} color="currentColor" />
        </span>
        <div>
          <h2 className="be-panel-title">Shape {s.id}</h2>
          <div className="be-meta">Layer {shapes.shapes.length - index} from the top</div>
        </div>
      </div>
      <ColorField label="Colour" value={s.color} onChange={(color) => shapes.updateShape(index, { color })} />
      <div className="be-fields">
        <NumberField label="X" value={f.x} onCommit={set("x")} />
        <NumberField label="Y" value={f.y} onCommit={set("y")} />
        <NumberField label="Scale" value={f.scale} onCommit={set("scale")} />
        <NumberField label="Angle °" value={f.angle} onCommit={set("angle")} />
      </div>
      <p className="be-meta">In bonk.io units: the ball's radius is 15.</p>
      <div className="be-row">
        <button className="bv-btn be-btn--sm" type="button" aria-pressed={s.flipX} onClick={() => shapes.updateShape(index, { flipX: !s.flipX })}>
          Flip H
        </button>
        <button className="bv-btn be-btn--sm" type="button" aria-pressed={s.flipY} onClick={() => shapes.updateShape(index, { flipY: !s.flipY })}>
          Flip V
        </button>
        <button className="bv-btn be-btn--sm" type="button" disabled={top} onClick={() => shapes.moveShapeUp(index)}>
          Forward
        </button>
        <button className="bv-btn be-btn--sm" type="button" disabled={bottom} onClick={() => shapes.moveShapeDown(index)}>
          Backward
        </button>
        <button className="bv-btn be-btn--sm bv-btn--danger-outline" type="button" onClick={() => shapes.deleteShape(index)}>
          <Icon name="trash" size={16} /> Delete
        </button>
      </div>
    </section>
  );
}
