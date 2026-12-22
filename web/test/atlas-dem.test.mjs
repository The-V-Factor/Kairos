import test from 'node:test';
import assert from 'node:assert/strict';
import { tileID } from '../../tools/package-terrain.mjs';
import { coverage, covered } from '../motion/coverage.mjs';
import { routePath, routeCamera, pointAt, centreAnchor, orbit, boundPan } from '../motion/course.mjs';
import { entryTerrain } from '../terrain.mjs';
import { infer, heightAt, columns, rows } from '../motion/landform.mjs';
import { tilePoint, tilesInView, decodePixels, terrainSource } from '../motion/dem.mjs';

const plan = { totalDistanceMeters: 75000 };
const coords = [[113.77, 23.63, 110], [113.80, 23.66, 710], [113.85, 23.62, 200]];
const route = { distanceMeters: 75000, points: coords.map(([longitude, latitude, elevationMeters], i) =>
  ({ longitude, latitude, elevationMeters, distanceMeters: 37500 * i })) };
const path = routePath({ plan, route });

test('self-hosted rows include mountain, waterway and remote mainland samples at both resolutions', () => {
  for (const z of [8, 9]) {
    const spans = Object.values(coverage[z]);
    let count = 0;
    for (const row of spans) {
      assert.equal(row.length % 2, 0);
      for (let i = 0; i < row.length; i += 2) {
        assert.ok(row[i + 1] >= row[i] && (i === 0 || row[i - 1] < row[i]));
        count += row[i + 1] - row[i] + 1;
      }
    }
    assert.equal(count, z === 8 ? 994 : 3353);
    for (const [lon, lat] of [[113.77, 23.63], [113.23, 22.93], [116.4, 39.9], [87.6, 43.8], [91.1, 29.6], [109.5, 18.3]]) {
      const [x, y] = tilePoint(z, lon, lat).map(Math.floor);
      assert.ok(covered(z, x, y));
    }
  }
  assert.equal(covered(8, 0, 0), false);
  assert.equal(tileID(0, 0, 0), 0);
  assert.equal(tileID(12, 3423, 1763), 19078479);
});

test('inverse coordinates land on the original GPS points and the correct DEM tile', () => {
  const { geo } = path;
  coords.forEach(([lon, lat], i) => {
    const [x, z] = pointAt(path.vertices, path.length, i * 37500);
    assert.ok(Math.abs(geo.longitude + x * geo.lonStep - lon) < 1e-9);
    assert.ok(Math.abs(geo.latitude - z * geo.latStep - lat) < 1e-9);
  });
  assert.deepEqual(tilePoint(11, 113.77, 23.63).map(Math.floor), [1671, 885]);
  assert.equal(routePath({ plan }).geo, null);
  assert.deepEqual(tilesInView(null, 8), []);
});

test('Terrarium height uses all channels, including negative values, and rejects transparent tiles', () => {
  const image = new Uint8ClampedArray([128, 12, 128, 255, 127, 255, 0, 255, 130, 4, 64, 255]);
  assert.deepEqual([...decodePixels(image)], [12.5, -1, 516.25]);
  image[3] = 0;
  assert.throws(() => decodePixels(image));
});

test('inference follows the supplied route profile and never invents a mountain on a flat ride', () => {
  const h = infer(path, entryTerrain({ route, plan }));
  const at = i => heightAt(h, ...path.vertices[i]);
  assert.ok(at(400) > 600);
  assert.ok(at(0) < 150);
  assert.ok(at(800) < 270);
  assert.ok(h.every(Number.isFinite));
  const flat = infer(path, { distanceMeters: 75000, points: [0, 75000].map(distanceMeters => ({ distanceMeters, elevationMeters: 4 })) });
  assert.ok(flat.every(v => v === 4));
  assert.ok(infer(path, null).every(v => v === 0));
});

test('triangle interpolation keeps points on the actual mesh even at the last row or column', () => {
  const h = Float32Array.from({ length: columns * rows }, (_, i) => i);
  assert.equal(heightAt(h, -1, -.585), 0);
  assert.equal(heightAt(h, 1, .585), h.length - 1);
  assert.equal(heightAt(h, 0, 0), (h.length - 1) / 2);
});

test('zoom limits detail requests to the visible region, even on a long route', () => {
  const wide = { ...path.geo, lonStep: 0.6, latStep: 0.55 };
  const cam = x => routeCamera(390, 400, { x, y: 0, pitch: 1, zoom: 6 }, 0);
  const left = tilesInView(wide, 11, cam(0.25), 390, 400);
  const right = tilesInView(wide, 11, cam(-0.25), 390, 400);
  assert.ok(left.length > 0 && left.length <= 16);
  assert.ok(right.length > 0 && right.length <= 16);
  assert.notDeepEqual(left, right);
  assert.deepEqual(tilesInView({ ...wide, latitude: -72 }, 9), []);
  assert.deepEqual(tilesInView({ ...wide, lonStep: 150, latStep: 80 }, 8), []);
});

const camera = routeCamera(390, 350, { x: 0, y: 0, pitch: .9, zoom: 3 }, -.6);
test('north/south tracks fill the long edge and preserve the compass and sampling axes', async () => {
  const points = [23.61, 23.63, 23.65].map((latitude, i) => ({ latitude, longitude: 113.77, distanceMeters: i * 37500 }));
  const north = routePath({ route: { ...route, points }, plan }, true);
  assert.equal(north.geo.portrait, true);
  assert.ok(north.vertices.at(-1)[0] > .92);
  let heights;
  const source = terrainSource(north.geo, null, layer => heights = layer.heights,
    async () => Float32Array.from({ length: 512 ** 2 }, (_, i) => Math.floor(i / 512)));
  await source.update(1, camera, 390, 350);
  for (const [i, point] of points.entries()) {
    const y = tilePoint(9, point.longitude, point.latitude)[1];
    assert.ok(Math.abs(heightAt(heights, ...north.vertices[i * 400]) - ((y % 1) * 512 - .5)) < .001);
  }
});

test('after panning and zooming the compass orbits the visible centre at every heading', () => {
  const view = { spin: -.8, pitch: .91, zoom: 2.7, x: .07, y: -.12 };
  const anchor = centreAnchor(390, 400, routeCamera(390, 400, view, view.spin), () => .11);
  for (let i = 0; i < 360; i += 5) {
    const spin = i * Math.PI / 180;
    const turned = orbit(390, 400, view, anchor, spin, .77);
    const [x, y] = routeCamera(390, 400, turned, spin).project(...anchor);
    assert.equal(turned.zoom, view.zoom);
    assert.ok(Math.hypot(x - 195, y - 200) < .0001);
  }
});

const image = n => new Float32Array(512 ** 2).fill(n);
test('diagonal pans cannot push a tilted board out of a phone or desktop viewport', () => {
  const relief = (x, z) => .06 + .05 * x * z;
  for (const [w, h] of [[390, 383], [1230, 410]]) {
    for (const pitch of [.45, .65, 1.36]) for (let i = 0; i < 360; i += 10) {
      const spin = i * Math.PI / 180;
      const view = { spin, pitch, zoom: 6.8, x: .44, y: -.44 };
      const panned = boundPan(w, h, view, relief);
      const anchor = centreAnchor(w, h, routeCamera(w, h, panned, spin), relief);
      assert.ok(Math.abs(anchor[0]) <= 1 && Math.abs(anchor[1]) <= .585 && anchor[2] > 0);
    }
  }
});

test('a cached middle layer opens without waiting for a missing overview', async () => {
  const sizes = Object.fromEntries(tilesInView(path.geo, 9).map(id => ['terrain/v1/' + id, 80]));
  const shown = [], fetched = [];
  const source = terrainSource(path.geo, { sizes }, layer => shown.push(layer), async key => {
    fetched.push(key);
    return image(100);
  });
  await source.update(1, camera, 390, 350);
  assert.deepEqual(shown.map(layer => [layer.z, layer.warm]), [[9, true]]);
  assert.ok(fetched.every(key => key.startsWith('9/')));
});

test('only request near tiles after zoom and retain complete DEM on partial failure', async () => {
  const shown = [], fetched = [];
  let broken = true;
  const source = terrainSource(path.geo, null, layer => shown.push(layer), async key => {
    const z = +key.split('/')[0];
    fetched.push(z);
    if (broken && z === 11) throw Error('missing near tile');
    return image(z);
  });
  await source.update(1, camera, 390, 350);
  assert.deepEqual(shown.map(v => v.z), [8, 9]);
  assert.ok(!fetched.includes(11));
  await source.update(3, camera, 390, 350);
  assert.ok(fetched.includes(11));
  assert.equal(shown.at(-1).z, 9);
  assert.ok(shown.at(-1).heights.every(x => x === 9));
  source.cancel();
  broken = false;
  await source.update(3, camera, 390, 350);
  assert.equal(shown.at(-1).z, 11);
  assert.ok(shown.at(-1).heights.includes(11));
  const count = fetched.length;
  await source.update(3, camera, 390, 350);
  await source.update(1, camera, 390, 350);
  assert.equal(fetched.length, count);
  assert.equal(shown.at(-1).z, 9);
});

test('failed and late terrain never displace inference or the next route', async () => {
  const shown = [];
  let resume;
  const source = terrainSource(path.geo, null, layer => shown.push(layer), async () => {
    await new Promise(resolve => { resume = resolve; });
    return image(999);
  });
  const pending = source.update(1, camera, 390, 350);
  source.cancel();
  resume();
  await pending;
  const offline = terrainSource(path.geo, null, layer => shown.push(layer), async () => { throw Error('offline'); });
  await offline.update(3, camera, 390, 350);
  assert.deepEqual(shown, []);
});
