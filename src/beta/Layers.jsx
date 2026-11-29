// The layer list, top layer first, with the 16-layer budget and what bonk.io
// would change about each shape. Drag to reorder, groups and labels come in
// phases 1 and 3 (RFC-0005).
import { memo } from "react";
import ShapeThumbnail from "../components/ShapeThumbnail";
import { displayName } from "./personal.js";
import { BONK_MAX_LAYERS } from "../engine/bonk/validate.js";

function Layers({ shapes, report, baseColor, personal }) {
  const list = shapes.shapes;
  const issuesAt = (i) => report?.perShape[i]?.issues ?? [];

  function select(e, i) {
    if (e.shiftKey || e.ctrlKey || e.metaKey) shapes.toggleSelection(i);
    else shapes.setSelectedIndices([i]);
  }

  return (
    <section className="be-layers" aria-label="Layers">
      <div className="be-panel-head">
        <h2 className="be-panel-title">
          Layers{" "}
          <span className={list.length > BONK_MAX_LAYERS ? "be-over" : "be-muted"}>
            {list.length}/{BONK_MAX_LAYERS}
          </span>
        </h2>
      </div>
      {list.length === 0 && <p className="be-panel-note">No shapes yet. Add one from Shapes.</p>}
      <ol className="be-layer-list">
        {list
          .map((s, i) => ({ s, i }))
          .reverse()
          .map(({ s, i }) => {
            const issues = issuesAt(i);
            const selected = shapes.selectedIndices.includes(i);
            return (
              <li key={i}>
                <button
                  type="button"
                  className="be-layer"
                  aria-pressed={selected}
                  onClick={(e) => select(e, i)}
                >
                  {/* On the ball's colour, so a white shape on a light theme still shows. */}
                  <span className="be-thumb be-thumb--sm" style={{ color: s.color, background: baseColor }}>
                    <ShapeThumbnail id={s.id} size={20} color="currentColor" />
                  </span>
                  <span className="be-layer__name" title={`Shape ${s.id}`}>{displayName(s.id, personal)}</span>
                  {issues.length > 0 && (
                    <span
                      className={`be-layer__issue ${issues.some((x) => x.level === "error") ? "be-layer__issue--error" : ""}`}
                      title={issues.map((x) => x.msg).join("\n")}
                    >
                      {issues.some((x) => x.level === "error") ? "Changes in bonk" : "Check"}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
      </ol>
      <div className="be-layer be-layer--base" aria-hidden="true">
        <span className="be-layer__name be-muted">Base colour (the ball)</span>
      </div>
    </section>
  );
}

// The list only shows each shape's kind, colour and selection, so moving,
// scaling or rotating a shape (every frame of a drag) doesn't redraw it.
const layerKey = (p) =>
  p.shapes.shapes.map((s) => `${s.id}:${s.color}:${s.hidden ? 1 : 0}`).join(",") + "|" + p.shapes.selectedIndices.join(",");

export default memo(
  Layers,
  (a, b) =>
    a.report === b.report && a.baseColor === b.baseColor && a.personal === b.personal && layerKey(a) === layerKey(b)
);
