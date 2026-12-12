// Regenerates tests/fixtures/native/skins.json from bonk.io's own Skin codec.
//
//   node scripts/native-fixtures.mjs --bonk-core <path to bonk-core.mjs>
//
// bonk-core.mjs is the bonk.io client as rebuilt in Bonkverse/ReplayRenderer
// (vendor/bonk-core.mjs). This script reads bonk's BonkView and Skin classes
// out of it at run time and is the only thing that runs them; bonk's code is
// not copied into this repo. The fixtures it writes are bonk's outputs (skin
// codes and decoded values), which the tests compare Bonkverse against.
//
// Each fixture:
//   name, note
//   input      the skin object given to bonk's Skin.toString (encode cases)
//   code       what bonk wrote for it, or a hand-built code (decode cases)
//   raw        bonk's Skin.fromString(code) before makeSafe changes values
//              (empty slots removed, as makeSafe also does)
//   safe       bonk's Skin.fromString(code) as the game keeps it (makeSafe)
//   fromObject how many layers Skin.fromObject keeps for `input` (0..16 or
//              dropped), which is how other players get your skin
// Numbers JSON can't hold are written as {"$": "NaN" | "Infinity" |
// "-Infinity" | "-0"}; tests/native/fixtures.js reads them back.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "../tests/fixtures/native/skins.json");

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
}
const corePath = arg("--bonk-core");
if (!corePath) {
  console.error("usage: node scripts/native-fixtures.mjs --bonk-core <ReplayRenderer>/vendor/bonk-core.mjs");
  process.exit(1);
}

// ── Load bonk's BonkView and Skin classes ──────────────────────────────────
function loadNative(path) {
  const src = readFileSync(path, "utf8");
  const grab = (start, end) => {
    const a = src.indexOf(start);
    const b = src.indexOf(end, a);
    if (a < 0 || b < 0) throw new Error(`can't find ${start.trim()} in ${path}`);
    return src.slice(a, b);
  };
  const view = grab("\nclass BonkView {", "\nclass Skin {"); // includes BonkView.* statics
  const skin = grab("\nclass Skin {", "\nclass Controls {");
  const file = resolve(tmpdir(), `bonk-native-skin-${process.pid}.mjs`);
  writeFileSync(
    file,
    "globalThis.window = { btoa: globalThis.btoa, atob: globalThis.atob };\n" + view + skin + "\nexport { Skin };\n"
  );
  return import(pathToFileURL(file).href).then((m) => m.Skin);
}
const Skin = await loadNative(corePath);

// fromString without makeSafe's value changes (it still drops empty slots).
class RawSkin extends Skin {
  makeSafe() {
    this.layers = this.layers.filter((l) => l != null);
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────
const clone = (o) => JSON.parse(JSON.stringify(o, keep), restore);
function keep(_k, v) {
  if (typeof v !== "number") return v;
  if (Number.isNaN(v)) return { $: "NaN" };
  if (v === Infinity) return { $: "Infinity" };
  if (v === -Infinity) return { $: "-Infinity" };
  if (Object.is(v, -0)) return { $: "-0" };
  return v;
}
function restore(_k, v) {
  if (v && typeof v === "object" && typeof v.$ === "string" && Object.keys(v).length === 1) {
    return { NaN, Infinity, "-Infinity": -Infinity, "-0": -0 }[v.$];
  }
  return v;
}
const L = (id, scale, angle, x, y, flipX, flipY, color) => ({ id, scale, angle, x, y, flipX, flipY, color });
const plain = (o) => ({ bc: o.bc, layers: o.layers.map((l) => ({ ...l })) });

function decode(code) {
  const raw = new RawSkin();
  raw.fromString(code);
  const safe = new Skin();
  safe.fromString(code);
  return { raw: plain(raw), safe: plain(safe) };
}

const fixtures = [];
function encodeCase(name, note, input) {
  const s = new Skin();
  s.layers = clone(input.layers);
  s.bc = input.bc;
  const code = s.toString(); // no makeSafe: exactly what toString writes
  const fo = new Skin();
  fo.fromObject(clone(input));
  fixtures.push({ name, note, input, code, ...decode(code), fromObject: fo.layers.length });
}
function decodeCase(name, note, bytes) {
  const code = encodeURIComponent(Buffer.from(bytes).toString("base64"));
  fixtures.push({ name, note, code, ...decode(code) });
}
function codeCase(name, note, code) {
  fixtures.push({ name, note, code, ...decode(code) });
}

// ── Encode cases (dense layer lists, as bonk writes them) ─────────────────
encodeCase("empty", "no layers, default base colour", { bc: 4492031, layers: [] });
encodeCase("spec-example", "the example in docs/bonk-skin-specification.md", {
  bc: 4492031,
  layers: [L(87, 2.75, 127.35, -24.5, 8.25, false, true, 16777215)],
});
for (let start = 1; start <= 115; start += 16) {
  const layers = [];
  for (let id = start; id < Math.min(start + 16, 116); id++) {
    const k = id - start;
    layers.push(L(id, 0.25 + k * 0.05, k * 22.5 - 90, k - 7.5, 7.5 - k, k % 2 === 1, k % 4 >= 2, (id * 145257) % 16777216));
  }
  encodeCase(`ids-${start}-${start + layers.length - 1}`, "every shape ID appears in one of these", { bc: (start * 99991) % 16777216, layers });
}
encodeCase("flips", "all four flip combinations", {
  bc: 0,
  layers: [L(13, 1, 0, 0, 0, false, false, 1), L(13, 1, 0, 0, 0, true, false, 2), L(13, 1, 0, 0, 0, false, true, 3), L(13, 1, 0, 0, 0, true, true, 4)],
});
encodeCase("colours", "colour limits, base colour white", {
  bc: 16777215,
  layers: [L(1, 1, 0, 0, 0, false, false, 0), L(2, 1, 0, 0, 0, false, false, 16777215), L(3, 1, 0, 0, 0, false, false, 0x123456)],
});
encodeCase("scale-limits", "scale at and inside ±10, zero, negative, tiny", {
  bc: 4492031,
  layers: [10, -10, 0, -0.5, 0.0001, 0.005, 9.999999, 0.011755].map((s, i) => L(85, s, 0, i, 0, false, false, 0)),
});
encodeCase("position-limits", "renderer skips |x|,|y| > 9999; makeSafe keeps up to 99999", {
  bc: 4492031,
  layers: [
    L(13, 1, 0, 9999, -9999, false, false, 0),
    L(13, 1, 0, 10000, 0, false, false, 0),
    L(13, 1, 0, 99999, -99999, false, false, 0),
    L(13, 1, 0, -15, 15, false, false, 0),
  ],
});
encodeCase("angle-limits", "angle at ±9999°, fractional and small", {
  bc: 4492031,
  layers: [9999, -9999, 359.999, 0.1, -0.1].map((a, i) => L(85, 1, a, i, 0, false, false, 0)),
});
encodeCase("float32", "values float32 can't hold exactly, plus exact ones", {
  bc: 4492031,
  layers: [
    L(13, 0.1, 0.2, 1 / 3, 2 / 3, false, false, 0),
    L(13, 0.000123456, 123.456789, 7.0000001, -0.3, false, false, 0),
    L(13, 2.75, 127.35, -24.5, 8.25, false, false, 0),
    L(13, 0.123456789, 33.333333, 0.0000123, -14.999999, false, false, 0),
  ],
});
{
  const layers = [];
  for (let i = 0; i < 16; i++) layers.push(L((i % 115) + 1, 0.5, i * 10, i - 8, 0, false, false, i * 1000));
  encodeCase("16-layers", "the most other players see", { bc: 4492031, layers });
  encodeCase("17-layers", "fromObject drops all layers past 16; toString still writes them", {
    bc: 4492031,
    layers: [...layers, L(13, 0.5, 0, 0, 0, false, false, 0)],
  });
  const many = [];
  for (let i = 0; i < 64; i++) many.push(L((i % 115) + 1, 0.3, 0, 0, 0, false, false, 0));
  encodeCase("64-layers", "count byte 129: not a valid AMF3 integer, bonk reads it as one byte", { bc: 4492031, layers: many });
}
encodeCase("out-of-range", "values makeSafe changes on load", {
  bc: 16777216,
  layers: [
    L(0, 11, 10000, 100000, -100000, false, false, -1),
    L(116, -10.5, -10000, 0, 0, false, false, 16777216),
  ],
});
encodeCase("one-bad-field-each", "each layer has exactly one value makeSafe changes", {
  bc: 4492031,
  layers: [
    L(0, 1, 0, 0, 0, false, false, 0),
    L(116, 1, 0, 0, 0, false, false, 0),
    L(13, 1, 0, 0, 0, false, false, -1),
    L(13, 1, 0, 0, 0, false, false, 16777216),
    L(13, NaN, 0, 0, 0, false, false, 0),
    L(13, 1, NaN, 0, 0, false, false, 0),
    L(13, 1, 0, NaN, 0, false, false, 0),
    L(13, 10.5, 0, 0, 0, false, false, 0),
    L(13, 1, 0, 0, 100000, false, false, 0),
    L(13, 1, -10000, 0, 0, false, false, 0),
  ],
});
encodeCase("bad-base-colour", "base colour past 0xffffff: makeSafe gives #448aff", { bc: 16777216, layers: [L(13, 1, 0, 0, 0, false, false, 0)] });
encodeCase("non-finite", "NaN and Infinity written as float32", {
  bc: 4492031,
  layers: [L(13, NaN, 0, Infinity, -Infinity, false, false, 0), L(13, 1, -0, -0, 0, false, false, 0)],
});

// ── Decode cases (hand-built codes bonk reads) ────────────────────────────
const HEAD = (version) => [0x0a, 0x07, 0x03, 0x61, 0x00, version, 0x09];
const f32 = (v) => {
  const b = Buffer.alloc(4);
  b.writeFloatBE(v);
  return [...b];
};
const i32 = (v) => {
  const b = Buffer.alloc(4);
  b.writeInt32BE(v);
  return [...b];
};
const layerBytes = (first, l) => [
  0x0a,
  ...(first ? [0x07, 0x05, 0x61, 0x6c] : [0x05]),
  0x00, 0x01,
  (l.id >> 8) & 0xff, l.id & 0xff,
  ...f32(l.scale), ...f32(l.angle), ...f32(l.x), ...f32(l.y),
  l.flipX ? 1 : 0, l.flipY ? 1 : 0,
  ...i32(l.color),
];
const A = L(13, 1.5, 45, 2, -3, true, false, 0xff0000);
const B = L(85, 0.5, -30, -4, 5, false, true, 0x00ff00);
const C = L(42, 2, 90, 0, 0, false, false, 0x0000ff);

decodeCase("legacy-v1", "version 1: no base colour, bonk uses #448aff", [...HEAD(1), 0x05, 0x01, ...layerBytes(true, A), ...layerBytes(false, B)]);
decodeCase("sparse-one-digit", "only slot 0, written as key \"0\"", [...HEAD(2), 0x01, 0x03, 0x30, ...layerBytes(true, A), 0x01, ...i32(0x112233)]);
decodeCase("sparse-two-digit", "only slot 12, written as key \"12\"", [...HEAD(2), 0x01, 0x05, 0x31, 0x32, ...layerBytes(true, A), 0x01, ...i32(0x112233)]);
decodeCase(
  "sparse-and-dense",
  "dense slot 0, keys \"3\" and \"5\" (a removed layer left gaps)",
  [...HEAD(2), 0x03, 0x03, 0x33, ...layerBytes(true, B), 0x03, 0x35, ...layerBytes(false, C), 0x01, ...layerBytes(false, A), ...i32(0x445566)]
);
decodeCase("empty-dense-slots", "dense slots holding AMF3 null", [...HEAD(2), 0x07, 0x01, 0x01, ...layerBytes(true, A), 0x01, ...i32(0x445566)]);
// Real gallery codes (also in tests/decodeSkin.test.js): layers removed in bonk.io left empty slots.
codeCase("gallery-first-slot-empty", "real Bonkverse gallery skin", "CgcDYQACCRkBAQoHBWFsAAEADT4ZmZoAAAAAAAAAAMDwAAAAAAD6+voKBQABAA0+ij1xAAAAAAAAAADA8AAAAAAAAAAACgUAAQANPhmZmgAAAADAgAAAv8AAAAAAAPr6+goFAAEADT6ZmZoAAAAAwIAAAL/AAAAAAAAAAAAKBQABAA0/IUeuAAAAAL/AAADAYAAAAAAA+vr6AQEBAQEBAAAAAA==");
codeCase("gallery-middle-slots-empty", "real Bonkverse gallery skin, URL-encoded as stored", "CgcDYQACCSEBCgcFYWwAAQBoPpmZmgAAAAAAAAAAAAAAAAAAAAAAAAoFAAEAaD44UewAAAAAAAAAAAAAAAAAAACB1PoKBQABAGg%2BQo9cAAAAAAAAAAAAAAAAAAAAT8P3CgUAAQBoPkzMzQAAAAAAAAAAAAAAAAAAACm29goFAAEAaD5XCj0AAAAAAAAAAAAAAAAAAAADqfQKBQABAGg%2BYUeuAAAAAAAAAAAAAAAAAAAAA5vlCgUAAQBoPmuFHwAAAAAAAAAAAAAAAAAAAAKI0QoFAAEAaD51wo8AAAAAAAAAAAAAAAAAAAACd70KBQABAGg%2BgAAAAAAAAAAAAAAAAAAAAAAAAVebAQEBAQEBAQAAAAA=");
codeCase("blank", "empty string: bonk keeps its defaults", "");
codeCase("garbage", "not a skin: bonk falls back to defaults", "AAAA");
codeCase("truncated", "the spec example cut short", "CgcDYQACCQMBCgcFYWwAAQBXQDAAAEL%2Bsz");

mkdirSync(dirname(OUT), { recursive: true });
// One fixture per line keeps diffs readable.
const header = { generatedBy: "scripts/native-fixtures.mjs", source: "bonk.io client Skin class (ReplayRenderer vendor/bonk-core.mjs)" };
const lines = fixtures.map((f) => "  " + JSON.stringify(f, keep));
writeFileSync(
  OUT,
  `{\n "generatedBy": ${JSON.stringify(header.generatedBy)},\n "source": ${JSON.stringify(header.source)},\n "fixtures": [\n${lines.join(",\n")}\n ]\n}\n`
);
console.log(`wrote ${fixtures.length} fixtures to ${OUT}`);
