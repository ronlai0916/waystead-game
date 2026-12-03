// SB15A (D54, D54b): the tile homes' rules, Change user, Sign out line, the first-time guide, Add to Home Screen. Pure rules; the markup is checked in the smoke (SB15*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as H from '../site/js/home-doc.js';
import * as CV from '../site/js/child-views.js';
import { createInstall } from '../site/js/a2hs.js';
import { switchUrl } from '../site/js/account/config.js';

const root = (p) => fileURLToPath(new URL('../' + p, import.meta.url));
const read = (p) => readFileSync(root(p), 'utf8');
const ORIGIN = 'https://account.waystead.co.uk';

/* ---- the Today tile keeps every rule of the old home: same text, same route ---- */
test('Today tile: the title is the job; every other state keeps its own big text', () => {
  const g = { id: 'g1', name: 'W', words: ['a', 'b'], start: '2026-11-30', test: '2026-12-04' };
  const job = CV.todayText({ g, st: { status: 'job', job: 'fix', catchUp: false, steps: [{ id: 'fix', title: 'Fix it in', line: 'x' }], waiting: 0 }, day: '2026-12-01', jobs: [{ id: 'fix', title: 'Fix it in' }] });
  assert.deepEqual(H.todayHead(job), { title: 'Fix it in', detail: '' });
  assert.equal(job.to, 'job');
  const none = CV.todayText({ g: null });
  assert.deepEqual(H.todayHead(none), { title: 'Pick words', detail: 'Choose words to practise' });
  assert.equal(none.to, 'practice');
  const test = CV.todayText({ g, st: { status: 'job', job: 'test', catchUp: false, steps: [], waiting: 0 }, day: '2026-12-04', jobs: [] });
  assert.equal(H.todayHead(test).title, 'Do your test');
  const done = CV.todayText({ g, st: { status: 'done', steps: [], waiting: 0 }, day: '2026-12-01', jobs: [] });
  assert.equal(H.todayHead(done).title, done.sub); // the question state: the line is the title, the two choices follow
  assert.ok(done.ask && done.choices.length === 2);
  assert.equal(H.startWord('job'), 'Start');
  assert.equal(H.startWord('wordbright'), 'Go');
});
test('Today tile: the old home\'s hooks and literals are still in the view', () => {
  const src = read('site/js/child-views.js');
  for (const lit of ['data-job', 'data-wordbright', 'data-startnext', 'data-bye-choice', 'data-pathcard', 'data-week-change', 'data-taketest', 'data-todayfoot', 'role="group" aria-labelledby="today-ask"', 'next: g && t.next ? stepHref(d, g, t.next, day)']) assert.ok(src.includes(lit), lit);
  assert.match(src, /Your test for ' \+ due\.name \+ ' is ready\.'/);
  assert.match(src, /sub: 'Take the test'/);
});
test('progress bar: jobs done of the week\'s jobs', () => {
  const st = { steps: [{ id: 'hello', state: 'done' }, { id: 'fix', state: 'done' }, { id: 'games', state: 'today' }, { id: 'story', state: 'later' }, { id: 'practice', state: 'later' }, { id: 'test', state: 'later' }, { id: 'mend', state: 'later' }] };
  assert.deepEqual(H.jobsProgress(st), { done: 2, of: 5 });
  assert.equal(H.progressText({ done: 2, of: 5 }), '2 of 5 jobs');
  assert.equal(H.progressText({ done: 0, of: 1 }), '0 of 1 job');
  assert.equal(H.progressTenths({ done: 2, of: 5 }), 4);
  assert.equal(H.jobsProgress(null), null);
});

/* ---- the streak: counted from stored tries only ---- */
test('streak: days in a row from the tries and the folded days; hidden for 0 or 1', () => {
  const d = { results: [{ d: '2026-12-01' }, { d: '2026-12-02' }, { d: '2026-12-02' }], folded: { w1: { days: { '2026-11-30': 1, '2026-11-28': 1 } } } };
  assert.equal(H.streakDays(d, '2026-12-02'), 3); // 30 Nov, 1 Dec, 2 Dec (28 Nov is a gap)
  assert.equal(H.streakDays(d, '2026-12-03'), 3); // not lost at breakfast: nothing yet today
  assert.equal(H.streakDays(d, '2026-12-05'), 0);
  assert.equal(H.streakDays({}, '2026-12-02'), 0);
  assert.equal(H.streakDays(null, '2026-12-02'), 0);
  assert.equal(H.streakLine(5), '5 days in a row!');
  assert.equal(H.streakLine(1), '');
  assert.equal(H.streakLine(0), '');
});

/* ---- the tiles ---- */
test('six child tiles, in order, with the right routes; a due test shuts the chapters and Meanings', () => {
  const t = H.childTiles({ gid: 'g1', wordsGid: 'g1' });
  assert.deepEqual(t.map((x) => x.id), ['spellbright', 'wordbright', 'composition', 'meanings', 'words', 'stars']);
  assert.deepEqual(t.map((x) => x.href), ['#/chapters', '../wordbright/', '../compose/', '#/words/g/g1/games', '#/words/g/g1', '#/progress']);
  assert.ok(t.every((x) => !x.lock));
  const due = H.childTiles({ gid: 'g1', locked: true });
  assert.deepEqual(due.filter((x) => x.lock).map((x) => x.id), ['spellbright', 'meanings']);
  const noweek = H.childTiles({});
  assert.equal(noweek.find((x) => x.id === 'meanings').lock, true);
  assert.equal(noweek.find((x) => x.id === 'spellbright').lock, false);
  assert.equal(noweek.find((x) => x.id === 'words').href, '#/words');
});
test('six grown-up tiles', () => {
  const t = H.adultTiles({ origin: ORIGIN, children: [{ id: 'c 1' }], here: 'https://x/#/' });
  assert.deepEqual(t.map((x) => x.id), ['plan', 'lists', 'progress', 'play', 'children', 'help']);
  assert.equal(t.find((x) => x.id === 'progress').href, '#/grownups/child/c%201');
  assert.equal(t.find((x) => x.id === 'play').href, switchUrl(ORIGIN, 'https://x/#/'));
  assert.equal(H.progressHref([]), '#/grownups');
  assert.deepEqual(H.GAME_BUTTONS.map((x) => x.id), ['spellbright', 'wordbright', 'composition']);
});

/* ---- Change user and Sign out ---- */
test('Change user is the account\'s Who is playing? page, coming back here; the game builds no switcher', () => {
  assert.equal(H.changeUserHref(ORIGIN, 'https://game.example/spellbright/#/'), ORIGIN + '/play?return=' + encodeURIComponent('https://game.example/spellbright/#/'));
  assert.equal(H.CHANGE_USER, 'Change user');
  for (const f of ['site/js/child-views.js', 'site/js/adult-chrome.js', 'site/js/home-views.js']) assert.doesNotMatch(read(f), /switchPlayer|playerSwitcher/i, f);
});
test('the Sign out line is true of the account\'s /signout (it ends this browser\'s one session in every Waystead game)', () => {
  assert.equal(H.SIGN_OUT_LINE, 'Signs out of every Waystead game on this device');
  assert.doesNotMatch(H.SIGN_OUT_LINE, /family/i);
  assert.equal(H.familyLine(''), '');
  assert.equal(H.familyLine('Sam'), 'Playing in Sam’s family');
});
test('a picture or a neutral circle', () => {
  assert.equal(H.initialOf('robin'), 'R');
  assert.equal(H.initialOf(''), '');
});

/* ---- the grown-up's This week card ---- */
test('adult card order: the child who needs the grown-up comes first, the account\'s order otherwise', () => {
  const items = [{ id: 'a', key: 'ontrack' }, { id: 'b', key: 'noweek' }, { id: 'c', key: 'notstarted' }, { id: 'd', key: 'waiting' }, { id: 'e', key: 'ended' }];
  assert.deepEqual(H.orderKids(items).map((x) => x.id), ['b', 'd', 'e', 'a', 'c']);
  assert.deepEqual(items.map((x) => x.id), ['a', 'b', 'c', 'd', 'e']); // never mutates
});
test('adult card: one status line and a Plan button only where a week is needed', () => {
  assert.deepEqual(H.kidStatus(null, 'noweek'), { line: 'No week planned yet', more: '', plan: true });
  assert.equal(H.kidStatus(null, 'problem').plan, false);
  const card = { name: 'Tricky endings', test: '2026-12-04', chip: { label: 'Job waiting' }, jobId: 'fix', steps: [{ id: 'hello', title: 'Hello words', kind: 'done' }, { id: 'fix', title: 'Fix it in', kind: 'waiting' }, { id: 'games', title: 'Game day', kind: 'later' }] };
  const w = H.kidStatus(card, 'waiting');
  assert.match(w.line, /Job waiting · 1 of 3 jobs/);
  assert.match(w.more, /Next: Fix it in/);
  assert.equal(w.plan, false);
  assert.equal(H.kidStatus({ ...card, steps: card.steps }, 'ended').plan, true);
  assert.equal(H.planLabel('Chloe', 'noweek'), 'Plan Chloe’s week');
  assert.equal(H.planLabel('Chloe', 'ended'), 'Plan Chloe’s next week');
});

/* ---- the first-time guide ---- */
test('guide: once per player per device, signed-in child or grown-up only', () => {
  const store = (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; })();
  assert.equal(H.tourKey('p1'), 'sb.tour:p1');
  assert.equal(H.toured(store, 'p1'), false);
  assert.equal(H.tourNeeded({ kind: 'child', seen: H.toured(store, 'p1'), id: 'p1' }), true);
  assert.equal(H.tourNeeded({ kind: 'adult', seen: false, id: 'p1' }), true);
  assert.equal(H.tourNeeded({ kind: 'visitor', seen: false, id: '' }), false);
  assert.equal(H.tourNeeded({ kind: 'unknown', seen: false, id: 'p1' }), false);
  H.setToured(store, 'p1');
  assert.equal(H.toured(store, 'p1'), true);
  assert.equal(H.toured(store, 'p2'), false);
  assert.equal(H.tourNeeded({ kind: 'child', seen: H.toured(store, 'p1'), id: 'p1' }), false);
  assert.equal(H.setToured(store, ''), false);
});
test('guide: four steps each, the copy of the boards; a grown-up with no children ends on "Add my first child"', () => {
  const c = H.tourSteps('child');
  assert.deepEqual(c.map((s) => s.target), ['today', 'games', 'stars', 'switch']);
  assert.equal(c[0].text, 'This is your job for today. Tap Start when you are ready.');
  assert.equal(c[3].last, 'Let’s go!');
  const a = H.tourSteps('adult', { children: 2 });
  assert.deepEqual(a.map((s) => s.target), ['week', 'plan', 'progress', 'switch']);
  assert.equal(a[3].last, 'Got it');
  const none = H.tourSteps('adult', { children: 0 });
  assert.equal(none[3].last, 'Add my first child');
  assert.equal(none[3].addChild, true);
  assert.deepEqual(H.GUIDES, { child: { id: 'ottie', name: 'Ottie' }, adult: { id: 'bramble', name: 'Bramble' } });
});
test('guide: the bubble sits beside its target, never over it, and stays on screen (phone, iPad, computer)', () => {
  const overlap = (a, b) => Math.min(a.left + a.w, b.left + b.width) > Math.max(a.left, b.left) && Math.min(a.top + a.h, b.top + b.height) > Math.max(a.top, b.top);
  const cases = [
    { vp: { w: 375, h: 667 }, t: { left: 16, top: 68, width: 343, height: 250 } }, // Today, phone
    { vp: { w: 375, h: 667 }, t: { left: 16, top: 360, width: 343, height: 190 } }, // the games, phone
    { vp: { w: 375, h: 667 }, t: { left: 120, top: 8, width: 120, height: 48 } }, // Change user, in the bar
    { vp: { w: 1180, h: 820 }, t: { left: 40, top: 70, width: 440, height: 330 } }, // Today, iPad landscape
    { vp: { w: 1180, h: 640 }, t: { left: 520, top: 70, width: 620, height: 380 } }, // the games, short iPad
    { vp: { w: 1440, h: 900 }, t: { left: 520, top: 80, width: 800, height: 400 } },
  ];
  for (const { vp, t } of cases) {
    const b = { w: 340, h: 150 };
    const at = H.placeBubble(t, b, vp);
    const box = { left: at.left, top: at.top, w: b.w, h: b.h };
    assert.ok(at.left >= 12 && at.top >= 12 && at.left + b.w <= vp.w - 12 && at.top + b.h <= vp.h - 12, 'on screen ' + JSON.stringify({ vp, t, at }));
    assert.ok(!overlap(box, t), 'not over the target ' + JSON.stringify({ vp, t, at }));
  }
});

/* ---- Add to Home Screen ---- */
test('Add to Home Screen: when the card and the row show', () => {
  assert.equal(H.a2hsMode({ os: 'ios', browser: 'safari' }), 'ios');
  assert.equal(H.a2hsMode({ os: 'ipados', browser: 'chrome' }), 'ios');
  assert.equal(H.a2hsMode({ os: 'ios', browser: 'webview' }), '');
  assert.equal(H.a2hsMode({ os: 'ios', browser: 'safari', promptReady: true }), 'ios'); // iOS never fires the event; if a test engine does, the Share steps still win
  assert.equal(H.a2hsMode({ os: 'android', browser: 'chrome', promptReady: true }), 'prompt');
  assert.equal(H.a2hsMode({ os: 'desktop', browser: 'chrome' }), ''); // no event fired: nothing to offer
  assert.equal(H.a2hsMode({ os: 'android', browser: 'firefox' }), '');
  assert.equal(H.a2hsRow({ mode: 'ios', standalone: false }), true);
  assert.equal(H.a2hsRow({ mode: 'ios', standalone: true }), false); // already an app
  assert.equal(H.a2hsRow({ mode: '', standalone: false }), false);
  const now = Date.UTC(2026, 11, 3);
  assert.equal(H.a2hsCard({ mode: 'ios', standalone: false, until: 0, now }), true);
  assert.equal(H.a2hsCard({ mode: 'ios', standalone: false, until: now + 1000, now }), false);
  assert.equal(H.a2hsCard({ mode: 'ios', standalone: false, until: now - 1, now }), true);
  assert.equal(H.a2hsCard({ mode: 'ios', standalone: true, until: 0, now }), false);
});
test('Add to Home Screen: "Not now" hides the card for 30 days (device only)', () => {
  const m = new Map();
  const store = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
  const now = Date.UTC(2026, 11, 3);
  assert.equal(H.a2hsUntil(store), 0);
  H.a2hsSnooze(store, now);
  assert.equal(m.get('sb.a2hs.until'), String(now + 30 * 86400000));
  assert.equal(H.a2hsCard({ mode: 'ios', standalone: false, until: H.a2hsUntil(store), now: now + 29 * 86400000 }), false);
  assert.equal(H.a2hsCard({ mode: 'ios', standalone: false, until: H.a2hsUntil(store), now: now + 31 * 86400000 }), true);
  assert.equal(H.A2HS_SNOOZE_DAYS, 30);
  // never forgotten with a player, never synced: it is not a per-player key
  assert.doesNotMatch(read('shared/account/forget.js'), /a2hs/);
});
test('Add to Home Screen: the iPhone steps, and a fake beforeinstallprompt calls the real prompt', async () => {
  assert.equal(H.A2HS_STEPS.length, 3);
  assert.match(H.A2HS_STEPS[1].text, /Add to Home Screen/);
  const listeners = {};
  const win = { addEventListener: (t, fn) => { listeners[t] = fn; } };
  const inst = createInstall(win);
  assert.equal(inst.ready(), false);
  assert.equal(await inst.prompt(), 'none');
  let prevented = false;
  let prompted = 0;
  let changes = 0;
  inst.onChange(() => { changes += 1; });
  listeners.beforeinstallprompt({ preventDefault: () => { prevented = true; }, prompt: async () => { prompted += 1; }, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  assert.ok(prevented && inst.ready() && changes === 1);
  assert.equal(await inst.prompt(), 'accepted');
  assert.equal(prompted, 1);
  assert.equal(inst.ready(), false); // the event is used once
  listeners.beforeinstallprompt({ preventDefault() {}, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
  assert.equal(await inst.prompt(), 'dismissed');
  listeners.beforeinstallprompt({ preventDefault() {}, prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  listeners.appinstalled();
  assert.equal(inst.ready(), false);
});
test('one app for the whole site: a root manifest, every game links it, the icons exist', () => {
  const m = JSON.parse(read('hub/site/home-assets/manifest.webmanifest'));
  assert.equal(m.scope, '/');
  assert.equal(m.start_url, '/spellbright/#/');
  assert.equal(m.name, 'Waystead Games');
  assert.equal(m.short_name, 'Waystead');
  assert.equal(m.display, 'standalone');
  const sizes = m.icons.map((i) => i.sizes);
  for (const s of ['192x192', '512x512', '180x180']) assert.ok(sizes.includes(s), s);
  for (const i of m.icons) assert.ok(existsSync(root('hub/site/home-assets/' + i.src)), i.src);
  assert.match(read('site/index.html'), /<link rel="manifest" href="\.\.\/home-assets\/manifest\.webmanifest">/);
  assert.match(read('wordbright/site/index.html'), /<link rel="manifest" href="\.\.\/home-assets\/manifest\.webmanifest">/);
  assert.match(read('compose/site/index.html'), /<link rel="manifest" href="\.\.\/home-assets\/manifest\.webmanifest">/);
  assert.match(read('hub/site/index.html'), /<link rel="manifest" href="home-assets\/manifest\.webmanifest">/);
  assert.match(read('nginx/default.conf'), /home-assets[\s\S]*webmanifest/);
});

/* ---- housekeeping ---- */
test('sign-out forgets sb.tour:<id> (the guide is once per player per device), in every copy', () => {
  for (const f of ['shared/account/forget.js', 'site/js/account/forget.js', 'wordbright/site/js/account/forget.js', 'hub/site/home-assets/js/account/forget.js']) assert.match(read(f), /'sb\.tour'/, f);
});
test('no inline style="" in the new views, and the new files are in the service worker\'s shell', () => {
  for (const f of ['home-doc.js', 'home-views.js', 'a2hs.js', 'tour.js']) assert.doesNotMatch(read('site/js/' + f), /\sstyle=["'\\]/, f);
  const sw = read('site/sw.js');
  for (const f of ['js/home-doc.js', 'js/home-views.js', 'js/a2hs.js', 'js/tour.js', 'css/home.css']) assert.ok(sw.includes("'" + f + "'"), f);
  assert.match(sw, /VERSION = 'spellbright-2026-12-03a'/);
  assert.match(read('site/index.html'), /css\/home\.css/);
});
test('home.css uses tokens, never a literal colour in a rule (but the dim and shadows)', () => {
  const css = read('site/css/home.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const bad = [...css.matchAll(/(?<![-\w])(color|background|background-color|border-color|border|outline|fill|stroke)\s*:[^;{}]*#[0-9a-f]{3,8}\b/gi)].map((m) => m[0]);
  assert.deepEqual(bad, []);
});

/* ---- fixes after the check ---- */
test('the guide: Ottie only for a known child, never for kind unknown; Bramble only behind adultOnly', () => {
  const cv = read('site/js/child-views.js');
  assert.match(cv, /const tour = whoKind\(\) === 'child' \? startTourFor\(main, \{ kind: 'child' \}\) : null;/);
  assert.doesNotMatch(cv, /const tour = startTourFor/);
  const gv = read('site/js/grownups-views.js');
  const home = gv.slice(gv.indexOf('export function grownups(main'));
  assert.ok(home.indexOf('if (!adultOnly(main)) return undefined;') >= 0 && home.indexOf('if (!adultOnly(main)) return undefined;') < 200, 'adultOnly (isAdult) comes first');
  assert.match(read('site/js/grownups-views.js'), /startTourFor\(main, \{ kind: 'adult'/);
});

test('the Start pill never takes the tap: it is not positioned above the stretched link', () => {
  const css = read('site/css/home.css');
  assert.match(css, /\.hm-today__start \{ pointer-events: none;/);
  assert.doesNotMatch(css, /\.hm-today :is\([^)]*hm-today__start[^)]*\) \{ position: relative; \}/);
});

test('Add my first child goes to the account\'s /play page (switchUrl), in the same tab', () => {
  const gv = read('site/js/grownups-views.js');
  assert.match(gv, /const addChild = switchUrl\(origin, location\.href\)/);
  assert.doesNotMatch(read('site/js/home-views.js'), /target="_blank"[^>]*data-addchild/);
  assert.match(switchUrl(ORIGIN, 'https://game.waystead.co.uk/spellbright/#/'), /\/play\?return=/);
});

test('a card for an install event that arrives after the home is drawn (wireA2hs takes a place)', () => {
  assert.match(read('site/js/a2hs.js'), /export function wireA2hs\(root, place\)/);
  assert.match(read('site/js/child-views.js'), /wireA2hs\(main, \(root\) => root\.querySelector\('\.hm__left'\)\)/);
  assert.match(read('site/js/grownups-views.js'), /wireA2hs\(main, \(root\) =>/);
  const ins = createInstall({ addEventListener(n, f) { this[n] = f; } });
  let told = 0;
  ins.onChange(() => { told += 1; });
  assert.equal(ins.ready(), false);
});

test('the Menu\'s More practice row shuts while a test is due, as the old Menu did', async () => {
  const HV = await import('../site/js/home-views.js');
  const shut = HV.menuRowHtml({ href: '#/chapters', title: 'More practice', ico: '', sub: 'Opens after your test', closed: true, attr: ' data-row="practice"' });
  assert.match(shut, /^<div class="hm-mrow hm-mrow--shut" aria-disabled="true"/);
  assert.doesNotMatch(shut, /href=/);
  assert.match(shut, /Opens after your test/);
  assert.match(HV.menuRowHtml({ href: '#/chapters', title: 'More practice', ico: '' }), /^<a class="hm-mrow" href="#\/chapters"/);
});

test('the service workers of Spellbright and Composition leave /home-assets/ alone', () => {
  for (const f of ['site/sw.js', 'compose/site/sw.js']) assert.match(read(f), /pathname\.startsWith\('\/home-assets\/'\)\) return;/, f);
});
