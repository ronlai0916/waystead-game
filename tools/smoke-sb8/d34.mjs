// SB8 D34: Today's "What would you like to do?" (Come back tomorrow / Play Wordbright) on a done day. Scenes named 'SB8 D34: ...' so 'SB8 D34*' runs this file's.
//   CHROME_PATH=... node tools/sb2-smoke.mjs <fresh dir> 'SB8 D34*'
export default function (H) {
  const { scene, click, ev, ok, has, until, sleep, send, shot, style, seedChild, open, weekDoc, MON, plus, W, CHILD } = H;
  const SIZES = [[320, 568, true], [375, 667, true], [390, 844, true], [820, 1180, false]]; // phone widths and an iPad portrait
  // SB10 (D42): while a job is still waiting in the week, a done day offers "Start tomorrow's job" instead of Play Wordbright (smoke-sb10/today.mjs). This scene is the SB8 screen:
  // every job of the week done (the last on plus(2)), the test still to come, so Today is "ready" and nothing is left to start.
  const doneDoc = () => { let d = weekDoc(['build', 'earth', 'fruit', 'heart'], plus(7)); const g = W.groupById(d, 'g1');
    for (const [id, day] of [['hello', MON], ['fix', plus(1)], ['games', plus(2)], ['story', plus(2)], ['practice', plus(2)]]) d = W.markStep(d, g, id, day, Date.parse(day + 'T09:00:00')); return d; };
  const box = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right), ih: innerHeight, iw: innerWidth }; })()`);
  const view = async (w, h, mobile) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); await sleep(150); await ev('window.scrollTo(0, 0)'); };

  scene('SB8 D34: a done day asks the question; both choices are in view above the bar; Come back tomorrow says goodbye', async () => {
    await seedChild(doneDoc(), plus(2));
    await open(plus(2), '#/');
    await until('document.querySelector("[data-room=ready]") && document.querySelector("[data-choices]")', 'Today done with the two choices');
    ok(/What would you like to do\?/.test(await ev('document.querySelector("[data-ask]").textContent')), 'the question');
    ok(await ev('[...document.querySelectorAll("[data-choices] > *")].map((e) => e.textContent.trim()).join("|")') === 'Come back tomorrow|Play Wordbright', 'two choices, in that order');
    ok(await ev('document.querySelector("[data-choices] a").getAttribute("href")') === '../wordbright/', 'Play Wordbright goes to ../wordbright/');
    ok(await ev('document.querySelector("[data-choices]").tagName === "DIV" && document.querySelector("[data-choices]").getAttribute("aria-labelledby") === "today-ask"'), 'a labelled group');
    await ev('globalThis.__lines = []');
    await click('[data-hear]'); await sleep(250);
    const said = await ev('globalThis.__lines.join(" | ")');
    ok(/What would you like to do\?/.test(said) && /Come back tomorrow/.test(said) && /Play Wordbright/i.test(said), 'Read it to me reads the question and both choices: ' + said);
    for (const s of ['garden', 'paint', 'night']) {
      await style(s);
      for (const [w, h, phone] of SIZES) {
        await view(w, h, phone);
        const a = await box('[data-bye-choice]'); const b = await box('[data-choices] a');
        const tag = ' at ' + w + 'x' + h + ' in ' + s;
        ok(a && b && a.t >= 0 && a.b <= a.ih && b.t >= 0 && b.b <= b.ih, 'both choices on the first screen' + tag + ' ' + JSON.stringify([a, b]));
        if (phone) ok(b.b <= b.ih - 110, 'Play Wordbright ends above the bottom 110 px' + tag + ' (bottom ' + b.b + ', limit ' + (b.ih - 110) + ')');
        ok(a.r <= a.iw && b.r <= b.iw && a.l >= 0, 'no sideways overflow' + tag);
        ok(a.b - a.t >= 56 && b.b - b.t >= 56, 'big enough to tap' + tag + ': ' + (a.b - a.t) + ', ' + (b.b - b.t));
        const tiles = await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
        ok(tiles <= 0, 'no sideways scroll' + tag);
        if (s !== 'paint') await shot('d34-choices-' + s + '-' + w);
      }
    }
    await style('garden'); await view(390, 844, true);
    // focus order: the goodbye choice, then Play Wordbright
    await ev('document.querySelector("[data-bye-choice]").focus()');
    ok(await ev('document.activeElement.hasAttribute("data-bye-choice")'), 'the first choice takes focus');
    await click('[data-bye-choice]');
    await until('document.querySelector("[data-bye]")', 'the goodbye');
    ok(!await has('[data-choices]') && !await has('[data-ask]'), 'the two choices are gone');
    ok(/Well done! See you tomorrow\./.test(await ev('document.querySelector("[data-bye]").textContent')), 'the goodbye line');
    ok(await has('[data-bye] a[data-wordbright][href="../wordbright/"]'), 'a small Play Wordbright link');
    ok(await ev('document.activeElement.hasAttribute("data-bye")'), 'the goodbye takes focus (a status the screen reader says)');
    ok(await ev('localStorage.getItem("sb.bye:' + CHILD + '")') === plus(2), 'remembered on this device for the day, per player');
    const bye = await box('[data-bye]'); ok(bye.b <= bye.ih - 110, 'the goodbye is above the bottom 110 px');
    await shot('d34-goodbye-390');
    // Read it to me reads the goodbye
    await ev('globalThis.__lines = []');
    await click('[data-hear]'); await sleep(250);
    ok(/Well done! See you tomorrow\./.test(await ev('globalThis.__lines.join(" | ")')), 'Read it to me reads the goodbye: ' + await ev('globalThis.__lines.join(" | ")'));
    // a reload the same day keeps the goodbye; another day (an older note) shows the choices again
    await open(plus(2), '#/');
    await until('document.querySelector("[data-room=ready]")', 'Today again');
    ok(await has('[data-bye]') && !await has('[data-choices]'), 'the same day, after a reload: still the goodbye');
    await ev('localStorage.setItem("sb.bye:' + CHILD + '", ' + JSON.stringify(plus(1)) + ')');
    await open(plus(2), '#/');
    await until('document.querySelector("[data-room=ready]")', 'Today with an older note');
    ok(await has('[data-choices]') && !await has('[data-bye]'), 'a note from another day: the choices are back');
  });
}
