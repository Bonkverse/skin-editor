// The beta editor (RFC-0005): one Bonkverse look, and bonk-unit fields that
// round-trip.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { shapeFields, fieldPatch } from "../src/beta/units.js";
import { BONK_UNIT_PX } from "../src/engine/bonk/constants.js";

test("surface colours aren't used for text (they're backgrounds in tokens.css)", () => {
  // --bv-success is a dark green surface in the default theme: as text it
  // vanished (the Skins page's "Published" badge, 2026-12-13).
  const css = fs.readFileSync("src/beta/beta.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const text = css.match(/(?<![-\w])color:\s*var\(--bv-(success|inset|card|selected|hover|input)\)/g) ?? [];
  assert.deepEqual(text, []);
});

test("beta.css uses only Bonkverse/ui tokens for colours and fonts", () => {
  const css = fs.readFileSync("src/beta/beta.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b/gi) ?? [], [], "hex colours");
  assert.deepEqual(css.match(/\b(rgba?|hsla?|oklch)\(/gi) ?? [], [], "colour functions");
  for (const m of css.matchAll(/font-family:\s*([^;]+);/g)) {
    assert.match(m[1].trim(), /^(inherit|var\(--bv-(font|mono)\))$/, `font-family: ${m[1]}`);
  }
});

test("the inspector shows bonk units and degrees, and edits round-trip", () => {
  const s = { x: 2 * BONK_UNIT_PX, y: -3.5 * BONK_UNIT_PX, scale: 0.25 * BONK_UNIT_PX, angle: Math.PI / 2 };
  assert.deepEqual(shapeFields(s), { x: 2, y: -3.5, scale: 0.25, angle: 90 });
  for (const [field, value] of Object.entries(shapeFields(s))) {
    const back = shapeFields({ ...s, ...fieldPatch(field, value) });
    assert.equal(back[field], value, field);
  }
});
