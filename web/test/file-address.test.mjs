import test from 'node:test';
import assert from 'node:assert/strict';
import { fileKey } from '../storage.mjs';
import { createFileAddressPreparer } from '../file-address.mjs';

function environment() {
  const entries = new Map(), registrations = [];
  const storage = { available: true, setItem: async (key, file) => { entries.set(key, file); } };
  return { entries, storage, registrations, options: {
    secure: true, baseURL: 'https://kairos.example/',
    serviceWorker: { register: async (...args) => { registrations.push(args); return { active: { state: 'activated' } }; } },
    storage,
  } };
}
const file = text => new File([text], 'Kairos-1234.workout', { type: 'application/octet-stream' });

test('main-page preparation uses the file-only scope and returns exact current bytes without Web Share', async () => {
  const env = environment(), prepare = createFileAddressPreparer(env.options);
  const url = await prepare(file('current plan'), '1234');
  assert.equal(url, 'https://kairos.example/open/Kairos-1234.workout');
  assert.deepEqual(env.registrations, [['https://kairos.example/open/worker.mjs', { scope: 'https://kairos.example/open/', type: 'module' }]]);
  const response = env.entries.get(fileKey);
  assert.equal(await response.text(), 'current plan');
  assert.equal(response.name, 'Kairos-1234.workout');
  assert.equal(response.type, 'application/octet-stream');
});
test('a slower previous preparation cannot overwrite the latest edited plan', async () => {
  const env = environment(), originalPut = env.storage.setItem;
  let release, started;
  const firstWrite = new Promise(resolve => { started = resolve; });
  env.storage.setItem = async (url, response) => {
    if (!release) { await new Promise(resolve => { release = resolve; started(); }); }
    await originalPut(url, response);
  };
  const prepare = createFileAddressPreparer(env.options);
  const first = prepare(file('before edit'), '1234');
  await firstWrite;
  const second = prepare(file('after edit'), '1234');
  release(); await first;
  await second;
  assert.equal(env.entries.size, 1);
  assert.equal(await env.entries.get(fileKey).text(), 'after edit');
  assert.equal(env.registrations.length, 1);
});
test('a failed database write rejects, and the next preparation can recover', async () => {
  const env = environment(), put = env.storage.setItem;
  env.storage.setItem = async () => { throw new Error('Quota exceeded'); };
  const prepare = createFileAddressPreparer(env.options);
  await assert.rejects(prepare(file('failed'), '1234'), /Quota/);
  assert.equal(env.entries.size, 0);
  env.storage.setItem = put;
  await prepare(file('recovered'), '5678');
  assert.equal(await env.entries.get(fileKey).text(), 'recovered');
});
test('unsupported environments reject without attempting registration', async () => {
  const env = environment();
  for (const overrides of [{ secure: false }, { serviceWorker: undefined }, { storage: undefined }]) {
    await assert.rejects(createFileAddressPreparer({ ...env.options, ...overrides })(file('plan'), '1234'));
  }
  assert.equal(env.registrations.length, 0);
});
test('the file is not ready until the worker finishes activating', async () => {
  const env = environment();
  let check, started;
  const watching = new Promise(resolve => { started = resolve; });
  const worker = { state: 'activating', addEventListener: (_, fn) => { check = fn; started(); }, removeEventListener: () => {} };
  env.options.serviceWorker.register = async () => ({ active: worker });
  const pending = createFileAddressPreparer(env.options)(file('ready after activation'), '1234');
  await watching;
  assert.equal(env.entries.size, 0);
  worker.state = 'activated'; check();
  await pending;
  assert.equal(await env.entries.get(fileKey).text(), 'ready after activation');
});
