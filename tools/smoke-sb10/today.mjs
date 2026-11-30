// SB10 D42: a done day asks "What next?": Start tomorrow's job (the main choice) and Come back tomorrow. Start opens the next job in the fixed order now and can be pressed
// again after that job; Come back tomorrow says the goodbye AND still offers Start tomorrow's job, today and after a reload. Scenes named 'SB10 D42: ...'.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB10 D42*'
export default function (H) {
  const { scene, click, ev, ok, has, until, sleep, send, shot, style, seedChild, open, weekDoc, MON, plus, W, CHILD } = H;
  const S = () => H.S6;
  const SIZES = [[320, 568, true], [375, 667, true], [390, 844, true], [1180, 640, false], [820, 1180, false]];
  const q = JSON.stringify;
  // usual way: hello, fix and Game day done by plus(2); Story day is the next job
  const doneDoc = () => { let d = weekDoc(['build', 'earth', 'fruit', 'heart'], plus(7)); const g = W.groupById(d, 'g1');
    for (const [id, day] of [['hello', MON], ['fix', plus(1)], ['games', plus(2)]]) d = W.markStep(d, g, id, day, Date.parse(day + 'T09:00:00')); return d; };
  const box = (sel) => ev(`(() => { const e = document.querySelector(${q(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right), ih: innerHeight, iw: innerWidth }; })()`);
  const view = async (w, h, mobile) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); await sleep(150); await ev('window.scrollTo(0, 0)'); };
  const choices = () => ev('[...document.querySelectorAll("[data-choices] > *")].map((e) => e.textContent.trim()).join("|")');

  scene('SB10 D42: Today offers Start tomorrow\'s job and Come back tomorrow; both are in view above the bar (usual way)', async () => {
    await seedChild(doneDoc(), plus(2));
    await open(plus(2), '#/');
    await until('document.querySelector("[data-room=done]") && document.querySelector("[data-choices]")', 'Today done with the two choices');
    ok(/What would you like to do\?/.test(await ev('document.querySelector("[data-ask]").textContent')), 'the question');
    ok(await choices() === "Come back tomorrow|Start tomorrow's job", 'the two choices, in that order: ' + await choices());
    ok(await has('[data-choices] a[data-startnext]') && !await has('[data-choices] a[data-wordbright]'), 'the main button starts the job; Play Wordbright is not a main button');
    ok(await has('[data-todayfoot] a[data-wordbright][href="../wordbright/"]'), 'Play Wordbright stays as a small footer link');
    ok(/#\/words\/g\/g1\/study\/story$/.test(await ev('document.querySelector("[data-startnext]").getAttribute("href")')), 'it goes to the next job in the fixed order (Story day), never one further on');
    await ev('globalThis.__lines = []');
    await click('[data-hear]'); await sleep(250);
    const said = await ev('globalThis.__lines.join(" | ")');
    ok(/What would you like to do\?/.test(said) && /Come back tomorrow/.test(said) && /start tomorrow's job/i.test(said), 'Read it to me reads the question and both choices: ' + said);
    for (const s of ['garden', 'paint', 'night']) {
      await style(s);
      for (const [w, h, phone] of SIZES) {
        await view(w, h, phone);
        const a = await box('[data-bye-choice]'); const b = await box('[data-choices] a');
        const tag = ' at ' + w + 'x' + h + ' in ' + s;
        ok(a && b && a.t >= 0 && a.b <= a.ih && b.t >= 0 && b.b <= b.ih, 'both choices on the first screen' + tag + ' ' + JSON.stringify([a, b]));
        if (phone) ok(a.b <= a.ih - 110 && b.b <= b.ih - 110, 'both end above the bottom 110 px' + tag + ' (' + a.b + ', ' + b.b + ', limit ' + (b.ih - 110) + ')');
        ok(a.r <= a.iw && b.r <= b.iw && a.l >= 0, 'no sideways overflow' + tag);
        ok(a.b - a.t >= 56 && b.b - b.t >= 56, 'big enough to tap' + tag);
        ok(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, 'no sideways scroll' + tag);
        if (s !== 'paint') await shot('d42-choices-' + s + '-' + w + 'x' + h);
      }
    }
    await style('garden'); await view(390, 844, true);
  });

  scene('SB10 D42: Come back tomorrow says goodbye and Today still offers Start tomorrow\'s job, today and after a reload; Start opens the job (usual way)', async () => {
    await seedChild(doneDoc(), plus(2));
    await open(plus(2), '#/');
    await until('document.querySelector("[data-choices]")', 'the choices');
    await click('[data-bye-choice]');
    await until('document.querySelector("[data-bye]")', 'the goodbye');
    ok(/Well done! See you tomorrow\./.test(await ev('document.querySelector("[data-bye]").textContent')), 'the goodbye line');
    ok(await has('[data-bye] a[data-startnext]') && /Start tomorrow's job/.test(await ev('document.querySelector("[data-bye] a").textContent')), 'Start tomorrow\'s job is still there under it');
    ok(!await has('[data-choices]'), 'the two choices are gone');
    await ev('globalThis.__lines = []');
    await click('[data-hear]'); await sleep(250);
    ok(/Well done! See you tomorrow\./.test(await ev('globalThis.__lines.join(" | ")')) && /start tomorrow's job/i.test(await ev('globalThis.__lines.join(" | ")')), 'Read it to me reads the goodbye and the offer');
    const b = await box('[data-bye] a'); ok(b.b <= b.ih - 110, 'the offer is above the bottom 110 px (bottom ' + b.b + ')');
    await open(plus(2), '#/');
    await until('document.querySelector("[data-room=done]")', 'Today again');
    ok(await has('[data-bye]') && await has('[data-bye] a[data-startnext]') && !await has('[data-choices]'), 'after a reload, still the goodbye and still the offer');
    await click('[data-bye] a[data-startnext]');
    await until('/study\\/story$/.test(location.hash)', 'the next job');
    await sleep(700);
    ok(/#\/words\/g\/g1\/study\/story$/.test(await ev('location.hash')), 'Story day opened early (not sent back): ' + await ev('location.hash'));
    ok(await has('main .pagehead, main .wordcard, main section'), 'the job page is drawn');
    await open(plus(3), '#/');
    await until('document.querySelector("[data-room]")', 'the next day');
    ok(!await has('[data-bye]'), 'the goodbye is for that day only');
  });

  for (const id of ['iphone-14', 'iphone-se', 'ipad-landscape-bars']) {
    scene('SB10 D42: Step by step: Start tomorrow\'s job opens the next stone now; Today still offers the next after it (' + id + ')', async () => {
      const p = S().profile(id);
      const day = MON;
      const T0 = Date.parse(day + 'T09:00:00');
      await S().openAs(p, { day, hash: '#/', seed: () => S().seedSbsChild({ year: 4, words: ['build', 'earth', 'fruit'], day, extra: (d) => W.markStep(d, W.groupById(d, 'g1'), 'hello', day, T0) }), wait: 'document.querySelector("[data-choices]")' });
      ok(await ev('document.querySelector("[data-ask]").textContent') === 'What next?', 'Step by step asks "What next?"');
      ok(await choices() === "Come back tomorrow|Start tomorrow's job", 'the two choices: ' + await choices());
      const a = await box('[data-bye-choice]'); const b = await box('[data-startnext]');
      ok(a.t >= 0 && b.b <= b.ih - 110 && a.b <= a.ih - 110, 'both above the bottom 110 px: ' + JSON.stringify([a, b]));
      await S().shotAs(p, 'sb10-today-next', 'garden');
      for (const s of ['night']) { await style(s); const a2 = await box('[data-bye-choice]'); const b2 = await box('[data-startnext]'); ok(a2.b <= a2.ih - 110 && b2.b <= b2.ih - 110, 'night: both in view'); await style('garden'); }
      await click('[data-startnext]');
      await until('document.querySelector("[data-sbs]")', 'the Letter ladder', 9000);
      await sleep(600);
      ok(/#\/words\/g\/g1\/study\/fix$/.test(await ev('location.hash')), 'the Letter ladder opened early, in the fixed order: ' + await ev('location.hash'));
      ok(await has('[data-sbs]'), 'a Step by step screen is up (not sent back to the week)');
      // come back to Today: the next job is still the Letter ladder (not done), so it is still offered
      await ev('location.hash = "#/"');
      await until('document.querySelector("[data-choices]")', 'Today again');
      ok(await choices() === "Come back tomorrow|Start tomorrow's job", 'still offered when it was left half way');
      ok(/study\/fix$/.test(await ev('document.querySelector("[data-startnext]").getAttribute("href")')), 'it still goes to the Letter ladder');
      await click('[data-bye-choice]');
      await until('document.querySelector("[data-bye] [data-startnext]")', 'the goodbye with the offer');
      const c = await box('[data-bye] [data-startnext]'); ok(c.b <= c.ih - 110, 'the offer is in view under the goodbye');
      await S().reset();
    });
  }
}
