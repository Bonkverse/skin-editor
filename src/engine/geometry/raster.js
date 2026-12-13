// Filling polygons (even-odd) into a square pixel grid, in plain JS. Pure;
// browser and Node; no canvas.

/**
 * Coverage (0..255) of `polygons` (flat [x, y, …] in pixel coordinates) on a
 * size × size grid, filled even-odd. With samples = n, each pixel is n × n
 * points, so edges are anti-aliased; samples = 1 samples each pixel's centre.
 */
export function fillEvenOdd(polygons, size, samples = 1) {
  const out = new Uint8Array(size * size);
  const edges = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of polygons) {
    const n = p.length / 2;
    for (let k = 0; k < n; k++) {
      const x0 = p[2 * k];
      const y0 = p[2 * k + 1];
      const x1 = p[(2 * k + 2) % p.length];
      const y1 = p[(2 * k + 3) % p.length];
      if (y0 === y1) continue;
      edges.push(y0 < y1 ? [y0, y1, x0, (x1 - x0) / (y1 - y0)] : [y1, y0, x1, (x0 - x1) / (y0 - y1)]);
      minY = Math.min(minY, y0, y1);
      maxY = Math.max(maxY, y0, y1);
    }
  }
  if (!edges.length) return out;
  edges.sort((a, b) => a[0] - b[0]);
  const weight = 255 / (samples * samples);
  const acc = samples > 1 ? new Float32Array(size) : null;
  const xs = [];
  const rowFrom = Math.max(0, Math.floor(minY));
  const rowTo = Math.min(size - 1, Math.ceil(maxY));
  let start = 0;
  for (let row = rowFrom; row <= rowTo; row++) {
    if (acc) acc.fill(0);
    for (let sy = 0; sy < samples; sy++) {
      const y = row + (sy + 0.5) / samples;
      xs.length = 0;
      while (start < edges.length && edges[start][1] <= y - 1) start++; // never needed again (sorted by top)
      for (let e = start; e < edges.length; e++) {
        const [top, bottom, x0, slope] = edges[e];
        if (top > y) break;
        if (y < bottom) xs.push(x0 + (y - top) * slope);
      }
      if (xs.length < 2) continue;
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let sx = 0; sx < samples; sx++) {
          const off = (sx + 0.5) / samples;
          // pixels whose sample point x + off lies in [xs[k], xs[k+1])
          const from = Math.max(0, Math.ceil(xs[k] - off));
          const to = Math.min(size - 1, Math.ceil(xs[k + 1] - off) - 1);
          for (let px = from; px <= to; px++) {
            if (acc) acc[px] += weight;
            else out[row * size + px] = 255;
          }
        }
      }
    }
    if (acc) for (let px = 0; px < size; px++) if (acc[px]) out[row * size + px] = Math.min(255, Math.round(acc[px]));
  }
  return out;
}

/** Coverage of several even-odd paths added together (the brighter wins). */
export function fillPaths(paths, size, samples = 1) {
  if (paths.length === 1) return fillEvenOdd(paths[0], size, samples);
  const out = new Uint8Array(size * size);
  for (const polygons of paths) {
    const c = fillEvenOdd(polygons, size, samples);
    for (let i = 0; i < c.length; i++) if (c[i] > out[i]) out[i] = c[i];
  }
  return out;
}
