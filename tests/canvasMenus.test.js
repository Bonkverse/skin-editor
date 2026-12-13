// src/beta/canvasMenus.js: what each right-click menu holds (2026-12-13).
import assert from "node:assert/strict";
import { test } from "node:test";
import { imageMenu, shapeMenu, targetHeading, viewMenu } from "../src/beta/canvasMenus.js";

const noop = () => {};
const doAll = new Proxy({}, { get: () => noop });
const base = { names: ["Circle"], locked: false, hidden: false, single: true, atTop: false, atBottom: false, key: (a) => ({ copy: "Ctrl+C", cut: "Ctrl+X" })[a] ?? null, hasClipboard: true, copiedColour: null, do: doAll };
// Every action, wherever it sits: rows, the icon row and submenus.
const flat = (items) => items.flatMap((i) => (typeof i === "string" ? [] : i.icons ? i.icons : Array.isArray(i.sub) ? [i, ...flat(i.sub)] : [i]));
const item = (items, label) => flat(items).find((i) => i.label === label);

test("the heading names the shape, or how many", () => {
  assert.equal(targetHeading(["Circle"]), "Circle");
  assert.equal(targetHeading(["left eye", "Circle", "Smile"]), "left eye and 2 more");
});

test("a shape's menu: an icon row, Arrange and Transform submenus, then rows", () => {
  const items = shapeMenu(base);
  assert.deepEqual(items[1].icons.map((i) => i.label), ["Cut", "Copy", "Paste", "Duplicate", "Delete"]);
  assert.deepEqual(items[1].icons.map((i) => i.icon), ["cut", "copy", "paste", "duplicate", "trash"]);
  const rows = items.filter((i) => i.label).map((i) => i.label);
  assert.deepEqual(rows, ["Arrange", "Transform", "Hide", "Lock", "Rename…", "Copy colour", "Paste colour"]);
  assert.deepEqual(item(items, "Arrange").sub.map((i) => i.label), ["Bring to front", "Bring forward", "Send backward", "Send to back"]);
  assert.deepEqual(item(items, "Transform").sub.filter((i) => i.label).map((i) => i.label), ["Flip horizontally", "Flip vertically", "Rotate 90°", "Reset rotation", "Reset size"]);
  assert.equal(item(items, "Copy").hint, "Ctrl+C");
  assert.equal(item(items, "Delete").danger, true);
  assert.equal(item(items, "Paste colour").disabled, true);
  assert.equal(item(items, "Paste colour").why, "Copy a colour first");
});

test("the shape menu stays short (owner, 2026-12-13: 'too big')", () => {
  // Visible rows when it opens: heading, icon row and the rows; dividers don't count.
  const rows = shapeMenu(base).filter((i) => i !== "-").length;
  assert.ok(rows <= 10, `${rows} rows`);
});

test("disabled items say why", () => {
  const locked = shapeMenu({ ...base, locked: true, hidden: true });
  assert.equal(item(locked, "Cut").disabled, true);
  assert.equal(item(locked, "Transform").disabled, true);
  assert.equal(item(locked, "Transform").why, "Unlock it first");
  assert.equal(item(locked, "Cut").why, "Unlock it first");
  assert.equal(item(locked, "Unlock").disabled, undefined);
  assert.ok(item(locked, "Show"));
  const many = shapeMenu({ ...base, single: false, names: ["a", "b"] });
  assert.equal(item(many, "Rename…").why, "One shape at a time");
  assert.equal(item(many, "Bring forward").disabled, true);
  assert.equal(item(many, "Bring to front").disabled, false);
  const top = shapeMenu({ ...base, atTop: true });
  assert.equal(item(top, "Bring to front").why, "Already on top");
  assert.equal(item(shapeMenu({ ...base, hasClipboard: false }), "Paste").why, "Copy a shape first");
  assert.equal(item(shapeMenu({ ...base, copiedColour: "#ff0000" }), "Paste colour").swatch, "#ff0000");
});

test("an empty spot: view things only, the image item depends on having one", () => {
  const ctx = { onBall: true, hasImage: false, imageVisible: false, panelsOpen: true, previewOpen: false, key: () => null, do: doAll };
  const without = viewMenu(ctx).filter((i) => i.label).map((i) => i.label);
  assert.ok(without.includes("Add a reference image…"));
  assert.ok(without.includes("Ball colour…") && without.includes("Canvas colour…") && without.includes("Hide panels"));
  const withImage = viewMenu({ ...ctx, hasImage: true, imageVisible: true, panelsOpen: false }).map((i) => i.label);
  assert.ok(withImage.includes("Edit the reference image") && withImage.includes("Hide the reference image") && withImage.includes("Show panels"));
  assert.equal(viewMenu(ctx)[0].heading, "The ball");
  assert.equal(viewMenu({ ...ctx, onBall: false })[0].heading, "View");
});

test("the image menu asks before removing", () => {
  const items = imageMenu({ visible: true, behind: false, key: () => "O", do: doAll });
  const remove = item(items, "Remove…");
  const confirm = remove.next();
  assert.match(confirm[0].text, /Remove the reference image/);
  assert.equal(confirm[1].danger, true);
  assert.ok(item(items, "Send behind the shapes"));
});
