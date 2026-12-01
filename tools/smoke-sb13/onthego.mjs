// SB13 (D51): words saved before the switch-on are made on the go. A maker child opens Today: ONE background P2 for the week's missing words (cardOnly for a word
// with its own jpg); a Learn screen opened later shows the card with no second P2 for the same words; a child who cannot make asks for nothing; a week whose test is due asks for nothing.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB13*'
export default function (H) {
  const { ev, until, sleep, ok, has, style, acct, CHILD } = H;
  const S = () => H.S6;
  const q = JSON.stringify;
  const fresh = (over = {}) => Object.assign(acct.wordpics, { missing: false, on: true, makers: new Set(), paused: false, pollsToReady: 1, cardPolls: 1, noneWords: new Set(), library: new Map(), asks: [], cardOnlyAsks: [], reads: 0, images: 0, allow: null, delay: 0, limited: false, audio: new Set(), voiceCalls: [], voiceStatus: 0, voiceDelay: 0 }, over);
  const p2Calls = () => acct.calls.filter((c) => c.method === 'POST' && c.path === '/api/wordpics');
  const wait = (sel, ms = 8000) => until(`document.querySelector(${q(sel)})`, sel, ms);
  const words3 = () => ev(`(async () => { const D = await import('./js/data.js'); return D.allWords().filter((e) => !D.hasImage(e) && e.meaning && e.meaning.definition && !e.image && /^[a-z]{4,9}$/.test(e.word)).slice(0, 3).map((e) => e.word); })()`);
  const jpgWord = () => ev(`(async () => { const D = await import('./js/data.js'); const e = D.allWords().find((x) => D.hasImage(x) && x.meaning && x.meaning.definition && /^[a-z]{4,9}$/.test(x.word)); return e ? e.word : ''; })()`);
  const open = async (id, words, { day, extra } = {}) => {
    await S().openAs(S().profile(id), { ...(day ? { day } : {}), seed: () => S().seedSbsChild({ year: 4, words, ...(day ? { day } : {}), ...(extra ? { extra } : {}) }), wait: 'document.querySelector("main")' });
    await style('garden');
  };

  H.scene('SB13 on the go: a maker child opens Today: one P2 for the week\'s missing words, then Learn shows the card with no second P2 (iphone-14)', async () => {
    fresh({ makers: new Set([CHILD]) });
    acct.calls.length = 0;
    // the words are only known once the page has loaded its data, so open first with placeholder words, then rewrite the week
    await S().openAs(S().profile('iphone-14'), { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
    const three = await words3();
    const own = await jpgWord();
    ok(three.length === 3 && !!own, 'words found: ' + three + ' / ' + own);
    const all = [own, ...three];
    await S().reset();
    fresh({ makers: new Set([CHILD]) });
    await open('iphone-14', all);
    await wait('[data-room]');
    for (let i = 0; i < 40 && p2Calls().length === 0; i += 1) await sleep(150);
    await sleep(600);
    const p2 = p2Calls();
    ok(p2.length === 1, 'one P2 from Today: ' + p2.length);
    const body = JSON.parse(p2[0].body);
    ok(JSON.stringify([...body.words].sort()) === JSON.stringify([...all].sort()), 'the week\'s four words: ' + p2[0].body);
    ok(JSON.stringify(body.cardOnly) === JSON.stringify([own]), 'the jpg word is cardOnly: ' + p2[0].body);
    ok(acct.wordpics.library.get(own).status === 'missing' && acct.wordpics.library.get(three[0]).status === 'making', 'no picture for the jpg word, one started for the others');
    const text = await ev('document.querySelector("main").innerText');
    ok(!/making|limit|error|paused|maker|try again|please wait/i.test(text), 'Today says nothing about it: ' + text.slice(0, 120));
    // Learn right after: the same page load, the real prepare (no reset): no second ask
    await ev(`(async () => { const WPV = await import('./js/wordpics-views.js'); await WPV.wp().lookup(${q(all)}, { fresh: true }); await WPV.wp().lookup(${q(all)}, { fresh: true }); await WPV.prepare(${q(all)}); })()`);
    ok(p2Calls().length === 1, 'prepare (Learn) did not ask again: ' + p2Calls().length);
    const zh = await ev(`(async () => {
      const [V, Cards, I, WPV] = await Promise.all([import('./js/sbs-views.js'), import('./js/cards-doc.js'), import('./js/word-info.js'), import('./js/wordpics-views.js')]);
      V.ensureCss(); document.body.classList.add('is-sbs'); document.querySelector('main').classList.add('sbs-main');
      const words = ${q(all)};
      const entries = words.map((w) => WPV.withAccountMeaning(I.entryFor(w)));
      const cards = entries.map((e) => Cards.cardOf(e.word, e, { hidden: new Set(), ...WPV.cardExtras(e.word) }));
      window.__off = V.learnScreen(document.querySelector('main'), { cards, entries, onDone() {} });
      return cards.map((c) => (c.zh ? 'zh' : '-')).join(',');
    })()`);
    await wait('[data-card]');
    ok(zh === 'zh,zh,zh,zh', 'every card has its Chinese meaning: ' + zh);
    ok(await has('[data-cmeans] .s6-zh'), 'the Chinese meaning shows');
    ok(p2Calls().length === 1, 'still one P2 after the card is on screen: ' + p2Calls().length);
    // the real routes: the group page and a job do not ask again either
    await ev(`location.hash = '#/words/g/g1'`); await sleep(800);
    await ev(`location.hash = '#/words/g/g1/study/hello'`); await sleep(1200);
    ok(p2Calls().length === 1, 'the group page and a job did not ask again: ' + p2Calls().length);
    // each real route fires its own hook: a fresh client and an empty library before each, so only that route can have asked
    for (const route of ['#/', '#/words/g/g1', '#/words/g/g1/study/hello', '#/words/g/g1/games']) {
      await ev(`location.hash = '#/about'`); await sleep(500);
      await ev(`(async () => { const WPV = await import('./js/wordpics-views.js'); WPV.resetWordPics(); })()`);
      acct.wordpics.library.clear(); acct.wordpics.asks.length = 0; acct.calls.length = 0;
      await ev(`location.hash = ${q(route)}`);
      for (let i = 0; i < 40 && p2Calls().length === 0; i += 1) await sleep(150);
      await sleep(500);
      ok(p2Calls().length === 1, route + ' fired one P2 of its own: ' + p2Calls().length);
    }
    await S().reset();
  });

  H.scene('SB13 on the go: a child who cannot make: no P2 (iphone-14)', async () => {
    fresh({ makers: new Set() });
    acct.calls.length = 0;
    await open('iphone-14', ['build', 'earth']);
    await wait('[data-room]');
    await sleep(2500);
    ok(p2Calls().length === 0, 'no P2: ' + JSON.stringify(p2Calls()));
    ok(acct.wordpics.asks.length === 0, 'nothing was started');
    await S().reset();
  });

  H.scene('SB13 on the go: a week whose test is due asks for nothing (iphone-14)', async () => {
    fresh({ makers: new Set([CHILD]) });
    acct.calls.length = 0;
    const day = H.plus(5); // the test day of the seeded week
    await open('iphone-14', ['build', 'earth'], { day, extra: (d) => H.W.addTry(d, { id: 'due1', word: 'build', day, group: 'g1', kind: 't', tries: 0, peeks: 0, clean: true, now: Date.parse(day + 'T09:30:00') }) });
    await wait('[data-room]');
    ok(await ev(`(async () => { const [St, S, W] = await Promise.all([import('./js/study-doc.js'), import('./js/store.js'), import('./js/words-doc.js')]); return St.hiddenWords(S.readWords(), W.localDay(Date.now())).size; })()`) > 0, 'the week really is due: its words are hidden');
    await sleep(2500);
    ok(acct.calls.filter((c) => c.path.startsWith('/api/wordpics')).length === 0, 'no request at all for a due week: ' + JSON.stringify(acct.calls.filter((c) => c.path.startsWith('/api/wordpics'))));
    await S().reset();
  });
}
