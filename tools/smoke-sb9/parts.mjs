// SB9 D35-D39: Step by step, the parts first. A new multi-chunk word (because: be-c-au-se) goes Meet -> Copy -> Parts -> the chunk steps -> letter rung 1.
// Scenes named 'SB9 parts: ...' so 'SB9 parts*' runs this file's.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB9 parts*'
export default function (H) {
  const { ev, until, sleep, key, ok } = H;
  const S = () => H.S6; // the SB6 helpers (loaded before this file)
  const SIZES = ['iphone-14', 'iphone-se', 'ipad-landscape-bars']; // 390x844, 375x667, 1180x640
  const q = (s) => JSON.stringify(s);
  const mount = async (step) => {
    await ev(`(async () => {
      const [St, W, V] = await Promise.all([import('./js/store.js'), import('./js/words-doc.js'), import('./js/sbs-views.js')]);
      const d = St.readWords(); const g = W.groupById(d, 'g1');
      if (window.__sbsOff) window.__sbsOff();
      window.__sbsOff = V.sbsStone(document.querySelector('main'), { g, step: ${q(step)} });
      return true; })()`);
    await until('document.querySelector("[data-sbs]")', 'an sbs screen', 8000);
    await sleep(250);
  };
  /** The First / Then card comes first on a sitting: say "I'm ready". */
  const pastFirstThen = async () => { if (/\bft\b/.test(await ev('document.querySelector("[data-sbs]").className'))) { await tap('[data-next]'); await sleep(500); } };
  const instr = () => ev('(document.querySelector("[data-instruction]") || { textContent: "" }).textContent');
  const stepNow = () => ev('(() => { const i = [...document.querySelectorAll(".s6-steps i")]; return { now: i.findIndex((e) => e.classList.contains("is-now")), n: i.length }; })()');
  const gapsNow = () => ev('[...document.querySelectorAll(".s6-boxes .lgap")].map((g) => Number(g.dataset.gap))');
  const tap = (sel) => ev(`(() => { const e = document.querySelector(${q(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`);
  const press = async () => { await until('(() => { const b = document.querySelector("[data-check]:not([disabled]), [data-next]:not([disabled])"); return !!b; })()', 'Check or Next', 5000); await tap('[data-check], [data-next]'); await sleep(450); };
  const fillLetters = () => ev(`(() => {
    const root = document.querySelector('[data-sbs]'); const w = root.dataset.word;
    const gaps = [...root.querySelectorAll('.lgap[data-gap]')].filter((g) => !g.classList.contains('is-filled')).map((g) => Number(g.dataset.gap));
    for (const g of gaps) { const ch = w[g].toUpperCase(); const t = [...root.querySelectorAll('.ltile:not(.is-used):not([disabled])')].find((x) => x.textContent.trim().toUpperCase() === ch); if (!t) return 'no tile ' + ch; t.click(); }
    return 'ok'; })()`);
  const tileTexts = () => ev('[...document.querySelectorAll(".keyboard--tray .ltile")].map((t) => t.textContent.trim())');
  /** Tap the part tiles by their text, in the order given (a tile already used is skipped). */
  const placeParts = (texts) => ev(`(() => { for (const x of ${q(texts)}) { const t = [...document.querySelectorAll('.keyboard--tray .ltile')].find((e) => e.textContent.trim() === x && !e.disabled && !e.classList.contains('is-used')); if (!t) return 'no tile ' + x; t.click(); } return 'ok'; })()`);
  const seed = (p) => () => S().seedSbsChild({ year: 4, words: ['because'] });

  const BECAUSE = ['be', 'c', 'au', 'se'];
  const CHUNK_GAPS = [[0], [0, 1], [2], [3], [3, 4], [5], [5, 6]]; // xecause xxcause bexause becxuse becxxse becauxe becauxx

  for (const id of SIZES) {
    H.scene('SB9 parts: Meet, Copy, Parts, the chunk steps, then letter rung 1 (' + id + ')', async () => {
      const defects = [];
      const p = S().profile(id);
      await S().openAs(p, { seed: seed(p), wait: 'document.querySelector("main")' });
      await mount('hello');
      await pastFirstThen();
      // Meet -> Copy
      ok(/meet/.test(await ev('document.querySelector("[data-sbs]").className')), 'a new word starts at Meet');
      await tap('[data-next]'); await sleep(500);
      await until('document.querySelector("[data-model]")', 'the Copy rung');
      let st = await stepNow();
      ok(st.n === 17, 'because has 17 steps in the strip (Meet, Copy, Parts, 7 part steps, 6 letter steps, the whole word): ' + st.n);
      ok(st.now === 1, 'Copy is the second step');
      await fillLetters(); await press(); await press(); // Check, then Next
      // Parts
      await until('document.querySelector(".tileboxes.is-parts")', 'the Parts screen');
      ok(await instr() === 'Put the parts in order.', 'the Parts instruction: ' + await instr());
      st = await stepNow(); ok(st.now === 2, 'Parts is the third step: ' + st.now);
      ok((await gapsNow()).length === 4, 'one box per part');
      const tiles = await tileTexts();
      ok(tiles.length === 5 && BECAUSE.every((b) => tiles.includes(b)), 'the four parts and one more: ' + tiles.join(','));
      const decoy = tiles.find((t) => !BECAUSE.includes(t));
      ok(decoy && !BECAUSE.includes(decoy), 'one wrong part: ' + decoy);
      ok(tiles.filter((t) => t !== decoy).join('') !== 'because', 'the tiles are not in word order');
      ok(!await ev('!!document.querySelector(".s6-boxes .lshown")'), 'the word is not shown on the Parts screen');
      ok(await ev('document.querySelectorAll(".s6-boxline .hearround").length') === 1, 'one Hear');
      await ev('globalThis.__lines = []');
      await tap('[data-hear]'); await sleep(300);
      ok(await ev('globalThis.__lines.join("|")') === 'because', 'Hear says the whole word only: ' + await ev('globalThis.__lines.join("|")'));
      const m = await S().measure({ boxes: '.s6-boxes .lgap', tiles: '.ltile', check: '[data-check], [data-next]', hear: '.s6-boxline .hearround', back: '[data-back]' });
      defects.push(...S().checks.firstScreen(m, p, { need: ['check'] }).map((x) => id + ' Parts: ' + x));
      if (m.scrollPx > 0) defects.push(id + ' Parts: page scrolls ' + m.scrollPx + ' px');
      if (m.tiles.some((t) => t.h < 47.5 || t.w < 47.5)) defects.push(id + ' Parts: a part tile is under 48 px');
      await S().shotAs(p, 'sb9-parts', 'garden');
      // a wrong part in a box is a slip: the decoy goes in the first box, the rest are right
      ok(await placeParts([decoy, 'c', 'au', 'se']) === 'ok', 'placed');
      await press();
      ok(/another tile|glowing/.test(await instr()), 'a slip line: ' + await instr());
      ok(await ev('document.querySelectorAll(".lgap.is-slip").length') >= 1, 'the wrong box is outlined');
      ok(await ev('document.querySelectorAll(".lgap.is-filled").length') === 3, 'the right parts stay');
      ok(await placeParts(['be']) === 'ok', 'the left part placed');
      await press();
      ok(await ev('!!document.querySelector("[data-next]")'), 'right: Next');
      ok(/Once more/.test(await ev('document.querySelector("[data-next]").textContent')), 'one slip: once more');
      await press();
      await until('document.querySelector(".tileboxes.is-parts") && !document.querySelector("[data-next]")', 'Parts again (the repeat)');
      ok(await placeParts(BECAUSE) === 'ok', 'placed in order'); await press();
      ok(!/Once more/.test(await ev('document.querySelector("[data-next]").textContent')), 'a clean go moves on'); await press();
      // the chunk steps
      for (let i = 0; i < 7; i += 1) {
        await until('document.querySelector(".s6-boxes .lgap") && !document.querySelector(".tileboxes.is-parts") && !document.querySelector("[data-next]")', 'chunk step ' + (i + 1));
        st = await stepNow(); ok(st.now === 3 + i, 'step ' + (i + 1) + ' is at ' + (3 + i) + ' in the strip: ' + st.now);
        const g = await gapsNow();
        ok(JSON.stringify(g) === JSON.stringify(CHUNK_GAPS[i]), 'chunk step ' + (i + 1) + ' hides ' + JSON.stringify(CHUNK_GAPS[i]) + ' (got ' + JSON.stringify(g) + ')');
        ok(await instr() === (g.length === 1 ? 'Fill the missing letter.' : 'Fill the missing letters.'), 'the one / many line: ' + await instr());
        ok(await ev('document.querySelectorAll(".s6-boxes .lshown").length') === 7 - g.length, 'the rest of the word is shown');
        if (i === 0 || i === 6) {
          const mm = await S().measure({ boxes: '.lgap, .lshown', tiles: '.ltile', check: '[data-check], [data-next]', hear: '.s6-boxline .hearround' });
          defects.push(...S().checks.firstScreen(mm, p, { need: ['check'] }).map((x) => id + ' chunk step ' + (i + 1) + ': ' + x));
        }
        if (i === 0) await S().shotAs(p, 'sb9-chunk-1', 'garden');
        await fillLetters(); await press(); await press();
      }
      // letter rung 1
      await until('document.querySelector(".s6-boxes .lgap") && !document.querySelector("[data-next]")', 'letter rung 1');
      st = await stepNow(); ok(st.now === 10, 'then letter rung 1 (1 letter missing): ' + st.now);
      ok((await gapsNow()).length === 1, 'one letter missing');
      S().report(defects, 'parts ' + id);
      await S().reset();
    });
  }

  H.scene('SB9 parts: a reload at a chunk step brings the word back there; the keyboard works the Parts step', async () => {
    const p = S().profile('iphone-14');
    await S().openAs(p, { seed: seed(p), wait: 'document.querySelector("main")' });
    await mount('hello');
    await pastFirstThen();
    await tap('[data-next]'); await sleep(500);
    await until('document.querySelector("[data-model]")', 'Copy');
    await fillLetters(); await press(); await press();
    await until('document.querySelector(".tileboxes.is-parts")', 'Parts');
    // the keyboard: Tab to a tile, Enter places it, Backspace takes the last back
    ok(await ev('(() => { const t = document.querySelector(".keyboard--tray .ltile"); t.focus(); return document.activeElement === t; })()'), 'a part tile takes focus');
    await key('Enter'); await sleep(150);
    ok(await ev('document.querySelectorAll(".tileboxes.is-parts .lgap.is-filled").length') === 1, 'Enter on a focused part places it');
    ok(await ev('document.activeElement && document.activeElement.classList.contains("ltile") && !document.activeElement.disabled'), 'the focus moves on to the next free part');
    await key('Enter'); await sleep(150);
    ok(await ev('document.querySelectorAll(".tileboxes.is-parts .lgap.is-filled").length') === 2, 'Enter again places the next');
    await key('Backspace'); await sleep(150);
    ok(await ev('document.querySelectorAll(".tileboxes.is-parts .lgap.is-filled").length') === 1, 'Backspace takes the last one back');
    await key(' '); await sleep(150); // Space on the focused tile is a native button press: the browser clicks it
    ok(await ev('document.querySelectorAll(".tileboxes.is-parts .lgap.is-filled").length') === 2, 'Space on a focused part places it');
    // finish Parts properly, then stop on the first chunk step
    for (let i = 0; i < 4; i += 1) { await key('Backspace'); await sleep(80); } // Backspace until every box is empty
    ok(await placeParts(BECAUSE) === 'ok', 'placed'); await press(); await press();
    await until('document.querySelector(".s6-boxes .lgap") && !document.querySelector(".tileboxes.is-parts")', 'chunk step 1');
    await fillLetters(); await press(); await press();
    await until('document.querySelector(".s6-boxes .lgap")', 'chunk step 2');
    ok(JSON.stringify(await gapsNow()) === '[0,1]', 'chunk step 2 is up');
    // the tries saved: r 1 with cs for Parts and chunk steps
    const saved = await ev(`(async () => { const St = await import('./js/store.js'); return St.readWords().results.filter((r) => r.j === 'f' || r.j === 'h').map((r) => [r.r, r.cs === undefined ? null : r.cs]); })()`);
    ok(saved.length >= 2 && saved.every((x) => x[0] === 1), 'every Parts and chunk-step try is stored with r 1: ' + JSON.stringify(saved));
    const css = saved.map((x) => x[1]).filter((c) => c !== null); // the Copy try has no cs
    ok(css.includes(1) && css.includes(2) && css.every((c) => c === 1 || c === 2), 'cs is 1 for Parts and 2 for chunk step 1, and no other: ' + JSON.stringify(saved));
    // leave and come back: the stone resumes at chunk step 2
    await mount('hello');
    await until('document.querySelector(".s6-boxes .lgap")', 'the word again');
    await sleep(300);
    const again = await stepNow();
    const g2 = await gapsNow();
    ok(JSON.stringify(g2) === '[0,1]' && again.now === 4, 'comes back at chunk step 2 (xxcause), strip position 4: ' + JSON.stringify(g2) + ' / ' + again.now);
    await S().reset();
  });

  // FIX-1 (Should 3): the longest words. Parts and chunk steps fit with Check and every tile in view, no page scroll, not under Safari's bar.
  const FIT = ['fantastically', 'everybody', 'irresponsible', 'thoughtful']; // 5 parts (the widest), 5 small parts (6 tiles), 5 parts, a long part
  for (const id of SIZES) {
    H.scene('SB9 parts: the longest words fit, garden and night (' + id + ')', async () => {
      const defects = [];
      const p = S().profile(id);
      for (const style of ['garden', 'night']) {
        for (const word of FIT) {
          await S().openAs(p, { night: style === 'night', seed: () => S().seedSbsChild({ year: 4, words: [word] }), wait: 'document.querySelector("main")' });
          await mount('hello');
          await pastFirstThen();
          await tap('[data-next]'); await sleep(500);
          await until('document.querySelector("[data-model]")', 'Copy ' + word);
          await fillLetters(); await press(); await press();
          await until('document.querySelector(".tileboxes.is-parts")', 'Parts ' + word);
          const tag = id + ' ' + style + ' ' + word;
          const m = await S().measure({ boxes: '.s6-boxes .lgap', tiles: '.ltile', check: '[data-check], [data-next]', hear: '.s6-boxline .hearround', back: '[data-back]' });
          defects.push(...S().checks.firstScreen(m, p, { need: ['check'] }).map((x) => tag + ' Parts: ' + x));
          if (m.scrollPx > 0) defects.push(tag + ' Parts: page scrolls ' + m.scrollPx + ' px');
          if (m.tiles.some((t) => t.h < 47.5 || t.w < 47.5)) defects.push(tag + ' Parts: a part tile is under 48 px');
          // put the parts in order, then the first chunk step
          const chunks = await ev(`(async () => { const W = await import('./js/word-info.js'); const e = W.findEntry(${q(word)}); return e ? e.chunks : null; })()`);
          ok(Array.isArray(chunks) && chunks.length >= (word === 'thoughtful' ? 2 : 5), word + ' has its parts: ' + JSON.stringify(chunks));
          ok(m.tiles.length === chunks.length + 1, tag + ' shows every part and one more: ' + m.tiles.length);
          ok(await placeParts(chunks) === 'ok', 'placed ' + word); await press(); await press();
          await until('document.querySelector(".s6-boxes .lgap") && !document.querySelector(".tileboxes.is-parts") && !document.querySelector("[data-next]")', 'chunk step 1 ' + word);
          const mm = await S().measure({ boxes: '.lgap, .lshown', tiles: '.ltile', check: '[data-check], [data-next]', hear: '.s6-boxline .hearround' });
          defects.push(...S().checks.firstScreen(mm, p, { need: ['check'] }).map((x) => tag + ' chunk step 1: ' + x));
          if (mm.scrollPx > 0) defects.push(tag + ' chunk step 1: page scrolls ' + mm.scrollPx + ' px');
          await S().reset();
        }
      }
      S().report(defects, 'parts fit ' + id);
    });
  }
}
