// SB10 FIX-1 (D43/D44/D41): real play of the owed meaning game, Learn with Enter and Space, a long meaning that must not be clipped, the ?keys=1 box,
// and a done day with nothing left. Scenes named 'SB10 D43 play: ...' etc. so 'SB10 D43*', 'SB10 D44*' and 'SB10 D41*' run this file's.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB10 D43 play*'
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const CARDS = fileURLToPath(new URL('../../tests/fixtures/sb10/cards/', import.meta.url));
const WORDS = ['guard', 'island', 'because'];
export default function (H) {
  const { scene, ev, until, sleep, ok, has, click, key, send, CHILD, CHILD2 } = H;
  const S = () => H.S6;
  const q = JSON.stringify;
  const serveCards = () => { for (const w of WORDS) { H.serve('data/cards/' + w + '.json', readFileSync(CARDS + w + '.json', 'utf8')); H.serve('assets/cards/' + w + '.svg', readFileSync(CARDS + w + '.svg', 'utf8')); } };
  const kind = () => ev('(document.querySelector("[data-sbs]") || {className: ""}).className');
  const tap = (sel) => ev(`(() => { const e = document.querySelector(${q(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`);
  const waitFor = (sel, ms = 6000) => until(`(() => { const e = document.querySelector(${q(sel)}); return !!e && !e.disabled; })()`, sel, ms);
  const press = async () => { await waitFor('[data-check]:not([disabled]), [data-next]:not([disabled])'); await tap('[data-check], [data-next]'); await sleep(720); }; // the page ignores a second tap inside RULES.ui.debounceMs
  /** Parts: tap the parts that make the word; tiles: the tile of each empty box; the typing board: its keys (the same helper as the SB6 scenes). */
  const fillWord = () => ev(`(() => {
    const root = document.querySelector('[data-sbs]'); const w = root.dataset.word;
    const gaps = [...root.querySelectorAll('.lgap[data-gap]')].filter((g) => !g.classList.contains('is-filled')).map((g) => Number(g.dataset.gap));
    if (root.querySelector('.tileboxes.is-parts')) {
      const tiles = [...root.querySelectorAll('.ltile:not(.is-used):not([disabled])')];
      const pick = (from, used) => { if (from === w.length) return []; for (let i = 0; i < tiles.length; i += 1) { const t = tiles[i].textContent.trim(); if (used.includes(i) || !w.startsWith(t, from)) continue; const rest = pick(from + t.length, [...used, i]); if (rest) return [i, ...rest]; } return null; };
      for (const i of (pick(0, []) || [])) tiles[i].click();
      return 'parts';
    }
    if (root.querySelector('.key[data-letter]')) { for (const g of gaps) { const k = root.querySelector('.key[data-letter="' + w[g].toUpperCase() + '"]'); if (k) k.click(); } return 'keys'; }
    for (const g of gaps) { const ch = w[g].toUpperCase(); const t = [...root.querySelectorAll('.ltile:not(.is-used):not([disabled])')].find((x) => x.textContent.trim().toUpperCase() === ch); if (t) t.click(); }
    return 'tiles'; })()`);
  const noteOf = () => ev(`(() => { const pid = JSON.parse(localStorage.getItem('wa.player') || 'null'); const r = pid && JSON.parse(localStorage.getItem('sb.sbs:' + pid.id) || 'null'); const n = r && r.owed && r.owed['g1|hello']; return n ? JSON.stringify(n) : ''; })()`);
  const meaningTries = async () => JSON.parse(await ev(`JSON.stringify((JSON.parse(localStorage.getItem('sb.words:${CHILD}') || '{}').results || []).filter((r) => r.j === 'q' && r.s === 'm').map((r) => r.w))`));
  const word = () => ev('(document.querySelector("article[data-card]") || { dataset: {} }).dataset.card || ""');
  /** Climb the sitting with taps until `until(kind, note)` says stop. */
  const climb = async (stop, max = 160) => {
    for (let i = 0; i < max; i += 1) {
      const k = await kind(); const note = await noteOf();
      if (stop(k, note)) return true;
      if (k.includes('prac')) { await fillWord(); await press(); await press(); }
      else if (k.includes('card') || k.includes('meet') || k.includes('ft')) await tap('[data-next]');
      else await sleep(150);
      await sleep(150);
    }
    return false;
  };
  const start = async (id = 'iphone-14') => {
    serveCards();
    await S().openAs(S().profile(id), { seed: () => S().seedSbsChild({ year: 4, words: WORDS }), wait: 'document.querySelector("main")' });
    await ev('location.hash = "#/words/g/g1/study/hello"');
    await until('document.querySelector("[data-sbs]")', 'the stone');
    await sleep(300);
  };
  const toLearn = async () => { ok(await climb((k) => k.includes('learn')), 'the sitting reaches Learn the meanings'); await sleep(300); };
  /** Answer the match: for each item try the options until it moves on (a peek is never used). */
  const playMatch = async (n = 3) => {
    for (let i = 0; i < n; i += 1) {
      await until('document.querySelector("[data-opt]")', 'a match question', 6000).catch(() => {});
      const before = await ev('(document.querySelector(".s6-word")||{textContent:""}).textContent');
      for (let k = 0; k < 3; k += 1) {
        if (!await has('[data-opt]')) break;
        await tap('[data-opt="' + k + '"]'); await tap('[data-check]'); await sleep(760);
        const now = await ev('(document.querySelector(".s6-word")||{textContent:""}).textContent');
        if (!await has('[data-opt]') || now !== before) break;
      }
    }
    await sleep(500);
  };
  const stopNow = async () => { await tap('#child-stop'); await until('document.querySelector(".s6.stopped")', 'the Stopped card'); };
  const carryOn = async () => { await tap('[data-card="0"]'); await sleep(500); };
  const finishOwed = async () => {
    for (let i = 0; i < WORDS.length; i += 1) { await until('document.querySelector("article[data-card]")', 'a card'); await tap('[data-next]'); await sleep(250); }
    await playMatch(3);
    if (process.env.DBG) console.log('after match:', await kind(), await ev('document.querySelector("main").innerText.slice(0, 200)'), await ev(`JSON.stringify((JSON.parse(localStorage.getItem('sb.words:${CHILD}') || '{}').results || []).map((r) => [r.w, r.j, r.s]))`));
  };

  scene('SB10 D43 play (a): Stop for now on the first Learn card, Carry on: the same 3 words, played to the end; 3 tries once each; the note is cleared', async () => {
    await start();
    await toLearn();
    ok(JSON.parse(await noteOf() || '{}').words.length === 3, 'the note is kept once Learn is showing: ' + await noteOf());
    const first = await word();
    await stopNow();
    await carryOn();
    await until('document.querySelector("[data-card]")', 'Learn again');
    ok((await kind()).includes('learn') && await word() === first, 'Carry on shows Learn card 1 again (' + first + ')');
    await finishOwed();
    await sleep(600);
    const tries = (await meaningTries()).sort();
    ok(JSON.stringify(tries) === JSON.stringify([...WORDS].sort()), 'three meaning tries, one each: ' + tries);
    ok(!await noteOf(), 'the note is cleared');
    await ev('location.hash = "#/"'); await until('document.querySelector("[data-room]")', 'Today');
    ok(!await has('[data-owed]'), 'Today offers nothing owed');
    await ev('location.hash = "#/words/g/g1/study/hello"'); await sleep(900);
    ok(!(await kind()).includes('learn'), 'reopening the stone shows no Learn: ' + await kind());
    await S().reset();
  });

  scene('SB10 D43 play (b): Stop during the match after 1 answer: Learn again from card 1 and no meaning try written yet', async () => {
    await start();
    await toLearn();
    for (let i = 0; i < WORDS.length; i += 1) { await tap('[data-next]'); await sleep(250); }
    await until('document.querySelector("[data-opt]")', 'the match');
    await playMatch(1);
    ok((await meaningTries()).length === 0, 'no try is written before the match ends');
    await stopNow();
    await carryOn();
    await until('document.querySelector("[data-card]")', 'Learn again');
    ok((await kind()).includes('learn'), 'Learn again');
    ok((await meaningTries()).length === 0, 'still no try written');
    await finishOwed();
    ok((await meaningTries()).length === 3, 'then three: ' + await meaningTries());
    await S().reset();
  });

  scene('SB10 D43 play (c): Stop while the cards are still loading shows the Stopped card; nothing is drawn over it', async () => {
    await start();
    await ev(`(() => { const f = window.fetch.bind(window); window.fetch = (u, ...a) => /data\\/cards\\//.test(String(u)) ? new Promise(() => {}) : f(u, ...a); return true; })()`);
    ok(await climb((k, note) => !!note), 'the sitting reaches the game (the note is kept at once)');
    await stopNow();
    await sleep(3400); // longer than the 2.5 s the cards may take
    ok(await has('.s6.stopped') && !await has('article[data-card]'), 'the Stopped card stays, no card over it: ' + await kind());
    ok(!!await noteOf(), 'the game is still owed');
    await S().reset();
  });

  scene('SB10 D43 play (d): a reload in the middle of the match shows the owed game first', async () => {
    await start();
    await toLearn();
    for (let i = 0; i < WORDS.length; i += 1) { await tap('[data-next]'); await sleep(250); }
    await until('document.querySelector("[data-opt]")', 'the match');
    await playMatch(1);
    await ev('window.__preReload = 1; setTimeout(() => location.reload(), 0); 1');
    await until('!window.__preReload && document.querySelector("[data-card]")', 'the owed game first after the reload', 12000);
    ok((await kind()).includes('learn'), 'Learn first: ' + await kind());
    await S().reset();
  });

  scene('SB10 D43 play (e): the next day Today offers "Finish your meaning game" and it leads to the game; after the finish time it does not', async () => {
    await start();
    await toLearn();
    await stopNow();
    await H.open(H.plus(1), '#/');
    await until('document.querySelector("[data-room]")', 'Today the next day', 12000);
    ok(await has('[data-owed]'), 'the owed row is on Today');
    await click('[data-owed]');
    await until('document.querySelector("[data-card]")', 'the game', 12000);
    ok((await kind()).includes('learn'), 'it leads to Learn');
    // after the day's finish time: no row (the stone says finished)
    await H.open(H.plus(1), '#/');
    await until('document.querySelector("[data-room]")', 'Today again');
    await ev(`(async () => { const St = await import('./js/store.js'); const Su = await import('./js/setup-doc.js'); const W = await import('./js/words-doc.js'); const d = St.readWords(); const s = d.setup || {}; return true; })()`);
    const set = await ev(`(() => { const k = 'sb.words:${CHILD}'; const d = JSON.parse(localStorage.getItem(k)); d.setup = d.setup || {}; d.setup.sbs = { ...(d.setup.sbs || {}), after: '00:01', at: Date.now() }; localStorage.setItem(k, JSON.stringify(d)); return JSON.stringify(d.setup.sbs); })()`);
    void set;
    await H.open(H.plus(1), '#/');
    await until('document.querySelector("[data-room]")', 'Today after the time', 12000);
    const after = await ev('[...document.querySelectorAll("[data-owed]")].length');
    const fin = /finished for today/i.test(await ev('document.querySelector("main").innerText'));
    ok(!fin || after === 0, 'when Today says spelling is finished, the owed row is not offered');
    await S().reset();
  });

  scene('SB10 D43 play (f): a second player on the same device has no note; a stop mid-sitting carries the words late, not first', async () => {
    await start();
    await toLearn();
    await stopNow();
    const other = await ev(`(async () => { const O = await import('./js/owed-doc.js'); return JSON.stringify([O.readOwed(localStorage, ${q(CHILD2)}, 'g1', 'hello'), O.readOwed(localStorage, ${q(CHILD)}, 'g1', 'hello')]); })()`);
    const [theirs, mine] = JSON.parse(other);
    ok(theirs.length === 0 && mine.length === 3, 'another player has no note: ' + other);
    await S().reset();
    // a stop BEFORE the last word: nothing is owed first; the words done so far are carried
    await start();
    ok(await climb((k) => k.includes('prac')), 'a first rung');
    // climb until the Meet card of a SECOND word shows (one word is finished), then stop at it
    let w1 = '';
    for (let i = 0; i < 160; i += 1) {
      const k = await kind();
      if (k.includes('meet')) {
        const w = await ev('document.querySelector("[data-word]").getAttribute("aria-label")');
        if (!w1) w1 = w; else if (w !== w1) break;
        await tap('[data-next]');
      } else if (k.includes('prac')) { await fillWord(); await press(); await press(); }
      else if (k.includes('card') || k.includes('ft')) await tap('[data-next]');
      await sleep(150);
    }
    ok((await kind()).includes('meet'), 'at the second word');
    await stopNow();
    const rec = await ev(`(() => { const pid = JSON.parse(localStorage.getItem('wa.player')); const r = JSON.parse(localStorage.getItem('sb.sbs:' + pid.id) || 'null'); return JSON.stringify((r && r.owed && r.owed['g1|hello']) || null); })()`);
    const n = JSON.parse(rec);
    ok(n && n.late === 1 && n.words.length >= 1 && n.words.length <= 2 && n.words.includes(w1.toLowerCase()), 'a late note with the words done so far (the first word leads): ' + rec + ' / ' + w1);
    await ev('location.hash = "#/"'); await until('document.querySelector("[data-room]")', 'Today');
    ok(!await has('[data-owed]'), 'Today does not offer a late note');
    await ev('location.hash = "#/words/g/g1/study/hello"');
    await until('document.querySelector("[data-sbs]")', 'the stone');
    await sleep(500);
    ok(!(await kind()).includes('learn'), 'the next sitting does not start with the game: ' + await kind());
    // play on to the game: the carried word is in it
    const reached = await climb((k) => k.includes('learn'));
    ok(reached, 'the sitting reaches Learn: ' + await kind() + ' | ' + await ev('document.querySelector("main").innerText.slice(0, 160)') + ' | ' + await noteOf());
    const seen = [];
    for (let i = 0; i < 3; i += 1) { seen.push(await word()); await tap('[data-next]'); await sleep(250); }
    ok(seen.length === 3 && seen.includes(JSON.parse(rec).words[0]) && new Set(seen).size === 3, 'the carried word is one of the three cards: ' + seen + ' / ' + rec);
    await S().reset();
  });

  // ---- D44: Enter and Space are Next on Learn; a long meaning is never clipped -------------------------------------------------------
  scene('SB10 D44 play: Learn: Enter and Space are Next; a 40-word meaning is not clipped at 375x667 and 320x568 (garden, night)', async () => {
    serveCards();
    await S().openAs(S().profile('iphone-14'), { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
    const long40 = Array.from({ length: 40 }, (_, i) => ['kind', 'wise', 'calm', 'warm', 'soft'][i % 5]).join(' ');
    const mount = () => ev(`(async () => {
      const [V, Cards] = await Promise.all([import('./js/sbs-views.js'), import('./js/cards-doc.js')]);
      V.ensureCss(); document.body.classList.add('is-sbs'); document.querySelector('main').classList.add('sbs-main');
      Cards.forgetCards();
      const ws = ['guard', 'island', 'because'];
      const entries = ws.map((w) => ({ word: w, chunks: [w], meaning: { definition: ${q(long40)}, example: 'The ' + w + ' is in this sentence, so you can see it.' } }));
      const cards = entries.map((e) => Cards.cardOf(e.word, e, { raw: null, hasImage: false }));
      if (window.__off) window.__off.destroy();
      window.__learnDone = false;
      window.__off = V.learnScreen(document.querySelector('main'), { cards, entries, onDone() { window.__learnDone = true; } });
      return cards[0].means.split(' ').length; })()`);
    for (const [w, h] of [[375, 667], [320, 568]]) {
      for (const st of ['garden', 'night']) {
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
        await H.style(st);
        const n = await mount();
        ok(n === 40, 'the 40-word meaning is kept whole: ' + n);
        await until('document.querySelector("[data-card]")', 'the card'); await sleep(500);
        const m = await ev(`(() => { const c = document.querySelector('[data-card]'); const nx = document.querySelector('[data-next]').getBoundingClientRect(); return { sh: c.scrollHeight, ch: c.clientHeight, nb: Math.round(nx.bottom), ih: innerHeight, txt: c.querySelector('[data-cmeans]').getBoundingClientRect().bottom <= c.getBoundingClientRect().bottom + 0.5 }; })()`);
        if (w >= 375) ok(m.sh <= m.ch + 1, 'the card is not clipped at ' + w + 'x' + h + ' in ' + st + ': ' + JSON.stringify(m));
        else ok(m.sh <= m.ch + 1 || await ev('getComputedStyle(document.querySelector("[data-card]")).overflowY') === 'auto', 'at 320x568 a long card scrolls inside itself, never cut: ' + JSON.stringify(m)); // the smallest phone: 40 words may need a scroll
        ok(m.txt && m.nb <= m.ih, 'the meaning ends inside the card and Next is in view: ' + JSON.stringify(m));
      }
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await H.style('garden');
    await mount(); await until('document.querySelector("[data-card]")', 'the card'); await sleep(300);
    ok(await ev('document.activeElement.hasAttribute("data-next")'), 'Next has focus when the card is drawn');
    await key('Enter'); await sleep(300);
    ok(await ev('document.querySelector("[data-card]").dataset.card') === 'island', 'Enter is Next (card 2)');
    await ev('document.activeElement.blur()'); // nothing focused: Space still means Next
    await key(' '); await sleep(300);
    ok(await ev('document.querySelector("[data-card]").dataset.card') === 'because', 'Space is Next with nothing focused (card 3)');
    await key(' '); await sleep(300);
    ok(await ev('window.__learnDone') === true, 'after the last card, on to the match');
    await S().reset();
  });

  scene('SB10 D41 box: ?keys=1 shows the focused element and the last key; without it nothing is drawn', async () => {
    await S().openAs(S().profile('iphone-14'), { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
    ok(!await has('[data-keysdbg]'), 'no box without ?keys=1');
    await ev('history.replaceState(null, "", "?keys=1" + location.hash)');
    await ev(`(async () => { const K = await import('./js/keys-debug.js'); return K.mountKeysDebug(); })()`);
    await sleep(150);
    ok(await has('[data-keysdbg]'), 'the box is there');
    await ev('document.querySelector("#child-menu, button, a").focus()');
    await key('q'); await sleep(150);
    const t = await ev('document.querySelector("[data-keysdbg]").textContent');
    ok(/focus: (button|a)/.test(t) && /key: q/.test(t), 'it shows the focused element and the last key: ' + t);
    ok(await ev('!document.querySelector("[data-keysdbg]").hasAttribute("style")'), 'no style attribute');
    await S().reset();
  });

  // ---- C7: a done day with nothing left to start (Usual way, the catch-up limit reached) ---------------------------------------------
  scene('SB8 D34 done: a done day with no job to start (catch-up limit, Usual way) still asks the question; both choices in view', async () => {
    const { seedChild, weekDoc, MON, plus, W } = H;
    let d = weekDoc(['build', 'earth', 'fruit', 'heart'], plus(3)); const g = W.groupById(d, 'g1');
    for (const [id, day] of [['hello', MON], ['fix', plus(3)], ['games', plus(3)]]) d = W.markStep(d, g, id, day, Date.parse(day + 'T09:00:00'));
    await seedChild(d, plus(3));
    await H.open(plus(3), '#/');
    await until('document.querySelector("[data-room]")', 'Today');
    const room = await ev('document.querySelector("[data-room]").getAttribute("data-room")');
    const choices = await has('[data-choices]');
    const start = await has('[data-nextjob], [data-startnext]');
    console.log('  · room=' + room + ' choices=' + choices + ' startNext=' + start);
    ok(choices || room !== 'done', 'a done day with nothing left to start asks "What would you like to do?" (room ' + room + ')');
    if (choices) {
      const b = await ev('(() => { const e = document.querySelector("[data-choices]").getBoundingClientRect(); return { b: e.bottom, ih: innerHeight }; })()');
      ok(b.b <= b.ih, 'both choices in view');
      ok(!start, 'no "Start tomorrow\'s job" when no job is left to start');
    }
  });
}
