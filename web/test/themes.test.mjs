import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { themes, themeKey, loadTheme, storeTheme } from '../themes.mjs';
import { libraryKey } from '../library.mjs';

test('both pages wait for the IndexedDB theme before displaying the body', () => {
  const bootstrap = readFileSync(new URL('../theme-init.js', import.meta.url), 'utf8');
  for (const page of ['index.html', 'calculator.html']) {
    const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    assert.match(html.split('</head>')[0], /href="\.\/workbench\.css">\s*<script src="\.\/theme-init\.js"><\/script>/);
  }
  const root = { dataset: {} }, meta = {};
  const context = {
    URL, location: { href: 'https://kairos.test/' },
    document: { documentElement: root, querySelector: () => meta },
    getComputedStyle: () => ({ getPropertyValue: name => name === '--canvas' ? ' #123456 ' : '' }),
  };
  runInNewContext(bootstrap, context);
  assert.equal(root.dataset.loadingStorage, '');
  assert.equal(root.dataset.loadingPreview, undefined);
  assert.equal(meta.content, '#123456');
  context.location.href += '?generate=preview';
  runInNewContext(bootstrap, context);
  assert.equal(root.dataset.loadingPreview, '');
});

test('original skins and new scenes persist independently of the riding plan', async () => {
  const values = new Map([[libraryKey, 'existing plan']]);
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.deepEqual(themes.map(theme => theme.id), ['trail', 'rhythm', 'journal', 'pocket', 'precision', 'pit', 'atlas', 'ride', 'score']);
  for (const theme of themes) {
    assert.equal(await storeTheme(storage, theme.id), '');
    assert.equal(loadTheme(storage), theme.id);
    assert.equal(values.get(libraryKey), 'existing plan');
  }
});
test('unknown or unavailable preferences fall back without overwriting stored data', async () => {
  let writes = 0;
  const storage = { getItem: () => 'future-theme', setItem: () => { writes++; } };
  assert.equal(loadTheme(storage), 'rhythm');
  assert.ok(await storeTheme(storage, 'invalid'));
  assert.equal(writes, 0);
  assert.equal(loadTheme({ getItem() { throw new Error('Denied'); } }), 'rhythm');
});
test('a denied write is reported rather than claiming the selection was saved', async () => {
  assert.ok(await storeTheme({ setItem(key) { assert.equal(key, themeKey); throw new Error('Denied'); } }, 'trail'));
});
