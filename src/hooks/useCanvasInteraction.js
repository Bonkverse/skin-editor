// src/hooks/useCanvasInteraction.js
// Empty-space left drag:
//   - If Space is held (canvas._spaceHeld.current === true) → call canvas._startPan(e)
//   - Otherwise → rubber-band box select
// This is the single decision point. The camera hook no longer tries to
// detect empty-canvas clicks at all — it only handles middle mouse and Space+left.

import { useEffect, useRef } from "react";
import { screenToWorld } from "../engine/canvas/screenToWorld";
import { hitTestShapes } from "../engine/canvas/hitTest";
import {
  isOnHandle, isOnBox,
  getMultiSelectBounds, isOnMultiHandle, isInMultiBox,
  setHandleHitScale, getHandleHitScale, getHandleMode,
} from "../engine/canvas/drawSelectionOverlay";
import {
  singleHandles, groupHandles, hitHandle, snapAngle, scaleFromCorner,
  snapPoint, snapTargets, SNAP_PX,
} from "../engine/canvas/handles";
import { imageBox } from "../engine/overlay";
import { svgCache } from "../engine/shapes/svgCache";
import { BALL_RADIUS_PX } from "../engine/bonk/constants";
import { toast } from "../utils/toast";
import { matchAction, held, constrainMove } from "../keymap";

export function useCanvasInteraction(canvasRef, shapes, camera, overlay) {
  const shapesRef = useRef(shapes.shapes);
  const selectedRef = useRef(shapes.selectedIndices);
  const cameraRef = camera.cameraRef;
  const overlayRef = useRef(overlay.overlay);
  const overlayModeRef = useRef(overlay.overlayMode);
  const setOverlayRef = useRef(overlay.setOverlay);
  const toggleOverlayModeRef = useRef(overlay.toggleOverlayMode);
  const setShowOverlayPanelRef = useRef(overlay.setShowOverlayPanel);
  // The beta's reference image adds commit/undo/redo/stopEditing.
  const imageApiRef = useRef(overlay);
  useEffect(() => { imageApiRef.current = overlay; });

  useEffect(() => { shapesRef.current = shapes.shapes; });
  useEffect(() => { selectedRef.current = shapes.selectedIndices; });
  useEffect(() => { overlayRef.current = overlay.overlay; });
  useEffect(() => { overlayModeRef.current = overlay.overlayMode; });
  useEffect(() => { setOverlayRef.current = overlay.setOverlay; });
  useEffect(() => { toggleOverlayModeRef.current = overlay.toggleOverlayMode; });
  useEffect(() => { setShowOverlayPanelRef.current = overlay.setShowOverlayPanel; });

  const updateShapeRef = useRef(shapes.updateShape);
  const updateSelectedRef = useRef(shapes.updateSelectedShapes);
  const changeShapesRef = useRef(shapes.changeShapes);
  const moveSelectedRef = useRef(shapes.moveSelectedShapes);
  const nudgeSelectedRef = useRef(shapes.nudgeSelected);
  const setSelectedRef = useRef(shapes.setSelectedIndices);
  const toggleSelRef = useRef(shapes.toggleSelection);
  const boxSelectRef = useRef(shapes.boxSelect);
  const clearSelectionRef = useRef(shapes.clearSelection);
  const commitShapesRef = useRef(shapes.commitShapes);
  const deleteSelectedRef = useRef(shapes.deleteSelected);
  const undoRef = useRef(shapes.undo);
  const redoRef = useRef(shapes.redo);

  useEffect(() => { updateShapeRef.current = shapes.updateShape; });
  useEffect(() => { updateSelectedRef.current = shapes.updateSelectedShapes; });
  useEffect(() => { changeShapesRef.current = shapes.changeShapes; });
  useEffect(() => { moveSelectedRef.current = shapes.moveSelectedShapes; });
  useEffect(() => { nudgeSelectedRef.current = shapes.nudgeSelected; });
  useEffect(() => { setSelectedRef.current = shapes.setSelectedIndices; });
  useEffect(() => { toggleSelRef.current = shapes.toggleSelection; });
  useEffect(() => { boxSelectRef.current = shapes.boxSelect; });
  useEffect(() => { clearSelectionRef.current = shapes.clearSelection; });
  useEffect(() => { commitShapesRef.current = shapes.commitShapes; });
  useEffect(() => { deleteSelectedRef.current = shapes.deleteSelected; });
  useEffect(() => { undoRef.current = shapes.undo; });
  useEffect(() => { redoRef.current = shapes.redo; });

  const clipboardRef = useRef(null);

  // ── Keyboard shortcuts ──────────────────────────────────────────
  useEffect(() => {
    function isTyping() {
      const tag = document.activeElement?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || document.activeElement?.isContentEditable;
    }

    function onKeyDown(e) {
      if (isTyping()) return;
      // Which action the key does (src/keymap.js). The current editor uses
      // the default keymap; the beta's can be changed (Shortcuts dialog).
      const hit = matchAction(e);
      if (!hit) return;
      perform(hit.action, hit.big, e);
    }

    // One action, from a key or (beta) a right-click menu: canvas._perform.
    function perform(action, big, e) {
      const image = imageApiRef.current;
      if (action === "editImage") {
        if (!overlayRef.current.src) return;
        toggleOverlayModeRef.current();
        if (image.undo) toast(overlayModeRef.current ? "Back to the shapes" : "Editing the reference image", { type: "info", duration: 1400 });
        else toast(overlayModeRef.current ? "Overlay mode off" : "Overlay mode on", { type: "info", duration: 1400 });
        return;
      }

      const NUDGE = { nudgeLeft: [-1, 0], nudgeRight: [1, 0], nudgeUp: [0, -1], nudgeDown: [0, 1] };

      // Beta, while editing the reference image: undo/redo and arrows act on
      // the image; shape shortcuts (delete, copy, paste…) wait.
      if (image.undo && overlayModeRef.current) {
        if (action === "undo") { e.preventDefault(); image.undo(); return; }
        if (action === "redo") { e.preventDefault(); image.redo(); return; }
        if (action === "deselect") { image.stopEditing(); return; }
        if (NUDGE[action]) {
          e.preventDefault();
          const d = big ? 10 : 1;
          const [dx, dy] = NUDGE[action];
          image.update((o) => ({ x: o.x + dx * d, y: o.y + dy * d }));
        }
        return;
      }

      const allShapes = shapesRef.current;
      const selected = selectedRef.current;
      const idx = selected[0] ?? null;
      const shape = idx !== null ? allShapes[idx] : null;
      const hasMulti = selected.length > 1;

      // Beta: Ctrl+A selects every shape that can be selected (not hidden or
      // locked), instead of the page's text.
      if (action === "selectAll") {
        if (getHandleMode() !== "separate") return;
        e.preventDefault();
        setSelectedRef.current(allShapes.map((s, i) => (s.hidden || s.locked ? -1 : i)).filter((i) => i >= 0));
        return;
      }
      if (action === "undo") { e.preventDefault(); undoRef.current(); return; }
      if (action === "redo") { e.preventDefault(); redoRef.current(); return; }

      if (action === "paste") {
        const clip = clipboardRef.current;
        // Beta, with no shape copied: let the browser paste, so a pasted
        // skin code or link can be opened (BetaEditor, RFC-0005 2C).
        if (!clip?.length && getHandleMode() === "separate") return;
        e.preventDefault();
        if (clip && clip.length > 0) {
          // Paste all clipboard shapes at once, preserving their relative
          // positions to each other. New shapes are appended in order,
          // and ALL of them become the new selection (multi-select paste).
          const startLen = allShapes.length;
          const pasted = clip.map(s => ({ ...s }));
          const next = [...allShapes, ...pasted];
          commitShapesRef.current(next);
          const newIndices = pasted.map((_, i) => startLen + i);
          setSelectedRef.current(newIndices);
          toast(
            clip.length > 1 ? `${clip.length} shapes pasted` : "Shape pasted",
            { type: "success", duration: 1600 }
          );
        }
        return;
      }

      if (action === "deselect") {
        if (overlayModeRef.current) toggleOverlayModeRef.current();
        else clearSelectionRef.current();
        return;
      }

      if (action === "delete") {
        e.preventDefault();
        // Beta: every delete says what went, with an Undo
        // (claude/editor-feedback-principles.md). The current editor as before.
        const beta = getHandleMode() === "separate";
        const undoIt = { label: "Undo", run: () => undoRef.current() };
        if (hasMulti) {
          const n = selected.length;
          deleteSelectedRef.current();
          toast(`Deleted ${n} shapes`, beta ? { duration: 5000, action: undoIt } : { type: "warn", duration: 1800 });
          return;
        }
        if (idx !== null && !shape?.locked) {
          commitShapesRef.current(allShapes.filter((_, i) => i !== idx));
          clearSelectionRef.current();
          if (beta) toast(shape.label ? `Deleted “${shape.label}”` : "Shape deleted", { duration: 5000, action: undoIt });
        }
        return;
      }

      if (NUDGE[action]) {
        e.preventDefault();
        const step = big ? 10 : 1;
        const dx = NUDGE[action][0] * step, dy = NUDGE[action][1] * step;
        if (hasMulti) nudgeSelectedRef.current(dx, dy);
        else if (shape) updateShapeRef.current(idx, { x: shape.x + dx, y: shape.y + dy });
        return;
      }

      // ── Copy: works for single or multi-select ─────────────────
      // Must run BEFORE the single-shape guard below so multi-select copy
      // isn't blocked by `shape` only referring to the first selected index.
      // Locked shapes are excluded — copying a locked shape's data is fine,
      // but conventionally locked = "don't touch", so we skip them.
      // Beta only, like Select all: the current editor's keys stay as they were.
      if (action === "cut") {
        if (getHandleMode() !== "separate") return;
        e.preventDefault();
        const movable = selected.filter((i) => allShapes[i] && !allShapes[i].locked);
        if (movable.length === 0) return;
        clipboardRef.current = movable.map((i) => ({ ...allShapes[i] }));
        commitShapesRef.current(allShapes.filter((_, i) => !movable.includes(i)));
        clearSelectionRef.current();
        toast(movable.length > 1 ? `${movable.length} shapes cut: paste to put them back` : "Shape cut: paste to put it back", {
          duration: 5000,
          action: { label: "Undo", run: () => undoRef.current() },
        });
        return;
      }

      if (action === "copy") {
        e.preventDefault();
        const copyable = selected.filter(i => allShapes[i] && !allShapes[i].locked);
        if (copyable.length === 0) return;
        clipboardRef.current = copyable.map(i => ({ ...allShapes[i] }));
        toast(
          copyable.length > 1 ? `${copyable.length} shapes copied` : "Shape copied",
          { duration: 1400 }
        );
        return;
      }

      // ── Duplicate: works for single or multi-select ─────────────
      // Ctrl+D duplicates in place (no offset) — same convention as paste.
      if (action === "duplicate") {
        e.preventDefault();
        const dupeable = selected.filter(i => allShapes[i] && !allShapes[i].locked);
        if (dupeable.length === 0) return;
        const startLen = allShapes.length;
        const dupes = dupeable.map(i => ({ ...allShapes[i] }));
        const next = [...allShapes, ...dupes];
        commitShapesRef.current(next);
        const newIndices = dupes.map((_, i) => startLen + i);
        setSelectedRef.current(newIndices);
        toast(
          dupeable.length > 1 ? `${dupeable.length} shapes duplicated` : "Shape duplicated",
          { type: "success", duration: 1600 }
        );
        return;
      }

      if (idx === null || !shape || shape.locked) return;
      const apply = (change) => (hasMulti ? updateSelectedRef.current(change) : updateShapeRef.current(idx, change));
      const d = (5 * Math.PI) / 180;
      if (action === "rotateCw") { e.preventDefault(); apply({ angle: shape.angle + d }); return; }
      if (action === "rotateCcw") { e.preventDefault(); apply({ angle: shape.angle - d }); return; }
      if (action === "scaleDown") { e.preventDefault(); apply({ scale: Math.max(0.05, shape.scale * 0.95) }); return; }
      if (action === "scaleUp") { e.preventDefault(); apply({ scale: shape.scale * 1.05 }); return; }
      if (action === "flipX") { e.preventDefault(); apply({ flipX: !shape.flipX }); return; }
      if (action === "flipY") { e.preventDefault(); apply({ flipY: !shape.flipY }); return; }
    }

    window.addEventListener("keydown", onKeyDown);
    const canvas = canvasRef.current;
    if (canvas) {
      canvas._perform = (action) => perform(action, false, { preventDefault() {} });
      canvas._hasClipboard = () => !!clipboardRef.current?.length;
    }
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (canvas) delete canvas._perform;
    };
    // canvasRef is a stable ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Mouse interaction ───────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const toWorld = (cx, cy) => screenToWorld(cx, cy, cameraRef.current, canvas);

    function getOverlayHit(wx, wy) {
      const ov = overlayRef.current;
      if (!ov.src || !ov.visible || !ov._img) return null;
      const imgW = ov._img.naturalWidth || ov._img.width || 512;
      const imgH = ov._img.naturalHeight || ov._img.height || 512;
      const fitScale = (BALL_RADIUS_PX * 2) / Math.max(imgW, imgH);
      const drawW = imgW * fitScale * ov.scale;
      const drawH = imgH * fitScale * ov.scale;
      const hw = drawW / 2, hh = drawH / 2;
      const dx = wx - ov.x, dy = wy - ov.y;
      const cos = Math.cos(-ov.angle), sin = Math.sin(-ov.angle);
      const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
      const hr = 7 / cameraRef.current.zoom;
      if (Math.hypot(lx - hw, ly - (-hh)) <= hr) return "handle";
      if (lx >= -hw && lx <= hw && ly >= -hh && ly <= hh) return "body";
      return null;
    }

    // Pointer events, so mouse, pen and touch all work (RFC-0005 phones).
    // A second finger starts a pinch/pan in useCanvasCameraControls, which
    // sets canvas._gesture; drags here pause while it's set.
    function onMouseDown(e) {
      if (e.button !== 0) return;
      if (canvas._gesture || (e.pointerType === "touch" && !e.isPrimary)) return;
      setHandleHitScale(e.pointerType === "touch" ? 3 : 1);
      // Beta (Karol #14): with Space held the press is a pan (the camera hook
      // starts it), never a shape grab or a box.
      if (getHandleMode() === "separate" && canvas._spaceHeld?.current) return;
      // Beta (Karol #15): canvas._moving is true while the press has moved
      // more than a few pixels, so the renderer can draw the selection
      // see-through while it's dragged.
      if (getHandleMode() === "separate") trackMoving(e);
      // Selected page text (e.g. after Ctrl+A) would turn this press into a
      // browser text drag and cancel it.
      window.getSelection?.()?.removeAllRanges();

      const cam = cameraRef.current;
      const allShapes = shapesRef.current;
      const selected = selectedRef.current;
      const world = toWorld(e.clientX, e.clientY);

      // Beta: the reference image has the same handles as a shape. A press
      // anywhere else leaves image editing and goes on to the shapes.
      if (overlayModeRef.current && getHandleMode() === "separate" && imageApiRef.current.commit) {
        const ov = overlayRef.current;
        if (ov.src && ov._img) {
          const box = imageBox(ov._img.naturalWidth || ov._img.width, ov._img.naturalHeight || ov._img.height, BALL_RADIUS_PX);
          const hs = singleHandles(ov, box, cam.zoom);
          const h = hitHandle(world.x, world.y, hs, cam.zoom, getHandleHitScale());
          if (h?.kind === "rotate") { startImageRotate(world); return; }
          if (h?.kind === "corner") { startImageScale(h.point); return; }
          if (insideImage(world, ov, box)) { startImageMove(world); return; }
        }
        imageApiRef.current.stopEditing();
      } else if (overlayModeRef.current) {
        const ovHit = getOverlayHit(world.x, world.y);
        if (ovHit === "handle") { startOverlayHandleDrag(); return; }
        if (ovHit === "body")   { startOverlayBodyDrag(world); return; }
        toggleOverlayModeRef.current(); return;
      }

      const separate = getHandleMode() === "separate";

      // Separate handles (beta): rotate above the top edge, scale at corners.
      // Checked before Shift+click, since Shift while rotating snaps to 15°.
      if (separate && selected.length > 1) {
        const bounds = getMultiSelectBounds(allShapes, selected, svgCache, cam.zoom);
        if (bounds) {
          const hs = groupHandles(bounds, cam.zoom);
          const h = hitHandle(world.x, world.y, hs, cam.zoom, getHandleHitScale());
          if (h?.kind === "rotate") { startGroupTransform(selected, hs.center, world, "rotate"); return; }
          if (h?.kind === "corner") { startGroupTransform(selected, hs.center, h.point, "scale"); return; }
        }
      }
      if (separate && selected.length === 1) {
        const selShape = allShapes[selected[0]];
        const meta = selShape && svgCache.get(selShape.id);
        if (selShape && meta && !selShape.locked) {
          const h = hitHandle(world.x, world.y, singleHandles(selShape, meta, cam.zoom), cam.zoom, getHandleHitScale());
          if (h?.kind === "rotate") { startRotate(selected[0], selShape, world); return; }
          if (h?.kind === "corner") { startScale(selected[0], selShape, h.point); return; }
        }
      }

      // ── Shift+click: always toggle, never drag ────────────────
      // Must come BEFORE box/handle checks so Shift+clicking an already-
      // selected shape deselects it instead of starting a drag.
      if (e.shiftKey) {
        const hit = hitTestShapes(world.x, world.y, allShapes);
        if (hit !== null && !allShapes[hit].locked) {
          toggleSelRef.current(hit);
          return;
        }
        // Shift+click on empty — rubber-band without clearing selection
        startRubberBand(world, true);
        return;
      }

      // Multi-select group handle / box (no shift)
      if (selected.length > 1) {
        const bounds = getMultiSelectBounds(allShapes, selected, svgCache, cam.zoom);
        if (!separate && bounds && isOnMultiHandle(world.x, world.y, bounds, cam.zoom)) {
          startMultiHandleDrag(world, selected, bounds); return;
        }
        if (bounds && isInMultiBox(world.x, world.y, bounds)) {
          startMultiShapeDrag(world, selected, allShapes); return;
        }
      }

      // Single-select handle (no shift)
      if (selected.length === 1) {
        const selShape = allShapes[selected[0]];
        if (selShape && !selShape.locked) {
          if (!separate && isOnHandle(world.x, world.y, selShape, svgCache, cam.zoom)) {
            startHandleDrag(e, selected[0], selShape); return;
          }
          if (isOnBox(world.x, world.y, selShape, svgCache)) {
            startShapeDrag(selected[0], selShape, world); return;
          }
        }
      }

      // Plain hit test (no shift)
      const hit = hitTestShapes(world.x, world.y, allShapes);
      if (hit !== null && !allShapes[hit].locked) {
        setSelectedRef.current([hit]);
        startShapeDrag(hit, allShapes[hit], world);
        return;
      }

      // ── Empty space (no shift, no shape hit) ─────────────────
      // Touch: a finger on empty space may be the first of a pinch, so the
      // selection is only cleared if it turns out to be a tap.
      if (e.pointerType === "touch") {
        startRubberBand(world, false, true);
        return;
      }
      clearSelectionRef.current();

      // If space is held, camera hook handles this as a pan — skip rubber-band
      const spaceHeld = canvas._spaceHeld?.current ?? false;
      if (spaceHeld) return;

      startRubberBand(world, false);
    }

    function trackMoving(down) {
      const x0 = down.clientX;
      const y0 = down.clientY;
      function move(ev) {
        if (!canvas._moving && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 3) canvas._moving = true;
      }
      function up() {
        canvas._moving = false;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
      }
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    }

    // ── Rubber-band ────────────────────────────────────────────
    // On every mousemove, also computes which shapes are currently
    // inside the rect and stores them in canvas._rubberBandHits (a Set).
    // The renderer reads this to draw live teal highlights over those shapes.
    // additive: Shift+drag adds the shapes in the box to the selection. The
    // beta does that; the current editor's box still replaces it.
    function startRubberBand(worldStart, additive, clearOnTap = false) {
      const before = selectedRef.current;
      canvas._gestureUsed = false; // set by the camera hook if a pinch starts
      canvas._rubberBand = { x1: worldStart.x, y1: worldStart.y, x2: worldStart.x, y2: worldStart.y };
      canvas._rubberBandHits = new Set();

      // Inclusion test: rubber-band rect overlaps shape's axis-aligned bounding box.
      // SHRINK: we inset the shape's AABB by a small fraction before testing so
      // the rubber-band must visually overlap the shape, not just its bounding box.
      // Without this, shapes get highlighted slightly before the rects visually touch
      // because getBBox() can include stroke/padding that isn't rendered.
      const AABB_SHRINK = 0.15; // inset each side by 15% of half-extent

      function computeHits(rb) {
        const rMinX = Math.min(rb.x1, rb.x2), rMaxX = Math.max(rb.x1, rb.x2);
        const rMinY = Math.min(rb.y1, rb.y2), rMaxY = Math.max(rb.y1, rb.y2);
        const allShapes = shapesRef.current;
        const hits = new Set();
        for (let i = 0; i < allShapes.length; i++) {
          const s = allShapes[i];
          if (s.hidden || s.locked) continue;
          const meta = svgCache.get(s.id);
          if (!meta) continue;
          const hw = (meta.w / 2) * s.scale * (1 - AABB_SHRINK);
          const hh = (meta.h / 2) * s.scale * (1 - AABB_SHRINK);
          const cos = Math.cos(s.angle), sin = Math.sin(s.angle);
          let sMinX = Infinity, sMaxX = -Infinity, sMinY = Infinity, sMaxY = -Infinity;
          for (const [lx, ly] of [[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]]) {
            const wx = s.x + lx * cos - ly * sin;
            const wy = s.y + lx * sin + ly * cos;
            if (wx < sMinX) sMinX = wx; if (wx > sMaxX) sMaxX = wx;
            if (wy < sMinY) sMinY = wy; if (wy > sMaxY) sMaxY = wy;
          }
          if (sMaxX >= rMinX && sMinX <= rMaxX && sMaxY >= rMinY && sMinY <= rMaxY) {
            hits.add(i);
          }
        }
        return hits;
      }

      function onMove(ev) {
        if (canvas._gesture) return; // two fingers down: pinch/pan, not this drag
        const w = toWorld(ev.clientX, ev.clientY);
        const rb = { x1: worldStart.x, y1: worldStart.y, x2: w.x, y2: w.y };
        canvas._rubberBand = rb;
        canvas._rubberBandHits = computeHits(rb);
      }

      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
        const rb = canvas._rubberBand;
        canvas._rubberBand = null;
        canvas._rubberBandHits = new Set();
        if (canvas._gestureUsed) return; // it was a pinch, not a box or a tap
        if (rb && (Math.abs(rb.x2 - rb.x1) > 4 || Math.abs(rb.y2 - rb.y1) > 4)) {
          if (additive && getHandleMode() === "separate") {
            setSelectedRef.current([...new Set([...before, ...computeHits(rb)])].sort((a, b) => a - b));
          } else {
            boxSelectRef.current(rb.x1, rb.y1, rb.x2, rb.y2);
          }
        } else if (clearOnTap) {
          clearSelectionRef.current();
        }
      }

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    }

    // ── Multi-shape drag ───────────────────────────────────────
    function startMultiShapeDrag(worldStart, selectedIndices, allShapes) {
      const startPositions = {};
      for (const idx of selectedIndices) {
        startPositions[idx] = { x: allShapes[idx].x, y: allShapes[idx].y };
      }
      // Separate-handle mode snaps the group's centre (see snapMove).
      const bounds = getMultiSelectBounds(allShapes, selectedIndices, svgCache, cameraRef.current.zoom);
      const startCenter = bounds
        ? { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 }
        : { x: 0, y: 0 };
      const targets = snapTargets(allShapes, new Set(selectedIndices));
      function onMove(ev) {
        if (canvas._gesture) return; // two fingers down: pinch/pan, not this drag
        const w = toWorld(ev.clientX, ev.clientY);
        const m = moveBy(ev, w.x - worldStart.x, w.y - worldStart.y);
        const p = snapMove(ev, startCenter.x + m.dx, startCenter.y + m.dy, targets, m);
        moveSelectedRef.current(startPositions, p.x - startCenter.x, p.y - startCenter.y, { commit: false });
      }
      function onUp() {
        canvas._guides = null;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
        const finalShapes = shapesRef.current;
        moveSelectedRef.current(
          Object.fromEntries(Object.keys(startPositions).map(i => [i, { x: finalShapes[i].x, y: finalShapes[i].y }])),
          0, 0, { commit: true }
        );
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    }

    // ── Multi handle drag ──────────────────────────────────────
    function startMultiHandleDrag(worldStart, selectedIndices, bounds) {
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      const startVec = { x: bounds.maxX - cx, y: bounds.minY - cy };
      const startDist = Math.hypot(startVec.x, startVec.y);
      const allShapes = shapesRef.current;
      const startStates = {};
      for (const idx of selectedIndices) {
        startStates[idx] = { scale: allShapes[idx].scale, angle: allShapes[idx].angle, x: allShapes[idx].x, y: allShapes[idx].y };
      }
      function onMove(ev) {
        if (canvas._gesture) return; // two fingers down: pinch/pan, not this drag
        const cur = toWorld(ev.clientX, ev.clientY);
        const curVec = { x: cur.x - cx, y: cur.y - cy };
        const scaleFactor = Math.hypot(curVec.x, curVec.y) / startDist;
        const angleDelta = Math.atan2(curVec.y, curVec.x) - Math.atan2(startVec.y, startVec.x);
        const patches = {};
        for (const idx of selectedIndices) {
          const st = startStates[idx];
          const dx = st.x - cx, dy = st.y - cy;
          const cos = Math.cos(angleDelta), sin = Math.sin(angleDelta);
          patches[idx] = {
            scale: Math.max(0.05, st.scale * scaleFactor),
            angle: st.angle + angleDelta,
            x: cx + (dx * cos - dy * sin) * scaleFactor,
            y: cy + (dx * sin + dy * cos) * scaleFactor,
          };
        }
        const next = shapesRef.current.map((s, i) => patches[i] && !s.locked ? { ...s, ...patches[i] } : s);
        shapesRef.current = next;
        shapes.setShapes(next);
      }
      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
        updateSelectedRef.current({}, { commit: true });
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    }

    // ── Single shape drag ──────────────────────────────────────
    function startShapeDrag(index, shape, worldStart) {
      const startX = shape.x, startY = shape.y;
      let currentX = startX, currentY = startY;
      const targets = snapTargets(shapesRef.current, new Set([index]));
      function onMove(ev) {
        if (canvas._gesture) return; // two fingers down: pinch/pan, not this drag
        const w = toWorld(ev.clientX, ev.clientY);
        const m = moveBy(ev, w.x - worldStart.x, w.y - worldStart.y);
        const p = snapMove(ev, startX + m.dx, startY + m.dy, targets, m);
        currentX = p.x;
        currentY = p.y;
        updateShapeRef.current(index, { x: currentX, y: currentY }, { commit: false });
      }
      function onUp() {
        canvas._guides = null;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
        updateShapeRef.current(index, { x: currentX, y: currentY }, { commit: true });
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    }

    // ── Snapping (separate-handle mode only) ───────────────────
    // A moved centre snaps to the ball's middle lines and other shapes'
    // centres; the "noSnap" modifier (Alt) turns it off. An axis held still
    // (moveBy) doesn't snap. Guides are drawn by useCanvasRenderer.
    function snapMove(ev, x, y, targets, m = {}) {
      if (getHandleMode() !== "separate" || held(ev, "noSnap")) {
        canvas._guides = null;
        return { x, y };
      }
      const t = { xs: m.keepX ? [] : targets.xs, ys: m.keepY ? [] : targets.ys };
      const p = snapPoint(x, y, t, SNAP_PX / cameraRef.current.zoom);
      canvas._guides = p.guides;
      return p;
    }

    // A drag's offset with the beta's axis modifiers applied (src/keymap.js):
    // straight line, keep X or keep Y. They're read on each move, so Shift
    // can be pressed after the drag starts (Shift+click still selects).
    function moveBy(ev, dx, dy) {
      if (getHandleMode() !== "separate") return { dx, dy, keepX: false, keepY: false };
      return constrainMove(ev, dx, dy);
    }

    // Follows the pointer until it's released; onMove gets each move event.
    function follow(onMove, onDone) {
      function move(ev) {
        if (canvas._gesture) return; // two fingers down: pinch/pan, not this drag
        onMove(ev);
      }
      function up() {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        onDone();
      }
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    }

    // ── Rotate handle (one shape): "snapRotate" (Shift) snaps to 15°
    function startRotate(index, shape, worldStart) {
      const c = { x: shape.x, y: shape.y };
      const a0 = Math.atan2(worldStart.y - c.y, worldStart.x - c.x);
      const startAngle = shape.angle;
      follow((ev) => {
        const w = toWorld(ev.clientX, ev.clientY);
        let angle = startAngle + (Math.atan2(w.y - c.y, w.x - c.x) - a0);
        if (held(ev, "snapRotate")) angle = snapAngle(angle);
        updateShapeRef.current(index, { angle }, { commit: false });
      }, () => updateShapeRef.current(index, {}, { commit: true }));
    }

    // ── Corner handle (one shape): scales about the centre ─────
    function startScale(index, shape, corner) {
      const c = { x: shape.x, y: shape.y };
      const startScale = shape.scale;
      follow((ev) => {
        const w = toWorld(ev.clientX, ev.clientY);
        updateShapeRef.current(index, { scale: scaleFromCorner(startScale, c, corner, w) }, { commit: false });
      }, () => updateShapeRef.current(index, {}, { commit: true }));
    }

    // ── Group rotate or scale, about the group's centre ────────
    function startGroupTransform(selectedIndices, center, from, mode) {
      const all = shapesRef.current;
      const start = {};
      for (const idx of selectedIndices) start[idx] = { ...all[idx] };
      const a0 = Math.atan2(from.y - center.y, from.x - center.x);
      const d0 = Math.hypot(from.x - center.x, from.y - center.y) || 1;
      follow((ev) => {
        const w = toWorld(ev.clientX, ev.clientY);
        let turn = 0, k = 1;
        if (mode === "rotate") {
          turn = Math.atan2(w.y - center.y, w.x - center.x) - a0;
          if (held(ev, "snapRotate")) turn = snapAngle(turn);
        } else {
          k = Math.hypot(w.x - center.x, w.y - center.y) / d0;
        }
        const cos = Math.cos(turn), sin = Math.sin(turn);
        changeShapesRef.current((prev) => prev.map((s, i) => {
          const st = start[i];
          if (!st || s.locked) return s;
          const dx = st.x - center.x, dy = st.y - center.y;
          return {
            ...s,
            angle: st.angle + turn,
            scale: Math.max(0.05, st.scale * k),
            x: center.x + (dx * cos - dy * sin) * k,
            y: center.y + (dx * sin + dy * cos) * k,
          };
        }), { commit: false });
      }, () => changeShapesRef.current((prev) => prev, { commit: true }));
    }

    // ── Single handle drag ─────────────────────────────────────
    function startHandleDrag(e, index, shape) {
      e.stopPropagation();
      const center = { x: shape.x, y: shape.y };
      const meta = svgCache.get(shape.id);
      const hw = (meta.w / 2) * shape.scale, hh = (meta.h / 2) * shape.scale;
      const cos0 = Math.cos(shape.angle), sin0 = Math.sin(shape.angle);
      const handleWorld = {
        x: shape.x + hw * cos0 - (-hh) * sin0,
        y: shape.y + hw * sin0 + (-hh) * cos0,
      };
      const startVec = { x: handleWorld.x - center.x, y: handleWorld.y - center.y };
      const startDist = Math.hypot(startVec.x, startVec.y);
      const startAngle = shape.angle, startScale = shape.scale;
      function onMove(ev) {
        if (canvas._gesture) return; // two fingers down: pinch/pan, not this drag
        const cur = toWorld(ev.clientX, ev.clientY);
        const curVec = { x: cur.x - center.x, y: cur.y - center.y };
        const dist = Math.hypot(curVec.x, curVec.y);
        const ad = Math.atan2(curVec.y, curVec.x) - Math.atan2(startVec.y, startVec.x);
        updateShapeRef.current(index, {
          scale: Math.max(0.05, startScale * (dist / startDist)),
          angle: startAngle + ad,
        }, { commit: false });
      }
      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
        updateShapeRef.current(index, {}, { commit: true });
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    }

    // ── Reference image (beta) ─────────────────────────────────
    function insideImage(w, ov, box) {
      const dx = w.x - ov.x, dy = w.y - ov.y;
      const cos = Math.cos(-ov.angle), sin = Math.sin(-ov.angle);
      const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
      return Math.abs(lx) <= (box.w * ov.scale) / 2 && Math.abs(ly) <= (box.h * ov.scale) / 2;
    }
    function imageDone() {
      canvas._guides = null;
      imageApiRef.current.commit();
    }
    function startImageMove(worldStart) {
      const ov = overlayRef.current;
      const sx = ov.x, sy = ov.y;
      follow((ev) => {
        const w = toWorld(ev.clientX, ev.clientY);
        // Snaps to the ball's middle lines (Alt: no snapping).
        const m = moveBy(ev, w.x - worldStart.x, w.y - worldStart.y);
        const p = snapMove(ev, sx + m.dx, sy + m.dy, { xs: [0], ys: [0] }, m);
        setOverlayRef.current({ x: p.x, y: p.y });
      }, imageDone);
    }
    function startImageRotate(worldStart) {
      const ov = overlayRef.current;
      const c = { x: ov.x, y: ov.y };
      const a0 = Math.atan2(worldStart.y - c.y, worldStart.x - c.x);
      const startAngle = ov.angle;
      follow((ev) => {
        const w = toWorld(ev.clientX, ev.clientY);
        let angle = startAngle + (Math.atan2(w.y - c.y, w.x - c.x) - a0);
        if (held(ev, "snapRotate")) angle = snapAngle(angle);
        setOverlayRef.current({ angle });
      }, imageDone);
    }
    function startImageScale(corner) {
      const ov = overlayRef.current;
      const c = { x: ov.x, y: ov.y };
      const startScale = ov.scale;
      follow((ev) => {
        const w = toWorld(ev.clientX, ev.clientY);
        setOverlayRef.current({ scale: scaleFromCorner(startScale, c, corner, w) });
      }, imageDone);
    }

    // ── Overlay drags ──────────────────────────────────────────
    function startOverlayBodyDrag(worldStart) {
      const ov = overlayRef.current;
      const startX = ov.x, startY = ov.y;
      function onMove(ev) {
        if (canvas._gesture) return; // two fingers down: pinch/pan, not this drag
        const w = toWorld(ev.clientX, ev.clientY);
        setOverlayRef.current((o) => ({ ...o, x: startX + (w.x - worldStart.x), y: startY + (w.y - worldStart.y) }));
      }
      function onUp() { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp); }
      window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    }

    function startOverlayHandleDrag() {
      const ov = overlayRef.current;
      const imgW = ov._img.naturalWidth || ov._img.width || 512;
      const imgH = ov._img.naturalHeight || ov._img.height || 512;
      const fitScale = (BALL_RADIUS_PX * 2) / Math.max(imgW, imgH);
      const drawW = imgW * fitScale * ov.scale, drawH = imgH * fitScale * ov.scale;
      const hw = drawW / 2, hh = drawH / 2;
      const cos0 = Math.cos(ov.angle), sin0 = Math.sin(ov.angle);
      const handleWorld = { x: ov.x + hw * cos0 - (-hh) * sin0, y: ov.y + hw * sin0 + (-hh) * cos0 };
      const startVec = { x: handleWorld.x - ov.x, y: handleWorld.y - ov.y };
      const startDist = Math.hypot(startVec.x, startVec.y);
      const startAngle = ov.angle, startScale = ov.scale;
      function onMove(ev) {
        if (canvas._gesture) return; // two fingers down: pinch/pan, not this drag
        const cur = toWorld(ev.clientX, ev.clientY);
        const curVec = { x: cur.x - ov.x, y: cur.y - ov.y };
        const dist = Math.hypot(curVec.x, curVec.y);
        const ad = Math.atan2(curVec.y, curVec.x) - Math.atan2(startVec.y, startVec.x);
        setOverlayRef.current((o) => ({ ...o, scale: Math.max(0.05, startScale * (dist / startDist)), angle: startAngle + ad }));
      }
      function onUp() { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp); }
      window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    }

    // Separate-handle mode: the cursor says what a press would do.
    function onHover(e) {
      if (getHandleMode() !== "separate" || e.buttons || e.pointerType !== "mouse") return;
      if (canvas._isPanning || canvas._spaceHeld?.current) return;
      const cam = cameraRef.current;
      const all = shapesRef.current;
      const sel = selectedRef.current;
      const w = toWorld(e.clientX, e.clientY);
      let cursor = "";
      let hs = null;
      const ov = overlayRef.current;
      if (overlayModeRef.current && ov.src && ov._img) {
        const box = imageBox(ov._img.naturalWidth || ov._img.width, ov._img.naturalHeight || ov._img.height, BALL_RADIUS_PX);
        hs = singleHandles(ov, box, cam.zoom);
        const h = hitHandle(w.x, w.y, hs, cam.zoom);
        if (h?.kind === "rotate") cursor = "grab";
        else if (h?.kind === "corner") cursor = (h.point.x > hs.center.x) === (h.point.y > hs.center.y) ? "nwse-resize" : "nesw-resize";
        else if (insideImage(w, ov, box)) cursor = "move";
        if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
        return;
      }
      if (sel.length === 1 && all[sel[0]] && !all[sel[0]].locked) {
        const meta = svgCache.get(all[sel[0]].id);
        if (meta) hs = singleHandles(all[sel[0]], meta, cam.zoom);
      } else if (sel.length > 1) {
        const b = getMultiSelectBounds(all, sel, svgCache, cam.zoom);
        if (b) hs = groupHandles(b, cam.zoom);
      }
      const h = hs && hitHandle(w.x, w.y, hs, cam.zoom);
      if (h?.kind === "rotate") cursor = "grab";
      else if (h?.kind === "corner") {
        // Diagonal arrows along the corner's direction from the centre.
        const right = h.point.x > hs.center.x, below = h.point.y > hs.center.y;
        cursor = right === below ? "nwse-resize" : "nesw-resize";
      } else if (hitTestShapes(w.x, w.y, all) !== null) cursor = "move";
      if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
    }

    const noDrag = (e) => e.preventDefault();

    // ── Right-click and long-press (beta context menus) ─────────
    // What's under the pointer goes to canvas._onContextMenu (set by
    // EditorCanvas): a shape (selected first, like Figma, unless it's already
    // in the selection), the reference image, the ball or the space around.
    function contextTarget(clientX, clientY) {
      const world = toWorld(clientX, clientY);
      const all = shapesRef.current;
      const hit = hitTestShapes(world.x, world.y, all);
      if (hit !== null) {
        if (!selectedRef.current.includes(hit) && !all[hit].locked) setSelectedRef.current([hit]);
        return { kind: "shape", index: hit, world };
      }
      if (getOverlayHit(world.x, world.y)) return { kind: "image", world };
      const onBall = Math.hypot(world.x, world.y) <= BALL_RADIUS_PX;
      return { kind: onBall ? "ball" : "space", world };
    }
    function onContextMenu(e) {
      if (!canvas._onContextMenu) return;
      e.preventDefault();
      canvas._onContextMenu({ x: e.clientX, y: e.clientY, ...contextTarget(e.clientX, e.clientY) });
    }
    // Phones: a finger held still for LONG_PRESS_MS.
    const LONG_PRESS_MS = 500;
    let pressTimer = null;
    function onTouchHold(e) {
      if (e.pointerType !== "touch" || !e.isPrimary || !canvas._onContextMenu) return;
      const x0 = e.clientX, y0 = e.clientY;
      clearTimeout(pressTimer);
      const cancel = () => {
        clearTimeout(pressTimer);
        window.removeEventListener("pointermove", moved);
        window.removeEventListener("pointerup", cancel);
        window.removeEventListener("pointercancel", cancel);
      };
      const moved = (ev) => Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8 && cancel();
      window.addEventListener("pointermove", moved);
      window.addEventListener("pointerup", cancel);
      window.addEventListener("pointercancel", cancel);
      pressTimer = setTimeout(() => {
        cancel();
        if (canvas._gesture) return;
        navigator.vibrate?.(10);
        canvas._onContextMenu({ x: x0, y: y0, ...contextTarget(x0, y0) });
      }, LONG_PRESS_MS);
    }
    canvas.addEventListener("contextmenu", onContextMenu);
    canvas.addEventListener("pointerdown", onTouchHold);

    canvas.addEventListener("pointerdown", onMouseDown);
    canvas.addEventListener("pointermove", onHover);
    canvas.addEventListener("dragstart", noDrag);
    return () => {
      canvas.removeEventListener("pointerdown", onMouseDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
      canvas.removeEventListener("pointerdown", onTouchHold);
      clearTimeout(pressTimer);
      canvas.removeEventListener("pointermove", onHover);
      canvas.removeEventListener("dragstart", noDrag);
    };
  }, []);
}