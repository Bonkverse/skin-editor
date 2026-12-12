// An independent reference for bonk.io's skin format, written from
// docs/bonk-skin-specification.md (not from Bonkverse's encoder or bonk's
// code). The tests check it against bonk's own outputs in
// tests/fixtures/native/skins.json, then use it and those outputs to check
// Bonkverse. Test-only: nothing in src/ imports this.

export const DEFAULT_BC = 4492031; // #448aff

/** Bytes bonk's Skin.toString writes for a dense { bc, layers } (no checks). */
export function oracleBytes({ bc, layers }) {
  const out = [];
  const view = new DataView(new ArrayBuffer(4));
  const short = (v) => {
    view.setInt16(0, v);
    out.push(view.getUint8(0), view.getUint8(1));
  };
  const int = (v) => {
    view.setInt32(0, v);
    for (let k = 0; k < 4; k++) out.push(view.getUint8(k));
  };
  const float = (v) => {
    view.setFloat32(0, v);
    for (let k = 0; k < 4; k++) out.push(view.getUint8(k));
  };
  // Header: object of class "a", version short 2, then an array.
  out.push(0x0a, 0x07, 0x03, 0x61);
  short(2);
  out.push(0x09, (2 * layers.length + 1) & 0xff, 0x01); // dense count, no keys
  layers.forEach((l, i) => {
    out.push(0x0a);
    if (i === 0) out.push(0x07, 0x05, 0x61, 0x6c); // class "al", defined once
    else out.push(0x05);
    short(1);
    short(l.id);
    float(l.scale);
    float(l.angle);
    float(l.x);
    float(l.y);
    out.push(l.flipX ? 1 : 0, l.flipY ? 1 : 0);
    int(l.color);
  });
  int(bc);
  return Uint8Array.from(out);
}

/** The skin code: URI-encoded Base64 of oracleBytes. */
export function oracleEncode(skin) {
  return encodeURIComponent(Buffer.from(oracleBytes(skin)).toString("base64"));
}

const inRange = (v, lo, hi) => v >= lo && v <= hi; // false for NaN, as in bonk

/** makeSafe as the spec describes it: what the game keeps after loading. */
export function oracleSafe({ bc, layers }) {
  return {
    bc: inRange(bc, 0, 16777215) ? bc : DEFAULT_BC,
    layers: layers
      .filter((l) => l != null)
      .map((l) => ({
        id: inRange(l.id, 1, 115) ? l.id : 1,
        scale: inRange(l.scale, -10, 10) ? l.scale : 0.25,
        angle: inRange(l.angle, -9999, 9999) ? l.angle : 0,
        x: inRange(l.x, -99999, 99999) ? l.x : 0,
        y: inRange(l.y, -99999, 99999) ? l.y : 0,
        flipX: typeof l.flipX === "boolean" ? l.flipX : false,
        flipY: typeof l.flipY === "boolean" ? l.flipY : false,
        color: inRange(l.color, 0, 16777215) ? l.color : 0,
      })),
  };
}

/** Skin.fromObject keeps the layers only when there are 0..16 of them. */
export const oracleFromObjectKeeps = (layers) => (layers.length <= 16 ? layers.length : 0);
