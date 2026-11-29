// Quick add: press Q, type part of a name, tag or number, Enter adds the
// top match in the middle of the ball. Arrow keys pick another match.
import { useEffect, useMemo, useRef, useState } from "react";
import { displayName } from "./personal.js";
import ShapeThumbnail from "../components/ShapeThumbnail";
import { searchShapes } from "./shapeSearch.js";

const SHOWN = 8;

export default function QuickAdd({ onAdd, onClose, recent, personal }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef(null);
  const matches = useMemo(() => {
    const q = query.trim();
    return (q ? searchShapes(q, personal) : recent.length ? recent : searchShapes("")).slice(0, SHOWN);
  }, [query, recent, personal]);

  useEffect(() => input.current?.focus(), []);

  function add(id) {
    onAdd(id);
    onClose();
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && matches[active]) {
      e.preventDefault();
      add(matches[active]);
    }
  }

  return (
    <div className="be-quick" role="dialog" aria-label="Quick add a shape" onKeyDown={onKeyDown}>
      <div className="be-quick__backdrop" onPointerDown={onClose} aria-hidden="true" />
      <div className="be-quick__box">
        <input
          ref={input}
          className="bv-input be-quick__input"
          placeholder="Add a shape: smile, eye, fire, 14…"
          value={query}
          role="combobox"
          aria-expanded="true"
          aria-controls="be-quick-list"
          aria-activedescendant={matches[active] ? `be-quick-${matches[active]}` : undefined}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
        />
        {!query.trim() && recent.length > 0 && <div className="be-section-label be-quick__label">Recent</div>}
        <ul className="be-quick__list" id="be-quick-list" role="listbox">
          {matches.map((id, i) => (
            <li
              key={id}
              id={`be-quick-${id}`}
              role="option"
              aria-selected={i === active}
              className="be-quick__item"
              onPointerEnter={() => setActive(i)}
              onClick={() => add(id)}
            >
              <span className="be-thumb be-thumb--sm">
                <ShapeThumbnail id={id} size={20} color="currentColor" />
              </span>
              <span className="be-layer__name">{displayName(id, personal)}</span>
              <span className="be-muted">{id}</span>
            </li>
          ))}
          {matches.length === 0 && <li className="be-quick__empty">No shapes match “{query}”</li>}
        </ul>
        <div className="be-quick__foot">
          <kbd>Enter</kbd> adds · <kbd>↑</kbd> <kbd>↓</kbd> choose · <kbd>Esc</kbd> closes
        </div>
      </div>
    </div>
  );
}
