// The layer list, top layer first: the 16-layer budget, what bonk.io would
// change about each shape, and reordering, hiding and locking (RFC-0005 1D).
//
// - Drag a row by its grip to reorder (mouse, pen or finger), or focus the
//   grip and press ↑ / ↓.
// - The eye hides a shape: it isn't drawn, and it's left out of the skin
//   (copy, wear, publish) until shown again.
// - The lock stops a shape being selected or moved on the canvas.
// - The reference image, if there is one, has its own row above or below the
//   shapes (where it's drawn); it isn't a layer of the skin.
// Groups and labels come in phase 3.
import { memo, useRef, useState } from "react";
import ShapeThumbnail from "../components/ShapeThumbnail";
import { displayName } from "./personal.js";
import { BONK_MAX_LAYERS } from "../engine/bonk/validate.js";
import { moveTo } from "../engine/layers.js";
import { thumbBackground } from "./thumbColors.js";
import Icon from "./Icon.jsx";
import { titleWith } from "../keymap.js";

// getShapes() returns the live shapes API: this list skips redraws during
// drags (see the memo below), so its actions must not use a stale copy.
function ImageRow({ image }) {
  const ov = image.overlay;
  return (
    <div className="be-layer-row be-layer-row--image">
      <span className="be-layer__grip be-layer__grip--none" aria-hidden="true" />
      <button
        type="button"
        className="be-layer"
        aria-pressed={image.overlayMode}
        onClick={() => (image.overlayMode ? image.stopEditing() : image.startEditing())}
        title={`${image.overlayMode ? titleWith("Back to the shapes", "deselect") : titleWith("Edit the reference image", "editImage")} (not in the skin)`}
      >
        <img className="be-thumb be-thumb--sm be-image-thumb--sm" src={ov.src} alt="" />
        <span className="be-layer__name">Reference image</span>
      </button>
      <button
        type="button"
        className="be-layer__toggle"
        aria-pressed={ov.visible}
        aria-label={ov.visible ? "Hide the reference image" : "Show the reference image"}
        title={ov.visible ? "Hide the reference image" : "Show the reference image"}
        onClick={() => image.update({ visible: !ov.visible })}
      >
        <Icon name={ov.visible ? "eye" : "eyeOff"} size={16} />
      </button>
      <span className="be-layer__toggle be-layer__grip--none" aria-hidden="true" />
    </div>
  );
}

// onRowMenu(event, index): right-click (or long-press) on a row opens the
// same menu as the shape on the ball (BetaEditor).
function Layers({ shapes, getShapes, report, baseColor, personal, image, onRowMenu }) {
  const hasImage = !!image?.overlay.src;
  const list = shapes.shapes;
  const n = list.length;
  const visible = list.filter((s) => !s.hidden).length;
  const listRef = useRef(null);
  // While dragging: { from: index, to: display position of the gap }.
  const [drag, setDrag] = useState(null);

  // Rows are shown top first: display position p ↔ shape index n-1-p.
  const indexAt = (p) => n - 1 - p;

  function select(e, i) {
    const api = getShapes();
    const s = api.shapes[i];
    if (!s || s.hidden || s.locked) return; // shown dimmed; use the eye or lock first
    if (e.shiftKey || e.ctrlKey || e.metaKey) api.toggleSelection(i);
    else api.setSelectedIndices([i]);
  }

  function toggle(i, key) {
    const api = getShapes();
    const s = api.shapes[i];
    if (!s) return;
    api.updateShape(i, { [key]: !s[key] });
    // A shape that's hidden or locked can't stay selected.
    if (!s[key] && api.selectedIndices.includes(i)) {
      api.setSelectedIndices(api.selectedIndices.filter((x) => x !== i));
    }
  }

  function move(from, to) {
    if (to === from) return;
    const api = getShapes();
    // Reordering keeps whatever was selected (often nothing), so the panel
    // stays on the layers instead of switching to the moved shape.
    api.applyOrder(moveTo(api.shapes, from, to, api.selectedIndices));
  }

  // Which display position the pointer is over, from the rows' midpoints.
  function positionAt(clientY) {
    const rows = [...listRef.current.querySelectorAll("[data-layer-row]")];
    let p = rows.length;
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) {
        p = k;
        break;
      }
    }
    return p; // 0..n: the gap before row p
  }

  function startDrag(e, i) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from: i, gap: n - 1 - i });
  }

  function onDragMove(e) {
    if (!drag) return;
    setDrag({ ...drag, gap: positionAt(e.clientY) });
  }

  function endDrag() {
    if (!drag) return;
    const fromP = n - 1 - drag.from;
    // A gap below the row's own place counts one less once it's removed.
    const toP = drag.gap > fromP ? drag.gap - 1 : drag.gap;
    move(drag.from, indexAt(toP));
    setDrag(null);
  }

  function onGripKey(e, i) {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      move(i, Math.min(n - 1, i + 1));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      move(i, Math.max(0, i - 1));
    }
  }

  return (
    <section className="be-layers" aria-label="Layers">
      <div className="be-panel-head">
        <h2 className="be-panel-title">
          Layers{" "}
          <span className={visible > BONK_MAX_LAYERS ? "be-over" : "be-muted"}>
            {visible}/{BONK_MAX_LAYERS}
          </span>
        </h2>
        {n > visible && <span className="be-meta">{n - visible} hidden</span>}
      </div>
      {n === 0 && <p className="be-panel-note">No shapes yet. Add one from Shapes.</p>}
      {hasImage && !image.overlay.behind && <ImageRow image={image} />}
      <ol className="be-layer-list" ref={listRef}>
        {list
          .map((s, i) => ({ s, i }))
          .reverse()
          .map(({ s, i }, p) => {
            const issues = report?.issuesByIndex?.[i] ?? [];
            const selected = shapes.selectedIndices.includes(i);
            // A layer's own name (right-click → Rename) comes first.
            const shapeName = displayName(s.id, personal);
            const name = s.label || shapeName;
            const error = issues.some((x) => x.level === "error");
            return (
              <li
                key={i}
                data-layer-row=""
                onContextMenu={(e) => {
                  if (!onRowMenu) return;
                  e.preventDefault();
                  onRowMenu(e, i);
                }}
                className={[
                  "be-layer-row",
                  s.hidden && "be-layer-row--hidden",
                  drag?.from === i && "be-layer-row--dragging",
                  drag && drag.gap === p && "be-layer-row--gap-before",
                  drag && drag.gap === n && p === n - 1 && "be-layer-row--gap-after",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <button
                  type="button"
                  className="be-layer__grip"
                  aria-label={`Move ${name}: drag, or use the up and down arrow keys`}
                  title="Drag to reorder (or focus and press ↑ ↓)"
                  onPointerDown={(e) => startDrag(e, i)}
                  onPointerMove={onDragMove}
                  onPointerUp={endDrag}
                  onPointerCancel={() => setDrag(null)}
                  onKeyDown={(e) => onGripKey(e, i)}
                >
                  <Icon name="grip" size={16} />
                </button>
                <button
                  type="button"
                  className="be-layer"
                  aria-pressed={selected}
                  aria-disabled={s.hidden || s.locked || undefined}
                  onClick={(e) => select(e, i)}
                  title={s.locked ? "Locked: unlock it to select or move it" : s.hidden ? "Hidden: show it to select it" : `Shape ${s.id}`}
                >
                  {/* On the ball's colour, so a white shape on a light theme still shows. */}
                  <span className="be-thumb be-thumb--sm" style={{ color: s.color, background: thumbBackground(s.color, baseColor) }}>
                    <ShapeThumbnail id={s.id} size={20} color="currentColor" />
                  </span>
                    <span className="be-layer__name">
                    {name}
                    {s.label && <small className="be-layer__shape"> · {shapeName}</small>}
                  </span>
                  {issues.length > 0 && (
                    <span className={`be-layer__issue ${error ? "be-layer__issue--error" : ""}`} title={issues.map((x) => x.msg).join("\n")}>
                      {error ? "Changes in bonk" : "Check"}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className="be-layer__toggle"
                  aria-pressed={!s.hidden}
                  aria-label={s.hidden ? `Show ${name}` : `Hide ${name}`}
                  title={s.hidden ? "Show (back in the skin)" : "Hide (left out of the skin)"}
                  onClick={() => toggle(i, "hidden")}
                >
                  <Icon name={s.hidden ? "eyeOff" : "eye"} size={16} />
                </button>
                <button
                  type="button"
                  className="be-layer__toggle"
                  aria-pressed={!!s.locked}
                  aria-label={s.locked ? `Unlock ${name}` : `Lock ${name}`}
                  title={s.locked ? "Unlock" : "Lock (can't be selected or moved on the ball)"}
                  onClick={() => toggle(i, "locked")}
                >
                  <Icon name={s.locked ? "lock" : "unlock"} size={16} />
                </button>
              </li>
            );
          })}
      </ol>
      {hasImage && image.overlay.behind && <ImageRow image={image} />}
      <div className="be-layer be-layer--base" aria-hidden="true">
        <span className="be-layer__name be-muted">Base colour (the ball)</span>
      </div>
    </section>
  );
}

// The list only shows each shape's kind, colour, visibility, lock and
// selection, so moving, scaling or rotating a shape (every frame of a drag)
// doesn't redraw it.
const layerKey = (p) =>
  p.shapes.shapes.map((s) => `${s.id}:${s.color}:${s.hidden ? 1 : 0}:${s.locked ? 1 : 0}:${s.label ?? ""}`).join(",") +
  "|" +
  p.shapes.selectedIndices.join(",");

// The image row shows only these, and its buttons use the image's stable
// functions, so moving the image doesn't redraw the list either.
const imageKey = (p) => {
  const o = p.image?.overlay;
  return o?.src ? `${o.src}:${o.visible}:${o.behind}:${p.image.overlayMode}` : "";
};

export default memo(
  Layers,
  (a, b) =>
    a.report === b.report &&
    a.baseColor === b.baseColor &&
    a.personal === b.personal &&
    a.getShapes === b.getShapes &&
    a.onRowMenu === b.onRowMenu &&
    imageKey(a) === imageKey(b) &&
    layerKey(a) === layerKey(b)
);
