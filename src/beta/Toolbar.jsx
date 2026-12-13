// The editor's toolbar: the skin's name, whether it's saved, undo/redo, and
// getting the skin out.
// Wear (WearDialog) and Publish (PublishDialog, RFC-0005 2A) open dialogs.
import { memo, useEffect, useRef, useState } from "react";
import { toast } from "../utils/toast";
import Icon from "./Icon.jsx";
import { keyFor } from "../keymap.js";
import { originText } from "./draft.js";
import { describeAdjusted } from "../engine/bonk/native.js";

// quiet: the button itself says "Copied" (desktop), so no toast.
async function copy(text, what, quiet = false) {
  try {
    await navigator.clipboard.writeText(text);
    if (!quiet) toast(`${what} copied`, { type: "success", duration: 1800 });
    return true;
  } catch {
    toast(`Couldn't copy the ${what.toLowerCase()}. Try again, or allow clipboard access for this site.`, { type: "error", duration: 4000 });
    return false;
  }
}

/**
 * A copy button that answers where the person is looking: "Copied ✓" for a
 * moment, at the same size (both labels share one grid cell).
 */
function CopyButton({ label, run, disabled, title }) {
  const [done, setDone] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      className={`bv-btn be-copy ${done ? "be-copy--done" : ""}`}
      type="button"
      disabled={disabled}
      title={title}
      onClick={async () => {
        if (await run()) {
          setDone(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setDone(false), 1600);
        }
      }}
    >
      <span className="be-copy__label" aria-hidden={done}>{label}</span>
      <span className="be-copy__done" aria-hidden={!done} role="status">
        {done ? "Copied ✓" : ""}
      </span>
    </button>
  );
}

// Undo and Redo, greyed out (and saying so) when there's nothing to do.
function UndoRedo({ shapes, keymap }) {
  return (
    <>
      <button
        className="bv-btn bv-btn--icon"
        type="button"
        disabled={shapes.canUndo === false}
        aria-label={withKey("Undo", "undo", null, keymap)}
        title={shapes.canUndo === false ? "Nothing to undo" : withKey("Undo", "undo", " · ", keymap)}
        onClick={shapes.undo}
      >
        <Icon name="undo" />
      </button>
      <button
        className="bv-btn bv-btn--icon"
        type="button"
        disabled={shapes.canRedo === false}
        aria-label={withKey("Redo", "redo", null, keymap)}
        title={shapes.canRedo === false ? "Nothing to redo" : withKey("Redo", "redo", " · ", keymap)}
        onClick={shapes.redo}
      >
        <Icon name="redo" />
      </button>
    </>
  );
}

// memo: formatting the time is slow enough to show up on every drag frame.
// cloud: the account copy's status (useCloudDraft); "off" when signed out.
const CLOUD = {
  loading: ["Opening…", "Getting this skin from your Bonkverse account."],
  fresh: ["Not saved yet", "It's saved to your account when you change something."],
  saving: ["Saving…", "Saving to your Bonkverse account."],
  saved: ["Saved to your account", "In your Bonkverse account and this browser. Ctrl+S keeps a version to go back to."],
  offline: ["Saved in this browser", "Couldn't reach Bonkverse: it's kept here and saved to your account when it can."],
  full: ["Saved in this browser", "Your account has 50 drafts. Delete some in Your skins to save this one there."],
  conflict: ["Changed elsewhere", "This skin was changed in another tab or on another device."],
};
// The status changes visibly (a short fade and tick), so it can be trusted
// at a glance (claude/editor-feedback-principles.md).
const SaveStatus = memo(function SaveStatus({ saved, cloud = "off", lastSaved }) {
  if (cloud !== "off" && CLOUD[cloud]) {
    const [text, title] = CLOUD[cloud];
    const warn = cloud === "offline" || cloud === "full" || cloud === "conflict";
    const at = cloud === "saved" && lastSaved ? ` Last saved at ${lastSaved.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.` : "";
    return (
      <span key={cloud} className={`be-save be-save--${cloud} ${warn ? "be-save--failed" : ""}`} role="status" title={title + at}>
        {cloud === "saving" && <span className="be-spinner" aria-hidden="true" />}
        {cloud === "saved" && <span className="be-save__tick" aria-hidden="true">✓</span>}
        {text}
      </span>
    );
  }
  if (!saved) return null;
  if (!saved.ok) {
    return (
      <span className="be-save be-save--failed" role="status" title="Private browsing, or storage is full or turned off. Copy the code or link to keep your work.">
        Not saved: this browser blocks saving
      </span>
    );
  }
  const time = new Date(saved.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <span className="be-save" role="status" title={`Saved at ${time}. Comes back when you open the beta again in this browser.`}>
      Saved in this browser
    </span>
  );
});

/** Phones: Copy code, Copy link, Wear and Publish behind one button. */
function MoreMenu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className="be-more" ref={ref}>
      <button
        className="bv-btn bv-btn--primary"
        type="button"
        data-tour="share"
        title="Copy, wear or publish this skin"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(!open)}
      >
        Share
      </button>
      {open && (
        <div className="bv-menu bv-menu--end be-more__menu" role="menu">
          {items.map(([label, run, disabled]) => (
            <button
              key={label}
              className="bv-menu__item"
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                run();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// "Undo (Ctrl+Z)" with this person's key (src/keymap.js), or just "Undo".
function withKey(text, action, sep = null, km) {
  const k = keyFor(action, km);
  if (!k) return text;
  return sep ? `${text}${sep}${k}` : `${text} (${k})`;
}

// A skin made from someone else's says so (RFC-0005 2C): the credit its
// published skin gets.
function RemixChip({ origin }) {
  if (!origin) return null;
  return (
    <span className="be-remix-chip" title={`${originText(origin)}. Credited on its page when you publish; it can't be removed.`}>
      <Icon name="fork" size={14} />
      <span className="be-remix-chip__text">{originText(origin)}</span>
    </span>
  );
}

export default function Toolbar({ shapes, buildCode, skinName, report, saved, compact = false, onWear, onPublish, onExport, onSkins, onHistory, historyOpen, cloud, lastSaved, keymap, origin = null }) {
  const empty = shapes.shapes.every((s) => s.hidden); // nothing would go into the skin
  const issues = report && !report.ok;
  // Wear refuses skins bonk would show only as the base colour, or with a
  // value that isn't a number (owner, 2026-12-12); Copy and Publish stay
  // allowed. Numbers bonk resets are worn, with a warning (2026-12-13, 2D).
  const wear = report?.wear;
  const wearBlock = wear && !wear.wearable ? wear.errors.find((e) => !e.adjust).msg : null;
  const adjusted = wear && !wearBlock ? describeAdjusted(wear) : null;
  const wearTitle = wearBlock
    ? `Can't wear this: ${wearBlock}. You can still copy or publish it.`
    : adjusted
      ? `Put this skin on your bonk.io account (${adjusted})`
      : "Put this skin on your bonk.io account";
  const hidden = shapes.shapes.filter((s) => s.hidden).length;
  const hiddenNote = hidden > 0 && (
    <span className="be-meta" role="status" title="Hidden shapes stay in the editor; show them to put them back in the skin.">
      {hidden} hidden shape{hidden > 1 ? "s" : ""} won't be in the skin
    </span>
  );

  const copyCode = (quiet) => copy(decodeURIComponent(buildCode()), "Skin code", quiet === true);
  const copyLink = (quiet) => copy(`https://editor.bonkverse.io/?skin=${buildCode()}`, "Link", quiet === true);
  // Why the skin buttons are off (claude/editor-feedback-principles.md).
  const emptyWhy = shapes.shapes.length === 0 ? "Add a shape first" : "Every shape is hidden: show one first";
  const why = (title) => (empty ? emptyWhy : title);

  if (compact) {
    return (
      <div className="be-toolbar be-toolbar--compact" role="toolbar" aria-label="Skin">
        <button className="bv-btn be-btn--sm be-back" type="button" onClick={onSkins} title="All your skins" aria-label="Back to your skins">
          <span aria-hidden="true">←</span>
        </button>
        <label className="be-name">
          <span className="bv-visually-hidden">Skin name</span>
          <input
            className="be-name__input"
            value={skinName.name}
            maxLength={40}
            onChange={(e) => skinName.setName(e.target.value)}
          />
        </label>
        <UndoRedo shapes={shapes} keymap={keymap} />
        <MoreMenu
          items={[
            ["Version history", onHistory, false],
            ["Copy code", copyCode, empty],
            ["Copy link", copyLink, empty],
            ["Export an image…", onExport, empty],
            [wearBlock ? "Wear (not wearable: see Layers)" : "Wear", onWear, empty || !!wearBlock],
            ["Publish", onPublish, empty],
          ]}
        />
        <div className="be-toolbar__status">
          <span className="be-badge">Beta</span>
          <SaveStatus saved={saved} cloud={cloud} lastSaved={lastSaved} />
          <RemixChip origin={origin} />
          {issues && <span className="be-warn">Some shapes will change in bonk.io</span>}
          {hiddenNote}
        </div>
      </div>
    );
  }

  return (
    <div className="be-toolbar" role="toolbar" aria-label="Skin">
      <button className="bv-btn be-btn--sm be-back" type="button" data-tour="skins" title={withKey("All your skins", "openSkins", " · ", keymap)} onClick={onSkins}>
        <span aria-hidden="true">←</span> Skins
      </button>
      <label className="be-name">
        <span className="bv-visually-hidden">Skin name</span>
        <input
          className="be-name__input"
          value={skinName.name}
          maxLength={40}
          onChange={(e) => skinName.setName(e.target.value)}
        />
      </label>
      <span className="be-badge">Beta</span>
      <SaveStatus saved={saved} cloud={cloud} lastSaved={lastSaved} />
      <RemixChip origin={origin} />

      <span className="be-divider" aria-hidden="true"></span>
      <UndoRedo shapes={shapes} keymap={keymap} />
      <button className="bv-btn be-btn--sm" type="button" aria-pressed={!!historyOpen} title="Version history: see and restore earlier versions" onClick={onHistory}>
        <Icon name="history" size={16} /> History
      </button>

      <div className="be-toolbar__end">
        {hiddenNote}
        {issues && (
          <span className="be-warn" role="status">
            Some shapes will change in bonk.io (see Layers)
          </span>
        )}
        <CopyButton label="Copy code" run={() => copyCode(true)} disabled={empty} title={why("Copy the skin code, to paste into a bot or another editor")} />
        <CopyButton label="Copy link" run={() => copyLink(true)} disabled={empty} title={why("A link that opens this skin in the Bonkverse skin editor")} />
        <button className="bv-btn" type="button" disabled={empty} onClick={onExport} title={why("Download it as a PNG or SVG, team colours too")}>
          Export
        </button>
        <button
          className="bv-btn"
          type="button"
          data-tour="wear"
          disabled={empty || !!wearBlock}
          onClick={onWear}
          title={why(wearTitle)}
        >
          Wear
        </button>
        <button
          className="bv-btn bv-btn--primary"
          type="button"
          disabled={empty}
          onClick={onPublish}
          title={why("Publish it on Bonkverse, or update a skin you published from here")}
        >
          Publish
        </button>
      </div>
    </div>
  );
}
