// Publish, in the beta (RFC-0005 2A; owner's decisions 2026-12-12).
//
// A short form: name, tags (suggested from the shapes used), who made it
// (always the signed-in account for now) and, when the skin can't be worn,
// why. If this skin was published from here before, it asks whether to
// update that skin (keeping its page, votes and favourites; the old version
// is kept) or publish a new one. Publishing opens the skin's page in a new
// tab and links the skin in the editor to it.
// (The skin page showing "can't be worn" and its version history: 2D, 2B.)
//
// Sends to bonkverse.io's /api/publish-skin/ (skins/views/publish.py), the
// endpoint the current editor uses: the server checks the code, the SVG and
// ownership, and draws the images. Hidden shapes are left out.
import { useEffect, useRef, useState } from "react";
import { apiPost } from "../api/bonkverse.js";
import { BONKVERSE_BASE_URL } from "../config/env.js";
import Icon from "./Icon.jsx";
import { originText } from "./draft.js";
import {
  MAX_TAGS,
  cleanTag,
  nameProblem,
  publishBody,
  startingName,
  suggestTags,
} from "./publishForm.js";

export default function PublishDialog({
  me,
  name: startName,
  shapes,
  personal,
  wearErrors,
  published,
  origin = null,
  ensureDraft = null,
  build,
  onPublished,
  onClose,
}) {
  // The skin's own name; for a skin published before (or a draft linked
  // to one) without a name of its own here, the published name.
  const [name, setName] = useState(() => startingName(startName, published));
  const [tags, setTags] = useState(() => suggestTags(shapes, personal));
  const [typed, setTyped] = useState("");
  const [mode, setMode] = useState(published ? "update" : "new");
  // An update leaves the skin's tags as they are on Bonkverse (they may have
  // been edited on My skins) unless the person chooses to change them.
  const [changeTags, setChangeTags] = useState(false);
  const sendTags = mode === "new" || changeTags;
  const [step, setStep] = useState(me?.user ? "form" : "signin"); // form | signin | done
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [result, setResult] = useState(null); // { page_url, name, updated, opened }
  const box = useRef(null);

  useEffect(
    () =>
      box.current
        ?.querySelector("input, button.bv-btn--primary, a.bv-btn--primary")
        ?.focus(),
    [step],
  );

  // Keys go to this dialog, not to the canvas behind it; Esc closes it.
  // Listened for on the document as the key bubbles up: after the form's own
  // handlers (Enter adds a tag), before the editor's shortcuts on window.
  const live = useRef({});
  live.current = { busy, onClose };
  useEffect(() => {
    function onKey(e) {
      e.stopPropagation();
      if (e.key === "Escape" && !live.current.busy) live.current.onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function addTag(raw) {
    const t = cleanTag(raw);
    if (t && !tags.includes(t) && tags.length < MAX_TAGS) setTags([...tags, t]);
    setTyped("");
  }

  const problem = nameProblem(name);

  async function publish(e) {
    e.preventDefault();
    if (problem || busy) return;
    if (typed.trim()) addTag(typed);
    const allTags = typed.trim()
      ? [...new Set([...tags, cleanTag(typed)])].slice(0, MAX_TAGS)
      : tags;
    setBusy(true);
    setMessage(null);
    // Opened now, while the click still counts, so popup blockers allow it;
    // pointed at the page once the server answers.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    const { code, svg } = build();
    let auth = null;
    // A remix's draft must be in the account first: its credit comes from it.
    const draft = ensureDraft ? await ensureDraft() : null;
    const body = publishBody({
      name,
      code,
      svg,
      tags: sendTags ? allTags : null,
      update: mode === "update" ? published?.id : null,
      draft,
    });
    const data = await apiPost("/api/publish-skin/", body, {
      onAuth: (kind) => (auth = kind),
    });
    setBusy(false);
    if (auth || !data.success) {
      tab?.close();
      if (auth) setStep("signin");
      else if (data.networkError)
        setMessage("Couldn't reach Bonkverse. Try again.");
      else setMessage(data.error || "Publishing didn't work. Try again.");
      return;
    }
    // page_url comes with bonkverse PR 218; before it, the share link.
    const skin = { ...data.skin, page_url: data.skin.page_url || data.skin.share_url };
    if (tab) tab.location.href = skin.page_url;
    onPublished({ id: skin.id, name: skin.name });
    setResult({
      page_url: skin.page_url,
      name: skin.name,
      updated: data.updated,
      opened: !!tab,
    });
    setStep("done");
  }

  const signInUrl = `${BONKVERSE_BASE_URL}/login/?next=${encodeURIComponent(window.location.href)}`;
  const who = me?.user?.username;

  return (
    <div className="be-dialog" role="presentation">
      <div
        className="be-dialog__backdrop"
        onClick={busy ? undefined : onClose}
      />
      <section
        ref={box}
        className="be-dialog__box be-publish"
        role="dialog"
        aria-modal="true"
        aria-labelledby="be-publish-title"
      >
        <div className="be-panel-head">
          <h2 id="be-publish-title" className="be-panel-title">
            {step === "done"
              ? result.updated
                ? "Skin updated"
                : "Skin published"
              : "Publish to Bonkverse"}
          </h2>
          <button
            className="bv-btn bv-btn--icon bv-btn--ghost"
            type="button"
            aria-label="Close"
            title="Close · Esc"
            onClick={onClose}
            disabled={busy}
          >
            <Icon name="close" />
          </button>
        </div>

        {step === "signin" && (
          <>
            <p className="be-panel-note">
              Sign in to Bonkverse to publish skins. Your skin stays here (it's
              saved in this browser).
            </p>
            <div className="be-row be-dialog__actions">
              <button className="bv-btn" type="button" onClick={onClose}>
                Not now
              </button>
              <a
                className="bv-btn bv-btn--primary"
                href={signInUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Sign in <Icon name="external" size={16} />
              </a>
            </div>
          </>
        )}

        {step === "done" && (
          <>
            <p className="be-panel-note">
              <b>{result.name}</b> is on Bonkverse
              {result.updated
                ? ", with its votes and favourites kept. The old version is kept."
                : "."}{" "}
              {result.opened ? "Its page opened in a new tab." : ""} This skin
              now sits under Published on your Skins page; publish again from
              here to update it.
            </p>
            <div className="be-row be-dialog__actions">
              <button className="bv-btn" type="button" onClick={onClose}>
                Keep editing
              </button>
              <a
                className="bv-btn bv-btn--primary"
                href={result.page_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open its page <Icon name="external" size={16} />
              </a>
            </div>
          </>
        )}

        {step === "form" && (
          <form className="be-dialog__form" onSubmit={publish}>
            {published && (
              <fieldset className="be-publish__mode">
                <legend className="bv-visually-hidden">
                  Update or publish new
                </legend>
                <label className="be-publish__choice">
                  <input
                    type="radio"
                    name="mode"
                    checked={mode === "update"}
                    onChange={() => setMode("update")}
                  />
                  <span>
                    Update <b>{published.name || "your skin"}</b>
                    <small>
                      Keeps its page, votes and favourites. The old version is
                      kept.
                    </small>
                  </span>
                </label>
                <label className="be-publish__choice">
                  <input
                    type="radio"
                    name="mode"
                    checked={mode === "new"}
                    onChange={() => setMode("new")}
                  />
                  <span>
                    Publish as a new skin
                    <small>A separate skin with its own page.</small>
                  </span>
                </label>
              </fieldset>
            )}

            {origin && mode === "new" && (
              <p className="be-publish__remix" title="Added automatically to skins made from someone else's skin. It can't be removed.">
                <Icon name="fork" size={16} />
                <span>
                  {originText(origin)}
                  <small>Credited on its page automatically.</small>
                </span>
              </p>
            )}

            <label className="be-field">
              <span>Name</span>
              <input
                className="bv-input"
                value={name}
                maxLength={40}
                placeholder="Name your skin"
                aria-invalid={!!name && !!problem}
                aria-describedby="be-publish-name-note"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {name && problem && (
              <p
                id="be-publish-name-note"
                className="be-dialog__msg be-dialog__msg--error"
              >
                {problem}
              </p>
            )}

            {!sendTags && (
              <p className="be-meta">
                Its tags stay as they are on Bonkverse.{" "}
                <button
                  className="be-link-btn"
                  type="button"
                  onClick={() => setChangeTags(true)}
                >
                  Change its tags too
                </button>
              </p>
            )}
            {sendTags && (
              <div className="be-field">
                <span id="be-publish-tags">Tags</span>
                <div
                  className="be-publish__tags"
                  role="group"
                  aria-labelledby="be-publish-tags"
                >
                  {tags.map((t) => (
                    <span className="be-publish__tag" key={t}>
                      {t}
                      <button
                        type="button"
                        aria-label={`Remove the tag ${t}`}
                        title="Remove"
                        onClick={() => setTags(tags.filter((x) => x !== t))}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {tags.length < MAX_TAGS && (
                    <input
                      className="be-publish__tag-input"
                      value={typed}
                      placeholder={
                        tags.length ? "Add a tag" : "Add tags, e.g. fire, skull"
                      }
                      aria-label="Add a tag"
                      onChange={(e) => setTyped(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addTag(typed);
                        } else if (
                          e.key === "Backspace" &&
                          !typed &&
                          tags.length
                        )
                          setTags(tags.slice(0, -1));
                      }}
                    />
                  )}
                </div>
                <small className="be-meta">
                  {mode === "update"
                    ? "These replace its tags on Bonkverse."
                    : "Suggested from the shapes you used."}{" "}
                  Search finds skins by their tags.
                </small>
              </div>
            )}

            <p className="be-meta">
              By <b>{who}</b>
            </p>

            {wearErrors.length > 0 && (
              <p className="be-dialog__msg be-publish__warn" role="note">
                It can be published, but it can't be worn on bonk.io:{" "}
                {wearErrors[0].msg}
                {wearErrors.length > 1
                  ? ` (+${wearErrors.length - 1} more)`
                  : ""}
                .
              </p>
            )}

            {message && (
              <p className="be-dialog__msg be-dialog__msg--error" role="alert">
                {message}
              </p>
            )}

            <div className="be-row be-dialog__actions">
              <button
                className="bv-btn"
                type="button"
                onClick={onClose}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                className="bv-btn bv-btn--primary"
                type="submit"
                disabled={!!problem || busy}
              >
                {busy
                  ? "Publishing…"
                  : mode === "update"
                    ? "Update and open its page"
                    : "Publish and open its page"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
