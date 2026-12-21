import test from 'node:test';
import assert from 'node:assert/strict';
import { samplePlan } from '../plan.mjs';
import { memoryStore as storage, readAll } from './store-helper.mjs';
import { libraryKey, loadLibrary, storeLibrary, loadTrack, trackKey, activeEntry, createPlan, updatePlan, updateDetails, selectPlan, duplicatePlan, deletePlan, restorePlan, recordExport, validateLibrary, validateDate } from '../library.mjs';

const day = '2026-11-13', now = '2026-11-13T09:00:00.000Z';
function setup() { const db = storage(); return { db, library: loadLibrary(db, day, now).library }; }

test('an empty database starts with its own sample and ignores previous single drafts', async () => {
  const db = storage(), key = 'kairos.web.plan.v1';
  const old = JSON.stringify({ version: 1, plan: samplePlan() });
  db.setItem(key, old);
  const loaded = loadLibrary(db, day, now);
  assert.equal(loaded.needsSave, true);
  assert.notEqual(loaded.library.activePlanID, JSON.parse(old).plan.id);
  assert.equal(activeEntry(loaded.library).rideDate, day);
  await storeLibrary(db, loaded.library);
  assert.equal(loadLibrary(db).needsSave, false);
  assert.deepEqual(await readAll(db), loaded.library);
  assert.equal(db.getItem(key), old);
});

test('creating and switching plans isolates edits and restores the active plan after reload', async () => {
  let { db, library } = setup();
  const first = structuredClone(activeEntry(library));
  library = createPlan(library, { name: '河堤', rideDate: '2026-11-14', totalDistanceMeters: 100000 }, now);
  const secondID = library.activePlanID;
  assert.equal(activeEntry(library).plan.stops.length, 0);
  library = updatePlan(library, { ...activeEntry(library).plan, totalDistanceMeters: 120000 }, now);
  assert.deepEqual(library.plans.find(p => p.plan.id === first.plan.id), first);
  library = selectPlan(library, first.plan.id);
  assert.deepEqual(activeEntry(library), first);
  library = selectPlan(library, secondID);
  await storeLibrary(db, library);
  assert.equal(activeEntry(loadLibrary(db, day, now).library).plan.totalDistanceMeters, 120000);
});

test('rename and date changes affect only the requested entry', () => {
  let { library } = setup(); const first = structuredClone(activeEntry(library));
  library = createPlan(library, { name: '第二趟', rideDate: day, totalDistanceMeters: 80000 }, now);
  const second = structuredClone(activeEntry(library));
  library = updateDetails(library, first.plan.id, { name: '周末骑行', rideDate: '2026-11-15' }, now);
  assert.deepEqual(activeEntry(library), second);
  assert.equal(library.plans[0].name, '周末骑行');
  assert.deepEqual(library.plans[0].plan, first.plan);
});

test('copy gets a new plan and new point IDs, without changing distances or source', () => {
  let { library } = setup(); const original = structuredClone(activeEntry(library));
  library = duplicatePlan(library, original, { name: '周日副本', rideDate: '2026-11-15' }, now);
  const copy = activeEntry(library);
  assert.notEqual(copy.plan.id, original.plan.id);
  assert.deepEqual(copy.plan.stops.map(p => p.distanceMeters), original.plan.stops.map(p => p.distanceMeters));
  assert.ok(copy.plan.stops.every((p, i) => p.id !== original.plan.stops[i].id));
  assert.deepEqual(library.plans[0], original);
});

test('history is an immutable export snapshot; renaming, editing and deleting do not rewrite it', async () => {
  let { library } = setup(); const original = structuredClone(activeEntry(library));
  library = await recordExport(library, original, 'download', { now });
  const snapshot = structuredClone(library.history[0]);
  library = updateDetails(library, original.plan.id, { name: '已改名', rideDate: '2026-11-20' }, now);
  library = updatePlan(library, { ...activeEntry(library).plan, stops: activeEntry(library).plan.stops.slice(1) }, now);
  library = deletePlan(library, original.plan.id);
  assert.deepEqual(library.history[0], snapshot);
  assert.equal(library.activePlanID, null);
  library = duplicatePlan(library, snapshot, { name: '历史复用', rideDate: day }, now);
  assert.deepEqual(activeEntry(library).plan.stops.map(s => s.reminder), original.plan.stops.map(s => s.reminder));
  assert.notEqual(activeEntry(library).plan.id, snapshot.plan.id);
  assert.deepEqual(library.history[0], snapshot);
});

test('same export version is deduplicated but changed contents retain separate versions', async () => {
  let { library } = setup();
  library = await recordExport(library, activeEntry(library), 'download', { now });
  const id = library.history[0].id;
  library = await recordExport(library, activeEntry(library), 'share', { now: '2026-11-13T10:00:00.000Z' });
  assert.equal(library.history.length, 1);
  assert.equal(library.history[0].id, id);
  assert.equal(library.history[0].method, 'share');
  assert.equal(library.history[0].exportedAt, '2026-11-13T10:00:00.000Z');
  library = updatePlan(library, { ...activeEntry(library).plan, stops: activeEntry(library).plan.stops.slice(1) }, now);
  library = await recordExport(library, activeEntry(library), 'download', { now });
  assert.equal(library.history.length, 2);
});

test('lazy export comparison preserves track versions and avoids reading unrelated snapshots', async () => {
  let { db, library } = setup();
  const first = structuredClone(activeEntry(library));
  library = await recordExport(library, first, 'download');
  const firstID = library.history[0].id;
  await storeLibrary(db, library);
  const saved = library;
  library = structuredClone(library);
  activeEntry(library).terrain.points[0].elevationMeters += 10;
  library = await recordExport(library, activeEntry(library), 'share');
  library = await recordExport(library, { ...first, name: '另一次骑行' }, 'share');
  await storeLibrary(db, library, saved);
  assert.deepEqual(await readAll(db), library);

  const reloaded = loadLibrary(db).library;
  assert.ok(reloaded.history.every(item => !item.terrain));
  const calls = [], read = db.read;
  db.read = key => { calls.push(key); return read(key); };
  const again = await recordExport(reloaded, first, 'share', { storage: db, now });
  assert.deepEqual(calls, reloaded.history.slice(1).map(trackKey));
  assert.equal(again.history.length, 3);
  assert.equal(again.history[0].id, firstID);
  assert.equal(again.history[0].method, 'share');
  assert.ok(reloaded.history.every(item => !item.terrain));
  await storeLibrary(db, again, reloaded);
  assert.deepEqual((await readAll(db)).history[0].terrain, first.terrain);
  const noTerrain = { ...first, terrain: undefined };
  const changed = await recordExport(reloaded, noTerrain, 'download', { storage: db });
  assert.equal(changed.history.length, 4);
});

test('editing one plan leaves unopened tracks intact, removing a route frees the right record', async () => {
  let { db, library } = setup();
  const original = activeEntry(library);
  library = duplicatePlan(library, original, { name: '第二份', rideDate: day }, now);
  await storeLibrary(db, library);
  const thin = loadLibrary(db).library;
  await loadTrack(db, activeEntry(thin));
  const next = structuredClone(thin);
  delete activeEntry(next).terrain;
  await storeLibrary(db, next, thin);
  assert.ok(!db.sizes[trackKey(activeEntry(next))]);
  assert.deepEqual((await readAll(db)).plans[0], original);
});

test('deleting the active or last plan preserves history and can be undone', async () => {
  let { library, db } = setup(); const original = structuredClone(activeEntry(library));
  library = createPlan(library, { name: '另一份', rideDate: day, totalDistanceMeters: 50000 }, now);
  const second = activeEntry(library);
  library = deletePlan(library, second.plan.id);
  assert.equal(library.activePlanID, original.plan.id);
  library = deletePlan(library, original.plan.id);
  assert.equal(activeEntry(library), null);
  await storeLibrary(db, library);
  assert.equal(loadLibrary(db, day, now).library.plans.length, 0);
  library = restorePlan(library, original);
  assert.deepEqual(activeEntry(library), original);
  assert.throws(() => restorePlan(library, original));
});

test('invalid dates, names, duplicate IDs and missing active references are rejected', async () => {
  const { library } = setup();
  assert.equal(validateDate('2028-02-29'), '2028-02-29');
  for (const date of ['2026-02-29', '2026-11-31', '2026-1-2', 'invalid']) assert.throws(() => validateDate(date));
  for (const name of ['', '  ', 'a'.repeat(61)]) assert.throws(() => createPlan(library, { name, rideDate: day, totalDistanceMeters: 1000 }, now));
  assert.throws(() => validateLibrary({ ...library, activePlanID: 'missing' }));
  assert.throws(() => validateLibrary({ ...library, plans: [...library.plans, library.plans[0]] }));
  await assert.rejects(recordExport(library, activeEntry(library), 'completed', { now }));
  assert.throws(() => updatePlan(library, { ...activeEntry(library).plan, id: samplePlan().id }, now));
});

test('damaged or future library data stays untouched instead of falling back and overwriting it', () => {
  for (const raw of ['{broken', JSON.stringify({ version: 99 })]) {
    const db = storage(); db.setItem(libraryKey, raw);
    const loaded = loadLibrary(db, day, now);
    assert.equal(loaded.writable, false);
    assert.equal(loaded.needsSave, false);
    assert.ok(loaded.message);
    assert.equal(db.getItem(libraryKey), raw);
  }
});

test('denied storage is reported, does not claim persistence, and keeps the in-memory plan usable', async () => {
  const denied = { sizes: {}, getItem() { throw new Error('Denied'); }, write() { throw new Error('Denied'); } };
  const loaded = loadLibrary(denied, day, now);
  assert.equal(loaded.writable, false);
  assert.ok(activeEntry(loaded.library));
  const before = structuredClone(loaded.library);
  await assert.rejects(storeLibrary(denied, loaded.library), /Denied/);
  assert.deepEqual(loaded.library, before);
});
