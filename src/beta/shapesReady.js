// The 115 shapes, loaded once for the whole beta (the Skins page draws
// thumbnails with them, the editor everything else).
import { loadAllSvgs } from "../engine/shapes/loadAllSvgs.js";

let loading = null;
export function shapesReady() {
  if (!loading) loading = loadAllSvgs();
  return loading;
}
