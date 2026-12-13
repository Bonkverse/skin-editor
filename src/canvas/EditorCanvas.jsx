// src/canvas/EditorCanvas.jsx

import { useEffect, useRef } from "react";
import { setHandleMode } from "../engine/canvas/drawSelectionOverlay";
import { useCanvasRenderer } from "../hooks/useCanvasRenderer";
import { useCanvasInteraction } from "../hooks/useCanvasInteraction";
import { useCanvasCameraControls } from "../hooks/useCanvasCameraControls";

// fill: size to the parent instead of the window (the beta's canvas sits
// between side panels).
// handles: "combined" (one handle scales and rotates; the current editor) or
// "separate" (corner handles scale, a handle above rotates, snapping; the beta).
export default function EditorCanvas({ shapes, camera, overlay, baseColor, canvasBg, onActivateOverlay, fill = false, handles = "combined", ghost = null }) {
  const canvasRef = useRef(null);
  useEffect(() => setHandleMode(handles), [handles]);
  // Beta: how the selection is drawn see-through (useCanvasRenderer).
  useEffect(() => {
    if (canvasRef.current) canvasRef.current._ghost = ghost;
  }, [ghost]);
  // The renderer reads whether the image is being edited from the canvas.
  useEffect(() => {
    if (canvasRef.current) canvasRef.current._overlayMode = overlay.overlayMode;
  }, [overlay.overlayMode]);

  useCanvasRenderer(canvasRef, shapes, camera, baseColor, overlay);
  useCanvasInteraction(canvasRef, shapes, camera, overlay);
  useCanvasCameraControls(canvasRef, camera);

  function onDragOver(e) { e.preventDefault(); }

  function onDrop(e) {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (!file || !file.type.startsWith("image/")) return;
    // The beta's reference image takes the file (and keeps it in the browser).
    if (overlay.addFile) { overlay.addFile(file); return; }
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // setImage handles color sampling + sets overlayMode=true
      overlay.setImage(src, img);
      // Switch panel to overlay tab
      if (onActivateOverlay) onActivateOverlay();
    };
    img.src = src;
  }

  return (
    <canvas
      ref={canvasRef}
      className="editor-canvas"
      style={{ width: fill ? "100%" : "100vw", height: fill ? "100%" : "100vh", display: "block", cursor: "default", background: canvasBg, touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}
      onDragOver={onDragOver}
      onDrop={onDrop}
    />
  );
}
