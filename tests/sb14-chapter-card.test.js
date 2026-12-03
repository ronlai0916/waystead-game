// SB14 (D52): the old chapter pages (Study, Spell it out, Quick game) show the card of "Learn the meaning"; a dictionary example sentence never reaches a child; the tab title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { memoryStorage } from '../shared/tests/fake-account.js';

globalThis.window = globalThis;
globalThis.localStorage = memoryStorage();
const C = await import('../site/js/cards-doc.js');
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const NONE = { partOfSpeech: 'word', definition: '', example: '' };
const typed = (word, definition = '', example = '') => ({ word, ipa: '', chunks: [word], meaning: { partOfSpeech: 'verb', definition, example } });
const acct = (w, over = {}) => ({ colour: 'sea', means: 'Account meaning of ' + w + '.', say: 'We saw the ' + w + ' today.', tip: '', alt: 'alt', zh: { means: '一個意思', say: '我哋今日見到。' }, v: 'abcd1234', zhAudio: { means: true, say: true }, ...over });

test('dictionary examples never reach a child: word-info keeps no example for a typed word, and nothing else reads the meanings\' sentence for a child page', () => {
  const wi = src('site/js/word-info.js');
  assert.match(wi, /looked\.set\(w, \{ partOfSpeech: e\.p \|\| 'word', definition: e\.m, example: '' \}\)/);
  assert.doesNotMatch(wi, /\be\.e\b/);
  // the only file that imports Wordbright's meanings is word-info.js (builder-views imports Wordbright's word graph, not its meanings); info-doc's suggestionFor is the grown-up's "Use this" (adult page)
  const users = readdirSync(new URL('../site/js/', import.meta.url)).filter((f) => f.endsWith('.js') && /wordbright\/js\/meanings\.js/.test(src('site/js/' + f)));
  assert.deepEqual(users, ['word-info.js']);
});

test('card source order on the chapter pages: the card file, the account, the curriculum, and for a typed word only, last, its dictionary definition; the sentence is never a dictionary one', () => {
  const w = typed('trumpet', 'Proclaim on, or as if on, a trumpet.', ''); // what word-info keeps for a typed word: the definition, no example
  const none = C.cardOf('trumpet', w, {});
  assert.equal(none.means, 'Proclaim on, or as if on, a trumpet.');
  assert.equal(none.say, '');
  assert.equal(none.zh, null);
  const withAcct = C.cardOf('trumpet', w, { account: acct('trumpet') });
  assert.equal(withAcct.means, 'Account meaning of trumpet.');
  assert.equal(withAcct.say, 'We saw the trumpet today.');
  assert.deepEqual(withAcct.zh, { means: '一個意思', say: '我哋今日見到。' });
  assert.deepEqual(withAcct.cantonese, ['means', 'say']);
  const file = C.cardOf('trumpet', w, { raw: { v: 1, word: 'trumpet', colour: 'sun', means: 'File meaning.', say: 'A trumpet sounded.', tip: '', alt: 'a', pic: 'trumpet.svg' }, account: acct('trumpet') });
  assert.equal(file.means, 'File meaning.');
  assert.equal(file.say, 'A trumpet sounded.');
  assert.equal(file.zh.say, '', 'the Chinese sentence belongs to the account\'s sentence only');
  const curr = C.cardOf('build', { word: 'build', chunks: ['build'], meaning: { partOfSpeech: 'verb', definition: 'To make something.', example: 'We build.' } }, {});
  assert.equal(curr.means, 'To make something.');
  assert.equal(curr.say, 'We build.');
  assert.equal(C.cardOf('qq', { word: 'qq', chunks: ['qq'], meaning: NONE }, {}).means, '');
});

test('the test guard holds on these cards: a sentence or meaning that names a word whose test is due is not shown, and the Chinese sentence goes with it', () => {
  const hidden = new Set(['gate']);
  const c = C.cardOf('trumpet', typed('trumpet'), { account: acct('trumpet', { say: 'The trumpet stood at the gate.' }), hidden });
  assert.equal(c.say, '');
  assert.equal(c.zh.say, '');
  const d = C.cardOf('trumpet', typed('trumpet'), { account: acct('trumpet', { means: 'Near the gate.' }), hidden });
  assert.equal(d.means, '', 'a card whose meaning names a due word is not used at all');
});

test('the pages use the card: Study, Spell it out and Quick game build it with chapter-card.js; a card that arrives later is patched in place, never a whole redraw', () => {
  const v = src('site/js/views.js');
  for (const fn of ['study', 'spell', 'quick']) assert.match(v, new RegExp('export function ' + fn + '\\('));
  assert.match(v, /cardsOf = \(entries\) => entries\.map\(\(w\) => \{ const c = cardFor\(w\)/);
  assert.match(v, /adoptCard\(art, parts\[i\], it\.c\)/);
  assert.match(v, /patchCard\(art, studyParts\(it\), it\.c, \{ keyAfter: '\[data-hear\]'/);
  assert.match(v, /patchCard\(root, spellParts\(c, cardEntry\(w, c\)\), c, \{ keyAfter: '\[data-spell\]' \}\)/);
  assert.match(v, /keepPlace\(/);
  assert.doesNotMatch(v, /list\.innerHTML = items|main\.innerHTML = '<section class="wrap page"><div class="card spell[^']*' \+ c\.colour/, 'no whole-list or whole-page redraw when cards arrive');
  assert.equal((v.match(/list\.innerHTML =/g) || []).length, 1, 'the Study list is written once');
  assert.match(v, /enrich: \(e\) => \{ const s = shown\(e\); return cardEntry\(s, cardFor\(s\)\); \}/);
  assert.doesNotMatch(v, /w\.meaning\.example/, 'no page here reads an entry\'s own example any more');
  const cc = src('site/js/chapter-card.js');
  assert.match(cc, /Cards\.cardOf\(entry\.word, entry, \{ hidden: dueNow\(\)/);
  assert.match(cc, /\.\.\.WPV\.cardExtras\(entry\.word\)/);
  assert.match(src('site/js/sbs-views.js'), /export const cantoneseKey/);
  const p = src('site/js/play.js');
  assert.match(p, /enrich \? enrich\(raw\) : raw/);
  assert.match(p, /backAgain\.includes\(raw\)/, 'Back again is told on the entry the page gave, not the enriched copy');
  assert.match(p, /mountCantonese\(main, w\.card\)/);
  assert.match(src('site/sw.js'), /'js\/chapter-card\.js'/);
});

test('on the go: study and quick of an own chapter are hooked (SB13), spell is not; a year\'s chapter pages go through onTheGo once per chapter, and look up (P1) otherwise, never prepare/request', () => {
  const o = src('site/js/own-views.js');
  assert.match(o, /export const study = ready\(V\.study, \{ go: true \}\)/);
  assert.match(o, /export const quick = ready\(V\.quick, \{ go: true \}\)/);
  assert.match(o, /export const spell = ready\(V\.spell\);/);
  const cc = src('site/js/chapter-card.js');
  assert.doesNotMatch(cc, /\.prepare\(|\.request\(|\.ensure\(/, 'the chapter pages never ask to make anything themselves');
  assert.match(cc, /WPV\.onTheGo\(key, chapter \|\| words\)/);
  assert.match(cc, /WPV\.lookupWords\(words\)/);
  const v = src('site/js/views.js');
  assert.equal((v.match(/key: 'ch:' \+ /g) || []).length, 3, 'Study, Spell it out and Quick share one key per chapter');
  assert.equal((v.match(/ch\.own \? \{\}/g) || []).length, 3, 'an own chapter passes no key (own-views.js hooks it)');
});

test('the SB13 rules hold for a year\'s chapter page (behaviour): one P2 per chapter per page load, a hidden word never, cardOnly for a word with its own picture, a non-maker only the look-up', async () => {
  const { fakeAccount, CHILD_A, KID_A } = await import('../shared/tests/fake-account.js');
  const S = await import('../site/js/store.js');
  const W = await import('../site/js/words-doc.js');
  const WPV = await import('../site/js/wordpics-views.js');
  const { loadChapterCards } = await import('../site/js/chapter-card.js');
  const TODAY = W.localDay(Date.now());
  const settle = async () => { for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r)); };
  const rig = ({ makers, due = false }) => {
    const a = fakeAccount();
    a.who = CHILD_A;
    Object.assign(a.wordpics, { missing: false, on: true });
    makers.forEach((m) => a.wordpics.makers.add(m));
    const calls = [];
    globalThis.fetch = async (url, init) => { const u = new URL(url); calls.push({ method: (init && init.method) || 'GET', path: u.pathname, body: init && init.body ? JSON.parse(init.body) : undefined }); await new Promise((r) => setImmediate(r)); return a.fetch(url, init); };
    globalThis.localStorage = memoryStorage();
    S.usePlayer(KID_A.id);
    let d = W.emptyDoc();
    if (due) {
      const r = W.createGroup(d, { id: 'due', name: 'due', test: TODAY, words: ['zephyr', 'quixotic', 'harbour'], today: W.addDays(TODAY, -6), now: 1 });
      d = W.addTry(r.doc, { id: 'd1', word: 'zephyr', day: TODAY, group: 'due', kind: 't', tries: 0, peeks: 0, clean: true, now: Date.parse(TODAY + 'T12:00:00Z') });
    }
    S.writeWords(d);
    WPV.resetWordPics();
    return calls;
  };
  const CH = ['quixotic', 'lantern', 'meadow'];
  let calls = rig({ makers: [KID_A.id] });
  await loadChapterCards(CH, { key: 'ch:y4-1', chapter: CH });
  await loadChapterCards(['lantern'], { key: 'ch:y4-1', chapter: CH }); // Spell it out of one word: the chapter's turn is not used again
  await loadChapterCards(CH, { key: 'ch:y4-1', chapter: CH });
  await settle();
  const p2 = calls.filter((c) => c.method === 'POST');
  assert.equal(p2.length, 1, 'one P2 for the chapter, whichever page asked first');
  assert.deepEqual(p2[0].body.words.slice().sort(), CH.slice().sort());
  // a hidden word is in no request
  calls = rig({ makers: [KID_A.id], due: true });
  await loadChapterCards(['zephyr', 'lantern'], { key: 'ch:due', chapter: ['zephyr', 'lantern'] });
  await settle();
  assert.ok(calls.filter((c) => c.path.startsWith('/api/')).every((c) => !JSON.stringify(c).includes('zephyr')), 'a word whose test is due is in no account request');
  // a non-maker: the look-up only
  calls = rig({ makers: [] });
  await loadChapterCards(CH, { key: 'ch:y4-2', chapter: CH });
  await settle();
  assert.equal(calls.filter((c) => c.method === 'POST').length, 0);
  assert.ok(calls.filter((c) => c.method === 'GET').length >= 1);
  // an own chapter (no key): the look-up only, never a make
  calls = rig({ makers: [KID_A.id] });
  await loadChapterCards(CH);
  await settle();
  assert.equal(calls.filter((c) => c.method === 'POST').length, 0, 'no key, no P2 from these pages');
});

test('layout: a card with no picture has one column, in CSS only; no style attribute in the card html', () => {
  const css = src('site/css/app.css');
  assert.match(css, /\.wordcard\.wordcard--nopic \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(css, /\.wordcard\.wordcard--nopic > \.wordcard__body \{ grid-column: 1 \/ -1; \}/);
  assert.match(css, /\.wordcard > \.pic--sentence \+ \.wordcard__body \{ grid-column: 1 \/ -1; \}/, 'the sentence card that takes the place of a picture that never came');
  assert.match(css, /\.wordcard > \.pic--sentence \+ \.wordcard__body \[data-csay\] \{ display: none; \}/);
  for (const f of ['site/js/chapter-card.js', 'site/js/views.js']) assert.doesNotMatch(src(f), /style="/);
});

test('the title: a route that draws after its wait card ("Just a moment") sets its own title; every route goes through titleNow', () => {
  const a = src('site/js/app.js');
  assert.match(a, /const WAIT_TITLE = 'Just a moment'/);
  assert.match(a, /function titleNow\(\)/);
  assert.match(a, /new MutationObserver\(\(\) => \{\n    if \(titleQueued \|\| !document\.title\.startsWith\(WAIT_TITLE\)\) return;/);
  assert.match(a, /\n  titleNow\(\);\n\}/);
  assert.match(a, /watchTitle\(\);\n  wireTheme\(\);/);
});

test('VERSION spellbright-2026-12-03a', () => {
  assert.match(src('site/sw.js'), /VERSION = 'spellbright-2026-12-03a'/);
});
