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
