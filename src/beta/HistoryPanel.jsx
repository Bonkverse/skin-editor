// Version history (owner, 2026-12-12: "like how Google Docs has a document
// version history"). It replaces the right-hand panel: versions grouped by
// day, newest first. Clicking one shows it on the canvas, read-only, without
// touching the skin; "Restore this version" brings it back (what's there now
// is kept as a version first, and the toast offers Undo). Any version can be
// named; named versions are never thinned.
//
// Versions are kept by the server (bonkverse skins/drafts.py): after each
// burst of edits, on Save (Ctrl+S), on Publish and on Restore.
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import SkinThumb from "./SkinThumb.jsx";
import { api } from "./cloudApi.js";
import { clock, dayHeading } from "./when.js";

const REASONS = { auto: "Edited", save: "Saved", publish: "Published", restore: "Restored an older version" };

function NameField({ version, draftId, onNamed }) {
  const [value, setValue] = useState(version.label);
  const [state, setState] = useState("idle"); // idle | saving | saved | failed
  const input = useRef(null);
  useEffect(() => input.current?.focus(), []);
  async function save(e) {
    e.preventDefault();
    setState("saving");
    const reply = await api.nameVersion(draftId, version.number, value);
    if (reply.ok) {
      setState("saved");
      onNamed(version.number, reply.version.label);
    } else setState("failed");
  }
  return (
    <form className="be-history__name" onSubmit={save}>
      <input
        ref={input}
        className="bv-input"
        value={value}
        maxLength={60}
        placeholder="e.g. Before the new eyes"
        aria-label="Name this version"
        onChange={(e) => {
          setValue(e.target.value);
          setState("idle");
        }}
      />
      <button className="bv-btn be-btn--sm" type="submit" disabled={state === "saving"}>
        {state === "saving" ? "Saving…" : state === "saved" ? "✓ Named" : "Save name"}
      </button>
      {state === "failed" && <span className="be-dialog__msg be-dialog__msg--error">Couldn't save the name. Try again.</span>}
    </form>
  );
}

export default function HistoryPanel({ draftId, signedIn, versionTick, current, selected, onSelect, onRestore, onClose }) {
  const [versions, setVersions] = useState(null);
  const [error, setError] = useState(null);
  const [naming, setNaming] = useState(null); // version number being named
  const [loadingOne, setLoadingOne] = useState(null);
  const list = useRef(null);

  const refresh = useCallback(async () => {
    if (!draftId) return;
    const reply = await api.versions(draftId);
    if (reply.ok) {
      setVersions(reply.versions);
      setError(null);
    } else setError(reply.networkError ? "Couldn't reach Bonkverse." : "Couldn't load the history.");
  }, [draftId]);
  // Again whenever a new version is kept, so the list stays live.
  useEffect(() => {
    refresh();
  }, [refresh, versionTick]);

  async function pick(v) {
    if (!v) return onSelect(null);
    setLoadingOne(v.number);
    const reply = await api.version(draftId, v.number);
    setLoadingOne(null);
    if (reply.ok) onSelect({ ...v, data: reply.version.data });
    else setError("Couldn't open that version. Try again.");
  }

  // ↑ ↓ move through versions; Esc goes back to editing.
  function onKey(e) {
    if (!versions?.length) return;
    const at = selected ? versions.findIndex((v) => v.number === selected.number) : -1;
    if (e.key === "ArrowDown" && at < versions.length - 1) {
      e.preventDefault();
      pick(versions[at + 1]);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      pick(at <= 0 ? null : versions[at - 1]);
    }
  }

  const groups = [];
  for (const v of versions ?? []) {
    const day = dayHeading(v.created_at);
    if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
    groups.at(-1).items.push(v);
  }

  return (
    <aside className="be-side be-history" aria-label="Version history">
      <div className="be-panel-head">
        <h2 className="be-panel-title">Version history</h2>
        <button className="bv-btn be-btn--sm" type="button" onClick={onClose} title="Back to editing · Esc">
          Back to editing
        </button>
      </div>

      {!signedIn ? (
        <p className="be-panel-note">Sign in to Bonkverse to keep a version history of your skins, on any device.</p>
      ) : !draftId ? (
        <p className="be-panel-note">Versions start once this skin is saved to your account: make a change and it will be.</p>
      ) : (
        <>
          {error && (
            <p className="be-dialog__msg be-dialog__msg--error" role="alert">
              {error}{" "}
              <button className="be-link-btn" type="button" onClick={refresh}>
                Try again
              </button>
            </p>
          )}
          <ol className="be-history__list" ref={list} onKeyDown={onKey}>
            <li>
              <button className={`be-history__item ${!selected ? "be-history__item--on" : ""}`} type="button" aria-current={!selected} onClick={() => pick(null)}>
                <SkinThumb state={current} size={40} />
                <span className="be-history__what">
                  <b>Current version</b>
                  <small>What you're editing</small>
                </span>
              </button>
            </li>
            {versions === null && !error
              ? [1, 2, 3].map((i) => (
                  <li key={i} className="be-history__item be-history__item--skeleton" aria-hidden="true">
                    <span className="bv-skeleton bv-skeleton--circle" />
                    <span className="bv-skeleton bv-skeleton--line" />
                  </li>
                ))
              : groups.map((g) => (
                  <li key={g.day} className="be-history__group">
                    <h3 className="be-keys__group">{g.day}</h3>
                    <ol>
                      {g.items.map((v) => {
                        const on = selected?.number === v.number;
                        return (
                          <li key={v.number} className={on ? "be-history__open" : ""}>
                            <button
                              className={`be-history__item ${on ? "be-history__item--on" : ""}`}
                              type="button"
                              aria-current={on}
                              aria-busy={loadingOne === v.number}
                              onClick={() => pick(v)}
                            >
                              <SkinThumb code={v.skin_code} size={40} />
                              <span className="be-history__what">
                                <b>{v.label || clock(v.created_at)}</b>
                                <small>
                                  {v.label ? `${clock(v.created_at)} · ` : ""}
                                  {REASONS[v.reason] ?? v.reason}
                                  {v.name !== current.name ? ` · “${v.name}”` : ""}
                                </small>
                              </span>
                              {loadingOne === v.number && <span className="be-spinner" aria-label="Opening" />}
                            </button>
                            {on && (
                              <div className="be-history__actions">
                                <button className="bv-btn bv-btn--primary be-btn--sm" type="button" onClick={() => onRestore(selected)}>
                                  Restore this version
                                </button>
                                {naming === v.number ? (
                                  <NameField
                                    version={v}
                                    draftId={draftId}
                                    onNamed={(n, label) => {
                                      setVersions((all) => all.map((x) => (x.number === n ? { ...x, label } : x)));
                                      setTimeout(() => setNaming(null), 900);
                                    }}
                                  />
                                ) : (
                                  <button className="be-link-btn" type="button" onClick={() => setNaming(v.number)}>
                                    {v.label ? "Rename" : "Name this version"}
                                  </button>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </li>
                ))}
            {versions?.length === 0 && (
              <li className="be-panel-note">
                No versions yet. One is kept after each burst of edits (when you pause), and whenever you save (Ctrl+S) or publish.
              </li>
            )}
          </ol>
          <p className="be-meta be-history__foot">
            <Icon name="help" size={14} /> Recent versions are all kept; older ones are thinned to one an hour, then one a day. Named and published
            versions are always kept.
          </p>
        </>
      )}
    </aside>
  );
}
