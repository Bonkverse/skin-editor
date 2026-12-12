# Bonk.io native skin specification

Research snapshot: 2026-12-12. Primary source: uploaded deobfuscated alpha2s(4).js (29,416 lines); source not committed here. Static source audit, not live server or pixel verification. Bonk.io is authoritative for export/wear; BonkLeagues is an interoperability target.

## Native contract

| Field | Native behavior |
|---|---|
| Layers | 0–16 in Skin.fromObject; fromString does not impose the same limit. Invalid count is not assigned (fresh object normally has empty layers). |
| ID | 1–115 in makeSafe; official picker 1–114; 115 whisp per editor documentation. |
| Scale | −10..10 inclusive; invalid → 0.25. Preview and editor redraw normalize to abs(scale); zero is accepted but invisible. |
| X/Y | −99999..99999 independently; invalid coordinate → 0. Full preview/game/editor rendering paths check abs(x/y) >9999 and skip. |
| Rotation | −9999..9999 degrees; invalid → 0. Renderer angle check itself is one-sided in inspected code; makeSafe is two-sided. |
| Flips | Independent boolean flipX/flipY; nonboolean → false. |
| Colors | Canonical RGB24 integers 0..16777215; invalid layer → black, base → #448aff (4492031). |
| Geometry | Ball radius 15, diameter 30, positive X right/Y down; intrinsic SVG box center, uniform scale, reflection then rotation then translation; topmost layer index 0. |
| Preview | Physical render width = CSS width × DPR × multiplier; scale × physical width / 36 < 0.08 skips layer. SVG raster scale capped at 16, residual sprite enlargement applied. Official editor width 245; ball diameter 245×30/36. Gameplay lacks this same explicit minimum-scale check. Team colors and outlines depend on context. |

Official editor accepts fractional values via parseFloat. Buttons: X/Y 0.1, rotation 1°, scale 0.005 below 0.2 and 0.01 otherwise; dragging displacement / 7; displayed precision 3 decimals. These are UI conveniences, not storage quantization.

## Encoding

Version 2 URI-encoded Base64 AMF3-style object: header 0a 07 03 61 00 02 09; dense count 2n+1 then 01 for 0–16 layers; layer marker 0a, first class 07 05 61 6c, subsequent 05; short 1, short ID, big-endian float32 scale/angle/x/y, two boolean bytes, int RGB; int base RGB. Older versions lack base color; sparse slots may occur. No arbitrary paths, independent axis scales, opacity field or Boolean subtraction. Occlusion is not true subtraction.

Example native object:
```json
{"bc":4492031,"layers":[{"id":87,"scale":2.75,"angle":127.35,"x":-24.5,"y":8.25,"flipX":false,"flipY":true,"color":16777215}]}
```

## Source anchors (uploaded snapshot)

Input 257–294; picker 425–440; layer UI 505–545; makeSafe 5173–5211; fromObject 5213–5221; codec 5222–5325; preview 8355–8504; team colors 8599 onward; gameplay texture 11560 onward; editor renderer 21777 onward. Line numbers apply to that snapshot, not arbitrary client versions. Server-side validation not inspected.

## Policies versus native rules

For AI, prefer positive scales, canonical angles [0,360), one reflection flag (two reflections equal 180° rotation), and geometry-dependent position bounds within ±9999. These are search policies, not new storage limits. For a transformed bounding box with half extents hx,hy, potential overlap requires x in [−15−hx,15+hx], y in [−15−hy,15+hy]; then test actual contours. Do not exclude large off-center shapes. Tiny scale threshold is resolution dependent, not a hard validity minimum.

See [compatibility audit](native-compatibility-audit.md) and [development roadmap](skin-engine-ai-roadmap.md).
