// SB14 (D52): the old chapter pages (Study, Spell it out, Quick game) for an OWN chapter of typed words: the same card content as Learn the meaning (account card with its
// Chinese and the Cantonese key, else the dictionary DEFINITION only), never a dictionary example sentence, a card with no picture uses the full width, and the tab's title is the page's.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB14*'
// Sizes: 375x667 (iphone-se), 390x844 (iphone-14), 768x1024, 1180x640 (ipad-landscape-bars); garden and Night.
import * as Su from '../../site/js/setup-doc.js';

export default function (H) {
  const { ev, until, sleep, ok, has, style, shot, acct, CHILD, W, MON } = H;
  const S = () => H.S6;
  const q = JSON.stringify;
  const OID = 'sb14own';
  const TYPED = ['trumpet', 'truculent', 'trundled', 'trustful']; // not ours; Wordbright's WordNet has an example for each (below)
  const DICT = [/Liberals like to trumpet/, /truculent speech/, /streetcar trundled/, /true and trustful/, /disobeyed his supervisor/, /force and violence/];
  const fresh = (over = {}) => Object.assign(acct.wordpics, { missing: false, on: true, makers: new Set(), paused: false, pollsToReady: 1, cardPolls: 1, noneWords: new Set(), library: new Map(), asks: [], cardOnlyAsks: [], reads: 0, images: 0, allow: null, delay: 0, limited: false, audio: new Set(), voiceCalls: [], voiceStatus: 0, voiceDelay: 0 }, over);
  const card = (w) => ({ colour: 'leaf', means: 'A made-up meaning for ' + w + '.', say: 'The ' + w + ' stood at the gate.', tip: '', alt: 'A picture for ' + w, zh: { means: '一個編出嚟嘅意思', say: '呢個字企喺大門口。' } });
  const jpgWord = () => ev(`(async () => { const D = await import('./js/data.js'); const e = D.allWords().find((x) => D.hasImage(x) && x.meaning && x.meaning.definition && /^[a-z]{4,9}$/.test(x.word)); return e ? e.word : ''; })()`);
  const typedOk = () => ev(`(async () => { const I = await import('./js/word-info.js'); return ${q(TYPED)}.filter((w) => !I.findEntry(w)); })()`);
  const wait = (sel, ms = 9000) => until(`document.querySelector(${q(sel)})`, sel, ms);
  const text = () => ev('document.querySelector("main").textContent');
  const open = async (id, hash, words) => {
    await S().openAs(S().profile(id), {
      hash,
      seed: async () => {
        const doc = W.withSetup(W.emptyDoc(), Su.setOwnCopy({}, OID, { name: 'My typed words', words, src: 'typed' }, Date.parse(MON + 'T08:00:00')).setup);
        await H.seedChild(doc, MON);
        await S().setYear(4);
      },
      wait: 'document.querySelector("main")',
    });
  };
  const noDict = async (what) => { const t = await text(); for (const re of DICT) ok(!re.test(t), what + ': no dictionary sentence ' + re + ' on screen'); };
  const widths = () => ev(`[...document.querySelectorAll('.wordcard')].map((c) => { const b = c.querySelector('.wordcard__body'); const cs = getComputedStyle(c); return { id: c.id, nopic: c.classList.contains('wordcard--nopic'), w: b.getBoundingClientRect().width, inner: c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) }; })`);

  async function one(id, tablet) {
    // the words: a jpg word (a picture, two columns) and the typed ones
    await S().openAs(S().profile('iphone-14'), { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
    const jpg = await jpgWord();
    const typed = await typedOk();
    ok(!!jpg && typed.length === 4, 'words: ' + jpg + ' / ' + typed);
    const words = [jpg, ...typed];
    for (const st of ['garden', 'night']) {
      fresh({ makers: new Set([CHILD]) });
      for (const w of [typed[0], typed[1]]) acct.wordpicsSet(w, { status: 'none', card: card(w) });
      await open(id, '#/words/own/' + OID + '/study', words);
      if (tablet) await H.width(768, 1024);
      await style(st);
      // the title: once the cards are drawn it is the page's, never "Just a moment"
      await wait('[data-studylist] .wordcard');
      ok(!/Just a moment/.test(await ev('document.title')) && /My typed words/.test(await ev('document.title')), 'the title is the page\'s: ' + await ev('document.title'));
      await until('document.querySelectorAll("[data-zh]").length >= 4', 'the account\'s Chinese on the cards', 9000);
      await noDict('Study (' + id + ', ' + st + ')');
      const t = await text();
      ok(/A made-up meaning for trumpet\./.test(t) && /The trumpet stood at the gate\./.test(t), 'the account card\'s meaning and sentence');
      ok(!/Proclaim on, or as if on, a trumpet/.test(t), 'the dictionary definition is not shown when the card has one');
      ok(await ev('document.querySelectorAll("[data-zh=means][lang=zh-HK]").length') === 2 && await ev('document.querySelectorAll("[data-zh=say][lang=zh-HK]").length') === 2, 'Chinese meaning and sentence on the two cards');
      ok(await ev('document.querySelectorAll("[data-cantonese]").length') === 2, 'the Cantonese key on the two cards that have Chinese');
      ok(await ev('document.querySelector("[data-cantonese]").getBoundingClientRect().height') >= 44, 'the key is at least 44 px high');
      ok(await ev('document.querySelector("#w-' + typed[2] + ' [data-cmeans]").textContent.length') > 5, 'a typed word with no card still shows its dictionary definition');
      // the layout: no picture = the body has the card's full width; with a picture the two columns stay
      const m = await widths();
      const nopic = m.filter((x) => x.nopic);
      ok(nopic.length >= 2, 'cards with no picture: ' + nopic.map((x) => x.id));
      for (const x of nopic) ok(x.w >= x.inner - 2, x.id + ' body ' + Math.round(x.w) + ' of ' + Math.round(x.inner) + ' (' + id + ', ' + st + ')');
      const pic = m.find((x) => x.id === 'w-' + jpg);
      ok(pic && !pic.nopic && pic.w < pic.inner * 0.9, 'the word with a picture keeps its two columns: ' + JSON.stringify(pic));
      ok(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, 'no sideways scroll');
      await shot('sb14-study-' + st + '-' + id);
      // Spell it out
      await ev(`location.hash = '#/words/own/${OID}/study/${typed[0]}'`);
      await wait('.spell');
      ok(!/Just a moment/.test(await ev('document.title')), 'Spell it out: the title');
      await noDict('Spell it out');
      ok(/A made-up meaning for trumpet\./.test(await text()) && await has('.spell [data-zh=means]') && await has('.spell [data-cantonese]'), 'Spell it out: the card, its Chinese and the key');
      // Quick game: the hint
      await ev(`location.hash = '#/words/own/${OID}/quick/${typed[1]}'`);
      await wait('.hint');
      await ev('document.querySelector(".hint").open = true');
      await noDict('Quick game');
      const hint = await ev('document.querySelector(".hint__body").textContent');
      ok(/A made-up meaning for truculent\./.test(hint) && await has('.hint [data-zh=means]') && await has('.hint [data-cantonese]'), 'Quick game: the meaning, its Chinese and the key in the hint: ' + hint);
      ok(!/The truculent stood/.test(hint), 'the word is hidden in the sentence of the hint');
    }
  }
  for (const [id, tablet] of [['iphone-se', false], ['iphone-14', false], ['iphone-14', true], ['ipad-landscape-bars', false]]) {
    H.scene('SB14 study: own chapter, typed words: the card (Chinese, Cantonese key), no dictionary sentence, full-width body, the title (' + id + (tablet ? ' 768x1024' : '') + ')', () => one(id, tablet));
  }

  H.scene('SB14 study: no account card: the dictionary definition only, never its example; a curriculum chapter shows the same card (iphone-14)', async () => {
    fresh({ makers: new Set() });
    await open('iphone-14', '#/words/own/' + OID + '/study', TYPED);
    await wait('[data-studylist] .wordcard');
    await sleep(800);
    await noDict('Study, no account card');
    ok(await ev('document.querySelectorAll("[data-cmeans]").length') === 4, 'each typed word shows its definition');
    ok(await ev('document.querySelectorAll("[data-zh], [data-cantonese]").length') === 0, 'no Chinese and no key without a card');
    ok(await ev('document.querySelectorAll(".wordcard--nopic").length') === 0, 'a typed word with no sentence has no sentence card (never the dictionary one)');
    ok(!/Just a moment/.test(await ev('document.title')), 'the title');
    // a year's chapter: the card of a curriculum word with the account's Chinese
    const first = await ev(`(async () => { const D = await import('./js/data.js'); const c = D.chapters('y4')[0]; return { id: c.id, ws: c.words.map((w) => w.word), href: location.origin }; })()`).catch(() => null);
    ok(!!first, 'a Year 4 chapter');
    const slug = await ev(`(async () => { const D = await import('./js/data.js'); const c = D.chapters('y4')[0]; return c.slug || c.id; })()`);
    fresh({ makers: new Set([CHILD]) });
    const w0 = first.ws[0];
    acct.wordpicsSet(w0, { status: 'none', card: card(w0) });
    await ev(`localStorage.setItem('sb.studiedProbe','1')`);
    await ev(`location.hash = '#/y4/' + ${q(slug)} + '/study'`);
    await wait('[data-studylist] .wordcard');
    await until('document.querySelector("#w-' + w0 + ' [data-zh=means]")', 'the Chinese on a curriculum card', 9000);
    ok(await has('#w-' + w0 + ' [data-cantonese]'), 'the key on a curriculum card');
    ok(!/Just a moment/.test(await ev('document.title')), 'the title');
  });

  // ---- Fix 1 ----
  H.scene('SB14 fix 1: the chapter Quick game keeps the "Back again" pill (play.js tells it on the entry the page gave, not the enriched copy) (iphone-14)', async () => {
    fresh({ makers: new Set() });
    await open('iphone-14', '#/words/own/' + OID + '/study', TYPED);
    await wait('[data-studylist] .wordcard');
    const r = await ev(`(async () => {
      const [D, P] = await Promise.all([import('./js/data.js'), import('./js/play.js')]);
      const e = D.allWords().find((x) => /^[a-z]{4,8}$/.test(x.word) && x.meaning && x.meaning.definition);
      const main = document.querySelector('main');
      const pill = (back) => { const stop = P.runSession(main, { eyebrow: 't', title: 't', words: [e], backAgain: back, enrich: (x) => ({ ...x }), mode: 'mini', onFinish() {} }); const t = (main.querySelector('.progressline') || {}).textContent || ''; stop(); return t; };
      return { yes: pill([e]), no: pill([]) };
    })()`);
    ok(/Back again/.test(r.yes), 'a Back again word keeps its pill with enrich on: ' + r.yes);
    ok(!/Back again/.test(r.no), 'and a word that is not Back again has none: ' + r.no);
  });

  for (const st of ['garden', 'night']) {
    H.scene('SB14 fix 1: a picture that never comes: the sentence card that takes its place has the full width, the body has the full width, and the sentence shows once (iphone-se, ' + st + ')', async () => {
      await S().openAs(S().profile('iphone-14'), { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
      const typed = await typedOk();
      ok(typed.length === 4, 'typed words');
      fresh({ makers: new Set([CHILD]), pollsToReady: 1, cardPolls: 1, noneWords: new Set([typed[0]]) });
      acct.wordpicsSet(typed[0], { status: 'making', cardStatus: 'ready', card: card(typed[0]), polls: 0 });
      await open('iphone-se', '#/words/own/' + OID + '/study', typed);
      await style(st);
      await wait('[data-studylist] .wordcard');
      const id = '#w-' + typed[0];
      // the box is kept while the picture is expected; then (the picture is none) the sentence card takes its place as a direct child of the card
      await until(`document.querySelector(${q(id + ' > .pic--sentence')})`, 'the sentence card in the picture\'s place', 40000);
      const m = await ev(`(() => { const c = document.querySelector(${q(id)}); const b = c.querySelector('.wordcard__body'); const p = c.querySelector(':scope > .pic--sentence'); const cs = getComputedStyle(c); const inner = c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); return { body: b.getBoundingClientRect().width, pic: p.getBoundingClientRect().width, inner, said: c.innerText.split('The ${typed[0]} stood at the gate.').length - 1, nopic: c.classList.contains('wordcard--nopic') }; })()`);
      ok(m.body >= m.inner - 2 && m.pic >= m.inner - 2, 'body and sentence card have the full width: ' + JSON.stringify(m));
      ok(m.said === 1, 'the sentence is shown once: ' + m.said);
      await shot('sb14-fix1-giveup-' + st);
    });
  }

  H.scene('SB14 fix 1: a card that arrives after the page drew is put in place: no redraw, focus kept, the page not moved, the Spell highlight and the Cantonese key kept (iphone-se)', async () => {
    await S().openAs(S().profile('iphone-14'), { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
    const jpg = await jpgWord();
    const typed = await typedOk();
    fresh({ makers: new Set([CHILD]), delay: 4200 });
    for (const w of [typed[0], typed[1]]) acct.wordpicsSet(w, { status: 'none', card: card(w) });
    await open('iphone-se', '#/words/own/' + OID + '/study', [jpg, ...typed]);
    await wait('[data-studylist] .wordcard');
    ok(await ev('document.querySelectorAll("[data-zh]").length') === 0, 'drawn before the account answered (no Chinese yet)');
    // the child is on the third card: focus on its Hear button, the page scrolled to it
    const third = '#w-' + typed[2];
    await ev(`(() => { const c = document.querySelector(${q(third)}); window.scrollTo(0, c.getBoundingClientRect().top + scrollY - 70); const h = c.querySelector('[data-hear]'); h.focus(); h.__me = 'same'; document.querySelector('[data-studylist]').__me = 'same'; document.querySelectorAll('.wordcard').forEach((a) => { a.__me = a.id; }); })()`);
    await sleep(200);
    const before = await ev(`(() => { const c = document.querySelector(${q(third)}); return { top: c.getBoundingClientRect().top, y: scrollY, h: document.documentElement.scrollHeight }; })()`);
    await until('document.querySelectorAll("[data-zh]").length >= 4', 'the account\'s card arrives', 20000);
    await sleep(300);
    const after = await ev(`(() => { const c = document.querySelector(${q(third)}); const a = document.activeElement; return { top: c.getBoundingClientRect().top, y: scrollY, h: document.documentElement.scrollHeight, focus: a && a.__me === 'same' && a.hasAttribute('data-hear'), list: document.querySelector('[data-studylist]').__me, cards: [...document.querySelectorAll('.wordcard')].every((x) => x.__me === x.id) }; })()`);
    ok(after.h > before.h, 'the page did grow (the cards above gained their Chinese): ' + before.h + ' -> ' + after.h);
    ok(after.focus, 'focus is still on the button the child focused');
    ok(after.list === 'same' && after.cards, 'the list and every card are the same elements (no redraw)');
    ok(Math.abs(after.top - before.top) <= 2, 'the card the child is reading has not moved on screen: ' + before.top + ' -> ' + after.top);
    // Spell it out: the letter highlight and a playing Cantonese key survive a card patch
    await ev(`location.hash = '#/words/own/${OID}/study/${typed[0]}'`);
    await wait('.spell');
    await until('document.querySelector(".spell [data-cantonese]")', 'the key on Spell it out', 20000);
    const keep = await ev(`(async () => {
      const root = document.querySelector('.spell'); const key = root.querySelector('[data-cantonese]'); const word = root.querySelector('.spell__word'); const L = root.querySelectorAll('.chunked__letter');
      key.__me = 'k'; word.__me = 'w'; L[1].classList.add('is-on');
      const C = await import('./js/chapter-card.js');
      key.setAttribute('aria-pressed', 'true'); // a recording is playing
      C.patchCard(root, { ...root.__parts, text: root.__parts.text + '<p data-extra>x</p>' }, { ...root.__card, cantonese: [] }, { keyAfter: '[data-spell]' });
      const k2 = root.querySelector('[data-cantonese]');
      return { key: !!k2 && k2.__me === 'k' && k2.getAttribute('aria-pressed') === 'true', word: root.querySelector('.spell__word').__me === 'w', lit: root.querySelectorAll('.chunked__letter')[1].classList.contains('is-on'), text: !!root.querySelector('[data-extra]') };
    })()`);
    ok(keep.key, 'a Cantonese key that is playing is left alone');
    ok(keep.word && keep.lit, 'the Spell word and its highlighted letter are the same elements');
    ok(keep.text, 'the changed part was patched');
  });
}
