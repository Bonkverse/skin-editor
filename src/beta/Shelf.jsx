// The shape panel: every bonk.io shape by name, grouped by a category set
// (Bonkverse's own, BonkLeagues' for people used to that editor, or the
// person's own "Mine"), with search by name, tag or number and the shapes
// added most recently. Clicking a shape adds it in the middle of the ball.
import { memo, useMemo, useState } from "react";
import { SETS } from "../engine/shapes/catalog.js";
import { displayName } from "./personal.js";
import { CategoryActions, NewCategory } from "./Mine.jsx";
import ShapeThumbnail from "../components/ShapeThumbnail";
import { searchShapes } from "./shapeSearch.js";
import Icon from "./Icon.jsx";

function Tile({ id, onAdd, personal }) {
  const name = displayName(id, personal);
  return (
    <button className="be-tile" type="button" title={`${name} · shape ${id}`} onClick={() => onAdd(id)}>
      <ShapeThumbnail id={id} size={30} color="currentColor" />
      <span className="be-tile__name">{name}</span>
    </button>
  );
}

function Grid({ ids, onAdd, personal }) {
  return (
    <div className="be-tiles">
      {ids.map((id) => (
        <Tile key={id} id={id} onAdd={onAdd} personal={personal} />
      ))}
    </div>
  );
}

// memo: the shelf draws 100+ SVGs; without it every frame of a drag on the
// canvas redraws them all.
// embedded: inside the phone sheet, which has its own tabs (no title or
// hide button).
export default memo(function Shelf({
  open,
  setOpen,
  ready,
  onAdd,
  embedded = false,
  set,
  setSet,
  recent,
  personal,
  updatePersonal,
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const sets = { ...SETS, mine: { name: "Mine", categories: personal.categories } };
  const categories = (sets[set] ?? SETS.bonkverse).categories;
  const found = useMemo(() => (query.trim() ? searchShapes(query, personal) : null), [query, personal]);
  const current = categories.find((c) => c.id === category);
  const g = (ids) => <Grid ids={ids} onAdd={onAdd} personal={personal} />;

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
        {Object.entries(sets).map(([id, s]) => (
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

      {!found && (categories.length > 0 || set === "mine") && (
        <div className="be-chips" role="group" aria-label="Category">
          {categories.length > 0 &&
            [{ id: "all", name: "All" }, ...categories].map((c) => (
              <button key={c.id} type="button" className="be-chip" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                {c.name}
              </button>
            ))}
          {set === "mine" && <NewCategory update={updatePersonal} onCreated={(id) => id && setCategory(id)} />}
        </div>
      )}

      {ready && !found && set === "mine" && categories.length === 0 && (
        <p className="be-empty">
          Make your own groups of shapes. Create a category here, then select a shape on the ball and add it under{" "}
          <strong>Your name, tags and categories</strong> in {embedded ? "Edit" : "the panel on the right"}.
        </p>
      )}

      {ready && found && (
        <>
          <div className="be-section-label">{found.length ? `${found.length} found` : "No shapes match"}</div>
          {g(found)}
        </>
      )}

      {ready && !found && current && (
        <>
          <div className="be-panel-head">
            <div className="be-section-label">{current.name}</div>
            {set === "mine" && <CategoryActions key={current.id} category={current} update={updatePersonal} onDeleted={() => setCategory("all")} />}
          </div>
          {current.shapes.length > 0
            ? g(current.shapes)
            : set === "mine" && (
                <p className="be-empty">
                  No shapes in it yet. Select a shape on the ball, then tick “{current.name}” under{" "}
                  <strong>Your categories</strong>.
                </p>
              )}
        </>
      )}

      {ready && !found && !current && (
        <>
          {recent.length > 0 && (
            <section>
              <h3 className="be-section-label">Recent</h3>
              {g(recent)}
            </section>
          )}
          {categories.map((c) => (
            <section key={c.id}>
              <h3 className="be-section-label">{c.name}</h3>
              {c.shapes.length > 0 ? g(c.shapes) : <p className="be-meta">Empty</p>}
            </section>
          ))}
        </>
      )}

      <p className="be-panel-note">
        {embedded ? (
          "Tap a shape to add it. Drag a shape on the ball to move it; its corners resize and the dot above rotates. Pinch to zoom, two fingers to pan."
        ) : (
          <>
            Click a shape to add it in the middle of the ball, or press <kbd>Q</kbd> to find one by name.
          </>
        )}
      </p>
    </aside>
  );
});
