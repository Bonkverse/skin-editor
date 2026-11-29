// The shape catalog (names, tags, category sets) and shape search.
import assert from "node:assert/strict";
import { test } from "node:test";
import { NAMES, SETS, DEFAULT_SET, shapeName } from "../src/engine/shapes/catalog.js";
import { TOTAL_BONK_SHAPES } from "../src/engine/bonk/constants.js";
import { searchShapes } from "../src/beta/shapeSearch.js";

const ALL = Array.from({ length: TOTAL_BONK_SHAPES }, (_, i) => i + 1);

test("every shape has a unique name and some lower-case tags", () => {
  const seen = new Map();
  for (const id of ALL) {
    const [name, tags] = NAMES[id] ?? [];
    assert.ok(name, `shape ${id} has a name`);
    assert.ok(tags.length > 0, `shape ${id} has tags`);
    for (const t of tags) assert.equal(t, t.toLowerCase(), `shape ${id} tag ${t}`);
    assert.ok(!seen.has(name), `"${name}" is used by ${seen.get(name)} and ${id}`);
    seen.set(name, id);
  }
  assert.equal(Object.keys(NAMES).length, TOTAL_BONK_SHAPES);
  assert.equal(shapeName(999), "Shape 999");
});

test("every set's categories hold real shapes, no repeats within a category", () => {
  assert.ok(DEFAULT_SET in SETS);
  for (const [setId, set] of Object.entries(SETS)) {
    const ids = new Set();
    for (const c of set.categories) {
      assert.ok(!ids.has(c.id), `${setId}: category id ${c.id} repeats`);
      ids.add(c.id);
      assert.equal(new Set(c.shapes).size, c.shapes.length, `${setId}/${c.id} repeats a shape`);
      for (const id of c.shapes) assert.ok(id >= 1 && id <= TOTAL_BONK_SHAPES, `${setId}/${c.id}: ${id}`);
    }
  }
});

test("Bonkverse's set reaches every shape; BonkLeagues' has each exactly once", () => {
  const bv = new Set(SETS.bonkverse.categories.flatMap((c) => c.shapes));
  assert.deepEqual([...bv].sort((a, b) => a - b), ALL, "Bonkverse set misses a shape");
  const bl = SETS.bonkleagues.categories.flatMap((c) => c.shapes);
  assert.equal(bl.length, TOTAL_BONK_SHAPES);
  assert.deepEqual([...bl].sort((a, b) => a - b), ALL);
});

test("search finds by name, tag and number, best match first", () => {
  assert.equal(searchShapes("smile")[0], 14);
  assert.equal(searchShapes("Smile")[0], 14);
  assert.equal(searchShapes("14")[0], 14);
  assert.ok(searchShapes("1").includes(115));
  assert.equal(searchShapes("skull")[0], 91, "exact name beats Side skull");
  const eyes = searchShapes("eye");
  for (const id of [36, 25, 32, 29, 37, 40, 31]) assert.ok(eyes.includes(id), `eye search has ${id}`);
  assert.ok(eyes.indexOf(25) < eyes.indexOf(4), "a whole word 'eye' beats 'One-eyed'");
  assert.deepEqual(searchShapes("thin rect"), [75]);
  assert.ok(searchShapes("wisp").includes(115), "the common spelling finds whisps");
  assert.deepEqual(searchShapes("zzzz"), []);
  assert.equal(searchShapes("").length, TOTAL_BONK_SHAPES);
});

test("people's own names and tags are searched too", () => {
  assert.equal(searchShapes("grin face")[0], 42, "the shape named Grin");
  assert.ok(searchShapes("grin face").includes(14), "Smile is tagged grin");
  assert.deepEqual(searchShapes("bob"), []);
  assert.deepEqual(searchShapes("bob", { names: { 13: "Bob" } }), [13]);
  assert.deepEqual(searchShapes("planet", { tags: { 88: ["planet"] } }), [88]);
});
