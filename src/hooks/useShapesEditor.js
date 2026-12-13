// src/hooks/useShapesEditor.js
import { useState, useRef } from "react";
import { svgCache } from "../engine/shapes/svgCache.js";
import { record, undo as undoStep, redo as redoStep, changedIndices } from "../engine/history.js";

// options.selectChanged (beta): after an undo or redo, select the shapes it
// changed, so their handles show what happened. The current editor keeps
// its selection as before.
export function useShapesEditor({ selectChanged = false } = {}) {
  const [shapes, setShapes] = useState([]);
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [history, setHistory] = useState([]);
  const [future, setFuture] = useState([]);
  const [isReordering, setIsReordering] = useState(false);

  // Keep a ref of selectedIndices so imperative handlers can read it
  // synchronously without stale closures
  const selectedRef = useRef([]);
  const _setSelected = (v) => {
    const next = typeof v === "function" ? v(selectedRef.current) : v;
    selectedRef.current = next;
    setSelectedIndices(next);
  };

  const clearSelection = () => _setSelected([]);

  // Live edits (dragging a shape, dragging in the color picker) are sent with
  // { commit: false } and then finished with one { commit: true } call. The
  // shapes as they were before the first live edit are kept here, so the
  // finishing commit records them as a single undo step, even when the last
  // live edit already applied the final value.
  const previewBaseRef = useRef(null);

  // Call inside a setShapes updater with the shapes before this change.
  function recordHistory(prev, commit) {
    if (!commit) {
      if (!previewBaseRef.current) previewBaseRef.current = prev;
      return;
    }
    const base = previewBaseRef.current ?? prev;
    previewBaseRef.current = null;
    setHistory((h) => record(h, base));
    setFuture([]);
  }

  // Change many shapes at once, each differently (e.g. rotating a group).
  // change(prev) returns the new list; commit:false previews like the other
  // updates, and the commit records one undo step back to before the drag.
  function changeShapes(change, opts = {}) {
    const { commit = true } = opts;
    setShapes(prev => {
      recordHistory(prev, commit);
      return change(prev);
    });
  }

  // Start over with these shapes and no undo history (opening another skin).
  function replaceShapes(nextShapes) {
    previewBaseRef.current = null;
    setHistory([]);
    setFuture([]);
    setShapes(nextShapes);
    _setSelected([]);
  }

  function commitShapes(nextShapes) {
    setShapes((prev) => {
      recordHistory(prev, true);
      return nextShapes;
    });
  }

  function updateShape(index, patch, opts = {}) {
    const { commit = true } = opts;
    setShapes(prev => {
      const curr = prev[index];
      if (!curr) return prev;
      let changed = false;
      for (const k in patch) { if (curr[k] !== patch[k]) { changed = true; break; } }
      if (!changed) {
        // Finishing a live edit whose last preview already applied this value.
        if (commit && previewBaseRef.current) recordHistory(prev, true);
        return prev;
      }
      const next = prev.map((s, i) => i === index ? { ...s, ...patch } : s);
      recordHistory(prev, commit);
      return next;
    });
  }

  // Apply same patch to all selected shapes simultaneously.
  // Used for: color, scale, angle, flipX, flipY from multi-select panel.
  function updateSelectedShapes(patch, opts = {}) {
    const { commit = true } = opts;
    const sel = new Set(selectedRef.current);
    if (sel.size === 0) return;
    setShapes(prev => {
      const next = prev.map((s, i) =>
        sel.has(i) && !s.locked ? { ...s, ...patch } : s
      );
      recordHistory(prev, commit);
      return next;
    });
  }

  // Nudge all selected shapes by (dx, dy) — used for arrow keys multi-select
  function nudgeSelected(dx, dy, opts = {}) {
    const { commit = true } = opts;
    const sel = new Set(selectedRef.current);
    if (sel.size === 0) return;
    setShapes(prev => {
      const next = prev.map((s, i) =>
        sel.has(i) && !s.locked ? { ...s, x: s.x + dx, y: s.y + dy } : s
      );
      recordHistory(prev, commit);
      return next;
    });
  }

  // Move all selected shapes by (dx, dy) from their ORIGINAL positions at drag start.
  // Call startPositions = snapshot of {index → {x,y}} at mousedown,
  // then call this each mousemove with the total delta from drag start.
  function moveSelectedShapes(startPositions, dx, dy, opts = {}) {
    const { commit = true } = opts;
    setShapes(prev => {
      const next = prev.map((s, i) => {
        const start = startPositions[i];
        if (!start || s.locked) return s;
        return { ...s, x: start.x + dx, y: start.y + dy };
      });
      recordHistory(prev, commit);
      return next;
    });
  }

  function deleteShape(index) {
    setShapes((prev) => {
      const next = prev.filter((_, i) => i !== index);
      recordHistory(prev, true);
      return next;
    });
    _setSelected([]);
  }

  function deleteSelected() {
    const sel = new Set(selectedRef.current);
    if (sel.size === 0) return;
    setShapes(prev => {
      const next = prev.filter((_, i) => !sel.has(i));
      recordHistory(prev, true);
      return next;
    });
    _setSelected([]);
  }

  function addShape(id, opts = {}) {
    const newShape = {
      id, x: 0, y: 0, angle: 0, scale: 1,
      flipX: false, flipY: false, locked: false, hidden: false, color: "#000000",
      ...opts,
    };
    const newShapes = [...shapes, newShape];
    commitShapes(newShapes);
    _setSelected([newShapes.length - 1]);

  }

  // Shift+click: toggle an index in/out of the selection
  function toggleSelection(index) {
    const s = shapes[index];
    if (!s || s.hidden) return;
    _setSelected(prev =>
      prev.includes(index) ? prev.filter(i => i !== index) : [...prev, index]
    );
  }

  function isSelected(index) {
    const s = shapes[index];
    if (!s || s.hidden) return false;
    return selectedIndices.includes(index);
  }

  // Box-select: select all non-hidden, non-locked shapes whose AABB overlaps the rect.
  // Uses rotated-corner projection so partially-overlapping shapes are included
  // as soon as any edge of the rubber-band touches them.
  function boxSelect(x1, y1, x2, y2) {
    const rMinX = Math.min(x1, x2), rMaxX = Math.max(x1, x2);
    const rMinY = Math.min(y1, y2), rMaxY = Math.max(y1, y2);
    const hits = [];
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      if (s.hidden || s.locked) continue;
      const meta = svgCache.get(s.id);
      if (!meta) continue;
      const hw = (meta.w / 2) * s.scale;
      const hh = (meta.h / 2) * s.scale;
      const cos = Math.cos(s.angle), sin = Math.sin(s.angle);
      let sMinX = Infinity, sMaxX = -Infinity, sMinY = Infinity, sMaxY = -Infinity;
      for (const [lx, ly] of [[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]]) {
        const wx = s.x + lx * cos - ly * sin;
        const wy = s.y + lx * sin + ly * cos;
        if (wx < sMinX) sMinX = wx; if (wx > sMaxX) sMaxX = wx;
        if (wy < sMinY) sMinY = wy; if (wy > sMaxY) sMaxY = wy;
      }
      if (sMaxX >= rMinX && sMinX <= rMaxX && sMaxY >= rMinY && sMinY <= rMaxY) {
        hits.push(i);
      }
    }
    _setSelected(hits);
  }

  function applyStep(step) {
    setHistory(step.history);
    setFuture(step.future);
    previewBaseRef.current = null;
    setShapes(step.present);
    if (selectChanged) {
      const changed = changedIndices(shapes, step.present).filter((i) => !step.present[i].hidden && !step.present[i].locked);
      _setSelected(changed);
    } else _setSelected((sel) => sel.filter((i) => i < step.present.length));
  }

  function undo() {
    const step = undoStep({ history, future, present: shapes });
    if (step) applyStep(step);
  }

  function redo() {
    const step = redoStep({ history, future, present: shapes });
    if (step) applyStep(step);
  }

  // Apply a reorder from engine/layers.js ({ shapes, selected }) as one undo step.
  function applyOrder({ shapes: next, selected }) {
    if (next === shapes) return;
    commitShapes(next);
    _setSelected(selected);
  }

  function moveShapeUp(index) {
    if (index >= shapes.length - 1) return;
    setIsReordering(true);
    const newShapes = [...shapes];
    [newShapes[index], newShapes[index + 1]] = [newShapes[index + 1], newShapes[index]];
    commitShapes(newShapes);
    _setSelected([index + 1]);
    setTimeout(() => setIsReordering(false), 150);
  }

  function moveShapeDown(index) {
    if (index <= 0) return;
    setIsReordering(true);
    const newShapes = [...shapes];
    [newShapes[index], newShapes[index - 1]] = [newShapes[index - 1], newShapes[index]];
    commitShapes(newShapes);
    _setSelected([index - 1]);
    setTimeout(() => setIsReordering(false), 150);
  }

  function getShapeMarkup(id, color = "#000", size = 24) {
    // This markup is put in the page as HTML (LayersTab): only ever a hex color.
    if (!/^#[0-9a-fA-F]{3,8}$/.test(color)) color = "#000";
    const meta = svgCache.get(id);
    if (!meta) return "";
    const { html, w, h } = meta;
    const scale = (size * 0.85) / Math.max(w, h);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-size/2} ${-size/2} ${size} ${size}">
      <g transform="scale(${scale})" fill="currentColor" stroke="currentColor" style="color: ${color};">${html}</g>
    </svg>`;
  }

  return {
    shapes, selectedIndices, isReordering,
    setSelectedIndices: _setSelected, clearSelection, isSelected,
    toggleSelection, boxSelect,
    addShape,
    updateShape, updateSelectedShapes, nudgeSelected, moveSelectedShapes,
    deleteShape, deleteSelected,
    moveShapeUp, moveShapeDown,
    undo, redo,
    canUndo: history.length > 0, canRedo: future.length > 0,
    commitShapes, setShapes, replaceShapes, changeShapes, applyOrder,
    getShapeMarkup,
  };
}