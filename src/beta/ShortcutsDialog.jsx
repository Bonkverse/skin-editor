// Keyboard shortcuts (RFC-0005 1F): pick a preset, then change any key or
// drag modifier. Saved in this browser (shortcutPrefs.js); the model is
// src/keymap.js.
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import {
  ACTIONS,
  DRAG_MODIFIERS,
  MODIFIER_KEYS,
  PRESETS,
  PRESET_IDS,
  IS_MAC,
  bindDrag,
  bindKey,
  choosePreset,
  comboFromEvent,
  displayCombo,
  isChanged,
  keymapFromPrefs,
  unbindKey,
} from "../keymap.js";

// Space pans and Tab moves focus, so they can't be shortcuts.
const RESERVED = new Set(["Space", "Tab", "Shift+Tab"]);
const MOD_NAMES = { shift: IS_MAC ? "⇧ Shift" : "Shift", ctrl: IS_MAC ? "⌘ Cmd" : "Ctrl", alt: IS_MAC ? "⌥ Option" : "Alt" };
const label = (id) => ACTIONS.find((a) => a.id === id)?.label ?? id;
const dragLabel = (id) => DRAG_MODIFIERS.find((d) => d.id === id)?.label ?? id;
const GROUPS = [...new Set(ACTIONS.map((a) => a.group))];

export default function ShortcutsDialog({ prefs, setPrefs, onClose }) {
  const km = keymapFromPrefs(prefs);
  // recording: { action, slot } while waiting for a key; slot null = add.
  const [recording, setRecording] = useState(null);
  const [message, setMessage] = useState(null);
  const box = useRef(null);
  const live = useRef({ recording, prefs, onClose });
  live.current = { recording, prefs, onClose };

  useEffect(() => box.current?.querySelector("button")?.focus(), []);

  // Keys go to this dialog while it's open, not to the canvas behind it.
  useEffect(() => {
    function onKey(e) {
      const { recording: rec, prefs: p, onClose: close } = live.current;
      if (rec) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === "Escape") {
          setRecording(null);
          setMessage(null);
          return;
        }
        const combo = comboFromEvent(e);
        if (!combo) return; // a lone Shift, Ctrl… wait for the key
        if (RESERVED.has(combo)) {
          setMessage({ kind: "error", text: `${displayCombo(combo, IS_MAC)} can't be a shortcut (Space pans, Tab moves between buttons).` });
          return;
        }
        const r = bindKey(p, rec.action, combo, rec.slot);
        setPrefs(r.prefs);
        setRecording(null);
        setMessage(
          r.took.length
            ? { kind: "info", text: `${displayCombo(combo, IS_MAC)} was on ${r.took.map(label).join(", ")}; it's on ${label(rec.action)} now.` }
            : null
        );
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
        return;
      }
      if (e.key !== "Tab") e.stopImmediatePropagation();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [setPrefs]);

  function setDrag(id, value) {
    const r = bindDrag(prefs, id, value || null);
    setPrefs(r.prefs);
    setMessage(r.took.length ? { kind: "info", text: `${dragLabel(r.took[0])} is off now: it used the same key.` } : null);
  }

  const changed = isChanged(prefs);

  return (
    <div className="be-dialog" role="presentation">
      <div className="be-dialog__backdrop" onClick={onClose} />
      <section ref={box} className="be-dialog__box be-dialog__box--wide be-keys" role="dialog" aria-modal="true" aria-labelledby="be-keys-title">
        <div className="be-panel-head">
          <h2 id="be-keys-title" className="be-panel-title">
            Keyboard shortcuts
          </h2>
          <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label="Close" title="Close · Esc" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        <div className="be-keys__presets">
          <div className="be-segmented" role="radiogroup" aria-label="Preset">
            {PRESET_IDS.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                className="be-segmented__btn"
                aria-checked={prefs.preset === id}
                aria-pressed={prefs.preset === id}
                onClick={() => {
                  setPrefs(choosePreset(id));
                  setMessage(null);
                }}
              >
                {PRESETS[id].label}
              </button>
            ))}
          </div>
          <p className="be-panel-note">
            {PRESETS[prefs.preset].note}
            {changed && " You've changed some keys."}
          </p>
          {changed && (
            <button className="be-link-btn" type="button" onClick={() => setPrefs(choosePreset(prefs.preset))}>
              Reset to {PRESETS[prefs.preset].label}
            </button>
          )}
        </div>

        <p className={`be-dialog__msg ${message?.kind === "error" ? "be-dialog__msg--error" : ""}`} role="status" aria-live="polite">
          {recording
            ? `${message?.kind === "error" ? `${message.text} ` : ""}Press the new key for ${label(recording.action)}… (Esc cancels)`
            : message?.text}
        </p>

        <div className="be-keys__list">
          <h3 className="be-keys__group">While dragging</h3>
          {DRAG_MODIFIERS.map((d) => (
            <div className="be-keys__row" key={d.id}>
              <span className="be-keys__name">
                {d.label}
                <small>{d.hint}</small>
              </span>
              <select
                className="bv-input be-keys__select"
                aria-label={`Key for: ${d.label}`}
                value={km.drag[d.id] || ""}
                onChange={(e) => setDrag(d.id, e.target.value)}
              >
                {MODIFIER_KEYS.map((m) => (
                  <option key={m} value={m}>
                    Hold {MOD_NAMES[m]}
                  </option>
                ))}
                <option value="">Off</option>
              </select>
            </div>
          ))}

          {GROUPS.map((g) => (
            <div key={g} className="be-keys__section">
              <h3 className="be-keys__group">{g}</h3>
              {ACTIONS.filter((a) => a.group === g).map((a) => {
                const combos = km.keys[a.id] || [];
                return (
                  <div className="be-keys__row" key={a.id}>
                    <span className="be-keys__name">
                      {a.label}
                      {a.shiftBig && <small>Hold Shift to move 10</small>}
                    </span>
                    <span className="be-keys__combos">
                      {combos.length === 0 && <span className="be-keys__none">None</span>}
                      {combos.map((c, slot) => {
                        const waiting = recording?.action === a.id && recording.slot === slot;
                        return (
                          <span className="be-keys__combo" key={c}>
                            <button
                              type="button"
                              className={`be-keys__kbd ${waiting ? "be-keys__kbd--waiting" : ""}`}
                              title="Change this key"
                              aria-label={`${a.label}: ${displayCombo(c, IS_MAC)}. Change`}
                              onClick={() => {
                                setRecording({ action: a.id, slot });
                                setMessage(null);
                              }}
                            >
                              {waiting ? "…" : displayCombo(c, IS_MAC)}
                            </button>
                            <button
                              type="button"
                              className="be-keys__remove"
                              aria-label={`Remove ${displayCombo(c, IS_MAC)} from ${a.label}`}
                              title="Remove"
                              onClick={() => setPrefs(unbindKey(prefs, a.id, c))}
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                      {combos.length < 3 && (
                        <button
                          type="button"
                          className={`be-keys__add ${recording?.action === a.id && recording.slot === null ? "be-keys__kbd--waiting" : ""}`}
                          aria-label={`Add a key for ${a.label}`}
                          title="Add a key"
                          onClick={() => {
                            setRecording({ action: a.id, slot: null });
                            setMessage(null);
                          }}
                        >
                          {recording?.action === a.id && recording.slot === null ? "…" : "+"}
                        </button>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
