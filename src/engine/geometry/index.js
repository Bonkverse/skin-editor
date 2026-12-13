// Headless skin geometry (engine PR 6). See skinGeometry.js.
export { shapeGeometryFromText, pathToPolygons, CURVE_STEP } from "./shapeGeometry.js";
export { fillEvenOdd, fillPaths } from "./raster.js";
export {
  BALL_RADIUS,
  layerTransform,
  layerOutline,
  boundsOf,
  skinRaster,
  visibleMask,
  skinPixels,
  maskContours,
} from "./skinGeometry.js";
