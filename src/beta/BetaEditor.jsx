// The RFC-0005 beta editor (phase 0.3): the Bonkverse/ui shell around the
// existing engine and canvas. Layout follows the design canvas ("Bonkverse
// skin editor layout (RFC-0005)"): shared header, toolbar, shape shelf on the
// left, canvas in the middle, inspector and layers on the right.
//
// Still to come (RFC-0005 phase 2): cloud drafts and versions (this browser
// autosaves, see draft.js), opening codes and links, Open in editor with
// remix credit, PNG/SVG export.
import { useCallback, useMemo, useEffect, useRef, useState } from "react";
import { loadAllSvgs } from "../engine/shapes/loadAllSvgs.js";
import { svgCache } from "../engine/shapes/svgCache.js";
import { decodeSkinCode } from "../engine/bonk/decode/decodeSkinBrowser";
import { skinToEditor } from "../engine/bonk/convert.js";
import { validateSkin, BONK_MAX_LAYERS } from "../engine/bonk/validate.js";
import { warmRasterCache, getRasterized, clearRasterCache } from "../engine/canvas/rasterCache.js";
import { BALL_RADIUS_PX } from "../engine/bonk/constants.js";
import { editorToSkin } from "../engine/bonk/convert.js";
import { nativeSkinIssues } from "../engine/bonk/native.js";
import { encodeSkin } from "../engine/bonk/encodeSkin.js";
import { visibleShapes, toFront, toBack } from "../engine/layers.js";

import { useShapesEditor } from "../hooks/useShapesEditor";
import { useCamera } from "../hooks/useCamera";
import { useCanvasBackground } from "../hooks/useCanvasBackground";
import { useReferenceImage } from "./useReferenceImage.js";
import { useSkinName } from "../hooks/useSkinName";
import EditorCanvas from "../canvas/EditorCanvas";
import { toast } from "../utils/toast";
import { apiGet } from "../api/bonkverse";
import { BONKVERSE_BASE_URL } from "../config/env.js";

import SiteHeader from "./SiteHeader.jsx";
import Toolbar from "./Toolbar.jsx";
import Shelf from "./Shelf.jsx";
import Inspector from "./Inspector.jsx";
import Layers from "./Layers.jsx";
import Toasts from "./Toasts.jsx";
import PhoneSheet from "./PhoneSheet.jsx";
import QuickAdd from "./QuickAdd.jsx";
import { readRecent, pushRecent, readSet, writeSet } from "./shelfPrefs.js";
import { readPersonal, writePersonal, displayName } from "./personal.js";
import ContextMenu, { RenamePopover } from "./ContextMenu.jsx";
import OpenDialog from "./OpenDialog.jsx";
import { looksLikeSkin } from "./openSource.js";
import { imageMenu, shapeMenu, viewMenu } from "./canvasMenus.js";
import { useMediaQuery } from "./useMediaQuery.js";
import { panelInsets, readLayout, togglePanels, writeLayout } from "./layoutPrefs.js";
import ViewMenu from "./ViewMenu.jsx";
import WearDialog from "./WearDialog.jsx";
import PublishDialog from "./PublishDialog.jsx";
import ExportDialog from "./ExportDialog.jsx";
import HistoryPanel from "./HistoryPanel.jsx";
import { navigate, routeSearch } from "./route.js";
import { toDraft, withoutUnknownShapes, unknownShapesNote } from "./draft.js";
import { markFresh, readLink } from "./cloud.js";
import { clock } from "./when.js";
import { useCloudDraft } from "./useCloudDraft.js";
import { renderSkinToSVG } from "../engine/render/renderSkinToSVG.js";
import NativePreview from "./NativePreview.jsx";
import ShortcutsDialog from "./ShortcutsDialog.jsx";
import HelpPanel from "./HelpPanel.jsx";
import Tour from "./Tour.jsx";
import { readTourDone } from "./tourSteps.js";
import { readShortcuts, writeShortcuts } from "./shortcutPrefs.js";
import { keymapFromPrefs, setKeymap, matchAction, keyFor, modFor, titleWith } from "../keymap.js";
import Icon from "./Icon.jsx";
import { normalHex } from "./colours.js";
import { EYEDROPPER_UNSUPPORTED, eyedropperSupported } from "./eyedropper.js";
import { useRecentColours } from "./useRecentColours.js";
import { pushRecentColor } from "../utils/recentColors";
import {
  DEFAULT_BASE,
  DEFAULT_NAME,
  PREVIOUS_KEY,
  clearDraft,
  isEmptyDraft,
  readDraft,
  sameSkin,
  writeDraft,
} from "./draft.js";

const HINTS_KEY = "bv-editor-hints";
const NEW_SHAPE_SIZE = 0.25; // a new shape's longer side, as a share of the ball's width

// The canvas, showing a version read-only: every change is dropped.
const noop = () => {};
function readOnlyShapes(list) {
  const api = { shapes: list, selectedIndices: [] };
  return new Proxy(api, { get: (t, k) => (k in t ? t[k] : noop) });
}
const NO_OVERLAY = {
  overlay: { src: null, visible: false },
  overlayMode: false,
  setOverlay: noop,
  toggleOverlayMode: noop,
  setShowOverlayPanel: noop,
};

/**
 * The camera that fits the whole ball in a w × h canvas with some room,
 * centred in the space between floating panels (insets in screen px).
 */
function fitCamera(w, h, insets = { left: 0, right: 0 }) {
  const free = Math.max(w - insets.left - insets.right, 120);
  const zoom = Math.max((Math.min(free, h) * 0.44) / BALL_RADIUS_PX, 0.05);
  return { x: (insets.left - insets.right) / 2, y: 0, zoom };
}

export default function BetaEditor({ me, route = { view: "edit" } }) {
  const shapes = useShapesEditor({ selectChanged: true });
  useRecentColours(me);
  const camera = useCamera();
  // Editing the reference image starts with no shapes selected, so the
  // inspector and shortcuts are the image's.
  const clearSelRef = useRef(null);
  const overlay = useReferenceImage({ onStartEditing: () => clearSelRef.current?.() });
  clearSelRef.current = shapes.clearSelection;
  // Selecting a shape (e.g. in Layers) goes back to the shapes.
  const stopImage = overlay.stopEditing;
  useEffect(() => {
    if (shapes.selectedIndices.length > 0 && overlay.overlayMode) stopImage();
  }, [shapes.selectedIndices, overlay.overlayMode, stopImage]);
  const skinName = useSkinName();
  const [baseColor, setBaseColor] = useState(DEFAULT_BASE);

  const [svgsReady, setSvgsReady] = useState(false);
  // Panels: floating over the canvas (default) or beside it; each can be
  // hidden (layoutPrefs.js).
  const [prefs, setPrefsState] = useState(readLayout);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const setPrefs = useCallback((next) => {
    setPrefsState(next);
    writeLayout(next);
  }, []);
  const shelfOpen = prefs.shapes;
  const setShelfOpen = useCallback((v) => setPrefs({ ...prefsRef.current, shapes: v }), [setPrefs]);
  const setSideOpen = (v) => setPrefs({ ...prefsRef.current, side: v });
  const ghost = useMemo(
    () => (prefs.ghost === "off" ? null : { when: prefs.ghost, opacity: prefs.ghostOpacity }),
    [prefs.ghost, prefs.ghostOpacity]
  );
  const closePreview = useCallback(() => setPrefs({ ...prefsRef.current, preview: false }), [setPrefs]);
  const [hints, setHints] = useState(() => {
    try {
      return localStorage.getItem(HINTS_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const stageRef = useRef(null);
  // Phones (and narrow windows) get the bottom-sheet layout.
  const phone = useMediaQuery("(max-width: 720px)");

  useEffect(() => {
    loadAllSvgs().then(() => setSvgsReady(true));
  }, []);

  function fit() {
    const el = stageRef.current;
    if (el) camera.setCamera(fitCamera(el.clientWidth, el.clientHeight, phone ? undefined : panelInsets(prefsRef.current)));
  }

  // What was saved in this browser comes back when the page opens.
  // A ?skin= link (Bonkverse's "Open in editor") opens that skin instead; if
  // it replaces different work, that work is kept as the previous draft and
  // can be restored. `loaded` holds autosave off until this has run.
  const [loaded, setLoaded] = useState(false);
  const [previous, setPrevious] = useState(null); // { name, baseColor, shapes } | null
  // The published skin this one is linked to (after Publish), so the next
  // Publish can update it: { id, name } | null. Kept with the autosave.
  const [published, setPublished] = useState(null);
  // Remix credit (RFC-0005 2C): where a skin opened from someone else's came
  // from, kept with it and added to what it's published as. draft.js readOrigin.
  const [origin, setOrigin] = useState(null);
  // Version history (HistoryPanel): open from the toolbar or ?history;
  // `preview` is the version shown on the canvas, read-only.
  const [historyOpen, setHistoryOpen] = useState(!!route.history);
  const [preview, setPreview] = useState(null); // { number, data, name, created_at, label } | null
  const [restoredFlash, setRestoredFlash] = useState(0);

  function show(draft) {
    // A skin still called "Untitled Skin" that updates a published skin
    // takes that skin's name (owner, 2026-12-12).
    const untitled = !draft.name?.trim() || draft.name === DEFAULT_NAME;
    skinName.setName(untitled && draft.published?.name ? draft.published.name : draft.name);
    setBaseColor(draft.baseColor);
    shapes.replaceShapes(draft.shapes); // a fresh undo history for each skin opened
    setPublished(draft.published ?? null);
    setOrigin(draft.origin ?? null);
    clearRasterCache();
    warmRasterCache(draft.shapes, svgCache);
  }

  // Whose skin it is (/api/skin-source/): its name and creator for the
  // credit, or, if it's the person's own skin, no credit and Publish
  // updates it instead. Offline, the credit keeps just the id or link (the
  // server fills in a Bonkverse skin's name and creator itself).
  async function lookUpOrigin(from) {
    const q = from.skin ? `${BONKVERSE_BASE_URL}/skins/detail/${from.skin}` : from.link;
    const reply = await apiGet(`/api/skin-source/?q=${encodeURIComponent(q)}`);
    if (!reply?.ok) return;
    const skin = reply.skin;
    const untitled = skinName.resolved() === DEFAULT_NAME;
    if (skin?.mine) {
      setOrigin(null);
      setPublished({ id: skin.id, name: skin.name });
      if (untitled) skinName.setName(skin.name.slice(0, 40));
      return;
    }
    if (skin) setOrigin({ skin: skin.id, name: skin.name.slice(0, 100), creator: skin.creator.slice(0, 100) });
    else if (reply.bonkleagues) setOrigin(reply.bonkleagues);
    const title = skin?.name || reply.bonkleagues?.name;
    if (untitled && title) skinName.setName(title.slice(0, 40));
  }

  useEffect(() => {
    if (!svgsReady) return;
    const saved = readDraft();
    const code = route.skin ?? null;
    let opened = null;
    if (route.isNew) opened = { name: DEFAULT_NAME, baseColor: DEFAULT_BASE, shapes: [], published: null };
    if (code) {
      try {
        const decoded = skinToEditor(decodeSkinCode(code));
        const bc = decoded.baseColor;
        // A damaged code can hold shapes bonk.io doesn't have: left out, and said.
        const { shapes: fromLink, unknown } = withoutUnknownShapes(decoded.shapes);
        const note = unknownShapesNote(unknown);
        if (note) toast(`${note}.`, { type: "warn", duration: 7000 });
        // From your own published skin (the Skins page): Publish updates it.
        // Its name comes along, so Publish starts with it.
        opened = {
          name: route.name || DEFAULT_NAME,
          baseColor: bc,
          shapes: fromLink,
          published: route.published ? { id: route.published, name: route.name || "" } : null,
          // Opened from someone's skin: credit, filled in by lookUpOrigin.
          origin: route.from ? { skin: route.from, name: "", creator: "" } : route.bl ? { link: route.bl, name: "", creator: "" } : null,
        };
      } catch (err) {
        console.error("Couldn't open the skin in the link", err);
        toast("Couldn't open the skin in that link", { type: "error", duration: 3500 });
      }
    }
    // A new skin or a link: this browser's skin is kept (as the previous
    // skin: restored here, or saved to the account) unless the account has it.
    const account = me?.user?.username;
    const link = account ? readLink(account) : null;
    if (opened) {
      if (!isEmptyDraft(saved) && !sameSkin(saved, opened) && (!link || link.dirty)) writeDraft(saved, PREVIOUS_KEY);
      show(opened);
      // Not saved to the account until it's changed (cloud.js markFresh).
      markFresh(opened);
      if (opened.origin) lookUpOrigin(opened.origin);
      // A refresh shows this skin (the autosave), not the link or a new one again.
      history.replaceState(history.state, "", `${location.pathname}?edit${location.hash}`);
    } else if (route.draft) {
      // The account's copy is loaded by useCloudDraft; this browser's skin
      // only if it's that draft.
      if (saved && link?.id === route.draft) show(saved);
    } else if (saved) {
      show(saved);
    }
    // A kept draft waits until it's restored or discarded.
    const kept = readDraft(PREVIOUS_KEY);
    if (!isEmptyDraft(kept)) setPrevious(kept);
    setLoaded(true);
    requestAnimationFrame(fit);
    // Runs once, when the shapes have loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svgsReady]);

  // Autosave: a moment after the last change, and when the tab is hidden.
  const [saved, setSaved] = useState(null); // { ok, at } | null
  const latest = useRef(null);
  latest.current = { name: skinName.resolved(), baseColor, shapes: shapes.shapes, published, origin };
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => setSaved({ ok: writeDraft(latest.current), at: Date.now() }), 400);
    return () => clearTimeout(t);
  }, [loaded, shapes.shapes, baseColor, skinName.name, published, origin]);
  useEffect(() => {
    if (!loaded) return;
    const flush = () => {
      if (document.visibilityState === "hidden") writeDraft(latest.current);
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, [loaded]);

  // Switching between the phone and desktop layouts resizes the canvas.
  useEffect(() => {
    if (loaded) requestAnimationFrame(fit);
    // fit reads the stage's size at the time; only the layout matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);

  // Swap the current skin and the previous draft.
  function restorePrevious() {
    if (!previous) return;
    const current = latest.current;
    show(previous);
    if (isEmptyDraft(current)) {
      clearDraft(PREVIOUS_KEY);
      setPrevious(null);
    } else {
      writeDraft(current, PREVIOUS_KEY);
      setPrevious(current);
    }
    requestAnimationFrame(fit);
  }

  function dismissPrevious() {
    clearDraft(PREVIOUS_KEY);
    setPrevious(null);
  }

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

  // The shape panel's category set (Bonkverse or BonkLeagues) and Recent,
  // remembered in this browser.
  const [shapeSet, setShapeSetState] = useState(readSet);
  const setShapeSet = useCallback((next) => {
    setShapeSetState(next);
    writeSet(next);
  }, []);
  const [recent, setRecent] = useState(readRecent);
  // "Mine": this person's own categories, names and tags (personal.js).
  const [personal, setPersonal] = useState(readPersonal);
  const updatePersonal = useCallback((change) => {
    setPersonal((p) => {
      const next = change(p);
      if (next !== p) writePersonal(next);
      return next;
    });
  }, []);
  const [quickAdd, setQuickAdd] = useState(false);

  // Keyboard shortcuts: a preset plus any keys this person changed
  // (ShortcutsDialog, src/keymap.js). The canvas reads the active keymap, so
  // it's set while rendering, before anything shows its keys.
  const [keyPrefs, setKeyPrefsState] = useState(readShortcuts);
  const setKeyPrefs = useCallback((next) => {
    setKeyPrefsState(next);
    writeShortcuts(next);
  }, []);
  const keymap = useMemo(() => keymapFromPrefs(keyPrefs), [keyPrefs]);
  setKeymap(keymap);
  useEffect(() => () => setKeymap(null), []);
  const keymapRef = useRef(keymap);
  keymapRef.current = keymap;
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const openShortcuts = useCallback(() => setShortcutsOpen(true), []);

  // Help (? or the Help button) and the first-visit tour. The tour is for
  // people new to the beta: not yet taken, and nothing in the autosave.
  const [helpOpen, setHelpOpen] = useState(false);
  const closeHelp = useCallback(() => setHelpOpen(false), []);
  const [tourWanted, setTourWanted] = useState(() => !readTourDone() && isEmptyDraft(readDraft()));
  const [tourOpen, setTourOpen] = useState(false);

  // Stable, so the memoised shelf doesn't redraw while shapes change.
  // addShape is read through a ref because useShapesEditor makes a new one
  // each render.
  const addShapeRef = useRef(shapes.addShape);
  addShapeRef.current = shapes.addShape;
  const addShape = useCallback((id) => {
    // In the middle, black, sized so its longer side is a quarter of the
    // ball's width (shapes' own sizes vary from 20 to 100+ units).
    const meta = svgCache.get(id);
    const longest = meta ? Math.max(meta.w, meta.h) : 100;
    const scale = Math.round(((NEW_SHAPE_SIZE * 2 * BALL_RADIUS_PX) / longest) * 100) / 100;
    addShapeRef.current(id, { scale });
    setRecent((list) => pushRecent(list, id));
  }, []);

  const pickColourRef = useRef(null); // the eyedropper, set further down
  // Q opens quick add, \ hides or shows the panels, P the bonk.io preview
  // (by default: the keys come from the keymap), unless someone is typing.
  useEffect(() => {
    function onKey(e) {
      const hit = matchAction(e, keymapRef.current);
      if (!hit || !["quickAdd", "togglePanels", "preview", "help", "save", "openSkins", "eyedropper"].includes(hit.action)) return;
      // Save and Your skins work while typing too (Ctrl+S would save the page).
      if (hit.action === "save" || hit.action === "openSkins") {
        e.preventDefault();
        if (hit.action === "save") saveNowRef.current();
        else navigate({ view: "home" });
        return;
      }
      const t = document.activeElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      if (hit.action === "togglePanels") setPrefs(togglePanels(prefsRef.current));
      else if (hit.action === "preview") setPrefs({ ...prefsRef.current, preview: !prefsRef.current.preview });
      else if (hit.action === "help") setHelpOpen(true);
      else if (hit.action === "eyedropper") pickColourRef.current?.();
      else setQuickAdd(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPrefs]);

  const count = shapes.shapes.filter((s) => !s.hidden).length; // hidden ones aren't in the skin
  // bonk.io checks run shortly after the shapes stop changing, not on every
  // frame of a drag (as the current editor does). Hidden shapes aren't in the
  // skin, so they're left out; issuesByIndex maps results back to all shapes.
  const [report, setReport] = useState(null);
  useEffect(() => {
    if (!svgsReady) return;
    const t = setTimeout(() => {
      const order = [];
      shapes.shapes.forEach((s, i) => !s.hidden && order.push(i));
      const r = validateSkin(order.map((i) => shapes.shapes[i]), svgCache);
      const issuesByIndex = [];
      r.perShape.forEach((p, k) => (issuesByIndex[order[k]] = p.issues));
      // Wear: the strict check on the final skin (engine/bonk/native.js).
      const wear = nativeSkinIssues(editorToSkin(order.map((i) => shapes.shapes[i]), baseColor));
      setReport({ ...r, issuesByIndex, wear });
    }, 150);
    return () => clearTimeout(t);
  }, [shapes.shapes, svgsReady, baseColor]);

  // The live shapes API, for panels that skip redraws during drags.
  const shapesLive = useRef(shapes);
  shapesLive.current = shapes;
  const getShapes = useCallback(() => shapesLive.current, []);

  // The skin code: hidden shapes are left out (owner's call, 2026-11-29).
  const baseLive = useRef(baseColor);
  baseLive.current = baseColor;
  const buildCode = useCallback(
    () => encodeSkin(editorToSkin(visibleShapes(shapesLive.current.shapes), baseLive.current)),
    []
  );
  // Wear (WearDialog): the final skin, hidden shapes left out.
  const buildWearSkin = useCallback(() => editorToSkin(visibleShapes(shapesLive.current.shapes), baseLive.current), []);
  const [wearOpen, setWearOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const openExport = useCallback(() => setExportOpen(true), []);
  const openWear = useCallback(() => setWearOpen(true), []);
  // Publish (PublishDialog): the code and the SVG the server draws images from.
  const [publishOpen, setPublishOpen] = useState(false);
  const openPublish = useCallback(() => setPublishOpen(true), []);
  const buildPublish = useCallback(() => {
    const visible = visibleShapes(shapesLive.current.shapes);
    return { code: buildCode(), svg: renderSkinToSVG(visible, baseLive.current) };
  }, [buildCode]);
  const publishedNow = useRef(false);
  const onPublished = useCallback(
    (skin) => {
      setPublished(skin);
      skinName.setName(skin.name);
      publishedNow.current = true; // the account's draft keeps a version (below)
    },
    // skinName's setter is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Cloud drafts (RFC-0005 2B): signed in, the skin is kept in the account
  // too, with versions. It follows the browser autosave (saved.at changes a
  // moment after each edit), so drags don't recompute anything.
  const cloud = useCloudDraft({
    account: me?.user?.username ?? null,
    loaded,
    getState: () => latest.current,
    // The code a state would publish as (hidden shapes left out), for thumbnails.
    codeOf: (state) => encodeSkin(editorToSkin(visibleShapes(state.shapes), state.baseColor)),
    show,
    change: saved?.at,
    want: route.draft ? { draft: route.draft } : route.isNew ? { isNew: true } : route.skin ? { skin: true } : null,
    paused: !!preview,
    onPreviousUploaded: () => setPrevious(null),
  });
  // The address follows the draft (?draft=12), so a refresh or a shared
  // tab opens it; no Back step, no remount.
  useEffect(() => {
    if (!cloud.draftId) return;
    const search = routeSearch({ view: "edit", draft: cloud.draftId, history: historyOpen });
    if (location.search !== search) history.replaceState(history.state, "", `${location.pathname}${search}${location.hash}`);
  }, [cloud.draftId, historyOpen]);
  const cloudPush = cloud.push;
  // Before publishing: the skin's draft is in the account (made now if it
  // isn't yet), so its remix credit goes with it. Its id, or null.
  const draftIdRef = useRef(null);
  draftIdRef.current = cloud.draftId;
  const ensureDraft = useCallback(async () => {
    if (!me?.user) return null;
    const reply = await cloudPush(null, { create: true });
    return reply?.draft?.id ?? draftIdRef.current;
  }, [me, cloudPush]);
  useEffect(() => {
    if (!publishedNow.current) return;
    publishedNow.current = false;
    cloudPush("publish");
  }, [published, cloudPush]);
  // Restoring a version (HistoryPanel): what's there now is kept first,
  // and the toast can put it back.
  const cloudRestore = cloud.restore;
  const restoreVersion = useCallback(
    async (version) => {
      const before = await cloudRestore(version.data, version.name);
      setPreview(null);
      setHistoryOpen(false);
      if (!before) {
        toast("Couldn't restore that version.", { type: "error", duration: 3500 });
        return;
      }
      setRestoredFlash((n) => n + 1);
      toast(`Restored ${version.label ? `“${version.label}”` : `the version from ${clock(version.created_at)}`}`, {
        type: "success",
        action: {
          label: "Undo",
          run: async () => {
            await cloudRestore(toDraft(before), before.name);
            setRestoredFlash((n) => n + 1);
            toast("Back to how it was", { duration: 2200 });
          },
        },
      });
    },
    [cloudRestore]
  );
  // Ctrl+S: keep a version now (signed in), or say where the skin is kept.
  const saveNow = useCallback(async () => {
    if (!me?.user) {
      toast("Saved in this browser. Sign in to keep drafts and versions in your account.", { type: "info", duration: 3500 });
      return;
    }
    const reply = await cloudPush("save");
    if (reply?.ok)
      toast("Saved a version", {
        type: "success",
        action: { label: "History", run: () => setHistoryOpen(true) },
        duration: 3500,
      });
    else if (reply) toast("Couldn't save to your account. It's kept in this browser.", { type: "error", duration: 4000 });
  }, [me, cloudPush]);
  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;
  const overLimit = count > BONK_MAX_LAYERS;

  // ── Colours: the ball's (part of the skin) and the canvas's (owner,
  // 2026-12-13: only for you, shared with the current editor) ─────────
  const canvasBackground = useCanvasBackground();
  const [colourFor, setColourFor] = useState("ball");
  const openColours = (which) => {
    shapesLive.current.clearSelection();
    setColourFor(which);
    if (!phone) setSideOpen(true);
    // Point at the picker: a short pulse where it is.
    requestAnimationFrame(() => {
      const picker = document.querySelector(".be-side .be-inspector, .be-sheet .be-inspector");
      picker?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      picker?.animate?.([{ boxShadow: "0 0 0 0 var(--bv-action)" }, { boxShadow: "0 0 0 3px var(--bv-action)" }, { boxShadow: "0 0 0 0 var(--bv-action)" }], { duration: 700 });
    });
  };

  // ── Eyedropper (RFC-0005 3A): pick a colour from anywhere on screen
  // with the browser's EyeDropper (Chrome, Edge). It goes where the Colours
  // panel points: the selected shapes, else the canvas or the ball.
  const pickTarget = useRef({ colourFor, setCanvasBg: canvasBackground.setCanvasBg });
  pickTarget.current = { colourFor, setCanvasBg: canvasBackground.setCanvasBg };
  const pickColour = useCallback(async () => {
    if (!eyedropperSupported()) {
      toast(EYEDROPPER_UNSUPPORTED, { type: "info", duration: 4000 });
      return;
    }
    let hex;
    try {
      hex = normalHex((await new window.EyeDropper().open()).sRGBHex);
    } catch {
      return; // Esc: nothing picked
    }
    if (!hex) return;
    const s = shapesLive.current;
    const sel = s.selectedIndices;
    if (sel.length === 1) s.updateShape(sel[0], { color: hex });
    else if (sel.length > 1) s.updateSelectedShapes({ color: hex });
    else if (pickTarget.current.colourFor === "canvas") pickTarget.current.setCanvasBg(hex);
    else setBaseColor(hex);
    if (sel.length || pickTarget.current.colourFor !== "canvas") pushRecentColor(hex);
    const where = sel.length === 1 ? "the shape" : sel.length ? `${sel.length} shapes` : pickTarget.current.colourFor === "canvas" ? "the canvas" : "the ball";
    toast(`Picked ${hex} for ${where}`, { duration: 2500 });
  }, []);
  pickColourRef.current = pickColour;

  // ── Right-click menus (owner, 2026-12-13; canvasMenus.js) ──────────
  // The canvas reports what was right-clicked (or long-pressed); Layers rows
  // open the same shape menu. Built when opened, from the live state.
  const canvasActions = useRef(null);
  const copiedColour = useRef(null);
  const [menu, setMenu] = useState(null); // { x, y, items, label }
  const [renaming, setRenaming] = useState(null); // { x, y, index, value }
  const closeMenu = useCallback(() => setMenu(null), []);
  const menus = useRef(null);
  menus.current = {
    shape(x, y, index) {
      const api = shapesLive.current;
      const targets = api.selectedIndices.includes(index) ? api.selectedIndices : [index];
      const list = targets.map((i) => api.shapes[i]).filter(Boolean);
      if (!list.length) return;
      const names = list.map((sh) => sh.label || displayName(sh.id, personal));
      const apply = (change, message) => {
        api.changeShapes((prev) => prev.map((sh, i) => (targets.includes(i) ? { ...sh, ...change(sh) } : sh)), { commit: true });
        if (message) toast(message, { duration: 1600 });
      };
      const setFlag = (key, value) => {
        apply(() => ({ [key]: value }));
        if (value) api.setSelectedIndices(api.selectedIndices.filter((i) => !targets.includes(i)));
        const what = targets.length > 1 ? `${targets.length} shapes` : `“${names[0]}”`;
        toast(`${value ? (key === "hidden" ? "Hid" : "Locked") : key === "hidden" ? "Showing" : "Unlocked"} ${what}`, {
          duration: 3000,
          action: { label: "Undo", run: () => apply(() => ({ [key]: !value })) },
        });
      };
      const perform = (a) => canvasActions.current?.perform(a);
      const sizeFor = (sh) => {
        const meta = svgCache.get(sh.id);
        const longest = meta ? Math.max(meta.w, meta.h) : 100;
        return Math.round(((NEW_SHAPE_SIZE * 2 * BALL_RADIUS_PX) / longest) * 100) / 100;
      };
      const all = (key) => list.every((sh) => !!sh[key]);
      setMenu({
        x,
        y,
        label: `Actions for ${names[0]}`,
        items: shapeMenu({
          names,
          locked: all("locked"),
          hidden: all("hidden"),
          single: targets.length === 1,
          atTop: targets[0] === api.shapes.length - 1,
          atBottom: targets[0] === 0,
          key: (a) => keyFor(a, keymapRef.current),
          hasClipboard: !!canvasActions.current?.hasClipboard(),
          copiedColour: copiedColour.current,
          do: {
            cut: () => perform("cut"),
            copy: () => perform("copy"),
            paste: () => perform("paste"),
            duplicate: () => perform("duplicate"),
            remove: () => perform("delete"),
            toFront: () => api.applyOrder(toFront(api.shapes, targets)),
            toBack: () => api.applyOrder(toBack(api.shapes, targets)),
            forward: () => api.moveShapeUp(targets[0]),
            backward: () => api.moveShapeDown(targets[0]),
            flipX: () => apply((sh) => ({ flipX: !sh.flipX })),
            flipY: () => apply((sh) => ({ flipY: !sh.flipY })),
            rotate90: () => apply((sh) => ({ angle: sh.angle + Math.PI / 2 })),
            resetRotation: () => apply(() => ({ angle: 0 }), "Rotation reset"),
            resetSize: () => apply((sh) => ({ scale: sizeFor(sh) }), "Size reset"),
            toggleHidden: () => setFlag("hidden", !all("hidden")),
            toggleLocked: () => setFlag("locked", !all("locked")),
            rename: () => setRenaming({ x, y, index: targets[0], value: list[0].label ?? "" }),
            copyColour: () => {
              copiedColour.current = list[0].color;
              navigator.clipboard?.writeText(list[0].color.toUpperCase()).catch(() => {});
              toast(`Colour ${list[0].color.toUpperCase()} copied`, { duration: 1800 });
            },
            pasteColour: () => apply(() => ({ color: copiedColour.current }), `Colour ${copiedColour.current?.toUpperCase()} pasted`),
          },
        }),
      });
    },
    view(x, y, onBall) {
      const ov = overlay.overlay;
      const zoomBy = (k) => {
        const c = camera.cameraRef.current;
        camera.setCamera({ ...c, zoom: Math.min(8, Math.max(0.2, c.zoom * k)) });
      };
      setMenu({
        x,
        y,
        label: "View",
        items: viewMenu({
          onBall,
          hasImage: !!ov.src,
          imageVisible: ov.visible,
          panelsOpen: prefsRef.current.shapes || prefsRef.current.side,
          previewOpen: prefsRef.current.preview,
          key: (a) => keyFor(a, keymapRef.current),
          do: {
            fit,
            zoomIn: () => zoomBy(1.25),
            zoomOut: () => zoomBy(0.8),
            zoom100: () => camera.setCamera({ ...camera.cameraRef.current, zoom: 1 }),
            baseColour: () => openColours("ball"),
            canvasColour: () => openColours("canvas"),
            addImage: () => {
              const input = document.createElement("input");
              input.type = "file";
              input.accept = "image/*";
              input.onchange = () => input.files[0] && overlay.addFile(input.files[0]);
              input.click();
            },
            editImage: () => overlay.startEditing(),
            toggleImage: () => overlay.update({ visible: !ov.visible }),
            togglePanels: () => setPrefs(togglePanels(prefsRef.current)),
            togglePreview: () => setPrefs({ ...prefsRef.current, preview: !prefsRef.current.preview }),
          },
        }),
      });
    },
    image(x, y) {
      const ov = overlay.overlay;
      setMenu({
        x,
        y,
        label: "Reference image",
        items: imageMenu({
          visible: ov.visible,
          behind: !!ov.behind,
          key: (a) => keyFor(a, keymapRef.current),
          do: {
            edit: () => overlay.startEditing(),
            toggle: () => overlay.update({ visible: !ov.visible }),
            fit: () => overlay.fit(),
            toggleBehind: () => {
              overlay.update({ behind: !ov.behind });
              toast(ov.behind ? "The image is in front of the shapes" : "The image is behind the shapes", { duration: 1800 });
            },
            remove: () => {
              overlay.remove();
              toast("Reference image removed", { duration: 2000 });
            },
          },
        }),
      });
    },
  };
  const onCanvasMenu = useCallback((p) => {
    if (p.kind === "shape") menus.current.shape(p.x, p.y, p.index);
    else if (p.kind === "image") menus.current.image(p.x, p.y);
    else menus.current.view(p.x, p.y, p.kind === "ball");
  }, []);
  const onRowMenu = useCallback((e, index) => {
    const api = shapesLive.current;
    if (!api.selectedIndices.includes(index) && !api.shapes[index]?.locked && !api.shapes[index]?.hidden) api.setSelectedIndices([index]);
    menus.current.shape(e.clientX, e.clientY, index);
  }, []);

  // Pasting a skin code or link (not into a field, and with no shape copied
  // to paste) offers to open it (RFC-0005 2C). It never replaces this skin
  // without the Open click; this one is saved first.
  const [openBox, setOpenBox] = useState(null); // { initial } | null
  useEffect(() => {
    const onPaste = (e) => {
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const text = e.clipboardData?.getData("text") ?? "";
      if (!looksLikeSkin(text)) return;
      e.preventDefault();
      setOpenBox({ initial: text.trim() });
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);
  const openFromBox = useCallback(
    async (route) => {
      if (me?.user && cloud.status !== "off") await cloudPush();
      setOpenBox(null);
      navigate(route);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me, cloudPush]
  );

  // Back to the Skins page: the skin is saved first (signed in).
  const goHome = useCallback(async () => {
    if (me?.user && cloud.status !== "off") await cloudPush();
    navigate({ view: "home" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, cloudPush]);

  // A version shown read-only: a shapes API whose changes go nowhere.
  const previewShapes = useMemo(() => (preview ? readOnlyShapes(preview.data.shapes) : null), [preview]);
  useEffect(() => {
    if (preview) warmRasterCache(preview.data.shapes, svgCache);
  }, [preview]);
  // While a version is shown, keys don't edit the skin; Esc goes back.
  useEffect(() => {
    if (!historyOpen) return;
    function onKey(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (preview) setPreview(null);
        else setHistoryOpen(false);
      } else if (preview && !["Tab", "ArrowUp", "ArrowDown", "Enter", " "].includes(e.key)) e.stopPropagation();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [historyOpen, preview]);
  useEffect(() => {
    if (!historyOpen) setPreview(null);
  }, [historyOpen]);

  const historyPanel = (
    <HistoryPanel
      draftId={cloud.draftId}
      signedIn={!!me?.user}
      versionTick={cloud.versionTick}
      current={latest.current}
      selected={preview}
      onSelect={setPreview}
      onRestore={restoreVersion}
      onClose={() => setHistoryOpen(false)}
    />
  );

  // The canvas and its overlays; the same on desktop and phones.
  const stage = (
      <main className="be-stage" aria-label="Canvas" style={canvasBackground.isDefault ? undefined : { background: canvasBackground.canvasBg }}>
        <div className="be-stage__tools">
          <span className="be-chip-static" aria-label="Zoom">
            {Math.round(camera.camera.zoom * 100)}%
          </span>
          <button className="bv-btn be-btn--sm" type="button" onClick={fit} title="Fit the ball to the window">
            Fit
          </button>
          {!phone && <ViewMenu prefs={prefs} setPrefs={setPrefs} hints={hints} toggleHints={toggleHints} onShortcuts={openShortcuts} canvas={canvasBackground} onCanvasColour={() => openColours("canvas")} />}
          <button
            className="bv-btn bv-btn--icon be-btn--sm"
            type="button"
            data-tour="help"
            aria-label="Help"
            title={keyFor("help", keymap) ? `Help · ${keyFor("help", keymap)}` : "Help"}
            onClick={() => setHelpOpen(true)}
          >
            <Icon name="help" size={18} />
          </button>
          {overlay.overlayMode && (
            <button className="bv-btn bv-btn--primary be-btn--sm" type="button" onClick={overlay.stopEditing} title={titleWith("Back to the shapes", "deselect", "editImage")}>
              Editing image · Done
            </button>
          )}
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
          {phone
            ? `${count}/${BONK_MAX_LAYERS}${overLimit ? " · base colour only" : ""}`
            : `${count} / ${BONK_MAX_LAYERS} layers · ${overLimit ? "others see only the base colour" : "wearable"}`}
        </div>

        <div className="be-stage__canvas" ref={stageRef}>
          {!svgsReady && <div className="be-loading">Loading shapes…</div>}
          {preview ? (
            <EditorCanvas
              key="preview"
              shapes={previewShapes}
              camera={camera}
              overlay={NO_OVERLAY}
              baseColor={preview.data.baseColor}
              canvasBg="transparent"
              fill
              handles="separate"
            />
          ) : (
            <EditorCanvas
              key={`live${restoredFlash}`}
              onContextMenu={onCanvasMenu}
              actionsRef={canvasActions}
              shapes={shapes}
              camera={camera}
              overlay={overlay}
              baseColor={baseColor}
              canvasBg="transparent"
              fill
              handles="separate"
              ghost={ghost}
            />
          )}
          {preview && (
            <div className="be-preview-banner" role="status">
              <span>
                Viewing {preview.label ? <b>“{preview.label}”</b> : "the version"} from <b>{clock(preview.created_at)}</b>. Your skin is unchanged.
              </span>
              <button className="bv-btn bv-btn--primary be-btn--sm" type="button" onClick={() => restoreVersion(preview)}>
                Restore this version
              </button>
              <button className="bv-btn be-btn--sm" type="button" onClick={() => setPreview(null)}>
                Back to the current one
              </button>
            </div>
          )}
        </div>

        {!phone && prefs.preview && svgsReady && (
          <NativePreview shapes={shapes.shapes} baseColor={baseColor} onClose={closePreview} />
        )}
        {!phone && hints && !prefs.preview && (
          <div className="be-hints">
            <span>
              <Hints keymap={keymap} />
            </span>
            <button className="be-link-btn" type="button" onClick={toggleHints}>
              Hide hints
            </button>
          </div>
        )}

      </main>
  );

  return (
    <div className={`be-app ${phone ? "be-app--phone" : ""}`}>
      <SiteHeader me={me} />
      <Toolbar shapes={shapes} buildCode={buildCode} skinName={skinName} report={report} saved={saved} compact={phone} onWear={openWear} onPublish={openPublish} onExport={openExport} onSkins={goHome} onHistory={() => setHistoryOpen(!historyOpen)} historyOpen={historyOpen} cloud={cloud.status} lastSaved={cloud.lastSaved} keymap={keymap} origin={origin} />
      {cloud.status === "conflict" && cloud.conflict && (
        <div className="be-notice be-notice--warn" role="alert">
          <span>
            <strong>{cloud.conflict.name}</strong> was changed in another tab or on another device since this copy was saved. Which one do
            you want to keep?
          </span>
          <button className="bv-btn be-btn--sm" type="button" onClick={() => cloud.resolve("theirs")}>
            The other one
          </button>
          <button className="bv-btn be-btn--sm" type="button" onClick={() => cloud.resolve("mine")}>
            This one
          </button>
        </div>
      )}
      {previous && (
        <div className="be-notice" role="status">
          <span>
            Your other skin, <strong>{previous.name}</strong> ({previous.shapes.length} shape
            {previous.shapes.length === 1 ? "" : "s"}), is kept in this browser from before you opened a link.
          </span>
          <button className="bv-btn be-btn--sm" type="button" onClick={restorePrevious}>
            Go back to it
          </button>
          <button className="be-link-btn" type="button" onClick={dismissPrevious}>
            Discard it
          </button>
        </div>
      )}

      {phone ? (
        <div className="be-work be-work--phone">
          {stage}
          <PhoneSheet
            selectedCount={shapes.selectedIndices.length}
            shapes={
              <Shelf
                open
                embedded
                ready={svgsReady}
                onAdd={addShape}
                set={shapeSet}
                setSet={setShapeSet}
                recent={recent}
                personal={personal}
                updatePersonal={updatePersonal}
              />
            }
            layers={<Layers shapes={shapes} getShapes={getShapes} report={report} baseColor={baseColor} personal={personal} image={overlay} onRowMenu={onRowMenu} />}
            edit={<Inspector shapes={shapes} baseColor={baseColor} setBaseColor={setBaseColor} personal={personal} updatePersonal={updatePersonal} image={overlay} canvas={canvasBackground} colourFor={colourFor} setColourFor={setColourFor} onPickColour={pickColour} />}
          />
        </div>
      ) : (
        <div
          className={[
            "be-work",
            prefs.layout === "floating" && "be-work--floating",
            prefs.shapes ? "be-work--shelf" : "be-work--shelf-closed",
            prefs.side ? "be-work--side" : "be-work--side-closed",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <Shelf
            open={shelfOpen}
            setOpen={setShelfOpen}
            ready={svgsReady}
            onAdd={addShape}
            set={shapeSet}
            setSet={setShapeSet}
            recent={recent}
            personal={personal}
            updatePersonal={updatePersonal}
          />
          {stage}
          {historyOpen ? (
            historyPanel
          ) : prefs.side ? (
            <aside className="be-side" aria-label="Selected shape and layers">
              <button
                className="bv-btn bv-btn--icon bv-btn--ghost be-side__hide"
                type="button"
                aria-label="Hide this panel"
                title="Hide this panel (\ hides all panels)"
                onClick={() => setSideOpen(false)}
              >
                <Icon name="panelRight" />
              </button>
              <Inspector shapes={shapes} baseColor={baseColor} setBaseColor={setBaseColor} personal={personal} updatePersonal={updatePersonal} image={overlay} canvas={canvasBackground} colourFor={colourFor} setColourFor={setColourFor} onPickColour={pickColour} />
              <Layers shapes={shapes} getShapes={getShapes} report={report} baseColor={baseColor} personal={personal} image={overlay} onRowMenu={onRowMenu} />
            </aside>
          ) : (
            <div className="be-side be-side--closed">
              <button className="bv-btn bv-btn--icon" type="button" aria-label="Show the shape and layers panel" title="Show the shape and layers panel" onClick={() => setSideOpen(true)}>
                <Icon name="panelRight" />
              </button>
            </div>
          )}
        </div>
      )}

      {helpOpen && (
        <HelpPanel
          keymap={keymap}
          onClose={closeHelp}
          onShortcuts={() => {
            setHelpOpen(false);
            setShortcutsOpen(true);
          }}
          onTour={() => {
            setHelpOpen(false);
            setTourOpen(true);
          }}
        />
      )}
      {(tourOpen || (tourWanted && svgsReady)) && (
        <Tour
          phone={phone}
          onClose={() => {
            setTourOpen(false);
            setTourWanted(false);
          }}
        />
      )}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} label={menu.label} onClose={closeMenu} />}
      {renaming && (
        <RenamePopover
          x={renaming.x}
          y={renaming.y}
          value={renaming.value}
          label="Name this layer"
          placeholder="e.g. left eye"
          onClose={() => setRenaming(null)}
          onSave={(label) => {
            shapesLive.current.updateShape(renaming.index, { label: label || undefined });
            toast(label ? `Named it “${label}”` : "Name removed", { duration: 1800 });
          }}
        />
      )}
      {shortcutsOpen && <ShortcutsDialog prefs={keyPrefs} setPrefs={setKeyPrefs} onClose={() => setShortcutsOpen(false)} />}
      {phone && historyOpen && <div className="be-history-sheet">{historyPanel}</div>}
      {publishOpen && (
        <PublishDialog
          me={me}
          name={skinName.resolved()}
          shapes={visibleShapes(shapes.shapes)}
          personal={personal}
          wearErrors={(report?.wear?.errors ?? []).filter((e) => !e.adjust)}
          published={published}
          origin={origin}
          ensureDraft={ensureDraft}
          build={buildPublish}
          onPublished={onPublished}
          onClose={() => setPublishOpen(false)}
        />
      )}
      {openBox && <OpenDialog initial={openBox.initial} fromEditor onClose={() => setOpenBox(null)} onOpen={openFromBox} />}
      {exportOpen && (
        <ExportDialog
          name={skinName.resolved()}
          buildSkin={buildWearSkin}
          hiddenCount={shapes.shapes.filter((x) => x.hidden).length}
          onClose={() => setExportOpen(false)}
        />
      )}
      {wearOpen && <WearDialog buildSkin={buildWearSkin} me={me} onClose={() => setWearOpen(false)} />}
      {quickAdd && svgsReady && <QuickAdd onAdd={addShape} onClose={() => setQuickAdd(false)} recent={recent} personal={personal} />}
      <Toasts />
    </div>
  );
}

// The hints line, with this person's keys.
function Hints({ keymap }) {
  const mod = (name) => modFor(name, keymap);
  const moveMods = [
    mod("straight") && [mod("straight"), "straight line"],
    mod("lockY") && [mod("lockY"), "sideways only"],
    mod("lockX") && [mod("lockX"), "up and down only"],
    mod("noSnap") && [mod("noSnap"), "no snapping"],
  ].filter(Boolean);
  const key = (id) => keyFor(id, keymap);
  const tail = [
    key("quickAdd") && [key("quickAdd"), "adds a shape"],
    key("togglePanels") && [key("togglePanels"), "hides panels"],
  ].filter(Boolean);
  return (
    <>
      <kbd>Drag</kbd> moves
      {moveMods.length > 0 && (
        <>
          {" ("}
          {moveMods.map(([k, what], i) => (
            <span key={what}>
              {i > 0 && ", "}
              <kbd>{k}</kbd>: {what}
            </span>
          ))}
          {")"}
        </>
      )}
      {" · "}
      <kbd>corners</kbd> resize · <kbd>dot</kbd> rotates
      {mod("snapRotate") && (
        <>
          {" ("}
          <kbd>{mod("snapRotate")}</kbd>: 15°)
        </>
      )}
      {" · "}
      <kbd>Space</kbd>+drag pans
      {tail.map(([k, what]) => (
        <span key={what}>
          {" · "}
          <kbd>{k}</kbd> {what}
        </span>
      ))}
      {" · drop an image to trace"}
    </>
  );
}
