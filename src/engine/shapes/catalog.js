// What every bonk.io shape is called, its tags, and the category sets the
// editor's shape panel can show (RFC-0005 phase 1).
//
// - NAMES: one Bonkverse name and a few tags per shape, searched by the
//   shape panel and quick add. People can add their own on top (phase 1B).
// - SETS: ways of grouping the shapes. "bonkverse" is ours (a shape can be
//   in several categories); "bonkleagues" copies BonkLeagues' editor exactly
//   (every shape in one group, in their order) so people coming from there
//   find shapes where they expect.
//
// Shape numbers are bonk.io's (1..115). tests/catalog.test.js checks that
// every shape has a name and that BonkLeagues' set covers each shape once.

/** id → [name, tags]. Tags are lower case; the name is searched too. */
export const NAMES = {
  1: ["Alien head", ["alien", "head", "grey", "face"]],
  2: ["Waving alien", ["alien", "peace", "wave", "body"]],
  3: ["Spaceship", ["alien", "spaceship", "ufo", "tentacles", "octopus"]],
  4: ["Cyclops", ["alien", "cyclops", "one-eyed", "eye", "monster"]],
  5: ["Tall alien", ["alien", "body", "figure", "tall", "thin"]],
  6: ["Antenna alien", ["alien", "antennae", "face", "bug"]],
  7: ["Knot", ["barbed wire", "wire", "knot", "twist"]],
  8: ["Barbed wire", ["barbed wire", "wire", "line", "spikes"]],
  9: ["Thin wire", ["wire", "line", "thread"]],
  10: ["Thick barbed wire", ["barbed wire", "wire", "line"]],
  11: ["Dense barbed wire", ["barbed wire", "wire", "line"]],
  12: ["Twisted wire", ["wire", "line", "twist", "rope"]],
  13: ["Circle", ["circle", "round", "dot", "ball", "pupil"]],
  14: ["Smile", ["mouth", "smile", "grin", "curve", "face"]],
  15: ["Cross", ["cross", "christian"]],
  16: ["Ornate cross", ["cross", "fancy"]],
  17: ["Celtic cross", ["cross", "celtic", "knot"]],
  18: ["Anchor", ["anchor", "sea", "nautical", "boat"]],
  19: ["Lauburu", ["swirl", "pinwheel", "basque", "spin"]],
  20: ["Ankh", ["ankh", "egypt", "cross", "life"]],
  21: ["Plus", ["plus", "cross", "health", "add"]],
  22: ["Glasses", ["glasses", "eyes", "face", "nerd"]],
  23: ["Oval", ["oval", "ellipse", "egg", "eye"]],
  24: ["Shield", ["shield", "badge", "crest"]],
  25: ["Ringed eye", ["eye", "highlight", "ring", "face"]],
  26: ["Long blob", ["blob", "brow", "eyebrow", "long"]],
  27: ["Dome", ["dome", "half circle", "hair", "cap"]],
  28: ["Line", ["line", "bar", "stroke", "mouth", "brow"]],
  29: ["Lashed eye", ["eye", "lashes", "face"]],
  30: ["Ring", ["ring", "circle", "outline", "donut"]],
  31: ["Hypno", ["eye", "spiral", "hypno", "swirl"]],
  32: ["Rimmed eye", ["eye", "iris", "ring", "face"]],
  33: ["Wave", ["wave", "squiggle", "mouth", "line"]],
  34: ["Arched brow", ["brow", "eyebrow", "arc", "face"]],
  35: ["Open mouth", ["mouth", "jaw", "bowl", "face"]],
  36: ["Eye", ["eye", "highlight", "pupil", "face"]],
  37: ["Side eye", ["eye", "lashes", "face"]],
  38: ["Arc", ["arc", "brow", "rainbow", "curve"]],
  39: ["Flat oval", ["oval", "ellipse", "mouth", "lens"]],
  40: ["Sleepy eye", ["eye", "lid", "sleepy", "tired", "face"]],
  41: ["Mustache", ["mustache", "moustache", "face", "hair"]],
  42: ["Grin", ["mouth", "teeth", "grin", "toothy", "face"]],
  43: ["Flame", ["fire", "flame"]],
  44: ["Flame strip", ["fire", "flame", "line", "border"]],
  45: ["Bonfire", ["fire", "flame", "blaze"]],
  46: ["Flame drop", ["fire", "flame", "drop"]],
  47: ["Tribal flame", ["fire", "flame", "tribal"]],
  48: ["Tall flame", ["fire", "flame"]],
  49: ["Wall of fire", ["fire", "flame", "blaze"]],
  50: ["Comet", ["fire", "comet", "meteor", "space"]],
  51: ["Wild flame", ["fire", "flame"]],
  52: ["Smoky flame", ["fire", "flame", "smoke", "whisp"]],
  53: ["Side skull", ["skull", "head", "bones", "death"]],
  54: ["Brush X", ["x", "cross", "paint", "brush", "grunge"]],
  55: ["Brush star", ["star", "brush", "paint", "rough", "grunge"]],
  56: ["Brush triangle", ["triangle", "paint", "brush", "grunge"]],
  57: ["Grunge circle", ["grunge", "circle", "ring", "brush", "paint"]],
  58: ["Heart splat filled", ["heart", "splat", "filled", "love", "grunge"]],
  59: ["Heart splat", ["heart", "splat", "love", "grunge"]],
  60: ["Leaf curl", ["leaf", "ornament", "swirl", "flourish", "grunge"]],
  61: ["Leaf knot", ["leaf", "ornament", "knot", "flourish", "grunge"]],
  62: ["Ornament leaf", ["leaf", "ornament", "flourish", "grunge"]],
  63: ["Sketched skull", ["skull", "head", "bones", "sketch"]],
  64: ["Shoe print", ["print", "shoe", "footprint", "sole"]],
  65: ["Handprint", ["print", "hand", "palm"]],
  66: ["Fingerprint", ["print", "finger", "thumb"]],
  67: ["Halftone", ["dots", "halftone", "gradient", "texture"]],
  68: ["Grunge lines", ["grunge", "lines", "stripes", "texture"]],
  69: ["Roadmarks", ["roadmarks", "chevron", "arrows", "stripe", "grunge"]],
  70: ["Paint splat", ["splat", "paint", "splash", "grunge"]],
  71: ["Pentagon", ["pentagon", "polygon"]],
  72: ["Rectangle", ["rectangle", "box", "bar"]],
  73: ["Spike", ["triangle", "spike", "thin"]],
  74: ["Narrow rectangle", ["rectangle", "box", "bar"]],
  75: ["Thin rectangle", ["rectangle", "box", "bar", "line"]],
  76: ["Wide rectangle", ["rectangle", "box", "wide"]],
  77: ["Half circle", ["half circle", "semicircle", "d"]],
  78: ["Rounded rectangle", ["rectangle", "box", "rounded", "pill"]],
  79: ["Crescent", ["crescent", "moon", "curve"]],
  80: ["Triangle", ["triangle"]],
  81: ["Tall triangle", ["triangle", "tall"]],
  82: ["Drip splat", ["splat", "drip", "paint"]],
  83: ["Spray splat", ["splat", "spray", "paint"]],
  84: ["Speckle splat", ["splat", "speckle", "dots"]],
  85: ["Square", ["square", "box"]],
  86: ["Star", ["star"]],
  87: ["Radiation badge", ["radiation", "nuclear", "hazard", "symbol"]],
  88: ["Globe", ["globe", "world", "earth", "symbol"]],
  89: ["Signal", ["signal", "wifi", "broadcast", "radio", "symbol"]],
  90: ["Skull and crossbones", ["skull", "crossbones", "pirate", "poison"]],
  91: ["Skull", ["skull", "head", "bones", "death"]],
  92: ["Exclamation mark", ["exclamation", "warning", "alert", "symbol"]],
  93: ["Lightning bolt", ["lightning", "bolt", "electric", "thunder", "symbol"]],
  94: ["Chain", ["chain", "link", "symbol"]],
  95: ["Crosshair", ["crosshair", "target", "aim", "scope", "symbol"]],
  96: ["Thin crosshair", ["crosshair", "target", "aim", "scope", "symbol"]],
  97: ["Radiation", ["radiation", "nuclear", "hazard", "trefoil", "symbol"]],
  98: ["Biohazard", ["biohazard", "hazard", "symbol"]],
  99: ["Flammable", ["fire", "flammable", "hazard", "symbol"]],
  100: ["Fire ring", ["fire", "oxidizer", "hazard", "ring", "symbol"]],
  101: ["X", ["x", "cross", "close"]],
  102: ["Disc", ["disc", "wheel", "circle", "fan", "symbol"]],
  103: ["Atom", ["atom", "science", "orbit", "symbol"]],
  104: ["Snowflake", ["snowflake", "snow", "winter", "ice", "symbol"]],
  105: ["Hook whisp", ["whisp", "wisp", "curl"]],
  106: ["Curl whisp", ["whisp", "wisp", "curl", "wave"]],
  107: ["Double whisp", ["whisp", "wisp", "curl"]],
  108: ["Swirl whisp", ["whisp", "wisp", "swirl", "ball"]],
  109: ["S whisp", ["whisp", "wisp", "curve"]],
  110: ["Teardrop whisp", ["whisp", "wisp", "drop", "comma"]],
  111: ["Drop whisp", ["whisp", "wisp", "drop", "comma"]],
  112: ["Blade whisp", ["whisp", "wisp", "blade", "swoosh"]],
  113: ["Wave whisp", ["whisp", "wisp", "wave"]],
  114: ["Wave curl whisp", ["whisp", "wisp", "wave", "curl"]],
  115: ["Tail whisp", ["whisp", "wisp", "tail", "swirl"]],
};

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Category sets. Each category: { id, name, shapes } in display order. */
export const SETS = {
  bonkverse: {
    name: "Bonkverse",
    // Reworked with Zorro (skin maker) on 2026-11-29: Basic geometry, Blobs,
    // Grunge and Splats split; Brows and hair, Hearts and stars removed.
    categories: [
      { id: "basic", name: "Basic geometry", shapes: [13, 85, 76, 72, 74, 75, 78, 80, 81, 73, 71, 77, 79, 30, 38, 34, 28, 21, 101, 86] },
      { id: "blobs", name: "Blobs", shapes: [26, 35, 23, 39, 27, 24] },
      { id: "eyes", name: "Eyes", shapes: [36, 25, 32, 29, 37, 40, 31, 22] },
      { id: "mouths", name: "Mouths", shapes: [14, 42, 35, 33, 41, 28, 39] },
      { id: "aliens", name: "Aliens", shapes: range(1, 6) },
      { id: "skulls", name: "Skulls", shapes: [91, 90, 53, 63] },
      { id: "fire", name: "Fire", shapes: [...range(43, 52), 99, 100] },
      { id: "whisps", name: "Whisps", shapes: range(105, 115) },
      { id: "crosses", name: "Crosses", shapes: [15, 16, 17, 20, 21, 101, 54, 18, 19] },
      { id: "symbols", name: "Symbols", shapes: [92, 93, 94, 95, 96, 97, 87, 98, 99, 100, 88, 89, 102, 103, 104, 18, 19, 20] },
      { id: "lines", name: "Lines and wire", shapes: [28, 33, ...range(7, 12), 44, 69, 68] },
      { id: "grunge", name: "Grunge", shapes: [57, 60, 61, 62, 68, 69, 54, 55, 56] },
      { id: "splats", name: "Splats", shapes: [70, 82, 83, 84, 58, 59, 55] },
      { id: "prints", name: "Prints", shapes: [64, 65, 66, 67] },
    ],
  },
  // BonkLeagues' editor groups, in their order (checked against their
  // editor, 2026-11-29). Keep this exactly theirs; ours is above.
  bonkleagues: {
    name: "BonkLeagues",
    categories: [
      { id: "boxes", name: "Boxes", shapes: [85, 72, 74, 75, 76, 78] },
      { id: "triangles", name: "Triangles", shapes: [56, 73, 81, 80] },
      { id: "geometry", name: "Geometry", shapes: [13, 77, 71] },
      { id: "face-shapes", name: "Face shapes", shapes: [22, 32, 36, 29, 38, 39, 40, 41, 42, 23, 24, 25, 26, 27, 28, 37, 30, 31, 33, 34, 35] },
      { id: "crosses", name: "Crosses", shapes: [54, 15, 16, 17, 18, 19, 20, 21, 101] },
      { id: "aliens", name: "Aliens", shapes: range(1, 6) },
      { id: "barbed-wire", name: "Barbed wire", shapes: range(7, 12) },
      { id: "flames", name: "Flames", shapes: [43, 45, 46, 47, 48, 49, 50, 51, 52, 44, 99, 100] },
      { id: "skulls", name: "Skulls", shapes: [53, 63, 91, 90] },
      { id: "grunge", name: "Grunge", shapes: [57, 58, 59, 60, 61, 62, 68, 69] },
      { id: "whisps", name: "Whisps", shapes: range(105, 115) },
      { id: "prints", name: "Prints", shapes: [64, 65, 66] },
      { id: "splats", name: "Splats", shapes: [70, 82, 83, 84] },
      { id: "stars", name: "Stars", shapes: [55, 86] },
      { id: "other", name: "Other", shapes: [14, 67, 79, 87, 88, 89, 92, 93, 94, 95, 96, 97, 98, 102, 103, 104] },
    ],
  },
};

export const DEFAULT_SET = "bonkverse";

/** The Bonkverse name of a shape, or "Shape N" for an unknown number. */
export function shapeName(id) {
  return NAMES[id]?.[0] ?? `Shape ${id}`;
}

export function shapeTags(id) {
  return NAMES[id]?.[1] ?? [];
}
