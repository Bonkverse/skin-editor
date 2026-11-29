// The pieces of "Mine" (RFC-0005 1B): naming a new category, renaming or
// deleting one, and the inspector section where a person gives the selected
// shape their own name and tags and puts it in their categories.
import { memo, useState } from "react";
import { shapeName, shapeTags } from "../engine/shapes/catalog.js";
import {
  LIMITS,
  addCategory,
  deleteCategory,
  renameCategory,
  setName,
  setTags,
  toggleInCategory,
} from "./personal.js";

/** An inline "name it, Enter" field; Escape or an empty name cancels. */
export function NameField({ label, initial = "", onDone, onCancel, submit = "Add" }) {
  const [value, setValue] = useState(initial);
  function done() {
    const v = value.trim();
    if (v) onDone(v);
    else onCancel();
  }
  return (
    <form
      className="be-inline-form"
      onSubmit={(e) => {
        e.preventDefault();
        done();
      }}
    >
      <label className="be-inline-form__field">
        <span className="bv-visually-hidden">{label}</span>
        <input
          className="bv-input"
          placeholder={label}
          value={value}
          maxLength={LIMITS.categoryName}
          autoFocus // the person just asked to type here
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
        />
      </label>
      <button className="bv-btn be-btn--sm" type="submit">
        {submit}
      </button>
      <button className="be-link-btn" type="button" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}

/** "New category" that turns into a name field. onCreated gets the new id. */
export function NewCategory({ update, shapes = [], onCreated, label = "New category" }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button className="be-chip be-chip--add" type="button" onClick={() => setOpen(true)}>
        + {label}
      </button>
    );
  }
  return (
    <NameField
      label="Category name"
      onCancel={() => setOpen(false)}
      onDone={(name) => {
        let created = null;
        update((p) => {
          const [next, id] = addCategory(p, name, shapes);
          created = id;
          return next;
        });
        setOpen(false);
        onCreated?.(created);
      }}
    />
  );
}

/** Rename / delete for the category chosen in Mine. */
export function CategoryActions({ category, update, onDeleted }) {
  const [mode, setMode] = useState(null); // null | "rename" | "delete"
  if (mode === "rename") {
    return (
      <NameField
        label="Category name"
        initial={category.name}
        submit="Rename"
        onCancel={() => setMode(null)}
        onDone={(name) => {
          update((p) => renameCategory(p, category.id, name));
          setMode(null);
        }}
      />
    );
  }
  if (mode === "delete") {
    return (
      <div className="be-confirm" role="alert">
        <span>
          Delete “{category.name}”? Its shapes stay in the other sets and in your skin.
        </span>
        <button
          className="bv-btn bv-btn--danger-outline be-btn--sm"
          type="button"
          onClick={() => {
            update((p) => deleteCategory(p, category.id));
            onDeleted();
          }}
        >
          Delete
        </button>
        <button className="be-link-btn" type="button" onClick={() => setMode(null)}>
          Keep it
        </button>
      </div>
    );
  }
  return (
    <div className="be-row">
      <button className="be-link-btn" type="button" onClick={() => setMode("rename")}>
        Rename
      </button>
      <button className="be-link-btn" type="button" onClick={() => setMode("delete")}>
        Delete
      </button>
    </div>
  );
}

/** Typed text applied on Enter or when focus leaves. */
function CommitInput({ label, value, placeholder, onCommit, maxLength }) {
  const [draft, setDraft] = useState(null);
  function commit() {
    if (draft !== null) onCommit(draft);
    setDraft(null);
  }
  return (
    <label className="be-field">
      <span>{label}</span>
      <input
        className="bv-input"
        value={draft ?? value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(null);
        }}
      />
    </label>
  );
}

/** Inspector section: the selected shape's name, tags and categories, for this person. */
export const ShapeNotes = memo(function ShapeNotes({ id, personal, update }) {
  const mine = personal.categories;
  return (
    <details className="be-notes">
      <summary>Your name, tags and categories</summary>
      <div className="be-notes__body">
        <CommitInput
          label="Your name for it"
          value={personal.names[id] ?? ""}
          placeholder={shapeName(id)}
          maxLength={LIMITS.name}
          onCommit={(v) => update((p) => setName(p, id, v))}
        />
        <CommitInput
          label="Your tags, separated by commas"
          value={(personal.tags[id] ?? []).join(", ")}
          placeholder="e.g. cheek, blush"
          onCommit={(v) => update((p) => setTags(p, id, v))}
        />
        <p className="be-meta">Bonkverse tags: {shapeTags(id).join(", ")}</p>
        <div className="be-field">
          <span>Your categories</span>
          <div className="be-chips">
            {mine.map((c) => (
              <button
                key={c.id}
                type="button"
                className="be-chip"
                aria-pressed={c.shapes.includes(id)}
                onClick={() => update((p) => toggleInCategory(p, c.id, id))}
              >
                {c.shapes.includes(id) ? "✓ " : ""}
                {c.name}
              </button>
            ))}
            <NewCategory update={update} shapes={[id]} label={mine.length ? "New" : "New category"} />
          </div>
        </div>
        <p className="be-meta">Only you see these, in this browser. Search and quick add use them.</p>
      </div>
    </details>
  );
});
