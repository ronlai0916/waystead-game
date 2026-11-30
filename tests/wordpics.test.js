// SB11 (D49, contract v1/v2): the client of the account's word pictures and card text, made on demand. No DOM, no network: a fake account is the fetch.
// Order of sources, batching and dedupe, canMake gating, the test guard, the 60 s watch, and off = no request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWordPics, WORDPICS_API } from '../site/js/wordpics.js';
import * as WD from '../site/js/wordpics-doc.js';
import * as C from '../site/js/cards-doc.js';
import { fakeAccount, ADULT, CHILD_A, KID_A, playingAs } from '../shared/tests/fake-account.js';

const ORIGIN = 'https://account.example';

/** A fake account as the fetch, with every call recorded (url path + query, method, body). */
function rig({ who = CHILD_A, makers = [KID_A.id], setup = () => {}, enabled = true, signedIn = () => true, online = () => true } = {}) {
  const acct = fakeAccount();
  acct.who = who;
  acct.wordpics.missing = false; acct.wordpics.on = true;
  makers.forEach((m) => acct.wordpics.makers.add(m));
  setup(acct);
  const calls = [];
  let running = 0;
  let overlap = 0;
  const fetch = async (url, init) => {
    const u = new URL(url);
    calls.push({ method: (init && init.method) || 'GET', path: u.pathname, search: u.search, body: init && init.body ? JSON.parse(init.body) : undefined, credentials: init && init.credentials });
    running += 1; overlap = Math.max(overlap, running);
    try { await new Promise((r) => setImmediate(r)); return await acct.fetch(url, init); } finally { running -= 1; }
  };
  // timers by hand
  const clock = { t: 1000, timers: [], seq: 1 };
  const setTimer = (fn, ms) => { const id = clock.seq++; clock.timers.push({ id, at: clock.t + ms, fn }); return id; };
  const clearTimer = (id) => { clock.timers = clock.timers.filter((x) => x.id !== id); };
  const next = async () => { clock.timers.sort((a, b) => a.at - b.at); const x = clock.timers.shift(); if (!x) return false; clock.t = x.at; await x.fn(); await new Promise((r) => setImmediate(r)); return true; };
  const wp = createWordPics({ origin: ORIGIN, fetch, enabled, signedIn, online, now: () => clock.t, setTimer, clearTimer });
  return { acct, wp, calls, clock, next, overlap: () => overlap };
}
const names = (n) => Array.from({ length: n }, (_, i) => 'w' + String.fromCharCode(97 + Math.floor(i / 26)) + String.fromCharCode(97 + (i % 26)));
const isP1 = (c) => c.method === 'GET' && c.path === '/api/wordpics';
const isP2 = (c) => c.method === 'POST' && c.path === '/api/wordpics';

test('the switch ships on; `enabled: false` makes no request at all, whatever is asked', async () => {
  assert.equal(WORDPICS_API, true);
  const calls = [];
  const wp = createWordPics({ origin: ORIGIN, fetch: async (...a) => { calls.push(a); throw new Error('no request may be made'); }, enabled: false });
  await wp.lookup(['guard']);
  await wp.ensure(['guard']);
  await wp.prepare(['guard']);
  wp.request(['guard']);
  const w = wp.watch(['guard']);
  w.stop();
  assert.equal(calls.length, 0);
  assert.equal(wp.off, true);
  assert.equal(wp.peek('guard'), null);
  assert.equal(wp.card('guard'), null);
});

test('signed out or offline: no request, no picture, no error', async () => {
  const a = rig({ signedIn: () => false });
  assert.equal((await a.wp.lookup(['guard'])).size, 0);
  const b = rig({ online: () => false });
  assert.equal((await b.wp.prepare(['guard'])).size, 0);
  assert.equal(a.calls.length + b.calls.length, 0);
});

test('askable: lower case, [a-z]{2,24}, once each, never a hidden word (the test guard) or one with its own jpg', () => {
  assert.deepEqual(WD.askable(['Guard', ' island ', 'guard', 'a', 'x'.repeat(25), "it's", 'a1', '', null, 5, 'ab']), ['guard', 'island', 'ab']);
  assert.deepEqual(WD.askable(['guard', 'island', 'because'], { hidden: new Set(['island']) }), ['guard', 'because']);
  assert.deepEqual(WD.askable(['guard', 'island', 'because'], { skip: (w) => w === 'guard' }), ['island', 'because']);
  assert.deepEqual(WD.askable('guard'), []);
});

test('P1 goes in batches of 20, deduped, one after another, with credentials', async () => {
  const { wp, calls, overlap } = rig();
  const list = names(45);
  await wp.lookup([...list, ...list.slice(0, 5), 'Wab']);
  const p1 = calls.filter(isP1);
  assert.equal(p1.length, 3, '45 distinct words (a repeat and a capital are the same word): 20, 20, 5');
  assert.deepEqual(p1.map((c) => decodeURIComponent(c.search).split('=')[1].split(',').length), [20, 20, 5]);
  assert.ok(p1.every((c) => c.credentials === 'include'));
  assert.equal(overlap(), 1, 'never two calls at once');
});

test('answers are kept for the page load: the same words are not asked twice; "fresh" re-asks only the ones not final', async () => {
  const { wp, calls, acct } = rig({ makers: [] });
  acct.wordpicsSet('guard', { status: 'ready', cardStatus: 'none' });
  acct.wordpicsSet('island', { status: 'making', cardStatus: 'making' });
  await wp.lookup(['guard', 'island']);
  await wp.lookup(['guard', 'island']);
  assert.equal(calls.filter(isP1).length, 1);
  await wp.lookup(['guard', 'island'], { fresh: true });
  assert.equal(calls.filter(isP1).length, 2);
  assert.ok(decodeURIComponent(calls.filter(isP1)[1].search).endsWith('=island'), 'only island is not final');
});

test('canMake gating: a non-maker never asks (no P2); a maker asks for the missing words only', async () => {
  const non = rig({ makers: [] });
  non.acct.wordpicsSet('rdy', { status: 'ready', cardStatus: 'none' });
  await non.wp.prepare(['guard', 'rdy']);
  assert.equal(non.calls.filter(isP2).length, 0);
  assert.equal(non.wp.canMake, false);
  assert.equal(non.wp.peek('guard'), null, 'no picture, no box, no message');
  assert.ok(non.wp.peek('rdy').url.includes('/api/wordpics/image/rdy'));

  const mk = rig();
  mk.acct.wordpicsSet('rdy', { status: 'ready', cardStatus: 'none' });
  mk.acct.wordpicsSet('mkg', { status: 'making', cardStatus: 'making' });
  mk.acct.wordpicsSet('nne', { status: 'none', cardStatus: 'none' });
  await mk.wp.prepare(['guard', 'island', 'rdy', 'mkg', 'nne']);
  const p2 = mk.calls.filter(isP2);
  assert.equal(p2.length, 1);
  assert.deepEqual(p2[0].body.words, ['guard', 'island']);
  assert.equal(mk.wp.canMake, true);
  assert.deepEqual(mk.wp.peek('guard'), { wait: true });
  assert.deepEqual(mk.wp.peek('mkg'), { wait: true }, 'a picture someone else is making is waited for too');
  assert.equal(mk.wp.peek('nne'), null);
});

test('a word is asked for once per page load, and a 403 or 503 turns making off quietly', async () => {
  const a = rig();
  await a.wp.prepare(['guard']);
  await a.wp.ensure(['guard']);
  assert.equal(a.calls.filter(isP2).length, 1);
  const b = rig({ setup: (x) => { x.wordpics.paused = true; } });
  await b.wp.prepare(['guard', 'island']);
  assert.equal(b.wp.canMake, false, 'paused: P1 says canMake false, so no ask');
  assert.equal(b.calls.filter(isP2).length, 0);
  const c = rig({ makers: [KID_A.id] });
  await c.wp.lookup(['guard']);
  c.acct.wordpics.makers.clear(); // the family lost the right between the two calls
  await c.wp.ensure(['guard']);
  assert.equal(c.calls.filter(isP2).length, 1);
  assert.equal(c.wp.canMake, false);
  assert.equal(c.wp.peek('guard'), null);
});

test('P2 batches of 20, one after another, and a limit stops the rest', async () => {
  const a = rig();
  await a.wp.prepare(names(45));
  const p2 = a.calls.filter(isP2);
  assert.deepEqual(p2.map((c) => c.body.words.length), [20, 20, 5]);
  assert.equal(a.overlap(), 1);
  const b = rig({ setup: (x) => { x.wordpics.limited = true; } });
  await b.wp.prepare(names(45));
  assert.equal(b.calls.filter(isP2).length, 1, 'limited: the other calls are not made');
});

test('the test guard: a hidden word is never in any request', async () => {
  const { wp, calls } = rig();
  await wp.prepare(['guard', 'island', 'because'], { hidden: new Set(['island']) });
  wp.request(['island', 'guard'], { hidden: new Set(['island']) });
  await new Promise((r) => setTimeout(r, 20));
  const text = JSON.stringify(calls);
  assert.ok(!/island/.test(text), 'island appears in no request');
  assert.ok(/guard/.test(text));
});

test('a word with its own jpg (skip) is never asked about', async () => {
  const { wp, calls } = rig();
  await wp.prepare(['guard', 'island'], { skip: (w) => w === 'guard' });
  assert.ok(!/guard/.test(JSON.stringify(calls)));
});

test('401 stops every further call; 404 turns it off; a network error is silent and not retried', async () => {
  const a = rig({ who: null });
  await a.wp.lookup(['guard']);
  await a.wp.lookup(['island']);
  assert.equal(a.calls.length, 1, 'one 401, then no more');
  assert.equal(a.wp.off, true);
  const b = rig({ setup: (x) => { x.wordpics.on = false; } });
  await b.wp.prepare(['guard']);
  await b.wp.prepare(['island']);
  assert.equal(b.calls.length, 1, 'the account side is off (404): off for the page load');
  assert.equal(b.wp.off, true);
  const c = rig({ setup: (x) => { x.offline = true; } });
  assert.equal((await c.wp.prepare(['guard'])).size, 0);
  assert.equal(c.calls.length, 1);
});

test('a bad answer is no answer', async () => {
  for (const body of [null, {}, { items: 'x' }, { canMake: true }]) {
    const wp = createWordPics({ origin: ORIGIN, enabled: true, fetch: async () => ({ ok: true, status: 200, json: async () => body }) });
    assert.equal((await wp.lookup(['guard'])).size, 0);
  }
  const d = WD.parseLookup({ canMake: true, items: [{ word: 'guard', status: 'ready', v: 'abcd1234', card: { means: 'Keeps safe.', colour: 'purple' } }, { word: 'other', status: 'ready', v: 'abcd1234' }, { word: 'island', status: 'weird', v: 'zz' }, { word: 'rock', status: 'ready', v: 'nope' }] }, ['guard', 'island', 'rock']);
  assert.equal(d.canMake, true);
  assert.deepEqual([...d.items.keys()], ['guard', 'island', 'rock'], 'only the words asked');
  assert.equal(d.items.get('guard').v, 'abcd1234');
  assert.equal(d.items.get('guard').card.colour, '', 'a colour outside the six is dropped');
  assert.equal(d.items.get('island').status, 'none');
  assert.equal(d.items.get('rock').v, '', 'a v that is not 8 hex is dropped');
  assert.equal(WD.parseLookup({ canMake: 'yes', items: [] }, []).canMake, false);
});

test('P3: the address holds the word and v', () => {
  assert.equal(WD.imageUrl('https://a.example/', 'guard', 'abcd1234'), 'https://a.example/api/wordpics/image/guard?v=abcd1234');
  assert.equal(WD.imageUrl('https://a.example', 'guard', ''), 'https://a.example/api/wordpics/image/guard');
  assert.equal(WD.altFor('guard', ''), 'Picture for guard');
  assert.equal(WD.altFor('guard', ' A knight '), 'A knight');
});

test('order of sources: static jpg, then an account picture that is ready, then (canMake) wait, else nothing', () => {
  const ready = { status: 'ready' };
  const making = { status: 'making' };
  assert.equal(WD.sourceFor({ hasStatic: true, state: ready, canMake: true }), 'static');
  assert.equal(WD.sourceFor({ hasStatic: false, state: ready, canMake: false }), 'account', 'anyone signed in sees a ready picture');
  assert.equal(WD.sourceFor({ hasStatic: false, state: making, canMake: true }), 'watch');
  assert.equal(WD.sourceFor({ hasStatic: false, state: { status: 'missing' }, canMake: true }), 'watch');
  assert.equal(WD.sourceFor({ hasStatic: false, state: making, canMake: false }), 'none');
  assert.equal(WD.sourceFor({ hasStatic: false, state: { status: 'none' }, canMake: true }), 'none');
  assert.equal(WD.sourceFor({ hasStatic: false, state: null, canMake: true }), 'none');
});

test('the card picks the same order: the jpg, the account picture, a kept box, nothing', () => {
  const entry = { word: 'guard', chunks: ['guard'], image: 'guard.jpg', meaning: { definition: 'To keep safe.', example: 'The dog will guard the house.' } };
  const url = 'https://a.example/api/wordpics/image/guard?v=abcd1234';
  assert.equal(C.cardOf('guard', entry, { raw: null, wp: { url } }).picKind, 'jpg', 'the jpg wins');
  const noJpg = { ...entry, image: undefined };
  assert.equal(C.cardOf('guard', noJpg, { raw: null, wp: { url } }).picKind, 'acct');
  assert.equal(C.cardOf('guard', noJpg, { raw: null, wp: { url } }).acctPic, url);
  assert.equal(C.cardOf('guard', noJpg, { raw: null, wp: { wait: true } }).picKind, 'wait');
  assert.equal(C.cardOf('guard', noJpg, { raw: null, wp: null }).picKind, 'none');
  assert.equal(C.cardOf('guard', noJpg, { raw: null }).alt, 'Picture for guard');
});

test('card text order: the file, then the account, then the curriculum; checked with the same rules', () => {
  const entry = { word: 'guard', chunks: ['guard'], meaning: { definition: 'To keep safe.', example: 'The dog will guard the house.' } };
  const file = { v: 1, word: 'guard', colour: 'sky', means: 'From the file.', say: 'A file guard.', tip: '', alt: 'A file picture', pic: '' };
  const account = { colour: 'plum', means: 'From the account.', say: 'I guard my toys.', tip: 'Keep it safe.', alt: 'A knight with a shield' };
  const a = C.cardOf('guard', entry, { raw: file, account });
  assert.equal(a.means, 'From the file.');
  assert.equal(a.colour, 'sky');
  assert.equal(a.tip, 'Keep it safe.', 'a field the file lacks comes from the account');
  const b = C.cardOf('guard', entry, { raw: null, account });
  assert.deepEqual([b.means, b.say, b.colour, b.alt, b.fromAccount], ['From the account.', 'I guard my toys.', 'plum', 'A knight with a shield', true]);
  const c = C.cardOf('guard', entry, { raw: null });
  assert.equal(c.means, 'To keep safe.');
  // the checks: a colour outside the six is derived, a long field is cut, `say` must hold the word, no markup
  const bad = C.cardOf('guard', entry, { raw: null, account: { colour: 'red', means: '<b>Keeps</b> ' + 'very '.repeat(30) + 'safe', say: 'Nothing here.', tip: '', alt: '' } });
  assert.ok(C.COLOURS.includes(bad.colour));
  assert.ok(bad.means.split(' ').length <= 16 && !/[<>]/.test(bad.means));
  assert.equal(bad.say, 'The dog will guard the house.', 'a sentence without the word is dropped: the curriculum one stays');
  assert.equal(C.normaliseAccountCard({ means: '' }, 'guard'), null);
  assert.equal(C.normaliseAccountCard('x', 'guard'), null);
  assert.equal(C.normaliseAccountCard({ means: 'ok' }, "it's"), null);
});

test('the test guard on `say`: an account sentence that holds a word whose test is due is not shown', () => {
  const entry = { word: 'guard', chunks: ['guard'], meaning: { definition: '', example: '' } };
  const account = { colour: 'sky', means: 'Keeps safe.', say: 'I guard the island.', tip: '', alt: '' };
  assert.equal(C.cardOf('guard', entry, { raw: null, account, hidden: new Set(['island']) }).say, '');
  assert.equal(C.cardOf('guard', entry, { raw: null, account, hidden: new Set() }).say, 'I guard the island.');
});

test('a typed word with no meaning of ours gets a full card when the account has one; with none it is as before', () => {
  const typed = { word: 'zephyr', chunks: ['zephyr'], meaning: { partOfSpeech: 'word', definition: '', example: '' } };
  const account = { colour: 'leaf', means: 'A soft, gentle wind.', say: 'A zephyr cooled the garden.', tip: 'Z for zzz, a soft sound.', alt: 'A breeze in the trees' };
  const c = C.cardOf('zephyr', typed, { raw: null, account, wp: { wait: true } });
  assert.deepEqual([c.means, c.say, c.tip, c.colour, c.picKind], ['A soft, gentle wind.', 'A zephyr cooled the garden.', 'Z for zzz, a soft sound.', 'leaf', 'wait']);
  const none = C.cardOf('zephyr', typed, { raw: null });
  assert.deepEqual([none.means, none.say, none.picKind, none.fromAccount], ['', '', 'none', false]);
});

test('the watch asks every 4 s while the screen shows, stops after 60 s, and gives the word up quietly', async () => {
  const r = rig({ setup: (x) => { x.wordpics.pollsToReady = 999; } });
  await r.wp.prepare(['guard']);
  const readsBefore = r.calls.filter(isP1).length;
  const gone = [];
  const ready = [];
  r.wp.watch(['guard'], { onGone: (w) => gone.push(w), onReady: (w) => ready.push(w) });
  assert.equal(r.clock.timers[0].at - r.clock.t, 4000);
  let ticks = 0;
  while (await r.next()) ticks += 1;
  assert.equal(ticks, 15, '60 s in steps of 4 s');
  assert.equal(r.calls.filter(isP1).length - readsBefore, 15, 'one ask per step; the last is at 60 s');
  assert.deepEqual(gone, ['guard']);
  assert.deepEqual(ready, []);
  assert.equal(r.wp.peek('guard'), null, 'after it gave up nothing is reserved any more');
  assert.equal(r.clock.timers.length, 0, 'no timer is left running');
});

test('the watch shows the picture when it is ready (after N asks) and then stops', async () => {
  const r = rig({ setup: (x) => { x.wordpics.pollsToReady = 3; } });
  await r.wp.prepare(['guard']); // P2: making (polls 0); the P1 before it did not count
  const ready = [];
  const w = r.wp.watch(['guard'], { onReady: (word, st) => ready.push([word, st.url, st.card && st.card.means]) });
  let n = 0;
  while (ready.length === 0 && await r.next()) n += 1;
  assert.equal(ready.length, 1);
  assert.ok(ready[0][1].startsWith(ORIGIN + '/api/wordpics/image/guard?v='));
  assert.match(ready[0][2], /made-up meaning/, 'the card text came with it');
  assert.ok(n >= 2 && n <= 4);
  assert.deepEqual(w.pending, []);
  assert.equal(r.clock.timers.length, 0);
  assert.ok(r.wp.peek('guard').url);
});

test('the watch stops when the screen is gone: no more asks', async () => {
  const r = rig({ setup: (x) => { x.wordpics.pollsToReady = 999; } });
  await r.wp.prepare(['guard']);
  let showing = true;
  r.wp.watch(['guard'], { isShowing: () => showing });
  await r.next();
  const before = r.calls.filter(isP1).length;
  showing = false;
  await r.next();
  assert.equal(r.calls.filter(isP1).length, before, 'it did not ask once the screen had gone');
  assert.equal(r.clock.timers.length, 0);
});

test('a word that turns out to have none is dropped at once; the watch for a non-maker never starts', async () => {
  const r = rig({ setup: (x) => { x.wordpics.noneWords.add('guard'); x.wordpics.pollsToReady = 1; } });
  await r.wp.prepare(['guard']);
  const gone = [];
  r.wp.watch(['guard'], { onGone: (w) => gone.push(w) });
  while (!gone.length && await r.next());
  assert.deepEqual(gone, ['guard']);
  assert.equal(r.wp.state('guard').cardStatus, 'ready', 'the picture is none, the card text is still there');
  const non = rig({ makers: [] });
  await non.wp.prepare(['guard']);
  non.wp.watch(['guard']);
  assert.equal(non.clock.timers.length, 0);
});

test('request() is fire and forget: it resolves with nothing and never throws', async () => {
  const r = rig({ setup: (x) => { x.offline = true; } });
  assert.equal(await r.wp.request(['guard']), undefined);
  const ok = rig();
  assert.equal(await ok.wp.request(['guard', 'island']), undefined);
  assert.deepEqual(ok.calls.filter(isP2)[0].body.words, ['guard', 'island']);
});

test('a family: the grown-up, a child, and the grown-up playing as the child all count as makers', async () => {
  for (const who of [ADULT, CHILD_A, playingAs(KID_A)]) {
    const r = rig({ who, makers: [who.id === ADULT.id ? ADULT.id : KID_A.id] });
    // the maker list holds one id of the family; the fake counts the profile, the session and the parent
    r.acct.wordpics.makers.add(ADULT.id);
    await r.wp.lookup(['guard']);
    assert.equal(r.wp.canMake, true, JSON.stringify(who.kind) + ' can make');
  }
});

test('P1 gives a card with a ready picture or without one; the picture status stays the picture\'s', async () => {
  const r = rig();
  await r.wp.prepare(['guard']);
  await r.wp.lookup(['guard'], { fresh: true });
  const st = r.wp.state('guard');
  assert.equal(st.status, 'making');
  assert.match(st.card.means, /made-up meaning/, 'card ready while the picture is still making');
  assert.deepEqual(r.wp.peek('guard'), { wait: true });
  assert.equal(r.wp.card('guard').colour, 'sea');
});

// ---- Fix 1 (review S1, S2, S5, S7) ---------------------------------------------------------------------------------------------------
test('S1: the real timing: the card is made first (cardStatus making), then the picture; the watch follows both and says when the card text arrives', async () => {
  const r = rig({ setup: (x) => { x.wordpics.cardPolls = 2; x.wordpics.pollsToReady = 2; } });
  await r.wp.prepare(['guard']);
  assert.equal(r.wp.state('guard').cardStatus, 'making');
  assert.equal(r.wp.card('guard'), null, 'no text yet');
  assert.equal(r.wp.cardMaking('guard'), true);
  const seen = [];
  r.wp.watch(['guard'], { onCard: (w) => seen.push('card'), onReady: (w) => seen.push('picture') });
  while (await r.next());
  assert.deepEqual(seen, ['card', 'picture'], 'the card text first, the picture after it');
  assert.match(r.wp.card('guard').means, /made-up meaning/);
  assert.equal(r.clock.timers.length, 0);
});

test('S1: a card that ends "none" stops the wait; a picture none leaves the card text', async () => {
  const r = rig({ setup: (x) => { x.wordpics.noCard.add('guard'); } });
  await r.wp.prepare(['guard']);
  const gone = [];
  r.wp.watch(['guard'], { onGone: (w) => gone.push(w) });
  while (await r.next());
  assert.deepEqual(gone, ['guard']);
  assert.equal(r.wp.state('guard').cardStatus, 'none');
  assert.equal(r.wp.card('guard'), null);
});

test('S2: a P2 answer is read in full: a word another family just made comes back ready with its v; "ready" without a valid v is not ready', () => {
  const m = WD.parseMake({ items: [{ word: 'guard', status: 'ready', v: 'abcd1234', card: { means: 'Keeps safe.', say: 'Guard it.' }, cardStatus: 'ready' }, { word: 'island', status: 'ready', cardStatus: 'making' }, { word: 'rock', status: 'making', cardStatus: 'making' }] }, ['guard', 'island', 'rock']);
  assert.deepEqual([m.get('guard').status, m.get('guard').v, m.get('guard').cardStatus], ['ready', 'abcd1234', 'ready']);
  assert.equal(m.get('island').status, 'none', 'ready with no v is not ready');
  assert.equal(m.get('island').v, '');
  assert.equal(m.get('rock').cardStatus, 'making');
  const p1 = WD.parseLookup({ canMake: true, items: [{ word: 'guard', status: 'ready', v: 'xyz', cardStatus: 'none' }] }, ['guard']);
  assert.equal(p1.items.get('guard').status, 'none');
  assert.equal(WD.parseItem({ word: 'guard', status: 'ready', v: 'abcd1234', cardStatus: 'ready', card: { means: '' } }, new Set(['guard'])).cardStatus, 'none', 'a card that fails the checks is none');
});

test('S5: two requests and a prepare at once make one P1 for the words and one P2, in turn', async () => {
  const r = rig();
  await Promise.all([r.wp.request(['guard', 'island']), r.wp.request(['island', 'guard']), r.wp.prepare(['guard'])]);
  assert.equal(r.calls.filter(isP1).length, 1);
  assert.equal(r.calls.filter(isP2).length, 1);
  assert.equal(r.overlap(), 1);
});

test('S7: the test guard also holds the account card\'s means and alt, say and tip', () => {
  const entry = { word: 'guard', chunks: ['guard'], meaning: { definition: 'To keep safe.', example: '' } };
  const hidden = new Set(['island']);
  const card = (over) => ({ colour: 'sky', means: 'Keeps safe.', say: 'I guard it.', tip: 'Think of a knight.', alt: 'A knight', ...over });
  assert.equal(C.cardOf('guard', entry, { raw: null, account: card({ means: 'Keeps an island safe.' }), hidden }).means, 'To keep safe.', 'means names a hidden word: the account card is not used');
  assert.equal(C.cardOf('guard', entry, { raw: null, account: card({ alt: 'An island knight' }), hidden }).fromAccount, false, 'alt names one: not used');
  const part = C.cardOf('guard', entry, { raw: null, account: card({ say: 'I guard the island.', tip: 'The island is safe.' }), hidden });
  assert.deepEqual([part.say, part.tip, part.fromAccount], ['', '', true], 'say and tip are left out one by one');
});

test('the default alt is the wording the game always used, with the switch on or off', () => {
  const entry = { word: 'guard', chunks: ['guard'], meaning: { definition: 'To keep safe.', example: '' } };
  assert.equal(C.cardOf('guard', entry, { raw: null }).alt, 'Picture for guard');
  assert.equal(WD.altFor('guard', ''), 'Picture for guard');
});
