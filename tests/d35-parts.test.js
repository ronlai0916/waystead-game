// SB9 (D35-D40): Step by step, the parts first. A word with 2+ valid chunks goes Meet, Copy, Parts, the chunk steps, then the letter ladder.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/js/ladder-doc.js';
import * as W from '../site/js/words-doc.js';
import * as R from '../site/js/rows-doc.js';
import * as Runs from '../site/js/runs-doc.js';
import * as SD from '../site/js/session-doc.js';
import * as SR from '../site/js/sbs-report-doc.js';
import * as T from '../site/js/tiles-doc.js';
import * as TR from '../site/js/tray.js';

const { CODE, rungsFor, gapsAt, partsSpec, afterTry, newWordRun, startCode } = L;
const VIO = { word: 'violence', chunks: ['vio', 'len', 'ce'] };
const BEC = { word: 'because', chunks: ['be', 'c', 'au', 'se'] };
const ONE = { word: 'night', chunks: ['night'] };
const SPLIT = { word: 'violence', chunks: ['vio', 'len'] }; // the chunks do not join to the word
const ALL = CODE.ALL;
const P = 1.01;
const picture = (e, code) => { const g = gapsAt(e, code, { day: '2026-11-29' }); return [...e.word].map((ch, i) => (g.includes(i) ? 'x' : ch)).join(''); };

test('rungsFor: violence is exactly 19 steps (D35)', () => {
  const r = rungsFor(VIO);
  assert.deepEqual(r, [0, 1, 1.01, 1.02, 1.03, 1.04, 1.05, 1.06, 1.07, 1.08, 1.09, 2, 3, 4, 5, 6, 7, 8, 31]);
  assert.equal(r.length, 19);
  assert.deepEqual([...r].sort((a, b) => a - b), r, 'codes are numerically ordered');
  assert.equal(new Set(r).size, r.length);
});

test('rungsFor: because (be-c-au-se) has a step per letter, in part order', () => {
  const r = rungsFor(BEC);
  assert.deepEqual(r, [0, 1, 1.01, 1.02, 1.03, 1.04, 1.05, 1.06, 1.07, 1.08, 2, 3, 4, 5, 6, 7, 31]);
  assert.deepEqual(r.slice(3, 10).map((c) => picture(BEC, c)), ['xecause', 'xxcause', 'bexause', 'becxuse', 'becxxse', 'becauxe', 'becauxx']);
});

test('rungsFor: a one-chunk word, and a word whose chunks do not join, keep today\'s list exactly', () => {
  assert.deepEqual(rungsFor(ONE), [0, 1, 2, 3, 4, 5, ALL]);
  assert.deepEqual(rungsFor(SPLIT), L.letterRungs(SPLIT));
  assert.deepEqual(rungsFor(SPLIT), [0, 1, 2, 3, 4, 5, 6, 7, 8, ALL]);
  assert.deepEqual(rungsFor({ word: 'cat' }), [0, 1, 2, 3, ALL], 'no chunks at all');
  assert.deepEqual(rungsFor({ word: 'cat', chunks: ['cat'] }), [0, 1, 2, 3, ALL]);
  assert.deepEqual(rungsFor({ word: 'cat', chunks: ['ca', '', 't'] }), [0, 1, 2, 3, ALL], 'an empty chunk is not valid');
  assert.deepEqual(L.partsOf(SPLIT), []);
  assert.equal(partsSpec(ONE, 'd'), null);
  assert.equal(partsSpec(SPLIT, 'd'), null);
});

test('gapsAt: each chunk step of violence is xiolence ... violenxx (D37)', () => {
  const want = ['xiolence', 'xxolence', 'xxxlence', 'vioxence', 'vioxxnce', 'vioxxxce', 'violenxe', 'violenxx'];
  rungsFor(VIO).slice(3, 11).forEach((c, i) => assert.equal(picture(VIO, c), want[i], 'step ' + (i + 1)));
  assert.deepEqual(gapsAt(VIO, P), [], 'Parts has no letter gaps (it has partsSpec)');
  assert.deepEqual(gapsAt(VIO, 1.5), [], 'a step the word does not have has no gaps');
  // the letter rungs are unchanged: rung 2 hides one letter
  assert.equal(gapsAt(VIO, 2, { day: 'd' }).length, 1);
  assert.equal(gapsAt(VIO, 8, { day: 'd' }).length, 7);
});

test('gapsAt: apostrophes and capitals stay shown and add no step of their own', () => {
  const e = { word: "don't", chunks: ['don', "'t"] };
  const steps = L.chunkSteps(e);
  assert.deepEqual(steps, [[0], [0, 1], [0, 1, 2], [4]]);
  assert.equal(new Set(steps.map((s) => s.join())).size, steps.length, 'no step repeated');
  const m = { word: 'Monday', chunks: ['Mon', 'day'] };
  assert.deepEqual(L.chunkSteps(m)[0], [1], 'the capital M is never a gap');
});

test('traySpec: a chunk step is a letter tray with the low rule; Parts has none', () => {
  const spec = L.traySpec(VIO, 1.02, { day: '2026-11-29' });
  assert.deepEqual(spec.gaps, [0]);
  assert.equal(spec.tiles.length, 1 + 2, 'one gap tile plus 2 extra (the low rule)');
  assert.equal(spec.glowAfter, 1);
  assert.equal(spec.model, false);
  assert.equal(L.traySpec(VIO, 1.09, { day: '2026-11-29' }).gaps.length, 2);
  assert.equal(L.traySpec(VIO, P, { day: 'd' }), null);
});

test('partsSpec: every part once plus one wrong part that is not a part; the same on the same day; never in word order', () => {
  for (const e of [VIO, BEC, { word: 'beautiful', chunks: ['beau', 'ti', 'ful'] }, { word: 'necessary', chunks: ['nec', 'es', 'sa', 'ry'] }]) {
    for (const day of ['2026-11-29', '2026-11-30', '2026-12-01', '2027-01-05']) {
      const s = partsSpec(e, day);
      const texts = s.tiles.map((t) => t.ch);
      assert.equal(texts.length, e.chunks.length + 1);
      assert.deepEqual([...texts].filter((t) => t !== s.decoy).sort(), [...e.chunks].sort(), 'every part once');
      assert.ok(!e.chunks.includes(s.decoy), 'the wrong part is not any part');
      assert.equal(texts.filter((t) => t === s.decoy).length, 1);
      assert.notEqual(texts.filter((t) => t !== s.decoy).join('|'), e.chunks.join('|'), 'not in word order');
      assert.deepEqual(partsSpec(e, day), s, 'deterministic');
      assert.equal(s.parts.join(''), e.word);
      assert.deepEqual(s.gaps, e.chunks.map((_, i) => i));
      assert.deepEqual(s.letters.map((l) => l.ch), e.chunks);
      assert.equal(s.tiles.length, new Set(s.tiles.map((t) => t.id)).size);
    }
  }
  const days = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((d) => partsSpec(BEC, d).tiles.map((t) => t.ch).join('|')));
  assert.ok(days.size > 1, 'another day can order the tiles another way');
});

test('decoyPart: the longest part with its first vowel changed; no vowel: the part and a letter', () => {
  assert.equal(L.decoyPart(['vio', 'len', 'ce']), 'voo');
  assert.equal(L.decoyPart(['be', 'c', 'au', 'se']), 'bi');
  assert.equal(L.decoyPart(['nth', 'my']), 'nthx');
  assert.equal(L.decoyPart(['Mon', 'day']), 'Mun');
  assert.ok(!['voo'].includes('vio'));
  // never a real part, even when the first swap is one
  const parts = ['ba', 'be'];
  assert.ok(!parts.includes(L.decoyPart(parts)));
});

test('a Parts tray works with tiles-doc: a wrong part is a slip, the right order is right', () => {
  const s = partsSpec(VIO, '2026-11-29');
  const id = (ch) => s.tiles.find((t) => t.ch === ch).id;
  let st = T.newTray(s);
  for (const ch of ['len', 'vio', s.decoy]) st = T.put(st, id(ch));
  assert.ok(T.full(st));
  const bad = T.check(st);
  assert.equal(bad.right, false);
  assert.deepEqual(bad.wrongGaps, [0, 1, 2]);
  st = T.newTray(s);
  for (const ch of ['vio', 'len', 'ce']) st = T.put(st, id(ch));
  assert.equal(T.check(st).right, true);
  st = T.newTray(s);
  st = T.put(st, id('vio'));
  st = T.put(st, id(s.decoy));
  st = T.put(st, id('ce'));
  const r = T.check(st);
  assert.deepEqual(r.wrongGaps, [1], 'only the wrong part in the middle box is a slip (the real last part is right)');
});

// ---- the state machine across the new steps ------------------------------------------------------------------------------
const cleanTry = { tries: 0, peeks: 0 };
const run0 = (code) => newWordRun(VIO, code);
const go = (run, t) => afterTry(run, { ...t, entry: VIO }, rungsFor(VIO));

test('afterTry: clean goes up Copy -> Parts -> every chunk step -> letter rung 1 -> ... -> the whole word; nothing skipped', () => {
  let run = run0(CODE.COPY);
  const seen = [run.code];
  for (let i = 0; i < 30 && !run.done; i += 1) {
    const r = go(run, cleanTry);
    run = r.run;
    if (!run.done) seen.push(run.code);
    else assert.equal(r.next, 'done');
  }
  assert.deepEqual(seen, rungsFor(VIO).slice(1, -1).concat([ALL]));
  assert.ok(run.done);
});

test('afterTry: a slip repeats once, a second slip steps back one step, across Copy, Parts, the chunk steps and letter rung 1', () => {
  // Parts: first go with one slip -> repeat the same step; a repeat that is not clean -> back to Copy
  let r = go(run0(P), { tries: 1, peeks: 0 });
  assert.equal(r.next, 'repeat');
  assert.equal(r.run.code, P);
  r = go(r.run, { tries: 1, peeks: 0 });
  assert.equal(r.next, 'back');
  assert.equal(r.run.code, CODE.COPY, 'back from Parts goes to Copy');
  // 2 slips on a first go go back at once
  r = go(run0(1.02), { tries: 2, peeks: 0 });
  assert.deepEqual([r.next, r.run.code], ['back', P], 'back from the first chunk step is Parts');
  r = go(run0(1.05), { tries: 2, peeks: 0 });
  assert.deepEqual([r.next, r.run.code], ['back', 1.04]);
  // letter rung 1 steps back into the last chunk step
  r = go(run0(2), { tries: 2, peeks: 0 });
  assert.deepEqual([r.next, r.run.code], ['back', 1.09]);
  // Copy not clean: Copy again
  r = go(run0(CODE.COPY), { tries: 3, peeks: 0 });
  assert.deepEqual([r.next, r.run.code], ['repeat', CODE.COPY]);
  // a Peek alone repeats quietly
  r = go(run0(1.03), { tries: 0, peeks: 1 });
  assert.deepEqual([r.next, r.line], ['repeat', '']);
});

test('afterTry: a word with one chunk behaves as before (Copy -> rung 1 -> ...)', () => {
  const rungs = rungsFor(ONE);
  const r = afterTry(newWordRun(ONE, CODE.COPY), { ...cleanTry, entry: ONE }, rungs);
  assert.equal(r.run.code, 2);
});

test('startCode: a met word is warmed up one below its best on the LETTER ladder as before; resume brings it back at its exact step', () => {
  const f = (best) => ({ best, days: ['2026-11-20'], secure: false });
  assert.equal(startCode(f(4), VIO), 3);
  assert.equal(startCode(f(2), VIO), CODE.COPY);
  assert.equal(startCode(f(1), VIO), CODE.COPY);
  assert.equal(startCode({ best: 0, days: [] }, VIO), CODE.MEET);
  assert.equal(startCode(f(4), VIO, { inRow: true }), 3);
  assert.equal(startCode({ best: 0, days: [] }, VIO, { inRow: true }), CODE.COPY);
  assert.equal(startCode({ best: 1, days: ['x'] }, VIO, { resumeAt: 1.05 }), 1.05, 'resume at a chunk step');
  assert.equal(startCode({ best: 1, days: ['x'] }, VIO, { resumeAt: P }), P);
  assert.equal(startCode({ best: 1, days: ['x'] }, ONE, { resumeAt: 1.05 }), CODE.COPY, 'a step the word does not have is ignored');
});

// ---- saving (D38) ---------------------------------------------------------------------------------------------------
test('codes: toStored / codeOfTry / csOf round-trip every step, and an old try reads as before', () => {
  for (let cs = 1; cs <= 99; cs += 1) {
    const c = L.codeAt(cs);
    assert.equal(L.csOf(c), cs);
    assert.deepEqual(L.toStored(c), { r: 1, cs });
    assert.equal(L.codeOfTry(1, cs), c);
  }
  assert.equal(L.codeAt(2), 1.02);
  assert.deepEqual(L.toStored(5), { r: 5 });
  assert.deepEqual(L.toStored(ALL), { r: ALL });
  assert.equal(L.codeOfTry(1, undefined), 1);
  assert.equal(L.codeOfTry(1, 0), 1);
  assert.equal(L.codeOfTry(1, 100), 1);
  assert.equal(L.codeOfTry(1, 2.5), 1);
  assert.equal(L.codeOfTry(3, 4), 3, 'cs only means something on r 1');
});

test('triesOf: Parts and a chunk step are written as r 1 plus cs; letter rungs and Copy as before', () => {
  const sit = (code) => ({ stone: 'fix', ss: 'abc123', last: { kind: 'rung', word: 'violence', code, clean: true } });
  const t = (code) => SD.triesOf(sit(code), { tries: 0, peeks: 0 })[0];
  assert.deepEqual([t(P).r, t(P).cs], [1, 1]);
  assert.deepEqual([t(1.04).r, t(1.04).cs], [1, 4]);
  assert.deepEqual([t(CODE.COPY).r, 'cs' in t(CODE.COPY)], [1, false]);
  assert.deepEqual([t(2).r, 'cs' in t(2)], [2, false]);
  assert.deepEqual([t(ALL).r, 'cs' in t(ALL)], [ALL, false]);
  assert.equal(t(P).source, 'g');
});

const NOW = Date.parse('2026-11-29T10:00:00Z');
const base = () => W.createGroup(W.emptyDoc(), { id: 'g1', name: 'x', test: '2026-12-10', words: ['violence'], today: '2026-11-29', now: 1 }).doc;
const add = (d, i, extra) => W.addTry(d, { id: 'x' + i, word: 'violence', day: '2026-11-29', group: 'g1', kind: 'p', tries: 0, peeks: 0, clean: true, source: 'g', now: NOW + i * 1000, j: 'f', ss: 'abc123', ...extra });

test('addTry keeps cs only with r 1 and only 1..99', () => {
  let d = base();
  d = add(d, 1, { r: 1, cs: 3 });
  d = add(d, 2, { r: 1, cs: 0 });
  d = add(d, 3, { r: 1, cs: 100 });
  d = add(d, 4, { r: 2, cs: 3 });
  d = add(d, 5, { r: 1, cs: 1.5 });
  d = add(d, 6, { r: 1 });
  assert.deepEqual(d.results.map((r) => [r.r, r.cs]), [[1, 3], [1, undefined], [1, undefined], [2, undefined], [1, undefined], [1, undefined]]);
  assert.ok(d.results.every((r) => r.cs === undefined || Number.isInteger(r.cs)));
});

test('normalise keeps a good cs, drops a bad one, and leaves an old try exactly as it was', () => {
  let d = base();
  d = add(d, 1, { r: 1, cs: 9 });
  d = add(d, 2, { r: 1 });
  const old = JSON.stringify(d.results[1]);
  const dirty = JSON.parse(JSON.stringify(d));
  dirty.results.push({ ...dirty.results[1], id: 'bad1', cs: 150 }, { ...dirty.results[1], id: 'bad2', cs: 'x' }, { ...dirty.results[1], id: 'bad3', cs: 0 }, { ...dirty.results[1], id: 'bad4', cs: 2.5 }, { ...dirty.results[1], id: 'bad5', cs: null });
  const n = W.normalise(dirty);
  assert.equal(n.results.find((r) => r.id === 'x1').cs, 9);
  assert.equal(JSON.stringify(n.results.find((r) => r.id === 'x2')), old);
  for (const id of ['bad1', 'bad2', 'bad3', 'bad4', 'bad5']) assert.ok(!('cs' in n.results.find((r) => r.id === id)), id);
  assert.equal(n.results.length, dirty.results.length, 'no try is lost for a bad cs');
});

test('merge and trim keep cs', () => {
  let a = base();
  let b = base();
  a = add(a, 1, { r: 1, cs: 5 });
  b = add(b, 2, { r: 1, cs: 1 });
  const m = W.merge(a, b);
  assert.deepEqual(m.results.map((r) => r.cs).sort(), [1, 5]);
  assert.deepEqual(W.merge(m, a).results.map((r) => r.cs).sort(), [1, 5]);
  const t = W.trim(m, NOW + 60000);
  assert.deepEqual(t.results.map((r) => r.cs).sort(), [1, 5]);
  assert.deepEqual(W.normalise(JSON.parse(JSON.stringify(t))).results.map((r) => r.cs).sort(), [1, 5]);
});

test('best, secure, recall and folding see a Parts or chunk-step try as Copy (r 1)', () => {
  let d = base();
  d = add(d, 1, { r: 1, cs: 1 });
  d = add(d, 2, { r: 1, cs: 6 });
  const f = W.ladderFacts(d, 'violence', '2026-11-30');
  assert.equal(f.best, 1, 'never above Copy');
  assert.equal(f.secure, false);
  assert.deepEqual(f.allDays, []);
  assert.ok(f.days.includes('2026-11-29'));
  assert.ok(d.results.every((r) => !W.recall(r)), 'practice, never recall');
  assert.equal(f.resume.r, 1);
  assert.equal(f.resume.cs, 6);
  assert.equal(f.resume.clean, true);
  const folded = W.ladderFacts(add(base(), 1, { r: 1 }), 'violence', '2026-11-30');
  assert.equal(folded.best, f.best);
  assert.ok(!('cs' in folded.resume), 'an old try has no cs');
});

// ---- resume ---------------------------------------------------------------------------------------------------------
test('resumeCode: a clean Parts try brings the word back at the first chunk step; a slip brings it back at the same step', () => {
  assert.equal(R.resumeCode(1, true, VIO, 1), 1.02);
  assert.equal(R.resumeCode(1, true, VIO, 5), 1.06);
  assert.equal(R.resumeCode(1, false, VIO, 5), 1.05);
  assert.equal(R.resumeCode(1, true, VIO, 9), 2, 'the last chunk step leads to letter rung 1');
  assert.equal(R.resumeCode(1, true, VIO, 0), P, 'a clean Copy now leads to Parts');
  assert.equal(R.resumeCode(1, true, VIO), P);
  assert.equal(R.resumeCode(1, false, VIO), CODE.COPY);
  assert.equal(R.resumeCode(3, true, VIO), 4, 'a letter rung: as before');
  assert.equal(R.resumeCode(ALL, true, VIO), 0);
  assert.equal(R.resumeCode(1, true, ONE, 5), 2, 'a word with no steps ignores cs');
  assert.equal(R.resumeCode(1, true, ONE), 2, 'one-chunk word: unchanged');
  assert.equal(R.resumeCode(1, true, VIO, 40), P, 'a cs this word has no step for reads as Copy');
});

test('resumeOf: a word comes back at its exact chunk step (clean, slipped, and after a step-back)', () => {
  let d = base();
  d = add(d, 1, { r: 1, cs: 1 });
  d = add(d, 2, { r: 1, cs: 2 });
  d = add(d, 3, { r: 1, cs: 3 });
  assert.equal(Runs.resumeOf(d.results, 'g1', 'violence', VIO, { stone: 'fix' }), 1.04, 'three clean: on to the fourth step');
  let s = base();
  s = add(s, 1, { r: 1 });
  s = add(s, 2, { r: 1, cs: 1 });
  s = add(s, 3, { r: 1, cs: 2, tries: 1, clean: false });
  assert.equal(Runs.resumeOf(s.results, 'g1', 'violence', VIO, { stone: 'fix' }), 1.02, 'a slip: the same step again');
  s = add(s, 4, { r: 1, cs: 2, tries: 1, clean: false });
  assert.equal(Runs.resumeOf(s.results, 'g1', 'violence', VIO, { stone: 'fix' }), P, 'a second slip: back to Parts');
  const e = Runs.wordRuns(s.results, 'g1', 'violence', VIO);
  assert.equal(e.length, 1);
  assert.equal(e[0].run.backs, 1);
  // a run that BEGAN at a chunk step (resumed in a new sitting) is rebuilt from there
  let n = base();
  n = add(n, 1, { r: 1, cs: 4, ss: 'zzz999' });
  n = add(n, 2, { r: 1, cs: 4, ss: 'zzz999', tries: 1, clean: false });
  n = add(n, 3, { r: 1, cs: 4, ss: 'zzz999', tries: 1, clean: false });
  assert.equal(Runs.resumeOf(n.results, 'g1', 'violence', VIO, { stone: 'fix' }), 1.03);
  // a word whose chunk steps are all done and a clean letter rung 1 moves on
  let l = base();
  for (let cs = 1; cs <= 9; cs += 1) l = add(l, cs, { r: 1, cs });
  assert.equal(Runs.resumeOf(l.results, 'g1', 'violence', VIO, { stone: 'fix' }), 2);
});

test('the runner\'s resume from ladderFacts (no replay) is the same step', () => {
  let d = base();
  d = add(d, 1, { r: 1, cs: 1 });
  d = add(d, 2, { r: 1, cs: 7, tries: 2, clean: false });
  const f = W.ladderFacts(d, 'violence', '2026-11-29');
  assert.equal(R.resumeCode(f.resume.r, f.resume.clean, VIO, f.resume.cs), 1.07);
  const ctx = { words: ['violence'], facts: () => f, entries: () => VIO };
  const item = SD.nextItem(SD.newSitting({ gid: 'g1', stone: 'fix', ss: 'abc123', startedAt: NOW, year: 5, day: '2026-11-29' }), ctx, NOW);
  assert.equal(item.kind, 'firstThen');
  const s = SD.afterItem(SD.newSitting({ gid: 'g1', stone: 'fix', ss: 'abc123', startedAt: NOW, year: 5, day: '2026-11-29' }), { item }, NOW, ctx);
  const next = SD.nextItem(s, ctx, NOW);
  assert.deepEqual([next.kind, next.word, next.code], ['rung', 'violence', 1.07]);
});

test('a stuck run at a chunk step is counted even when only the word is known (the grown-up\'s check)', () => {
  let d = base();
  d = add(d, 1, { r: 1, cs: 3, tries: 2, clean: false });
  d = add(d, 2, { r: 1, cs: 2, tries: 2, clean: false });
  d = add(d, 3, { r: 1, cs: 1, tries: 2, clean: false });
  assert.equal(Runs.wordRuns(d.results, 'g1', 'violence', 'violence')[0].run.backs, 3);
  assert.equal(Runs.wordRuns(d.results, 'g1', 'violence', VIO)[0].run.backs, 3);
  assert.equal(Runs.wordRuns(d.results, 'g1', 'violence')[0].info.stuck, true);
});

// ---- rows and the rest -------------------------------------------------------------------------------------------------
test('rows stay on the letter ladder: no Parts, no chunk steps, a step-back stops at Copy', () => {
  const rungs = L.letterRungs(VIO);
  assert.deepEqual(rungs, [0, 1, 2, 3, 4, 5, 6, 7, 8, ALL]);
  let run = newWordRun(VIO, 2);
  const r = afterTry(run, { tries: 2, peeks: 0, entry: VIO }, rungs);
  assert.deepEqual([r.next, r.run.code], ['back', 1]);
  const again = afterTry(newWordRun(VIO, CODE.COPY), { tries: 1, peeks: 0, entry: VIO }, rungs);
  assert.deepEqual([again.next, again.run.code], ['repeat', 1]);
  const rowTries = [{ r: 3, t: 0, p: 0 }];
  const run3 = Runs.runOfTries(rowTries, VIO, { row: true });
  assert.equal(run3.code, 4);
  // a sitting's row with a violence word: the session uses the letter ladder
  const sit = SD.newSitting({ gid: 'g1', stone: 'practice', ss: 'abc123', startedAt: NOW, year: 5, day: '2026-11-29' });
  const ctx = { words: [], facts: () => ({ best: 3 }), entries: () => VIO };
  const item = { kind: 'row', size: 2, index: 0, of: 1, start: true, words: [{ word: 'violence', code: 2, repeat: false, line: '' }], kept: [] };
  const s2 = SD.afterItem(SD.afterItem(sit, { item: { kind: 'firstThen', plan: 1 } }, NOW, ctx), { item, perWord: [{ tries: 2, peeks: 0 }] }, NOW, ctx);
  assert.equal(s2.last.words[0].next, 'back');
  assert.equal(s2.row.runs.violence.code, 1, 'back from letter rung 1 in a row is Copy, never a chunk step');
});

test('the screen key: Parts says its line the first time, a chunk step is a plain rung', () => {
  const sit = SD.newSitting({ gid: 'g1', stone: 'fix', ss: 'abc123', startedAt: NOW, year: 5, day: '2026-11-29' });
  const facts = { best: 1, days: ['2026-11-28'] };
  const ctx = { words: ['violence'], facts: () => facts, entries: () => VIO, resume: () => P };
  const s1 = SD.afterItem(sit, { item: { kind: 'firstThen', plan: 1 } }, NOW, ctx);
  const item = SD.nextItem(s1, ctx, NOW);
  assert.deepEqual([item.kind, item.code, item.say], ['rung', P, true]);
  const s2 = SD.afterItem(s1, { item, tries: 0, peeks: 0 }, NOW, ctx);
  const item2 = SD.nextItem(s2, ctx, NOW);
  assert.equal(item2.code, 1.02);
  assert.equal(item2.say, true, 'the first plain rung screen says its line once');
  const s3 = SD.afterItem(s2, { item: item2, tries: 0, peeks: 0 }, NOW, ctx);
  const item3 = SD.nextItem(s3, ctx, NOW);
  assert.equal(item3.code, 1.03);
  assert.equal(item3.say, false, 'and not again for the next chunk step');
});

test('the grown-up report: Parts and chunk steps have words; an old best reads as before', () => {
  assert.equal(SR.bestText(P), 'Parts');
  assert.equal(SR.bestText(1.02), 'Part by part');
  assert.equal(SR.bestText(1.09), 'Part by part');
  assert.equal(SR.bestText(1), 'copying the word');
  assert.equal(SR.bestText(3), '2 letters missing');
  assert.equal(SR.bestText(ALL), 'the whole word');
  const f = (resume) => ({ best: 1, bestToday: 0, days: ['x'], metOn: 'x', peeksTotal: 0, resume });
  assert.equal(SR.wordLine('Ada', 'violence', f({ r: 1, cs: 1, clean: true })), 'Violence: Ada is putting the parts in order.');
  assert.equal(SR.wordLine('Ada', 'violence', f({ r: 1, cs: 6, clean: true })), 'Violence: Ada is spelling it part by part.');
  assert.equal(SR.wordLine('Ada', 'violence', f({ r: 1, cs: 6, clean: false })), 'Violence: Ada is up to copying the word.');
  assert.equal(SR.wordLine('Ada', 'violence', f({ r: 1, clean: true })), 'Violence: Ada is up to copying the word.');
  assert.equal(SR.wordLine('Ada', 'violence', f(null)), 'Violence: Ada is up to copying the word.');
});

// ---- FIX-1 -----------------------------------------------------------------------------------------------------------------
import { readFileSync as readFix } from 'node:fs';
import * as K from '../site/js/sbs-week-doc.js';

const CUR = JSON.parse(readFix(new URL('../site/data/curriculum.json', import.meta.url), 'utf8'));
const ALLW = [];
(function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (typeof o.word === 'string' && Array.isArray(o.chunks)) ALLW.push(o); else Object.values(o).forEach(walk); } })(CUR);
const MULTI = ALLW.filter((e) => L.partsOf(e).length);
const BLOCK = 'cum pus kock cock poo poop wee fart bum tit tits nob knob dick piss shit crap arse ass sex fuk fuc'.split(' ');

test('decoys: over every multi-chunk curriculum word none is rude, none is a real part, and each is the same on every call', () => {
  assert.ok(MULTI.length > 400, 'the curriculum has its multi-chunk words: ' + MULTI.length);
  for (const e of MULTI) {
    const parts = L.partsOf(e);
    const d = L.decoyPart(parts);
    assert.ok(!BLOCK.includes(d.toLowerCase()), e.word + ' -> ' + d);
    assert.ok(!L.rudeDecoy(d), e.word + ' -> ' + d);
    assert.ok(!parts.includes(d), e.word + ' decoy equals a part');
    assert.equal(L.decoyPart(parts), d);
    for (const day of ['2026-11-29', '2026-11-30']) assert.equal(L.partsSpec(e, day).decoy, d);
  }
});

test('decoys: the words that used to give cum, pus and kock now give something else; a whole part on the block list is never used', () => {
  for (const w of ['accompany', 'committee', 'community', 'kicked', 'possible', 'impossible', 'possibly']) {
    const e = MULTI.find((x) => x.word === w);
    assert.ok(e, w);
    assert.ok(!L.rudeDecoy(L.decoyPart(L.partsOf(e))), w);
  }
  for (const b of BLOCK) assert.ok(L.rudeDecoy(b), b);
  assert.ok(L.rudeDecoy('Cum') && L.rudeDecoy('xshitx'));
  assert.ok(!L.rudeDecoy('pas') && !L.rudeDecoy('tion'));
  assert.ok(!BLOCK.includes(L.decoyPart(['cam']).toLowerCase()) && L.decoyPart(['cam']) !== 'cam');
});

test('estimate: a multi-chunk word counts every step of its ladder; a one-chunk word is as before', () => {
  const entries = { violence: VIO, because: BEC, night: ONE };
  const entryOf = (w) => entries[w] || null;
  const tries = (w, o) => K.estimate([w], { today: '2026-11-29', test: '2026-12-10', year: 4, ...o }).parts.meet;
  assert.equal(tries('violence', { entryOf }), L.rungsFor(VIO).length - 1 + 1, 'steps + 1 quick check');
  assert.equal(tries('violence', { entryOf }), 19);
  assert.equal(tries('because', { entryOf }), 17);
  assert.equal(tries('night', { entryOf }), 7, 'night: 5 letters + 1, + 1 quick check, as before');
  assert.equal(tries('violence'), 'violence'.length + 1 + 1, 'no entries known: the letter count, as before');
  assert.equal(tries({ word: 'violence', chunks: VIO.chunks }), 19, 'a word given as an entry');
  const a = K.estimate(['violence', 'because'], { today: '2026-11-29', test: '2026-12-10', year: 4, entryOf });
  const b = K.estimate(['violence', 'because'], { today: '2026-11-29', test: '2026-12-10', year: 4 });
  assert.ok(a.tries > b.tries && a.sittings >= b.sittings);
});

test('estimate: the grown-up page and the set-up page both pass the entries', () => {
  const src = (f) => readFix(new URL('../site/js/' + f, import.meta.url), 'utf8');
  assert.match(src('grownups-doc.js'), /K\.estimateFor\(d, g, today, su, \{ year, entryOf \}\)/);
  assert.match(src('set-views.js'), /today: day, entryOf: findEntry/);
});

test('a Parts box says "part" on every draw, empty or filled', () => {
  assert.match(readFix(new URL('../site/js/tray.js', import.meta.url), 'utf8'), /sp\.kind === 'parts' \? 'part' : 'gap'/);
  assert.equal(TR.gapLabel(2, 4, '', 'part'), 'part 2 of 4, empty');
  assert.equal(TR.gapLabel(2, 4, 'be', 'part'), 'part 2 of 4, be');
  assert.equal(TR.gapLabel(2, 4, 'a'), 'gap 2 of 4, a');
});

test('normalise drops a cs on a try whose r is not 1', () => {
  let d = base();
  d = add(d, 1, { r: 1, cs: 4 });
  const dirty = JSON.parse(JSON.stringify(d));
  dirty.results.push({ ...dirty.results[0], id: 'r2', r: 2, cs: 4 }, { ...dirty.results[0], id: 'r31', r: 31, cs: 4 });
  const n = W.normalise(dirty);
  assert.equal(n.results.find((r) => r.id === 'x1').cs, 4);
  assert.ok(!('cs' in n.results.find((r) => r.id === 'r2')) && !('cs' in n.results.find((r) => r.id === 'r31')));
  assert.equal(n.results.length, dirty.results.length);
});
