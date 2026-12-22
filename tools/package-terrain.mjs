// Extract only the rows served by Kairos from Mapterhorn's clustered
// PMTiles v3 archive. The browser never requests the archive or its index.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { setTimeout as wait } from 'node:timers/promises';
import { coverage } from '../web/motion/coverage.mjs';

const archive = 'https://download.mapterhorn.com/planet.pmtiles';
const maxRange = 8 * 1024 * 1024;

// PMTiles v3, zoom offset followed by position along the Hilbert curve.
export function tileID(z, x, y) {
  let id = (4 ** z - 1) / 3;
  for (let bit = (1 << z) >> 1; bit; bit >>= 1) {
    const a = x & bit ? 1 : 0, b = y & bit ? 1 : 0;
    id += bit * bit * ((3 * a) ^ b);
    if (!b) {
      if (a) { x = bit - 1 - x; y = bit - 1 - y; }
      [x, y] = [y, x];
    }
  }
  return id;
}

function directory(bytes) {
  const data = gunzipSync(bytes, { maxOutputLength: maxRange });
  let p = 0, id = 0, end = 0;
  function read() {
    let n = 0;
    for (let scale = 1; scale < 2 ** 53 && p < data.length; scale *= 128) {
      const byte = data[p++];
      n += (byte & 127) * scale;
      if (byte < 128) return n;
    }
    throw Error('Invalid PMTiles varint');
  }
  const length = read();
  if (!length || length > data.length / 4) throw Error('Invalid directory length');
  const entries = Array.from({ length }, () => ({ id: id += read() }));
  for (const entry of entries) entry.run = read();
  for (const entry of entries) entry.size = read();
  for (const entry of entries) {
    const offset = read();
    entry.offset = offset ? offset - 1 : end;
    end = entry.offset + entry.size;
  }
  if (p !== data.length) throw Error('Invalid PMTiles directory');
  return entries;
}

function locate(entries, id) {
  let low = 0, high = entries.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (entries[mid].id <= id) low = mid + 1;
    else high = mid;
  }
  if (!low) throw Error('Missing tile ' + id);
  return entries[low - 1];
}

export async function packageTerrain(output) {
  let version;
  async function range(start, size) {
    if (!Number.isSafeInteger(start) || start < 0 || !(size > 0 && size <= maxRange)) throw Error('Invalid range');
    const span = start + '-' + (start + size - 1);
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(archive, {
          headers: { Range: 'bytes=' + span, 'Accept-Encoding': 'identity' },
          signal: AbortSignal.timeout(60000), redirect: 'error',
        });
        const tag = response.headers.get('etag');
        if (response.status !== 206 || !tag || (version && tag !== version)
          || !response.headers.get('content-range')?.startsWith('bytes ' + span + '/')
          || Number(response.headers.get('content-length')) !== size) {
          await response.body?.cancel();
          throw Error('Unexpected archive response ' + response.status + ' at ' + span);
        }
        version = tag;
        const data = Buffer.from(await response.arrayBuffer());
        if (data.length !== size) throw Error('Incomplete range ' + span);
        return data;
      } catch (error) {
        if (attempt >= 3) throw error;
        await wait(500 * 2 ** attempt);
      }
    }
  }

  const header = await range(0, 16384);
  if (header.toString('ascii', 0, 7) !== 'PMTiles' || header[7] !== 3 ||
    header[97] !== 2 || header[98] !== 1 || header[99] !== 4) throw Error('Expected PMTiles v3 with gzip index and raw WebP tiles');
  const offset = at => Number(header.readBigUInt64LE(at));
  const root = directory(header.subarray(offset(8), offset(8) + offset(16)));
  const leaves = new Map(), tiles = [];
  for (const [level, rows] of Object.entries(coverage)) {
    for (const [row, spans] of Object.entries(rows)) {
      for (let i = 0; i < spans.length; i += 2) for (let x = spans[i]; x <= spans[i + 1]; x++) {
        const id = tileID(Number(level), x, Number(row));
        let entry = locate(root, id);
        if (!entry.run) {
          if (!leaves.has(entry)) leaves.set(entry, directory(await range(offset(40) + entry.offset, entry.size)));
          entry = locate(leaves.get(entry), id);
        }
        const path = level + '/' + x + '/' + row + '.webp';
        if (id >= entry.id + entry.run || entry.size > 1_500_000) throw Error('Missing or oversized terrain ' + path);
        tiles.push({ start: offset(56) + entry.offset, size: entry.size, path });
      }
    }
  }

  // Adjacent tiles form a single HTTP range. Repeated offsets share one download.
  const jobs = [];
  for (const tile of tiles.sort((a, b) => a.start - b.start)) {
    const { start, size } = tile, last = jobs.at(-1);
    if (!last || start - last.end > 128000 || start + size - last.start > maxRange) {
      jobs.push({ start, end: start + size, items: [tile] });
    } else {
      last.end = start + size;
      last.items.push(tile);
    }
  }
  const dir = join(output, 'terrain');
  for (const folder of new Set(tiles.map(t => t.path.slice(0, t.path.lastIndexOf('/'))))) {
    await mkdir(join(dir, folder), { recursive: true });
  }
  console.log('Terrain:', version, tiles.length, 'tiles in', jobs.length, 'ranges');
  let completed = 0;
  async function worker() {
    while (jobs.length) {
      const { start, end, items } = jobs.shift();
      const bytes = await range(start, end - start);
      for (const tile of items) {
        const data = bytes.subarray(tile.start - start, tile.start - start + tile.size);
        if (data.toString('ascii', 0, 4) !== 'RIFF' || data.readUInt32LE(4) + 8 !== data.length ||
          data.toString('ascii', 8, 16) !== 'WEBPVP8L' || data[20] !== 47 ||
          (data.readUInt32LE(21) & 0x0fffffff) !== (511 | (511 << 14))) throw Error('Invalid 512² lossless tile ' + tile.path);
        await writeFile(join(dir, tile.path), data);
      }
      completed += items.length;
      if (completed === tiles.length || completed % 500 < items.length) console.log('Terrain ready:', completed);
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
}
