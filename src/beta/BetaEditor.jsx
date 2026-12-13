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
import { visibleShapes } from "../engine/layers.js";

import { useShapesEditor } from "../hooks/useShapesEditor";
import { useCamera } from "../hooks/useCamera";
import { useReferenceImage } from "./useReferenceImage.js";
import { useSkinName } from "../hooks/useSkinName";
import EditorCanvas from "../canvas/EditorCanvas";
import { toast } from "../utils/toast";

import SiteHeader from "./SiteHeader.jsx";
import { useAccount } from "./useAccount.js";
import Toolbar from "./Toolbar.jsx";
import Shelf from "./Shelf.jsx";
import Inspector from "./Inspector.jsx";
import Layers from "./Layers.jsx";
import Toasts from "./Toasts.jsx";
import PhoneSheet from "./PhoneSheet.jsx";
import QuickAdd from "./QuickAdd.jsx";
import { readRecent, pushRecent, readSet, writeSet } from "./shelfPrefs.js";
import { readPersonal, writePersonal } from "./personal.js";
import { useMediaQuery } from "./useMediaQuery.js";
import { panelInsets, readLayout, togglePanels, writeLayout } from "./layoutPrefs.js";
import ViewMenu from "./ViewMenu.jsx";
import WearDialog from "./WearDialog.jsx";
import PublishDialog from "./PublishDialog.jsx";
import SkinsDialog from "./SkinsDialog.jsx";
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

/**
 * The camera that fits the whole ball in a w × h canvas with some room,
 * centred in the space between floating panels (insets in screen px).
 */
function fitCamera(w, h, insets = { left: 0, right: 0 }) {
  const free = Math.max(w - insets.left - insets.right, 120);
  const zoom = Math.max((Math.min(free, h) * 0.44) / BALL_RADIUS_PX, 0.05);
  return { x: (insets.left - insets.right) / 2, y: 0, zoom };
}

export default function BetaEditor() {
  const me = useAccount();
  const shapes = useShapesEditor();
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

  function show(draft) {
    skinName.setName(draft.name);
    setBaseColor(draft.baseColor);
    shapes.replaceShapes(draft.shapes); // a fresh undo history for each skin opened
    setPublished(draft.published ?? null);
    clearRasterCache();
    warmRasterCache(draft.shapes, svgCache);
  }

  useEffect(() => {
    if (!svgsReady) return;
    const saved = readDraft();
    const code = new URLSearchParams(location.search).get("skin");
    let opened = null;
    if (code) {
      try {
        const { baseColor: bc, shapes: fromLink } = skinToEditor(decodeSkinCode(code));
        opened = { name: DEFAULT_NAME, baseColor: bc, shapes: fromLink };
      } catch (err) {
        console.error("Couldn't open the skin in the link", err);
        toast("Couldn't open the skin in that link", { type: "error", duration: 3500 });
      }
      // Drop ?skin= so a refresh shows the autosave, not the link again.
      history.replaceState(null, "", location.pathname + location.hash);
    }
    if (opened) {
      if (!isEmptyDraft(saved) && !sameSkin(saved, opened)) writeDraft(saved, PREVIOUS_KEY);
      show(opened);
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
  latest.current = { name: skinName.resolved(), baseColor, shapes: shapes.shapes, published };
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => setSaved({ ok: writeDraft(latest.current), at: Date.now() }), 400);
    return () => clearTimeout(t);
  }, [loaded, shapes.shapes, baseColor, skinName.name, published]);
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

  // Q opens quick add, \ hides or shows the panels, P the bonk.io preview
  // (by default: the keys come from the keymap), unless someone is typing.
  useEffect(() => {
    function onKey(e) {
      const hit = matchAction(e, keymapRef.current);
      if (!hit || !["quickAdd", "togglePanels", "preview", "help", "save", "openSkins"].includes(hit.action)) return;
      // Save and Your skins work while typing too (Ctrl+S would save the page).
      if (hit.action === "save" || hit.action === "openSkins") {
        e.preventDefault();
        if (hit.action === "save") saveNowRef.current();
        else setSkinsOpen(true);
        return;
      }
      const t = document.activeElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      if (hit.action === "togglePanels") setPrefs(togglePanels(prefsRef.current));
      else if (hit.action === "preview") setPrefs({ ...prefsRef.current, preview: !prefsRef.current.preview });
      else if (hit.action === "help") setHelpOpen(true);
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
    onPreviousUploaded: () => setPrevious(null),
  });
  const cloudPush = cloud.push;
  useEffect(() => {
    if (!publishedNow.current) return;
    publishedNow.current = false;
    cloudPush("publish");
  }, [published, cloudPush]);
  const [skinsOpen, setSkinsOpen] = useState(false);
  const newSkin = useCallback(
    () => cloud.startNew({ name: DEFAULT_NAME, baseColor: DEFAULT_BASE, shapes: [], published: null }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cloud.startNew]
  );
  // Ctrl+S: keep a version now (signed in), or say where the skin is kept.
  const saveNow = useCallback(async () => {
    if (!me?.user) {
      toast("Saved in this browser. Sign in to keep drafts and versions in your account.", { type: "info", duration: 3500 });
      return;
    }
    const reply = await cloudPush("save");
    if (reply?.ok) toast(reply.version ? `Saved · version ${reply.version.number}` : "Saved", { type: "success", duration: 1800 });
  }, [me, cloudPush]);
  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;
  const overLimit = count > BONK_MAX_LAYERS;

  // The canvas and its overlays; the same on desktop and phones.
  const stage = (
      <main className="be-stage" aria-label="Canvas">
        <div className="be-stage__tools">
          <span className="be-chip-static" aria-label="Zoom">
            {Math.round(camera.camera.zoom * 100)}%
          </span>
          <button className="bv-btn be-btn--sm" type="button" onClick={fit} title="Fit the ball to the window">
            Fit
          </button>
          {!phone && <ViewMenu prefs={prefs} setPrefs={setPrefs} hints={hints} toggleHints={toggleHints} onShortcuts={openShortcuts} />}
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
          <EditorCanvas
            shapes={shapes}
            camera={camera}
            overlay={overlay}
            baseColor={baseColor}
            canvasBg="transparent"
            fill
            handles="separate"
            ghost={ghost}
          />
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
      <Toolbar shapes={shapes} buildCode={buildCode} skinName={skinName} report={report} saved={saved} compact={phone} onWear={openWear} onPublish={openPublish} onSkins={() => setSkinsOpen(true)} cloud={cloud.status} keymap={keymap} />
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
            layers={<Layers shapes={shapes} getShapes={getShapes} report={report} baseColor={baseColor} personal={personal} image={overlay} />}
            edit={<Inspector shapes={shapes} baseColor={baseColor} setBaseColor={setBaseColor} personal={personal} updatePersonal={updatePersonal} image={overlay} />}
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
          {prefs.side ? (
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
              <Inspector shapes={shapes} baseColor={baseColor} setBaseColor={setBaseColor} personal={personal} updatePersonal={updatePersonal} image={overlay} />
              <Layers shapes={shapes} getShapes={getShapes} report={report} baseColor={baseColor} personal={personal} image={overlay} />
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
      {shortcutsOpen && <ShortcutsDialog prefs={keyPrefs} setPrefs={setKeyPrefs} onClose={() => setShortcutsOpen(false)} />}
      {skinsOpen && (
        <SkinsDialog
          me={me}
          currentId={cloud.draftId}
          onOpen={cloud.open}
          onNew={newSkin}
          onRestore={cloud.restore}
          onClose={() => setSkinsOpen(false)}
        />
      )}
      {publishOpen && (
        <PublishDialog
          me={me}
          name={skinName.resolved()}
          shapes={visibleShapes(shapes.shapes)}
          personal={personal}
          wearErrors={report?.wear?.errors ?? []}
          published={published}
          build={buildPublish}
          onPublished={onPublished}
          onClose={() => setPublishOpen(false)}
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
