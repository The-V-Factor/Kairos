import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLibrary, activeEntry, validateLibrary, duplicatePlan, recordExport, setRoute, updateDetails, createPlan, updatePlan, storeLibrary, libraryKey } from '../library.mjs';
import { encodeWorkout } from '../workout.mjs';
import { sectionGrade } from '../motion/course.mjs';
import { defaults, examples } from '../fueling-model.mjs';
import { initialRecipe, generatedLibrary, calculateRecipe } from '../generation.mjs';
import { entryTerrain, rideTerrain, elevationAt } from '../terrain.mjs';
import { loadHaptics, storeHaptics, hapticsKey } from '../haptics.mjs';

test('generated simulation, reload, copy and export history retain the preview profile without changing the old plan', () => {
  const library = loadLibrary({ getItem: () => null }).library;
  const recipe = { ...initialRecipe(activeEntry(library), defaults), ...examples.climb };
  const expected = rideTerrain(calculateRecipe(recipe, activeEntry(library)).ride);
  const next = generatedLibrary(library, recipe), created = activeEntry(next);
  assert.deepEqual(created.terrain, expected); assert.deepEqual(next.plans[0], library.plans[0]);
  const reloaded = validateLibrary(JSON.parse(JSON.stringify(next)));
  const copied = duplicatePlan(reloaded, activeEntry(reloaded), { name: '复制', rideDate: '2026-11-18' });
  assert.deepEqual(activeEntry(copied).terrain, expected);
  const exported = recordExport(copied, activeEntry(copied), 'download');
  assert.deepEqual(exported.history[0].terrain, expected);
  assert.deepEqual(activeEntry(duplicatePlan(exported, exported.history[0], { name: '历史复用', rideDate: '2026-11-19' })).terrain, expected);
});
test('changing plan length clips or extends the viewing range without stretching a saved hill', () => {
  const library = loadLibrary({ getItem: () => null }).library, recipe = { ...initialRecipe(activeEntry(library), defaults), ...examples.climb };
  const generated = generatedLibrary(library, recipe), entry = activeEntry(generated);
  const edited = updateDetails(generated, entry.plan.id, { name: entry.name, rideDate: entry.rideDate, totalDistanceMeters: 60000 });
  assert.ok(Math.abs(elevationAt(entryTerrain(activeEntry(edited)), 20000) - 10000 * Math.sin(Math.atan(.05))) < 1e-7);
  assert.equal(elevationAt(entryTerrain(activeEntry(edited)), 20000), elevationAt(entryTerrain(entry), 20000));
  assert.equal(elevationAt(entryTerrain(activeEntry(edited)), 40000), null);
  const withoutRoute = setRoute(edited, entry.plan.id, null);
  assert.equal(entryTerrain(activeEntry(withoutRoute)), null);
});
test('the starter ride shows reproducible simulated elevation and a grade at the first cursor', () => {
  const load = () => activeEntry(loadLibrary({ getItem: () => null }).library);
  const sample = load(), terrain = entryTerrain(sample);
  assert.equal(terrain?.source, 'simulation');
  assert.deepEqual(terrain, entryTerrain(load()));
  assert.equal(terrain.distanceMeters, 75000);
  assert.equal(elevationAt(terrain, 37500), 404);
  assert.equal(sectionGrade(terrain, 37500, 75000).percent, -1.2);
  assert.ok(Number.isFinite(elevationAt(terrain, 0)) && Number.isFinite(elevationAt(terrain, 75000)));
  assert.deepEqual(sample.plan.stops.map(stop => stop.distanceMeters), [14500, 31600, 51100]);
});

test('only the unmodified legacy starter is enriched, without rewriting history or workout data', () => {
  const original = loadLibrary({ getItem: () => null }).library;
  const starter = activeEntry(original);
  delete starter.terrain;
  const old = recordExport(original, starter, 'download');
  const raw = JSON.stringify(old);
  const db = { getItem: key => key === libraryKey ? raw : null };
  const { library, needsSave } = loadLibrary(db);
  assert.equal(needsSave, false);
  assert.deepEqual(library.history, old.history);
  assert.equal(entryTerrain(activeEntry(library))?.source, 'simulation');
  assert.deepEqual(activeEntry(library).plan, starter.plan);
  assert.deepEqual(encodeWorkout(activeEntry(library).plan), encodeWorkout(starter.plan));

  const extra = { ...starter.plan.stops[0], reminder: '个人提醒' };
  const changed = updatePlan(library, { ...starter.plan, stops: [extra] });
  let stored;
  assert.equal(storeLibrary({ setItem: (_, v) => { stored = v; } }, changed), '');
  assert.deepEqual(activeEntry(loadLibrary({ getItem: () => stored }).library).terrain, activeEntry(library).terrain);
  const custom = createPlan(old, { name: '我的 75 km', rideDate: starter.rideDate, totalDistanceMeters: 75000 });
  assert.equal(entryTerrain(activeEntry(custom)), null);
  for (const patch of [{ name: '自己的路线' }, { plan: { ...starter.plan, totalDistanceMeters: 75500 } },
    { plan: { ...starter.plan, stops: [extra, ...starter.plan.stops.slice(1)] } }]) {
    const data = JSON.stringify({ ...original, plans: [{ ...starter, ...patch }] });
    assert.equal(entryTerrain(activeEntry(loadLibrary({ getItem: () => data }).library)), null);
  }
  const withTerrain = { ...starter, terrain: { version: 1, source: 'simulation', distanceMeters: 75000,
    points: [{ distanceMeters: 0, elevationMeters: 2 }, { distanceMeters: 75000, elevationMeters: 5 }] } };
  const saved = JSON.stringify({ ...original, plans: [withTerrain] });
  assert.deepEqual(activeEntry(loadLibrary({ getItem: () => saved }).library), withTerrain);
});

test('old libraries without terrain validate and malformed profile snapshots do not overwrite saved data', () => {
  const library = loadLibrary({ getItem: () => null }).library;
  delete activeEntry(library).terrain;
  assert.ok(!Object.hasOwn(activeEntry(validateLibrary(library)), 'terrain'));
  const bad = { ...library, plans: library.plans.map(p => ({ ...p, terrain: { version: 2 } })) };
  const loaded = loadLibrary({ getItem: () => JSON.stringify(bad) });
  assert.equal(loaded.writable, false); assert.ok(loaded.message.includes('未被覆盖'));
});
test('haptics default on, explicit off survives reload, broken or denied preferences do not block the ruler', () => {
  const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  assert.equal(loadHaptics(storage), true);
  assert.equal(storeHaptics(storage, false), ''); assert.equal(loadHaptics(storage), false);
  assert.equal(storeHaptics(storage, true), ''); assert.equal(loadHaptics(storage), true);
  data.set(hapticsKey, '{bad'); assert.equal(loadHaptics(storage), true);
  assert.equal(loadHaptics({ getItem: () => { throw Error('denied'); } }), true);
  assert.ok(storeHaptics({ setItem: () => { throw Error('quota'); } }, false).includes('本次有效'));
});
