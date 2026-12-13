// A short, skippable tour on someone's first visit to the beta (RFC-0005
// 1G). Each step points at a part of the page; steps whose part isn't on
// screen (phone layout, hidden panels) are left out. It can be replayed from
// Help.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CARD_W, findTarget, placeCard, tourSteps, writeTourDone } from "./tourSteps.js";

export default function Tour({ onClose, phone = false }) {
  const [steps] = useState(() => tourSteps().filter((s) => findTarget(s)));
  const [i, setI] = useState(0);
  const [box, setBox] = useState(null);
  const card = useRef(null);
  const step = steps[i];

  function finish() {
    writeTourDone();
    onClose();
  }
  const live = useRef({});
  live.current = { i, n: steps.length, finish, setI };

  // Measure the target and place the card; again on resize.
  useLayoutEffect(() => {
    if (!step) return;
    function measure() {
      const el = findTarget(step);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const c = card.current?.getBoundingClientRect() ?? { width: CARD_W, height: 160 };
      const view = { w: window.innerWidth, h: window.innerHeight };
      setBox({ ring: { left: r.left - 4, top: r.top - 4, width: r.width + 8, height: r.height + 8 }, card: placeCard(r, { w: c.width, h: c.height }, view) });
    }
    measure();
    const again = requestAnimationFrame(measure); // once the card has its real height
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(again);
      window.removeEventListener("resize", measure);
    };
  }, [step]);

  useEffect(() => card.current?.querySelector(".bv-btn--primary")?.focus(), [i]);

  // Esc skips, arrows step. Other keys still reach the editor.
  useEffect(() => {
    function onKey(e) {
      const { i: at, n, finish: done, setI: go } = live.current;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        done();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (at < n - 1) go(at + 1);
        else done();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (at > 0) go(at - 1);
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  if (!step) return null;
  const last = i === steps.length - 1;
  return (
    <div className="be-tour" role="presentation">
      {box && <div className="be-tour__ring" style={box.ring} aria-hidden="true" />}
      <section
        ref={card}
        className="be-tour__card"
        role="dialog"
        aria-labelledby="be-tour-title"
        aria-describedby="be-tour-text"
        style={box ? box.card : { visibility: "hidden" }}
      >
        <p className="be-tour__count">
          {i + 1} of {steps.length}
        </p>
        <h2 id="be-tour-title" className="be-panel-title">
          {step.title}
        </h2>
        <p id="be-tour-text" className="be-tour__text">
          {phone && step.phoneText ? step.phoneText : step.text}
        </p>
        <div className="be-row be-tour__actions">
          <button className="be-link-btn" type="button" onClick={finish}>
            {last ? "Close" : "Skip tour"}
          </button>
          <span className="be-tour__nav">
            {i > 0 && (
              <button className="bv-btn be-btn--sm" type="button" onClick={() => setI(i - 1)}>
                Back
              </button>
            )}
            <button className="bv-btn bv-btn--primary be-btn--sm" type="button" onClick={() => (last ? finish() : setI(i + 1))}>
              {last ? "Done" : "Next"}
            </button>
          </span>
        </div>
      </section>
    </div>
  );
}
