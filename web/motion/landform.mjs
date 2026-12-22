import { clamp, field, floor, lerp, min, max } from './canvas.mjs';
import { elevationAt } from '../terrain.mjs';

// All levels share the same local coordinates, topology and diagonal.
export const columns = 421, rows = 247, depth = 1.17;
export const gridX = i => 2 * i / (columns - 1) - 1;
export const gridZ = j => depth * (j / (rows - 1) - .5);

// Sample the drawn triangle, including when the software renderer skips
// every other pair of rows during a drag. Bilinear interpolation floats
// above the diagonal of a saddle.
export function heightAt(heights, x, z, step = 1) {
  const u = clamp((x + 1) * .5) * (columns - 1), v = clamp(z / depth + .5) * (rows - 1);
  const i = min(columns - 1 - step, floor(u / step) * step);
  const j = min(rows - 1 - step, floor(v / step) * step);
  const a = (u - i) / step, b = (v - j) / step, k = j * columns + i;
  const right = heights[k + step], bottom = heights[k + step * columns];
  if (a + b <= 1) return (1 - a - b) * heights[k] + a * right + b * bottom;
  return (a + b - 1) * heights[k + step * (columns + 1)] + (1 - a) * bottom + (1 - b) * right;
}

// Interpolate only the known ride elevations. A small, distance-weighted
// texture fades out on the track and vanishes completely for a flat route.
export function infer({ vertices, length }, profile) {
  const heights = new Float32Array(columns * rows);
  if (!profile) return heights;
  const line = [];
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < vertices.length; i += 4) {
    const h = elevationAt(profile, i * length / (vertices.length - 1));
    if (h === null) continue;
    line.push(...vertices[i], h);
    low = min(low, h);
    high = max(high, h);
  }
  if (!line.length || low === high) return heights.fill(line.length ? low : 0);
  const samples = Float64Array.from(line), span = high - low;
  // Interpolate on a coarse lattice to bound work independently of GPS count.
  for (let j = 0; j < rows; j += 3) for (let i = 0; i < columns; i += 3) {
    const x = gridX(i), z = gridZ(j);
    let sum = 0, weights = 0, nearest = Infinity;
    for (let q = 0; q < samples.length; q += 3) {
      const d = (x - samples[q]) ** 2 + (z - samples[q + 1]) ** 2;
      const w = 1 / (d + .00032) ** 2;
      sum += samples[q + 2] * w;
      weights += w;
      nearest = min(d, nearest);
    }
    const texture = .22 * field(4 * x, 5 * z) + .09 * field(10 * x, 12 * z) + .04 * field(24 * x, 25 * z);
    heights[i + j * columns] = sum / weights + span * texture * (1 - Math.exp(-nearest * 90));
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    if (!(i % 3 || j % 3)) continue;
    const k = i - i % 3 + (j - j % 3) * columns, n = k + (j % 3 ? 3 * columns : 0);
    const f = i % 3 / 3, step = f ? 3 : 0;
    heights[i + j * columns] = lerp(lerp(heights[k], heights[k + step], f), lerp(heights[n], heights[n + step], f), j % 3 / 3);
  }
  return heights;
}
