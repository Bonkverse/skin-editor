# Engine

The part of the editor that the RFC-0005 rebuild keeps: everything that knows about bonk.io skins, shapes and drawing, with no React and no interface. The interface (`src/components`, `src/panels`, `src/hooks`, …) calls into it; it never calls back.

`tests/engine.test.js` enforces the rule: files here import only other files here and Node built-ins.

| Folder / file | What it does |
| --- | --- |
| `bonk/constants.js` | Sizes and unit factors: ball radius, editor pixels per bonk unit, 115 shapes |
| `bonk/convert.js` | bonk.io skin ↔ editor shapes (units, layer order, colours). Every conversion goes through here |
| `bonk/decode/` | Skin code → skin (`decodeSkinCore`, plus browser and Node wrappers) |
| `bonk/encodeSkin.js` | Skin → skin code |
| `bonk/importSkin.js` | Checks an untrusted skin JSON file and converts it |
| `bonk/validate.js` | What bonk.io would break, drop or not draw (pure; the toasts are in `src/validationToasts.js`) |
| `bonk/native.js` | Strict wearable checks on the final `{ bc, layers }` (what bonk's makeSafe would change, 17+ layers) and `encodeWearable` for Wear |
| `bonk/nativePreview.js` | How bonk.io draws its previews: sizes, tiny-layer skip, team hues, makeSafe |
| `geometry/` | Headless skin geometry (no React, no browser): shape outlines from the SVGs, layer transforms, masks, what each layer visibly adds, contours, pixels |
| `render/` | Skin → SVG, SVG → PNG, render limits (also used by `server.js`) |
| `shapes/` | Loading the 115 shape SVGs (browser and Node) into `svgCache`, with their centres |
| `canvas/` | Drawing shapes and selection on the editor canvas, hit testing, screen ↔ world coordinates, the colourised-shape cache |
| `history.js` | Undo / redo steps |
| `overlay.js` | The tracing image's colour swatches |

Some of `canvas/` and `shapes/loadSvg.js` need a browser (canvas, DOMParser, Image); they only touch it when called, so importing them in Node is safe.

## Native compatibility and AI research references

- [Native Bonk.io skin specification](../../docs/bonk-skin-specification.md)
- [Compatibility audit](../../docs/native-compatibility-audit.md)
- [Skin engine and AI roadmap](../../docs/skin-engine-ai-roadmap.md)

These documents complement RFC-0005; they do not block the beta release on AI research. Start with native compatibility fixtures and keep draft flexibility separate from strict wearable export.
