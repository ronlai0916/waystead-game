// SB13 (D51): make it on the go. A maker family's session that opens Today, a week's group page or any job of a week fires ONE background ask for the week's
// words that are missing a card or picture; never for a word whose test is due; once per week per page load; a non-maker or any failure means nothing.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { memoryStorage, fakeAccount, CHILD_A, KID_A } from '../shared/tests/fake-account.js';

globalThis.window = globalThis;
globalThis.localStorage = memoryStorage();
const S = await import('../site/js/store.js');
const W = await import('../site/js/words-doc.js');
const WPV = await import('../site/js/wordpics-views.js');
await import('../site/js/pictures-views.js'); // loaded once here: onTheGo imports it lazily, and a first import is slower than a test's settle

const TODAY = W.localDay(Date.now());
let acct;
let calls;
const p2 = () => calls.filter((c) => c.method === 'POST');
const p1 = () => calls.filter((c) => c.method === 'GET');
const settle = async () => { for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r)); };

function rig({ makers = [KID_A.id], weeks }) {
  acct = fakeAccount();
  acct.who = CHILD_A;
  Object.assign(acct.wordpics, { missing: false, on: true });
  makers.forEach((m) => acct.wordpics.makers.add(m));
  calls = [];
  globalThis.fetch = async (url, init) => { const u = new URL(url); calls.push({ method: (init && init.method) || 'GET', path: u.pathname, body: init && init.body ? JSON.parse(init.body) : undefined }); await new Promise((r) => setImmediate(r)); return acct.fetch(url, init); };
  mem();
  S.usePlayer(KID_A.id);
  let d = W.emptyDoc();
  for (const [id, words, test] of weeks) { const start = test <= W.addDays(TODAY, 1) ? W.addDays(TODAY, -6) : TODAY; const r = W.createGroup(d, { id, name: id, test, words, today: start, now: 1 }); assert.ok(r.doc, r.error); d = r.doc; }
  const dueG = weeks.find((x) => x[0] === 'due');
  if (dueG) d = W.addTry(d, { id: 'due1', word: dueG[1][0], day: TODAY, group: 'due', kind: 't', tries: 0, peeks: 0, clean: true, now: Date.parse(TODAY + 'T12:00:00Z') }); // the test has begun: it is due
  S.writeWords(d);
  WPV.resetWordPics();
}
const mem = () => { globalThis.localStorage = memoryStorage(); };
const WEEK = ['zephyr', 'quixotic', 'lantern', 'meadow'];
const LATER = W.addDays(TODAY, 5);
beforeEach(() => { WPV.resetWordPics(); });

test('a maker family: one P2 for the week\'s missing words, once per page load, and Learn\'s prepare right after does not ask again', async () => {
  rig({ weeks: [['g1', WEEK, LATER]] });
  WPV.onTheGo('g1', WEEK);
  WPV.onTheGo('g1', WEEK); // Today, then the group page, then a job: still one
  await settle();
  assert.equal(p2().length, 1);
  assert.deepEqual(p2()[0].body.words.slice().sort(), WEEK.slice().sort());
  await WPV.prepare(WEEK);
  assert.equal(p2().length, 1, 'a Learn screen opened later does not double-ask');
  WPV.onTheGo('g1', WEEK);
  await settle();
  assert.equal(p2().length, 1, 'not again for the same week');
});

test('more than 20 words: calls of at most 20, one after another', async () => {
  const many = Array.from({ length: 25 }, (_, i) => 'wd' + String.fromCharCode(97 + (i % 26)) + 'x' + String.fromCharCode(97 + Math.floor(i / 26)) + 'q');
  rig({ weeks: [['g1', WEEK, LATER]] });
  WPV.onTheGo('big', many);
  await settle();
  assert.deepEqual(p2().map((c) => c.body.words.length), [20, 5]);
});

test('a word that already has its card and picture is not asked for; only the missing ones are', async () => {
  rig({ weeks: [['g1', WEEK, LATER]] });
  acct.wordpicsSet('zephyr', { status: 'ready', card: { colour: 'sea', means: 'A soft wind.', say: 'A zephyr blew past us.', tip: '', alt: 'wind', zh: { means: '微風', say: '微風吹過我哋。' } } });
  WPV.onTheGo('g1', WEEK);
  await settle();
  assert.equal(p2().length, 1);
  assert.ok(!p2()[0].body.words.includes('zephyr'));
  assert.equal(p2()[0].body.words.length, 3);
});

test('a word with its own picture (a grown-up\'s approved one) goes as cardOnly: card text only, never a picture ask', async () => {
  const U = await import('../site/js/ui.js');
  U.setApprovedPictures(new Map([['zephyr', 'a'.repeat(32)]]), (id) => 'https://account.example/api/pictures/image/' + id);
  rig({ weeks: [['g1', WEEK, LATER]] });
  WPV.onTheGo('g1', WEEK);
  await settle();
  assert.equal(p2().length, 1);
  assert.deepEqual(p2()[0].body.cardOnly, ['zephyr']);
  assert.ok(p2()[0].body.words.includes('zephyr'));
  U.setApprovedPictures(new Map(), () => '');
});

test('a week whose test is due asks for nothing (its words are hidden); another week still does', async () => {
  rig({ weeks: [['due', WEEK, TODAY], ['next', ['harbour', 'ribbon'], LATER]] });
  WPV.onTheGo('due', WEEK);
  await settle();
  assert.equal(calls.length, 0, 'not even a look-up');
  WPV.onTheGo('next', ['harbour', 'ribbon', 'zephyr']); // zephyr is a due word: left out
  await settle();
  assert.deepEqual(p2()[0].body.words.slice().sort(), ['harbour', 'ribbon']);
});

test('a non-maker: only the look-up, no P2', async () => {
  rig({ makers: [], weeks: [['g1', WEEK, LATER]] });
  WPV.onTheGo('g1', WEEK);
  await settle();
  assert.equal(p2().length, 0);
  assert.equal(p1().length, 1, 'the one look-up went');
  WPV.onTheGo('g2', ['harbour', 'ribbon']); // another week in the same page load: this session is known not to make anything: no more look-ups
  await settle();
  assert.equal(calls.length, 1, 'no second look-up, no ask, for the rest of this page load');
  WPV.resetWordPics(); // a new page load looks again (nothing is stored)
  WPV.onTheGo('g1', WEEK);
  await settle();
  assert.equal(p1().length, 2);
});

test('failures are quiet: 403, 429, 503, 404, 401, offline, a throwing fetch; no retry', async () => {
  for (const status of [403, 429, 503]) {
    rig({ weeks: [['g1', WEEK, LATER]] });
    const f = globalThis.fetch;
    let posts = 0;
    globalThis.fetch = async (url, init) => { if (init && init.method === 'POST') { posts += 1; return { ok: false, status, json: async () => ({ error: 'x' }) }; } return f(url, init); };
    WPV.onTheGo('g1', WEEK);
    await settle();
    WPV.onTheGo('g2', WEEK); // another key with the same words: the client itself (asked / blocked / canMake) stops a re-ask
    await settle();
    assert.equal(posts, 1, 'status ' + status + ': one try, no loop');
  }
  for (const set of [(a) => { a.wordpics.on = false; }, (a) => { a.who = { signedIn: false }; }, (a) => { a.offline = true; }]) {
    rig({ weeks: [['g1', WEEK, LATER]] });
    set(acct);
    assert.doesNotThrow(() => WPV.onTheGo('g1', WEEK));
    await settle();
    assert.equal(p2().length, 0);
  }
  rig({ weeks: [['g1', WEEK, LATER]] });
  globalThis.fetch = async () => { throw new Error('boom'); };
  assert.doesNotThrow(() => WPV.onTheGo('g1', WEEK));
  await settle();
});

test('a different week is its own key; an empty key or no words does nothing', async () => {
  rig({ weeks: [['g1', WEEK, LATER]] });
  WPV.onTheGo('', WEEK);
  WPV.onTheGo('g1', []);
  await settle();
  assert.equal(calls.length, 0);
  WPV.onTheGo('g1', ['zephyr']);
  WPV.onTheGo('g2', ['quixotic']);
  await settle();
  assert.equal(p2().length, 2);
});

test('never blocks: onTheGo returns at once with nothing', async () => {
  rig({ weeks: [['g1', WEEK, LATER]] });
  assert.equal(WPV.onTheGo('g1', WEEK), undefined);
  await settle(); // let it finish before the next test builds a new client
});

// ---- SB13 Fix 1: a typed word waits for the approved-picture look-up ----
const GEN = 'a'.repeat(32);
async function withPictures(approved) {
  const PV = await import('../site/js/pictures-views.js');
  PV.usePictures({ approved });
  return PV;
}
test('a typed word whose approved picture arrives AFTER the hook fires goes as cardOnly, never as a picture ask, and not before the look-up answers', async () => {
  rig({ weeks: [['g1', WEEK, LATER]] });
  let release;
  const gate = new Promise((r) => { release = r; });
  const PV = await withPictures(async (list) => { await gate; return new Map(list.filter((w) => w === 'zephyr').map((w) => [w, GEN])); });
  const U = await import('../site/js/ui.js');
  U.setApprovedPictures(new Map(), () => ''); // the screen's own look-up has not happened yet
  WPV.onTheGo('g1', WEEK);
  await settle();
  assert.equal(calls.length, 0, 'nothing is sent while the approved look-up is out: ' + JSON.stringify(calls));
  release();
  await settle();
  assert.equal(p2().length, 1);
  assert.deepEqual(p2()[0].body.cardOnly, ['zephyr']);
  assert.ok(p2()[0].body.words.includes('zephyr') && p2()[0].body.words.length === 4);
  assert.equal(U.ownPictureOf('zephyr'), '', 'the screen\'s own approved map was not touched');
  PV.usePictures(null);
});

test('the approved look-up fails or is slow: the typed words are left out (Learn asks after its own look-up); nothing is sent for them', async () => {
  rig({ weeks: [['g1', WEEK, LATER]] });
  const PV = await withPictures(async () => { const m = new Map(); m.problem = 'offline'; return m; });
  WPV.onTheGo('g1', WEEK);
  await settle();
  assert.equal(p2().length, 0, 'every word here is typed (no entry of ours): none went');
  PV.usePictures(null);
});

// ---- SB13 Fix 1: where the hooks are (source) ----
const src = (f) => readFileSync(new URL('../site/js/' + f, import.meta.url), 'utf8');
const body = (text, head) => { const i = text.indexOf(head); assert.ok(i >= 0, head); const j = text.indexOf('\nexport ', i + head.length); return text.slice(i, j < 0 ? undefined : j); };
test('hooks: Today, the group page, studyStep (every job), gameMode, oneGame call onTheGo with the week\'s id and words', () => {
  assert.match(body(src('child-views.js'), 'export function childHome'), /onTheGo\(g\.id, g\.words\)/);
  assert.match(body(src('words-views.js'), 'export function group('), /onTheGo\(g\.id, g\.words\)/);
  const st = body(src('study-views.js'), 'export function studyStep');
  assert.match(st, /onTheGo\(g\.id, g\.words\)/);
  assert.ok(st.indexOf('onTheGo(') < st.indexOf('SBS_STONES.includes(step)'), 'before the jobs split into Step by step and the usual way, so every job kind is covered');
  assert.match(body(src('games-views.js'), 'export function gameMode'), /onTheGo\(g\.id, g\.words\)/);
  assert.match(body(src('games-views.js'), 'export function oneGame'), /onTheGo\(g\.id, g\.words\)/);
});
test('hooks: own chapter, study, quick, practice are hooked; spell, test, quiz are not; the week\'s spell and test pages are not', () => {
  const o = src('own-views.js');
  for (const r of ['chapter = ready(FV.chapter', 'study = ready(V.study', 'quick = ready(V.quick', 'practice = ready(V.practice']) assert.match(o, new RegExp('export const ' + r.replace(/[().]/g, '\\$&') + ', \\{ go: true \\}\\)'), r);
  for (const r of ['spell = ready(V.spell)', 'test = ready(V.test)', 'quiz = ready(AV.chapterQuiz)']) assert.ok(o.includes('export const ' + r + ';'), r + ' stays unhooked');
  assert.match(o, /if \(go && e && !e\.gone\) onTheGo\('own:' \+ D\.safeDecode\(params\.oid\), e\.words\)/);
  const w = src('words-views.js');
  assert.ok(!/onTheGo/.test(body(w, 'export function spellWord')) && !/onTheGo/.test(body(w, 'export function testDay')));
});
