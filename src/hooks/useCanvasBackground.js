// src/hooks/useCanvasBackground.js
// The editor canvas's background color. A per-browser viewing preference:
// it never touches the skin itself (base color, SVG, PNG or skin code).
// The beta editor uses the same setting (owner, 2026-12-13: shared, per
// browser), so a colour picked in one editor shows in both.
import { useCallback, useState } from "react";

export const DEFAULT_CANVAS_BG = "#0d141c";

// Quick choices, shared by both editors' pickers. The first is the default:
// the current editor's dark canvas, and the theme's own colour in the beta.
export const CANVAS_PRESETS = [
  { name: "Dark (default)", hex: DEFAULT_CANVAS_BG },
  { name: "Slate", hex: "#2a3542" },
  { name: "Gray", hex: "#6b7480" },
  { name: "Light", hex: "#c9d1d9" },
  { name: "White", hex: "#ffffff" },
];

const STORAGE_KEY = "bv-editor-canvas-bg";
const HEX_RE = /^#[0-9a-f]{6}$/i;

function readSaved() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved && HEX_RE.test(saved) ? saved.toLowerCase() : DEFAULT_CANVAS_BG;
  } catch {
    return DEFAULT_CANVAS_BG; // storage blocked (private window, etc.)
  }
}

function save(hex) {
  try {
    if (hex === DEFAULT_CANVAS_BG) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, hex);
  } catch {
    // Not saved, but the color still applies for this session.
  }
}

export function useCanvasBackground() {
  const [canvasBg, setCanvasBgState] = useState(readSaved);

  const setCanvasBg = useCallback((hex) => {
    if (!HEX_RE.test(hex ?? "")) return;
    const norm = hex.toLowerCase();
    setCanvasBgState(norm);
    save(norm);
  }, []);

  const resetCanvasBg = useCallback(() => setCanvasBg(DEFAULT_CANVAS_BG), [setCanvasBg]);

  return { canvasBg, setCanvasBg, resetCanvasBg, isDefault: canvasBg === DEFAULT_CANVAS_BG };
}
