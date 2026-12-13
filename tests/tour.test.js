// src/beta/tourSteps.js: the first-visit tour (RFC-0005 1G).
import assert from "node:assert/strict";
import { test } from "node:test";
import { placeCard, readTourDone, tourSteps } from "../src/beta/tourSteps.js";
import { bindDrag, bindKey, choosePreset, keymapFromPrefs, setKeymap, titleWith, matchAction } from "../src/keymap.js";

const view = { w: 1440, h: 900 };
const card = { w: 300, h: 160 };
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

test("the card goes beside a target when there's room, and stays on screen", () => {
  // Shapes panel on the left: card to its right.
  assert.deepEqual(placeCard(rect(12, 120, 272, 700), card, view), { left: 296, top: 120 });
  // Side panel on the right: card to its left.
  assert.deepEqual(placeCard(rect(1112, 120, 316, 700), card, view), { left: 800, top: 120 });
  // The canvas (big): centred near its top, clear of floating panels.
  assert.deepEqual(placeCard(rect(0, 100, 1440, 800), card, view), { left: 570, top: 148 });
  // A button near the top-right on a phone: below it, pulled back on screen.
  assert.deepEqual(placeCard(rect(300, 10, 60, 36), card, { w: 390, h: 800 }), { left: 78, top: 58 });
  // At the bottom with no room below: above it.
  const p = placeCard(rect(40, 740, 310, 50), card, { w: 390, h: 800 });
  assert.equal(p.top, 740 - 160 - 12);
});

test("the tour isn't marked done without storage", () => {
  assert.equal(readTourDone(), false);
});

test("tour steps use this person's keys", () => {
  setKeymap(keymapFromPrefs(choosePreset("bonkverse")));
  let steps = tourSteps();
  assert.equal(steps.length, 5);
  assert.match(steps[0].text, /press Q/);
  assert.match(steps[1].text, /hold Shift for 15° steps/);
  assert.match(steps[4].text, /Press \? or click here/);
  assert.match(steps[4].phoneText, /Tap here/);

  let p = bindKey(choosePreset("bonkverse"), "quickAdd", "A", 0).prefs;
  p = bindDrag(p, "snapRotate", null).prefs;
  setKeymap(keymapFromPrefs(p));
  steps = tourSteps();
  assert.match(steps[0].text, /press A/);
  assert.doesNotMatch(steps[1].text, /15°/);
  setKeymap(null);
});

test("? opens help; titles list the keys", () => {
  setKeymap(null);
  assert.equal(matchAction({ key: "?", code: "Slash", shiftKey: true, ctrlKey: false, metaKey: false, altKey: false }).action, "help");
  assert.equal(titleWith("Back to the shapes", "deselect", "editImage"), "Back to the shapes · Esc or O");
  const km = keymapFromPrefs({ preset: "bonkverse", keys: { editImage: [] } });
  setKeymap(km);
  assert.equal(titleWith("Edit image", "editImage"), "Edit image");
  setKeymap(null);
});
