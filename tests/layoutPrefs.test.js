// src/beta/layoutPrefs.js: the beta's panel layout.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LAYOUT_DEFAULTS, panelInsets, parseLayout, togglePanels } from "../src/beta/layoutPrefs.js";

test("floating panels are the default; bad saved values fall back", () => {
  assert.equal(LAYOUT_DEFAULTS.layout, "floating");
  assert.deepEqual(parseLayout(null), LAYOUT_DEFAULTS);
  assert.deepEqual(parseLayout({ layout: "sideways", shapes: "no", side: false }), { ...LAYOUT_DEFAULTS, side: false });
});

test("\\ hides both panels if any is open, else shows both", () => {
  assert.deepEqual(togglePanels({ layout: "floating", shapes: true, side: false }), { layout: "floating", shapes: false, side: false });
  assert.deepEqual(togglePanels({ layout: "floating", shapes: false, side: false }), { layout: "floating", shapes: true, side: true });
});

test("the ball is fitted between open floating panels only", () => {
  assert.deepEqual(panelInsets({ layout: "floating", shapes: true, side: true }), { left: 284, right: 328 });
  assert.deepEqual(panelInsets({ layout: "floating", shapes: false, side: true }), { left: 0, right: 328 });
  assert.deepEqual(panelInsets({ layout: "docked", shapes: true, side: true }), { left: 0, right: 0 });
});

test("see-through selection: while moving at 50% by default; bad saved values fall back", async () => {
  const { GHOST_WHEN, GHOST_OPACITIES } = await import("../src/beta/layoutPrefs.js");
  assert.equal(LAYOUT_DEFAULTS.ghost, "moving");
  assert.equal(LAYOUT_DEFAULTS.ghostOpacity, 0.5);
  assert.deepEqual(parseLayout({ ghost: "sometimes", ghostOpacity: 0.3 }).ghost, "moving");
  assert.equal(parseLayout({ ghost: "selected", ghostOpacity: 0.25 }).ghostOpacity, 0.25);
  assert.ok(GHOST_WHEN.includes("off") && GHOST_OPACITIES.length === 3);
});

test("a shape's thumbnail keeps the base colour unless the shape would vanish on it (Karol #12)", async () => {
  const { thumbBackground, contrast } = await import("../src/beta/thumbColors.js");
  assert.equal(thumbBackground("#000000", "#448aff"), "#448aff"); // black on blue shows
  assert.notEqual(thumbBackground("#000000", "#111111"), "#111111"); // black on near-black: light tile
  assert.notEqual(thumbBackground("#ffffff", "#f5f5f5"), "#f5f5f5"); // white on near-white: dark tile
  assert.ok(contrast(thumbBackground("#000000", "#111111"), "#000000") > 4.5);
  assert.ok(contrast(thumbBackground("#ffffff", "#f5f5f5"), "#ffffff") > 4.5);
});
