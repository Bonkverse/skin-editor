// How the beta's panels are laid out, remembered in this browser.
// - layout "floating" (default): the canvas fills the window and the panels
//   float over it as cards, like the current editor's spacious look
//   (feedback from Calibarn and others, 2026-11-29).
// - layout "docked": the panels sit beside the canvas.
// - shapes / side: whether the Shapes panel and the right-hand panel
//   (selected shape + layers) are open. \ hides or shows both.
const KEY = "bv-editor-beta:layout";
// - preview: the bonk.io preview card (P).
// - ghost / ghostOpacity: selected shapes drawn see-through "moving" (while
//   dragged), "selected" (always) or "off" (Karol #15, Zorro).
export const GHOST_WHEN = ["off", "moving", "selected"];
export const GHOST_OPACITIES = [0.25, 0.5, 0.75];
export const LAYOUT_DEFAULTS = { layout: "floating", shapes: true, side: true, preview: false, ghost: "moving", ghostOpacity: 0.5 };

export function parseLayout(raw) {
  const out = { ...LAYOUT_DEFAULTS };
  if (!raw || typeof raw !== "object") return out;
  if (raw.layout === "floating" || raw.layout === "docked") out.layout = raw.layout;
  if (typeof raw.shapes === "boolean") out.shapes = raw.shapes;
  if (typeof raw.side === "boolean") out.side = raw.side;
  if (typeof raw.preview === "boolean") out.preview = raw.preview;
  if (GHOST_WHEN.includes(raw.ghost)) out.ghost = raw.ghost;
  if (GHOST_OPACITIES.includes(raw.ghostOpacity)) out.ghostOpacity = raw.ghostOpacity;
  return out;
}

export function readLayout() {
  try {
    return parseLayout(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return { ...LAYOUT_DEFAULTS };
  }
}

export function writeLayout(v) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* lasts this visit only */
  }
}

/** \ : any panel open → hide both; none open → show both. */
export function togglePanels(v) {
  const anyOpen = v.shapes || v.side;
  return { ...v, shapes: !anyOpen, side: !anyOpen };
}

// Floating panel widths (px) and the gap around them; the canvas fits the
// ball into the space between open panels.
export const SHELF_W = 272;
export const SIDE_W = 316;
export const GAP = 12;

/** Left and right space the open floating panels cover, in screen px. */
export function panelInsets(v) {
  if (v.layout !== "floating") return { left: 0, right: 0 };
  return { left: v.shapes ? SHELF_W + GAP : 0, right: v.side ? SIDE_W + GAP : 0 };
}
