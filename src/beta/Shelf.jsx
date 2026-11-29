// The shape panel: every bonk.io shape by name, grouped by a category set
// (Bonkverse's own, or BonkLeagues' for people used to that editor), with
// search by name, tag or number and the shapes added most recently.
// Clicking a shape adds it in the middle of the ball.
import { memo, useMemo, useState } from "react";
import { SETS, shapeName } from "../engine/shapes/catalog.js";
import ShapeThumbnail from "../components/ShapeThumbnail";
import { searchShapes } from "./shapeSearch.js";
import Icon from "./Icon.jsx";

function Tile({ id, onAdd }) {
  const name = shapeName(id);
  return (
    <button className="be-tile" type="button" title={`${name} · shape ${id}`} onClick={() => onAdd(id)}>
      <ShapeThumbnail id={id} size={30} color="currentColor" />
      <span className="be-tile__name">{name}</span>
    </button>
  );
}

function Grid({ ids, onAdd }) {
  return (
    <div className="be-tiles">
      {ids.map((id) => (
        <Tile key={id} id={id} onAdd={onAdd} />
      ))}
    </div>
  );
}

// memo: the shelf draws 100+ SVGs; without it every frame of a drag on the
// canvas redraws them all.
// embedded: inside the phone sheet, which has its own tabs (no title or
// hide button).
export default memo(function Shelf({ open, setOpen, ready, onAdd, embedded = false, set, setSet, recent }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const categories = SETS[set].categories;
  const found = useMemo(() => (query.trim() ? searchShapes(query) : null), [query]);
  const current = categories.find((c) => c.id === category);

  function chooseSet(next) {
    setSet(next);
    setCategory("all");
  }

  if (!open) {
    return (
      <div className="be-shelf be-shelf--closed">
        <button className="bv-btn bv-btn--icon" type="button" aria-label="Show shapes" title="Show shapes" onClick={() => setOpen(true)}>
          <Icon name="panelLeft" />
        </button>
      </div>
    );
  }

  return (
    <aside className={`be-shelf ${embedded ? "be-shelf--embedded" : ""}`} aria-label="Shapes">
      {!embedded && (
        <div className="be-panel-head">
          <h2 className="be-panel-title">Shapes</h2>
          <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label="Hide shapes" title="Hide shapes" onClick={() => setOpen(false)}>
            <Icon name="panelLeft" />
          </button>
        </div>
      )}

      <div className="be-segmented" role="radiogroup" aria-label="Group shapes like">
        {Object.entries(SETS).map(([id, s]) => (
          <button key={id} type="button" role="radio" aria-checked={set === id} className="be-segmented__btn" onClick={() => chooseSet(id)}>
            {s.name}
          </button>
        ))}
      </div>

      <label>
        <span className="bv-visually-hidden">Search shapes</span>
        <input
          className="bv-input be-search"
          type="search"
          placeholder="Search: smile, eye, fire, 14…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      {!found && (
        <div className="be-chips" role="group" aria-label="Category">
          {[{ id: "all", name: "All" }, ...categories].map((c) => (
            <button key={c.id} type="button" className="be-chip" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {ready && found && (
        <>
          <div className="be-section-label">{found.length ? `${found.length} found` : "No shapes match"}</div>
          <Grid ids={found} onAdd={onAdd} />
        </>
      )}

      {ready && !found && current && (
        <>
          <div className="be-section-label">{current.name}</div>
          <Grid ids={current.shapes} onAdd={onAdd} />
        </>
      )}

      {ready && !found && !current && (
        <>
          {recent.length > 0 && (
            <section>
              <h3 className="be-section-label">Recent</h3>
              <Grid ids={recent} onAdd={onAdd} />
            </section>
          )}
          {categories.map((c) => (
            <section key={c.id}>
              <h3 className="be-section-label">{c.name}</h3>
              <Grid ids={c.shapes} onAdd={onAdd} />
            </section>
          ))}
        </>
      )}

      <p className="be-panel-note">
        {embedded ? (
          "Tap a shape to add it. Drag a shape on the ball to move it; its corner handle resizes and rotates. Pinch to zoom, two fingers to pan."
        ) : (
          <>
            Click a shape to add it in the middle of the ball, or press <kbd>Q</kbd> to find one by name.
          </>
        )}
      </p>
    </aside>
  );
});
