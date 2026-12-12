// Loads tests/fixtures/native/skins.json (bonk.io's own codec outputs, made
// by scripts/native-fixtures.mjs), turning {"$": "NaN"} etc. back into numbers.
import { readFileSync } from "node:fs";

const SPECIAL = { NaN, Infinity, "-Infinity": -Infinity, "-0": -0 };
const revive = (_k, v) =>
  v && typeof v === "object" && typeof v.$ === "string" && Object.keys(v).length === 1 ? SPECIAL[v.$] : v;

export const fixtures = JSON.parse(
  readFileSync(new URL("../fixtures/native/skins.json", import.meta.url), "utf8"),
  revive
).fixtures;

export const encodeCases = fixtures.filter((f) => f.input);
export const byName = (name) => {
  const f = fixtures.find((x) => x.name === name);
  if (!f) throw new Error(`no fixture ${name}`);
  return f;
};
