// renderSkinToSVGFromBonk.js
// A bonk.io skin ({ bc, layers }) → SVG. Layers are bottom→top in bonk.io and
// top→bottom in the editor; skinToEditor turns them round for renderSkinToSVG.
import { skinToEditor } from "../bonk/convert.js";
import { renderSkinToSVG } from "./renderSkinToSVG.js";

export function renderSkinToSVGFromBonk(skin) {
  const { baseColor, shapes } = skinToEditor(skin);
  return renderSkinToSVG(shapes, baseColor);
}
