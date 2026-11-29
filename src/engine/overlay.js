// The tracing overlay's colour sampling: the image's main colours, offered as
// swatches. sampleColors needs a browser (it draws the image to a canvas);
// paletteFromRGBA and kMeans are pure.

/** Opaque pixels of RGBA image data → `count` colours as "#rrggbb". */
export function paletteFromRGBA(data, count = 8) {
  const pixels = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (pixels.length === 0) return [];
  return kMeans(pixels, count, 3).map(([r, g, b]) =>
    "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")
  );
}

/** k-means on a 64×64 thumbnail of the image. [] if the image can't be read. */
export function sampleColors(img, count = 8) {
  try {
    const SIZE = 64;
    const oc = document.createElement("canvas");
    oc.width = SIZE;
    oc.height = SIZE;
    const ctx = oc.getContext("2d");
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    return paletteFromRGBA(ctx.getImageData(0, 0, SIZE, SIZE).data, count);
  } catch { return []; }
}

export function kMeans(pixels, k, iterations) {
  let centroids = Array.from({ length: k }, (_, i) =>
    [...pixels[Math.floor((i / k) * pixels.length)]]
  );
  for (let iter = 0; iter < iterations; iter++) {
    const clusters = Array.from({ length: k }, () => []);
    for (const p of pixels) {
      let best = 0, bestDist = Infinity;
      for (let j = 0; j < k; j++) {
        const d = (p[0]-centroids[j][0])**2 + (p[1]-centroids[j][1])**2 + (p[2]-centroids[j][2])**2;
        if (d < bestDist) { bestDist = d; best = j; }
      }
      clusters[best].push(p);
    }
    centroids = clusters.map((cluster, j) => {
      if (cluster.length === 0) return centroids[j];
      const avg = [0, 0, 0];
      for (const p of cluster) { avg[0] += p[0]; avg[1] += p[1]; avg[2] += p[2]; }
      return avg.map((v) => v / cluster.length);
    });
  }
  return centroids;
}
// ── The reference image's placement (RFC-0005, beta) ─────────────────────────
// The image is fitted so its longer side spans the ball, then placed like a
// shape: x, y (editor pixels from the ball's centre), scale, angle (radians).

/** The image's box at scale 1, fitted to the ball: { w, h } in editor pixels. */
export function imageBox(naturalW, naturalH, ballRadius) {
  const w = naturalW || 512;
  const h = naturalH || 512;
  const fit = (ballRadius * 2) / Math.max(w, h);
  return { w: w * fit, h: h * fit };
}

/** What an undo step or the saved copy keeps (not the image itself). */
export const IMAGE_DEFAULTS = { x: 0, y: 0, scale: 1, angle: 0, opacity: 0.5, visible: true, behind: false };

export function imageSettings(o) {
  const out = {};
  for (const k of Object.keys(IMAGE_DEFAULTS)) out[k] = o[k];
  return out;
}

export function sameSettings(a, b) {
  return Object.keys(IMAGE_DEFAULTS).every((k) => a[k] === b[k]);
}

/** Saved settings checked field by field; anything odd falls back to the default. */
export function parseImageSettings(raw) {
  const out = { ...IMAGE_DEFAULTS };
  if (!raw || typeof raw !== "object") return out;
  const num = (v) => typeof v === "number" && Number.isFinite(v);
  if (num(raw.x) && Math.abs(raw.x) < 1e5) out.x = raw.x;
  if (num(raw.y) && Math.abs(raw.y) < 1e5) out.y = raw.y;
  if (num(raw.scale) && raw.scale >= 0.05 && raw.scale <= 100) out.scale = raw.scale;
  if (num(raw.angle)) out.angle = raw.angle;
  if (num(raw.opacity)) out.opacity = Math.min(1, Math.max(0.05, raw.opacity));
  if (typeof raw.visible === "boolean") out.visible = raw.visible;
  if (typeof raw.behind === "boolean") out.behind = raw.behind;
  return out;
}
