// "Open a code or link" (RFC-0005 2C): paste a skin code, an editor link, a
// Bonkverse skin page or a BonkLeagues link, see what it is, then open it.
// From the Skins page's button, or pasting anywhere (Skins page or editor).
// It never replaces the skin being edited without the Open click: that skin
// is saved first (signed in) or kept as the browser's previous skin.
import { useEffect, useRef, useState } from "react";
import { apiGet } from "../api/bonkverse.js";
import Icon from "./Icon.jsx";
import SkinThumb from "./SkinThumb.jsx";
import { describe, routeFor } from "./openSource.js";

const WAIT = 350; // ms after typing stops before looking it up

export default function OpenDialog({ initial = "", fromEditor = false, onOpen, onClose }) {
  const [text, setText] = useState(initial);
  // idle | checking | ready | error
  const [state, setState] = useState({ status: "idle" });
  const [opening, setOpening] = useState(false);
  const box = useRef(null);
  const asked = useRef(0);

  useEffect(() => {
    box.current?.querySelector("textarea")?.focus();
  }, []);

  // Keys stay in the dialog (document bubble listener: React's own handlers
  // inside still run).
  useEffect(() => {
    const onKey = (e) => {
      if (!box.current?.contains(e.target) && e.target !== document.body) return;
      if (e.key === "Escape") onClose();
      e.stopPropagation();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const q = text.trim();
    if (!q) {
      setState({ status: "idle" });
      return;
    }
    const n = ++asked.current;
    const bl = /bonkleagues\.io\//i.test(q);
    const t = setTimeout(async () => {
      setState({ status: "checking", bl });
      const reply = await apiGet(`/api/skin-source/?q=${encodeURIComponent(q)}`);
      if (n !== asked.current) return; // typed again since
      if (reply.ok) setState({ status: "ready", reply });
      else if (reply.networkError) setState({ status: "error", message: "Couldn't reach Bonkverse to look it up. Check your connection and try again." });
      else if (reply.status === 429) setState({ status: "error", message: "That's a lot of lookups in a row. Wait a minute, then try again." });
      else setState({ status: "error", message: reply.message || "Couldn't open that." });
    }, initial && q === initial.trim() ? 0 : WAIT);
    return () => clearTimeout(t);
  }, [text, initial]);

  async function open(e) {
    e.preventDefault();
    if (state.status !== "ready" || opening) return;
    setOpening(true);
    await onOpen(routeFor(state.reply));
  }

  const info = state.status === "ready" ? describe(state.reply) : null;
  return (
    <div className="be-dialog" role="presentation">
      <div className="be-dialog__backdrop" onClick={onClose} />
      <form ref={box} className="be-dialog__box be-open" role="dialog" aria-modal="true" aria-labelledby="be-open-title" onSubmit={open}>
        <div className="be-panel-head">
          <h2 className="be-panel-title" id="be-open-title">
            Open a skin
          </h2>
          <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label="Close" title="Close · Esc" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <label className="be-field">
          <span>A skin code or link</span>
          <textarea
            className="bv-input be-open__input"
            rows={3}
            spellCheck="false"
            placeholder="Paste a skin code, an editor link, a Bonkverse skin page or a BonkLeagues link"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) open(e);
            }}
          />
        </label>

        <div className="be-open__result" role="status" aria-live="polite">
          {state.status === "checking" && (
            <p className="be-open__checking">
              <span className="be-spinner" aria-hidden="true" />
              {state.bl ? "Getting it from BonkLeagues…" : "Looking it up…"}
            </p>
          )}
          {state.status === "error" && <p className="be-dialog__msg be-dialog__msg--error">{state.message}</p>}
          {info && (
            <div className="be-open__found">
              <SkinThumb code={state.reply.skin_code} size={72} />
              <div>
                <p className="be-open__title">{info.title}</p>
                <p className="be-meta">{info.note}</p>
                {state.reply.skin?.page_url && (
                  <a className="be-link-btn" href={state.reply.skin.page_url} target="_blank" rel="noopener noreferrer">
                    Its page <Icon name="external" size={14} />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {fromEditor && info && (
          <p className="be-meta">The skin you're editing is saved first; it's on your Skins page.</p>
        )}
        <div className="be-row be-dialog__actions">
          <button className="bv-btn" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="bv-btn bv-btn--primary" type="submit" disabled={state.status !== "ready" || opening}>
            {opening ? "Opening…" : "Open in the editor"}
          </button>
        </div>
      </form>
    </div>
  );
}
