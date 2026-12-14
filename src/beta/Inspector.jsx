// The inspector: the selected shape's colour, position, size and angle in
// bonk.io units, flips and order. With nothing selected, the ball's base
// colour or, switched to Canvas, the editor area's colour (only for you).
// The colour picker is the current editor's (React Aria), restyled in
// beta.css. Around it (RFC-0005 3A): the eyedropper, the skin's own colours
// ("In this skin", like Figma's and Canva's document colours) and Shift
// colours. The picker's Recent row lasts for the session only (owner,
// 2026-12-13: no colours saved on the account).
import { memo, useCallback, useMemo, useRef } from "react";
import ShapeThumbnail from "../components/ShapeThumbnail";
import { shapeName } from "../engine/shapes/catalog.js";
import { displayName } from "./personal.js";
import { ShapeNotes } from "./Mine.jsx";
import { toBack, toFront } from "../engine/layers.js";
import ColorPicker from "../components/ColorPicker";
import { CANVAS_PRESETS, DEFAULT_CANVAS_BG } from "../hooks/useCanvasBackground";

// Redraws only when its colour or handlers change, not on every frame of a
// drag on the canvas (React Aria's picker is the costliest part of the side).
const Picker = memo(ColorPicker);
import { shapeFields, fieldPatch } from "./units.js";
import { thumbBackground } from "./thumbColors.js";
import Icon from "./Icon.jsx";
import NumberField from "./NumberField.jsx";
import { ImagePanel, ImageStart, ImageSwatches } from "./ReferenceImage.jsx";
import { keyFor } from "../keymap.js";
import { toast } from "../utils/toast";
import { skinColours } from "./colours.js";
import { EYEDROPPER_UNSUPPORTED, eyedropperSupported } from "./eyedropper.js";
import ShiftColours from "./ShiftColours.jsx";

// "Flip horizontally · X" with this person's key, or just the label.
const withKey = (label, action) => (keyFor(action) ? `${label} · ${keyFor(action)}` : label);

// The theme's canvas colour as a hex, for the picker when no colour is set.
function themeCanvas() {
  const el = document.querySelector(".be-app") ?? document.documentElement;
  const v = getComputedStyle(el).getPropertyValue("--bv-inset").trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : DEFAULT_CANVAS_BG;
}

/**
 * The eyedropper button. Where the browser has no EyeDropper (Firefox,
 * Safari) it stays visible but greyed out, and says why (owner, 2026-12-13).
 */
function Eyedropper({ onPick }) {
  const ok = eyedropperSupported();
  return (
    <button
      type="button"
      className="bv-btn be-btn--sm be-eyedropper"
      aria-disabled={!ok || undefined}
      title={ok ? withKey("Pick a colour from anywhere on screen", "eyedropper") : EYEDROPPER_UNSUPPORTED}
      onClick={onPick}
    >
      <Icon name="pipette" size={16} /> Pick from screen
    </button>
  );
}

/** "In this skin": the ball's colour and the shapes', most used first. */
function SkinSwatches({ shapes, baseColor, onPick }) {
  const colors = useMemo(() => skinColours(shapes, baseColor), [shapes, baseColor]);
  return <ImageSwatches colors={colors} onPick={onPick} label="In this skin" />;
}

export default function Inspector({ shapes, baseColor, setBaseColor, personal, updatePersonal, image, canvas = null, colourFor = "ball", setColourFor = () => {}, onPickColour = () => {} }) {
  const sel = shapes.selectedIndices;
  const ball = useMemo(() => ({ color: baseColor, set: setBaseColor }), [baseColor, setBaseColor]);

  // Stable colour handlers (the shapes API object is new every render).
  const api = useRef(shapes);
  api.current = shapes;
  const selKey = sel.join("-");
  // Every delete says what went, with an Undo (read through the ref: the
  // undo of this render wouldn't know about the delete).
  const deleted = (text) => toast(text, { duration: 5000, action: { label: "Undo", run: () => api.current.undo() } });
  const previewColor = useCallback(
    (color) => {
      const s = api.current;
      if (s.selectedIndices.length === 1) s.updateShape(s.selectedIndices[0], { color }, { commit: false });
      else s.updateSelectedShapes({ color }, { commit: false });
    },
    // A new selection gets new handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selKey]
  );
  const commitColor = useCallback(
    (color) => {
      const s = api.current;
      if (s.selectedIndices.length === 1) s.updateShape(s.selectedIndices[0], { color }, { commit: true });
      else s.updateSelectedShapes({ color }, { commit: true });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selKey]
  );

  const imageColors = image?.overlay.src ? image.overlay.sampledColors : null;
  if (image?.overlayMode && image.overlay.src) return <ImagePanel image={image} setBaseColor={setBaseColor} />;

  if (sel.length === 0) {
    const onCanvas = colourFor === "canvas" && canvas;
    return (
      <section className="be-inspector" aria-label="Colours">
        <h2 className="be-panel-title">Colours</h2>
        {canvas && (
          <div className="be-segmented" role="radiogroup" aria-label="Which colour">
            <button type="button" role="radio" aria-checked={!onCanvas} className="be-segmented__btn" title="The skin's base colour: what players see behind your shapes" onClick={() => setColourFor("ball")}>
              Ball
            </button>
            <button type="button" role="radio" aria-checked={!!onCanvas} className="be-segmented__btn" title="The editor area behind the ball: only for you" onClick={() => setColourFor("canvas")}>
              Canvas
            </button>
          </div>
        )}
        {onCanvas ? (
          <>
            <div className="be-canvas-presets" role="radiogroup" aria-label="Quick canvas colours">
              {CANVAS_PRESETS.map((p, i) => {
                const on = i === 0 ? canvas.isDefault : !canvas.isDefault && p.hex === canvas.canvasBg;
                const name = i === 0 ? "Theme (default)" : p.name;
                return (
                  <button
                    key={p.hex}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={name}
                    title={name}
                    className={`be-canvas-preset ${i === 0 ? "be-canvas-preset--theme" : ""}`}
                    style={i === 0 ? undefined : { background: p.hex }}
                    onClick={() => (i === 0 ? canvas.resetCanvasBg() : canvas.setCanvasBg(p.hex))}
                  />
                );
              })}
            </div>
            <Picker key="canvas" color={canvas.isDefault ? themeCanvas() : canvas.canvasBg} onPreview={canvas.setCanvasBg} onCommit={canvas.setCanvasBg} showSaved={false} />
            <Eyedropper onPick={onPickColour} />
            <p className="be-panel-note">Only for you, in this browser; the current editor uses it too. Your skin doesn't change.</p>
          </>
        ) : (
          <>
            <Picker key="base" color={baseColor} onPreview={setBaseColor} onCommit={setBaseColor} />
            <Eyedropper onPick={onPickColour} />
            <SkinSwatches shapes={shapes.shapes} baseColor={baseColor} onPick={setBaseColor} />
            <ImageSwatches colors={imageColors} onPick={setBaseColor} label="From the reference image" />
            <p className="be-panel-note">The ball's base colour is part of the skin. Select a shape on the ball or in Layers to edit it.</p>
            <ShiftColours shapes={shapes} indices={null} ball={ball} title="Shift every colour in the skin" />
          </>
        )}
        {image && <ImageStart image={image} />}
      </section>
    );
  }

  if (sel.length > 1) {
    const first = shapes.shapes[sel[0]];
    return (
      <section className="be-inspector" aria-label="Selected shapes">
        <div className="be-panel-head">
          <h2 className="be-panel-title">{sel.length} shapes selected</h2>
          <button className="be-link-btn" type="button" title={withKey("Deselect", "deselect")} onClick={shapes.clearSelection}>
            Deselect
          </button>
        </div>
        <Picker key={`sel-${selKey}`} color={first.color} onPreview={previewColor} onCommit={commitColor} />
        <Eyedropper onPick={onPickColour} />
        <SkinSwatches shapes={shapes.shapes} baseColor={baseColor} onPick={commitColor} />
        <ImageSwatches colors={imageColors} onPick={commitColor} label="From the reference image" />
        <ShiftColours key={`shift-${selKey}`} shapes={shapes} indices={sel} title="Shift their colours" />
        <div className="be-row">
          <button className="bv-btn be-btn--sm" type="button" title={withKey("Flip horizontally", "flipX")} onClick={() => shapes.updateSelectedShapes({ flipX: !first.flipX })}>
            Flip H
          </button>
          <button className="bv-btn be-btn--sm" type="button" title={withKey("Flip vertically", "flipY")} onClick={() => shapes.updateSelectedShapes({ flipY: !first.flipY })}>
            Flip V
          </button>
          <button className="bv-btn be-btn--sm" type="button" title="Move them to the top layers" onClick={() => shapes.applyOrder(toFront(shapes.shapes, sel))}>
            To front
          </button>
          <button className="bv-btn be-btn--sm" type="button" title="Move them to the bottom layers" onClick={() => shapes.applyOrder(toBack(shapes.shapes, sel))}>
            To back
          </button>
          <button className="bv-btn be-btn--sm bv-btn--danger-outline" type="button" title={withKey("Delete them", "delete")} onClick={() => {
              const n = sel.length;
              shapes.deleteSelected();
              deleted(`Deleted ${n} shapes`);
            }}>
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
        <span className="be-thumb" style={{ color: s.color, background: thumbBackground(s.color, baseColor) }}>
          <ShapeThumbnail id={s.id} size={30} color="currentColor" />
        </span>
        <div className="be-inspector__title">
          <h2 className="be-panel-title">{displayName(s.id, personal)}</h2>
          <div className="be-meta">
            {personal.names[s.id] ? `${shapeName(s.id)} · ` : ""}Shape {s.id} · layer {shapes.shapes.length - index} from the top
          </div>
        </div>
        <button className="be-link-btn be-inspector__deselect" type="button" title={withKey("Deselect", "deselect")} onClick={shapes.clearSelection}>
          Deselect
        </button>
      </div>
      <Picker color={s.color} onPreview={previewColor} onCommit={commitColor} />
      <Eyedropper onPick={onPickColour} />
      <SkinSwatches shapes={shapes.shapes} baseColor={baseColor} onPick={commitColor} />
      <ImageSwatches colors={imageColors} onPick={commitColor} label="From the reference image" />
      <div className="be-fields">
        <NumberField label="X" value={f.x} onCommit={set("x")} />
        <NumberField label="Y" value={f.y} onCommit={set("y")} />
        <NumberField label="Scale" value={f.scale} onCommit={set("scale")} />
        <NumberField label="Angle °" value={f.angle} onCommit={set("angle")} />
      </div>
      <p className="be-meta">In bonk.io units: the ball's radius is 15.</p>
      <div className="be-row">
        <button className="bv-btn be-btn--sm" type="button" aria-pressed={s.flipX} title={withKey("Flip horizontally", "flipX")} onClick={() => shapes.updateShape(index, { flipX: !s.flipX })}>
          Flip H
        </button>
        <button className="bv-btn be-btn--sm" type="button" aria-pressed={s.flipY} title={withKey("Flip vertically", "flipY")} onClick={() => shapes.updateShape(index, { flipY: !s.flipY })}>
          Flip V
        </button>
      </div>
      <div className="be-row" role="group" aria-label="Layer order">
        <button className="bv-btn be-btn--sm" type="button" disabled={top} title={top ? "Already the top layer" : "Move it to the top layer"} onClick={() => shapes.applyOrder(toFront(shapes.shapes, [index]))}>
          To front
        </button>
        <button className="bv-btn be-btn--sm" type="button" disabled={top} title={top ? "Already the top layer" : "Move it up one layer"} onClick={() => shapes.moveShapeUp(index)}>
          Forward
        </button>
        <button className="bv-btn be-btn--sm" type="button" disabled={bottom} title={bottom ? "Already the bottom layer" : "Move it down one layer"} onClick={() => shapes.moveShapeDown(index)}>
          Backward
        </button>
        <button className="bv-btn be-btn--sm" type="button" disabled={bottom} title={bottom ? "Already the bottom layer" : "Move it to the bottom layer"} onClick={() => shapes.applyOrder(toBack(shapes.shapes, [index]))}>
          To back
        </button>
      </div>
      <div className="be-row">
        <button className="bv-btn be-btn--sm bv-btn--danger-outline" type="button" title={withKey("Delete it", "delete")} onClick={() => {
          shapes.deleteShape(index);
          deleted(s.label ? `Deleted “${s.label}”` : "Shape deleted");
        }}>
          <Icon name="trash" size={16} /> Delete
        </button>
      </div>
      <ShapeNotes id={s.id} personal={personal} update={updatePersonal} />
    </section>
  );
}
