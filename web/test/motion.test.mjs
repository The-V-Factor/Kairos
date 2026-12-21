import test from 'node:test';
import assert from 'node:assert/strict';
import { sectionGrade, nextVacancy, nearestPoint, pinLayout, pointAt, projector, panOffset, routeCamera, routePath } from '../motion/course.mjs';
import { profilePlot } from '../motion/atlas-plot.mjs';
import { terrainDomain, entryTerrain, elevationAt } from '../terrain.mjs';
import { liquidState } from '../motion/liquid.mjs';
import { altitude, playback, stepAt } from '../motion/controls.mjs';
import { actions, material } from '../motion/equipment.mjs';
import { confirmAt, strokeProgress } from '../motion/supply.mjs';
import { roundedMeters } from '../workout.mjs';
import { samplePlan, saveStop } from '../plan.mjs';

const stops = (...distances) => distances.map(distanceMeters => ({ distanceMeters }));
const plan = { totalDistanceMeters: 75000, stops: stops(14500, 31600, 42600, 51100, 66000) };

test('the same projected segment anchors the route, icon and touch target throughout an orbit', () => {
  const { vertices, length, real } = routePath({ plan });
  assert.equal(real, false);
  const targets = plan.stops.concat(stops(31600.1, 31600.2));
  for (const [width, height] of [[390, 460], [1000, 700]]) {
    for (let i = 0; i < 360; i += 3) {
      const camera = projector(width / 2, height / 2, width * (.24 + i / 3600), i * Math.PI / 180, .36 + i / 500);
      const points = vertices.map(([x, y]) => camera.project(x, y, .1));
      const pins = pinLayout(targets, at => pointAt(points, length, at), targets[i % targets.length].distanceMeters, width, height);
      assert.equal(pins.length, targets.length);
      for (const pin of pins) {
        const n = pin.stop.distanceMeters / length * (points.length - 1), j = Math.floor(n);
        const expected = [0, 1].map(axis => points[j][axis] + (points[j + 1][axis] - points[j][axis]) * (n - j));
        assert.deepEqual([pin.x, pin.y], expected);
        assert.equal(pin.r, width < 700 ? 14 : 16, 'selection must not change the object scale');
      }
    }
  }
});

test('map and profile magnify about the visible centre, even after panning', () => {
  const state = { profile: null, total: 75000, ruler: { domain: null } };
  for (const [w, h] of [[320, 231], [390, 445], [980, 642]]) {
    for (const [zoom, offset] of [[1, 0], [1.62, .12]]) {
      const view = { x: offset, y: -offset, pitch: .92, zoom };
      const position = z => routeCamera(w, h, { ...view, zoom: z }, -1.16).project(.41, .28, .19);
      const [x, y] = position(zoom), [u, v] = position(zoom * 1.62);
      assert.ok(Math.abs(u - w / 2 - (x - w / 2) * 1.62) < 1e-9);
      assert.ok(Math.abs(v - h / 2 - (y - h / 2) * 1.62) < 1e-9);
      const focus = state.total * (.5 - offset);
      for (const z of [zoom, zoom * 1.62]) {
        assert.equal(panOffset(offset, z), offset);
        const plot = profilePlot(state, w, h, z, focus);
        assert.ok(Math.abs(plot.distance(w / 2) - focus) < 1e-8);
      }
    }
  }
  assert.equal(panOffset(.35, 1), 0);
  assert.equal(panOffset(-.5, 2), -.25);
});

test('a GPS track keeps its aspect, provider length and unrecorded tail', () => {
  const points = [[179.8, 0], [-179.9, 300], [-179.8, 400]].map(([longitude, distanceMeters]) =>
    ({ longitude, latitude: 22, distanceMeters }));
  const route = { points, distanceMeters: 20000 };
  const { vertices, length, real } = routePath({ plan, route });
  assert.equal(real, true);
  assert.equal(length, 20000);
  assert.ok(vertices[0][0] < -.9);
  assert.ok(vertices.at(-1)[0] > .9);
  const half = pointAt(vertices, length, 10000);
  assert.ok(Math.abs(half[0]) < 1e-10);
  assert.equal(nearestPoint(vertices, length, ...half).meters, 10000);
  assert.equal(pointAt(vertices, length, 21000), null);
  assert.equal(pinLayout(plan.stops, at => pointAt(vertices, length, at), 31600, 390, 460).length, 1);
  const cropped = routePath({ plan: { totalDistanceMeters: 10000 }, route });
  assert.deepEqual(cropped.vertices.at(-1), half);
});

test('a rounded loop reaches the actual start and finish on the map and profile', () => {
  const points = [[113, 23], [113.1, 23.1], [113.2, 23], [113, 23]].map(([longitude, latitude], i) =>
    ({ longitude, latitude, distanceMeters: i * 25000, elevationMeters: 120 + i }));
  for (const distanceMeters of [74980, 75000, 75041]) {
    const entry = { plan, route: { distanceMeters, points } };
    const { vertices, length } = routePath(entry);
    assert.equal(length, plan.totalDistanceMeters);
    assert.deepEqual(pointAt(vertices, length, length), vertices[0]);
    assert.equal(elevationAt(entryTerrain(entry), length), 123);
    assert.equal(entry.route.distanceMeters, distanceMeters);
  }
  const shorter = { plan, route: { distanceMeters: 74200, points } };
  assert.equal(routePath(shorter).length, 74200);
  assert.equal(elevationAt(entryTerrain(shorter), 75000), null);
});

test('a dense cluster retains every anchor and the selected icon', () => {
  const points = [[10, 55], [75, 60]], list = stops(...Array.from({ length: 100 }, (_, i) => i));
  const pins = pinLayout(list, at => pointAt(points, 100, at), 47, 320, 150);
  assert.equal(pins.length, 100);
  assert.ok(pins.at(-1).active && pins.at(-1).icon);
  const visible = pins.filter(p => p.icon);
  for (const [i, p] of visible.entries()) {
    for (const q of visible.slice(i + 1)) {
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= p.r + q.r);
    }
  }
  assert.ok(visible.length < list.length);
  assert.deepEqual([pins.at(-1).x, pins.at(-1).y], pointAt(points, 100, 47));
});

test('a stop behind a visible icon cannot intercept a tap on that icon', () => {
  const list = stops(37500, 38800, 43200);
  const position = at => [193 + (at - 37500) * 334 / 75000, 200];
  for (const active of [37500, 38800]) {
    const pins = pinLayout(list, position, active, 390, 440);
    assert.deepEqual(pins.filter(p => !p.covered).map(p => p.stop.distanceMeters), [43200, active]);
    assert.equal(pins.at(-1).icon, true);
    assert.equal(pins[0].icon, false);
  }
});

test('touch projects onto a segment, even between samples or past a degenerate vertex', () => {
  assert.deepEqual(nearestPoint([[0, 0], [60, 80]], 2000, 38, 34), { meters: 1000, distance: 10 });
  assert.deepEqual(nearestPoint([[0, 0], [0, 0], [4, 0]], 20, 2, 0), { meters: 15, distance: 0 });
});

test('grade never bridges a missing tail and uses the last measured section at the finish', () => {
  const route = { source: 'route', distanceMeters: 3000, points: [
    { distanceMeters: 0, elevationMeters: -20 }, { distanceMeters: 1500, elevationMeters: 55 },
    { distanceMeters: 3000, elevationMeters: 10 },
  ] };
  assert.deepEqual(sectionGrade(route, 0, 5000), { start: 0, end: 1000, percent: 5 });
  assert.deepEqual(sectionGrade(route, 3000, 5000), { start: 2000, end: 3000, percent: -3 });
  assert.deepEqual(sectionGrade(route, 450, 500), { start: 0, end: 500, percent: 5 });
  assert.equal(sectionGrade(route, 3100, 5000), null);
  assert.equal(sectionGrade(null, 0, 100), null);
});

test('a zoomed profile uses the same meters for its curve, pointer and markers', () => {
  const profile = { source: 'route', distanceMeters: 64000, points: [
    { distanceMeters: 0, elevationMeters: -30 }, { distanceMeters: 31600, elevationMeters: 470 },
    { distanceMeters: 64000, elevationMeters: 120 },
  ] };
  const state = { profile, total: 75000, ruler: { domain: terrainDomain(profile) } };
  for (const width of [320, 390, 960]) {
    for (const zoom of [1, 1.62, 3.4]) {
      const plot = profilePlot(state, width, 440, zoom, 31600);
      const [x, y] = plot.position(31600);
      assert.equal(y, plot.yAt(470));
      assert.equal(roundedMeters(plot.distance(x)), 31600);
      assert.ok(Math.abs(plot.distance(-100) - plot.from) < 1e-7);
      assert.ok(Math.abs(plot.distance(width + 100) - plot.to) < 1e-7);
      assert.equal(plot.position(66000)[1], plot.base);
    }
  }
  const empty = profilePlot({ ...state, profile: null, ruler: { domain: null } }, 390, 440, 1, 0);
  assert.equal(empty.position(0)[1], empty.position(75000)[1]);
  assert.equal(empty.distance(empty.right), 75000);
});

test('the overview labels measured, simulated and absent elevations distinctly', () => {
  const profile = { source: 'simulation', distanceMeters: 100, points: [
    { distanceMeters: 0, elevationMeters: -7 }, { distanceMeters: 100, elevationMeters: 9 },
  ] };
  assert.equal(altitude(profile, 50), '模拟海拔 1 m');
  assert.equal(altitude({ ...profile, source: 'route' }, 0), '海拔 -7 m');
  assert.equal(altitude(profile, 101), '超出海拔范围');
  assert.equal(altitude(null, 25), '暂无海拔');
});

test('water level and flow follow fill, tilt and depletion, including reverse scrubbing', () => {
  const full = liquidState(0, 'idle').f;
  let lastFill = 0, lastPour = full;
  for (let i = 0; i <= 160; i++) {
    const fill = liquidState(i / 160, 'fill'), pour = liquidState(i / 160, 'pour');
    assert.ok(fill.f >= lastFill && fill.f <= full);
    assert.ok(pour.f <= lastPour + .00001 && pour.f >= 0);
    assert.ok(Number.isFinite(fill.surface) && Number.isFinite(pour.surface));
    if (pour.flux > 0) {
      assert.ok(pour.a > 0, 'the bottle tips towards the rightward stroke');
      const lip = -175 * Math.cos(pour.a) + 64 * Math.sin(pour.a);
      assert.ok(lip > pour.surface);
      assert.ok(pour.f > 0);
    }
    lastFill = fill.f; lastPour = pour.f;
  }
  assert.equal(lastFill, full);
  assert.equal(lastPour, 0);
  assert.equal(liquidState(.2, 'pour').flux, 0);
  assert.ok(liquidState(.51, 'pour').flux > .9);
  const mid = liquidState(.53, 'pour');
  liquidState(.84, 'pour');
  assert.deepEqual(liquidState(.53, 'pour'), mid);
});

test('each kind has distinct add and remove motions', () => {
  assert.deepEqual(['water', 'gel', 'custom'].map(kind => [material(kind, false), material(kind, true)]),
    [['fill', 'pour'], ['pack', 'tear'], ['attach', 'detach']]);
});

test('supply cues name the action and all objects share the same two gesture directions', () => {
  const hand = { w: 390, h: 260, x: 252, clientY: 530 };
  for (const [kind, add, remove] of [['water', '装入', '倒掉'], ['gel', '装入', '撕开'], ['custom', '挂上', '摘下']]) {
    hand.action = material(kind, false);
    assert.equal(actions[hand.action].label, add);
    assert.ok(strokeProgress(hand, 0, -95) >= confirmAt);
    assert.ok(strokeProgress(hand, kind === 'water' ? -18 : 18, -105) >= confirmAt);
    assert.equal(strokeProgress(hand, 0, 110), 0);
    assert.equal(strokeProgress(hand, 98, -9), 0);
    assert.ok(strokeProgress(hand, 0, -25) < confirmAt);
    hand.action = material(kind, true);
    assert.equal(actions[hand.action].label, remove);
    assert.ok(strokeProgress(hand, 86, 0) >= confirmAt);
    assert.ok(strokeProgress(hand, 86, kind === 'water' ? -15 : 15) >= confirmAt);
    assert.equal(strokeProgress(hand, 5, 92), 0);
    assert.equal(strokeProgress(hand, 0, -95), 0);
    assert.equal(strokeProgress(hand, -90, 0), 0);
    assert.ok(strokeProgress(hand, 19, 0) < confirmAt);
    assert.ok(strokeProgress({ ...hand, w: 320, x: 277 }, 37, 0) >= confirmAt);
    assert.equal(strokeProgress(hand, 0, 0), 0);
  }
});

test('a new pocket never silently reuses a rounded stop or exceeds the finish', () => {
  assert.equal(nextVacancy(plan, 37500), 37500);
  assert.equal(nextVacancy(plan, 31600), 37100);
  assert.equal(nextVacancy({ totalDistanceMeters: .2, stops: stops(0, .1, .2) }, .1), null);
  assert.equal(nextVacancy({ totalDistanceMeters: .2, stops: stops(.1, .2) }, .1), 0);
  assert.equal(stepAt(14), .1);
  assert.equal(stepAt(7500), 100);
  assert.equal(stepAt(7500, true), 1000);
});

test('a full bench reports the stop limit without replacing any existing reminder', () => {
  const plan = samplePlan();
  plan.stops = Array.from({ length: 100 }, (_, i) => ({ ...plan.stops[0], id: String(i), distanceMeters: i * 100 }));
  const extra = { ...plan.stops[0], id: 'new', distanceMeters: nextVacancy(plan, 9900) };
  assert.throws(() => saveStop(plan, extra), /100 个补给点/);
  assert.equal(plan.stops.length, 100);
  assert.equal(saveStop(plan, { ...plan.stops[0], reminder: '补水' }).stops[0].reminder, '补水');
});

test('rehearsal pauses at all clustered stops without changing the plan', () => {
  const passed = [];
  const state = { plan: { stops: stops(0, 200, 200.1, 201, 11400, 90000) }, total: 90000, at: 90000, playing: true,
    seek(n) { this.at = roundedMeters(n); }, pause() { this.playing = false; } };
  const old = structuredClone(state.plan);
  const clock = playback(state, stop => passed.push(stop.distanceMeters));
  clock.start();
  clock.advance(.2);
  assert.equal(state.at, 0);
  assert.deepEqual(passed, [0]);
  for (let i = 0; i < 500 && state.playing; i++) clock.advance(.2);
  assert.deepEqual(passed, old.stops.map(p => p.distanceMeters));
  assert.equal(state.at, 90000);
  assert.equal(state.playing, false);
  assert.deepEqual(state.plan, old);
});
