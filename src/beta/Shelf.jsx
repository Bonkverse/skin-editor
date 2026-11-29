// The shape shelf: every bonk.io shape, always in view. Click adds one in the
// middle of the ball. Names, categories, Recent and quick add (Q) come in
// phase 1 (RFC-0005); for now shapes are found by number.
import { memo, useMemo, useState } from "react";
import { TOTAL_BONK_SHAPES } from "../engine/bonk/constants.js";
import ShapeThumbnail from "../components/ShapeThumbnail";
import Icon from "./Icon.jsx";

const ALL = Array.from({ length: TOTAL_BONK_SHAPES }, (_, i) => i + 1);

// memo: the shelf draws 115 SVGs; without it every frame of a drag on the
// canvas redraws them all.
// embedded: inside the phone sheet, which has its own tabs (no title or
// hide button).
export default memo(function Shelf({ open, setOpen, ready, onAdd, embedded = false }) {
  const [query, setQuery] = useState("");
  const found = useMemo(() => {
    const q = query.trim();
    return q ? ALL.filter((id) => String(id).includes(q)) : ALL;
  }, [query]);

  if (!open) {
    return (
      <div className="be-shelf be-shelf--closed">
        <button className="bv-btn bv-btn--icon" type="button" aria-label="Show shapes" title="Show shapes" onClick={() => setOpen(true)}>
          <Icon name="panelLeft" />
        </button>
      </div>
    );
  }

  return (
    <aside className={`be-shelf ${embedded ? "be-shelf--embedded" : ""}`} aria-label="Shapes">
      {!embedded && (
      <div className="be-panel-head">
        <h2 className="be-panel-title">Shapes</h2>
        <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label="Hide shapes" title="Hide shapes" onClick={() => setOpen(false)}>
          <Icon name="panelLeft" />
        </button>
      </div>
      )}
      <label>
        <span className="bv-visually-hidden">Find a shape by number</span>
        <input
          className="bv-input be-search"
          type="search"
          inputMode="numeric"
          placeholder="Shape number, e.g. 14"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="be-section-label">
        {found.length === ALL.length ? `All shapes · ${ALL.length}` : `${found.length} found`}
      </div>
      <div className="be-tiles">
        {ready &&
          found.map((id) => (
            <button key={id} className="be-tile" type="button" title={`Add shape ${id}`} onClick={() => onAdd(id)}>
              <ShapeThumbnail id={id} size={30} color="currentColor" />
              <span>{id}</span>
            </button>
          ))}
      </div>
      <p className="be-panel-note">
        {embedded
          ? "Tap a shape to add it. Drag a shape on the ball to move it; its corner handle resizes and rotates. Pinch to zoom, two fingers to pan."
          : "Click a shape to add it in the middle of the ball."}
      </p>
    </aside>
  );
});
