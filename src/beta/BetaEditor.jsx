// The RFC-0005 beta editor (phase 0.3): the Bonkverse/ui shell around the
// existing engine and canvas. Layout follows the design canvas ("Bonkverse
// skin editor layout (RFC-0005)"): shared header, toolbar, shape shelf on the
// left, canvas in the middle, inspector and layers on the right.
//
// What's deliberately missing until later phases: shape names and tags
// (phase 1), separate scale/rotate handles (phase 1), Wear/Publish in the
// beta itself (phase 2; for now they hand the skin to the current editor),
// drafts (0.4 browser autosave, then phase 2).
import { useCallback, useEffect, useRef, useState } from "react";
import { loadAllSvgs } from "../engine/shapes/loadAllSvgs.js";
import { svgCache } from "../engine/shapes/svgCache.js";
import { decodeSkinCode } from "../engine/bonk/decode/decodeSkinBrowser";
import { skinToEditor } from "../engine/bonk/convert.js";
import { validateSkin, BONK_MAX_LAYERS } from "../engine/bonk/validate.js";
import { warmRasterCache, getRasterized, clearRasterCache } from "../engine/canvas/rasterCache.js";
import { BALL_RADIUS_PX } from "../engine/bonk/constants.js";

import { useShapesEditor } from "../hooks/useShapesEditor";
import { useCamera } from "../hooks/useCamera";
import { useOverlay } from "../hooks/useOverlay";
import { useBonkSerializer } from "../hooks/useBonkSerializer";
import { useSkinName } from "../hooks/useSkinName";
import EditorCanvas from "../canvas/EditorCanvas";

import SiteHeader from "./SiteHeader.jsx";
import { useAccount } from "./useAccount.js";
import Toolbar from "./Toolbar.jsx";
import Shelf from "./Shelf.jsx";
import Inspector from "./Inspector.jsx";
import Layers from "./Layers.jsx";
import Toasts from "./Toasts.jsx";

const HINTS_KEY = "bv-editor-hints";

/** The camera that fits the whole ball in a w × h canvas with some room. */
function fitCamera(w, h) {
  const zoom = Math.max((Math.min(w, h) * 0.44) / BALL_RADIUS_PX, 0.05);
  return { x: 0, y: 0, zoom };
}

export default function BetaEditor() {
  const me = useAccount();
  const shapes = useShapesEditor();
  const camera = useCamera();
  const overlay = useOverlay();
  const skinName = useSkinName();
  const [baseColor, setBaseColor] = useState("#448aff"); // bonk.io's default
  const bonk = useBonkSerializer(shapes, baseColor, setBaseColor);

  const [svgsReady, setSvgsReady] = useState(false);
  const [shelfOpen, setShelfOpen] = useState(true);
  const [hints, setHints] = useState(() => {
    try {
      return localStorage.getItem(HINTS_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const stageRef = useRef(null);

  useEffect(() => {
    loadAllSvgs().then(() => setSvgsReady(true));
  }, []);

  function fit() {
    const el = stageRef.current;
    if (el) camera.setCamera(fitCamera(el.clientWidth, el.clientHeight));
  }

  // Fit once the canvas has a size, and open ?skin= codes (as the current
  // editor does, so Bonkverse's "Open in editor" links work here too).
  useEffect(() => {
    if (!svgsReady) return;
    const code = new URLSearchParams(location.search).get("skin");
    if (code) {
      try {
        const { baseColor: bc, shapes: loaded } = skinToEditor(decodeSkinCode(code));
        setBaseColor(bc);
        shapes.commitShapes(loaded);
        shapes.clearSelection();
        clearRasterCache();
        warmRasterCache(loaded, svgCache);
      } catch (err) {
        console.error("Couldn't open the skin in the link", err);
      }
    }
    requestAnimationFrame(fit);
    // Runs once, when the shapes have loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svgsReady]);

  // Rasterise each shape/colour the canvas needs.
  const rasterKey = shapes.shapes.map((s) => `${s.id}-${s.color}`).join(",");
  useEffect(() => {
    if (!svgsReady) return;
    for (const s of shapes.shapes) {
      const meta = svgCache.get(s.id);
      if (meta) getRasterized(s.id, s.color, meta);
    }
    // rasterKey stands for shapes.shapes' ids and colours.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rasterKey, svgsReady]);

  function toggleHints() {
    const next = !hints;
    setHints(next);
    try {
      localStorage.setItem(HINTS_KEY, next ? "on" : "off");
    } catch {
      // Private mode: the choice lasts this visit only.
    }
  }

  // Stable, so the memoised shelf doesn't redraw while shapes change.
  // addShape is read through a ref because useShapesEditor makes a new one
  // each render.
  const addShapeRef = useRef(shapes.addShape);
  addShapeRef.current = shapes.addShape;
  const addShape = useCallback((id) => {
    // In the middle, black, at the shape's own size, as the current editor.
    addShapeRef.current(id);
  }, []);

  const count = shapes.shapes.length;
  // bonk.io checks run shortly after the shapes stop changing, not on every
  // frame of a drag (as the current editor does).
  const [report, setReport] = useState(null);
  useEffect(() => {
    if (!svgsReady) return;
    const t = setTimeout(() => setReport(validateSkin(shapes.shapes, svgCache)), 150);
    return () => clearTimeout(t);
  }, [shapes.shapes, svgsReady]);
  const overLimit = count > BONK_MAX_LAYERS;

  return (
    <div className="be-app">
      <SiteHeader me={me} />
      <Toolbar shapes={shapes} bonk={bonk} skinName={skinName} report={report} />

      <div className="be-work">
        <Shelf open={shelfOpen} setOpen={setShelfOpen} ready={svgsReady} onAdd={addShape} />

        <main className="be-stage" aria-label="Canvas">
          <div className="be-stage__tools">
            <span className="be-chip-static" aria-label="Zoom">
              {Math.round(camera.camera.zoom * 100)}%
            </span>
            <button className="bv-btn be-btn--sm" type="button" onClick={fit}>
              Fit
            </button>
          </div>
          <div
            className={`be-count ${overLimit ? "be-count--over" : ""}`}
            role="status"
            title={
              overLimit
                ? `bonk.io shows other players only your base colour when a skin has more than ${BONK_MAX_LAYERS} shapes`
                : undefined
            }
          >
            <span className="be-count__dot" aria-hidden="true"></span>
            {count} / {BONK_MAX_LAYERS} layers · {overLimit ? "others see only the base colour" : "wearable"}
          </div>

          <div className="be-stage__canvas" ref={stageRef}>
            {!svgsReady && <div className="be-loading">Loading shapes…</div>}
            <EditorCanvas
              shapes={shapes}
              camera={camera}
              overlay={overlay}
              baseColor={baseColor}
              canvasBg="transparent"
              fill
            />
          </div>

          {hints && (
            <div className="be-hints">
              <span>
                <kbd>Drag</kbd> a shape to move it · the <kbd>corner handle</kbd> scales and rotates · drag empty space to{" "}
                <kbd>box-select</kbd> · <kbd>Space</kbd>+drag or middle mouse pans · scroll zooms
              </span>
              <button className="be-link-btn" type="button" onClick={toggleHints}>
                Hide hints
              </button>
            </div>
          )}
          {!hints && (
            <button className="be-link-btn be-hints-show" type="button" onClick={toggleHints}>
              Show hints
            </button>
          )}
        </main>

        <aside className="be-side" aria-label="Selected shape and layers">
          <Inspector shapes={shapes} baseColor={baseColor} setBaseColor={setBaseColor} />
          <Layers shapes={shapes} report={report} baseColor={baseColor} />
        </aside>
      </div>

      <Toasts />
    </div>
  );
}
