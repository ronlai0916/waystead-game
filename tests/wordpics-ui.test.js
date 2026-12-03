// SB11: where the account's pictures meet the screens: ui.js picture()/pictureState(), the meaning card's HTML, the study sentence card, and the
// service worker's "wordpics" cache. Off (nothing given to useWordPics) every screen is exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as U from '../site/js/ui.js';
import { hasSentenceCard } from '../site/js/study-views.js';
import { cardHtml } from '../site/js/sbs-views.js';
import * as C from '../site/js/cards-doc.js';

const w = (word, extra = {}) => ({ word, chunks: [word], meaning: { partOfSpeech: 'noun', definition: 'A thing.', example: 'The ' + word + ' is here.' }, ...extra });
const URL1 = 'https://account.example/api/wordpics/image/zephyr?v=abcd1234';

test('off: no source, the picture and the sentence card are as before', () => {
  U.useWordPics(null);
  assert.equal(U.pictureState(w('zephyr')), 'none');
  assert.ok(hasSentenceCard(w('zephyr')));
  assert.match(U.picture(w('zephyr')), /pic__ph/);
  assert.ok(!/data-wp|crossorigin/.test(U.picture(w('zephyr'))));
});

test('a ready account picture is an img with credentials, alt, and a tile that takes over if it cannot load', () => {
  U.useWordPics({ peek: (x) => (x === 'zephyr' ? { url: URL1 } : null), failed() {} });
  assert.equal(U.pictureState(w('zephyr')), 'ready');
  const html = U.picture(w('zephyr'));
  assert.match(html, /<img src="https:\/\/account\.example\/api\/wordpics\/image\/zephyr\?v=abcd1234" crossorigin="use-credentials" alt="Picture for zephyr"/);
  assert.match(html, /data-wppic="zephyr"/);
  assert.ok(!hasSentenceCard(w('zephyr')), 'a ready picture: no sentence card');
  U.useWordPics(null);
});

test('an expected picture keeps its box: empty, quiet (aria-hidden), no letter, no words; no sentence card meanwhile', () => {
  U.useWordPics({ peek: () => ({ wait: true }), failed() {} });
  assert.equal(U.pictureState(w('zephyr')), 'wait');
  const html = U.picture(w('zephyr'));
  assert.match(html, /<div class="pic" data-pic><div class="pic__wait" data-wp="zephyr" data-alt="Picture for zephyr" data-fb="[^"]+" aria-hidden="true"><\/div><\/div>/);
  assert.ok(!hasSentenceCard(w('zephyr')));
  assert.ok(!/making|limit|wait|error/i.test(html.replace(/pic__wait|data-wp|data-fb="[^"]*"/g, '')), 'a child reads nothing new');
  assert.doesNotMatch(U.picture(w('zephyr'), { blur: 20 }), /pic__wait/, 'the flower game keeps its own tile while a picture is awaited');
  U.useWordPics(null);
});

test('the static jpg and a grown-up\'s approved picture come before the account\'s', () => {
  U.useWordPics({ peek: () => ({ url: URL1 }), failed() {} });
  U.setApprovedPictures(new Map([['zephyr', 'a'.repeat(32)]]), (id) => 'https://account.example/api/pictures/image/' + id);
  assert.match(U.picture(w('zephyr')), /api\/pictures\/image\//);
  U.setApprovedPictures(new Map(), () => '');
  U.useWordPics(null);
});

test('the meaning card: acct picture, kept box, none, and the alt', () => {
  const entry = w('zephyr');
  const card = (wp, account) => C.cardOf('zephyr', entry, { raw: null, wp, account });
  const a = cardHtml(card({ url: URL1 }, { colour: 'leaf', means: 'A soft wind.', say: 'A zephyr blew.', tip: '', alt: 'A breeze' }), entry);
  assert.match(a, /<img src="https:\/\/account\.example\/api\/wordpics\/image\/zephyr\?v=abcd1234" crossorigin="use-credentials" data-wpcard alt="A breeze" width="200" height="200"/);
  assert.match(a, /cc-leaf/);
  const k = cardHtml(card({ wait: true }), entry);
  assert.match(k, /<div class="s6-card2__pic s6-stage" data-cardpic data-wp="zephyr" data-alt="Picture for zephyr" aria-hidden="true"><\/div>/);
  assert.ok(!/<img/.test(k));
  const n = cardHtml(card(null), entry);
  assert.ok(!/data-cardpic/.test(n));
});

test('no style attribute is ever written into the HTML this makes', () => {
  U.useWordPics({ peek: () => ({ wait: true }), failed() {} });
  const entry = w('zephyr');
  const all = U.picture(entry) + cardHtml(C.cardOf('zephyr', entry, { raw: null, wp: { wait: true } }), entry) + cardHtml(C.cardOf('zephyr', entry, { raw: null, wp: { url: URL1 } }), entry);
  assert.ok(!/ style=/.test(all));
  U.useWordPics(null);
});

// ---- the service worker's wordpics cache -------------------------------------------------------------------------------------------
const ACCOUNT = 'https://account.waystead.co.uk';
function sandbox(answer) {
  const src = readFileSync(fileURLToPath(new URL('../site/sw.js', import.meta.url)), 'utf8');
  const handlers = {};
  const stores = new Map();
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const m = stores.get(name);
      return { async match(k) { const r = m.get(typeof k === 'string' ? k : k.url); return r ? r.clone() : undefined; }, async put(k, r) { m.set(typeof k === 'string' ? k : k.url, r); }, async keys() { return [...m.keys()].map((u) => new Request(u)); }, async delete(k) { return m.delete(typeof k === 'string' ? k : k.url); }, async addAll() {} };
    },
    async keys() { return [...stores.keys()]; }, async delete(n) { return stores.delete(n); }, async match() { return undefined; },
  };
  const calls = [];
  const self = { addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting() {}, clients: { claim() {} } };
  new Function('self', 'caches', 'fetch', 'location', 'Response', 'Request', 'URL', src)(self, caches, async (req) => { calls.push(req.url || req); return answer(req); }, new URL('https://game.waystead.co.uk/spellbright/sw.js'), Response, Request, URL);
  async function get(url, init = {}) {
    let responded = null;
    handlers.fetch({ request: new Request(url, { method: 'GET', ...init }), respondWith: (p) => { responded = p; } });
    return responded ? await responded : 'not-handled';
  }
  return { get, calls, stores };
}
const webp = () => new Response('RIFF', { status: 200, headers: { 'content-type': 'image/webp' } });

test('sw: a word picture is fetched once, then served from the "wordpics" cache; v is part of the key', async () => {
  const sw = sandbox(webp);
  const u1 = ACCOUNT + '/api/wordpics/image/zephyr?v=abcd1234';
  assert.equal((await sw.get(u1, { credentials: 'include' })).status, 200);
  await sw.get(u1, { credentials: 'include' });
  assert.deepEqual(sw.calls, [u1], 'the second time: no network call');
  await sw.get(ACCOUNT + '/api/wordpics/image/zephyr?v=11112222', { credentials: 'include' });
  assert.equal(sw.calls.length, 2, 'a new v is a new picture');
  assert.equal(sw.stores.get('wordpics').size, 2);
});

test('sw: only a 200 image/webp is kept; the lookup and the ask are never cached or handled', async () => {
  for (const [status, type] of [[401, 'application/json'], [404, 'application/json'], [200, 'text/html'], [503, 'application/json']]) {
    const sw = sandbox(() => new Response('x', { status, headers: { 'content-type': type } }));
    const u = ACCOUNT + '/api/wordpics/image/zephyr?v=abcd1234';
    await sw.get(u); await sw.get(u);
    assert.equal(sw.calls.length, 2, status + ' ' + type + ': asked again');
    assert.equal((sw.stores.get('wordpics') || new Map()).size, 0);
  }
  const sw = sandbox(webp);
  assert.equal(await sw.get(ACCOUNT + '/api/wordpics?words=zephyr,guard'), 'not-handled');
  assert.equal(await sw.get('https://evil.example/api/wordpics/image/zephyr'), 'not-handled');
  assert.equal(await sw.get(ACCOUNT + '/api/wordpics/image/Zephyr1'), 'not-handled');
  assert.equal(sw.stores.size, 0);
});

test('sw: at most 1,500 pictures, the oldest out first; the cache is not in the shell and survives a new VERSION', async () => {
  const sw = sandbox(webp);
  const word = (i) => 'w' + String.fromCharCode(97 + Math.floor(i / 676) % 26, 97 + Math.floor(i / 26) % 26, 97 + (i % 26));
  for (let i = 0; i < 1503; i++) await sw.get(ACCOUNT + '/api/wordpics/image/' + word(i) + '?v=abcd1234');
  const keys = [...sw.stores.get('wordpics').keys()];
  assert.equal(keys.length, 1500);
  assert.ok(!keys.some((k) => k.includes('/' + word(0) + '?')));
  assert.ok(keys.some((k) => k.includes('/' + word(1502) + '?')));
  const src = readFileSync(fileURLToPath(new URL('../site/sw.js', import.meta.url)), 'utf8');
  const shell = src.slice(src.indexOf('const SHELL'), src.indexOf('];', src.indexOf('const SHELL')));
  assert.ok(!/wordpics\/image|'wordpics'/.test(shell));
  assert.match(src, /VERSION = 'spellbright-2026-12-03a'/);
  assert.match(src, /startsWith\('spellbright-'\) && k !== VERSION/, 'only spellbright-* caches are deleted');
});

test('S4: a kept box carries what it falls back to: the tile in the same box, or (own words with an example) the sentence card in its place', async () => {
  const { studyPicture } = await import('../site/js/study-views.js');
  U.useWordPics({ peek: () => ({ wait: true }), failed() {} });
  const own = w('zephyr');
  const html = studyPicture(own);
  assert.match(html, /data-fbo="[^"]*pic--sentence[^"]*data-sentence-late/, 'the sentence card is the fallback');
  const none = studyPicture({ ...w('zephyr'), meaning: { partOfSpeech: 'noun', definition: 'A thing.', example: '' } });
  assert.match(none, /data-fb="[^"]*pic__ph/, 'a tile in the same box');
  assert.doesNotMatch(none, /data-fbo/);
  const { picHtml } = await import('../site/js/sbs-views.js');
  assert.match(picHtml(own, { tile: true }), /data-fbo="[^"]*s6-pic--tile/);
  assert.match(picHtml(own), /data-fbo=""/, 'no tile on a screen that spells the word: nothing, as before');
  U.useWordPics(null);
});

test('C3: a cache write that fails still returns the picture', async () => {
  const src = readFileSync(fileURLToPath(new URL('../site/sw.js', import.meta.url)), 'utf8');
  const handlers = {};
  const caches = { async open() { return { async match() { return undefined; }, async put() { throw new Error('quota'); }, async keys() { return []; }, async delete() {}, async addAll() {} }; }, async keys() { return []; }, async delete() {}, async match() {} };
  new Function('self', 'caches', 'fetch', 'location', 'Response', 'Request', 'URL', src)({ addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting() {}, clients: { claim() {} } }, caches, async () => new Response('RIFF', { status: 200, headers: { 'content-type': 'image/webp' } }), new URL('https://game.waystead.co.uk/spellbright/sw.js'), Response, Request, URL);
  let p = null;
  handlers.fetch({ request: new Request(ACCOUNT + '/api/wordpics/image/zephyr?v=abcd1234'), respondWith: (x) => { p = x; } });
  assert.equal((await p).status, 200);
});
