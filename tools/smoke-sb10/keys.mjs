// SB10 D41: a hardware keyboard works on the FIRST key on a tile screen, with no tap before it: after a screen is drawn, after a Peek, after a break and after a sheet closes.
// Real key events (CDP Input.dispatchKeyEvent); a counter proves no pointer press happened. Scenes named 'SB10 D41: ...' so 'SB10 D41*' runs this file's.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB10 D41*'
export default function (H) {
  const { ev, until, sleep, key, ok } = H;
  const S = () => H.S6; // the SB6 helpers (loaded before this file)
  const q = JSON.stringify;
  const tap = (sel) => ev(`(() => { const e = document.querySelector(${q(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`);
  const mount = async (step) => {
    await ev(`(async () => {
      const [St, W, V] = await Promise.all([import('./js/store.js'), import('./js/words-doc.js'), import('./js/sbs-views.js')]);
      const d = St.readWords(); const g = W.groupById(d, 'g1');
      if (window.__sbsOff) window.__sbsOff();
      window.__sbsOff = V.sbsStone(document.querySelector('main'), { g, step: ${q(step)} });
      return true; })()`);
    await until('document.querySelector("[data-sbs]")', 'an sbs screen', 8000);
    await sleep(300);
  };
  const kind = () => ev('(document.querySelector("[data-sbs]") || {className: ""}).className');
  const filled = () => ev('document.querySelectorAll(".lgap.is-filled").length');
  // FIX-1: focus must be on a REAL button of the screen (what a tap would focus), not on the heading or the root
  const insideScreen = () => ev('(() => { const a = document.activeElement; const r = document.querySelector("[data-sbs]"); return !!(a && r && a.tagName === "BUTTON" && !a.disabled && r.contains(a)); })()');
  const active = () => ev('(() => { const a = document.activeElement; return a ? a.tagName + "." + (a.className || a.id || "") : "none"; })()');
  const watchPointers = () => ev('(() => { window.__ptr = 0; for (const t of ["pointerdown", "mousedown", "touchstart"]) document.addEventListener(t, () => { window.__ptr += 1; }, true); return true; })()');
  /** Type the next missing letter with a real key and say whether exactly one tile was placed. */
  const typeNext = async () => {
    const w = await ev('document.querySelector("[data-sbs]").dataset.word');
    const gaps = await ev('[...document.querySelectorAll(".lgap[data-gap]")].filter((g) => !g.classList.contains("is-filled")).map((g) => Number(g.dataset.gap))');
    if (!gaps.length) return 'no gap';
    const before = await filled();
    await key(w[gaps[0]]); await sleep(150);
    const got = (await filled()) === before + 1 ? 'ok' : 'placed ' + ((await filled()) - before);
    await key('Backspace'); await sleep(120); // take it back, so the next check has a free box again
    return got;
  };
  /** Fill every missing box with real keys, then Enter (Check), then Enter again (Next). */
  const finishRung = async () => {
    const w = await ev('document.querySelector("[data-sbs]").dataset.word');
    const gaps = await ev('[...document.querySelectorAll(".lgap[data-gap]")].filter((g) => !g.classList.contains("is-filled")).map((g) => Number(g.dataset.gap))');
    for (const g of gaps) await key(w[g]);
    await sleep(150); await key('Enter'); await sleep(500);
    await key('Enter'); await sleep(500);
  };

  for (const id of ['iphone-14', 'ipad-landscape-bars']) {
    H.scene('SB10 D41: the first key works with no tap: a new screen, after a Peek, after a break, after a sheet closes (' + id + ')', async () => {
      const defects = [];
      const p = S().profile(id);
      await S().openAs(p, { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
      await mount('hello');
      await watchPointers();
      if (/\bft\b/.test(await kind())) { await tap('[data-next]'); await sleep(500); }
      // Meet: the root has focus the moment it is drawn
      if (!await insideScreen()) defects.push('Meet: focus is not on the screen (' + await active() + ')');
      await tap('[data-next]'); await sleep(500);
      await until('document.querySelector("[data-model]")', 'Copy');
      // Copy: the very first key
      if (!await insideScreen()) defects.push('Copy: focus is not on the screen (' + await active() + ')');
      const first = await typeNext();
      if (first !== 'ok') defects.push('Copy: the first key placed a tile? ' + first);
      await finishRung();
      // the next screen with a Peek: draw, first key, Peek, first key after it
      await until('document.querySelector("[data-peekbtn]:not(.is-hidden)") && !document.querySelector("[data-model]")', 'a rung with Peek', 6000);
      if (!await insideScreen()) defects.push('rung: focus is not on the screen after it was drawn (' + await active() + ')');
      let r = await typeNext();
      if (r !== 'ok') defects.push('rung: the first key after the screen was drawn: ' + r);
      await tap('[data-peekbtn]'); await sleep(250);
      ok(await ev('document.querySelector("[data-sbs]").classList.contains("is-peek")'), 'the Peek is showing');
      await until('!document.querySelector("[data-sbs]").classList.contains("is-peek")', 'the Peek to end', 6000);
      await sleep(150);
      if (!await insideScreen()) defects.push('after Peek: focus is on ' + await active() + ', not the screen');
      r = await typeNext();
      if (r !== 'ok') defects.push('after Peek: the first key: ' + r);
      // Hear, then a key
      await tap('[data-hear]'); await sleep(200);
      if (!await insideScreen()) defects.push('after Hear: focus is on ' + await active());
      // Break: Ready, then the screen is drawn again
      const before = await filled();
      await tap('#child-break'); await until('document.querySelector("[data-sbs].brk")', 'the Break screen');
      await tap('[data-next]'); await sleep(600);
      await until('document.querySelector(".lgap")', 'the word again');
      if (!await insideScreen()) defects.push('after Break: focus is on ' + await active());
      r = await typeNext();
      if (r !== 'ok') defects.push('after Break: the first key: ' + r);
      // a sheet: Menu opens and closes, then a key
      await tap('#child-menu'); await until('document.querySelector(".sheet")', 'the Menu sheet');
      await tap('[data-close]'); await sleep(300);
      ok(!await ev('!!document.querySelector(".sheet")'), 'the sheet closed');
      if (!await insideScreen()) defects.push('after the sheet closed: focus is on ' + await active());
      r = await typeNext();
      if (r !== 'ok') defects.push('after the sheet closed: the first key: ' + r);
      void before;
      // no letter key ever reaches a text field, and the page did not scroll or open anything
      if (await ev('window.__ptr || 0')) defects.push((await ev('window.__ptr')) + ' pointer presses: the run was not keyboard only');
      if (await ev('window.scrollY') > 0) defects.push('the page scrolled');
      S().report(defects, 'first key ' + id);
      await S().reset();
    });
  }
}
