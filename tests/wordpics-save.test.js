// SB11: a grown-up's save of words tells the picture client (fire and forget); nothing is called when no hook is set; a failed save calls nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const S = await import('../site/js/store.js');
const D = await import('../site/js/own-data.js');

test('saveOwnMaster tells the hook the list\'s words once the save worked; the save does not wait for it and a throwing hook changes nothing', () => {
  mem.clear();
  S.usePlayer('33333333-3333-4333-8333-333333333333');
  const seen = [];
  D.useSavedWords((w) => { seen.push(w); throw new Error('the hook must never break a save'); });
  const r = D.saveOwnMaster({ name: 'Class 4', words: ['island', 'zephyr'], src: 'typed', to: [] });
  assert.ok(r.ok);
  assert.deepEqual(seen, [['island', 'zephyr']]);
  D.useSavedWords(null);
  assert.ok(D.saveOwnMaster({ name: 'Class 5', words: ['guard'], src: 'typed', to: [] }).ok, 'no hook: still saves');
  assert.equal(seen.length, 1);
});

test('a refused save (a list over the limit) calls nothing', () => {
  const seen = [];
  D.useSavedWords((w) => seen.push(w));
  const r = D.saveOwnMaster({ name: 'x', words: Array.from({ length: 40 }, (_, i) => 'word' + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26))), src: 'typed', to: [] });
  assert.ok(r.error || r.problem);
  assert.deepEqual(seen, []);
  D.useSavedWords(null);
});
