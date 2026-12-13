// src/hooks/useCanvasRenderer.js
import { useEffect, useRef } from "react";
import { drawShape } from "../engine/canvas/drawShape";
import { drawSelectionOverlay, drawMultiSelectionOverlay, drawRubberBand, drawGuides, drawSeparateHandles, getHandleMode } from "../engine/canvas/drawSelectionOverlay";
import { singleHandles } from "../engine/canvas/handles";
import { imageBox } from "../engine/overlay";
import { svgCache } from "../engine/shapes/svgCache";
import { BALL_RADIUS_PX } from "../engine/bonk/constants";

const OV_HANDLE_RADIUS = 7;
const OV_BOX_COLOR = "rgba(255,255,255,0.6)";
const OV_HANDLE_FILL = "#ffffff";
const OV_HANDLE_STROKE = "#333";

// Teal tint drawn over shapes that are inside the live rubber-band rect
const HOVER_SELECT_COLOR = "rgba(0,255,204,0.18)";

export function useCanvasRenderer(canvasRef, shapes, camera, baseColor, overlay) {
  const shapesRef = useRef(shapes.shapes);
  const selectedRef = useRef(shapes.selectedIndices);
  const cameraRef = useRef(camera.camera);
  const baseColorRef = useRef(baseColor);
  const overlayRef = useRef(overlay.overlay);

  useEffect(() => { shapesRef.current = shapes.shapes; });
  useEffect(() => { selectedRef.current = shapes.selectedIndices; });
  useEffect(() => { cameraRef.current = camera.camera; });
  useEffect(() => { baseColorRef.current = baseColor; });
  useEffect(() => { overlayRef.current = overlay.overlay; });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    let rafId, running = true;

    function resizeCanvas() {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
    }
    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(canvas);

    function drawFrame() {
      if (!running) return;
      rafId = requestAnimationFrame(drawFrame);

      const cam = cameraRef.current;
      const allShapes = shapesRef.current;
      const selected = new Set(selectedRef.current);
      const selectedArr = selectedRef.current;
      const bc = baseColorRef.current;
      const ov = overlayRef.current;
      const dpr = window.devicePixelRatio;
      const W = canvas.width, H = canvas.height;

      // canvas._rubberBandHits is a Set<index> set by useCanvasInteraction
      // containing shapes currently inside the live drag rect
      const rubberBandHits = canvas._rubberBandHits ?? new Set();

      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.translate(W / (2 * dpr) + cam.x, H / (2 * dpr) + cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      // ── Ball ──────────────────────────────────────────────────
      ctx.beginPath();
      ctx.arc(0, 0, BALL_RADIUS_PX + 2, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 4 / cam.zoom; ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, BALL_RADIUS_PX, 0, Math.PI * 2);
      ctx.fillStyle = bc; ctx.fill();
      ctx.strokeStyle = "#333"; ctx.lineWidth = 3 / cam.zoom; ctx.stroke();

      const separateMode = getHandleMode() === "separate";
      const editingImage = canvas._overlayMode ?? false;
      const hasImage = ov.src && ov.visible && ov._img;
      // Beta: the reference image sits behind or in front of the shapes;
      // clipped to the ball unless it's being edited.
      function drawRefImage() {
        const box = imageBox(ov._img.naturalWidth || ov._img.width, ov._img.naturalHeight || ov._img.height, BALL_RADIUS_PX);
        const w = box.w * ov.scale, h = box.h * ov.scale;
        ctx.save();
        if (!editingImage) { ctx.beginPath(); ctx.arc(0, 0, BALL_RADIUS_PX, 0, Math.PI * 2); ctx.clip(); }
        ctx.translate(ov.x, ov.y);
        ctx.rotate(ov.angle);
        ctx.globalAlpha = ov.opacity;
        ctx.drawImage(ov._img, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
      if (separateMode && hasImage && ov.behind) drawRefImage();

      if (separateMode) {
        // Beta: every shape at its real depth, so moving a selected shape
        // backward shows it going under the others. The part of a selected
        // shape outside the ball is drawn faintly, to show it hangs over.
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, BALL_RADIUS_PX, 0, Math.PI * 2); ctx.clip();
        // See-through selection (Karol #15, Zorro): canvas._ghost =
        // { when: "off" | "moving" | "selected", opacity }.
        const ghost = canvas._ghost;
        const seeThrough = ghost && selected.size > 0 && (ghost.when === "selected" || (ghost.when === "moving" && canvas._moving));
        for (let i = 0; i < allShapes.length; i++) {
          if (seeThrough && selected.has(i)) {
            ctx.globalAlpha = ghost.opacity;
            drawShape(ctx, allShapes[i], svgCache);
            ctx.globalAlpha = 1;
          } else drawShape(ctx, allShapes[i], svgCache);
        }
        ctx.restore();
        if (selected.size > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(-1e6, -1e6, 2e6, 2e6);
          ctx.arc(0, 0, BALL_RADIUS_PX, 0, Math.PI * 2);
          ctx.clip("evenodd"); // everything except the ball
          ctx.globalAlpha = 0.35;
          for (const i of selected) drawShape(ctx, allShapes[i], svgCache);
          ctx.restore();
        }
      } else {
        // ── Non-selected shapes — clipped ─────────────────────────
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, BALL_RADIUS_PX, 0, Math.PI * 2); ctx.clip();
        for (let i = 0; i < allShapes.length; i++) {
          if (!selected.has(i)) drawShape(ctx, allShapes[i], svgCache);
        }
        ctx.restore();

        // ── Selected shapes — unclipped ───────────────────────────
        for (const i of selected) drawShape(ctx, allShapes[i], svgCache);
      }

      // ── Rubber-band hover highlights ──────────────────────────
      // Draw a teal tint over shapes whose CENTER is inside the drag rect.
      // Uses the shape's AABB in world space for the highlight rect.
      if (rubberBandHits.size > 0) {
        ctx.save();
        for (const i of rubberBandHits) {
          const s = allShapes[i];
          if (!s) continue;
          const meta = svgCache.get(s.id);
          if (!meta) continue;
          const { w, h } = meta;
          const hw = (w / 2) * s.scale;
          const hh = (h / 2) * s.scale;

          // Draw highlight as a rotated rect matching the shape's bounding box
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.angle);
          ctx.fillStyle = HOVER_SELECT_COLOR;
          ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
          // Teal border
          ctx.strokeStyle = "rgba(0,255,204,0.6)";
          ctx.lineWidth = 1.5 / cam.zoom;
          ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
          ctx.restore();
        }
        ctx.restore();
      }

      if (separateMode && hasImage && !ov.behind) drawRefImage();
      if (separateMode && hasImage && editingImage) {
        const box = imageBox(ov._img.naturalWidth || ov._img.width, ov._img.naturalHeight || ov._img.height, BALL_RADIUS_PX);
        const hs = singleHandles(ov, box, cam.zoom);
        ctx.save();
        ctx.beginPath();
        hs.corners.forEach((c, k) => (k ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y)));
        ctx.closePath();
        ctx.setLineDash([6 / cam.zoom, 4 / cam.zoom]);
        ctx.strokeStyle = OV_BOX_COLOR; ctx.lineWidth = 1.5 / cam.zoom; ctx.stroke();
        ctx.restore();
        drawSeparateHandles(ctx, hs, cam.zoom);
      }

      // ── Selection overlays ────────────────────────────────────
      if (selected.size === 1) {
        const idx = [...selected][0];
        const s = allShapes[idx];
        if (s && !s.locked) drawSelectionOverlay(ctx, s, svgCache, cam.zoom);
      } else if (selected.size > 1) {
        drawMultiSelectionOverlay(ctx, allShapes, selectedArr, svgCache, cam.zoom);
      }

      // ── Overlay image — drawn ON TOP of shapes ───────────────
      // Always above shapes so it works as a tracing guide.
      // Clipped to ball when not in overlay mode (edit mode shows full image).
      if (!separateMode && ov.src && ov.visible && ov._img) {
        const imgW = ov._img.naturalWidth || ov._img.width || 512;
        const imgH = ov._img.naturalHeight || ov._img.height || 512;
        const fitScale = (BALL_RADIUS_PX * 2) / Math.max(imgW, imgH);
        const drawW = imgW * fitScale * ov.scale;
        const drawH = imgH * fitScale * ov.scale;
        const overlayMode = canvas._overlayMode ?? false;

        ctx.save();

        // Clip to ball when not actively editing
        if (!overlayMode) {
          ctx.beginPath();
          ctx.arc(0, 0, BALL_RADIUS_PX, 0, Math.PI * 2);
          ctx.clip();
        }

        ctx.translate(ov.x, ov.y);
        ctx.rotate(ov.angle);
        ctx.globalAlpha = ov.opacity;
        ctx.drawImage(ov._img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.globalAlpha = 1;

        // Box + handle only in overlay edit mode
        if (overlayMode) {
          const hw = drawW / 2, hh = drawH / 2;
          const sw = 1.5 / cam.zoom, hr = OV_HANDLE_RADIUS / cam.zoom;
          ctx.strokeStyle = OV_BOX_COLOR; ctx.lineWidth = sw;
          ctx.setLineDash([6 / cam.zoom, 4 / cam.zoom]);
          ctx.strokeRect(-hw, -hh, drawW, drawH);
          ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(hw, -hh, hr, 0, Math.PI * 2);
          ctx.fillStyle = OV_HANDLE_FILL; ctx.fill();
          ctx.strokeStyle = OV_HANDLE_STROKE; ctx.lineWidth = sw; ctx.stroke();
        }

        ctx.restore();
      }

      // ── Rubber-band rect ──────────────────────────────────────
      const rb = canvas._rubberBand;
      if (rb) drawRubberBand(ctx, rb.x1, rb.y1, rb.x2, rb.y2, cam.zoom);

      // ── Snap guides (set by useCanvasInteraction while a drag snaps) ──
      drawGuides(ctx, canvas._guides, cam.zoom);

      ctx.restore();
    }

    drawFrame();
    return () => { running = false; cancelAnimationFrame(rafId); ro.disconnect(); };
  }, [canvasRef]);
}