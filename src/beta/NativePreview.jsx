// The bonk.io preview card (engine PR 5, owner 2026-12-12): the skin in every
// place bonk.io shows one, drawn the way bonk draws it, from the final skin
// code (hidden shapes left out, values read back as float32 and made safe).
// Each preview is drawn at bonk's pixel size and shown at its real size; the
// small ones also get a 3× zoom of those same pixels.
//
// Opens from View or with P; it only draws while open, a moment after the
// shapes stop changing.
import { memo, useEffect, useRef, useState } from "react";
import { encodeSkin } from "../engine/bonk/encodeSkin.js";
import { decodeSkinCode } from "../engine/bonk/decode/decodeSkinBrowser.js";
import { editorToSkin } from "../engine/bonk/convert.js";
import { visibleShapes } from "../engine/layers.js";
import { PREVIEW_CONTEXTS, TEAMS, physicalSize, makeSafe } from "../engine/bonk/nativePreview.js";
import { renderNativePreview } from "../engine/render/renderNativePreview.js";
import Icon from "./Icon.jsx";
import { titleWith } from "../keymap.js";

const ZOOM_BELOW = 40; // CSS px: previews smaller than this also get a 3× zoom
const hex = (n) => `#${n.toString(16).padStart(6, "0")}`;

/** One context drawn into a canvas at bonk's pixel size. */
function Preview({ skin, context, team, dpr }) {
  const canvas = useRef(null);
  const zoom = useRef(null);
  const [skipped, setSkipped] = useState(0);
  const physical = Math.round(physicalSize(context, dpr));

  useEffect(() => {
    let cancelled = false;
    const { svg, skipped: s } = renderNativePreview(skin, {
      physical,
      team,
      shadow: context.shadow,
      idPrefix: `bvp-${context.key}`,
    });
    setSkipped(s.tooSmall);
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      for (const c of [canvas.current, zoom.current]) {
        if (!c) continue;
        const ctx = c.getContext("2d");
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, physical, physical);
      }
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return () => {
      cancelled = true;
    };
  }, [skin, team, physical, context]);

  return (
    <figure className="be-preview__item">
      <div className="be-preview__images">
        <canvas
          ref={canvas}
          width={physical}
          height={physical}
          style={{ width: context.size, height: context.size }}
          aria-label={`${context.label}, ${context.size} px`}
          role="img"
        />
        {context.size < ZOOM_BELOW && (
          <canvas
            ref={zoom}
            className="be-preview__zoom"
            width={physical}
            height={physical}
            style={{ width: context.size * 3, height: context.size * 3 }}
            aria-hidden="true"
            title="3× zoom of the same pixels"
          />
        )}
      </div>
      <figcaption>
        <span>{context.label}</span>
        <span className="be-meta">{context.size} px</span>
        {skipped > 0 && (
          <span className="be-preview__skip" title="bonk.io skips shapes this small at this size">
            {skipped} too small
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function NativePreview({ shapes, baseColor, onClose }) {
  const [team, setTeam] = useState(1);
  const [skin, setSkin] = useState(null);
  const [count, setCount] = useState(0);
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

  // The skin exactly as bonk.io would load it, a moment after edits stop.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const visible = visibleShapes(shapes);
        const code = encodeSkin(editorToSkin(visible, baseColor));
        setSkin(makeSafe(decodeSkinCode(code)));
        setCount(visible.length);
      } catch {
        setSkin(null);
      }
    }, 150);
    return () => clearTimeout(t);
  }, [shapes, baseColor]);

  return (
    <section className="be-preview" aria-label="bonk.io preview">
      <div className="be-preview__head">
        <h2 className="be-panel-title">bonk.io preview</h2>
        <div className="be-preview__teams" role="radiogroup" aria-label="Team">
          {TEAMS.map((t) => (
            <button
              key={t.team}
              type="button"
              role="radio"
              aria-checked={team === t.team}
              className="be-preview__team"
              onClick={() => setTeam(t.team)}
              title={t.hue == null ? "No team: the skin's own colours" : `${t.label} team: every colour takes the team's hue`}
            >
              {t.ring != null && <span className="be-preview__dot" style={{ background: hex(t.ring) }} aria-hidden="true" />}
              {t.label}
            </button>
          ))}
        </div>
        <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label={titleWith("Close the preview", "preview")} title={titleWith("Close", "preview")} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {count > 16 && (
        <p className="be-preview__note" role="status">
          {count} shapes: other players see only your base colour, and Wear won't send it. These previews show what you'd see yourself.
        </p>
      )}
      <div className="be-preview__row">
        {skin ? (
          PREVIEW_CONTEXTS.map((c) => <Preview key={c.key} skin={skin} context={c} team={team} dpr={dpr} />)
        ) : (
          <p className="be-panel-note">Drawing…</p>
        )}
      </div>
      <p className="be-meta be-preview__foot">
        Drawn the way bonk.io draws it: from the skin code, negative scales un-flipped, shapes past 9999 left out, and shapes too small
        for a size skipped.
      </p>
    </section>
  );
}

export default memo(NativePreview);
