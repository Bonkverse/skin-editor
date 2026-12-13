// Help (RFC-0005 1G), opened with ? or the Help button: how the mouse and
// touch work, this person's keyboard shortcuts, and short tips. Links to
// the Shortcuts dialog and replays the tour.
import { useEffect, useRef } from "react";
import Icon from "./Icon.jsx";
import { ACTIONS, IS_MAC, displayCombo, modFor } from "../keymap.js";
import { BONK_MAX_LAYERS } from "../engine/bonk/validate.js";

const GROUPS = [...new Set(ACTIONS.map((a) => a.group))];

export default function HelpPanel({ keymap, onClose, onShortcuts, onTour }) {
  const box = useRef(null);
  useEffect(() => box.current?.querySelector("button")?.focus(), []);

  // Esc closes; keys don't reach the canvas behind it.
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      } else if (e.key !== "Tab") e.stopImmediatePropagation();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const mod = (name) => modFor(name, keymap);
  const keys = (id) => (keymap.keys[id] || []).map((c) => displayCombo(c, IS_MAC));
  const k = (id) => keys(id)[0];

  const mouse = [
    ["Drag a shape", "Moves it. It snaps to the middle lines and other shapes."],
    mod("straight") && [`Hold ${mod("straight")} while moving`, "Keeps it in a straight line"],
    mod("lockY") && [`Hold ${mod("lockY")} while moving`, "Moves it sideways only"],
    mod("lockX") && [`Hold ${mod("lockX")} while moving`, "Moves it up and down only"],
    mod("noSnap") && [`Hold ${mod("noSnap")} while moving`, "No snapping"],
    ["Drag a corner", "Resizes it"],
    ["Drag the dot above", mod("snapRotate") ? `Rotates it (hold ${mod("snapRotate")} for 15° steps)` : "Rotates it"],
    ["Shift+click", "Adds a shape to the selection, or takes it out"],
    ["Drag on empty space", "Selects the shapes in the box (hold Shift to add them)"],
    ["Space+drag, or the middle button", "Pans"],
    ["Mouse wheel", "Zooms"],
    ["Drop an image on the canvas", "Adds a reference image to trace over"],
    ["On a phone", "One finger moves shapes; two fingers pinch to zoom and pan"],
  ].filter(Boolean);

  const tips = [
    `bonk.io shows up to ${BONK_MAX_LAYERS} shapes. With more, other players see only your base colour, so Wear won't take it.`,
    "Layers marks shapes with problems. Red ones would be changed by bonk.io, and Wear waits until they're fixed.",
    "Hidden shapes are left out of the skin when you copy, wear or publish it.",
    k("preview") ? `${k("preview")} shows your skin at every size bonk.io draws it, with team colours.` : "View → Preview in every size shows your skin at every size bonk.io draws it.",
    k("editImage") ? `A reference image is only shown here. Press ${k("editImage")} to move or resize it.` : "A reference image is only shown here, never in the skin.",
    "Your skin saves in this browser as you go. Copy link gives you a link that opens it again.",
  ];

  return (
    <div className="be-dialog" role="presentation">
      <div className="be-dialog__backdrop" onClick={onClose} />
      <section ref={box} className="be-dialog__box be-dialog__box--wide be-help" role="dialog" aria-modal="true" aria-labelledby="be-help-title">
        <div className="be-panel-head">
          <h2 id="be-help-title" className="be-panel-title">
            Help
          </h2>
          <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label="Close" title="Close · Esc" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="be-row">
          <button className="bv-btn be-btn--sm" type="button" onClick={onTour}>
            Take the tour again
          </button>
          <button className="bv-btn be-btn--sm" type="button" onClick={onShortcuts}>
            Change shortcuts…
          </button>
        </div>

        <div className="be-keys__list">
          <h3 className="be-keys__group">Mouse and touch</h3>
          <dl className="be-help__list">
            {mouse.map(([what, does]) => (
              <div className="be-keys__row" key={what}>
                <dt className="be-keys__name">{what}</dt>
                <dd className="be-help__does">{does}</dd>
              </div>
            ))}
          </dl>

          {GROUPS.map((g) => (
            <div key={g}>
              <h3 className="be-keys__group">{g}</h3>
              <dl className="be-help__list">
                {ACTIONS.filter((a) => a.group === g).map((a) => (
                  <div className="be-keys__row" key={a.id}>
                    <dt className="be-keys__name">
                      {a.label}
                      {a.shiftBig && <small>Hold Shift to move 10</small>}
                    </dt>
                    <dd className="be-keys__combos">
                      {keys(a.id).length ? keys(a.id).map((c) => <kbd className="be-help__kbd" key={c}>{c}</kbd>) : <span className="be-keys__none">None</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}

          <h3 className="be-keys__group">Tips</h3>
          <ul className="be-help__tips">
            {tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
