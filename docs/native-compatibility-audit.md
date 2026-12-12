# Bonkverse native compatibility audit

2026-12-12 static source inspection; see [native specification](bonk-skin-specification.md). Owner reports most BonkLeagues imports look accurate and existing export/wear works. Preserve that behavior. Import should be permissive and faithful; native export/wear must meet Bonk.io's exact contract. No application changes or live tests in this audit.

## Findings

| Area | Current implementation / gap |
|---|---|
| Codec | [encodeSkin.js](../src/engine/bonk/encodeSkin.js) matches native field order/header for valid dense 0–16 layer inputs by inspection; encoder itself lacks strict gate. One-byte count is nonstandard AMF3 from 64 layers and wraps at 128; oversized drafts must not be treated as wearable. |
| Decoder | [decodeSkinCore.js](../src/engine/bonk/decode/decodeSkinCore.js) supports sparse slots, older versions and legacy one-byte counts. Preserve permissive import; byte equality not expected for sparse or legacy inputs after canonicalization. |
| Conversion | [convert.js](../src/engine/bonk/convert.js): 350/15 pixels per native unit, radians internally, reversed order. Six-decimal rounding before float32 can change imported float32 values. Existing convert tests explicitly assert rounding. |
| Validation | [validate.js](../src/engine/bonk/validate.js) recognizes 16 layers, scale 10, position 99999, angle 9999, off-canvas and tiny-scale warnings. Missing separate renderer position threshold 9999, full finite/type/ID/color checks on final payload, contextual preview thresholds. Zero scale not warned by tiny-scale check. |
| Import | [importSkin.js](../src/engine/bonk/importSkin.js) validates finite transforms and integer colors/IDs, caps at 255 draft layers, coerces flip flags. Link imports use decoder plus conversion directly. BonkLeagues implementation not inspected. |
| Rendering | [drawShape.js](../src/engine/canvas/drawShape.js) and [renderLayerToSVG.js](../src/engine/render/renderLayerToSVG.js) use signed scale, which reflects both axes for negative values; native preview uses abs(scale). No native tiny-layer or position skip. Legacy selected shapes drawn last/unclipped; beta preserves depth and ghosts outside ball. Editing overlays are not native previews. |
| Assets | [loadSvg.js](../src/engine/shapes/loadSvg.js) centers intrinsic SVG box and normalizes fills/strokes; [loadSvgNode.js](../src/engine/shapes/loadSvgNode.js) uses shapeCenters.json and wraps full SVG. Compare all 115 against original GameResources, including viewport origins, intrinsic dimensions, alpha and tint. Differences are potential, not measured. |
| Beta | [BetaEditor.jsx](../src/beta/BetaEditor.jsx) excludes hidden layers from count/code. [Toolbar](../src/beta/Toolbar.jsx) opens classic editor for Wear/Publish as of audit. |
| Classic | [useBonkSerializer](../src/hooks/useBonkSerializer.js) builds code from all shapes; [SkinEditorInner](../src/components/SkinEditorInner.jsx) offers Wear anyway when validation fails. |
| Backend | [wear.py](https://github.com/Bonkverse/bonkverse/blob/main/skins/views/wear.py) checks nonempty code; [wearing.py](https://github.com/Bonkverse/bonkverse/blob/main/skins/wearing.py) forwards via [bonk_api.py](https://github.com/Bonkverse/bonkverse/blob/main/integrations/bonk_api.py). No structural decoding/validation in inspected path; API success is acknowledgement, not visual proof. |
| Replay renderer | [skin-render.js](https://github.com/Bonkverse/ReplayRenderer/blob/main/public/skin-render.js) uses native radius/order, signed scale and permissive fields; separate fidelity target. |

## Proposed compatibility contract

- Keep project/draft export separate from native wearable export. Drafts may exceed 16 and contain hidden layers, overlays, etc. Never silently truncate or replace visible shapes.
- Preserve imported native values on unchanged fields; quantize to float32 at actual native serialization, not UI display. Validate final serialized payload and reject destructive invalidity. Normalize negative scale for the native preview/export with explicit behavior; keep source data where needed.
- Strict Wear must not offer an invalidity override; validate at backend as well as frontend. Discuss gallery/archive Publish policy separately (do not break existing creative archives). Auth/network/rate limits remain separate from format guarantees.
- Native preview uses exact final payload after roundtrip, contextual resolution and team colors. Match geometry, not editing overlays. Pixel equality requires matching renderer and viewport; set measured tolerance for antialiasing.

## Acceptance tests (planned)

- Native oracle encoder vs Bonkverse bytes for equivalent dense valid fixtures; compare decoded values for sparse/legacy codes. Do not use only self-roundtrips as oracle.
- 0/1/16/17 layers, all IDs, flips, colors; negative/zero/tiny scale; ±10, ±9999/99999, angle ±9999 and adjacent float32 values; nonfinite/malformed inputs; hidden layers; oversized legacy imports.
- All 115 shape atlas vs native client, same radius/DPR/viewport/team; rotation, clipping, large off-center shapes, overlapping layers, tiny detail visibility; browser/server/replay parity.
- Unedited imports preserve native field values; representative BonkLeagues examples; backend rejects invalid payload without network; authorized test-account wear and readback (respect rate limits). Aim for 100% structural equivalence for valid native skins; visual error tolerances measured separately.

## Boundaries

No live wear/readback, BonkLeagues source comparison, exhaustive asset equality, server source or pixel tests were performed. This is not a declaration that the current editor is broken or that full parity is proven. See [roadmap](skin-engine-ai-roadmap.md).
