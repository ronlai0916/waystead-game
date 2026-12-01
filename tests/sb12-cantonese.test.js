// SB12 (D50, contract v3): Traditional Chinese (Hong Kong) on the meaning card and the Cantonese key. No DOM, no network: the fake account is the fetch.
// The zh rules, the card-only ask, when the Cantonese key shows, the test guard on the Chinese sentence, the recordings' address, the service worker's rule,
// and the quiet stop on every P4 failure (never the device's voice).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { memoryStorage, fakeAccount, CHILD_A, KID_A } from '../shared/tests/fake-account.js';

// ---- a device with a voice and an Audio that "plays" at once; speech.js is loaded once, here ----
const spoken = [];
const played = [];
globalThis.window = globalThis;
globalThis.localStorage = memoryStorage();
globalThis.speechSynthesis = { getVoices: () => [{ name: 'Sin-ji', lang: 'zh-HK', localService: true }, { name: 'Kate', lang: 'en-GB', localService: true }], cancel() {}, speak: (u) => { spoken.push(u.text); queueMicrotask(() => u.onend()); }, addEventListener() {} };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.Audio = class { constructor(src) { this.src = src; played.push(src); } play() { queueMicrotask(() => this.onended && this.onended()); return Promise.resolve(); } pause() {} };
let blobN = 0;
const made = [];
const revoked = [];
globalThis.URL.createObjectURL = () => { const u = 'blob:cantonese-' + (blobN += 1); made.push(u); return u; };
globalThis.URL.revokeObjectURL = (u) => { revoked.push(u); };
const { sayCantonese, speak, stop, CANTONESE_TIMEOUT_MS } = await import('../site/js/speech.js');
const C = await import('../site/js/cards-doc.js');
const WD = await import('../site/js/wordpics-doc.js');
const { createWordPics } = await import('../site/js/wordpics.js');

const ORIGIN = 'https://account.example';
const ZH = { means: '守衛係保護地方或者人嘅人', say: '守衛成晚企喺大門口。' };
const raw = (over = {}) => ({ colour: 'sea', means: 'A person who keeps a place safe.', say: 'The guard stood at the gate.', tip: '', alt: 'A guard at a gate', zh: ZH, v: 'abcd1234', zhAudio: { means: true, say: true }, ...over });
const entry = { word: 'guard', chunks: ['guard'], meaning: { definition: 'A person who keeps a place safe.', example: 'The guard stood at the gate all night.' } };
const card = (account, opts = {}) => C.cardOf('guard', entry, { account, hidden: new Set(), ...opts });

// ---- 2. the Chinese is kept only when both fields pass the account's own rules ----
test('zh: both fields must pass (30 and 40 code points, CJK and full-width only, nothing Simplified); else the card is English only', () => {
  assert.deepEqual(C.normaliseZh(ZH), ZH);
  const a = C.normaliseAccountCard(raw(), 'guard');
  assert.deepEqual(a.zh, ZH);
  assert.equal(a.v, 'abcd1234');
  assert.deepEqual(a.zhAudio, { means: true, say: true });
  const n = (x) => '好'.repeat(x);
  assert.ok(C.normaliseZh({ means: n(30), say: n(40) }), '30 and 40 are the limits');
  assert.equal(C.normaliseZh({ means: n(31), say: n(5) }), null, '31 characters');
  assert.equal(C.normaliseZh({ means: n(5), say: n(41) }), null, '41 characters');
  assert.equal(C.normaliseZh({ means: 'guard 守衛', say: n(5) }), null, 'a Latin letter');
  assert.equal(C.normaliseZh({ means: '守衛，好', say: n(5) }) !== null, true, 'full-width punctuation is fine');
  assert.equal(C.normaliseZh({ means: '守衛,好', say: n(5) }), null, 'half-width punctuation is not (the account sends full-width)');
  assert.equal(C.normaliseZh({ means: '这个是守卫', say: n(5) }), null, 'Simplified-only characters');
  assert.equal(C.normaliseZh({ means: '', say: n(5) }), null, 'empty');
  assert.equal(C.normaliseZh({ means: '1234', say: n(5) }), null, 'no ideograph at all');
  assert.equal(C.normaliseZh({ means: n(5) }), null, 'one field missing: both or nothing');
  assert.equal(C.normaliseZh('守衛'), null);
  assert.equal(C.normaliseZh(null), null);
  // one bad field: the English card stays, the Chinese goes
  const bad = C.normaliseAccountCard(raw({ zh: { means: ZH.means, say: 'say it in English' } }), 'guard');
  assert.equal(bad.zh, null);
  assert.equal(bad.means, 'A person who keeps a place safe.');
  assert.equal(card(raw({ zh: { means: ZH.means, say: 'x' } })).zh, null);
  assert.deepEqual(card(raw({ zh: { means: ZH.means, say: 'x' } })).cantonese, [], 'no Chinese, no Cantonese key');
  // v and zhAudio: kept as the account sent them, or safe
  assert.equal(C.normaliseAccountCard(raw({ v: 'XYZ' }), 'guard').v, '');
  assert.equal(C.normaliseAccountCard(raw({ v: 12 }), 'guard').v, '');
  assert.deepEqual(C.normaliseAccountCard(raw({ zhAudio: undefined }), 'guard').zhAudio, { means: false, say: false });
  assert.deepEqual(C.normaliseAccountCard(raw({ zhAudio: { means: 'yes', say: 1 } }), 'guard').zhAudio, { means: false, say: false });
  assert.equal(C.normaliseAccountCard({ ...raw(), zh: undefined }, 'guard').zh, null, 'an old card with no zh is still an English card');
});

test('the card shows the Chinese meaning and sentence only from the account\'s card; a file or curriculum sentence has no translation of its own', () => {
  const c = card(raw());
  assert.deepEqual(c.zh, ZH);
  assert.equal(c.say, 'The guard stood at the gate.', 'the account\'s sentence is the one shown, so its translation belongs to it');
  const f = C.cardOf('guard', entry, { account: raw(), raw: { v: 1, word: 'guard', say: 'A guard shouted from the tower.' }, hidden: new Set() });
  assert.equal(f.say, 'A guard shouted from the tower.');
  assert.equal(f.zh.say, '', 'a file\'s own sentence is not the sentence the Chinese translates');
  assert.deepEqual(f.cantonese, ['means'], 'so the key says only the meaning');
  assert.equal(C.cardOf('guard', entry, { hidden: new Set() }).zh, null, 'no account card: English only');
});

// ---- 3 + 4. the test guard ----
test('guard: a sentence the test guard hides takes its Chinese translation with it (and its recording)', () => {
  const hid = new Set(['stood']); // a word whose test is due
  const c = card(raw({ say: 'The guard stood at the gate.' }), { hidden: hid, canMake: true });
  assert.notEqual(c.say, 'The guard stood at the gate.', 'the English sentence is not shown');
  assert.equal(c.zh.say, '', 'so neither is the Chinese');
  assert.deepEqual(c.zh && c.zh.means, ZH.means, 'the meaning is still there');
  assert.deepEqual(c.cantonese, ['means'], 'and the key plays the meaning only');
  const html = card(raw(), { hidden: new Set(['guard']), canMake: true });
  assert.equal(html.zh, null, 'a card whose means or alt names a due word is not used at all: no Chinese either');
  assert.deepEqual(html.cantonese, []);
  // the example of the curriculum is hidden too: no sentence at all, still no Chinese sentence
  const none = C.cardOf('guard', { ...entry, meaning: { ...entry.meaning, example: '' } }, { account: raw(), hidden: new Set(['stood']), canMake: true });
  assert.equal(none.say, '');
  assert.equal(none.zh.say, '');
});

// ---- 4. when the Cantonese key shows ----
test('Cantonese key: zh present AND (a maker, or the meaning\'s recording is saved); the parts follow what may be heard', () => {
  const none = { means: false, say: false };
  assert.deepEqual(card(raw({ zhAudio: none }), { canMake: true }).cantonese, ['means', 'say'], 'a maker may have both made');
  assert.deepEqual(card(raw({ zhAudio: none }), { canMake: false }).cantonese, [], 'not a maker and nothing saved: no key');
  assert.deepEqual(card(raw({ zhAudio: none })).cantonese, [], 'canMake not given: no key');
  assert.deepEqual(card(raw({ zhAudio: { means: true, say: false } }), { canMake: false }).cantonese, ['means']);
  assert.deepEqual(card(raw({ zhAudio: { means: true, say: true } }), { canMake: false }).cantonese, ['means', 'say']);
  assert.deepEqual(card(raw({ zhAudio: { means: false, say: true } }), { canMake: false }).cantonese, [], 'the meaning is what the key starts with');
  assert.deepEqual(card(raw({ v: '' }), { canMake: true }).cantonese, [], 'no card version: nothing to ask for');
  assert.deepEqual(card(raw({ zh: undefined }), { canMake: true }).cantonese, [], 'no zh');
  assert.equal(card(raw({ v: 'abcd1234' }), { canMake: true }).v, 'abcd1234');
  assert.equal(card(raw({ zh: undefined }), { canMake: true }).v, '', 'no zh, no v on the card');
});

// ---- 1. the card-only ask ----
async function rig({ makers = [KID_A.id] } = {}) {
  const acct = fakeAccount();
  acct.who = CHILD_A;
  Object.assign(acct.wordpics, { missing: false, on: true });
  makers.forEach((m) => acct.wordpics.makers.add(m));
  const calls = [];
  const fetch = async (url, init) => { const u = new URL(url); calls.push({ method: (init && init.method) || 'GET', path: u.pathname, search: u.search, body: init && init.body ? JSON.parse(init.body) : undefined }); await new Promise((r) => setImmediate(r)); return acct.fetch(url, init); };
  const wp = createWordPics({ origin: ORIGIN, fetch, enabled: true });
  return { acct, wp, calls };
}

test('a word with its own picture is looked up and asked for as cardOnly: no picture is asked for, none is expected', async () => {
  const { acct, wp, calls } = await rig();
  const own = new Set(['guard']);
  await wp.prepare(['guard', 'island', 'because'], { cardOnly: (w) => own.has(w) });
  const p1 = calls.filter((c) => c.method === 'GET');
  assert.equal(p1.length, 1);
  assert.match(p1[0].search, /words=guard%2Cisland%2Cbecause/, 'P1 asks about every askable word, the one with its own jpg too');
  const p2 = calls.filter((c) => c.method === 'POST');
  assert.equal(p2.length, 1);
  assert.deepEqual(p2[0].body, { words: ['guard', 'island', 'because'], cardOnly: ['guard'] });
  assert.deepEqual(acct.wordpics.cardOnlyAsks, ['guard']);
  assert.equal(acct.wordpics.library.get('guard').status, 'missing', 'the picture status stays as it is');
  assert.equal(acct.wordpics.library.get('island').status, 'making');
  assert.equal(wp.peek('guard'), null, 'never a box for a picture that will not come');
  assert.deepEqual(wp.peek('island'), { wait: true });
});

test('no cardOnly key when no word has its own picture; a ready picture with no card still asks for the card; a test-guard word is never asked', async () => {
  const { acct, wp, calls } = await rig();
  acct.wordpicsSet('earth', { status: 'ready', card: null });
  await wp.prepare(['earth', 'island', 'secret'], { hidden: new Set(['secret']) });
  const p2 = calls.filter((c) => c.method === 'POST');
  assert.deepEqual(p2[0].body, { words: ['earth', 'island'] }, 'plain, and the hidden word is in no request');
  assert.ok(!JSON.stringify(calls).includes('secret'));
  assert.equal(acct.wordpics.cardOnlyAsks.length, 0);
  assert.equal(acct.wordpics.library.get('earth').cardStatus, 'making');
});

test('a family that cannot make never sends P2, cardOnly or not; the words are still looked up', async () => {
  const { wp, calls } = await rig({ makers: [] });
  await wp.prepare(['guard', 'island'], { cardOnly: (w) => w === 'guard' });
  assert.equal(calls.filter((c) => c.method === 'POST').length, 0);
  assert.equal(calls.filter((c) => c.method === 'GET').length, 1);
});

test('P1 gives the card with zh, v and zhAudio, and the client keeps them', async () => {
  const { acct, wp } = await rig({ makers: [] });
  acct.wordpicsSet('guard', { status: 'none', card: raw({ zh: undefined, v: undefined, zhAudio: undefined, ...{ zh: { means: ZH.means, say: ZH.say } } }) });
  await wp.lookup(['guard']);
  const card0 = wp.card('guard');
  assert.deepEqual(card0.zh, ZH);
  assert.match(card0.v, /^[0-9a-f]{8}$/);
  assert.deepEqual(card0.zhAudio, { means: false, say: false });
});

// ---- the recordings' address ----
test('P4 address: the word, the part and the card version; anything else is no address', () => {
  assert.equal(WD.voiceUrl(ORIGIN + '/', 'guard', 'means', 'abcd1234'), ORIGIN + '/api/wordpics/voice/guard?part=means&v=abcd1234');
  assert.equal(WD.voiceUrl(ORIGIN, 'guard', 'say', 'abcd1234'), ORIGIN + '/api/wordpics/voice/guard?part=say&v=abcd1234');
  for (const bad of [['guard', 'tip', 'abcd1234'], ['guard', 'means', 'ABCD1234'], ['guard', 'means', ''], ['Guard', 'means', 'abcd1234'], ['g', 'means', 'abcd1234'], ['gu/ard', 'means', 'abcd1234']]) assert.equal(WD.voiceUrl(ORIGIN, ...bad), '', bad.join());
  const { wp } = { wp: createWordPics({ origin: ORIGIN, enabled: true }) };
  assert.equal(wp.voice('guard', 'means', 'abcd1234'), ORIGIN + '/api/wordpics/voice/guard?part=means&v=abcd1234');
});

// ---- 4. playing it: the fake account's P4 as the fetch ----
const p4 = async (setup = () => {}) => {
  const { acct, wp } = await rig();
  acct.wordpicsSet('guard', { status: 'none', card: raw({ zh: ZH }) });
  setup(acct);
  await wp.lookup(['guard']);
  const c = wp.card('guard');
  const fetchImpl = async (url, init) => { acct.calls.push({ url }); return acct.fetch(url, init); };
  return { acct, c, fetchImpl, urls: ['means', 'say'].map((p) => wp.voice('guard', p, c.v)) };
};

test('Cantonese plays the meaning, then the sentence: two P4 requests, in order, each with credentials, as blobs', async () => {
  const { acct, urls, fetchImpl } = await p4();
  played.length = 0; spoken.length = 0;
  let ended = 0;
  const ok = await sayCantonese(urls, { fetchImpl, onEnd: () => { ended += 1; } });
  assert.equal(ok, true);
  assert.deepEqual(acct.wordpics.voiceCalls.map((c) => c.part), ['means', 'say']);
  assert.ok(acct.wordpics.voiceCalls.every((c) => c.maker === true && c.word === 'guard' && /^[0-9a-f]{8}$/.test(c.v)));
  assert.equal(played.length, 2, 'two recordings played');
  assert.ok(played.every((s) => s.startsWith('blob:')), 'from blobs');
  assert.deepEqual(spoken, [], 'the device\'s voice never speaks Cantonese');
  assert.equal(ended, 1, 'onEnd once');
  assert.deepEqual([...acct.wordpics.audio].sort(), ['guard.' + acct.wordpics.voiceCalls[0].v + '.means', 'guard.' + acct.wordpics.voiceCalls[0].v + '.say'].sort(), 'the maker\'s ask saved them');
});

test('a non-maker hears what is saved, and a 404 for what is not stops quietly', async () => {
  const { acct, wp } = await rig({ makers: [] });
  acct.wordpicsSet('guard', { status: 'none', card: raw({ zh: ZH }) });
  await wp.lookup(['guard']);
  const c = wp.card('guard');
  const urls = ['means', 'say'].map((p) => wp.voice('guard', p, c.v));
  played.length = 0; spoken.length = 0;
  assert.equal(await sayCantonese(urls, { fetchImpl: acct.fetch }), false, 'nothing saved: 404 on the first');
  assert.equal(played.length, 0);
  assert.equal(acct.wordpics.voiceCalls.length, 1, 'it stopped at the first 404, the sentence was not asked for');
  acct.wordpics.audio.add('guard.' + c.v + '.means');
  played.length = 0; acct.wordpics.voiceCalls.length = 0;
  assert.equal(await sayCantonese(urls, { fetchImpl: acct.fetch }), false, 'the meaning plays, the sentence is not saved: it stops there');
  assert.equal(played.length, 1);
  assert.deepEqual(acct.wordpics.voiceCalls.map((x) => x.part), ['means', 'say']);
  assert.deepEqual(spoken, []);
});

for (const [name, status] of [['404', 404], ['429', 429], ['503', 503], ['401', 401]]) {
  test('P4 failure ' + name + ': stop quietly: nothing plays, no device voice, onEnd once', async () => {
    const { acct, urls, fetchImpl } = await p4((a) => { a.wordpics.voiceStatus = status; });
    played.length = 0; spoken.length = 0;
    let ended = 0;
    assert.equal(await sayCantonese(urls, { fetchImpl, onEnd: () => { ended += 1; } }), false);
    assert.equal(played.length, 0);
    assert.deepEqual(spoken, []);
    assert.equal(ended, 1);
    assert.equal(acct.wordpics.voiceCalls.length, 1, 'the sentence is not tried after the meaning failed');
  });
}

test('P4 failure: a network error, and no answer in 4 s (here 30 ms), stop quietly', async () => {
  const { urls } = await p4();
  played.length = 0; spoken.length = 0;
  let ended = 0;
  assert.equal(await sayCantonese(urls, { fetchImpl: async () => { throw new TypeError('Failed to fetch'); }, onEnd: () => { ended += 1; } }), false);
  assert.equal(await sayCantonese(urls, { fetchImpl: () => new Promise(() => {}), timeoutMs: 30, onEnd: () => { ended += 1; } }), false);
  const slow = async (url, init) => { await new Promise((r) => setTimeout(r, 80)); return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }); };
  assert.equal(await sayCantonese(urls, { fetchImpl: slow, timeoutMs: 30, onEnd: () => { ended += 1; } }), false, 'a recording that arrives late is not played');
  const notAudio = async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } });
  assert.equal(await sayCantonese(urls, { fetchImpl: notAudio, onEnd: () => { ended += 1; } }), false);
  assert.equal(played.length, 0);
  assert.deepEqual(spoken, []);
  assert.equal(ended, 4);
  assert.equal(CANTONESE_TIMEOUT_MS, 4000, 'the real limit is 4 s');
});

test('English speech stops first; a second press (stop) ends it; speaking English ends it too', async () => {
  const { acct, urls } = await p4((a) => { a.wordpics.voiceDelay = 40; });
  const fetchImpl = (u, i) => acct.fetch(u, i);
  let ended = 0;
  played.length = 0;
  const run = sayCantonese(urls, { fetchImpl, onEnd: () => { ended += 1; } });
  stop(); // the second press
  assert.equal(ended, 1, 'stop ends it at once');
  assert.equal(await run, false);
  assert.equal(played.length, 0, 'nothing plays after a stop');
  const run2 = sayCantonese(urls, { fetchImpl, onEnd: () => { ended += 1; } });
  await speak('guard'); // English starts: Cantonese goes
  assert.equal(ended, 2);
  assert.equal(await run2, false);
  // and starting Cantonese stops English first (a Cantonese that starts after speech was going): the cancel is stop()'s own
  assert.equal(await sayCantonese(urls, { fetchImpl }), true);
});

// ---- the service worker ----
test('sw: the Cantonese recordings go in the voice cache (200 audio only); the lookup and the ask are never cached', async () => {
  const src = readFileSync(fileURLToPath(new URL('../site/sw.js', import.meta.url)), 'utf8');
  const stores = new Map();
  const cacheOf = (n) => { if (!stores.has(n)) stores.set(n, new Map()); const m = stores.get(n); return { async match(k) { return m.get(typeof k === 'string' ? k : k.url); }, async put(k, v) { m.set(typeof k === 'string' ? k : k.url, v); }, async keys() { return [...m.keys()].map((url) => ({ url })); }, async delete(k) { m.delete(k.url); }, async addAll() {} }; };
  const caches = { async open(n) { return cacheOf(n); }, async keys() { return [...stores.keys()]; }, async delete() {}, async match() { return undefined; } };
  const handlers = {};
  let hits = 0;
  const answer = (status, type) => async () => { hits += 1; return new Response(new Uint8Array([0xff, 0xfb, 0x90, 0]), { status, headers: { 'content-type': type } }); };
  const get = async (url, f) => {
    const fn = new Function('self', 'caches', 'fetch', 'location', 'Response', 'Request', 'URL', src);
    fn({ addEventListener: (t, h) => { handlers[t] = h; }, skipWaiting() {}, clients: { claim() {} } }, caches, f, { origin: 'https://game.example' }, Response, Request, URL);
    let p = null;
    handlers.fetch({ request: new Request(url), respondWith: (x) => { p = x; } });
    return p ? p : 'not-handled';
  };
  const A = 'https://account.waystead.co.uk';
  const u = A + '/api/wordpics/voice/guard?part=means&v=abcd1234';
  assert.equal((await get(u, answer(200, 'audio/mpeg'))).status, 200);
  assert.ok(stores.get('voice').has(u), 'a 200 audio answer is kept in the voice cache');
  hits = 0;
  assert.equal((await get(u, answer(500, 'text/plain'))).status, 200, 'the second ask comes from the cache');
  assert.equal(hits, 0);
  for (const [path, status, type] of [['/api/wordpics/voice/island?part=say&v=abcd1234', 404, 'application/json'], ['/api/wordpics/voice/island?part=say&v=abcd1235', 429, 'audio/mpeg'], ['/api/wordpics/voice/earth?part=means&v=abcd1234', 200, 'text/html']]) {
    await get(A + path, answer(status, type));
    assert.ok(!stores.get('voice').has(A + path), 'only a 200 audio answer is kept: ' + status + ' ' + type);
  }
  // other shapes are not this rule's
  for (const url of [A + '/api/wordpics/voice/guard', A + '/api/wordpics/voice/guard?part=tip&v=abcd1234', A + '/api/wordpics/voice/guard?part=means&v=abcd1234&x=1', A + '/api/wordpics/voice/Guard?part=means&v=abcd1234', A + '/api/wordpics?words=guard', 'https://evil.example/api/wordpics/voice/guard?part=means&v=abcd1234']) {
    assert.equal(await get(url, answer(200, 'audio/mpeg')), 'not-handled', url);
  }
  assert.ok(![...stores.keys()].includes('wordpics') || ![...stores.get('wordpics').keys()].some((k) => /voice/.test(k)), 'never in the picture cache');
  assert.match(src, /VERSION = 'spellbright-2026-12-01e'/);
});

test('every blob URL made for a recording is released: after each part, on a stop, and when a later part fails', async () => {
  const { acct, urls, fetchImpl } = await p4();
  made.length = 0; revoked.length = 0;
  assert.equal(await sayCantonese(urls, { fetchImpl }), true);
  assert.equal(made.length, 2);
  assert.deepEqual([...revoked].sort(), [...made].sort(), 'both played and both released');
  // a stop while the first one is on its way or playing
  made.length = 0; revoked.length = 0;
  acct.wordpics.voiceDelay = 30;
  const run = sayCantonese(urls, { fetchImpl });
  await new Promise((r) => setTimeout(r, 100)); // the first has played, the second is on its way
  stop();
  await Promise.race([run, new Promise((r) => setTimeout(r, 100))]);
  assert.deepEqual([...revoked].sort(), [...made].sort(), 'nothing is left unreleased after a stop');
  // the sentence fails (404): the meaning's URL is still released
  acct.wordpics.voiceDelay = 0;
  made.length = 0; revoked.length = 0;
  let n = 0;
  const half = async (u, i) => (n++ === 0 ? acct.fetch(u, i) : new Response(null, { status: 404 }));
  assert.equal(await sayCantonese(urls, { fetchImpl: half }), false);
  assert.equal(made.length, 1);
  assert.deepEqual(revoked, made);
});
