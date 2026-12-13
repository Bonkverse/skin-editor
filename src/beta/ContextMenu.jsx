// Right-click menus (owner, 2026-12-13: "like how Figma and Canva do it",
// with actions for whatever was right-clicked). Phones open them with a
// long-press. One component for the canvas, Layers and the Skins page.
//
// items: an array of
//   { label, hint?, run, disabled?, why?, danger?, swatch? }  an action
//   { label, sub: [items] }        a submenu: opens to the side, or in place
//                                  (with a back row) where there's no room
//   { label, next: () => items }   replaces the menu (e.g. "Delete…" → confirm)
//   { icons: [{ icon, label, hint?, run, disabled?, why?, danger? }] }
//                                  a row of icon buttons (Cut, Copy, …); the
//                                  one under the pointer is named in the heading
//   { heading: "Circle and 2 more" }
//   { text: "Delete it and its history?" }   a line of explanation
//   "-"                                       a divider
//
// Size (owner, 2026-12-13: "a fixed maximum size … so it doesn't cover a
// whole page", and responsive): every menu is at most 280 px wide and
// min(480 px, 70% of the screen) tall, less on small screens; anything
// longer scrolls inside it. On phones (≤ 720 px wide) a menu is a bottom
// sheet instead, easier to reach with a thumb.
//
// Feedback rules (claude/editor-feedback-principles.md): it opens where the
// click was (kept on screen), the item under the pointer or keyboard focus
// is highlighted, a disabled item says why, and it closes on Esc, a click
// elsewhere, scrolling the page or resizing.
// Keys: ↑ ↓ between rows, ← → along the icon row and into/out of submenus,
// Home End Enter Esc.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import { useMediaQuery } from "./useMediaQuery.js";

const GAP = 8;
const SUB_DELAY = 140; // hover this long before a submenu opens or closes
const NARROW = 560; // below this, submenus open in place

const enabledIn = (el) => (el ? [...el.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')] : []);

export default function ContextMenu({ x, y, items: first, onClose, label = "Actions" }) {
  const sheet = useMediaQuery("(max-width: 720px)");
  // stack: in-place submenus; the last entry is shown. { title?, items }
  const [stack, setStack] = useState([{ items: first }]);
  const [pos, setPos] = useState({ left: x, top: y, origin: "top left" });
  const [fly, setFly] = useState(null); // a side submenu: { index, items }
  const [flyPos, setFlyPos] = useState(null);
  const [caption, setCaption] = useState(null); // the icon under the pointer
  const box = useRef(null);
  const flyBox = useRef(null);
  const timer = useRef(0);
  const focusFly = useRef(false);
  useEffect(() => setStack([{ items: first }]), [first]);
  const top = stack[stack.length - 1];
  const items = top.items;
  const inPlace = sheet || window.innerWidth < NARROW;

  // Kept on screen; grows from the corner nearest the click.
  useLayoutEffect(() => {
    if (sheet) return;
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const flipX = x + r.width + GAP > window.innerWidth;
    const flipY = y + r.height + GAP > window.innerHeight;
    setPos({
      left: Math.max(GAP, flipX ? x - r.width : x),
      top: Math.max(GAP, flipY ? Math.max(GAP, y - r.height) : y),
      origin: `${flipY ? "bottom" : "top"} ${flipX ? "right" : "left"}`,
    });
  }, [x, y, items, sheet]);

  // A side submenu sits beside its row, on whichever side has room.
  useLayoutEffect(() => {
    if (!fly) return setFlyPos(null);
    const parent = box.current?.getBoundingClientRect();
    const row = box.current?.querySelector(`[data-index="${fly.index}"]`)?.getBoundingClientRect();
    const sub = flyBox.current?.getBoundingClientRect();
    if (!parent || !row || !sub) return;
    let left = parent.right - 4;
    let side = "left";
    if (left + sub.width + GAP > window.innerWidth) {
      left = parent.left - sub.width + 4;
      side = "right";
    }
    const topAt = Math.min(row.top - 5, window.innerHeight - GAP - sub.height);
    setFlyPos({ left: Math.max(GAP, left), top: Math.max(GAP, topAt), origin: `top ${side}` });
  }, [fly, pos]);
  // Opened from the keyboard: focus moves in once it's placed (and visible).
  useEffect(() => {
    if (flyPos && focusFly.current) {
      focusFly.current = false;
      enabledIn(flyBox.current)[0]?.focus();
    }
  }, [flyPos]);

  useEffect(() => {
    enabledIn(box.current)[0]?.focus();
  }, [items]);

  const closeFly = useCallback((refocus) => {
    clearTimeout(timer.current);
    setFly((f) => {
      if (f && refocus) box.current?.querySelector(`[data-index="${f.index}"]`)?.focus();
      return null;
    });
  }, []);

  // Esc closes the innermost layer first: side submenu, in-place submenu, menu.
  const layers = useRef({});
  layers.current = { fly, depth: stack.length };
  useEffect(() => {
    const inside = (t) => box.current?.contains(t) || flyBox.current?.contains(t);
    const away = (e) => !inside(e.target) && onClose();
    const esc = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (layers.current.fly) closeFly(true);
      else if (layers.current.depth > 1) setStack((s) => s.slice(0, -1));
      else onClose();
    };
    // Scrolling inside a long menu is fine; scrolling the page closes it.
    const wheel = (e) => !inside(e.target) && onClose();
    const resize = () => !sheet && onClose();
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", resize);
    window.addEventListener("blur", onClose);
    document.addEventListener("wheel", wheel, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", esc, true);
      window.removeEventListener("resize", resize);
      window.removeEventListener("blur", onClose);
      document.removeEventListener("wheel", wheel);
    };
  }, [onClose, closeFly, sheet]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function openSub(item, index, { focus = false } = {}) {
    clearTimeout(timer.current);
    if (inPlace) {
      setStack((s) => [...s, { title: item.label, items: item.sub }]);
      return;
    }
    focusFly.current = focus;
    setFly({ index, items: item.sub });
    if (focus && fly?.index === index) enabledIn(flyBox.current)[0]?.focus();
  }

  function choose(item, index) {
    if (item.disabled) return;
    if (item.sub) return openSub(item, index, { focus: true });
    if (item.next) {
      setStack((s) => [...s.slice(0, -1), { title: s[s.length - 1].title, items: item.next() }]);
      return;
    }
    onClose();
    item.run?.();
  }

  // Hover intent: a submenu opens after a short rest on its row, and closes
  // after a short rest on another row (so a diagonal move doesn't close it).
  function hoverRow(item, index) {
    clearTimeout(timer.current);
    if (inPlace) return;
    if (item?.sub && !item.disabled) {
      if (fly?.index !== index) timer.current = setTimeout(() => openSub(item, index), SUB_DELAY);
    } else if (fly) timer.current = setTimeout(() => setFly(null), SUB_DELAY * 2);
  }

  function onKey(e, panel) {
    const all = enabledIn(panel === "fly" ? flyBox.current : box.current);
    const at = all.indexOf(document.activeElement);
    const cur = all[at];
    const rowOf = (el) => el?.dataset.row ?? null;
    const go = (el) => {
      e.preventDefault();
      el?.focus();
    };
    // ↑ ↓ move between rows: the icon row counts as one.
    const step = (dir) => {
      const n = all.length;
      for (let k = 1; k <= n; k++) {
        const el = all[(at + dir * k + n * 2) % n];
        if (rowOf(el) === null || rowOf(el) !== rowOf(cur)) {
          return rowOf(el) === null ? el : all.find((o) => rowOf(o) === rowOf(el));
        }
      }
      return cur;
    };
    if (e.key === "ArrowDown") go(at < 0 ? all[0] : step(1));
    else if (e.key === "ArrowUp") go(at < 0 ? all[all.length - 1] : step(-1));
    else if (e.key === "Home") go(all[0]);
    else if (e.key === "End") go(all[all.length - 1]);
    else if (e.key === "ArrowRight") {
      if (rowOf(cur) !== null) {
        const next = all[at + 1];
        if (rowOf(next) === rowOf(cur)) go(next);
      } else if (cur?.dataset.sub && panel === "main") {
        e.preventDefault();
        cur.click();
      }
    } else if (e.key === "ArrowLeft") {
      if (rowOf(cur) !== null) {
        const prev = all[at - 1];
        if (rowOf(prev) === rowOf(cur)) go(prev);
      } else if (panel === "fly") {
        e.preventDefault();
        closeFly(true);
      } else if (stack.length > 1) {
        e.preventDefault();
        setStack((s) => s.slice(0, -1));
      }
    } else if (e.key === "Tab") e.preventDefault();
    // Keys never reach the canvas while the menu is open.
    e.stopPropagation();
  }

  function render(list, panel) {
    return list.map((item, i) => {
      if (item === "-") return <div key={i} className="be-cmenu__divider" role="separator" />;
      if (item.heading) {
        return (
          <div key={i} className="be-cmenu__heading">
            <span className="be-cmenu__heading-name">{item.heading}</span>
            {caption && panel === "main" && (
              <span className={`be-cmenu__caption ${caption.why ? "be-cmenu__caption--why" : ""}`} aria-hidden="true">
                {caption.text}
              </span>
            )}
          </div>
        );
      }
      if (item.text) return <p key={i} className="be-cmenu__text">{item.text}</p>;
      if (item.icons) {
        return (
          <div key={i} className="be-cmenu__icons" role="group" aria-label="Edit" onPointerLeave={() => setCaption(null)}>
            {item.icons.map((b) => {
              const text = b.disabled ? `${b.label}: ${b.why}` : b.hint ? `${b.label} · ${b.hint}` : b.label;
              const show = () => setCaption({ text, why: !!b.disabled });
              return (
                <button
                  key={b.label}
                  type="button"
                  role="menuitem"
                  data-row={i}
                  className={`be-cmenu__icon ${b.danger ? "be-cmenu__icon--danger" : ""}`}
                  aria-label={b.label}
                  aria-disabled={b.disabled || undefined}
                  aria-keyshortcuts={b.hint || undefined}
                  title={text}
                  onPointerEnter={() => {
                    show();
                    hoverRow(null, i);
                  }}
                  onFocus={show}
                  onBlur={() => setCaption(null)}
                  onClick={() => choose(b, i)}
                >
                  <Icon name={b.icon} size={18} />
                  <span className="be-cmenu__icon-label">{b.label}</span>
                </button>
              );
            })}
          </div>
        );
      }
      const open = panel === "main" && fly?.index === i;
      return (
        <button
          key={i}
          type="button"
          role="menuitem"
          data-index={panel === "main" ? i : undefined}
          data-sub={item.sub ? "1" : undefined}
          className={`be-cmenu__item ${item.danger ? "be-cmenu__item--danger" : ""} ${open ? "be-cmenu__item--open" : ""}`}
          aria-disabled={item.disabled || undefined}
          aria-haspopup={item.sub ? "menu" : undefined}
          aria-expanded={item.sub ? open : undefined}
          title={item.disabled ? item.why : undefined}
          onPointerEnter={() => panel === "main" && hoverRow(item, i)}
          onClick={() => choose(item, i)}
        >
          {item.swatch !== undefined && (
            <span className="be-cmenu__swatch" style={{ background: item.swatch || "transparent" }} aria-hidden="true" />
          )}
          <span className="be-cmenu__label">{item.label}</span>
          {item.disabled && item.why ? <span className="be-cmenu__why">{item.why}</span> : item.hint && <kbd className="be-cmenu__hint">{item.hint}</kbd>}
          {(item.next || item.sub) && !item.disabled && <span className="be-cmenu__more" aria-hidden="true">›</span>}
        </button>
      );
    });
  }

  return (
    <>
      {sheet && <div className="be-cmenu-backdrop" aria-hidden="true" />}
      <div
        ref={box}
        className={`be-cmenu ${sheet ? "be-cmenu--sheet" : ""}`}
        role="menu"
        aria-label={top.title ?? label}
        style={sheet ? undefined : { left: pos.left, top: pos.top, transformOrigin: pos.origin }}
        onKeyDown={(e) => onKey(e, "main")}
        onContextMenu={(e) => e.preventDefault()}
        onPointerEnter={() => fly && clearTimeout(timer.current)}
      >
        {sheet && <div className="be-cmenu__grab" aria-hidden="true" />}
        {top.title && (
          <button
            type="button"
            role="menuitem"
            className="be-cmenu__item be-cmenu__back"
            onClick={() => setStack((s) => s.slice(0, -1))}
          >
            <span className="be-cmenu__more" aria-hidden="true">‹</span>
            <span className="be-cmenu__label">{top.title}</span>
          </button>
        )}
        {render(items, "main")}
      </div>
      {fly && (
        <div
          ref={flyBox}
          className="be-cmenu be-cmenu--sub"
          role="menu"
          aria-label={items[fly.index]?.label}
          style={{
            left: flyPos?.left ?? -9999,
            top: flyPos?.top ?? 0,
            transformOrigin: flyPos?.origin,
            visibility: flyPos ? undefined : "hidden",
          }}
          onKeyDown={(e) => onKey(e, "fly")}
          onContextMenu={(e) => e.preventDefault()}
          onPointerEnter={() => clearTimeout(timer.current)}
        >
          {render(fly.items, "fly")}
        </div>
      )}
    </>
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
