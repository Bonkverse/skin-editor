// src/beta/exportSkin.js and zip.js: exporting images (RFC-0005 2C).
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileBase, fileName, plan, skinSvg, VERSIONS } from "../src/beta/exportSkin.js";
import { crc32, zip } from "../src/beta/zip.js";

test("file names come from the skin's name", () => {
  assert.equal(fileBase("Purple Alien!! v2"), "Purple-Alien-v2");
  assert.equal(fileBase("   "), "skin");
  assert.equal(fileName("Purple Alien", 1, "png"), "Purple-Alien.png");
  assert.equal(fileName("Purple Alien", 3, "svg"), "Purple-Alien-blue.svg");
  assert.deepEqual(VERSIONS.map((v) => v.label), ["Normal", "Red", "Blue", "Green", "Yellow"]);
});

test("one version is one file; several are a zip or one image side by side", () => {
  assert.deepEqual(plan({ name: "A", format: "png", teams: [1], together: false }), { files: [{ team: 1, name: "A.png" }] });
  const zipped = plan({ name: "A", format: "png", teams: [2, 1], together: false });
  assert.deepEqual(zipped.files.map((f) => f.name), ["A.png", "A-red.png"]);
  assert.equal(zipped.zip, "A-png.zip");
  assert.deepEqual(plan({ name: "A", format: "png", teams: [1, 3], together: true }), { combined: { teams: [1, 3], name: "A-teams.png" } });
  // SVGs aren't combined.
  assert.equal(plan({ name: "A", format: "svg", teams: [1, 3], together: true }).zip, "A-svg.zip");
  assert.deepEqual(plan({ name: "A", format: "png", teams: [], together: false }), { files: [] });
});

test("the image is cropped to the ball", () => {
  const render = () => ({ svg: '<svg viewBox="-18 -18 36 36"></svg>' });
  assert.equal(skinSvg(render, {}, { size: 64, team: 1, idPrefix: "a" }), '<svg viewBox="-15 -15 30 30"></svg>');
});

test("the zip is a real zip: headers, CRCs, the directory", () => {
  assert.equal(crc32(new TextEncoder().encode("The quick brown fox jumps over the lazy dog")), 0x414fa339);
  const data = new TextEncoder().encode("hello");
  const out = zip([{ name: "a.txt", data }, { name: "b.txt", data }]);
  const view = new DataView(out.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  const end = out.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), 2);
  const dirAt = view.getUint32(end + 16, true);
  assert.equal(view.getUint32(dirAt, true), 0x02014b50);
  assert.equal(view.getUint32(14, true), crc32(data));
});
