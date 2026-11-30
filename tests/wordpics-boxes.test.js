// SB11 (review M1, S3, S4): the kept boxes, driven with fake elements and timers (no DOM): a screen that is left lets go of its watch, a screen that comes back
// shows the picture once it is ready, nothing is left running, a limit gives no box, and a picture that never comes gives the box back to the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWordPics } from '../site/js/wordpics.js';
import { createBoxes } from '../site/js/wordpics-boxes.js';
import { fakeAccount, CHILD_A, KID_A } from '../shared/tests/fake-account.js';

function rig(setup = () => {}) {
  const acct = fakeAccount();
  acct.who = CHILD_A;
  Object.assign(acct.wordpics, { missing: false, on: true });
  acct.wordpics.makers.add(KID_A.id);
  setup(acct);
  const clock = { t: 1000, timers: [], seq: 1 };
  const calls = [];
  const fetch = async (url, init) => { calls.push({ method: (init && init.method) || 'GET', path: new URL(url).pathname }); await new Promise((r) => setImmediate(r)); return acct.fetch(url, init); };
  const wp = createWordPics({ origin: 'https://account.example', fetch, enabled: true, now: () => clock.t, setTimer: (fn, ms) => { const id = clock.seq++; clock.timers.push({ id, at: clock.t + ms, fn }); return id; }, clearTimer: (id) => { clock.timers = clock.timers.filter((x) => x.id !== id); } });
  const next = async () => { clock.timers.sort((a, b) => a.at - b.at); const x = clock.timers.shift(); if (!x) return false; clock.t = Math.max(clock.t, x.at); await x.fn(); await new Promise((r) => setImmediate(r)); return true; };
  const events = [];
  const boxes = createBoxes({ client: wp, fill: (el, w, url) => events.push(['fill', el.id, w, url]), drop: (el, w) => events.push(['drop', el.id, w]) });
  let n = 0;
  const el = (word) => ({ id: 'e' + (n += 1), isConnected: true, getAttribute: (k) => (k === 'data-wp' ? word : null) });
  return { acct, wp, clock, next, events, boxes, el, calls };
}

test('M1: leave the screen, come back: the picture shows when it is ready, and nothing is left running', async () => {
  const r = rig((a) => { a.wordpics.cardPolls = 1; a.wordpics.pollsToReady = 1; });
  await r.wp.prepare(['guard']);
  const first = r.el('guard');
  r.boxes.add([first]);
  assert.equal(r.clock.timers.length, 1, 'watching');
  first.isConnected = false; // the child leaves within 4 s
  await r.next();
  assert.equal(r.clock.timers.length, 0, 'no timer is left after leaving');
  assert.deepEqual(r.events, [], 'nothing was shown to a screen that has gone');
  assert.equal(r.boxes.live('guard'), 0);
  const second = r.el('guard'); // a later screen with the same word
  r.boxes.add([second]);
  assert.equal(r.clock.timers.length, 1, 'a fresh watch started: the claim was released');
  assert.equal(r.clock.timers[0].at, r.clock.t, 'it asks at once');
  let guard = 0;
  while (!r.events.length && guard++ < 10 && await r.next());
  assert.equal(r.events.length, 1);
  assert.deepEqual(r.events[0].slice(0, 3), ['fill', second.id, 'guard']);
  assert.match(r.events[0][3], /\/api\/wordpics\/image\/guard\?v=[0-9a-f]{8}$/);
  assert.equal(r.clock.timers.length, 0, 'no timer left once it is shown');
});

test('a box for a picture that is already ready is filled at once; one that is not expected is given back at once', async () => {
  const r = rig();
  r.acct.wordpicsSet('guard', { status: 'ready', cardStatus: 'none' });
  await r.wp.prepare(['guard', 'island']);
  r.acct.wordpics.library.get('island').status = 'none';
  await r.wp.lookup(['island'], { fresh: true });
  const a = r.el('guard'); const b = r.el('island');
  r.boxes.add([a, b]);
  assert.deepEqual(r.events.map((e) => e[0] + ':' + e[2]), ['fill:guard', 'drop:island']);
  assert.equal(r.clock.timers.length, 0);
});

test('S3: after a limit the words left get no box and no polling; the ones that started still wait', async () => {
  const r = rig((a) => { a.wordpics.limited = true; });
  await r.wp.prepare(['guard', 'island']);
  assert.equal(r.wp.peek('guard'), null);
  assert.equal(r.wp.peek('island'), null);
  const reads = r.calls.length;
  r.boxes.add([r.el('guard')]);
  assert.deepEqual(r.events.map((e) => e[0]), ['drop'], 'no box is kept for a word the account left');
  assert.equal(r.clock.timers.length, 0);
  assert.equal(r.calls.length, reads);
});

test('S3: a 503 or 429 on the ask ends making for this page load, quietly', async () => {
  for (const status of [503, 429]) {
    const acct = fakeAccount();
    acct.who = CHILD_A; Object.assign(acct.wordpics, { missing: false, on: true }); acct.wordpics.makers.add(KID_A.id);
    const calls = [];
    const wp = createWordPics({ origin: 'https://a.example', enabled: true, fetch: async (url, init) => { calls.push(init && init.method); return init && init.method === 'POST' ? { ok: false, status, headers: { get: () => null }, json: async () => ({ error: 'x' }) } : acct.fetch(url, init); } });
    await wp.prepare(['guard', 'island']);
    assert.equal(wp.peek('guard'), null);
    assert.equal(calls.filter((m) => m === 'POST').length, 1, 'one ask, then none');
  }
});

test('S4: a picture that never comes in 60 s gives the box back to the page (drop), polls stop, and nothing is reserved again', async () => {
  const r = rig((a) => { a.wordpics.pollsToReady = 999; });
  await r.wp.prepare(['guard']);
  const e = r.el('guard');
  r.boxes.add([e]);
  while (await r.next());
  assert.deepEqual(r.events.map((x) => x[0] + ':' + x[2]), ['drop:guard']);
  assert.equal(r.wp.peek('guard'), null);
  const again = r.el('guard');
  r.boxes.add([again]);
  assert.deepEqual(r.events.map((x) => x[0]), ['drop', 'drop'], 'a later screen gets no box either');
  assert.equal(r.clock.timers.length, 0);
});

test('C6: a hidden tab does not poll, and the watch goes on when it is visible again', async () => {
  const r = rig((a) => { a.wordpics.pollsToReady = 1; });
  let hiddenTab = true;
  await r.wp.prepare(['guard']);
  const boxes = createBoxes({ client: r.wp, fill: (el, w) => r.events.push(['fill', w]), drop: () => {}, isPaused: () => hiddenTab });
  boxes.add([r.el('guard')]);
  const before = r.calls.length;
  await r.next(); await r.next();
  assert.equal(r.calls.length, before, 'no asks while hidden');
  hiddenTab = false;
  let g = 0;
  while (!r.events.length && g++ < 10 && await r.next());
  assert.equal(r.events.length, 1);
});
