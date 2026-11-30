// SB10-A (D41-D45): the keyboard focus helper, Start tomorrow's job, the owed meaning game, the meaning cards and the grown-up lines.
// Run: node --test tests/d41-d45.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as W from '../site/js/words-doc.js';
import * as St from '../site/js/study-doc.js';
import * as K from '../site/js/sbs-week-doc.js';
import * as SD from '../site/js/session-doc.js';
import * as SR from '../site/js/sbs-report-doc.js';
import * as GD from '../site/js/grownups-doc.js';
import * as CV from '../site/js/child-views.js';
import * as TK from '../site/js/tile-keys.js';
import * as Owed from '../site/js/owed-doc.js';
import * as Cards from '../site/js/cards-doc.js';
import * as S from '../site/js/store.js';
import * as V from '../site/js/sbs-views.js';
import { peekRule, CONTEXTS } from '../site/js/peek-doc.js';

const root = (f) => fileURLToPath(new URL('../' + f, import.meta.url));
const src = (f) => readFileSync(root(f), 'utf8');
const fixture = (f) => JSON.parse(readFileSync(root('tests/fixtures/sb10/' + f), 'utf8'));
const words8 = (s) => s.trim().split(/\s+/).length <= 8;

// ---- D41: focus -------------------------------------------------------------------------------------------------------
const fakeEl = (tag = 'section', o = {}) => {
  const e = { tagName: tag.toUpperCase(), attrs: { ...(o.attrs || {}) }, disabled: !!o.disabled, isConnected: true, focused: 0, lastOpts: null, inside: new Set(),
    hasAttribute(k) { return k in this.attrs; }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, setAttribute(k, v) { this.attrs[k] = v; },
    contains(x) { return x === this || this.inside.has(x); }, focus(opts) { if (o.throws) throw new Error('no'); this.focused += 1; this.lastOpts = opts; if (doc) doc.activeElement = this; } };
  return e;
};
let doc = null;
const page = (active = null) => { doc = { activeElement: active, body: { tagName: 'BODY' }, documentElement: { tagName: 'HTML' } }; if (!active) doc.activeElement = doc.body; return doc; };

test('D41: focusScreen gives the screen root focus (tabindex -1, no scrolling) when focus is on the body', () => {
  const d = page();
  const r = fakeEl();
  assert.equal(TK.focusScreen(r, d), true);
  assert.equal(r.attrs.tabindex, '-1');
  assert.deepEqual(r.lastOpts, { preventScroll: true });
  assert.equal(d.activeElement, r);
});
test('D41: it keeps an existing tabindex, and leaves focus alone on a live control already inside the screen', () => {
  const r = fakeEl('section', { attrs: { tabindex: '0' } });
  const d = page();
  TK.focusScreen(r, d);
  assert.equal(r.attrs.tabindex, '0');
  const btn = fakeEl('button');
  r.inside.add(btn);
  const d2 = page(btn);
  const r2 = fakeEl();
  r2.inside.add(btn);
  assert.equal(TK.focusScreen(r2, d2), false, 'focus is already on a control of the screen');
  assert.equal(r2.focused, 0);
});
test('D41: a button that was pressed and then disabled (Peek) or removed does not keep focus away from the screen', () => {
  const r = fakeEl();
  const peek = fakeEl('button', { disabled: true });
  r.inside.add(peek);
  const d = page(peek);
  assert.equal(TK.focusScreen(r, d), true);
  assert.equal(d.activeElement, r);
  const gone = fakeEl('button');
  gone.isConnected = false;
  r.inside.add(gone);
  const d2 = page(gone);
  assert.equal(TK.focusScreen(r, d2), true);
});
test('D41: it never takes focus from a text field and never focuses one', () => {
  const field = fakeEl('input');
  const r = fakeEl();
  const d = page(field);
  assert.equal(TK.focusScreen(r, d), false);
  assert.equal(r.focused, 0);
  assert.equal(d.activeElement, field);
  const area = fakeEl('textarea');
  assert.equal(TK.focusScreen(area, page()), false, 'a text field is not a screen root');
  assert.equal(area.focused, 0);
  const editable = fakeEl('div');
  editable.isContentEditable = true;
  assert.equal(TK.focusScreen(editable, page()), false);
});
test('D41: no root, a root that cannot focus or throws, and no page at all are all quiet', () => {
  assert.equal(TK.focusScreen(null, page()), false);
  assert.equal(TK.focusScreen({}, page()), false);
  assert.equal(TK.focusScreen(fakeEl('section', { throws: true }), page()), false);
  const r = fakeEl();
  assert.equal(TK.focusScreen(r, null), true);
});
test('D41 FIX-1: every tile screen draws through arrived(), which focuses a REAL button; a Peek, a Hear, a sheet closing and a break do too', () => {
  const v = src('site/js/sbs-views.js');
  assert.match(v, /import \{[^}]*focusTap[^}]*\} from '\.\/tile-keys\.js'/);
  const arrived = v.slice(v.indexOf('function arrived(main)'), v.indexOf('// ---- Peek: the one component'));
  assert.match(arrived, /focusTap\(root, \{ force: true \}\)/);
  assert.doesNotMatch(arrived, /h\.focus|focusScreen/, 'the heading and the root no longer take focus');
  assert.ok((v.match(/onEnd: \(\) => wordTry\(\(\) => focusTap\(root, \{ force: true \}\)\)/g) || []).length >= 3, 'ladder, rows and the match refocus when a Peek ends');
  assert.match(arrived, /HEAR_TAPS/, 'a Hear tap gives the focus back to the tap target');
  assert.match(src('site/js/child-views.js'), /classList\.contains\('is-sbs'\)\) focusTap\(document\.querySelector\('\[data-sbs\]'\), \{ force: true \}\)/);
  assert.match(v, /function redraw\(it\)/, 'a break redraws the screen, which is drawn through arrived');
  assert.match(v, /id="sbs-h1" data-h1/, 'the hidden heading stays for a screen reader (read with the button through aria-describedby)');
});

// ---- D42: Start tomorrow's job -----------------------------------------------------------------------------------------
const MON = '2026-11-02';
const plus = (n, from = MON) => W.addDays(from, n);
const at = (day, h = 12) => Date.parse(day + 'T' + String(h).padStart(2, '0') + ':00:00Z');
let nn = 0;
const made = (t = plus(7), words = ['fruit', 'earth', 'heart']) => { const r = W.createGroup(W.emptyDoc(), { id: 'g1', name: 'Week', test: t, words, today: MON, now: at(MON) }); return { d: r.doc, g: W.groupById(r.doc, 'g1') }; };
const mark = (d, g, step, day) => W.markStep(d, g, step, day, at(day));
const early = (d, g, day) => St.earlyJob(d, g, day);

test('D42: when today\'s job is done, the next job in the fixed order may start now (and only that one)', () => {
  let { d, g } = made();
  assert.equal(early(d, g, MON), '', 'nothing done yet: hello is on offer, nothing is "early"');
  d = mark(d, g, 'hello', MON);
  assert.equal(St.studyState(d, g, MON).status, 'done');
  assert.equal(early(d, g, MON), 'fix');
  assert.equal(St.canOpen(d, g, 'fix', MON), false, 'the plain rule is unchanged (a job still opens on its date)');
  assert.equal(St.canOpen(d, g, 'fix', MON, true), true, 'the job pages ask with early on');
  assert.equal(St.canOpen(d, g, 'games', MON, true), false, 'never a job further on: none is passed over');
  assert.equal(St.canOpen(d, g, 'story', MON, true), false);
});
test('D42: it can be done again after that job (continuous), always the first job not yet done, in order', () => {
  let { d, g } = made(plus(10));
  const order = [];
  for (const step of St.BEFORE_TEST) {
    const next = early(d, g, MON);
    if (step === 'hello') { assert.equal(next, ''); d = mark(d, g, step, MON); order.push(step); continue; }
    assert.equal(next, step, 'the next job is the next in the fixed order');
    d = mark(d, g, step, MON);
    order.push(step);
  }
  assert.deepEqual(order, St.BEFORE_TEST);
  assert.equal(early(d, g, MON), '', 'every job done: nothing is left to start');
  assert.equal(St.studyState(d, g, MON).status, 'ready');
});
test('D42: it does not move dates, so nothing is "late" or passed over and the catch-up is unchanged', () => {
  let { d, g } = made(plus(10));
  const before = St.stepDates(g);
  d = mark(mark(d, g, 'hello', MON), g, 'fix', MON);
  assert.deepEqual(St.stepDates(g), before);
  const tomorrow = St.studyState(d, g, plus(1));
  assert.equal(tomorrow.waiting, 0, 'a job pulled forward never makes another wait');
  assert.ok(!tomorrow.steps.some((s) => s.state === 'missed'));
  assert.equal(St.studyState(d, g, plus(1)).job, null, 'games is on its date later: a rest day, as before');
  // a job that was missed still waits and still comes first
  let m = made(plus(10));
  const w = St.studyState(m.d, m.g, plus(3));
  assert.equal(w.job, 'hello');
  assert.equal(w.steps.find((s) => s.id === 'hello').state, 'today');
  // from the test date there is nothing "early": the catch-up keeps its own cap
  const e = made(plus(3));
  assert.equal(early(mark(mark(e.d, e.g, 'hello', plus(3)), e.g, 'fix', plus(3)), e.g, plus(3)), '');
  assert.equal(early(e.d, e.g, plus(4)), '');
});
test('D42: a rest day, the test, Mend and a finished week offer nothing early', () => {
  const { d, g } = made(plus(10));
  const rest = mark(mark(d, g, 'hello', MON), g, 'fix', plus(1));
  assert.equal(St.studyState(rest, g, plus(1)).status, 'done');
  const idle = made(plus(10));
  assert.equal(St.studyState(idle.d, idle.g, plus(1)).job, 'hello', 'hello is waiting from its date');
  const r = mark(idle.d, idle.g, 'hello', MON);
  assert.equal(St.studyState(r, idle.g, plus(1)).status, 'rest');
  assert.equal(early(r, idle.g, plus(1)), '', 'a rest day: "No job today", as before');
});

const group = (start, n) => { const d = W.createGroup(W.emptyDoc(), { id: 'g', name: 'Class 4 spellings', test: W.addDays(start, n), words: ['one', 'two', 'three', 'four'], today: start, now: 1 }).doc; return { d, g: W.groupById(d, 'g') }; };
const G = group('2026-11-15', 5).g;
const doneText = (o = {}) => CV.todayText({ g: G, st: { status: 'done', steps: [], waiting: 0 }, day: '2026-11-17', jobs: [], ...o });
test('D42: Today with a next job asks "What next?" with Come back tomorrow and Start tomorrow\'s job; without one it is the SB8 screen', () => {
  const t = doneText({ sbs: true, next: 'fix' });
  assert.equal(t.ask, 'What next?');
  assert.deepEqual(t.choices, ['Come back tomorrow', "Start tomorrow's job"]);
  assert.equal(t.to, 'next');
  assert.equal(t.next, 'fix');
  assert.equal(t.bye, 'Well done! See you tomorrow.');
  for (const s of [t.sub, t.ask, t.bye, ...t.choices]) assert.ok(words8(s), s);
  assert.equal(doneText({ next: 'fix' }).ask, 'What would you like to do?');
  const old = doneText({ sbs: true });
  assert.deepEqual(old.choices, ['Come back tomorrow', 'Play Wordbright'], 'nothing left in the week: SB8 behaviour');
  assert.equal(old.to, 'wordbright');
  assert.equal(old.next, undefined);
  const ready = CV.todayText({ g: G, st: { status: 'ready', steps: [], waiting: 0 }, day: '2026-11-18', jobs: [], sbs: true, next: 'fix' });
  assert.equal(ready.to, 'wordbright', 'every job done: the test is next, never a job');
  const score = CV.todayText({ g: G, st: { status: 'done', steps: [], waiting: 0 }, day: '2026-11-17', jobs: [], sbs: true, score: { right: 4, of: 4 }, next: 'fix' });
  assert.equal(score.to, 'wordbright');
  const after = doneText({ sbs: true, next: 'fix', finishedLine: 'Spelling is finished for today.' });
  assert.equal(after.to, 'wordbright', 'after the "no practice after" time nothing new is offered');
});
test('D42: the markup keeps both choices in view order, the goodbye still offers the next job, Hear reads the question and both choices', () => {
  const js = src('site/js/child-views.js');
  assert.match(js, /data-startnext>' \+ SVG\.play/);
  assert.match(js, /<a class="btn btn--primary today__byelink" href="' \+ esc\(href\) \+ '" data-startnext>/);
  assert.match(js, /next: g && t\.next \? stepHref\(d, g, t\.next, day\)/);
  assert.match(js, /todayFoot\(startNext\)/);
  assert.match(js, /'<a href="\.\.\/wordbright\/" data-wordbright>Play Wordbright<\/a>'/);
  assert.match(js, /replace\(\/\^\(Play\|Start\)\/, \(m\) => m\.toLowerCase\(\)\)/);
  assert.match(js, /say = startNext \? t\.bye \+ ' ' \+ t\.choices\[1\] \+ '\.' : t\.bye/);
  assert.match(src('site/css/child.css'), /\.today__byelink \{[^}]*min-height: 48px/);
  assert.match(src('site/js/study-views.js'), /St\.canOpen\(d, g, step, today\(\), true\)/);
});
test('D42: Step by step: earlyNext is the first job left when today\'s share is done, also in the catch-up; never the test', () => {
  let { d, g } = made(plus(10));
  d = mark(d, g, 'hello', MON);
  assert.equal(K.earlyNext(d, g, MON), 'fix');
  assert.equal(K.weekState(d, g, MON).job, 'fix', 'the Step by step page rule already lets it open (canOpen follows weekState)');
  assert.equal(K.canOpen(d, g, 'fix', MON), true);
  assert.equal(K.canOpen(d, g, 'games', MON), false);
  const c = made(plus(2));
  let cd = c.d;
  cd = mark(mark(cd, c.g, 'hello', plus(2)), c.g, 'fix', plus(2));
  assert.equal(St.studyState(cd, c.g, plus(2)).status, 'done', 'the catch-up cap of 2 is reached');
  assert.equal(K.earlyNext(cd, c.g, plus(2)), 'games');
  const idle = made(plus(10));
  assert.equal(K.earlyNext(idle.d, idle.g, MON), '', 'a job is on offer, not early');
  let all = made(plus(10));
  for (const s of St.BEFORE_TEST) all = { ...all, d: mark(all.d, all.g, s, MON) };
  assert.equal(K.earlyNext(all.d, all.g, MON), '');
});

// ---- D43: the owed meaning game --------------------------------------------------------------------------------------------
const sit = (o = {}) => ({ then: true, thenDone: false, done: [{ word: 'Night' }, { word: 'light' }, { word: 'fight' }, { word: 'sight' }, { word: 'night' }], ...o });
test('D43: owedWords: the last three words finished, when a game follows and has not been played', () => {
  assert.deepEqual(Owed.owedWords(sit()), ['light', 'fight', 'sight']);
  assert.deepEqual(Owed.owedWords(sit({ thenDone: true })), []);
  assert.deepEqual(Owed.owedWords(sit({ then: false })), [], 'Mend has no game');
  assert.deepEqual(Owed.owedWords(sit({ done: [{ word: 'night' }] })), [], 'one word: no game, nothing owed');
  assert.deepEqual(Owed.owedWords(null), []);
});
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };
const NOW = Date.parse('2026-11-30T10:00:00Z');
test('D43: the owed words are kept per player and per stone, are prunable, and drop at fewer than two words', () => {
  const st = memStore();
  assert.equal(Owed.writeOwed(st, 'p1', 'g1', 'hello', ['light', 'fight', 'sight'], NOW), true);
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g1', 'hello', NOW + 1000), ['light', 'fight', 'sight']);
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g1', 'fix', NOW + 1000), [], 'another stone');
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g2', 'hello', NOW + 1000), [], 'another week');
  assert.deepEqual(Owed.readOwed(st, 'p2', 'g1', 'hello', NOW + 1000), [], 'another player');
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g1', 'hello', NOW + 6 * 24 * 3600000), ['light', 'fight', 'sight'], 'up to a week: still owed');
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g1', 'hello', NOW + 8 * 24 * 3600000), [], 'a note older than 7 days is dropped');
  Owed.writeOwed(st, 'p1', 'g1', 'fix', ['a', 'b'], NOW);
  Owed.writeOwed(st, 'p1', 'g1', 'hello', [], NOW + 5);
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g1', 'hello', NOW + 10), [], 'played: gone');
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g1', 'fix', NOW + 10), ['a', 'b'], 'the other stone keeps its own');
  Owed.writeOwed(st, 'p1', 'g1', 'fix', ['x'], NOW + 20);
  assert.equal(st.m.has('sb.sbs:p1'), false, 'nothing left: no record');
  assert.equal(Owed.writeOwed(st, '', 'g1', 'hello', ['a', 'b'], NOW), false, 'no player: nothing is written');
  assert.equal(Owed.writeOwed(null, 'p1', 'g1', 'hello', ['a', 'b'], NOW), false);
});
test('D43: a place write and a clear never lose the note; a note-only record is no place; an old place without it reads as before', () => {
  const st = memStore();
  Owed.writeOwed(st, 'p1', 'g1', 'hello', ['light', 'fight'], NOW);
  assert.equal(JSON.parse(st.getItem('sb.sbs:p1')).only, 1);
  assert.equal(Owed.isPlace(JSON.parse(st.getItem('sb.sbs:p1'))), false);
  const place = Owed.placeWithOwed(st, 'p1', { gid: 'g1', step: 'hello', ss: 'abc123', startedAt: 1, heard: [], run: null }, NOW + 1);
  assert.equal(place.gid, 'g1');
  assert.deepEqual(Object.keys(place.owed), ['g1|hello']);
  assert.equal(Owed.isPlace(place), true);
  st.setItem('sb.sbs:p1', JSON.stringify(place));
  Owed.writeOwed(st, 'p1', 'g1', 'fix', ['aa', 'bb'], NOW + 2);
  assert.equal(JSON.parse(st.getItem('sb.sbs:p1')).gid, 'g1', 'the place stays when a note is added');
  assert.deepEqual(Object.keys(JSON.parse(st.getItem('sb.sbs:p1')).owed).sort(), ['g1|fix', 'g1|hello']);
  assert.deepEqual(Owed.clearedPlace(st, 'p1', NOW + 3).owed['g1|hello'].words, ['light', 'fight']);
  const old = { v: 1, gid: 'g1', step: 'hello', ss: 'abc123', startedAt: 1, heard: [], at: NOW };
  const st2 = memStore();
  st2.setItem('sb.sbs:p1', JSON.stringify(old));
  assert.deepEqual(Owed.readOwedMap(st2, 'p1', NOW + 1), {});
  assert.equal(Owed.clearedPlace(st2, 'p1', NOW + 1), null, 'no note: clearing removes the record, as before');
  assert.equal(Owed.placeWithOwed(st2, 'p1', old, NOW).owed, undefined);
  const junk = memStore();
  junk.setItem('sb.sbs:p1', '{nope');
  assert.deepEqual(Owed.readOwedMap(junk, 'p1', NOW), {});
  assert.equal(Owed.writeOwed(junk, 'p1', 'g1', 'hello', ['aa', 'bb'], NOW), true, 'a broken record is replaced');
  const bad = { v: 1, gid: 'g1', owed: { 'g1|hello': { words: ['x'], at: NOW }, 'nope': { words: ['aa', 'bb'], at: NOW }, 'g1|fix': { words: ['aa', 'bb'], at: 'now' } } };
  assert.deepEqual(Owed.pruneOwed(bad.owed, NOW), {});
});
test('D43: the runner\'s place functions keep the note through writePlace and clearPlace, and readPlace ignores a note-only record', () => {
  const store = memStore();
  const keep = globalThis.localStorage;
  globalThis.localStorage = store;
  try {
    S.usePlayer('p1');
    const now = Date.now();
    Owed.writeOwed(store, 'p1', 'g1', 'hello', ['light', 'fight', 'sight'], now);
    assert.equal(V.readPlace('g1', 'hello'), null, 'a note alone is not a place');
    V.writePlace({ gid: 'g1', step: 'hello', ss: 'abc123', startedAt: now, heard: ['meet'], run: null });
    assert.equal(V.readPlace('g1', 'hello').ss, 'abc123');
    assert.deepEqual(V.readOwedWords('g1', 'hello'), ['light', 'fight', 'sight']);
    V.clearPlace();
    assert.equal(V.readPlace('g1', 'hello'), null);
    assert.deepEqual(V.readOwedWords('g1', 'hello'), ['light', 'fight', 'sight'], 'the clear after a try keeps the owed game');
    Owed.writeOwed(store, 'p1', 'g1', 'hello', [], now);
    V.writePlace({ gid: 'g1', step: 'hello', ss: 'abc123', startedAt: now, heard: [], run: null });
    V.clearPlace();
    assert.equal(store.m.has('sb.sbs:p1'), false, 'no note: the clear removes the record, as before');
    S.usePlayer(null);
    assert.deepEqual(V.readOwedWords('g1', 'hello'), []);
  } finally { globalThis.localStorage = keep; S.usePlayer(null); }
});
test('D43 FIX-1: the runner keeps the game only when the sitting stops with it owed; an earlier stop carries the words to the end of the next sitting', () => {
  const v = src('site/js/sbs-views.js');
  assert.match(v, /if \(owedNow\(\)\) keepOwed\(\)/, 'kept from the moment nothing is left but the close check and the game');
  assert.match(v, /const owedNow = \(\) => !!item && \(item\.kind === 'then' \|\| \(item\.kind === 'check' && item\.closing\)\)/);
  assert.match(v, /if \(item && item\.kind !== 'end'\) \{ keepOwed\(\);/);
  assert.match(v, /window\.addEventListener\('pagehide', onLeave\)/);
  assert.match(v, /const owed = readOwedWords\(gid, step\);\s*if \(owed\.length >= 2\) \{ item = null; playOwed\(owed, go\); return; \}/);
  assert.match(v, /writeOwedWords\(gid, step, \[\]\); \/\/ played/);
  assert.match(v, /carried: readLateWords\(g\.id, step\)/, 'the session rules are given the carried words');
  const s0 = SD.newSitting({ gid: 'g1', stone: 'hello', ss: 'abc123', startedAt: 0, year: 4, day: MON });
  assert.equal(s0.then, true);
  const stopped = SD.afterItem({ ...s0, done: [{ word: 'light' }, { word: 'night' }] }, { item: { kind: 'rung', word: 'night', code: 2 }, stop: true }, 5, {});
  assert.equal(stopped.stopped, true);
  assert.deepEqual(Owed.owedWords(stopped), ['light', 'night'], 'a stopped sitting still owes the game');
  const played = SD.afterItem(stopped, { item: { kind: 'then' } }, 6, {});
  assert.deepEqual(Owed.owedWords(played), [], 'once played, never again');
  assert.match(src('site/js/child-views.js'), /Finish your meaning game/);
});
test('D43 FIX-1: a late note is carried, never played first, never offered on Today, and merged with the next sitting\'s words (cap kept, newest first)', () => {
  const st = memStore();
  assert.equal(Owed.writeOwed(st, 'p1', 'g1', 'hello', ['light'], NOW, true), true, 'one word may be carried');
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g1', 'hello', NOW + 1), [], 'not owed first');
  assert.deepEqual(Owed.readLate(st, 'p1', 'g1', 'hello', NOW + 1), ['light']);
  Owed.writeOwed(st, 'p1', 'g1', 'fix', ['light'], NOW);
  assert.deepEqual(Owed.readOwed(st, 'p1', 'g1', 'fix', NOW + 1), [], 'a first-play note needs two words');
  assert.deepEqual(Owed.mergeLate(['a', 'b'], ['c', 'd', 'e']), ['c', 'd', 'e'], 'the sitting\'s own newest words win the cap');
  assert.deepEqual(Owed.mergeLate(['a', 'b'], ['c', 'd']), ['b', 'c', 'd']);
  assert.deepEqual(Owed.mergeLate(['light'], ['Light', 'night']), ['light', 'night'], 'each word once');
  assert.deepEqual(Owed.doneWords({ done: [{ word: 'A' }, { word: 'b' }, { word: 'a' }] }), ['a', 'b']);
  Owed.writeOwed(st, 'p1', 'g1', 'hello', [], NOW + 2);
  assert.deepEqual(Owed.readLate(st, 'p1', 'g1', 'hello', NOW + 3), [], 'played: gone');
  assert.equal(Owed.OWED_DAYS, 7);
  Owed.writeOwed(st, 'p1', 'g1', 'hello', ['light'], NOW, true);
  assert.deepEqual(Owed.readLate(st, 'p1', 'g1', 'hello', NOW + 8 * 24 * 3600000), [], 'after 7 days it is dropped');
});
test('D43: Today goes back to an owed game even when the stone is done', () => {
  const js = src('site/js/child-views.js');
  assert.match(js, /Owed\.readOwed\(deviceStorage\(\), S\.currentPlayer\(\) \|\| '', g\.id, step\)\.length >= 2 && K\.canOpen\(d, g, step, day, setupNow\)/);
  assert.match(js, /sbsWay && !SD\.afterTime\(setupNow, hhmmNow\(\)\) \? \['hello'/, 'after the day\'s finish time the row is not offered (the stone says finished)');
  assert.match(js, /data-owed/);
  let { d, g } = made(plus(10));
  d = mark(d, g, 'hello', MON);
  assert.equal(K.canOpen(d, g, 'hello', MON), true, 'a done stone opens again');
});
test('D43/D44: a meaning try carries its Peeks, and a peeked answer is not clean', () => {
  const s0 = SD.afterItem(SD.newSitting({ gid: 'g1', stone: 'hello', ss: 'abc123', startedAt: 0, year: 4, day: MON }), { item: { kind: 'then' } }, 1, {});
  const list = SD.triesOf(s0, { results: [{ word: 'light', tries: 0, peeks: 0, clean: true }, { word: 'fight', tries: 0, peeks: 2, clean: true }, { word: 'sight', tries: 1, clean: false }] });
  assert.deepEqual(list.map((x) => [x.word, x.tries, x.peeks, x.clean]), [['light', 0, 0, true], ['fight', 0, 2, false], ['sight', 1, 0, false]]);
  for (const x of list) { assert.equal(x.source, 'm'); assert.equal(x.j, 'q'); assert.equal(x.r, undefined); }
  assert.deepEqual(peekRule('meaning', { way: 'sbs' }), { allowed: Infinity, after: 'not-clean' });
  assert.ok(CONTEXTS.includes('meaning'));
});

// ---- D44: the meaning card ---------------------------------------------------------------------------------------------------
const ENTRY = { word: 'guard', chunks: ['guard'], tricky: 'u', image: 'guard.jpg', meaning: { partOfSpeech: 'noun', definition: 'Someone who keeps watch.', example: 'The guard locked the door.' } };
test('D44: with no file, the card is the curriculum meaning and its jpg, in a colour that is the same every time', () => {
  Cards.forgetCards();
  const c = Cards.cardOf('guard', ENTRY, { hasImage: true });
  assert.equal(c.fromFile, false);
  assert.equal(c.means, 'Someone who keeps watch.');
  assert.equal(c.say, 'The guard locked the door.');
  assert.equal(c.tip, '');
  assert.equal(c.picKind, 'jpg');
  assert.equal(c.jpg, 'assets/images/guard.jpg');
  assert.equal(c.pic, '');
  assert.ok(Cards.COLOURS.includes(c.colour));
  assert.equal(Cards.cardOf('guard', ENTRY).colour, c.colour);
  assert.equal(Cards.colourOf('guard'), Cards.derivedColour('guard'));
  assert.equal(new Set(['guard', 'night', 'light', 'island', 'quarter', 'earth', 'fruit', 'heart', 'build', 'busy', 'knee', 'wrote'].map(Cards.derivedColour)).size > 2, true, 'the colours really vary');
  const none = Cards.cardOf('guard', { ...ENTRY, image: '' });
  assert.equal(none.picKind, 'none');
  assert.equal(Cards.cardOf('guard', ENTRY, { hasImage: false }).picKind, 'none', 'the jpg is not there');
  assert.equal(Cards.cardOf('typed', null).means, '', 'a typed word with no meaning: still a card');
});
test('D44: a file merges over the curriculum: its words, its colour, its svg picture (the img src), its tip', () => {
  Cards.forgetCards();
  const c = Cards.cardOf('guard', ENTRY, { raw: fixture('card-guard.json'), hasImage: true });
  assert.equal(c.fromFile, true);
  assert.equal(c.colour, 'sea');
  assert.equal(c.means, 'A person who keeps a place or someone safe.');
  assert.equal(c.say, 'The guard stood at the gate all night.');
  assert.equal(c.tip, 'Guard has a silent u after the g.');
  assert.equal(c.alt, 'A guard standing at a gate');
  assert.equal(c.pic, 'assets/cards/guard.svg');
  assert.equal(c.picKind, 'svg', 'the svg first, then the jpg, then none');
  const html = V.cardHtml(c, ENTRY);
  assert.match(html, /<img src="assets\/cards\/guard\.svg" alt="A guard standing at a gate"/);
  assert.match(html, /class="s6-card2 cc-sea"/);
  assert.match(html, /What it means/);
  assert.match(html, /In a sentence/);
  assert.match(html, /Remember/);
  assert.doesNotMatch(html, /style=/, 'no inline style (the CSP)');
  const plain = V.cardHtml(Cards.cardOf('guard', ENTRY, { hasImage: true }), ENTRY);
  assert.match(plain, /<img src="assets\/images\/guard\.jpg"/);
  assert.doesNotMatch(plain, /Remember/, 'no tip: no Remember');
  assert.doesNotMatch(V.cardHtml(Cards.cardOf('guard', { ...ENTRY, image: '' }), { ...ENTRY, image: '' }), /<img/);
});
test('D44: a file is validated: wrong word, wrong version, a bad colour, a path that is not ours, tags, control characters and too many words', () => {
  const bad = fixture('card-bad.json');
  assert.equal(Cards.normaliseCard(bad, 'guard').colour, '', 'the word does not match the file name?');
  const b2 = Cards.normaliseCard({ ...bad, word: 'guard' }, 'guard');
  assert.equal(b2.colour, '', 'orange is not one of the six');
  assert.equal(b2.pic, '', 'a path outside assets/cards is dropped');
  assert.equal(b2.say, '', 'a number is not a sentence');
  assert.equal(b2.tip, '');
  assert.equal(b2.alt, 'x y', 'control characters go');
  assert.ok(!/[<>]/.test(b2.means));
  assert.ok(b2.means.split(' ').length <= 16, b2.means);
  assert.equal(Cards.normaliseCard({ ...bad, word: 'guard', v: 2 }, 'guard'), null);
  assert.equal(Cards.normaliseCard({ ...bad, word: 'other' }, 'guard'), null);
  assert.equal(Cards.normaliseCard(null, 'guard'), null);
  assert.equal(Cards.normaliseCard([], 'guard'), null);
  assert.equal(Cards.normaliseCard('{}', 'guard'), null);
  assert.equal(Cards.normaliseCard({ v: 1, word: 'guard' }, "guard's"), null, 'a word that cannot have a file');
  const c = Cards.cardOf('guard', ENTRY, { raw: { ...bad, word: 'guard' }, hasImage: true });
  assert.equal(c.picKind, 'jpg', 'a refused picture falls back to the jpg');
  assert.equal(c.colour, Cards.derivedColour('guard'));
  assert.equal(c.say, 'The guard locked the door.', 'a bad sentence falls back to the curriculum one');
  for (const [k, cap] of Object.entries({ means: 16, say: 14, tip: 12, alt: 10 })) {
    const long = Array.from({ length: 40 }, (_, i) => 'w' + i).join(' ');
    const n = Cards.normaliseCard({ v: 1, word: 'guard', [k]: long }, 'guard')[k];
    assert.ok(n.split(' ').length <= cap && n.length <= Cards.CAPS[k].chars, k);
  }
  assert.equal(Cards.cleanText('a  b\n c', { words: 5, chars: 50 }), 'a b c');
  assert.equal(Cards.cleanText('x'.repeat(300), { words: 5, chars: 50 }).length, 50);
});
test('D44: the card never shows a sentence that holds a word whose test is due (the study cards\' guard)', () => {
  const hidden = new Set(['guard', 'night']);
  const raw = fixture('card-guard.json');
  const c = Cards.cardOf('light', { word: 'light', chunks: ['light'], meaning: { definition: 'Not dark.', example: 'The light was bright.' } }, { raw: { ...raw, word: 'light', say: 'A guard held the light.', tip: 'Night has the same ending.' }, hidden });
  assert.equal(c.say, 'The light was bright.', 'the file\'s sentence is out; the curriculum one holds no hidden word');
  assert.equal(c.tip, '', 'a tip that names a hidden word is out too');
  const both = Cards.cardOf('light', { word: 'light', chunks: ['light'], meaning: { definition: 'Not dark.', example: 'A guard held the light.' } }, { raw: { ...raw, word: 'light', say: 'A guard held the light.' }, hidden });
  assert.equal(both.say, '');
  assert.doesNotMatch(V.cardHtml(both, { word: 'light', chunks: ['light'] }), /In a sentence/);
  const ing = Cards.cardOf('light', { word: 'light', meaning: { definition: 'x', example: 'He was guarding it.' } }, { hidden });
  assert.equal(ing.say, '', 'an ending counts, as on the study cards');
  assert.match(src('site/js/sbs-views.js'), /const hidden = St\.hiddenWords\(S\.readWords\(\), day\)/);
});
test('D44: files are fetched once, lazily; a 404, a failure or bad JSON means no file (never an error)', async () => {
  Cards.forgetCards();
  const asked = [];
  const files = { 'data/cards/guard.json': fixture('card-guard.json'), 'data/cards/junk.json': '<html>', 'data/cards/wrongword.json': { v: 1, word: 'other', means: 'x' } };
  const get = async (url) => { asked.push(url); if (url in files) return files[url]; throw new Error('none'); }; // 'none' = a 404
  await Cards.loadCards(['Guard', 'junk', 'wrongword', 'missing', 'guard', "it's", 'a-b', ''], get);
  assert.deepEqual(asked.sort(), ['data/cards/guard.json', 'data/cards/junk.json', 'data/cards/missing.json', 'data/cards/wrongword.json'], 'each once, and a word that cannot have a file is never asked for');
  assert.equal(Cards.keptCard('guard').colour, 'sea');
  assert.equal(Cards.keptCard('junk'), null);
  assert.equal(Cards.keptCard('wrongword'), null);
  assert.equal(Cards.keptCard('missing'), null);
  assert.equal(Cards.cardOf('guard', ENTRY).colour, 'sea', 'cardOf reads the kept file');
  assert.equal(Cards.cardOf('missing', { word: 'missing', meaning: { definition: 'gone', example: '' } }).fromFile, false);
  await Cards.loadCards(['guard', 'junk', 'missing'], get);
  assert.equal(asked.length, 4, 'a word already looked for is not asked again');
  await assert.doesNotReject(Cards.loadCards(null, get));
  await assert.doesNotReject(Cards.loadCards(['zzz'], () => { throw new Error('sync'); }));
  Cards.forgetCards();
  Cards.rememberCard('guard', fixture('card-guard.json'));
  assert.equal(Cards.keptCard('guard').pic, 'guard.svg');
  Cards.forgetCards();
});
test('D44: Hear reads the card: the word, what it means, the sentence, the tip', () => {
  const c = Cards.cardOf('guard', ENTRY, { raw: fixture('card-guard.json') });
  assert.equal(Cards.cardLines(c), 'guard. What it means: A person who keeps a place or someone safe. In a sentence: The guard stood at the gate all night. Remember: Guard has a silent u after the g.');
  assert.equal(Cards.cardLines({ word: 'a', means: '', say: '', tip: '' }), 'a.');
});
test('D44: the screens: Learn the meaning, then the match with a Peek; CSS tokens in garden and night; the worker caches cards at run time, not in the shell', () => {
  const v = src('site/js/sbs-views.js');
  assert.match(v, /screen = learnScreen\(main,/);
  assert.match(v, /screen = thenGame\(main, \{ items, cards, ms, onDone/);
  assert.match(v, /data-peekbtn data-fold="peek" aria-label=/);
  assert.match(v, /ms: Math\.max\(o\.ms \|\| 0, 5000\)/);
  assert.match(v, /peeks, clean: wrong === 0 && peeks === 0/);
  for (const f of ['garden', 'night']) {
    const css = src('site/css/styles/' + f + '.css');
    for (const c of Cards.COLOURS) for (const t of ['', '-fg', '-soft']) assert.match(css, new RegExp('--card-' + c + t + ': #[0-9A-Fa-f]{6};'), f + ' ' + c + t);
  }
  const sbs = src('site/css/sbs.css');
  for (const c of Cards.COLOURS) assert.match(sbs, new RegExp('\\.cc-' + c + ' \\{ --cc: var\\(--card-' + c + '\\)'));
  assert.doesNotMatch(sbs.slice(sbs.indexOf('SB10 (D44)')), /#[0-9A-Fa-f]{3,6}\b/, 'tokens only: no colour is written in the card CSS');
  const sw = src('site/sw.js');
  const shell = /const SHELL = \[([\s\S]*?)\];/.exec(sw)[1];
  assert.match(shell, /'js\/cards-doc\.js'/);
  assert.match(shell, /'js\/owed-doc\.js'/);
  assert.doesNotMatch(shell, /data\/cards|assets\/cards/, 'the cards are not precached');
  assert.match(sw, /Everything else: cache first, then network \(and keep a copy\)/);
  assert.match(sw, /if \(res\.ok && res\.type === 'basic'/, 'a 404 is never kept');
  for (const [k, text] of Object.entries(V.STEP_TEXT)) assert.ok(words8(text), k);
});

// ---- D45: the grown-up lines --------------------------------------------------------------------------------------------------
test('D45: "Ada learnt the meanings." / "Ada is learning the meanings." from the match tries only; no claim, no score', () => {
  const { d, g } = group('2026-11-15', 5);
  assert.equal(SR.meaningsLine(d, g, 'Ada'), '');
  const q = (x, w, o) => W.addTry(x, { id: 'q' + (nn += 1), word: w, day: '2026-11-16', group: g.id, kind: 'p', tries: 0, peeks: 0, clean: true, source: 'm', j: 'q', ss: 'abc123', now: 1000 + nn, ...o });
  let x = q(q(d, 'one', {}), 'two', {});
  assert.equal(SR.meaningsLine(x, g, 'Ada'), 'Ada learnt the meanings.');
  x = q(x, 'two', { tries: 1, clean: false });
  assert.equal(SR.meaningsLine(x, g, 'Ada'), 'Ada is learning the meanings.');
  x = q(x, 'two', {});
  assert.equal(SR.meaningsLine(x, g, 'Ada'), 'Ada learnt the meanings.', 'the latest go for each word stands');
  assert.equal(SR.meaningsLine(q(d, 'one', { peeks: 1, clean: false }), g, 'Ada'), 'Ada is learning the meanings.');
  assert.equal(SR.meaningsLine(x, g, ''), 'They learnt the meanings.');
  assert.equal(SR.meaningsLine(q(d, 'one', { tries: 2, clean: false }), g, ''), 'They are learning the meanings.');
  const ordinary = W.addTry(d, { id: 'z1', word: 'one', day: '2026-11-16', group: g.id, kind: 'p', tries: 0, peeks: 0, clean: true, source: 'g', now: 5 });
  assert.equal(SR.meaningsLine(ordinary, g, 'Ada'), '', 'a ladder try is not the meaning game');
  for (const s of [SR.meaningsLine(x, g, 'Ada'), SR.meaningsLine(q(d, 'one', { tries: 1, clean: false }), g, 'Ada')]) assert.doesNotMatch(s, /\d|%|score|weak|struggl|behind|good|bad|improv/i, s);
  const m = GD.sbsWeek(x, g, '2026-11-17', { name: 'Ada' });
  assert.equal(m.meanings, 'Ada learnt the meanings.');
  assert.ok(GD.sbsPrintLines(m, { name: 'Ada', test: 'Friday' }).includes('Ada learnt the meanings.'));
  assert.equal(GD.sbsWeek(d, g, '2026-11-17', { name: 'Ada' }).meanings, '');
  assert.match(src('site/js/grownups-views.js'), /data-meaningsline/);
});

// ---- FIX-1 ------------------------------------------------------------------------------------------------------------------
const tapRoot = (parts) => ({ contains: (x) => parts.includes(x) || x === tapRoot, querySelector: () => ({}), querySelectorAll: (sel) => parts.filter((p) => p.sel === sel) });
test('D41 FIX-1: the tap target is a tile, else a choice, else the typing board, else Next; never a disabled button or a text field', () => {
  const tileOff = { ...fakeEl('button', { disabled: true }), sel: '.ltile[data-tile]' };
  const tile = { ...fakeEl('button'), sel: '.ltile[data-tile]' };
  const opt = { ...fakeEl('button'), sel: '[data-opt]' };
  const next = { ...fakeEl('button'), sel: '[data-next]' };
  assert.equal(TK.tapTarget(tapRoot([tileOff, tile, opt, next])), tile, 'the first free tile');
  assert.equal(TK.tapTarget(tapRoot([tileOff, opt, next])), opt, 'a choice (Match)');
  assert.equal(TK.tapTarget(tapRoot([next])), next, 'Next (Learn, Meet, a card)');
  assert.equal(TK.tapTarget(tapRoot([tileOff])), null);
  assert.equal(TK.tapTarget(null), null);
  const d = page();
  const r = tapRoot([tile, next]);
  assert.equal(TK.focusTap(r, { doc: d }), true);
  assert.equal(d.activeElement, tile);
  assert.deepEqual(tile.lastOpts, { preventScroll: true });
  assert.equal(tile.attrs['aria-describedby'], 'sbs-h1 sbs-line', 'the heading and the instruction are read with the button');
  assert.equal(TK.focusTap(r, { doc: page(next) }), false, 'a live control of the screen keeps focus unless forced');
  const d2 = page(next);
  assert.equal(TK.focusTap(tapRoot([tile, next, ...[]]), { doc: d2, force: true }), true);
  assert.equal(d2.activeElement, tile, 'forced (after a Peek or a Hear)');
  const field = { ...fakeEl('input'), sel: '[data-next]' };
  assert.equal(TK.focusTap(tapRoot([field]), { doc: page() }), false, 'never a text field');
  assert.equal(TK.focusTap(tapRoot([tile]), { doc: page(fakeEl('textarea')), force: true }), false, 'never takes focus from a text field');
});
test('D41 FIX-1: keepFocus moves on when the focused tile went disabled, and leaves a sheet or a live control alone', () => {
  const tile = { ...fakeEl('button'), sel: '.ltile[data-tile]' };
  const used = fakeEl('button', { disabled: true });
  const r = tapRoot([tile, used]);
  assert.equal(TK.keepFocus(r, page(used)), true);
  assert.equal(TK.keepFocus(r, page(fakeEl('button'))), false, 'focus on something outside the screen (a sheet) is never taken');
  assert.equal(TK.keepFocus(r, page(tile)), false);
  assert.equal(TK.keepFocus(r, page()), true, 'focus on the body');
});
test('D41 FIX-1: Space and Enter on a page with no control focused are Next (opt-in); on a button they are the browser\'s', () => {
  assert.equal(TK.intentOf({ key: ' ' }), null, 'off unless asked for');
  assert.deepEqual(TK.intentOf({ key: ' ' }, undefined, { space: true }), { kind: 'space' });
  assert.equal(TK.intentOf({ key: ' ', target: { tagName: 'BUTTON' } }, undefined, { space: true }), null);
  let n = 0;
  const e = { key: ' ', preventDefault() { n += 100; } };
  assert.equal(TK.handleKey(e, { onSpace: () => { n += 1; } }), true);
  assert.equal(n, 101);
  assert.equal(TK.handleKey({ key: ' ' }, { onCheck() {} }), false, 'a screen without onSpace ignores Space');
  const v = src('site/js/sbs-views.js');
  assert.match(v, /mountTileKeys\(\{ onCheck: \(\) => pressCheck\(root, '\[data-next\]'\), onSpace: \(\) => pressCheck\(root, '\[data-next\]'\) \}\)/, 'Learn: Enter or Space is Next');
});
test('D41 FIX-1: the ?keys=1 box is on only when the address asks, and says tag.class and the last key', async () => {
  const K2 = await import('../site/js/keys-debug.js');
  assert.equal(K2.keysOn({ search: '?keys=1' }), true);
  assert.equal(K2.keysOn({ search: '?a=1&keys=1' }), true);
  assert.equal(K2.keysOn({ search: '' }), false);
  assert.equal(K2.keysOn({ search: '?keys=10' }), false);
  assert.equal(K2.describeEl({ tagName: 'BUTTON', className: 'ltile is-x' }), 'button.ltile');
  assert.equal(K2.describeEl(null), 'none');
  assert.equal(K2.mountKeysDebug({ createElement() { throw new Error('no'); } }, { search: '' }), false, 'off: nothing is made');
  assert.doesNotMatch(src('site/js/keys-debug.js'), /style\s*=|innerHTML/);
});
test('D44 FIX-1: a long curriculum meaning shows its first sentence; the picture must be the word\'s own svg; a network failure is tried once more', async () => {
  const long = 'A person who looks after a place and keeps it safe for the people living there every day of the year. They also check the doors. Then they go home.';
  const c = Cards.cardOf('guard', { word: 'guard', meaning: { definition: long, example: '' } }, { raw: null });
  assert.equal(c.means, 'A person who looks after a place and keeps it safe for the people living there every day of the year.', 'over 16 words: the first sentence, whole');
  const noStop = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen';
  assert.equal(Cards.cardOf('guard', { word: 'guard', meaning: { definition: noStop, example: '' } }, { raw: null }).means, noStop, 'no full stop: nothing is cut');
  assert.equal(Cards.cardOf('guard', { word: 'guard', meaning: { definition: 'Short one.', example: '' } }, { raw: null }).means, 'Short one.');
  assert.equal(Cards.normaliseCard({ v: 1, word: 'guard', pic: 'island.svg' }, 'guard').pic, '', 'another word\'s picture is no picture');
  assert.equal(Cards.normaliseCard({ v: 1, word: 'guard', pic: 'guard.svg' }, 'guard').pic, 'guard.svg');
  Cards.forgetCards();
  let calls = 0;
  const flaky = async () => { calls += 1; throw new TypeError('offline'); };
  await Cards.loadCards(['guard'], flaky);
  assert.equal(calls, 1);
  assert.equal(Cards.keptCard('guard'), null);
  await Cards.loadCards(['guard'], async () => { calls += 1; return fixture('card-guard.json'); });
  assert.equal(calls, 2, 'asked again on the next show');
  assert.equal(Cards.keptCard('guard').colour, 'sea');
  Cards.forgetCards();
  await Cards.loadCards(['gone'], async () => { calls += 1; throw new Error('none'); });
  await Cards.loadCards(['gone'], async () => { calls += 1; throw new Error('none'); });
  assert.equal(calls, 3, 'a 404 is kept as none and not asked again');
  Cards.forgetCards();
  await Cards.loadCards(['again'], flaky); await Cards.loadCards(['again'], flaky); await Cards.loadCards(['again'], flaky);
  assert.equal(calls, 5, 'one retry, then none for the rest of the session');
  Cards.forgetCards();
  assert.match(src('site/js/sbs-views.js'), /if \(res\.status === 404\) throw new Error\('none'\)/);
});
test('D43 FIX-1: the end-of-sitting game takes the carried words in; the newest keep their place at the cap; a sitting with none of its own plays nothing', () => {
  const base = SD.newSitting({ gid: 'g1', stone: 'hello', ss: 'abc123', startedAt: 0, year: 4, day: MON });
  const sit = (words) => ({ ...base, begun: true, final: true, lastClean: true, done: words.map((word) => ({ word })) });
  const ctx = (carried) => ({ words: [], facts: () => ({ best: 0 }), entries: () => ({}), resume: () => 0, setAside: () => false, carried });
  assert.deepEqual(SD.nextItem(sit(['c']), ctx(['a', 'b']), 10).words, ['a', 'b', 'c'].slice(-3), 'one word of its own and two carried');
  assert.deepEqual(SD.nextItem(sit(['c', 'd', 'e']), ctx(['a', 'b']), 10).words, ['c', 'd', 'e'], 'the sitting\'s own newest words win');
  assert.deepEqual(SD.nextItem(sit(['d', 'e']), ctx(['a', 'b']), 10).words, ['b', 'd', 'e']);
  assert.notEqual(SD.nextItem(sit(['c']), ctx([]), 10).kind, 'then', 'one word and nothing carried: no game');
  assert.notEqual(SD.nextItem(sit([]), ctx(['a', 'b']), 10).kind, 'then', 'nothing done in this sitting: nothing is played');
});
