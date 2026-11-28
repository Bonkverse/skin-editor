// engine/bonk/validate.js: what bonk.io would break, drop or not draw.
import assert from "node:assert/strict";
import { test } from "node:test";
import { editorShapeIssues, validateSkin, BONK_MAX_LAYERS } from "../src/engine/bonk/validate.js";
import { BONK_UNIT_PX } from "../src/engine/bonk/constants.js";

const meta = { w: 30, h: 30 };
const cache = new Map([[13, meta]]);
const shape = (over) => ({ id: 13, scale: BONK_UNIT_PX, angle: 0, x: 0, y: 0, ...over });
const codes = (s) => editorShapeIssues(s, meta).map((i) => i.code);

test("a normal shape has no issues", () => {
  assert.deepEqual(codes(shape()), []);
});

test("scale over 10 bonk units is an error", () => {
  const issues = editorShapeIssues(shape({ scale: 11 * BONK_UNIT_PX }), meta);
  assert.equal(issues[0].code, "large");
  assert.equal(issues[0].level, "error");
});

test("a tiny shape is a warning", () => {
  assert.deepEqual(codes(shape({ scale: 0.001 * BONK_UNIT_PX })), ["small"]);
});

test("a shape entirely off the ball is a warning", () => {
  assert.deepEqual(codes(shape({ x: 2000 })), ["offcanvas"]);
});

test("more than 16 layers is not ok; 16 is", () => {
  const sixteen = Array.from({ length: BONK_MAX_LAYERS }, () => shape());
  assert.equal(validateSkin(sixteen, cache).ok, true);
  const seventeen = [...sixteen, shape()];
  const report = validateSkin(seventeen, cache);
  assert.equal(report.tooMany, true);
  assert.equal(report.ok, false);
});

test("counts add up per problem", () => {
  const report = validateSkin([shape({ x: 2000 }), shape({ scale: 11 * BONK_UNIT_PX }), shape()], cache);
  assert.deepEqual(
    [report.counts.off, report.counts.large, report.counts.small, report.errors.length, report.warnings.length],
    [1, 1, 0, 1, 1],
  );
});

test("an angle past ±9999° is an error (bonk resets it to 0); 9999° is fine", () => {
  const deg = (d) => (d * Math.PI) / 180;
  assert.deepEqual(codes(shape({ angle: deg(9999) })), []);
  const issues = editorShapeIssues(shape({ angle: deg(-10000) }), meta);
  assert.equal(issues[0].code, "angle");
  assert.equal(issues[0].level, "error");
  assert.equal(validateSkin([shape({ angle: deg(10000) })], cache).ok, false);
});
