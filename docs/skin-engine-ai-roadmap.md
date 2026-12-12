# Skin engine compatibility and AI research roadmap

Planning snapshot: 2026-12-12. Companion to RFC-0005 skin editor revamp, not a replacement for its release plan. Keep the new editor release independent of experimental AI. Existing React-independent engine in src/engine is the foundation; do not extract a new shared repo prematurely. Owner priority: imports from BonkLeagues as accurate as possible, export/wear always native-compatible. See [native spec](bonk-skin-specification.md) and [audit](native-compatibility-audit.md).

## Phase 0 — focused PR sequence

| PR | Scope / acceptance criteria | Status |
|---|---|---|
| 1 | Documentation and native fixtures; source provenance, edge cases, independent oracle; preserve existing tests | Docs in this PR; fixtures/tests pending |
| 2 | Codec precision: separate display rounding, preserve unchanged float32, sparse/legacy decoding, native byte/field tests | Planned |
| 3 | Strict native validator: separate draft, serialization, visibility rules; validate final payload on client and server; no invalid Wear override | Planned |
| 4 | All 115 asset geometry/anchors, browser/server parity, clipping and tint test atlas | Planned |
| 5 | Native preview and beta Wear integration; contextual preview (editor/lobby/chat/game), distinguish project export and native export | Planned; coordinate with RFC-0005 |
| 6 | Headless native geometry/render API: masks, visible contributions, contours, metadata and transforms independent of React | Planned |

Start next with fixture/oracle tests, not behavior changes. Existing tests cover conversion, decoder, validation, import, layers and engine dependency boundary; run pnpm lint/test/build as appropriate. PRs 2–4 should be focused engine changes, PR5 belongs to beta work. Backend strict validation is a coordinated separate change in Bonkverse/bonkverse.

## Research track (separate future skin-ai project)

1. Geometry dictionary: all 115 canonical assets, symmetry/contours/SDFs, normalized partial contours, clipped transformations, 2–4-layer composites with construction recipes and occlusion context, and human-derived constructions. Do not enumerate every rotation, scale, offset or 16-layer combination. Coarse-to-fine search, deduplication, geometry-dependent visible bounds, exact native refinement. Provisional dictionary target ~510k entries (25k fragments, 250k clipped, 100k pairs, 25k triples, 10k quadruples, 100k human-derived, 115 originals); expansion depends on measured coverage and cost. Numbers are hypotheses, not requirements. 128-dimensional float32 embeddings ~261 MB raw at initial size, plus metadata/indexes.
2. Dataset engineering: ~10k skins with exact layer data, up to 160k instances. Verify availability, licensing/attribution, duplicates, malformed codes and split by original/near-duplicate family before augmentation. Render isolated layers, clipped masks, visible contribution and occlusion context. Study large/off-center shapes and tiny exposed contours; small visible area does not mean low importance.
3. Geometric optimization: benchmark top-down overcomplete approximation then prune/merge/substitute/reoptimize to ≤16; bottom-up greedy addition; fixed-budget refinement and hybrids. Combine pixel, contour/structural and semantic objectives; use actual rendered appearance, layer cost and native validator. Compare held-out existing skins and arbitrary references. Compression of existing skins is an independent useful feature. Intermediate drafts can exceed 16, final wearable output cannot.
4. ML: start multi-label shape ID/count recognition and proposal ranking; learn geometry/role embeddings (Shape2Vec), composition context, importance/mutation proposals; evaluate against non-ML baseline. 10k is experimental dataset, not guaranteed sufficient for general text-to-skin.
5. Generative research: test autoregressive layer transformer, VAE, mixed discrete/continuous diffusion and render-guided hybrid only if benchmarks justify. Text-to-image reference + constrained optimizer is a viable alternative. Shape IDs categorical, transforms numerical, reflections boolean; native format is output, not raster image.
6. Editor integration: opt-in compression, reference reconstruction, intelligent shape suggestions, generation; native preview/validator before Wear. Additional non-generative uses: semantic/visual/structural search, recommendations, duplicate/recolor detection (not proof of authorship), auto tags, skin atlas, creator style and trends, moderation with review.

## Evaluation / gates

Dictionary: held-out fragment recall, geometric error, layer cost, redundancy, query latency and coverage versus size. Optimization: valid output rate (100% for exported skins), ≤16 layers, reconstruction/perceptual quality, runtime, generalization, human preference; compare methods on identical targets. ML: per-shape precision/recall/F1, exact set/count accuracy, rare shapes, improvement over search alone. Visual comparisons require matched contexts and measured tolerances. No invented performance claims.

## Development decisions

Bonk.io is source of truth; BonkLeagues import is best-effort fidelity. Workspace can remain flexible, final native code cannot. No new AI feature is required to release beta. All stages beyond docs are proposed, not implemented by this documentation PR. Update statuses and link actual PRs as work lands.
