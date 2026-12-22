import test from 'node:test';
import assert from 'node:assert/strict';
import { limit, warning, byteSize, nextUsage, StorageFull } from '../storage.mjs';

test('counts the exact UTF-8 key and value, or binary payload, in decimal MB', () => {
  assert.equal(limit, 200_000_000);
  assert.equal(warning, 160_000_000);
  assert.equal(byteSize('计划', '水🚴'), 13);
  assert.equal(byteSize('file', new Blob(['🚴'])), 8);
  assert.equal(byteSize('f', new File(['a'], '骑', { type: 'text/plain' })), 15);
  assert.throws(() => nextUsage({}, { broken: {} }), TypeError);
});

test('at the limit only net growth is rejected, with atomic replacement and deletion', () => {
  const sizes = { plans: limit - 3, old: 3 };
  assert.deepEqual(nextUsage(sizes, { old: null, new: '' }), { plans: limit - 3, new: 3 });
  assert.throws(() => nextUsage(sizes, { old: null, new: '1' }), StorageFull);
  assert.deepEqual(sizes, { plans: limit - 3, old: 3 });
  assert.deepEqual(nextUsage(sizes, { plans: 'x' }), { plans: 6, old: 3 });
  assert.deepEqual(nextUsage(sizes, { old: null }), { plans: limit - 3 });
});

test('terrain is disposable, bounded and cannot displace a plan or cause a storage warning', () => {
  const before = { plans: 1, 'terrain/old': 8_000_000, 'terrain/recent': 4_000_000 };
  assert.deepEqual(nextUsage(before, { 'terrain/new': 'a' }), {
    plans: 1, 'terrain/recent': 4_000_000, 'terrain/new': 12,
  });
  assert.deepEqual(nextUsage({ plans: warning - 1 }, { 'terrain/x': 'a' }), { plans: warning - 1 });
  assert.deepEqual(nextUsage({ plans: limit - 3, 'terrain/old': 3 }, { new: '' }), { plans: limit - 3, new: 3 });
  assert.throws(() => nextUsage({ plans: limit - 3, 'terrain/old': 3 }, { new: 'a' }), StorageFull);
});
