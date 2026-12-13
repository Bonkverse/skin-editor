// src/beta/publishForm.js and the draft's link to a published skin (RFC-0005 2A).
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanTag, nameProblem, publishBody, startingName, suggestTags } from "../src/beta/publishForm.js";
import { parseDraft, toDraft } from "../src/beta/draft.js";

const shape = (id) => ({ id, x: 0, y: 0, angle: 0, scale: 1, color: "#000000" });

test("names follow the server's rule", () => {
  assert.equal(nameProblem("Fire Skull_2"), null);
  assert.match(nameProblem("  "), /Give the skin a name/);
  assert.match(nameProblem("Fire-skull!"), /letters, numbers, spaces and underscores/);
});

test("the form starts with the skin's name, else its published name", () => {
  assert.equal(startingName("Zoinks", { id: 1, name: "Old Name" }), "Zoinks");
  assert.equal(startingName("Untitled Skin", { id: 1, name: "Best Skin of All Time" }), "Best Skin of All Time");
  assert.equal(startingName("  ", { id: 1, name: "Best Skin of All Time" }), "Best Skin of All Time");
  assert.equal(startingName("Untitled Skin", null), "");
  assert.equal(startingName("Untitled Skin", { id: 1, name: "" }), "");
});

test("tags are tidied like the server does", () => {
  assert.equal(cleanTag("  Barbed   Wire "), "barbed wire");
  assert.equal(cleanTag("x".repeat(50)).length, 40);
});

test("suggested tags come from the shapes, most used first, top shape first on ties", () => {
  // 13 Circle (circle, round, dot…) is on top; 14 Smile (mouth, smile, grin…).
  // Up to 3 tags per shape, so one shape doesn't fill the list.
  const tags = suggestTags([shape(13), shape(14), shape(13)]);
  assert.deepEqual(tags, ["circle", "round", "dot", "mouth", "smile", "grin"]);
});

test("the person's own tags for a shape come first", () => {
  const tags = suggestTags([shape(14)], { tags: { 14: ["My Grin"] } });
  assert.equal(tags[0], "my grin");
});

test("a tag on nearly every shape of a big skin isn't suggested", () => {
  // Shapes 8, 10, 11 and 7 are all wire; "wire" is on every one of them.
  const tags = suggestTags([shape(7), shape(8), shape(10), shape(11)]);
  assert.ok(!tags.includes("wire"));
  assert.equal(suggestTags([], {}).length, 0);
});

test("the form data has the fields the server reads", async () => {
  const fd = publishBody({ name: " Fire ", code: "abc", svg: "<svg/>", tags: ["fire"], update: 42 });
  assert.equal(fd.get("skin_name"), "Fire");
  assert.equal(fd.get("skin_code"), "abc");
  assert.equal(fd.get("tags"), '["fire"]');
  assert.equal(fd.get("update"), "42");
  assert.equal(await fd.get("svg").text(), "<svg/>");
  const plain = publishBody({ name: "a", code: "c", svg: "", tags: null });
  assert.equal(plain.get("update"), null);
  assert.equal(plain.get("tags"), null); // an update that leaves the tags alone
});

test("the draft remembers the published skin it's linked to", () => {
  const base = { name: "A", baseColor: "#448aff", shapes: [shape(13)] };
  assert.deepEqual(parseDraft(JSON.stringify(toDraft({ ...base, published: { id: 7, name: "A" } }))).published, { id: 7, name: "A" });
  assert.equal(parseDraft(JSON.stringify(toDraft(base))).published, null);
  const bad = { ...toDraft(base), published: { id: "7" } };
  assert.equal(parseDraft(JSON.stringify(bad)).published, null);
});
