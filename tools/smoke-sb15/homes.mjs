// SB15 (D54, D54b): the tile homes, Change user, the Menu, the first-time guide and Add to Home Screen.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB15*'
// Sizes: 375x667, 390x844, 820x1180, 1180x820, 1180x640, 1440x900; garden and night.
export default function (H) {
  const { ev, until, sleep, ok, has, text, click, key, acct, shot, CHILD, CHILD2, ADULT, W, MON, plus, weekDoc, studied, signedOutBlank, seedChild } = H;
  const S = () => H.S6;
  const q = JSON.stringify;
  const WORDS = ['build', 'earth', 'fruit', 'heart'];
  const adultMe = { signedIn: true, kind: 'parent', id: ADULT, displayName: 'Sam', role: 'parent', playingAs: null };
  const KIDS2 = [{ id: CHILD, nickname: 'Robin', year: 4, avatar: null }, { id: CHILD2, nickname: 'Wren', year: 6, avatar: null }];
  const setKids = (list) => { acct.children = (id) => (id === ADULT ? list : []); };
  const sizes = () => {
    const base = S().profile('desktop');
    return ['iphone-se', 'iphone-14', 'ipad-portrait', 'ipad-landscape', 'ipad-landscape-bars'].map((id) => S().profile(id)).concat([{ ...base, id: 'desk-1440x900', w: 1440, h: 900 }]);
  };
  const box = (sel) => ev(`(() => { const e = document.querySelector(${q(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return { x: r.left, y: r.top, w: r.width, h: r.height, b: r.bottom, r: r.right, vis: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' }; })()`);
  const overflow = () => ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  const reserveOf = (p) => (p.w < 700 ? p.reserve : 0); // the phone rule: Start and the tiles end above the browser's bar
  const WANT = (p, label) => label + ' @' + p.w + 'x' + p.h;

  async function eachSize(fn) {
    try {
      for (const p of sizes()) for (const st of ['garden', 'night']) await fn(p, st);
    } finally { await S().reset(); }
  }
  async function openChild(p, st, { hash = '#/', doc } = {}) {
    await S().openAs(p, { night: st === 'night', hash, seed: () => (doc ? seedChild(doc, MON) : S().seedNormalChild({ year: 4, words: WORDS })), wait: 'document.querySelector("[data-room]")' });
  }
  async function openAdult(p, st, { kids = KIDS2, docs = null, hash = '#/', day = plus(2) } = {}) {
    await S().openAs(p, { night: st === 'night', hash, day, seed: async () => {
      await signedOutBlank(day);
      acct.who = adultMe;
      setKids(kids);
      for (const [id, d] of (docs || [])) acct.put(id, 'spellbright', 'words', d);
    }, wait: 'document.querySelector("[data-parent-home]")' });
  }
  // Robin is on track on plus(2) (the jobs of the first three days are done); Wren has no week, so Wren needs the grown-up and comes first
  const childWeek = () => { let d = weekDoc(WORDS, plus(5)); const g = W.groupById(d, 'g1'); for (const [i, st] of ['hello', 'fix', 'games'].entries()) d = W.markStep(d, g, st, plus(i), Date.parse(plus(i) + 'T09:00:00')); return d; };

  H.scene('SB15 child home: Today and Start, six tiles, Change user and Menu in view and 44 px, at every size, garden and night', async () => {
    await eachSize(async (p, st) => {
      const w = WANT(p, st);
      await openChild(p, st);
      ok(await has('[data-today] [data-job]') && /Hello, Robin!/.test(await text('h1')), w + ': Today tile with the job, and the greeting');
      const start = await box('.hm-today__start');
      const today = await box('[data-today]');
      ok(start && start.vis && start.h >= 44 && start.b <= p.h - reserveOf(p) + 1, w + ': Start in view' + JSON.stringify(start));
      ok(today && today.r <= p.w + 1 && today.x >= -1, w + ': the Today tile inside the screen');
      ok(await ev('document.querySelectorAll("[data-tile]").length') === 6, w + ': six tiles');
      const tiles = await box('.hm-tiles');
      ok(tiles && tiles.vis && tiles.b <= p.h - reserveOf(p) + 1, w + ': the tiles end above the bar: ' + JSON.stringify(tiles) + ' h=' + p.h);
      const every = await ev('[...document.querySelectorAll("[data-tile]")].every((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth; })');
      ok(every, w + ': every tile is 44 px and inside the screen');
      for (const sel of ['#child-switch', '#child-menu']) {
        const b = await box(sel);
        ok(b && b.vis && b.w >= 44 && b.h >= 44 && b.y >= 0 && b.b <= p.h && b.r <= p.w + 1, w + ': ' + sel + ' in view and 44 px ' + JSON.stringify(b));
      }
      ok(/Hi, Robin/.test(await text('#child-who')) && /Change user/.test(await text('#child-switch')), w + ': Hi, Robin and Change user');
      ok((await ev('document.querySelector("#child-switch").getAttribute("href")')).includes('/play?return='), w + ': Change user goes to the account\'s Who is playing? page');
      ok(await overflow() <= 1, w + ': no sideways scroll');
      // the home names no word of the week (a test may be due: no hidden word anywhere)
      ok(await ev('(() => { const t = document.querySelector("main").innerText.toLowerCase(); return !' + q(WORDS) + '.some((w) => new RegExp("\\\\b" + w + "\\\\b").test(t)); })()'), w + ': the week\'s words are not on the home');
      const big = await ev('[".hm-today__start", ".hm-tile__ico"].every((s) => [...document.querySelectorAll(s)].every((e) => e.getBoundingClientRect().height >= 47))');
      ok(big, w + ': Start and the round tiles are at least 47 px high');
      if (p.id === 'iphone-14' || p.id === 'ipad-landscape') await shot('sb15-child-' + p.id + '-' + st);
    });
  });

  // MUST (check): the big Start pill sits over the Today tile and must pass the tap to the tile's link
  H.scene('SB15 child home: tapping the Start pill opens the job (the tap is not swallowed)', async () => {
    try {
      for (const id of ['iphone-se', 'iphone-14', 'ipad-landscape-bars']) {
        const p = S().profile(id);
        await openChild(p, 'garden');
        const c = await ev('(() => { const r = document.querySelector(".hm-today__start").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
        const hit = await ev(`(() => { const e = document.elementFromPoint(${c.x}, ${c.y}); return !!(e && e.closest('[data-job], .today__big')); })()`);
        ok(hit, id + ': the tap on Start lands on the Today link');
        await ev(`document.elementFromPoint(${c.x}, ${c.y}).click()`);
        await sleep(300);
        ok(await ev('location.hash') !== '#/', id + ': tapping Start leaves the home for the job: ' + await ev('location.hash'));
      }
    } finally { await S().reset(); }
  });

  H.scene('SB15 child home: two columns in landscape, one column on a phone and a tall iPad', async () => {
    await eachSize(async (p, st) => {
      if (st !== 'garden') return;
      await openChild(p, st);
      const t = await box('[data-today]');
      const tiles = await box('.hm-tiles');
      const twoCols = (p.w >= 1100) || (p.w >= 820 && p.h <= 1000);
      if (twoCols) ok(tiles.x >= t.r - 1 && Math.abs(t.w - 440) <= 2 && tiles.y < t.b, WANT(p, 'garden') + ': Today at 440 px on the left, the tiles on the right ' + JSON.stringify({ t, tiles }));
      else ok(tiles.y >= t.b - 1 && t.w <= 640 + 1, WANT(p, 'garden') + ': one column, at most 640 px ' + JSON.stringify({ t, tiles }));
      if (p.w >= 1280) ok(t.w + (tiles.w) <= 1240, WANT(p, 'garden') + ': the boards are at most 1240 px');
    });
  });

  H.scene('SB15 child home: a streak line only from two days in a row, counted from the stored tries', async () => {
    const p = S().profile('iphone-14');
    await openChild(p, 'garden');
    ok(!await has('[data-streak]'), 'no tries: no streak line');
    let d = weekDoc(WORDS, plus(5));
    for (const [i, day] of [plus(-2), plus(-1), MON].entries()) d = W.addTry(d, { id: 'sk' + i, word: 'build', day, group: 'g1', kind: 'p', tries: 0, peeks: 0, clean: true, now: Date.parse(day + 'T10:00:00') });
    await openChild(p, 'garden', { doc: d });
    ok(await has('[data-streak]') && /3 days in a row!/.test(await text('[data-streak]')), 'three days: ' + await text('[data-streak]'));
    await S().reset();
  });

  H.scene('SB15 child home: the test notice sits on the Today tile, and no hidden word is anywhere', async () => {
    const d = W.createGroup(studied(weekDoc(WORDS, plus(5)), 'g1', plus(1)), { id: 'g2', name: 'Week two', test: plus(12), words: ['guard', 'bury', 'busy', 'calendar'], today: MON, now: Date.parse(MON + 'T09:30:00') }).doc;
    for (const p of sizes()) {
      await S().openAs(p, { day: plus(5), seed: async () => { await seedChild(d, plus(5)); await ev('localStorage.setItem("sb.week:' + CHILD + '","g2")'); await ev('localStorage.setItem("sb.year:' + CHILD + '","4")'); }, wait: 'document.querySelector("[data-room]")' });
      const w = WANT(p, 'garden');
      ok(await has('[data-today] [data-taketest]') && /Your test for Week one is ready\./.test(await text('[data-taketest]')) && /Take the test/.test(await text('[data-taketest]')), w + ': the notice and Take the test are on the Today tile: ' + await text('[data-taketest]'));
      ok((await ev('document.querySelector("[data-taketest]").getAttribute("href")')) === '#/words/g/g1/test', w + ': it goes to Week one\'s test');
      const t = await ev('document.body.innerText.toLowerCase() + " " + [...document.querySelectorAll("[aria-label],[title]")].map((e) => (e.getAttribute("aria-label") || "") + (e.title || "")).join(" ").toLowerCase()');
      ok(!WORDS.some((x) => t.includes(x)), w + ': no word of the week whose test is due is anywhere');
      ok(await has('.hm-tile--lock[data-tile=spellbright]') && await has('.hm-tile--lock[data-tile=meanings]'), w + ': the chapters and Meanings are shut until the test is done');
      ok(await has('[data-tile=wordbright]:not(.hm-tile--lock)'), w + ': Wordbright stays open');
    }
    await S().reset();
  });

  H.scene('SB15 child Menu: picture, Day / Night / Voice / Help, Change user, More practice, All games, Sign out; focus rules', async () => {
    for (const id of ['iphone-14', 'ipad-landscape']) {
      const p = S().profile(id);
      acct.who = { ...acct.who };
      await openChild(p, 'garden');
      ok(!await has('.hm-menu'), id + ': the Menu starts shut');
      await click('#child-menu');
      await until('document.querySelector("#child-sheet.hm-menu")', 'the Menu');
      ok(await ev('document.querySelector("#child-sheet").getAttribute("role") === "dialog" && document.querySelector("#child-sheet").getAttribute("aria-modal") === "true"'), id + ': a modal dialog');
      ok(await ev('document.activeElement.hasAttribute("data-close")'), id + ': focus is on Close');
      ok(await ev('document.querySelector("main").hasAttribute("inert") && document.querySelector(".topbar").hasAttribute("inert")'), id + ': the page behind is inert');
      ok(await ev('[...document.querySelectorAll("#child-sheet .hm-mtile")].map((e) => e.textContent.trim()).join()') === 'Day,Night,Voice,Help', id + ': four tiles');
      ok(await has('#child-sheet .hm-mhead .hm-face') && await ev('document.querySelector("#child-sheet .hm-mhead .hm-face").getAttribute("alt") === "" || document.querySelector("#child-sheet .hm-mhead .hm-face").getAttribute("aria-hidden") === "true"'), id + ': the picture (alt empty, the name is beside it)');
      const rows = await ev('[...document.querySelectorAll("#child-sheet .hm-mrow")].map((e) => e.querySelector("b").textContent)');
      ok(['Change user', 'More practice', 'All games'].every((r) => rows.includes(r)), id + ': rows ' + rows);
      ok((await ev('document.querySelector("#child-sheet [data-row=switch]").getAttribute("href")')).includes('/play?return='), id + ': Change user = the account\'s page');
      ok(/Sign out/.test(await text('#child-sheet .hm-signout')) && /Signs out of every Waystead game on this device/.test(await text('#child-sheet .hm-signout')) && (await ev('document.querySelector("#child-sheet [data-signout]").getAttribute("href")')).includes('/signout?return='), id + ': Sign out says what it does');
      ok(await ev('[...document.querySelectorAll("#child-sheet a, #child-sheet button")].every((e) => e.getBoundingClientRect().height >= 44)'), id + ': every control 44 px');
      const sheet = await box('#child-sheet');
      if (p.w < 600) ok(Math.abs(sheet.b - p.h) <= 2, id + ': a bottom sheet on a phone');
      await click('#child-sheet [data-look=night]');
      ok(await ev('document.documentElement.getAttribute("data-style")') === 'night' && await ev('document.querySelector("#child-sheet [data-look=night]").getAttribute("aria-pressed")') === 'true', id + ': Night sets the night style');
      ok(await has('#child-sheet [data-look=system]'), id + ': Match device stays reachable');
      await click('#child-sheet [data-look=day]');
      ok(await ev('document.documentElement.getAttribute("data-style")') !== 'night', id + ': Day brings the day style back');
      for (let i = 0; i < 14; i += 1) { await key('Tab'); ok(await ev('!!document.activeElement.closest("#child-sheet")'), id + ': Tab stays in the Menu (' + i + ')'); }
      await key('Escape');
      await sleep(80);
      ok(!await has('#child-sheet') && await ev('document.activeElement.id') === 'child-menu' && !await ev('document.querySelector("main").hasAttribute("inert")'), id + ': Escape closes, focus back on Menu, nothing inert');
      await click('#child-menu');
      await until('document.querySelector("#child-sheet")', 'the Menu');
      await click('#child-sheet [data-close]');
      ok(!await has('#child-sheet') && await ev('document.activeElement.id') === 'child-menu', id + ': Close closes');
    }
    await S().reset();
  });

  H.scene('SB15 child home: the account\'s picture shows in the bar, else a neutral circle with the first letter', async () => {
    const p = S().profile('iphone-14');
    await openChild(p, 'garden');
    ok(await has('#child-who .hm-face--plain') && /^R$/.test(await text('#child-who .hm-face--plain')), 'no picture: the circle with R');
    await S().openAs(p, { seed: async () => { await S().seedNormalChild({ year: 4, words: WORDS }); acct.who = { ...acct.who, avatar: 'ottie' }; }, wait: 'document.querySelector("[data-room]")' });
    await until('document.querySelector("#child-who img.hm-face")', 'the picture', 6000);
    ok(await ev('document.querySelector("#child-who img.hm-face").getAttribute("alt")') === '', 'the account\'s picture, alt empty (the name is beside it)');
    await S().reset();
  });

  H.scene('SB15 adult home: This week, six tiles, three game buttons, Change user and Menu, at every size, garden and night', async () => {
    await eachSize(async (p, st) => {
      const w = WANT(p, st);
      await openAdult(p, st, { docs: [[CHILD, childWeek()]] });
      ok(/Hello, Sam/.test(await text('.hm-adulthead')) && /grown-ups/i.test(await text('.hm-adulthead')), w + ': Grown-ups, Hello, Sam');
      const first = await ev('document.querySelector("[data-week] [data-child]").dataset.child');
      ok(first === CHILD2, w + ': Wren (no week) comes first, then Robin: ' + first);
      ok(/No week planned yet/.test(await text('[data-child="' + CHILD2 + '"]')) && await has('[data-child="' + CHILD2 + '"] [data-plan]') && /Plan Wren’s week/.test(await text('[data-child="' + CHILD2 + '"] [data-plan]')), w + ': Plan Wren’s week');
      ok(/of 5 jobs/.test(await text('[data-child="' + CHILD + '"] [data-status]')), w + ': Robin\'s one status line: ' + await text('[data-child="' + CHILD + '"] [data-status]'));
      ok(await ev('[...document.querySelectorAll("[data-tile]")].map((e) => e.textContent.trim().replace(/\\s+/g, " ")).join("|")') === 'Plan a week|Word lists|Progress|Play as a child|Children|Help', w + ': six tiles');
      ok(await ev('document.querySelectorAll("[data-game]").length') === 3, w + ': three game buttons');
      ok(await has('.foot__papers') && await ev('getComputedStyle(document.querySelector(".foot__papers")).display') !== 'none', w + ': the From Waystead Learning line stays for an adult');
      for (const sel of ['#adult-switch', '#adult-menu-btn']) {
        const b = await box(sel);
        ok(b && b.vis && b.w >= 44 && b.h >= 44 && b.y >= 0 && b.b <= p.h && b.r <= p.w + 1, w + ': ' + sel + ' in view and 44 px ' + JSON.stringify(b));
      }
      ok((await ev('document.querySelector("#adult-switch").getAttribute("href")')).includes('/play?return='), w + ': Change user goes to the account\'s page');
      ok(await overflow() <= 1, w + ': no sideways scroll');
      const tiles = await box('.hm-tiles');
      ok(tiles && tiles.vis && tiles.x >= -1 && tiles.r <= p.w + 1, w + ': the six tiles are inside the screen width');
      // the phone rule: scrolled to the end, the last control (the game buttons, or a footer link) ends above the browser's floating bar
      const end = await ev('(() => { window.scrollTo(0, document.documentElement.scrollHeight); const last = [...document.querySelectorAll("main a, main button, .foot a")].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.getBoundingClientRect().bottom); return { b: Math.max(...last), ih: innerHeight }; })()');
      ok(end.b <= p.h - reserveOf(p) + 1, w + ': at the end of the page the last control clears the browser bar: ' + JSON.stringify(end));
      await ev('window.scrollTo(0, 0)');
      if (p.id === 'iphone-14' || p.id === 'ipad-landscape') await shot('sb15-adult-' + p.id + '-' + st);
    });
  });

  H.scene('SB15 adult home: the old full cards moved to the child\'s week page, and #/grownups still has them', async () => {
    const p = S().profile('iphone-14');
    await openAdult(p, 'garden', { docs: [[CHILD, childWeek()]] });
    ok(!await has('.gh-kcard'), 'the home has the This week card, not the full cards');
    await click('[data-child="' + CHILD + '"] [data-see]');
    await until('location.hash === "#/grownups/child/' + CHILD + '"', 'the week page');
    await until('document.querySelector("main h1")', 'the page');
    await ev('location.hash = "#/grownups"');
    await until('document.querySelector(".gh-kcard")', 'the full cards');
    ok(await has('.gh-kcard'), '#/grownups keeps the full cards');
    await S().reset();
  });

  H.scene('SB15 adult Menu: picture and name, four tiles, rows, Sign out; Change user; focus rules', async () => {
    for (const id of ['iphone-14', 'ipad-landscape']) {
      const p = S().profile(id);
      await openAdult(p, 'garden', { docs: [[CHILD, childWeek()]] });
      await click('#adult-menu-btn');
      await until('!document.querySelector("#adult-menu-panel").hidden', 'the Menu');
      ok(await ev('document.activeElement.hasAttribute("data-adult-close")'), id + ': focus on Close');
      ok(await ev('document.querySelector("#adult-menu-panel .hm-mhead .hm-face") !== null') && /Sam/.test(await text('#adult-menu-panel .hm-mhead')), id + ': picture and name');
      ok(await ev('[...document.querySelectorAll("#adult-menu-panel .hm-mtile")].map((e) => e.textContent.trim()).join()') === 'Day,Night,Voice,Help', id + ': four tiles');
      ok((await ev('document.querySelector("#adult-menu-panel [data-menurow=changeuser]").getAttribute("href")')).includes('/play?return='), id + ': Change user row');
      ok(await has('#adult-menu-panel [data-menurow=practice]') && await has('#adult-menu-panel a[href="../"]'), id + ': More practice and All games');
      ok(/Signs out of every Waystead game on this device/.test(await text('#adult-menu-panel .hm-signout')), id + ': Sign out line');
      await click('#adult-menu-panel [data-look=night]');
      ok(await ev('document.documentElement.getAttribute("data-style")') === 'night', id + ': Night tile');
      await click('#adult-menu-panel [data-look=day]');
      await key('Escape');
      await sleep(60);
      ok(await ev('document.querySelector("#adult-menu-panel").hidden && document.activeElement.id === "adult-menu-btn"'), id + ': Escape returns focus to Menu');
    }
    await S().reset();
  });

  // ---- the first-time guide ----
  const tourState = () => ev(`(() => { const l = document.querySelector('.hm-tour'); if (!l) return null; const b = l.querySelector('.hm-tour__bubble').getBoundingClientRect(); const s = l.querySelector('.hm-tour__spot').getBoundingClientRect();
    return { n: l.querySelector('[data-tour-n]').textContent, text: l.querySelector('[data-tour-text]').textContent, next: l.querySelector('[data-tour-next]').textContent.trim(), focus: document.activeElement.hasAttribute('data-tour-next'),
      b: { l: b.left, t: b.top, r: b.right, bt: b.bottom }, s: { l: s.left, t: s.top, r: s.right, bt: s.bottom }, vw: innerWidth, vh: innerHeight, role: l.querySelector('.hm-tour__bubble').getAttribute('role'), inert: document.querySelector('main').hasAttribute('inert') }; })()`);
  const noCover = (t) => !(Math.min(t.b.r, t.s.r) > Math.max(t.b.l, t.s.l) && Math.min(t.b.bt, t.s.bt) > Math.max(t.b.t, t.s.t));
  const onScreen = (t) => t.b.l >= 0 && t.b.t >= 0 && t.b.r <= t.vw && t.b.bt <= t.vh;

  H.scene('SB15 guide: the child\'s four steps at every size, Next, Skip, Escape; once per player', async () => {
    try {
      for (const p of sizes()) {
        const w = WANT(p, 'garden');
        await S().openAs(p, { seed: async () => { await S().seedNormalChild({ year: 4, words: WORDS }); await ev('localStorage.setItem("sb.tourTest","1")'); await ev('localStorage.removeItem("sb.tour:' + CHILD + '")'); }, wait: 'document.querySelector("[data-room]")' });
        await until('document.querySelector(".hm-tour")', 'the guide', 4000);
        await sleep(400);
        const want = [['1 of 4', /your job for today/, 'Next'], ['2 of 4', /your games/, 'Next'], ['3 of 4', /My stars/, 'Next'], ['4 of 4', /Change user/, 'Let’s go!']];
        for (const [i, [n, re, next]] of want.entries()) {
          const t = await tourState();
          ok(t && t.n === n && re.test(t.text) && t.next === next, w + ': step ' + n + ' says it: ' + (t && t.text));
          ok(t.role === 'dialog' && t.focus && t.inert, w + ': a dialog, focus on Next, the page behind inert');
          ok(onScreen(t) && noCover(t), w + ': the bubble is on screen and never covers its target ' + JSON.stringify(t));
          if (i < 3) { await click('[data-tour-next]'); await sleep(400); }
        }
        await click('[data-tour-next]');
        ok(!await has('.hm-tour') && await ev('localStorage.getItem("sb.tour:' + CHILD + '")') === '1' && !await ev('document.querySelector("main").hasAttribute("inert")'), w + ': "Let’s go!" ends it and remembers it');
        await ev('location.reload()'); await sleep(900);
        await until('document.querySelector("[data-room]")', 'the home');
        await sleep(700);
        ok(!await has('.hm-tour'), w + ': not shown again');
      }
    } finally { await S().reset(); }
  });

  H.scene('SB15 guide: Escape is Skip, Skip is remembered, no motion with reduced motion, and the grown-up\'s four steps', async () => {
    const p = S().profile('iphone-14');
    await H.emulate([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await S().openAs(p, { seed: async () => { await S().seedNormalChild({ year: 4, words: WORDS }); await ev('localStorage.setItem("sb.tourTest","1")'); await ev('localStorage.removeItem("sb.tour:' + CHILD + '")'); }, wait: 'document.querySelector("[data-room]")' });
    await until('document.querySelector(".hm-tour")', 'the guide', 4000);
    ok(await ev('getComputedStyle(document.querySelector(".hm-tour__spot")).transitionDuration') === '0s', 'no motion with reduced motion');
    await key('Escape');
    await sleep(100);
    ok(!await has('.hm-tour') && await ev('localStorage.getItem("sb.tour:' + CHILD + '")') === '1', 'Escape is Skip, and Skip is remembered');
    await H.emulate([]);
    // the grown-up: four steps, with children, at four sizes (This week card, Plan tile, Progress tile, the bar's Change user differ from the child's)
    for (const id of ['iphone-se', 'iphone-14', 'ipad-landscape-bars', 'desk']) {
      const q1 = id === 'desk' ? { ...S().profile('desktop'), id: 'desk-1440x900', w: 1440, h: 900 } : S().profile(id);
      const w = WANT(q1, 'grown-up');
      await S().openAs(q1, { day: plus(2), seed: async () => { await signedOutBlank(plus(2)); acct.who = adultMe; setKids(KIDS2); acct.put(CHILD, 'spellbright', 'words', childWeek()); await ev('localStorage.setItem("sb.tourTest","1")'); }, wait: 'document.querySelector("[data-parent-home]")' });
      await until('document.querySelector(".hm-tour")', 'the guide', 5000);
      await sleep(400);
      const steps = [];
      for (let i = 0; i < 4; i += 1) {
        const t = await tourState();
        steps.push(t.n + ' ' + t.next);
        ok(onScreen(t) && noCover(t), w + ': grown-up step ' + (i + 1) + ': the bubble on screen, not over its target');
        if (i < 3) { await click('[data-tour-next]'); await sleep(400); }
      }
      ok(steps.join() === '1 of 4 Next,2 of 4 Next,3 of 4 Next,4 of 4 Got it', w + ' the steps: ' + steps);
      ok(/Bramble/.test(await ev('document.querySelector(".hm-tour__bubble").getAttribute("aria-label")')), w + ': Bramble guides a grown-up');
      await click('[data-tour-skip]');
      ok(!await has('.hm-tour') && await ev('localStorage.getItem("sb.tour:' + ADULT + '")') === '1', w + ': Skip ends it and remembers it');
    }
    // no children: the last button adds the first child
    await S().openAs(p, { day: plus(2), seed: async () => { await signedOutBlank(plus(2)); acct.who = adultMe; setKids([]); await ev('localStorage.setItem("sb.tourTest","1")'); }, wait: 'document.querySelector("[data-parent-home]")' });
    await until('document.querySelector(".hm-tour")', 'the guide', 5000);
    for (let i = 0; i < 3; i += 1) { await click('[data-tour-next]'); await sleep(300); }
    const last = await ev('(() => { const e = document.querySelector("[data-tour-next]"); return { t: e.textContent.trim(), tag: e.tagName, href: e.getAttribute("href") }; })()');
    ok(last.t === 'Add my first child' && last.tag === 'A' && /\/play\?return=/.test(last.href), 'no children: "Add my first child" goes to the account\'s /play page (it has the add-child form): ' + JSON.stringify(last));
    await S().reset();
  });

  // ---- Add to Home Screen ----
  H.scene('SB15 add to home: iPhone card, Not now for 30 days, the Menu row, the three Share steps; none when installed', async () => {
    const p = S().profile('iphone-14');
    await openChild(p, 'garden');
    ok(await has('[data-a2hs]') && /Put Waystead on your Home Screen/.test(await text('[data-a2hs]')), 'the card on an iPhone');
    const b = await box('[data-a2hs] [data-a2hs-no]');
    ok(b.h >= 44, 'Not now is 44 px');
    await click('[data-a2hs-no]');
    ok(!await has('[data-a2hs]'), 'Not now hides it');
    const until30 = Number(await ev('localStorage.getItem("sb.a2hs.until")'));
    const days = (until30 - Date.now()) / 86400000;
    ok(days > 29.5 && days < 30.5 || Math.abs(until30 - (await ev('Date.now()')) - 30 * 86400000) < 3600000, 'snoozed for about 30 days: ' + days);
    await ev('location.reload()'); await sleep(900);
    await until('document.querySelector("[data-room]")', 'the home');
    ok(!await has('[data-a2hs]'), 'still hidden after a reload');
    await click('#child-menu');
    await until('document.querySelector("#child-sheet")', 'the Menu');
    ok(await has('#child-sheet [data-a2hs-row]'), 'the Menu row is always there');
    await click('#child-sheet [data-a2hs-row]');
    await until('document.querySelector("[data-a2hs-sheet]")', 'the Share steps');
    ok(await ev('document.querySelectorAll("[data-a2hs-sheet] .hm-a2hs-steps li").length') === 3 && await ev('document.querySelector("[data-a2hs-sheet]").getAttribute("role") === "dialog"') && await ev('document.activeElement.hasAttribute("data-a2hs-done")'), 'three steps in a dialog, focus on Done');
    await key('Escape');
    await sleep(60);
    ok(!await has('[data-a2hs-sheet]') && !await ev('document.querySelector("main").hasAttribute("inert")'), 'Escape closes it');
    // installed: no card and no row
    await ev('localStorage.removeItem("sb.a2hs.until"); Object.defineProperty(navigator, "standalone", { get: () => true, configurable: true }); location.hash = "#/chapters"'); await sleep(200);
    await ev('location.hash = "#/"'); await until('document.querySelector("[data-room]")', 'the home');
    ok(!await has('[data-a2hs]'), 'running as an app: no card');
    await click('#child-menu');
    await until('document.querySelector("#child-sheet")', 'the Menu');
    ok(!await has('#child-sheet [data-a2hs-row]'), 'running as an app: no Menu row');
    await S().reset();
  });

  H.scene('SB15 add to home: Android and desktop use the browser\'s own install box; the Share steps are for iPhone and iPad', async () => {
    const p = S().profile('pixel-9');
    await openChild(p, 'garden');
    await ev(`(() => { window.__installed = 0; const e = new Event('beforeinstallprompt'); e.prompt = async () => { window.__installed += 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); })()`);
    // the event came AFTER the home was drawn: the card is drawn then, no reload and no navigation
    await until('document.querySelector("[data-a2hs]")', 'the card, drawn when the install event arrives late', 3000);
    ok(await has('[data-a2hs]'), 'the event fired after the home was drawn: the card shows at once');
    await click('[data-a2hs-yes]');
    await sleep(150);
    ok(await ev('window.__installed') === 1 && !await has('[data-a2hs-sheet]'), 'the button calls the browser\'s own prompt, no Share sheet');
    await S().reset();
  });


  // ---- the grown-up's tile home, the checks the old front-page scenes made (one main action, five children, no children, the possessive) ----
  const endedWeek = () => {
    let d = studied(weekDoc(WORDS, plus(3)), 'g1', plus(1));
    WORDS.forEach((w, i) => { d = W.addTry(d, { id: 'et' + i, word: w, day: plus(3), group: 'g1', kind: 't', tries: 0, peeks: 0, clean: true, now: Date.parse(plus(3) + 'T10:00:00') + i }); });
    return W.markStep(d, W.groupById(d, 'g1'), 'mend', plus(4), Date.parse(plus(4) + 'T10:00:00'));
  };
  const KID3 = '33333333-3333-4333-8333-333333333333', KID4 = '44444444-4444-4444-8444-444444444444', KID5 = '55555555-5555-4555-8555-555555555555';
  const KIDS5 = KIDS2.concat([{ id: KID3, nickname: 'Ada', year: 3, avatar: null }, { id: KID4, nickname: 'Kofi', year: 5, avatar: null }, { id: KID5, nickname: 'Mia', year: 2, avatar: null }]);
  const mains = () => ev('[...document.querySelectorAll("main .btn--primary, main [data-plan]")].map((e) => e.textContent.replace(/\\s+/g, " ").trim())');

  H.scene('SB15 adult home: one main action (Plan <name>\u2019s week for the child who has no week), and the possessive on two names', async () => {
    const p = S().profile('iphone-14');
    // Robin's week has ended, Wren has none: two cards that need the grown-up, each with its own plan button; none is green elsewhere
    await openAdult(p, 'garden', { docs: [[CHILD, endedWeek()]], day: plus(5) });
    const m = await mains();
    ok(m.length === 2 && m.includes('Plan Wren\u2019s week') && m.includes('Plan Robin\u2019s next week'), 'the plan buttons use the possessive on both names: ' + m);
    ok(await has('[data-child="' + CHILD + '"][data-state=ended]') && /Week finished/.test(await text('[data-child="' + CHILD + '"] [data-status]')), 'Robin\u2019s card is in the ended state and says so: ' + await text('[data-child="' + CHILD + '"]'));
    ok(!await has('main .btn--primary'), 'no other primary button on the home');
    // everyone on track: no plan button at all
    await openAdult(p, 'garden', { kids: [KIDS2[0]], docs: [[CHILD, childWeek()]] });
    ok((await mains()).length === 0, 'a child on track needs no button: ' + await mains());
    await S().reset();
  });

  H.scene('SB15 adult home: five children are compact rows; This week does not overflow; no sideways scroll', async () => {
    try {
      for (const id of ['iphone-se', 'iphone-14', 'ipad-landscape']) {
        const p = S().profile(id);
        await openAdult(p, 'garden', { kids: KIDS5, docs: [[CHILD, childWeek()]] });
        ok(await ev('document.querySelectorAll("[data-week] [data-child]").length') === 5, id + ': five children on the card');
        const g = await ev('(() => { const w = document.querySelector("[data-week]").getBoundingClientRect(); const rows = [...document.querySelectorAll("[data-week] [data-child]")].map((e) => e.getBoundingClientRect()); return { wl: w.left, wr: w.right, vw: innerWidth, max: Math.max(...rows.map((r) => r.height)), inside: rows.every((r) => r.left >= w.left - 1 && r.right <= w.right + 1), sw: document.querySelector("[data-week]").scrollWidth - document.querySelector("[data-week]").clientWidth }; })()');
        ok(g.inside && g.sw <= 0 && g.wr <= g.vw + 1, id + ': This week does not overflow: ' + JSON.stringify(g));
        ok(g.max <= 160, id + ': each child is one compact row (tallest ' + Math.round(g.max) + ' px)');
        ok(await overflow() <= 1, id + ': no sideways scroll');
        ok(await ev('[...document.querySelectorAll("[data-week] [data-child] a")].every((e) => e.getBoundingClientRect().height >= 44)'), id + ': every link in a row is 44 px');
      }
    } finally { await S().reset(); }
  });

  H.scene('SB15 adult home: no children says what to do first, with the six tiles and the three games still there', async () => {
    try {
      for (const id of ['iphone-se', 'iphone-14', 'ipad-landscape']) {
        const p = S().profile(id);
        await openAdult(p, 'garden', { kids: [] });
        ok(/No children yet/.test(await text('[data-week]')) && await has('[data-week] [data-addchild]') && /Add my first child/.test(await text('[data-addchild]')), id + ': the card says what to do first: ' + await text('[data-week]'));
        ok((await ev('document.querySelector("[data-addchild]").getAttribute("href")')).includes('/play?return='), id + ': Add my first child goes to the account\u2019s page');
        ok(await ev('document.querySelectorAll("[data-tile]").length') === 6 && await ev('document.querySelectorAll("[data-game]").length') === 3, id + ': six tiles and three games');
        ok((await box('[data-addchild]')).h >= 44 && await overflow() <= 1, id + ': the link is 44 px and nothing scrolls sideways');
        ok(!await has('[data-child]') && !await has('[data-plan]'), id + ': no child cards and no plan buttons');
      }
    } finally { await S().reset(); }
  });
}
