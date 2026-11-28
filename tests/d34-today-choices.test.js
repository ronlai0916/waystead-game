// SB8 D34: where Today's main button was "Play Wordbright", it asks "What would you like to do?" with two choices; "Come back tomorrow" says a quiet goodbye for the rest of that day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as W from '../site/js/words-doc.js';
import * as St from '../site/js/study-doc.js';
import * as CV from '../site/js/child-views.js';

const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const WORDS = ['one', 'two', 'three', 'four'];
const mk = (start, n) => { const d = W.createGroup(W.emptyDoc(), { id: 'g', name: 'Class 4 spellings', test: W.addDays(start, n), words: WORDS, today: start, now: 1 }).doc; return { d, g: W.groupById(d, 'g') }; };
const words = (s) => s.trim().split(/\s+/).length;
const G = mk('2026-11-15', 5).g;
const done = (sbs, score) => CV.todayText({ g: G, st: { status: 'done', steps: [], waiting: 0 }, day: '2026-11-17', jobs: [], sbs, score });
const ready = (sbs, day = '2026-11-18') => CV.todayText({ g: G, st: { status: 'ready', steps: [], waiting: 0 }, day, jobs: [], sbs });

test('D34: done, done with every test word right, and ready each give the question and the two choices', () => {
  for (const t of [done(false, null), done(false, { right: 4, of: 4 }), ready(false)]) {
    assert.equal(t.ask, 'What would you like to do?');
    assert.deepEqual(t.choices, ['Come back tomorrow', 'Play Wordbright']);
    assert.equal(t.bye, 'Well done! See you tomorrow.');
    assert.equal(t.to, 'wordbright');
  }
  assert.match(ready(false).sub, /Your test is on /);
  assert.equal(ready(false, '2026-11-19').sub, 'Every job this week is done. Your test is tomorrow.');
  assert.equal(done(false, { right: 4, of: 4 }).sub, 'Test done: 4 of 4. Well done!');
});

test('D34: Step by step asks "What next?" and every line is 8 words or fewer', () => {
  for (const t of [done(true, null), done(true, { right: 4, of: 4 }), ready(true), ready(true, '2026-11-19')]) {
    assert.equal(t.ask, 'What next?');
    for (const s of [t.sub, t.ask, t.bye, ...t.choices]) assert.ok(words(s) <= 8, s);
  }
});

test('D34: the other cases are unchanged (no question, no choices)', () => {
  const miss = done(false, { right: 2, of: 4 });
  assert.equal(miss.big, 'Practise the 2 test words');
  assert.equal(miss.to, 'tricky');
  for (const st of [{ status: 'rest' }, { status: 'finished' }]) {
    const t = CV.todayText({ g: G, st: { ...st, steps: [], waiting: 0 }, day: '2026-11-17', jobs: [] });
    assert.equal(t.ask, undefined);
    assert.equal(t.choices, undefined);
    assert.equal(t.big, 'Pick words');
  }
  assert.equal(CV.todayText({ g: null }).ask, undefined);
  const { d, g } = mk('2026-11-15', 5);
  const st = St.studyState(d, g, '2026-11-15');
  assert.equal(CV.todayText({ g, st, day: '2026-11-15', jobs: CV.todayJobs(d, g, '2026-11-15', st) }).choices, undefined);
});

test('D34: the goodbye is per player and per day; a new day shows the choices again; storage failing is quiet', () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), m }; };
  const s = mem();
  assert.equal(CV.byeKey('p1'), 'sb.bye:p1');
  assert.equal(CV.byeSeen(s, 'p1', '2026-11-17'), false);
  assert.equal(CV.byeSet(s, 'p1', '2026-11-17'), true);
  assert.equal(CV.byeSeen(s, 'p1', '2026-11-17'), true);
  assert.equal(CV.byeSeen(s, 'p2', '2026-11-17'), false, 'another player');
  assert.equal(CV.byeSeen(s, 'p1', '2026-11-18'), false, 'the next day');
  const bad = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.equal(CV.byeSeen(bad, 'p1', '2026-11-17'), false);
  assert.equal(CV.byeSet(bad, 'p1', '2026-11-17'), false);
  assert.equal(CV.byeSeen(null, 'p1', '2026-11-17'), false);
});

test('D34: the markup is real buttons and links, no inline style, Hear reads the question and both choices, then the goodbye', () => {
  const js = src('site/js/child-views.js');
  assert.match(js, /<button type="button" class="btn btn--ghost btn--hero today__choice" data-bye-choice>/);
  assert.match(js, /<a class="btn btn--primary btn--hero today__choice" href=[^>]*data-wordbright>/);
  assert.match(js, /role="group" aria-labelledby="today-ask"/);
  assert.match(js, /role="status" tabindex="-1" data-bye/);
  assert.match(js, /choices\[0\] \+ ', or ' \+ choices\[1\]|t\.choices\[0\] \+ ', or '/);
  assert.doesNotMatch(js.slice(js.indexOf('const choicesHtml'), js.indexOf('const mainHtml')), /style="/);
  assert.match(src('site/css/child.css'), /\.today__choice \{[^}]*min-height: 72px/);
  assert.match(src('shared/account/forget.js'), /'sb\.bye'/);
});
