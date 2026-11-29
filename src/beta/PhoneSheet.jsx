// Phones: Shapes, Layers and Edit in a bottom sheet under the canvas, as in
// the design canvas's phone artboard. Tapping the open tab folds the sheet
// down to its tab bar, so the canvas gets the whole screen.
import { useState } from "react";

const TABS = [
  ["shapes", "Shapes"],
  ["layers", "Layers"],
  ["edit", "Edit"],
];

export default function PhoneSheet({ shapes: shapesPanel, layers, edit, selectedCount }) {
  const [tab, setTab] = useState("shapes");
  const [open, setOpen] = useState(true);

  function pick(id) {
    if (id === tab) setOpen(!open);
    else {
      setTab(id);
      setOpen(true);
    }
  }

  return (
    <section className={`be-sheet ${open ? "" : "be-sheet--closed"}`} aria-label="Tools">
      <div className="be-sheet__tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`be-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="be-sheet-panel"
            aria-expanded={tab === id ? open : undefined}
            className="be-sheet__tab"
            onClick={() => pick(id)}
          >
            {label}
            {id === "edit" && selectedCount > 0 && <span className="be-sheet__badge">{selectedCount}</span>}
          </button>
        ))}
      </div>
      {open && (
        // key: each tab opens scrolled to its top.
        <div key={tab} className="be-sheet__panel" id="be-sheet-panel" role="tabpanel" aria-labelledby={`be-tab-${tab}`}>
          {tab === "shapes" && shapesPanel}
          {tab === "layers" && layers}
          {tab === "edit" && edit}
        </div>
      )}
    </section>
  );
}
