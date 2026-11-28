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