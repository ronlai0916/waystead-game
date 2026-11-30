// SB11: the boxes that wait for a picture, with no DOM of their own so a test can drive them with fake elements and timers.
// Every kept box is an element with the word it waits for. A box is given to `add`; the word is watched (wordpics.js `watch`) while any of its boxes is still on the
// page. A screen that is left lets go of its claim (`onStop`), so a later screen with the same word starts a fresh watch, asking at once, and shows the picture
// when it is ready (M1). A box whose picture turns out to be none, or never comes in 60 s, is given back what it would have shown before (`drop`).
// fill(el, word, url) and drop(el, word) are the page's; isLive(el) says the element is still on the page; isPaused() says the tab is hidden.
export function createBoxes({ client, hidden = () => null, fill, drop, isLive = (el) => !!el.isConnected, isPaused = () => false, wordOf = (el) => el.getAttribute('data-wp') }) {
  const boxes = new Map(); // word -> { els: Set, watching, watchedBefore }
  const entry = (w) => { if (!boxes.has(w)) boxes.set(w, { els: new Set(), watching: false, watchedBefore: false }); return boxes.get(w); };
  const live = (b) => { for (const el of [...b.els]) if (!isLive(el)) b.els.delete(el); return b.els; };

  function adopt(words) {
    const fresh = words.filter((w) => !entry(w).watching);
    if (!fresh.length) return;
    const again = fresh.some((w) => entry(w).watchedBefore);
    fresh.forEach((w) => { entry(w).watching = true; entry(w).watchedBefore = true; });
    client.watch(fresh, {
      hidden: hidden(),
      first: again ? 0 : undefined, // a screen that comes back asks at once: the picture may have been made meanwhile
      isShowing: () => fresh.some((w) => live(entry(w)).size > 0),
      isPaused,
      onReady: (w, st) => { const b = entry(w); for (const el of live(b)) fill(el, w, st.url); b.els.clear(); b.watching = false; },
      onGone: (w) => { const b = entry(w); for (const el of live(b)) drop(el, w); b.els.clear(); b.watching = false; },
      onStop: (left) => { for (const w of left) { const b = entry(w); live(b); b.watching = false; } fresh.forEach((w) => { const b = entry(w); if (!b.els.size) b.watching = false; }); },
    });
  }

  /** New kept boxes on the page: [{ el, word }] (or elements, with wordOf). */
  function add(els) {
    const words = new Set();
    for (const it of els) {
      const el = it.el || it;
      const w = it.word || wordOf(el);
      if (!w) continue;
      const st = client.state(w);
      if (st && st.status === 'ready') { fill(el, w, client.url(w, st.v)); continue; } // it arrived before the box was seen
      if (!client.peek(w)) { drop(el, w); continue; } // not expected any more (none, limited, or a watch already gave up)
      entry(w).els.add(el);
      words.add(w);
    }
    if (words.size) adopt([...words]);
  }
  return { add, adopt, get words() { return [...boxes.keys()]; }, live: (w) => (boxes.has(w) ? live(boxes.get(w)).size : 0) };
}
