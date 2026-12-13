// The editor's toolbar: the skin's name, whether it's saved, undo/redo, and
// getting the skin out.
// Wear happens here (WearDialog). Publish comes to the beta in phase 2
// (RFC-0005); until then it opens the skin in the current editor.
import { memo, useEffect, useRef, useState } from "react";
import { toast } from "../utils/toast";
import Icon from "./Icon.jsx";
import { keyFor } from "../keymap.js";

// The current editor: editor.bonkverse.io from the beta's own address,
// otherwise this host's / (local dev, or /beta.html before DNS).
function currentEditorUrl(code) {
  const base = location.hostname.startsWith("beta.") ? "https://editor.bonkverse.io/" : "/";
  return `${base}?skin=${code}`;
}

async function copy(text, what) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied`, { type: "success", duration: 1800 });
  } catch {
    toast(`Couldn't copy the ${what.toLowerCase()}`, { type: "error", duration: 3000 });
  }
}

// memo: formatting the time is slow enough to show up on every drag frame.
const SaveStatus = memo(function SaveStatus({ saved }) {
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

export default function Toolbar({ shapes, buildCode, skinName, report, saved, compact = false, onWear, keymap }) {
  const empty = shapes.shapes.every((s) => s.hidden); // nothing would go into the skin
  const issues = report && !report.ok;
  // Wear refuses skins bonk would change or show only as the base colour
  // (owner, 2026-12-12); Copy and Publish stay allowed.
  const wearBlock = report?.wear && !report.wear.ok ? report.wear.errors[0].msg : null;
  const wearTitle = wearBlock
    ? `Can't wear this: ${wearBlock}. You can still copy or publish it.`
    : "Put this skin on your bonk.io account";
  const hidden = shapes.shapes.filter((s) => s.hidden).length;
  const hiddenNote = hidden > 0 && (
    <span className="be-meta" role="status" title="Hidden shapes stay in the editor; show them to put them back in the skin.">
      {hidden} hidden shape{hidden > 1 ? "s" : ""} won't be in the skin
    </span>
  );

  function openInCurrentEditor() {
    window.open(currentEditorUrl(buildCode()), "_blank", "noopener");
  }

  const copyCode = () => copy(decodeURIComponent(buildCode()), "Skin code");
  const copyLink = () => copy(`https://editor.bonkverse.io/?skin=${buildCode()}`, "Link");

  if (compact) {
    return (
      <div className="be-toolbar be-toolbar--compact" role="toolbar" aria-label="Skin">
        <label className="be-name">
          <span className="bv-visually-hidden">Skin name</span>
          <input
            className="be-name__input"
            value={skinName.name}
            maxLength={40}
            onChange={(e) => skinName.setName(e.target.value)}
          />
        </label>
        <button className="bv-btn bv-btn--icon" type="button" aria-label={withKey("Undo", "undo", null, keymap)} title={withKey("Undo", "undo", " · ", keymap)} onClick={shapes.undo}>
          <Icon name="undo" />
        </button>
        <button className="bv-btn bv-btn--icon" type="button" aria-label={withKey("Redo", "redo", null, keymap)} title={withKey("Redo", "redo", " · ", keymap)} onClick={shapes.redo}>
          <Icon name="redo" />
        </button>
        <MoreMenu
          items={[
            ["Copy code", copyCode, empty],
            ["Copy link", copyLink, empty],
            [wearBlock ? "Wear (not wearable: see Layers)" : "Wear", onWear, empty || !!wearBlock],
            ["Publish (opens the current editor)", openInCurrentEditor, empty],
          ]}
        />
        <div className="be-toolbar__status">
          <span className="be-badge">Beta</span>
          <SaveStatus saved={saved} />
          {issues && <span className="be-warn">Some shapes will change in bonk.io</span>}
          {hiddenNote}
        </div>
      </div>
    );
  }

  return (
    <div className="be-toolbar" role="toolbar" aria-label="Skin">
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
      <SaveStatus saved={saved} />

      <span className="be-divider" aria-hidden="true"></span>
      <button className="bv-btn bv-btn--icon" type="button" aria-label={withKey("Undo", "undo", null, keymap)} title={withKey("Undo", "undo", " · ", keymap)} onClick={shapes.undo}>
        <Icon name="undo" />
      </button>
      <button className="bv-btn bv-btn--icon" type="button" aria-label={withKey("Redo", "redo", null, keymap)} title={withKey("Redo", "redo", " · ", keymap)} onClick={shapes.redo}>
        <Icon name="redo" />
      </button>

      <div className="be-toolbar__end">
        {hiddenNote}
        {issues && (
          <span className="be-warn" role="status">
            Some shapes will change in bonk.io (see Layers)
          </span>
        )}
        <button className="bv-btn" type="button" disabled={empty} onClick={copyCode} title="Copy the skin code, to paste into a bot or another editor">
          Copy code
        </button>
        <button
          className="bv-btn"
          type="button"
          disabled={empty}
          onClick={copyLink}
          title="A link that opens this skin in the Bonkverse skin editor"
        >
          Copy link
        </button>
        <button
          className="bv-btn"
          type="button"
          data-tour="wear"
          disabled={empty || !!wearBlock}
          onClick={onWear}
          title={wearTitle}
        >
          Wear
        </button>
        <button
          className="bv-btn bv-btn--primary"
          type="button"
          disabled={empty}
          onClick={openInCurrentEditor}
          title="Publish comes to the beta soon. For now this opens the skin in the current editor, which can publish it."
        >
          Publish <Icon name="external" size={16} />
        </button>
      </div>
    </div>
  );
}
