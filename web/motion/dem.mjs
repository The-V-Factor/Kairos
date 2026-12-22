import { clamp, fade, floor, lerp, min, max } from './canvas.mjs';
import { covered } from './coverage.mjs';
import { columns, rows, gridX, gridZ } from './landform.mjs';
import { tilePrefix } from '../storage.mjs';

const side = 512, maxTiles = 16;
const tileKey = key => tilePrefix + 'v1/' + key;
const tileX = (z, lon) => (lon + 180) / 360 * 2 ** z;
const tileY = (z, lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * 2 ** (z - 1);
export const tilePoint = (z, lon, lat) => [tileX(z, lon), tileY(z, lat)];

// Invert the camera at both ends of the possible relief height interval.
// A zoomed viewport can span several tiles even on a short ride.
export function tilesInView(geo, z, camera, w, h) {
  if (!geo || Math.abs(geo.latitude) + geo.latStep >= 85) return [];
  let left = -1, right = 1, top = gridZ(0), bottom = gridZ(rows - 1);
  if (camera) {
    const { cx, cy, s, down, up, ux, uz, vx, vz } = camera;
    const xs = [], zs = [];
    for (const x of [0, w]) for (const y of [0, h]) for (const height of [0, .45]) {
      const u = (x - cx) / s, v = ((y - cy) / s + height * up) / down;
      xs.push(u * ux + v * vx);
      zs.push(u * uz + v * vz);
    }
    left = max(left, min(...xs));
    right = min(right, max(...xs));
    top = max(top, min(...zs));
    bottom = min(bottom, max(...zs));
  }
  if (left > right || top > bottom) return [];
  if (geo.portrait) [left, right, top, bottom] = [top, bottom, -right, -left];
  const x = u => floor(tileX(z, geo.longitude + u * geo.lonStep));
  const y = v => floor(tileY(z, geo.latitude - v * geo.latStep));
  const a = x(left), b = x(right), c = y(top), d = y(bottom);
  if ((b - a + 1) * (d - c + 1) > maxTiles) return [];
  const keys = [];
  for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
    if (!covered(z, i, j)) return [];
    keys.push(z + '/' + i + '/' + j);
  }
  return keys;
}

export function decodePixels(rgba) {
  const result = new Float32Array(rgba.length / 4);
  for (let i = 0, p = 0; i < result.length; i++, p += 4) {
    if (rgba[p + 3] !== 255) throw Error('Missing DEM sample');
    result[i] = rgba[p] * 256 + rgba[p + 1] + rgba[p + 2] / 256 - 32768;
  }
  return result;
}

async function decode(file) {
  if (file.size > 1_500_000 || file.type !== 'image/webp') throw Error('Invalid terrain response');
  const header = new DataView(await file.slice(0, 25).arrayBuffer());
  if (header.getUint32(12) !== 0x5650384c || (header.getUint32(21, true) & 0x0fffffff) !== (511 | 511 << 14)) {
    throw Error('Expected 512 x 512 lossless WebP');
  }
  const bitmap = await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = document.createElement('canvas');
  try {
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0);
    return decodePixels(ctx.getImageData(0, 0, side, side).data);
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}

async function readTile(key, storage, signal) {
  const id = tileKey(key);
  const cached = await storage.read(id).catch(() => null);
  if (cached && !signal.aborted) {
    try { return await decode(cached); } catch { /* Replace corrupted tiles on a successful fetch. */ }
  }
  const url = key.startsWith('11/') ? 'https://tiles.mapterhorn.com/' : '/terrain/';
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) throw Error('Inactive terrain');
  signal.addEventListener('abort', abort);
  const timer = setTimeout(abort, 6000);
  try {
    const response = await fetch(url + key + '.webp', {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error',
    });
    if (!response.ok) throw Error('Terrain unavailable');
    const file = await response.blob();
    const tile = await decode(file);
    if (!signal.aborted) storage.setItem(id, file).catch(() => {});
    return tile;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}

// Smooth sparse samples without overshooting a ridge or a valley.
function cubic(a, b, c, d, t) {
  const height = b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  return clamp(height, min(b, c), max(b, c));
}
function row(data, offset, t) {
  return cubic(data[offset - 1], data[offset], data[offset + 1], data[offset + 2], t);
}

// Read pixel centres. Near tiles only refine the part of the board in view;
// at the outer seam fade into the last complete lower-resolution grid.
function sample(geo, z, tiles, base) {
  const output = new Float32Array(columns * rows);
  const width = geo.portrait ? rows : columns, height = geo.portrait ? columns : rows;
  const xPosition = geo.portrait ? gridZ : gridX, yPosition = geo.portrait ? gridX : gridZ;
  const xs = Array.from({ length: width }, (_, i) => tileX(z, geo.longitude + xPosition(i) * geo.lonStep));
  for (let j = 0; j < height; j++) {
    const v = tileY(z, geo.latitude - yPosition(j) * geo.latStep), y = floor(v);
    const py = clamp((v - y) * side - .5, 0, side - 1), b = min(side - 2, floor(py));
    let x, data, west, east, north, south;
    for (let i = 0; i < width; i++) {
      const u = xs[i], k = geo.portrait ? i * columns + columns - 1 - j : j * columns + i;
      if (x !== floor(u)) {
        x = floor(u);
        const at = (dx, dy) => tiles.get(z + '/' + (x + dx) + '/' + (y + dy));
        data = at(0, 0);
        west = at(-1, 0); east = at(1, 0); north = at(0, -1); south = at(0, 1);
      }
      if (!data) {
        if (!base) throw Error('Incomplete terrain');
        output[k] = base[k];
        continue;
      }
      const px = clamp((u - x) * side - .5, 0, side - 1), a = min(side - 2, floor(px));
      const q = b * side + a, t = px - a;
      const meters = a > 0 && b > 0 && a < side - 2 && b < side - 2
        ? cubic(row(data, q - side, t), row(data, q, t), row(data, q + side, t), row(data, q + 2 * side, t), py - b)
        : lerp(lerp(data[q], data[q + 1], t), lerp(data[q + side], data[q + side + 1], t), py - b);
      const edge = min(west ? side : px, east ? side : side - 1 - px, north ? side : py, south ? side : side - 1 - py);
      output[k] = base && z === 11 ? lerp(base[k], meters, fade(edge, 0, 12)) : meters;
    }
  }
  return output;
}

export function terrainSource(geo, storage, display, load = readTile) {
  const memory = new Map(), levels = new Map();
  let current, signature, controller;
  async function read(keys, signal) {
    const tiles = new Map();
    let index = 0, failure;
    async function worker() {
      while (!failure && !signal.aborted && index < keys.length) {
        const key = keys[index++];
        let tile;
        try { tile = memory.get(key) ?? await load(key, storage, signal); }
        catch (error) { failure = error; return; }
        if (signal.aborted) return;
        memory.delete(key);
        memory.set(key, tile);
        if (memory.size > maxTiles) memory.delete(memory.keys().next().value);
        tiles.set(key, tile);
      }
    }
    await Promise.all(Array.from({ length: min(3, keys.length) }, worker));
    if (failure) throw failure;
    return tiles;
  }
  function show(layer) {
    if (current !== layer) {
      current = layer;
      display(layer);
    }
  }
  async function update(zoom, camera, w, h) {
    if (!geo) return;
    const plans = [[8, tilesInView(geo, 8)]];
    if (zoom > 1.25 || geo.latStep < .18) plans.push([9, tilesInView(geo, 9)]);
    if (zoom > 2.25) plans.push([11, tilesInView(geo, 11, camera, w, h)]);
    const key = plans.map(([, keys]) => keys.join(',')).join('|');
    if (signature === key) return;
    signature = key;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    let best;
    // Reopen a fully cached board without waiting for a missing overview.
    const cached = keys => keys.length && keys.every(id => storage?.sizes?.[tileKey(id)]);
    if (plans[1] && cached(plans[1][1])) [plans[0], plans[1]] = [plans[1], plans[0]];
    for (const [z, keys] of plans) {
      if (!keys.length || z < best?.z) continue;
      const region = keys.join(',');
      let layer = levels.get(z);
      if (layer?.region !== region) {
        const warm = !current && cached(keys);
        try {
          const tiles = await read(keys, signal);
          if (signal.aborted) return;
          layer = { z, heights: sample(geo, z, tiles, best?.heights), region, warm };
          levels.set(z, layer);
        } catch {
          if (signal.aborted) return;
          continue;
        }
      }
      best = layer;
      if (!current || best.z > current.z) show(best);
    }
    if (!signal.aborted && best) show(best);
  }
  function cancel() {
    controller?.abort();
    signature = null;
  }
  return { update, cancel };
}
