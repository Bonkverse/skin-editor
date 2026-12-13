// Native compatibility (docs/skin-engine-ai-roadmap.md, phase 0 PR 1).
//
// tests/fixtures/native/skins.json holds bonk.io's own outputs: codes its
// Skin.toString wrote, and what its Skin.fromString read back, before and
// after makeSafe (scripts/native-fixtures.mjs). tests/native/oracle.js is a
// second, independent reading of docs/bonk-skin-specification.md.
//
// 1. The oracle must agree with bonk's outputs (so the spec is right).
// 2. Bonkverse must agree with bonk's outputs (not only with itself).
// 3. Known gaps from docs/native-compatibility-audit.md are `todo` tests:
//    they run and report, but don't fail the suite, until the PR that fixes
//    them turns them into normal tests. This PR changes no behaviour.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";

import { fixtures, encodeCases, byName } from "./native/fixtures.js";
import { oracleEncode, oracleSafe, oracleFromObjectKeeps, DEFAULT_BC } from "./native/oracle.js";
import { encodeSkin } from "../src/engine/bonk/encodeSkin.js";
import { decodeSkinCode } from "../src/engine/bonk/decode/decodeSkinNode.js";
import { skinToEditor, editorToSkin, bonkLayerToShape } from "../src/engine/bonk/convert.js";
import { editorShapeIssues } from "../src/engine/bonk/validate.js";
import { nativeSkinIssues, encodeWearable, NotWearableError, describeAdjusted } from "../src/engine/bonk/native.js";

// Codes bonk can't read (it falls back to its defaults).
const UNREADABLE = ["blank", "garbage", "truncated"];
// Fixtures with colours outside 0..0xffffff (bonk reads them signed).
const SIGNED_COLOUR = ["out-of-range", "one-bad-field-each"];
const readable = fixtures.filter((f) => !UNREADABLE.includes(f.name));

test("the fixtures cover every shape ID, 0/16/17 layers, sparse and legacy codes", () => {
  const ids = new Set(encodeCases.flatMap((f) => f.input.layers.map((l) => l.id)));
  for (let id = 1; id <= 115; id++) assert.ok(ids.has(id), `shape ${id}`);
  for (const name of ["empty", "16-layers", "17-layers", "legacy-v1", "sparse-two-digit", "sparse-and-dense", "empty-dense-slots"]) {
    assert.ok(byName(name));
  }
});

// ── 1. The oracle agrees with bonk ─────────────────────────────────────────

test("the reference encoder writes exactly the codes bonk wrote", () => {
  for (const f of encodeCases) assert.equal(oracleEncode(f.input), f.code, f.name);
});

test("the reference makeSafe gives the values bonk kept", () => {
  for (const f of fixtures) assert.deepEqual(oracleSafe(f.raw), f.safe, f.name);
});

test("the reference fromObject keeps 0..16 layers and drops more, like bonk", () => {
  for (const f of encodeCases) assert.equal(oracleFromObjectKeeps(f.input.layers), f.fromObject, f.name);
  assert.equal(byName("17-layers").fromObject, 0);
});

test("codes without a base colour get bonk's default, #448aff", () => {
  assert.equal(byName("legacy-v1").safe.bc, DEFAULT_BC);
});

// ── 2. Bonkverse agrees with bonk ──────────────────────────────────────────

test("Bonkverse's encoder writes every skin byte for byte like bonk", () => {
  for (const f of encodeCases) assert.equal(encodeSkin(f.input), f.code, f.name);
});

test("Bonkverse's decoder reads every code to the values bonk read", () => {
  for (const f of readable) {
    // deepStrictEqual compares numbers with Object.is: NaN, -0 and float32 values must match exactly.
    assert.deepStrictEqual(decodeSkinCode(f.code), f.raw, f.name);
  }
});

test("Bonkverse's decoder keeps sparse layers in bonk's order", () => {
  const ids = (s) => s.layers.map((l) => l.id);
  assert.deepEqual(ids(decodeSkinCode(byName("sparse-and-dense").code)), ids(byName("sparse-and-dense").raw));
  assert.deepEqual(ids(decodeSkinCode(byName("sparse-and-dense").code)), [13, 85, 42]);
});

test("codes bonk can't read are errors in Bonkverse, not empty skins", () => {
  // bonk quietly gives the default skin; an importer should say the code is bad.
  for (const name of UNREADABLE) {
    assert.deepEqual(byName(name).safe, { bc: DEFAULT_BC, layers: [] }, name);
    assert.throws(() => decodeSkinCode(byName(name).code), name);
  }
});

test("re-encoding a decoded code gives bonk's bytes back (no conversion in between)", () => {
  for (const f of encodeCases) {
    assert.equal(encodeSkin(decodeSkinCode(f.code)), f.code, f.name);
  }
});

// ── 3. Known gaps (docs/native-compatibility-audit.md) ─────────────────────

const f32 = (v) => Math.fround(v);
const sameF32 = (a, b) => Object.is(f32(a), f32(b));

test("an unedited import exports the same float32 values", () => {
    for (const f of readable) {
      if (SIGNED_COLOUR.includes(f.name)) continue;
      const skin = decodeSkinCode(f.code);
      const editor = skinToEditor(skin);
      const back = editorToSkin(editor.shapes, editor.baseColor);
      skin.layers.forEach((l, i) => {
        for (const k of ["scale", "angle", "x", "y"]) {
          assert.ok(sameF32(back.layers[i][k], l[k]), `${f.name} layer ${i} ${k}: ${l[k]} → ${back.layers[i][k]}`);
        }
      });
    }
});

test("an unedited import encodes to bonk's exact bytes after going through the editor", () => {
  for (const f of encodeCases) {
    if (f.input.layers.some((l) => !(l.color >= 0 && l.color <= 0xffffff))) continue; // invalid colours aren't editor colours
    if (!(f.input.bc >= 0 && f.input.bc <= 0xffffff)) continue;
    const editor = skinToEditor(decodeSkinCode(f.code));
    assert.equal(encodeSkin(editorToSkin(editor.shapes, editor.baseColor)), f.code, f.name);
  }
});

test("invalid colours decode as bonk reads them (signed, e.g. -1)", () => {
  for (const name of SIGNED_COLOUR) assert.deepStrictEqual(decodeSkinCode(byName(name).code), byName(name).raw, name);
});

test("the wearable check reports an error for every value bonk's makeSafe would change", () => {
  for (const f of fixtures) {
    const issues = nativeSkinIssues(f.raw);
    f.raw.layers.forEach((l, i) => {
      if (isDeepStrictEqual(l, f.safe.layers[i])) return;
      assert.ok(issues.errors.some((e) => e.layer === i), `${f.name} layer ${i}: ${JSON.stringify(l)}`);
    });
    if (f.raw.bc !== f.safe.bc) assert.ok(issues.errors.some((e) => e.field === "bc"), `${f.name} bc`);
  }
});

test("a skin is wearable exactly when bonk keeps it as is and other players see its layers", () => {
  for (const f of fixtures) {
    const unchanged = isDeepStrictEqual(f.raw, f.safe);
    const seen = f.raw.layers.length <= 16;
    assert.equal(nativeSkinIssues(f.raw).ok, unchanged && seen, f.name);
  }
});

test("the editor's checks also catch NaN and Infinity", () => {
  for (const name of ["non-finite", "one-bad-field-each"]) {
    byName(name).raw.layers.forEach((l, i) => {
      const bad = [l.scale, l.angle, l.x, l.y].some((v) => !Number.isFinite(v));
      if (!bad) return;
      assert.ok(editorShapeIssues(bonkLayerToShape(l), null).some((x) => x.level === "error"), `${name} layer ${i}`);
    });
  }
});

test("both checks warn when bonk's renderer would skip a layer (|x| or |y| over 9999)", () => {
  const far = byName("position-limits").raw.layers.find((l) => l.x === 10000);
  assert.ok(editorShapeIssues(bonkLayerToShape(far), null).some((x) => x.code === "undrawn"));
  const issues = nativeSkinIssues({ bc: 0, layers: [far] });
  assert.equal(issues.ok, true); // kept, just not drawn: still wearable
  assert.ok(issues.warnings.some((w) => w.code === "undrawn"));
});

test("Wear's encoder refuses 17+ layers (and so 64+); the draft encoder still writes them", () => {
  for (const name of ["17-layers", "64-layers"]) {
    assert.throws(() => encodeWearable(byName(name).input), NotWearableError, name);
    assert.equal(encodeSkin(byName(name).input), byName(name).code, name);
  }
  assert.equal(encodeWearable(byName("16-layers").input), byName("16-layers").code);
});

// RFC-0005 2D (owner, 2026-12-13): a number past bonk's limit is reset, but
// the skin can still be worn, with a warning, in the beta and on the site.
const plain = { id: 1, scale: 1, angle: 0, x: 0, y: 0, flipX: false, flipY: false, color: 0x112233 };

test("a number past a limit is adjusted: wearable in the beta, still not ok for the current editor", () => {
  for (const change of [{ scale: 11 }, { angle: -10000 }, { x: 100000 }, { y: -100000 }]) {
    const skin = { bc: 0, layers: [plain, { ...plain, ...change }] };
    const issues = nativeSkinIssues(skin);
    assert.equal(issues.ok, false, JSON.stringify(change));
    assert.equal(issues.wearable, true, JSON.stringify(change));
    assert.equal(issues.adjusted.length, 1);
    assert.throws(() => encodeWearable(skin), NotWearableError); // current editor: unchanged
    assert.equal(encodeWearable(skin, { allowAdjusted: true }), encodeSkin(skin));
    assert.equal(describeAdjusted(issues), "bonk.io adjusts shape 2 (too big, too small or too far out), so it may not look exactly as shown");
  }
});

test("values that aren't numbers, and 17+ shapes, stay unwearable even with allowAdjusted", () => {
  for (const skin of [
    { bc: 0, layers: [{ ...plain, angle: NaN }] },
    { bc: 0, layers: [{ ...plain, x: Infinity }] },
    { bc: 0, layers: Array.from({ length: 17 }, () => ({ ...plain, scale: 20 })) },
  ]) {
    assert.equal(nativeSkinIssues(skin).wearable, false);
    assert.throws(() => encodeWearable(skin, { allowAdjusted: true }), NotWearableError);
  }
});

test("describeAdjusted counts shapes, and says nothing for a plain skin", () => {
  const two = nativeSkinIssues({ bc: 0, layers: [{ ...plain, scale: 12, x: 200000 }, { ...plain, angle: 99999 }] });
  assert.match(describeAdjusted(two), /^bonk\.io adjusts 2 shapes /);
  assert.equal(describeAdjusted(nativeSkinIssues({ bc: 0, layers: [plain] })), null);
});
