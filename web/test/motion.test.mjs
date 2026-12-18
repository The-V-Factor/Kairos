import test from 'node:test';
import assert from 'node:assert/strict';
import { nextVacancy, nearestPoint, pinLayout, pointAt, projector, routePath } from '../motion/course.mjs';
import { liquidState } from '../motion/liquid.mjs';
import { altitude, playback, stepAt } from '../motion/controls.mjs';
import { material } from '../motion/equipment.mjs';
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
      const pins = pinLayout(points, length, targets, targets[i % targets.length].distanceMeters, width, height);
      assert.equal(pins.length, targets.length);
      for (const pin of pins) {
        const n = pin.stop.distanceMeters / length * (points.length - 1), j = Math.floor(n);
        const expected = [0, 1].map(axis => points[j][axis] + (points[j + 1][axis] - points[j][axis]) * (n - j));
        assert.deepEqual([pin.x, pin.y], expected);
        assert.equal(pin.cy, pin.y - (width < 700 ? 36 : 48));
      }
    }
  }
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
  assert.equal(pinLayout(vertices, length, plan.stops, 31600, 390, 460).length, 1);
  const cropped = routePath({ plan: { totalDistanceMeters: 10000 }, route });
  assert.deepEqual(cropped.vertices.at(-1), half);
});

test('a dense cluster retains every anchor and the selected icon', () => {
  const points = [[10, 55], [75, 60]], list = stops(...Array.from({ length: 100 }, (_, i) => i));
  const pins = pinLayout(points, 100, list, 47, 320, 150);
  assert.equal(pins.length, 100);
  assert.ok(pins.at(-1).active && pins.at(-1).icon);
  const visible = pins.filter(p => p.icon);
  for (const [i, p] of visible.entries()) {
    for (const q of visible.slice(i + 1)) {
      assert.ok(Math.hypot(p.x - q.x, p.cy - q.cy) >= p.r + q.r);
    }
  }
  assert.equal(pins.filter(p => p.label).length, 0);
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
      const lip = -175 * Math.cos(pour.a) - 64 * Math.sin(pour.a);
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
