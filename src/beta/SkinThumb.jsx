// A skin drawn the way bonk.io draws it (renderNativePreview), as an image:
// for the Skins page and the version history. From a skin code, or from an
// editor state ({ baseColor, shapes }, hidden shapes left out).
import { useEffect, useMemo, useState } from "react";
import { decodeSkinCode } from "../engine/bonk/decode/decodeSkinBrowser";
import { editorToSkin } from "../engine/bonk/convert.js";
import { visibleShapes } from "../engine/layers.js";
import { renderNativePreview } from "../engine/render/renderNativePreview.js";
import { shapesReady } from "./shapesReady.js";

let n = 0;

export default function SkinThumb({ code, state, size = 56, className = "" }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    shapesReady().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);
  const [prefix] = useState(() => `st${++n}`);
  const src = useMemo(() => {
    if (!ready) return null;
    try {
      const skin = state ? editorToSkin(visibleShapes(state.shapes), state.baseColor) : code ? decodeSkinCode(code) : null;
      if (!skin) return null;
      const { svg } = renderNativePreview(skin, { physical: size * 2, idPrefix: prefix });
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    } catch {
      return null;
    }
  }, [ready, code, state, size, prefix]);
  return src ? (
    <img className={`be-thumbimg ${className}`} src={src} width={size} height={size} alt="" draggable="false" />
  ) : (
    <span className={`be-thumbimg be-thumbimg--empty bv-skeleton ${className}`} style={{ width: size, height: size }} aria-hidden="true" />
  );
}
