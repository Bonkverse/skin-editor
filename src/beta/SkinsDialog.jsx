// "Your skins" (RFC-0005 2B): the start screen, opened from the toolbar's
// Skins button or Ctrl+O. The editor opens straight into the last skin
// (owner, 2026-12-12); this is where you start a new one, open another
// draft, go back to an earlier version, or delete drafts.
//
// Drafts live in the person's Bonkverse account (cloud.js). Signed out, only
// this browser's skin exists, so the dialog says how to keep more.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import { api } from "./cloudApi.js";
import { BONKVERSE_BASE_URL } from "../config/env.js";
import { decodeSkinCode } from "../engine/bonk/decode/decodeSkinBrowser";
import { renderNativePreview } from "../engine/render/renderNativePreview.js";

const THUMB = 56;

/** A skin code drawn the way bonk.io would, as an image; null if it can't be. */
function Thumb({ code }) {
  const src = useMemo(() => {
    if (!code) return null;
    try {
      const { svg } = renderNativePreview(decodeSkinCode(code), { physical: THUMB * 2, idPrefix: `t${code.length}` });
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    } catch {
      return null;
    }
  }, [code]);
  return src ? <img className="be-skins__thumb" src={src} width={THUMB} height={THUMB} alt="" /> : <span className="be-skins__thumb" aria-hidden="true" />;
}

const when = (iso) => {
  const d = new Date(iso);
  const days = (Date.now() - d) / 864e5;
  return days < 1
    ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString([], { month: "short", day: "numeric", year: days > 300 ? "numeric" : undefined });
};
const REASONS = { auto: "Autosaved", save: "Saved", publish: "Published" };

export default function SkinsDialog({ me, currentId, onOpen, onNew, onRestore, onClose }) {
  const [drafts, setDrafts] = useState(null); // null while loading
  const [max, setMax] = useState(50);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState(null); // { draft, versions } while showing a draft's versions
  const [confirm, setConfirm] = useState(null); // a draft about to be deleted
  const box = useRef(null);
  const signedIn = !!me?.user;

  const refresh = useCallback(async () => {
    const reply = await api.list();
    if (reply.ok) {
      setDrafts(reply.drafts);
      setMax(reply.max);
    } else setError(reply.networkError ? "Couldn't reach Bonkverse." : "Couldn't load your drafts.");
  }, []);
  useEffect(() => {
    if (signedIn) refresh();
  }, [signedIn, refresh]);
  useEffect(() => box.current?.querySelector("button.bv-btn--primary")?.focus(), []);

  // Esc closes; keys stay out of the canvas behind it.
  useEffect(() => {
    function onKey(e) {
      e.stopPropagation();
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function showHistory(draft) {
    const reply = await api.versions(draft.id);
    if (reply.ok) setHistory({ draft, versions: reply.versions });
    else setError("Couldn't load its versions.");
  }

  async function restore(n) {
    const reply = await api.version(history.draft.id, n);
    if (!reply.ok) return setError("Couldn't open that version.");
    if (history.draft.id !== currentId && !(await onOpen(history.draft.id))) return;
    if (await onRestore(reply.version.data, reply.version.name)) onClose();
  }

  async function remove(draft) {
    setConfirm(null);
    const reply = await api.remove(draft.id);
    if (reply.ok) setDrafts((list) => list.filter((d) => d.id !== draft.id));
    else setError("Couldn't delete it. Try again.");
  }

  const signInUrl = `${BONKVERSE_BASE_URL}/login/?next=${encodeURIComponent(window.location.href)}`;
  const profileUrl = me?.user ? `${BONKVERSE_BASE_URL}/my-profile/` : null;

  return (
    <div className="be-dialog" role="presentation">
      <div className="be-dialog__backdrop" onClick={onClose} />
      <section ref={box} className="be-dialog__box be-dialog__box--wide be-skins" role="dialog" aria-modal="true" aria-labelledby="be-skins-title">
        <div className="be-panel-head">
          <h2 id="be-skins-title" className="be-panel-title">
            {history ? (
              <button className="be-link-btn" type="button" onClick={() => setHistory(null)}>
                ← Your skins
              </button>
            ) : (
              "Your skins"
            )}
          </h2>
          <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label="Close" title="Close · Esc" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        {error && (
          <p className="be-dialog__msg be-dialog__msg--error" role="alert">
            {error}
          </p>
        )}

        {history ? (
          <>
            <p className="be-panel-note">
              Earlier versions of <b>{history.draft.name}</b>. Going back keeps what you have now as a version too.
            </p>
            <ul className="be-skins__list">
              {history.versions.map((v) => (
                <li className="be-skins__row" key={v.number}>
                  <Thumb code={v.skin_code} />
                  <span className="be-skins__name">
                    {v.name}
                    <small>
                      {REASONS[v.reason] ?? v.reason} · {when(v.created_at)}
                    </small>
                  </span>
                  <button className="bv-btn be-btn--sm" type="button" onClick={() => restore(v.number)}>
                    Go back to this
                  </button>
                </li>
              ))}
              {history.versions.length === 0 && <li className="be-panel-note">No versions yet. One is kept every few minutes while you edit, and when you save or publish.</li>}
            </ul>
          </>
        ) : (
          <>
            <div className="be-row">
              <button className="bv-btn bv-btn--primary" type="button" onClick={() => onNew().then(onClose)}>
                New skin
              </button>
              {profileUrl && (
                <a className="bv-btn" href={profileUrl} target="_blank" rel="noopener noreferrer">
                  Your published skins <Icon name="external" size={16} />
                </a>
              )}
            </div>

            {!signedIn ? (
              <p className="be-panel-note">
                Your skin is saved in this browser. <a href={signInUrl}>Sign in to Bonkverse</a> to keep up to 50 drafts in your account, with
                earlier versions to go back to, on any device.
              </p>
            ) : drafts === null ? (
              !error && <p className="be-panel-note">Loading your drafts…</p>
            ) : (
              <>
                <h3 className="be-keys__group">
                  Drafts · {drafts.length} of {max}
                </h3>
                <ul className="be-skins__list">
                  {drafts.map((d) => (
                    <li className={`be-skins__row ${d.id === currentId ? "be-skins__row--current" : ""}`} key={d.id}>
                      <Thumb code={d.skin_code} />
                      <span className="be-skins__name">
                        {d.name}
                        <small>
                          {d.id === currentId ? "Open now · " : ""}
                          {d.shapes} shape{d.shapes === 1 ? "" : "s"} · {when(d.updated_at)}
                          {d.published ? ` · published as ${d.published.name}` : ""}
                        </small>
                      </span>
                      {confirm === d.id ? (
                        <span className="be-skins__actions">
                          <span className="be-meta">Delete it and its versions?</span>
                          <button className="bv-btn be-btn--sm bv-btn--danger-outline" type="button" onClick={() => remove(d)}>
                            Delete
                          </button>
                          <button className="bv-btn be-btn--sm" type="button" onClick={() => setConfirm(null)}>
                            Keep
                          </button>
                        </span>
                      ) : (
                        <span className="be-skins__actions">
                          {d.id !== currentId && (
                            <button className="bv-btn be-btn--sm" type="button" onClick={() => onOpen(d.id).then((ok) => ok && onClose())}>
                              Open
                            </button>
                          )}
                          <button className="bv-btn be-btn--sm" type="button" onClick={() => showHistory(d)}>
                            Versions
                          </button>
                          {d.id !== currentId && (
                            <button
                              className="bv-btn bv-btn--icon bv-btn--ghost be-btn--sm"
                              type="button"
                              aria-label={`Delete ${d.name}`}
                              title="Delete"
                              onClick={() => setConfirm(d.id)}
                            >
                              <Icon name="trash" size={16} />
                            </button>
                          )}
                        </span>
                      )}
                    </li>
                  ))}
                  {drafts.length === 0 && <li className="be-panel-note">No drafts yet. Your skin is saved here as soon as you change it.</li>}
                </ul>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
