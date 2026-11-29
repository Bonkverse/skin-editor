// The reference image (the current editor's "overlay") for the beta: a picture
// to trace over, placed like a shape. It never goes into the skin.
//
// Two modes, as in the current editor: normally the image is only drawn and
// clicks go to the shapes; while editing it (Edit image, its layer row, or O)
// clicks move, resize and rotate it, and Ctrl+Z / Ctrl+Y undo and redo image
// changes. Esc, O or Done goes back to the shapes.
//
// Returns the same object the canvas hooks take as `overlay`, plus the beta's
// own: update(change, {commit}), commit(), undo(), redo(), addFile(file),
// remove(), fit(), startEditing(), stopEditing().
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { record, undo as undoStep, redo as redoStep } from "../engine/history.js";
import { IMAGE_DEFAULTS, imageSettings, parseImageSettings, sameSettings, sampleColors } from "../engine/overlay.js";
import { readImage, removeImage, writeImage } from "./imageStore.js";

const EMPTY = { ...IMAGE_DEFAULTS, src: null, _img: null, sampledColors: [] };

function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const src = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({ src, img });
    img.onerror = () => {
      URL.revokeObjectURL(src);
      reject(new Error("not an image"));
    };
    img.src = src;
  });
}

export function useReferenceImage({ onStartEditing } = {}) {
  const [overlay, setState] = useState(EMPTY);
  const [overlayMode, setMode] = useState(false);
  const live = useRef(overlay);
  const blobRef = useRef(null);
  // Undo history of settings; `pending` is the state before an unfinished change.
  const hist = useRef({ history: [], future: [] });
  const pending = useRef(null);
  const [, setHistVersion] = useState(0);
  const onStart = useRef(onStartEditing);
  onStart.current = onStartEditing;

  const apply = useCallback((next) => {
    live.current = next;
    setState(next);
  }, []);

  const commit = useCallback(() => {
    const before = pending.current;
    pending.current = null;
    if (!before || sameSettings(before, live.current)) return;
    hist.current = { history: record(hist.current.history, before), future: [] };
    setHistVersion((v) => v + 1);
  }, []);

  /** Change settings; commit: false while a drag or slider is still moving. */
  const update = useCallback(
    (change, { commit: done = true } = {}) => {
      const prev = live.current;
      if (!prev.src) return;
      const patch = typeof change === "function" ? change(prev) : change;
      if (!pending.current) pending.current = imageSettings(prev);
      apply({ ...prev, ...imageSettings({ ...prev, ...patch }) });
      if (done) commit();
    },
    [apply, commit]
  );

  // The canvas hooks call setOverlay during drags and commit() when they end.
  const setOverlay = useCallback((change) => update(change, { commit: false }), [update]);

  const step = useCallback(
    (fn) => {
      commit();
      const r = fn({ ...hist.current, present: imageSettings(live.current) });
      if (!r) return false;
      hist.current = { history: r.history, future: r.future };
      apply({ ...live.current, ...r.present });
      setHistVersion((v) => v + 1);
      return true;
    },
    [apply, commit]
  );
  const undo = useCallback(() => step(undoStep), [step]);
  const redo = useCallback(() => step(redoStep), [step]);

  const modeRef = useRef(false);
  const setModeBoth = useCallback((v) => {
    modeRef.current = v;
    setMode(v);
  }, []);
  const startEditing = useCallback(() => {
    if (!live.current.src) return;
    if (!live.current.visible) update({ visible: true });
    setModeBoth(true);
    onStart.current?.();
  }, [update, setModeBoth]);
  const stopEditing = useCallback(() => {
    commit();
    setModeBoth(false);
  }, [commit, setModeBoth]);
  const setOverlayMode = useCallback((v) => (v ? startEditing() : stopEditing()), [startEditing, stopEditing]);
  const toggleOverlayMode = useCallback(
    () => (modeRef.current ? stopEditing() : startEditing()),
    [startEditing, stopEditing]
  );

  const show = useCallback(
    (blob, loaded, settings) => {
      if (live.current.src) URL.revokeObjectURL(live.current.src);
      blobRef.current = blob;
      pending.current = null;
      hist.current = { history: [], future: [] };
      apply({ ...settings, src: loaded.src, _img: loaded.img, sampledColors: [...new Set(sampleColors(loaded.img))] });
    },
    [apply]
  );

  /** A new image from a file (drop or Add image): centred, fitted, editing. */
  const addFile = useCallback(
    async (file) => {
      if (!file || !file.type.startsWith("image/")) return false;
      try {
        const loaded = await loadImage(file);
        show(file, loaded, { ...IMAGE_DEFAULTS, opacity: live.current.src ? live.current.opacity : IMAGE_DEFAULTS.opacity });
        setModeBoth(true);
        onStart.current?.();
        return true;
      } catch {
        return false;
      }
    },
    [show, setModeBoth]
  );

  // The current editor's drop handler calls setImage(src, img).
  const setImage = useCallback(
    (src, img) => {
      fetch(src)
        .then((r) => r.blob())
        .then((blob) => {
          show(blob, { src, img }, { ...IMAGE_DEFAULTS });
          setModeBoth(true);
          onStart.current?.();
        })
        .catch(() => {});
    },
    [show, setModeBoth]
  );

  const remove = useCallback(() => {
    if (live.current.src) URL.revokeObjectURL(live.current.src);
    blobRef.current = null;
    pending.current = null;
    hist.current = { history: [], future: [] };
    apply(EMPTY);
    setModeBoth(false);
    removeImage();
  }, [apply, setModeBoth]);

  /** Back to the middle, fitted to the ball, upright. */
  const fit = useCallback(() => update({ x: 0, y: 0, scale: 1, angle: 0 }), [update]);

  // Kept in this browser: restored on load, saved shortly after changes.
  useEffect(() => {
    let cancelled = false;
    readImage().then(async (saved) => {
      if (cancelled || !saved || live.current.src) return;
      try {
        const loaded = await loadImage(saved.blob);
        if (!cancelled) show(saved.blob, loaded, parseImageSettings(saved.settings));
      } catch {
        /* a bad saved image is ignored */
      }
    });
    return () => {
      cancelled = true;
    };
  }, [show]);
  const settingsKey = JSON.stringify(imageSettings(overlay));
  useEffect(() => {
    if (!overlay.src || !blobRef.current) return;
    const t = setTimeout(() => writeImage(blobRef.current, imageSettings(live.current)), 400);
    return () => clearTimeout(t);
  }, [overlay.src, settingsKey]);

  return useMemo(
    () => ({
      overlay,
      setOverlay,
      overlayMode,
      setOverlayMode,
      toggleOverlayMode,
      setShowOverlayPanel: () => {},
      setImage,
      clearOverlay: remove,
      update,
      commit,
      undo,
      redo,
      canUndo: hist.current.history.length > 0,
      canRedo: hist.current.future.length > 0,
      addFile,
      remove,
      fit,
      startEditing,
      stopEditing,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overlay, overlayMode, hist.current]
  );
}
