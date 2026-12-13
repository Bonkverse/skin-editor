// Toasts from src/utils/toast (the engine and canvas hooks raise them too),
// drawn with Bonkverse/ui's .bv-toast. One live region announces them.
// A toast can carry one action (Undo, Name it…); it leaves with a short
// fade so the change is seen, not just a jump.
import { useEffect, useState } from "react";
import { subscribeToasts } from "../utils/toast";

const KIND = { success: "bv-toast--success", error: "bv-toast--error" };
const LEAVE_MS = 160;

export default function Toasts() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const leave = (id) => {
      setToasts((prev) => prev.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
      setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), LEAVE_MS);
    };
    return subscribeToasts((t) => {
      setToasts((prev) => [{ ...t, leave: () => leave(t.id) }, ...prev].slice(0, 4));
      setTimeout(() => leave(t.id), t.duration);
    });
  }, []);

  return (
    <div className="bv-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`bv-toast ${KIND[t.type] ?? ""} ${t.leaving ? "be-toast--leaving" : ""}`}>
          <span>{t.message}</span>
          {t.action && (
            <button
              className="be-toast__action"
              type="button"
              onClick={() => {
                t.action.run();
                t.leave();
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
