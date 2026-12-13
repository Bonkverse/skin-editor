// The beta's first-visit tour (Tour.jsx): its steps, whether it's been
// taken, and where its card goes.
import { keyFor, modFor } from "../keymap.js";

const KEY = "bv-editor-beta:tour";

export function readTourDone() {
  try {
    return localStorage.getItem(KEY) === "done";
  } catch {
    return false;
  }
}

export function writeTourDone() {
  try {
    localStorage.setItem(KEY, "done");
  } catch {
    /* lasts this visit only */
  }
}

/** The steps, with this person's keys. `at` is tried in order. */
export function tourSteps() {
  const q = keyFor("quickAdd");
  const snap = modFor("snapRotate");
  const help = keyFor("help");
  return [
    {
      at: [".be-shelf:not(.be-shelf--closed)", ".be-sheet__tabs"],
      title: "Add shapes",
      text: `Click a shape to put it in the middle of the ball.${q ? ` Or press ${q} to find one by name.` : ""}`,
      phoneText: "Tap a shape to put it in the middle of the ball, or search for one by name.",
    },
    {
      at: [".be-stage__canvas"],
      title: "Shape it on the ball",
      text: `Drag a shape to move it. Its corners resize it and the dot above rotates it${snap ? ` (hold ${snap} for 15° steps)` : ""}. Space+drag pans; the mouse wheel zooms.`,
      phoneText: "Drag a shape to move it. Its corners resize it and the dot above rotates it. Pinch with two fingers to zoom and pan.",
    },
    {
      at: [".be-side:not(.be-side--closed)"],
      title: "Colour and layers",
      text: "The selected shape's colour, position and size are here. Layers below: drag to reorder, or hide and lock shapes. bonk.io shows up to 16.",
    },
    {
      at: ['[data-tour="wear"]', '[data-tour="share"]'],
      title: "Wear it",
      text: "Wear puts the skin on your bonk.io account. Copy code and Copy link share it. Your skin saves in this browser as you go.",
    },
    {
      at: ['[data-tour="help"]'],
      title: "Help is here",
      text: `${help ? `Press ${help} or click here` : "Click here"} for every shortcut and a few tips. You can take this tour again from there.`,
      phoneText: "Tap here for how everything works and a few tips. You can take this tour again from there.",
    },
  ];
}

export function findTarget(step) {
  for (const sel of step.at) {
    const el = document.querySelector(sel);
    if (el && el.getClientRects().length) return el;
  }
  return null;
}

export const CARD_W = 300;
const GAP = 12;

/** Where the card goes: beside the target if there's room, else below or above it. */
export function placeCard(r, card, view) {
  const clampX = (x) => Math.max(GAP, Math.min(x, view.w - card.w - GAP));
  const clampY = (y) => Math.max(GAP, Math.min(y, view.h - card.h - GAP));
  // Big targets (the canvas, with panels floating over its sides): centred
  // near its top.
  if (r.width > view.w * 0.5 && r.height > view.h * 0.5) return { left: clampX(r.left + (r.width - card.w) / 2), top: clampY(r.top + GAP * 4) };
  if (view.w - r.right >= card.w + GAP * 2) return { left: r.right + GAP, top: clampY(r.top) };
  if (r.left >= card.w + GAP * 2) return { left: r.left - card.w - GAP, top: clampY(r.top) };
  if (view.h - r.bottom >= card.h + GAP * 2) return { left: clampX(r.left), top: r.bottom + GAP };
  return { left: clampX(r.left), top: clampY(r.top - card.h - GAP) };
}
