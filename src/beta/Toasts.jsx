// Toasts from src/utils/toast (the engine and canvas hooks raise them too),
// drawn with Bonkverse/ui's .bv-toast. One live region announces them.
import { useEffect, useState } from "react";
import { subscribeToasts } from "../utils/toast";

const KIND = { success: "bv-toast--success", error: "bv-toast--error" };

export default function Toasts() {
  const [toasts, setToasts] = useState([]);

  useEffect(
    () =>
      subscribeToasts((t) => {
        setToasts((prev) => [t, ...prev].slice(0, 4));
        setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== t.id)), t.duration);
      }),
    []
  );

  return (
    <div className="bv-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`bv-toast ${KIND[t.type] ?? ""}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}
