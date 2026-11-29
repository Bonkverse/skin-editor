// src/hooks/useCanvasCameraControls.js
//
// Handles zoom + pan via:
//   - Scroll wheel → zoom centered on cursor
//   - Middle mouse drag → pan
//   - Space + left drag → pan
//   - Two fingers (touch) → pinch to zoom and pan together
//
// Empty-left-drag panning is handled by useCanvasInteraction,
// which calls canvas._startPan(e) when it hits empty space and
// the cursor is in grab mode (space held).
// This avoids any race condition between two mousedown listeners.

import { useEffect, useRef } from "react";

export function useCanvasCameraControls(canvasRef, camera) {
  const setCameraRef = useRef(camera.setCamera);
  const cameraRef = camera.cameraRef;
  const spaceHeldRef = useRef(false);

  // Expose spaceHeldRef on the canvas element so useCanvasInteraction
  // can read it synchronously without any shared React state.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) canvas._spaceHeld = spaceHeldRef;
  });

  // ── Space key ─────────────────────────────────────────────────
  useEffect(() => {
    function onKeyDown(e) {
      if (e.code !== "Space") return;
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.isContentEditable
      ) return;
      e.preventDefault();
      if (spaceHeldRef.current) return;
      spaceHeldRef.current = true;
      const canvas = canvasRef.current;
      if (canvas) canvas.style.cursor = "grab";
    }
    function onKeyUp(e) {
      if (e.code !== "Space") return;
      spaceHeldRef.current = false;
      const canvas = canvasRef.current;
      if (canvas && !canvas._isPanning) canvas.style.cursor = "";
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // ── Core pan function — also exposed as canvas._startPan ────
    function startPan(e) {
      const startCamX = cameraRef.current.x;
      const startCamY = cameraRef.current.y;
      const startMouseX = e.clientX;
      const startMouseY = e.clientY;
      canvas._isPanning = true;
      canvas.style.cursor = "grabbing";

      function onMove(ev) {
        const dx = ev.clientX - startMouseX;
        const dy = ev.clientY - startMouseY;
        setCameraRef.current((prev) => ({
          ...prev,
          x: startCamX + dx,
          y: startCamY + dy,
        }));
      }
      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
        canvas._isPanning = false;
        canvas.style.cursor = spaceHeldRef.current ? "grab" : "";
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    }

    // Expose so useCanvasInteraction can trigger pan on empty-drag
    canvas._startPan = startPan;

    // ── Zoom ──────────────────────────────────────────────────────
    function onWheel(e) {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left - rect.width / 2;
      const mouseY = e.clientY - rect.top - rect.height / 2;
      const zoomFactor = 1 - e.deltaY * 0.001;
      setCameraRef.current((prev) => {
        const newZoom = Math.max(prev.zoom * zoomFactor, 0.001); // no upper limit
        const ratio = newZoom / prev.zoom;
        return {
          zoom: newZoom,
          x: mouseX - ratio * (mouseX - prev.x),
          y: mouseY - ratio * (mouseY - prev.y),
        };
      });
    }

    // ── mousedown: ONLY middle mouse and Space+left ───────────────
    // Empty-left-drag is routed through useCanvasInteraction → canvas._startPan()
    function onMouseDown(e) {
      const isMiddle = e.button === 1;
      const isSpaceLeft = e.button === 0 && spaceHeldRef.current;
      if (!isMiddle && !isSpaceLeft) return;
      e.preventDefault();
      startPan(e);
    }

    function onAuxClick(e) {
      if (e.button === 1) e.preventDefault();
    }

    // ── Two fingers: pinch to zoom, move to pan ───────────────────
    // Registered in the capture phase so it runs before
    // useCanvasInteraction's pointerdown: when the second finger lands,
    // canvas._gesture is already set and that hook leaves it alone.
    const touches = new Map(); // pointerId → { x, y }
    let pinch = null; // { dist, mid, cam } at the start of the pinch

    function pair() {
      const [a, b] = [...touches.values()];
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      return {
        dist: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1),
        // Relative to the canvas centre, the camera's origin.
        mid: { x: (a.x + b.x) / 2 - cx, y: (a.y + b.y) / 2 - cy },
      };
    }

    function onTouchDown(e) {
      if (e.pointerType !== "touch") return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        canvas._gesture = true;
        canvas._gestureUsed = true;
        canvas._rubberBand = null; // a box-select the first finger started
        canvas._rubberBandHits = new Set();
        pinch = { ...pair(), cam: { ...cameraRef.current } };
      }
    }

    function onTouchMove(e) {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinch || touches.size < 2) return;
      const now = pair();
      const { cam } = pinch;
      const zoom = Math.max(cam.zoom * (now.dist / pinch.dist), 0.001);
      // The world point under the fingers' midpoint stays under it.
      const wx = (pinch.mid.x - cam.x) / cam.zoom;
      const wy = (pinch.mid.y - cam.y) / cam.zoom;
      setCameraRef.current({ zoom, x: now.mid.x - wx * zoom, y: now.mid.y - wy * zoom });
    }

    function onTouchUp(e) {
      if (!touches.delete(e.pointerId)) return;
      if (touches.size < 2) pinch = null;
      // Stay in gesture mode until every finger is up, so lifting one
      // finger doesn't turn the other into a shape drag.
      if (touches.size === 0) canvas._gesture = false;
    }

    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("pointerdown", onMouseDown);
    canvas.addEventListener("auxclick", onAuxClick);
    canvas.addEventListener("pointerdown", onTouchDown, { capture: true });
    window.addEventListener("pointermove", onTouchMove);
    window.addEventListener("pointerup", onTouchUp);
    window.addEventListener("pointercancel", onTouchUp);

    return () => {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onMouseDown);
      canvas.removeEventListener("auxclick", onAuxClick);
      canvas.removeEventListener("pointerdown", onTouchDown, { capture: true });
      window.removeEventListener("pointermove", onTouchMove);
      window.removeEventListener("pointerup", onTouchUp);
      window.removeEventListener("pointercancel", onTouchUp);
      delete canvas._startPan;
      delete canvas._spaceHeld;
    };
  }, []);
}