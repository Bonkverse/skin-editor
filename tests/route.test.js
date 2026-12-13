// src/beta/route.js and src/beta/when.js (Skins page and history, 2026-12-12).
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRoute, routeSearch } from "../src/beta/route.js";
import { ago, dayHeading } from "../src/beta/when.js";

test("addresses → routes → addresses", () => {
  assert.deepEqual(parseRoute(""), { view: "home" });
  assert.deepEqual(parseRoute("?draft=12"), { view: "edit", draft: 12, history: false });
  assert.deepEqual(parseRoute("?draft=12&history"), { view: "edit", draft: 12, history: true });
  assert.deepEqual(parseRoute("?new"), { view: "edit", isNew: true });
  assert.deepEqual(parseRoute("?edit"), { view: "edit" });
  assert.deepEqual(parseRoute("?skin=abc%2B&published=7&name=Best%20Skin"), { view: "edit", skin: "abc+", published: 7, name: "Best Skin", from: null, bl: null });
  assert.deepEqual(parseRoute("?skin=abc"), { view: "edit", skin: "abc", published: null, name: null, from: null, bl: null });
  assert.equal(routeSearch({ view: "edit", skin: "abc", published: 7, name: "Best Skin" }), "?skin=abc&published=7&name=Best%20Skin");
  // Junk ids fall back to the Skins page rather than a broken editor.
  assert.deepEqual(parseRoute("?draft=abc"), { view: "home" });
  for (const r of ["", "?draft=12", "?draft=12&history", "?new", "?edit"]) assert.equal(routeSearch(parseRoute(r)), r);
});

test("when, in words", () => {
  const now = new Date(2026, 11, 12, 15, 0);
  assert.equal(ago(new Date(2026, 11, 12, 14, 59, 30), now), "Just now");
  assert.equal(ago(new Date(2026, 11, 12, 14, 55), now), "5 min ago");
  assert.match(ago(new Date(2026, 11, 12, 9, 5), now), /9:05/);
  assert.equal(ago(new Date(2026, 11, 11, 20, 0), now), "Yesterday");
  assert.match(ago(new Date(2026, 10, 3), now), /Nov 3$/);
  assert.match(ago(new Date(2025, 10, 3), now), /2025/);
  assert.equal(dayHeading(new Date(2026, 11, 12, 1), now), "Today");
  assert.equal(dayHeading(new Date(2026, 11, 11, 23), now), "Yesterday");
  assert.equal(dayHeading(new Date(2026, 11, 9), now), new Date(2026, 11, 9).toLocaleDateString([], { weekday: "long" }));
  assert.match(dayHeading(new Date(2026, 9, 1), now), /October 1/);
});

test("a skin opened from someone else's carries where it came from (remix credit)", () => {
  assert.equal(parseRoute("?skin=abc&from=12").from, 12);
  assert.equal(parseRoute("?skin=abc&from=x").from, null);
  assert.equal(parseRoute("?skin=abc&bl=https%3A%2F%2Fbonkleagues.io%2Fs%2FAbC1234").bl, "https://bonkleagues.io/s/AbC1234");
  assert.equal(parseRoute("?skin=abc&bl=https%3A%2F%2Fevil.example%2F").bl, null);
  const back = routeSearch({ view: "edit", skin: "a+b/c=", from: 12, bl: "https://bonkleagues.io/s/AbC1234" });
  assert.equal(back, "?skin=a%2Bb%2Fc%3D&from=12&bl=https%3A%2F%2Fbonkleagues.io%2Fs%2FAbC1234");
  assert.deepEqual(parseRoute(back), { view: "edit", skin: "a+b/c=", published: null, name: null, from: 12, bl: "https://bonkleagues.io/s/AbC1234" });
});
