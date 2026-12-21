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
