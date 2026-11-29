// src/beta/personal.js: "Mine" — own categories, names and tags.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY, LIMITS, addCategory, deleteCategory, displayName, parsePersonal, parseTags,
  readPersonal, renameCategory, setName, setTags, toggleInCategory, writePersonal,
} from "../src/beta/personal.js";
import { searchShapes } from "../src/beta/shapeSearch.js";

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test("names: own name shows, the Bonkverse name typed back or blank removes it", () => {
  let p = setName(EMPTY, 14, "  Big   grin ");
  assert.equal(displayName(14, p), "Big grin");
  assert.equal(displayName(13, p), "Circle");
  assert.deepEqual(setName(p, 14, "Smile").names, {});
  assert.deepEqual(setName(p, 14, "").names, {});
  assert.equal(setName(EMPTY, 14, "x".repeat(99)).names[14].length, LIMITS.name);
});

test("tags: comma separated, trimmed, lower case, no repeats", () => {
  assert.deepEqual(parseTags(" Cheek, blush,,cheek , BIG grin "), ["cheek", "blush", "big grin"]);
  assert.deepEqual(setTags(EMPTY, 14, "a, b").tags, { 14: ["a", "b"] });
  assert.deepEqual(setTags(setTags(EMPTY, 14, "a"), 14, " , ").tags, {});
});

test("categories: add, toggle shapes in and out, rename, delete", () => {
  let [p, id] = addCategory(EMPTY, "Cute faces", [14, 999]);
  assert.ok(id);
  assert.deepEqual(p.categories[0], { id, name: "Cute faces", shapes: [14] });
  p = toggleInCategory(p, id, 36);
  p = toggleInCategory(p, id, 14);
  assert.deepEqual(p.categories[0].shapes, [36]);
  p = renameCategory(p, id, "Eyes I like");
  assert.equal(p.categories[0].name, "Eyes I like");
  assert.equal(renameCategory(p, id, "   ").categories[0].name, "Eyes I like");
  assert.deepEqual(deleteCategory(p, id).categories, []);
  assert.equal(addCategory(EMPTY, "  ")[1], null);
  const [, id2] = addCategory(p, "Another");
  assert.notEqual(id, id2);
});

test("saved and read back; bad data is dropped, not trusted", () => {
  const storage = memoryStorage();
  let [p] = addCategory(EMPTY, "Mine", [1, 2]);
  p = setTags(setName(p, 14, "Grin"), 14, "cheek");
  assert.equal(writePersonal(p, storage), true);
  assert.deepEqual(readPersonal(storage), p);

  assert.deepEqual(parsePersonal("nope"), EMPTY);
  assert.deepEqual(parsePersonal(JSON.stringify({ v: 2 })), EMPTY);
  const messy = parsePersonal(JSON.stringify({
    v: 1,
    names: { 14: "ok", 999: "no", abc: "no", 13: "   " },
    tags: { 14: ["A", "a"], 15: "not a list" },
    categories: [{ id: "x", name: "One", shapes: [1, 1, 500, "2"] }, { id: "x", name: "Dup" }, { id: 5, name: "Bad id" }, { id: "y", name: " " }],
  }));
  assert.deepEqual(messy.names, { 14: "ok" });
  assert.deepEqual(messy.tags, { 14: ["a"] });
  assert.deepEqual(messy.categories, [{ id: "x", name: "One", shapes: [1] }]);
});

test("own names and tags are searchable", () => {
  let p = setTags(setName(EMPTY, 13, "Blush dot"), 36, "peeper");
  assert.equal(searchShapes("blush", p)[0], 13);
  assert.deepEqual(searchShapes("peeper", p), [36]);
});
