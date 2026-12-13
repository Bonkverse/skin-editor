// Node: a shape's geometry from public/output_shapes/<id>.svg, cached.
// (In a browser, fetch the SVG text and use shapeGeometryFromText.)
import fs from "fs";
import path from "path";
import process from "process";
import { shapeGeometryFromText } from "./shapeGeometry.js";

const cache = new Map();

export function loadShapeGeometryNode(id) {
  if (!cache.has(id)) {
    const file = path.resolve(process.cwd(), "public/output_shapes", `${id}.svg`);
    cache.set(id, fs.existsSync(file) ? shapeGeometryFromText(fs.readFileSync(file, "utf8")) : null);
  }
  return cache.get(id);
}
