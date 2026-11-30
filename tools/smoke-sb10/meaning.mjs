// SB10 D43/D44: Learn the meaning cards, the match game with Peek (shows the card), and the owed meaning game kept with the place.
// Card files are served (H.serve) from tests/fixtures/sb10/cards/ (3 small pilot cards, copied into the repo) so the real json and svg are used.
//   CHROME_PATH=... flock /tmp/claude-0/smoke.lock node tools/sb2-smoke.mjs <fresh dir> 'SB10 D44*'   (and 'SB10 D43*')
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const PILOT = fileURLToPath(new URL('../../tests/fixtures/sb10/cards/', import.meta.url));
const WORDS = ['guard', 'island', 'because'];
export default function (H) {
  const { ev, until, sleep, ok, has, click, style, shot, send } = H;
  const S = () => H.S6;
  const q = JSON.stringify;
  const serveCards = () => { for (const w of WORDS) { H.serve('data/cards/' + w + '.json', readFileSync(PILOT + w + '.json', 'utf8')); H.serve('assets/cards/' + w + '.svg', readFileSync(PILOT + w + '.svg', 'utf8')); } };
  const view = async (w, h, mobile) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); await sleep(200); await ev('window.scrollTo(0, 0)'); };
  const box = (sel) => ev(`(() => { const e = document.querySelector(${q(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right), ih: innerHeight, iw: innerWidth }; })()`);
  // mount learnScreen / thenGame directly with the real cards of three words
  const mount = (which) => ev(`(async () => {
    const [V, Cards, I] = await Promise.all([import('./js/sbs-views.js'), import('./js/cards-doc.js'), import('./js/word-info.js')]);
    V.ensureCss(); document.body.classList.add('is-sbs'); document.querySelector('main').classList.add('sbs-main');
    const words = ${q(WORDS)};
    const getJson = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('no'); return r.json(); };
    await Cards.loadCards(words, getJson);
    const entries = words.map((w) => { const e = I.entryFor(w); return e || { word: w, chunks: [w], meaning: { definition: 'Something that matters ' + w, example: 'This is ' + w + '.' } }; });
    const cards = entries.map((e) => Cards.cardOf(e.word, e));
    const main = document.querySelector('main');
    if (window.__off) window.__off.destroy();
    if (${q(which)} === 'learn') window.__off = V.learnScreen(main, { cards, entries, onDone() { window.__learnDone = true; } });
    else {
      const items = entries.map((e, i) => ({ entry: e, options: ['Right: ' + e.word, 'Other one', 'Third one'], correct: 0 }));
      window.__off = V.thenGame(main, { items, cards, ms: 5000, onDone(r) { window.__results = r; } });
    }
    return cards.map((c) => c.picKind + ':' + c.colour).join(',');
  })()`);
  const wait = (sel) => until(`document.querySelector(${q(sel)})`, sel, 8000);

  for (const id of ['iphone-se', 'iphone-14', 'ipad-landscape-bars']) {
    H.scene('SB10 D44: Learn the meaning cards then the match with Peek: in view, garden and night (' + id + ')', async () => {
      serveCards();
      const p = S().profile(id);
      await S().openAs(p, { seed: () => S().seedSbsChild({ year: 4, words: ['build'] }), wait: 'document.querySelector("main")' });
      for (const st of ['night', 'garden']) {
        await style(st);
        const kinds = await mount('learn'); await wait('[data-card]'); await sleep(900);
        ok(/svg/.test(kinds), 'the cards found their svg: ' + kinds);
        const iw = await ev('innerWidth'); const ih = await ev('innerHeight'); const live = async () => ih - await ev(`parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-reserve')) || 0`); // the reserve the page itself works to (device.js writes it; the profile's number is the design's, the page's own is what it aims at)
        for (let i = 0; i < WORDS.length; i += 1) {
          const got = await ev('document.querySelector("[data-card]").dataset.card'); ok(got.toLowerCase() === WORDS[i], 'card ' + (i + 1) + ' is ' + WORDS[i] + ' (got ' + got + ')');
          ok(await has('[data-cmeans]') && await has('[data-csay]'), 'what it means and a sentence are shown');
          await until('(document.querySelector("[data-cardimg]")||{}).complete !== false', 'picture settled', 4000).catch(() => {});
          const nb = await box('[data-next]'); const cb = await box('[data-card]');
          ok(nb && nb.t >= 0 && nb.b <= await live() + 0.5, 'Next in view above the bar (card ' + (i + 1) + ', ' + st + ', line ' + await live() + '): ' + JSON.stringify(nb));
          ok(cb && cb.t >= 0 && cb.l >= 0 && cb.r <= iw, 'the card fits across: ' + JSON.stringify(cb));
          ok(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, 'no sideways scroll');
          if (i === 0) await shot('d44-learn-' + st + '-' + id);
          await click('[data-next]'); await sleep(350);
        }
        ok(await ev('window.__learnDone') === true, 'after the last card, on to the match');
        await ev('window.__learnDone = false');
        await mount('then'); await wait('[data-options]'); await sleep(300);
        const pb = await box('[data-peekbtn]'); const kb = await box('[data-check]');
        ok(pb && kb && pb.b <= await live() + 0.5 && kb.b <= await live() + 0.5, 'Peek and Check in view: ' + JSON.stringify([pb, kb]));
        ok(!await has('[data-peekcard]'), 'no card before Peek');
        await click('[data-peekbtn]'); await sleep(500);
        ok(await has('[data-peekcard] [data-card]'), 'Peek shows the card');
        ok(await ev('[...document.querySelectorAll("[data-opt]")].every((b) => b.disabled)'), 'the options wait while the card shows');
        await until('!document.querySelector("[data-peekcard]")', 'the card goes again', 15000);
        ok(await ev('[...document.querySelectorAll("[data-opt]")].every((b) => !b.disabled)'), 'the options are back');
        await shot('d44-match-' + st + '-' + id);
        // answer: first word peeked, so not clean; other two clean
        await click('[data-opt="0"]'); await click('[data-check]'); await sleep(350);
        for (let i = 1; i < 3; i += 1) { await click('[data-opt="0"]'); await click('[data-check]'); await sleep(350); }
        const r = await ev('JSON.stringify(window.__results)');
        const res = JSON.parse(r);
        ok(res.length === 3 && res[0].peeks === 1 && res[0].clean === false && res[1].clean === true, 'a peeked answer is not clean: ' + r);
      }
      await S().reset();
    });
  }

  H.scene('SB10 D43: an owed meaning game is shown first on the stone, with the cards, and Today shows the row (iphone-14)', async () => {
    serveCards();
    const p = S().profile('iphone-14');
    await S().openAs(p, { seed: () => S().seedSbsChild({ year: 4, words: WORDS, extra: (d) => H.W.markStep(d, H.W.groupById(d, 'g1'), 'hello', H.MON, Date.parse(H.MON + 'T09:00:00')) }), wait: 'document.querySelector("main")' });
    // keep an owed note in the place record, as a Stop for now would
    const note = await ev(`(() => { const pid = JSON.parse(localStorage.getItem('wa.player') || 'null'); if (!pid || !pid.id) return 'no player'; const now = Date.now();
      localStorage.setItem('sb.sbs:' + pid.id, JSON.stringify({ v: 1, only: 1, owed: { 'g1|fix': { words: ${q(WORDS)}, at: now } }, at: now })); return 'ok'; })()`);
    ok(note === 'ok', 'owed note written: ' + note);
    await ev('location.hash = "#/words/g/g1/study/fix"');
    await until('document.querySelector("[data-card]")', 'the cards come first', 12000);
    ok(await has('[data-card]') && !await has('.lgap'), 'Learn the meaning shows before any rung');
    ok(await ev('document.querySelector("[data-card]").dataset.card') === WORDS[0], 'the first owed word');
    // Stop for now (leave the page) keeps it
    await ev('location.hash = "#/"');
    await until('document.querySelector("[data-room]")', 'Today');
    await ev('window.__preReload = 1; setTimeout(() => location.reload(), 0); 1'); await until('!window.__preReload && document.querySelector("[data-room]")', 'Today after reload', 12000);
    const kept = await ev(`(() => { const pid = JSON.parse(localStorage.getItem('wa.player')).id; const r = JSON.parse(localStorage.getItem('sb.sbs:' + pid) || 'null'); return !!(r && r.owed && r.owed['g1|fix']); })()`);
    ok(kept, 'the note survives leaving and reloading');
    ok(await has('[data-owed]'), 'Today shows "Finish your meaning game"');
    const ob = await box('[data-owed]'); ok(ob && ob.t >= 0 && ob.b <= ob.ih, 'the row is in view');
    await S().reset();
  });
}
