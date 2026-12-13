// The View menu on the canvas: hide/show panels (\), floating or docked
// panels, and the hints line.
import { useEffect, useRef, useState } from "react";

export default function ViewMenu({ prefs, setPrefs, hints, toggleHints }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const anyOpen = prefs.shapes || prefs.side;
  const item = (label, checked, run, hint, role = "menuitemradio") => (
    <button
      key={label}
      className="bv-menu__item be-view__item"
      type="button"
      role={checked === undefined ? "menuitem" : role}
      aria-checked={checked}
      onClick={() => {
        setOpen(false);
        run();
      }}
    >
      <span className="be-view__check" aria-hidden="true">{checked ? "✓" : ""}</span>
      <span>{label}</span>
      {hint && <kbd className="be-view__kbd">{hint}</kbd>}
    </button>
  );
  return (
    <div className="be-more" ref={ref}>
      <button className="bv-btn be-btn--sm" type="button" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
        View
      </button>
      {open && (
        <div className="bv-menu be-view__menu" role="menu">
          {item(anyOpen ? "Hide panels" : "Show panels", undefined, () => setPrefs({ ...prefs, shapes: !anyOpen, side: !anyOpen }), "\\")}
          <div className="be-view__label">Panels</div>
          {item("Floating over the canvas", prefs.layout === "floating", () => setPrefs({ ...prefs, layout: "floating" }))}
          {item("Beside the canvas", prefs.layout === "docked", () => setPrefs({ ...prefs, layout: "docked" }))}
          <div className="be-view__label">bonk.io</div>
          {item("Preview in every size", prefs.preview, () => setPrefs({ ...prefs, preview: !prefs.preview }), "P", "menuitemcheckbox")}
          <div className="be-view__label">Help</div>
          {item("Show hints", hints, toggleHints, null, "menuitemcheckbox")}
        </div>
      )}
    </div>
  );
}
