// Right-click menus (owner, 2026-12-13: "like how Figma and Canva do it",
// with actions for whatever was right-clicked). Phones open them with a
// long-press. One component for the canvas, Layers and the Skins page.
//
// items: an array of
//   { label, hint?, run, disabled?, why?, danger?, swatch? }  an action
//   { label, next: () => items }   replaces the menu (e.g. "Delete…" → confirm)
//   { heading: "Circle and 2 more" }
//   { text: "Delete it and its history?" }   a line of explanation
//   "-"                                       a divider
//
// Feedback rules (claude/editor-feedback-principles.md): it opens where the
// click was (kept on screen), the item under the pointer or keyboard focus
// is highlighted, a disabled item says why, and it closes on Esc, a click
// elsewhere, scrolling or resizing. Keys: ↑ ↓ Home End Enter Esc.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const GAP = 8;

export default function ContextMenu({ x, y, items: first, onClose, label = "Actions" }) {
  const [items, setItems] = useState(first);
  const [pos, setPos] = useState({ left: x, top: y, origin: "top left" });
  const box = useRef(null);
  useEffect(() => setItems(first), [first]);

  // Kept on screen; grows from the corner nearest the click.
  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const flipX = x + r.width + GAP > window.innerWidth;
    const flipY = y + r.height + GAP > window.innerHeight;
    setPos({
      left: Math.max(GAP, flipX ? x - r.width : x),
      top: Math.max(GAP, flipY ? Math.max(GAP, y - r.height) : y),
      origin: `${flipY ? "bottom" : "top"} ${flipX ? "right" : "left"}`,
    });
  }, [x, y, items]);

  useEffect(() => {
    box.current?.querySelector('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
  }, [items]);

  useEffect(() => {
    const away = (e) => !box.current?.contains(e.target) && onClose();
    const esc = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("blur", onClose);
    document.addEventListener("wheel", onClose, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", esc, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("blur", onClose);
      document.removeEventListener("wheel", onClose);
    };
  }, [onClose]);

  function onKey(e) {
    const all = [...box.current.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')];
    const at = all.indexOf(document.activeElement);
    const go = (i) => {
      e.preventDefault();
      all[(i + all.length) % all.length]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else if (e.key === "Tab") e.preventDefault();
    // Keys never reach the canvas while the menu is open.
    e.stopPropagation();
  }

  function choose(item) {
    if (item.disabled) return;
    if (item.next) {
      setItems(item.next());
      return;
    }
    onClose();
    item.run?.();
  }

  return (
    <div
      ref={box}
      className="be-cmenu"
      role="menu"
      aria-label={label}
      style={{ left: pos.left, top: pos.top, transformOrigin: pos.origin }}
      onKeyDown={onKey}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) => {
        if (item === "-") return <div key={i} className="be-cmenu__divider" role="separator" />;
        if (item.heading) return <div key={i} className="be-cmenu__heading">{item.heading}</div>;
        if (item.text) return <p key={i} className="be-cmenu__text">{item.text}</p>;
        return (
          <button
            key={i}
            type="button"
            role="menuitem"
            className={`be-cmenu__item ${item.danger ? "be-cmenu__item--danger" : ""}`}
            aria-disabled={item.disabled || undefined}
            title={item.disabled ? item.why : undefined}
            onClick={() => choose(item)}
          >
            {item.swatch !== undefined && (
              <span className="be-cmenu__swatch" style={{ background: item.swatch || "transparent" }} aria-hidden="true" />
            )}
            <span className="be-cmenu__label">{item.label}</span>
            {item.disabled && item.why ? <span className="be-cmenu__why">{item.why}</span> : item.hint && <kbd className="be-cmenu__hint">{item.hint}</kbd>}
            {item.next && !item.disabled && <span className="be-cmenu__more" aria-hidden="true">›</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A one-field popover at a point, for Rename: Enter saves, Esc cancels.
 * Shown where the menu was, so the person's eyes don't have to move.
 */
export function RenamePopover({ x, y, value, label, placeholder, onSave, onClose }) {
  const [text, setText] = useState(value);
  const input = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  useEffect(() => {
    const away = (e) => !box.current?.contains(e.target) && onClose();
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [onClose]);
  const left = Math.min(x, window.innerWidth - 280);
  const top = Math.min(y, window.innerHeight - 110);
  return (
    <form
      ref={box}
      className="be-cmenu be-cmenu--form"
      style={{ left: Math.max(GAP, left), top: Math.max(GAP, top) }}
      onSubmit={(e) => {
        e.preventDefault();
        onSave(text.trim());
        onClose();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
    >
      <label className="be-cmenu__heading" htmlFor="be-rename">
        {label}
      </label>
      <input id="be-rename" ref={input} className="bv-input" value={text} maxLength={40} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />
      <div className="be-row">
        <button className="bv-btn be-btn--sm" type="button" onClick={onClose}>
          Cancel
        </button>
        <button className="bv-btn bv-btn--primary be-btn--sm" type="submit">
          Save
        </button>
      </div>
    </form>
  );
}
