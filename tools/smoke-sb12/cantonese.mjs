// SB12 (D50): Traditional Chinese (Hong Kong) on the Learn card and the match Peek card, and the Cantonese key, against the fake account (contract v3).
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB12*'
// Sizes: 375x667 (iphone-se), 390x844 (iphone-14), 1180x640 (ipad-landscape-bars); garden and Night.
export default function (H) {
  const { ev, until, sleep, ok, has, click, style, shot, acct, CHILD } = H;
  const S = () => H.S6;
  const q = JSON.stringify;
  const SIZES = ['iphone-se', 'iphone-14', 'ipad-landscape-bars'];
  const TOL = 0.5;
  const fresh = (over = {}) => Object.assign(acct.wordpics, { missing: false, on: true, makers: new Set(), paused: false, pollsToReady: 1, noneWords: new Set(), library: new Map(), asks: [], reads: 0, images: 0, allow: null, delay: 0, limited: false, audio: new Set(), voiceCalls: [], cardOnlyAsks: [], voiceStatus: 0, voiceDelay: 0 }, over);
  const wait = (sel, ms = 8000) => until(`document.querySelector(${q(sel)})`, sel, ms);
  const p2Calls = () => acct.calls.filter((c) => c.method === 'POST' && c.path === '/api/wordpics');
  const noJpgWords = () => ev(`(async () => { const D = await import('./js/data.js'); return D.allWords().filter((e) => !D.hasImage(e) && e.meaning && e.meaning.definition && !e.image && /^[a-z]{4,9}$/.test(e.word)).slice(0, 3).map((e) => e.word); })()`);
  const jpgWord = () => ev(`(async () => { const D = await import('./js/data.js'); const e = D.allWords().find((x) => D.hasImage(x) && x.meaning && x.meaning.definition && /^[a-z]{4,9}$/.test(x.word)); return e ? e.word : ''; })()`);
  const card = (w, over = {}) => ({ colour: 'leaf', means: 'A made-up meaning for ' + w + '.', say: 'The ' + w + ' stood at the gate.', tip: '', alt: 'A picture for ' + w, zh: { means: '一個編出嚟嘅意思', say: '呢個字企喺大門口。' }, ...over });
  const seed = (words, over = {}) => words.forEach((w) => acct.wordpicsSet(w, { status: 'none', card: card(w, over) }));
  const mount = (which, words, hidden = []) => ev(`(async () => {
    const [V, Cards, I, WPV] = await Promise.all([import('./js/sbs-views.js'), import('./js/cards-doc.js'), import('./js/word-info.js'), import('./js/wordpics-views.js')]);
    V.ensureCss(); document.body.classList.add('is-sbs'); document.querySelector('main').classList.add('sbs-main');
    const words = ${q(words)};
    if (${q(which)} === 'learn') { WPV.resetWordPics(); await WPV.prepare(words); }
    const entries = words.map((w) => WPV.withAccountMeaning(I.entryFor(w)));
    const cards = entries.map((e) => Cards.cardOf(e.word, e, { hidden: new Set(${q(hidden)}), ...WPV.cardExtras(e.word) }));
    const main = document.querySelector('main');
    if (window.__off) window.__off.destroy();
    if (${q(which)} === 'learn') window.__off = V.learnScreen(main, { cards, entries, onDone() { window.__learnDone = true; } });
    else {
      const items = entries.map((e) => ({ entry: e, options: ['Right: ' + e.word, 'Other one', 'Third one'], correct: 0 }));
      window.__off = V.thenGame(main, { items, cards, ms: 5000, onDone(r) { window.__results = r; } });
    }
    return cards.map((c) => c.cantonese.join('+') || '-').join(',');
  })()`);
  const live = async () => (await ev('innerHeight')) - await ev(`parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-reserve')) || 0`);
  const open = async (id, st) => {
    const p = S().profile(id);
    await S().openAs(p, { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
    if (st) await style(st);
  };
  const bottom = (sel) => ev(`(() => { const e = document.querySelector(${q(sel)}); return e ? e.getBoundingClientRect().bottom : -1; })()`);
  const inView = async (sels, what) => { const l = await live(); for (const s of sels) { const b = await bottom(s); ok(b > 0 && b <= l + TOL, what + ': ' + s + ' bottom ' + b + ' within ' + l); } };

  for (const id of SIZES) {
    H.scene('SB12 zh: a maker child: English then Chinese on the Learn card, the Cantonese key plays two P4 requests in order (' + id + ')', async () => {
      await open(id);
      for (const st of ['garden', 'night']) {
        await style(st);
        const words = await noJpgWords();
        ok(words.length === 3, 'three words: ' + words);
        fresh({ makers: new Set([CHILD]) });
        seed(words);
        const keys = await mount('learn', words);
        await wait('[data-card]');
        ok(keys === 'means+say,means+say,means+say', 'a maker: the key plays both: ' + keys);
        const means = await ev('[...document.querySelectorAll("[data-cmeans] p")].map((p) => p.lang + "|" + p.innerText).join("#")');
        ok(/^\|A made-up meaning for .*#zh-HK\|一個編出嚟嘅意思$/.test(means), 'English meaning, then the Chinese meaning: ' + means);
        const say = await ev('[...document.querySelectorAll("[data-csay] p")].map((p) => p.lang + "|" + p.innerText).join("#")');
        ok(/^\|The .* stood at the gate\.#zh-HK\|呢個字企喺大門口。$/.test(say), 'English sentence, then the Chinese one: ' + say);
        ok(await ev('(() => { const z = document.querySelector("[data-cmeans] .s6-zh"); const e = document.querySelector("[data-cmeans] p"); const cs = getComputedStyle(z); return parseFloat(cs.fontSize) < parseFloat(getComputedStyle(e).fontSize) && cs.color !== getComputedStyle(e).color; })()'), 'smaller, in its own colour');
        const lab = await ev('(() => { const b = document.querySelector("[data-cantonese]"); return b.innerText.trim() + "|" + b.getAttribute("aria-label"); })()');
        ok(lab === 'Cantonese|Hear it in Cantonese', 'the key: ' + lab);
        await sleep(800);
        await inView(['[data-next]', '[data-hearcard]', '[data-cantonese]'], 'Next, Hear and Cantonese in view above the bar (' + id + ', ' + st + ')');
        ok(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, 'no sideways scroll');
        ok(await ev('document.querySelector("[data-cantonese]").getBoundingClientRect().height') >= 44, 'the key is at least 44 px high');
        await shot('sb12-learn-' + st + '-' + id);
        acct.calls.length = 0; acct.wordpics.voiceCalls.length = 0;
        await click('[data-cantonese]');
        await until(`document.querySelector("[data-cantonese]").getAttribute("aria-pressed") === "false"`, 'the key is released when it ends', 12000);
        const calls = acct.wordpics.voiceCalls;
        ok(calls.length === 2 && calls[0].part === 'means' && calls[1].part === 'say' && calls.every((c) => c.word === words[0] && /^[0-9a-f]{8}$/.test(c.v)), 'two P4 requests, meaning then sentence: ' + JSON.stringify(calls));
        ok(await ev('document.activeElement && document.activeElement.hasAttribute("data-next")'), 'focus is on Next after Cantonese: ' + await ev('document.activeElement && document.activeElement.outerHTML.slice(0, 80)'));
        ok(!await ev('document.querySelector("[data-next]").disabled'), 'Next works');
        if (st === 'night') { // a second press stops it
          acct.wordpics.voiceDelay = 1500;
          await click('[data-cantonese]');
          ok(await ev('document.querySelector("[data-cantonese]").getAttribute("aria-pressed")') === 'true', 'pressed while it waits');
          await click('[data-cantonese]');
          ok(await ev('document.querySelector("[data-cantonese]").getAttribute("aria-pressed")') === 'false', 'a second press stops it');
          acct.wordpics.voiceDelay = 0;
        }
        // the match Peek card
        await mount('then', words);
        await wait('[data-options]');
        await click('[data-peekbtn]'); await sleep(400);
        await wait('[data-peekcard] [data-cantonese]', 6000);
        ok(await has('[data-peekcard] [data-cmeans] [lang="zh-HK"]') && await has('[data-peekcard] [data-csay] [lang="zh-HK"]'), 'the Peek card has the Chinese too');
        ok(!await has('[data-peekcard] [data-hearcard]'), 'no Hear on the Peek card, as before');
        await sleep(400);
        await inView(['[data-peekcard] [data-cantonese]'], 'Cantonese on the Peek card (' + id + ', ' + st + ')');
        await shot('sb12-peek-' + st + '-' + id);
        await until('!document.querySelector("[data-peekcard]")', 'the Peek card goes again', 15000);
      }
      await S().reset();
    });
  }

  H.scene('SB12 zh: a child who cannot make: no key without a saved recording; with one, a key that plays only what is saved (iphone-14)', async () => {
    await open('iphone-14', 'garden');
    const words = await noJpgWords();
    fresh({ makers: new Set() });
    seed(words);
    ok(await mount('learn', words) === '-,-,-', 'nothing saved: no key on any card');
    await wait('[data-card]');
    ok(!await has('[data-cantonese]'), 'no Cantonese key on the page');
    ok(await has('[data-cmeans] [lang="zh-HK"]'), 'the Chinese is still on the card (reading is for everyone)');
    ok(p2Calls().length === 0, 'no P2');
    const v = await ev(`(async () => { const W = await import('./js/wordpics-views.js'); return W.wp().card(${q(words[0])}).v; })()`);
    acct.wordpics.audio.add(words[0] + '.' + v + '.means');
    const keys = await mount('learn', words);
    ok(keys === 'means,-,-', 'the first card has a key for the saved meaning only: ' + keys);
    await wait('[data-cantonese]');
    acct.wordpics.voiceCalls.length = 0;
    await click('[data-cantonese]');
    await until(`document.querySelector("[data-cantonese]").getAttribute("aria-pressed") === "false"`, 'released', 12000);
    ok(acct.wordpics.voiceCalls.length === 1 && acct.wordpics.voiceCalls[0].part === 'means' && acct.wordpics.voiceCalls[0].maker === false, 'one P4, the saved meaning: ' + JSON.stringify(acct.wordpics.voiceCalls));
    // a card the account sent with no Chinese is English only
    fresh({ makers: new Set([CHILD]) });
    seed(words, { zh: { means: 'guard', say: 'no' } });
    ok(await mount('learn', words) === '-,-,-', 'bad Chinese: English only, no key');
    await wait('[data-card]');
    ok(!await has('[lang="zh-HK"]') && !await has('[data-cantonese]'), 'nothing Chinese on the card');
    await S().reset();
  });

  H.scene('SB12 zh: a failed recording stops quietly (iphone-14)', async () => {
    H.allowLog(/api\/wordpics/);
    await open('iphone-14', 'garden');
    const words = await noJpgWords();
    fresh({ makers: new Set([CHILD]), voiceStatus: 503 });
    seed(words);
    await mount('learn', words);
    await wait('[data-cantonese]');
    await click('[data-cantonese]');
    await until(`document.querySelector("[data-cantonese]").getAttribute("aria-pressed") === "false"`, 'released', 8000);
    ok(acct.wordpics.voiceCalls.length === 1, 'one try, then quiet: ' + acct.wordpics.voiceCalls.length);
    ok(!/error|sorry|wrong|try again/i.test(await ev('document.querySelector("main").innerText')), 'no message');
    await S().reset();
  });

  H.scene('SB12 zh: a word with its own jpg is asked for card-only; nothing waits for a picture (iphone-14)', async () => {
    await open('iphone-14', 'garden');
    const own = await jpgWord();
    const others = await noJpgWords();
    ok(!!own, 'a word with its own jpg: ' + own);
    fresh({ makers: new Set([CHILD]) });
    acct.calls.length = 0;
    const words = [own, others[0]];
    await mount('learn', words);
    await wait('[data-card]');
    const p2 = p2Calls();
    ok(p2.length === 1, 'one P2: ' + p2.length);
    const body = JSON.parse(p2[0].body);
    ok(body.words.includes(own) && JSON.stringify(body.cardOnly) === JSON.stringify([own]), 'the jpg word is cardOnly, the other is not: ' + p2[0].body);
    ok(acct.wordpics.library.get(own).status === 'missing', 'no picture was started for it');
    ok(await ev('document.querySelector("[data-cardimg]") ? document.querySelector("[data-cardimg]").getAttribute("src").startsWith("assets/images/") : false'), 'its own jpg shows');
    await S().reset();
  });

  H.scene('SB12 zh: a sentence the test guard hides takes its Chinese with it (iphone-14)', async () => {
    await open('iphone-14', 'garden');
    const words = await noJpgWords();
    fresh({ makers: new Set([CHILD]) });
    seed(words);
    await mount('learn', words, ['stood']);
    await wait('[data-card]');
    ok(await has('[data-cmeans] [lang="zh-HK"]'), 'the Chinese meaning stays');
    const txt = await ev('document.querySelector("main").innerText');
    ok(!/stood/.test(txt), 'the hidden English sentence is not shown');
    ok(!await has('[data-csay] [lang="zh-HK"]') && !/呢個字企喺大門口/.test(txt), 'neither is its Chinese');
    ok(await ev('document.querySelector("[data-cantonese]") !== null'), 'the key stays (the meaning)');
    acct.wordpics.voiceCalls.length = 0;
    await click('[data-cantonese]');
    await until(`document.querySelector("[data-cantonese]").getAttribute("aria-pressed") === "false"`, 'released', 12000);
    ok(acct.wordpics.voiceCalls.length === 1 && acct.wordpics.voiceCalls[0].part === 'means', 'only the meaning is spoken: ' + JSON.stringify(acct.wordpics.voiceCalls));
    await S().reset();
  });

  // the longest text the account may send: 30 + 40 characters of Chinese, a 16-word meaning and a 13-word sentence (the phone rule on both cards)
  const LONG_ZH = { means: Array.from('守衛係保護地方或者人嘅人佢成日企喺大門口睇住啲人出入'.repeat(2)).slice(0, 30).join(''), say: Array.from('呢個字企喺大門口望住所有行過嘅人同埋細路仔佢哋都好鍾意佢嘅大笑聲'.repeat(2)).slice(0, 40).join('') };
  const longCard = (w) => card(w, { means: 'A person or thing that looks after a place and keeps everyone inside it safe from harm every day.', say: 'Every morning the ' + w + ' stood by the big old gate and waved at all the children.', zh: LONG_ZH });
  for (const id of SIZES) {
    H.scene('SB12 zh: the longest Chinese (30 + 40 characters) and long English: Learn and Peek cards keep Next, Hear and Cantonese above the bar (' + id + ')', async () => {
      await open(id);
      for (const st of ['garden', 'night']) {
        await style(st);
        const words = await noJpgWords();
        fresh({ makers: new Set([CHILD]) });
        words.forEach((w) => acct.wordpicsSet(w, { status: 'none', card: longCard(w) }));
        ok(Array.from(LONG_ZH.means).length === 30 && Array.from(LONG_ZH.say).length === 40, 'the text is 30 + 40 characters');
        ok(await mount('learn', words) === 'means+say,means+say,means+say', 'the long Chinese is accepted');
        await wait('[data-card]');
        ok(await has('[data-cmeans] [lang="zh-HK"]') && await has('[data-csay] [lang="zh-HK"]'), 'both Chinese lines are there');
        await sleep(800);
        await inView(['[data-next]', '[data-hearcard]', '[data-cantonese]'], 'Learn, long text (' + id + ', ' + st + ')');
        ok(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, 'no sideways scroll');
        ok(await ev('(() => { const c = document.querySelector("[data-card]"); return c.scrollWidth <= c.clientWidth + 1; })()'), 'the card does not spill sideways');
        await shot('sb12-long-learn-' + st + '-' + id);
        await mount('then', words);
        await wait('[data-options]');
        await click('[data-peekbtn]'); await sleep(500);
        await wait('[data-peekcard] [data-cantonese]', 6000);
        await sleep(300);
        await inView(['[data-peekcard] [data-cantonese]'], 'Peek, long text (' + id + ', ' + st + ')');
        await shot('sb12-long-peek-' + st + '-' + id);
        await until('!document.querySelector("[data-peekcard]")', 'the Peek card goes again', 15000);
      }
      await S().reset();
    });
  }

  H.scene('SB12 zh: the Peek stays open while Cantonese plays, then closes; a failed recording lets it close as usual (iphone-14)', async () => {
    H.allowLog(/api\/wordpics/);
    await open('iphone-14', 'garden');
    const words = await noJpgWords();
    fresh({ makers: new Set([CHILD]), voiceDelay: 3000 }); // two recordings of about 3 s each: more than the Peek's own 5 s
    seed(words);
    await mount('learn', words); // looks the cards up (as the real flow does before the match)
    await mount('then', words);
    await wait('[data-options]');
    await click('[data-peekbtn]');
    await wait('[data-peekcard] [data-cantonese]', 6000);
    const t0 = Date.now();
    await click('[data-peekcard] [data-cantonese]');
    ok(await ev('document.querySelector("[data-cantonese]").getAttribute("aria-pressed")') === 'true', 'playing');
    await sleep(Math.max(0, 5600 - (Date.now() - t0)) + 500);
    ok(await has('[data-peekcard]'), 'the Peek is still open after its own 5 s, while the audio plays');
    await until('!document.querySelector("[data-peekcard]")', 'the Peek closes after the audio', 15000);
    ok(Date.now() - t0 < 20000, 'well inside the 20 s cap');
    ok(acct.wordpics.voiceCalls.length === 2 && acct.wordpics.voiceCalls[0].part === 'means' && acct.wordpics.voiceCalls[1].part === 'say', 'both recordings were fetched: ' + JSON.stringify(acct.wordpics.voiceCalls));
    ok(await ev('document.querySelector("[data-peekbtn]") && !document.querySelector("[data-peekbtn]").disabled'), 'the Peek button is free again, the options unlocked');
    ok(await ev('[...document.querySelectorAll("[data-opt]")].every((b) => !b.disabled)'), 'options unlocked');
    // a failed recording (it does not arrive in 4 s): the Peek closes by itself at its usual time
    acct.wordpics.voiceCalls.length = 0;
    acct.wordpics.voiceDelay = 6000;
    await mount('then', words);
    await wait('[data-options]');
    await click('[data-peekbtn]');
    await wait('[data-peekcard] [data-cantonese]', 6000);
    await click('[data-peekcard] [data-cantonese]');
    await until('!document.querySelector("[data-peekcard]")', 'the Peek still closes', 12000);
    acct.wordpics.voiceDelay = 0;
    await S().reset();
  });
}
