// The reference image's controls (RFC-0005 beta; Zorro's feedback,
// 2026-11-29): add or replace it, size, angle, position, see-through,
// behind or in front of the shapes, undo while editing it, and its colours
// as swatches. The image itself is drawn by the canvas and never goes into
// the skin.
import { useRef } from "react";
import { BONK_UNIT_PX } from "../engine/bonk/constants.js";
import NumberField from "./NumberField.jsx";
import Icon from "./Icon.jsx";
import { keyFor, modFor, titleWith } from "../keymap.js";

const round = (v, places) => Math.round(v * 10 ** places) / 10 ** places;

/** A button that opens the file chooser for an image (phones can't drop files). */
export function ChooseImage({ image, children, className = "bv-btn be-btn--sm" }) {
  const input = useRef(null);
  return (
    <>
      <button className={className} type="button" onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) image.addFile(file);
        }}
      />
    </>
  );
}

/** Colour swatches from the image; onPick(colour). */
export function ImageSwatches({ colors, onPick, label }) {
  if (!colors?.length) return null;
  return (
    <div className="be-swatches" role="group" aria-label={label}>
      <span className="be-meta">{label}</span>
      <div className="be-swatches__row">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            className="be-swatch"
            style={{ background: c }}
            title={c}
            aria-label={`Use ${c}`}
            onClick={() => onPick(c)}
          />
        ))}
      </div>
    </div>
  );
}

/** In the Background view: add an image, or open the one there is. */
export function ImageStart({ image }) {
  const ov = image.overlay;
  return (
    <div className="be-image-start">
      <h3 className="be-subtitle">Reference image</h3>
      {ov.src ? (
        <div className="be-row">
          <img className="be-image-thumb" src={ov.src} alt="" />
          <button className="bv-btn be-btn--sm" type="button" onClick={image.startEditing} title={titleWith("Edit image", "editImage")}>
            Edit image
          </button>
          <button
            className="be-layer__toggle"
            type="button"
            aria-pressed={ov.visible}
            aria-label={ov.visible ? "Hide the image" : "Show the image"}
            title={ov.visible ? "Hide the image (only shown here)" : "Show the image"}
            onClick={() => image.update({ visible: !ov.visible })}
          >
            <Icon name={ov.visible ? "eye" : "eyeOff"} size={16} />
          </button>
        </div>
      ) : (
        <>
          <p className="be-panel-note">A picture to trace over. It's only shown here, never in the skin.</p>
          <div className="be-row">
            <ChooseImage image={image}>
              <Icon name="image" size={16} /> Add image…
            </ChooseImage>
            <span className="be-meta">or drop one on the canvas</span>
          </div>
        </>
      )}
    </div>
  );
}

/** The inspector while the image is being edited. */
export function ImagePanel({ image, setBaseColor }) {
  const ov = image.overlay;
  if (!ov.src) return null;
  const set = (patch) => image.update(patch);
  return (
    <section className="be-inspector" aria-label="Reference image">
      <div className="be-panel-head">
        <h2 className="be-panel-title">Reference image</h2>
        <button className="bv-btn bv-btn--primary be-btn--sm" type="button" title={titleWith("Back to the shapes", "deselect", "editImage")} onClick={image.stopEditing}>
          Done
        </button>
      </div>
      <p className="be-panel-note">
        Drag it to move it, the corners resize it, the dot above rotates it
        {modFor("snapRotate") && (
          <>
            {" ("}
            <kbd>{modFor("snapRotate")}</kbd>: 15° steps)
          </>
        )}
        .{keyFor("undo") && ` ${keyFor("undo")} undoes image changes while you're editing it.`}
      </p>

      <label className="be-slider">
        <span>Opacity</span>
        <input
          type="range"
          min="5"
          max="100"
          step="1"
          value={Math.round(ov.opacity * 100)}
          onChange={(e) => image.update({ opacity: Number(e.target.value) / 100 }, { commit: false })}
          onPointerUp={image.commit}
          onKeyUp={image.commit}
          onBlur={image.commit}
          aria-valuetext={`${Math.round(ov.opacity * 100)}%`}
        />
        <span className="be-meta">{Math.round(ov.opacity * 100)}%</span>
      </label>

      <div className="be-fields">
        <NumberField label="X" value={round(ov.x / BONK_UNIT_PX, 2)} onCommit={(v) => set({ x: v * BONK_UNIT_PX })} />
        <NumberField label="Y" value={round(ov.y / BONK_UNIT_PX, 2)} onCommit={(v) => set({ y: v * BONK_UNIT_PX })} />
        <NumberField label="Size %" value={round(ov.scale * 100, 0)} onCommit={(v) => v > 0 && set({ scale: Math.max(0.05, v / 100) })} />
        <NumberField label="Angle °" value={round((ov.angle * 180) / Math.PI, 1)} onCommit={(v) => set({ angle: (v * Math.PI) / 180 })} />
      </div>
      <p className="be-meta">Size 100% fits the ball.</p>

      <div className="be-segmented" role="group" aria-label="Where the image is drawn">
        <button type="button" className="be-segmented__btn" aria-pressed={!ov.behind} onClick={() => ov.behind && set({ behind: false })}>
          In front of shapes
        </button>
        <button type="button" className="be-segmented__btn" aria-pressed={ov.behind} onClick={() => !ov.behind && set({ behind: true })}>
          Behind shapes
        </button>
      </div>

      <div className="be-row">
        <button className="bv-btn be-btn--sm" type="button" onClick={image.fit}>
          Fit to ball
        </button>
        <button className="bv-btn be-btn--sm" type="button" disabled={!image.canUndo} onClick={image.undo} aria-label="Undo image change" title={keyFor("undo") ? `Undo image change · ${keyFor("undo")}` : "Undo image change"}>
          <Icon name="undo" size={16} />
        </button>
        <button className="bv-btn be-btn--sm" type="button" disabled={!image.canRedo} onClick={image.redo} aria-label="Redo image change" title={keyFor("redo") ? `Redo image change · ${keyFor("redo")}` : "Redo image change"}>
          <Icon name="redo" size={16} />
        </button>
      </div>
      <div className="be-row">
        <ChooseImage image={image}>Replace…</ChooseImage>
        <button className="bv-btn be-btn--sm bv-btn--danger-outline" type="button" onClick={image.remove}>
          <Icon name="trash" size={16} /> Remove image
        </button>
      </div>

      <ImageSwatches colors={ov.sampledColors} onPick={setBaseColor} label="Its colours (click to use for the background)" />
    </section>
  );
}
