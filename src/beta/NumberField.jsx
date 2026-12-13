import { useState } from "react";
import { toast } from "../utils/toast";

/**
 * A number typed in bonk units; applied on Enter or when focus leaves.
 * Something that isn't a number is never dropped silently
 * (claude/editor-feedback-principles.md): Enter keeps the text and marks the
 * field (with a shake) so it can be fixed; leaving the field puts the old
 * value back and says so. Esc puts the old value back.
 */
export default function NumberField({ label, value, onCommit }) {
  const [draft, setDraft] = useState(null);
  const [bad, setBad] = useState(0); // bumps to replay the shake

  function valid(text) {
    const n = Number(text);
    return text.trim() !== "" && Number.isFinite(n) ? n : null;
  }

  function commit(leaving) {
    if (draft === null) return;
    const n = valid(draft);
    if (n !== null) {
      onCommit(n);
      setDraft(null);
      setBad(0);
      return;
    }
    if (leaving) {
      toast(`“${draft.trim() || "empty"}” isn't a number, so ${label} stayed ${value}`, { type: "warn", duration: 3000 });
      setDraft(null);
      setBad(0);
    } else setBad((b) => b + 1);
  }

  const invalid = bad > 0 && draft !== null;
  return (
    <label className="be-field">
      <span>{label}</span>
      <input
        // Two identical shakes, alternated, so each bad Enter replays it.
        className={`bv-input ${invalid ? `be-field__input--bad be-shake-${bad % 2}` : ""}`}
        inputMode="decimal"
        aria-invalid={invalid || undefined}
        title={invalid ? "Type a number, like 2.5 (Esc puts the old value back)" : undefined}
        value={draft ?? String(value)}
        onChange={(e) => {
          setDraft(e.target.value);
          if (bad && valid(e.target.value) !== null) setBad(0);
        }}
        onBlur={() => commit(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(false);
          if (e.key === "Escape") {
            setDraft(null);
            setBad(0);
          }
        }}
      />
      {invalid && (
        <span className="be-field__hint" role="alert">
          Type a number
        </span>
      )}
    </label>
  );
}
