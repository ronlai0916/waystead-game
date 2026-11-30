// SB11 (D49): word pictures and card text made on demand by the account, seen from the child's Learn the meaning cards and the match Peek.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB11 pics*'
// The switch ships ON (WORDPICS_API = true in site/js/wordpics.js); the scenes that need it off serve that file with the switch flipped (flagOff), against the
// fake account's /api/wordpics routes (shared/tests/fake-account.js: makers, "making" that is ready after N reads, a 404 when the account side is off).
// Sizes: 375x667 (iphone-se), 390x844 (iphone-14), 1180x640 (ipad-landscape-bars); garden and Night.
import { readFileSync } from 'node:fs';
export default function (H) {
  const { ev, until, sleep, ok, has, click, style, shot, acct, CHILD, ROOT } = H;
  const S = () => H.S6;
  const q = JSON.stringify;
  const SIZES = ['iphone-se', 'iphone-14', 'ipad-landscape-bars'];
  const FLAG = readFileSync(ROOT + 'site/js/wordpics.js', 'utf8');
  const flagOff = () => H.serve('js/wordpics.js', FLAG.replace('export const WORDPICS_API = true', 'export const WORDPICS_API = false'));
  const flagOn = () => H.serve('js/wordpics.js', FLAG);
  const fresh = (over = {}) => Object.assign(acct.wordpics, { missing: false, on: true, makers: new Set(), paused: false, pollsToReady: 1, noneWords: new Set(), cardAtAsk: true, library: new Map(), asks: [], reads: 0, images: 0, allow: null, delay: 0, limited: false, audio: new Set(), voiceCalls: [], cardOnlyAsks: [], voiceStatus: 0, voiceDelay: 0 }, over);
  const wpCalls = () => acct.calls.filter((c) => c.path.startsWith('/api/wordpics'));
  const p2Calls = () => acct.calls.filter((c) => c.method === 'POST' && c.path === '/api/wordpics');
  const wait = (sel, ms = 8000) => until(`document.querySelector(${q(sel)})`, sel, ms);
  const NOWORDS = /making|limit|error|paused|maker|try again|please wait/i;

  /** Three curriculum words that have a meaning but no jpg. */
  const noJpgWords = () => ev(`(async () => { const D = await import('./js/data.js'); return D.allWords().filter((e) => !D.hasImage(e) && e.meaning && e.meaning.definition && !e.image && /^[a-z]{4,9}$/.test(e.word)).slice(0, 3).map((e) => e.word); })()`);
  // mount the real Learn the meaning / match screens the way the runner does: prepare (P1, then P2 for a maker), the account's text for a word of ours, the cards
  const mount = (which, words) => ev(`(async () => {
    const [V, Cards, I, WPV] = await Promise.all([import('./js/sbs-views.js'), import('./js/cards-doc.js'), import('./js/word-info.js'), import('./js/wordpics-views.js')]);
    V.ensureCss(); document.body.classList.add('is-sbs'); document.querySelector('main').classList.add('sbs-main');
    const words = ${q(words)};
    if (${q(which)} === 'learn') { WPV.resetWordPics(); await WPV.prepare(words); }
    const entries = words.map((w) => WPV.withAccountMeaning(I.entryFor(w)));
    const cards = entries.map((e) => Cards.cardOf(e.word, e, { hidden: new Set(), ...WPV.cardExtras(e.word) }));
    const main = document.querySelector('main');
    if (window.__off) window.__off.destroy();
    if (${q(which)} === 'learn') window.__off = V.learnScreen(main, { cards, entries, onDone() { window.__learnDone = true; } });
    else {
      const items = entries.map((e) => ({ entry: e, options: ['Right: ' + e.word, 'Other one', 'Third one'], correct: 0 }));
      window.__off = V.thenGame(main, { items, cards, ms: 5000, onDone(r) { window.__results = r; } });
    }
    return cards.map((c) => c.picKind).join(',');
  })()`);
  const rects = () => ev(`['[data-card]', '[data-cardpic]', '[data-next]'].map((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.top, r.left, r.width, r.height].map(Math.round); })`);
  const TOL = 0.5; // the phone rule's own tolerance (SB10 checks the same)
  const live = async () => (await ev('innerHeight')) - await ev(`parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-reserve')) || 0`);
  const open = async (id, st) => {
    const p = S().profile(id);
    await S().openAs(p, { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
    if (st) await style(st);
  };
  const imgOk = () => ev(`(() => { const i = document.querySelector('[data-cardimg]'); return !!i && i.complete && i.naturalWidth > 0 && i.getAttribute('crossorigin') === 'use-credentials'; })()`);

  for (const id of SIZES) {
    H.scene('SB11 pics: a maker child: the Learn card keeps its box, then the picture fades in with no layout jump, Peek shows it (' + id + ')', async () => {
      flagOn();
      await open(id);
      for (const st of ['night', 'garden']) {
        await style(st);
        fresh({ makers: new Set([CHILD]) });
        const words = await noJpgWords();
        ok(words.length === 3, 'three curriculum words with no jpg: ' + words);
        const kinds = (await mount('learn', words)).split(',');
        await wait('[data-card]');
        ok(kinds[0] === 'wait', 'the first card expects a picture: ' + kinds);
        ok(await has('[data-cardpic][data-wp]') && !await has('[data-cardimg]'), 'the box is kept, with no picture yet');
        ok(await ev('document.querySelector("[data-cardpic]").innerText.trim() === ""'), 'the kept box says nothing');
        await sleep(1000); // the page's own fit-to-screen runs when fonts are ready: let it settle before the box is measured
        const before = await rects();
        ok(before.every(Boolean), 'card, picture box and Next are on the page: ' + JSON.stringify(before));
        ok(!NOWORDS.test(await ev('document.querySelector("main").innerText')), 'a child reads nothing about making');
        ok(JSON.stringify(acct.wordpics.asks.sort()) === JSON.stringify([...words].sort()), 'P2 asked for the three words: ' + acct.wordpics.asks);
        await wait('[data-cardimg]', 15000);
        await until('document.querySelector("[data-cardimg]").classList.contains("is-in")', 'the fade', 4000);
        await until('(() => { const i = document.querySelector("[data-cardimg]"); return !!i && i.complete && i.naturalWidth > 0; })()', 'the picture loaded', 6000);
        ok(await imgOk(), 'the picture loaded with credentials');
        ok(!await has('[data-cardpic][data-wp]'), 'the kept box is now the picture');
        const after = await rects();
        ok(JSON.stringify(before) === JSON.stringify(after), 'no layout jump: ' + JSON.stringify(before) + ' vs ' + JSON.stringify(after));
        const nb = await ev('document.querySelector("[data-next]").getBoundingClientRect().bottom');
        ok(nb <= await live() + TOL, 'Next in view above the bar (' + id + ', ' + st + '): ' + nb);
        ok(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, 'no sideways scroll');
        ok(await ev('document.querySelector("[data-cardimg]").alt') === 'Picture for ' + words[0], 'alt is the fallback: ' + await ev('document.querySelector("[data-cardimg]").alt'));
        await shot('sb11-learn-' + st + '-' + id);
        if (st === 'night') ok(acct.wordpics.images >= 1, 'P3 was asked for'); // the second look finds the same pictures in the wordpics cache
        await click('[data-next]'); await sleep(300);
        await click('[data-next]'); await sleep(300);
        // the match game with Peek: the first word's card shows its picture
        await mount('then', words);
        await wait('[data-options]');
        await click('[data-peekbtn]'); await sleep(500);
        await wait('[data-peekcard] [data-cardimg]', 8000);
        ok(await ev('(() => { const i = document.querySelector("[data-peekcard] [data-cardimg]"); return i.complete && i.naturalWidth > 0; })()'), 'Peek shows the picture');
        await shot('sb11-peek-' + st + '-' + id);
        await until('!document.querySelector("[data-peekcard]")', 'the card goes again', 15000);
      }
      await S().reset();
    });
  }

  for (const id of SIZES) {
    H.scene('SB11 pics: a child who cannot make: no ask, no box, no jump; a picture that exists still shows (' + id + ')', async () => {
      flagOn();
      await open(id);
      for (const st of ['garden', 'night']) {
        await style(st);
        const words = await noJpgWords();
        fresh({ makers: new Set() });
        acct.wordpicsSet(words[0], { status: 'ready', card: null });
        const kinds = (await mount('learn', words)).split(',');
        await wait('[data-card]');
        ok(kinds.join() === 'acct,none,none', 'a ready picture shows; the others have none and nothing waits: ' + kinds);
        await wait('[data-cardimg]', 6000);
        await until('(() => { const i = document.querySelector("[data-cardimg]"); return !!i && i.complete && i.naturalWidth > 0; })()', 'the ready picture loaded', 6000);
        ok(await imgOk(), 'the ready picture shows');
        await click('[data-next]'); await sleep(350);
        ok(!await has('[data-cardpic]') && !await has('[data-wp]'), 'no picture box for a word with no picture');
        const before = await rects();
        const nb2 = await ev('document.querySelector("[data-next]").getBoundingClientRect().bottom');
        ok(nb2 <= await live() + TOL, 'Next in view above the bar with no picture (' + id + ', ' + st + '): ' + nb2 + ' vs ' + await live());
        await sleep(1200);
        ok(JSON.stringify(before) === JSON.stringify(await rects()), 'nothing moves');
        ok(!NOWORDS.test(await ev('document.querySelector("main").innerText')), 'no message');
        ok(p2Calls().length === 0, 'no P2 was sent: ' + JSON.stringify(p2Calls()));
        ok(acct.wordpics.asks.length === 0, 'nothing was asked for');
        await shot('sb11-nomaker-' + st + '-' + id);
        acct.calls.length = 0;
      }
      await S().reset();
    });
  }

  H.scene('SB11 pics: a child who cannot make waits through a whole poll with no request and no picture (iphone-14)', async () => {
    flagOn();
    await open('iphone-14');
    const words = await noJpgWords();
    fresh({ makers: new Set() });
    acct.calls.length = 0;
    await mount('learn', words);
    await wait('[data-card]');
    const reads = wpCalls().length;
    await sleep(5000);
    ok(wpCalls().length === reads && p2Calls().length === 0, 'no polling, no ask: ' + JSON.stringify(wpCalls().map((c) => c.method + c.path)));
    ok(!await has('[data-cardpic]'), 'no picture box');
    await S().reset();
  });

  H.scene('SB11 pics: the switch OFF (flipped in the client): zero account picture requests, the card is as before (iphone-14)', async () => {
    flagOff();
    await open('iphone-14');
    const words = await noJpgWords();
    fresh({ makers: new Set([CHILD]) });
    acct.wordpicsSet(words[0], { status: 'ready' });
    acct.calls.length = 0;
    const kinds = (await mount('learn', words)).split(',');
    await wait('[data-card]');
    await sleep(1500);
    ok(kinds.every((k) => k === 'none'), 'no picture on any card: ' + kinds);
    ok(!await has('[data-cardpic]') && !await has('[data-wp]'), 'no box');
    ok(wpCalls().length === 0 && acct.wordpics.reads === 0 && acct.wordpics.images === 0, 'no request to /api/wordpics: ' + JSON.stringify(wpCalls()));
    await S().reset();
  });

  H.scene('SB11 pics: the account side off (404) with the switch on: one look, then hidden, nothing asked (iphone-14)', async () => {
    H.allowLog(/api\/wordpics/);
    flagOn();
    await open('iphone-14');
    const words = await noJpgWords();
    fresh({ makers: new Set([CHILD]), missing: true });
    acct.calls.length = 0;
    const kinds = (await mount('learn', words)).split(',');
    await wait('[data-card]');
    ok(kinds.every((k) => k === 'none'), 'no picture, no box: ' + kinds);
    ok(!await has('[data-cardpic]'), 'no box');
    ok(wpCalls().length === 1 && wpCalls()[0].method === 'GET', 'one P1 and nothing more: ' + JSON.stringify(wpCalls().map((c) => c.method + c.path)));
    await S().reset();
  });

  H.scene('SB11 pics: a typed word with no meaning of ours shows the account\'s card, then its picture (iphone-14)', async () => {
    flagOn();
    await open('iphone-14', 'garden');
    fresh({ makers: new Set([CHILD]), pollsToReady: 2 }); // the look-up in prepare counts as the first read: the picture is ready on the watch's first ask
    const card = (w) => ({ colour: 'leaf', means: 'A soft, gentle wind.', say: 'A ' + w + ' cooled the garden.', tip: 'Z is for zzz, a soft sound.', alt: 'A breeze in the trees' });
    acct.wordpicsSet('zephyr', { status: 'making', card: card('zephyr') });
    acct.wordpicsSet('quokka', { status: 'making', card: { ...card('quokka'), colour: 'sun', means: 'A small, smiling animal.', alt: 'A smiling quokka' } });
    const kinds = (await mount('learn', ['zephyr', 'quokka'])).split(',');
    await wait('[data-card]');
    ok(kinds[0] === 'wait', 'the picture is expected: ' + kinds);
    ok(/soft, gentle wind/.test(await ev('document.querySelector("[data-cmeans]").innerText')), 'the means is the account\'s');
    ok(/zephyr cooled the garden/.test(await ev('document.querySelector("[data-csay]").innerText')), 'the sentence is the account\'s');
    ok(/zzz/.test(await ev('document.querySelector("[data-ctip]").innerText')), 'the tip is the account\'s');
    ok(await ev('document.querySelector("[data-card]").dataset.colour') === 'leaf', 'its colour');
    await sleep(1000);
    const before = await rects();
    await wait('[data-cardimg]', 15000);
    ok(await imgOk(), 'then its picture');
    ok(await ev('document.querySelector("[data-cardimg]").alt') === 'A breeze in the trees', 'the card\'s own alt');
    ok(JSON.stringify(before) === JSON.stringify(await rects()), 'no layout jump');
    await shot('sb11-typed-garden-iphone-14');
    await S().reset();
  });

  H.scene('SB11 pics: with reduced motion the picture does not fade (iphone-14)', async () => {
    flagOn();
    H.emulate([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await open('iphone-14');
    const words = await noJpgWords();
    fresh({ makers: new Set([CHILD]) });
    await mount('learn', words);
    await wait('[data-card]');
    await wait('[data-cardimg]', 15000);
    ok(await ev('(() => { const s = getComputedStyle(document.querySelector("[data-cardimg]")); return s.opacity === "1" && /^0s$|^0ms$/.test(s.transitionDuration); })()'), 'shown at once, no transition');
    await S().reset();
  });

  H.scene('SB11 pics: the study picture (ui.picture, used by Hello words and the Step by step screens) keeps its square box and the picture fades in (iphone-14)', async () => {
    flagOn();
    await open('iphone-14');
    for (const st of ['night', 'garden']) {
      await style(st);
      fresh({ makers: new Set([CHILD]) });
      const words = await noJpgWords();
      await ev(`(async () => {
        const [U, I, WPV] = await Promise.all([import('./js/ui.js'), import('./js/word-info.js'), import('./js/wordpics-views.js')]);
        WPV.resetWordPics(); await WPV.prepare([${q(words[0])}]);
        const main = document.querySelector('main');
        main.innerHTML = '<section class="wrap page"><div class="card wordcard wordcard--hello wordcard--row" id="sb11study">' + U.picture(I.entryFor(${q(words[0])})) + '<div class="wordcard__word">' + ${q(words[0])} + '</div></div></section>';
      })()`);
      await wait('#sb11study [data-wp]');
      ok(await has('#sb11study .pic'), 'the square .pic box is there while the picture is expected');
      const box = () => ev('(() => { const r = document.querySelector("#sb11study .pic").getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.top), Math.round(r.left)]; })()');
      await sleep(300);
      const before = await box();
      ok(before[0] > 20 && before[0] === before[1], 'a square box: ' + before);
      ok(!NOWORDS.test(await ev('document.querySelector("#sb11study").innerText')), 'no words in the kept box');
      await wait('#sb11study img[data-wppic]', 15000);
      await until('(() => { const i = document.querySelector("#sb11study img[data-wppic]"); return i.complete && i.naturalWidth > 0 && i.classList.contains("is-in"); })()', 'the picture loaded and faded in', 6000);
      ok(JSON.stringify(before) === JSON.stringify(await box()), 'the box did not move or change size');
      ok(await ev('document.querySelector("#sb11study img[data-wppic]").getAttribute("crossorigin")') === 'use-credentials', 'with credentials');
      await shot('sb11-study-' + st);
    }
    await S().reset();
  });
}
