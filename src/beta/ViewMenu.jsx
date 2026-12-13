// The View menu on the canvas: hide/show panels (\), floating or docked
// panels, see-through selection, the canvas colour, the preview, hints and
// keyboard shortcuts.
import { useEffect, useRef, useState } from "react";
import { GHOST_OPACITIES } from "./layoutPrefs.js";
import { keyFor } from "../keymap.js";
import { CANVAS_PRESETS } from "../hooks/useCanvasBackground";

export default function ViewMenu({ prefs, setPrefs, hints, toggleHints, onShortcuts, canvas, onCanvasColour }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const anyOpen = prefs.shapes || prefs.side;
  const item = (label, checked, run, hint, role = "menuitemradio") => (
    <button
      key={label}
      className="bv-menu__item be-view__item"
      type="button"
      role={checked === undefined ? "menuitem" : role}
      aria-checked={checked}
      onClick={() => {
        setOpen(false);
        run();
      }}
    >
      <span className="be-view__check" aria-hidden="true">{checked ? "✓" : ""}</span>
      <span>{label}</span>
      {hint && <kbd className="be-view__kbd">{hint}</kbd>}
    </button>
  );
  return (
    <div className="be-more" ref={ref}>
      <button className="bv-btn be-btn--sm" type="button" aria-expanded={open} aria-haspopup="menu" title="Panels, preview, hints and shortcuts" onClick={() => setOpen(!open)}>
        View
      </button>
      {open && (
        <div className="bv-menu be-view__menu" role="menu">
          {item(anyOpen ? "Hide panels" : "Show panels", undefined, () => setPrefs({ ...prefs, shapes: !anyOpen, side: !anyOpen }), keyFor("togglePanels"))}
          <div className="be-view__label">Panels</div>
          {item("Floating over the canvas", prefs.layout === "floating", () => setPrefs({ ...prefs, layout: "floating" }))}
          {item("Beside the canvas", prefs.layout === "docked", () => setPrefs({ ...prefs, layout: "docked" }))}
          <div className="be-view__label">Selected shapes</div>
          {item("Solid", prefs.ghost === "off", () => setPrefs({ ...prefs, ghost: "off" }))}
          {item("See-through while moving", prefs.ghost === "moving", () => setPrefs({ ...prefs, ghost: "moving" }))}
          {item("Always see-through", prefs.ghost === "selected", () => setPrefs({ ...prefs, ghost: "selected" }))}
          {prefs.ghost !== "off" && (
            <div className="be-view__amounts" role="group" aria-label="How see-through">
              {GHOST_OPACITIES.map((o) => (
                <button
                  key={o}
                  type="button"
                  className="be-segmented__btn"
                  aria-pressed={prefs.ghostOpacity === o}
                  onClick={() => setPrefs({ ...prefs, ghostOpacity: o })}
                  title={`Draw them at ${Math.round(o * 100)}% opacity`}
                >
                  {Math.round(o * 100)}%
                </button>
              ))}
            </div>
          )}
          {canvas && (
            <>
              <div className="be-view__label">Canvas colour · only for you</div>
              <div className="be-canvas-presets be-view__swatches" role="radiogroup" aria-label="Canvas colour">
                {CANVAS_PRESETS.map((p, i) => {
                  const name = i === 0 ? "Theme (default)" : p.name;
                  return (
                    <button
                      key={p.hex}
                      type="button"
                      role="radio"
                      aria-checked={i === 0 ? canvas.isDefault : !canvas.isDefault && p.hex === canvas.canvasBg}
                      aria-label={name}
                      title={name}
                      className={`be-canvas-preset ${i === 0 ? "be-canvas-preset--theme" : ""}`}
                      style={i === 0 ? undefined : { background: p.hex }}
                      onClick={() => (i === 0 ? canvas.resetCanvasBg() : canvas.setCanvasBg(p.hex))}
                    />
                  );
                })}
              </div>
              {item("More colours…", undefined, onCanvasColour)}
            </>
          )}
          <div className="be-view__label">bonk.io</div>
          {item("Preview in every size", prefs.preview, () => setPrefs({ ...prefs, preview: !prefs.preview }), keyFor("preview"), "menuitemcheckbox")}
          <div className="be-view__label">Help</div>
          {item("Show hints", hints, toggleHints, null, "menuitemcheckbox")}
          {item("Keyboard shortcuts…", undefined, onShortcuts)}
        </div>
      )}
    </div>
  );
}
