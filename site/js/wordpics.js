// SB11 (D49, contract v1/v2): the client of the account's word pictures, made on demand. No DOM. Rules that are pure are in wordpics-doc.js.
//
// SHIPS ON (since 30 Nov 2026): the account side decides. Its WORDPICS_ENABLED switch off means it answers 404 to everything here, and then
// nothing is shown and nothing more is asked for the rest of the page load. `WORDPICS_API = false` (or `enabled: false`) means no request is ever made.
//   lookup(words)  P1: where these words stand (batches of 20, deduped, kept in memory for this page load, with the answer's v and card text)
//   ensure(words)  P2: ask for the "missing" ones to be made, when this session's family may make them (canMake). One call after another.
//   url(word, v)   P3: the picture's address
//   voice(word, part, v)  P4 (SB12): where a word's Cantonese recording is (the page fetches it itself, with credentials, as a blob)
// SB12 (contract v3): `cardOnly` (a Set or a function) names words that have a picture of their own (jpg, SB6, svg): they are looked up and asked for like the
// rest, but P2 carries them in `cardOnly` (the card text only, never a picture) and they are never expected to have an account picture.
//   watch(words)   re-ask P1 every 4 s while the screen shows, 60 s at most
// Signed out, offline, a slow answer or any error means "no picture", silently. A 401 stops every further call (the account's own gate shows the
// sign-in card when it sees it); nothing here ever retries in a loop. A child sees no message about any of this.
// Every call: credentials 'include', mode 'cors', cache 'no-store'. Nothing is logged or stored. A word that is not [a-z]{2,24}, or whose test is
// due (the test guard: `hidden`), is never asked about.
import { askable, batches, parseLookup, parseMake, imageUrl, voiceUrl, nextAsk, MAX_WORDS, POLL_MS } from './wordpics-doc.js';

export const WORDPICS_API = true;
export const TIMEOUT_MS = 8000;

const FINAL = new Set(['ready', 'none']);
const finalItem = (st) => !!st && FINAL.has(st.status) && st.cardStatus !== 'making';

export function createWordPics({
  origin, fetch: doFetch = (...a) => globalThis.fetch(...a), enabled = WORDPICS_API, signedIn = () => true, online = () => true,
  timeoutMs = TIMEOUT_MS, now = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t),
} = {}) {
  let off = !enabled; // a 404 from the account's routes turns it off for this page load
  let halted = false; // a 401: no further call this page load
  let canMake = false; // the last P1 answer's word
  let looked = false; // SB13: a P1 has been answered this page load (so canMake is known)
  const cache = new Map(); // word -> { status, v, card, cardStatus }
  const asked = new Set(); // words P2 was asked for this page load: never again, whatever happens
  const ownPic = new Set(); // words with a picture of their own (SB12): card text only, no picture box, no picture watch
  const gaveUp = new Set(); // words a watch ended on (60 s, none): nothing is reserved for them any more
  const blocked = new Set(); // words the account would not start (limited, paused, not allowed): no box and no polling for them this page load
  const base = () => String(origin).replace(/\/+$/, '');
  // One call at a time: a second look-up of the same words (a save and a screen, two saves) waits its turn and finds the answer already kept.
  let tail = Promise.resolve();
  const queue = (fn) => { const p = tail.then(fn, fn); tail = p.then(() => {}, () => {}); return p; };

  async function call(method, path, body) {
    if (off || halted || !signedIn() || !online()) return null;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimer(() => { if (ctl) ctl.abort(); }, timeoutMs);
    const init = { method, credentials: 'include', mode: 'cors', cache: 'no-store', headers: {}, ...(ctl ? { signal: ctl.signal } : {}) };
    if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    try {
      const res = await doFetch(base() + path, init);
      if (res.status === 404) off = true;
      else if (res.status === 401) halted = true;
      let data = null;
      if (res.status !== 204) { try { data = await res.json(); } catch (e) { data = null; } }
      return { ok: res.ok, status: res.status, data };
    } catch (e) {
      return null; // offline, refused, aborted: no picture
    } finally { clearTimer(timer); }
  }

  const wordsOf = (words, o = {}) => {
    const list = askable(words, { hidden: o.hidden, skip: o.skip });
    const co = o.cardOnly;
    if (co) for (const w of list) if (typeof co === 'function' ? co(w) : typeof co.has === 'function' && co.has(w)) ownPic.add(w);
    return list;
  };

  async function lookupNow(words, o = {}) {
    const list = wordsOf(words, o);
    const need = list.filter((w) => (o.fresh ? !finalItem(cache.get(w)) : !cache.has(w)));
    for (const b of batches(need, MAX_WORDS)) {
      const r = await call('GET', '/api/wordpics?words=' + encodeURIComponent(b.join(',')));
      if (!r || !r.ok) break; // any problem: stop; the next screen may try once more
      const got = parseLookup(r.data, b);
      if (!got) break;
      canMake = got.canMake;
      looked = true;
      for (const [w, st] of got.items) cache.set(w, st);
    }
    const out = new Map();
    for (const w of list) if (cache.has(w)) out.set(w, cache.get(w));
    return out;
  }
  /** P1 for these words (those not yet known, or with `fresh` those not yet final). Never rejects. Answers Map(word -> { status, v, card, cardStatus }). */
  const lookup = (words, o = {}) => queue(() => lookupNow(words, o));

  async function ensureNow(words, o = {}) {
    const list = wordsOf(words, o);
    await lookupNow(list, o);
    const started = [];
    if (!canMake) return started;
    // a card without Chinese reads "missing" at the account, so a word whose picture is ready can still need its card; a word with its own picture needs only that
    const missing = list.filter((w) => { const st = cache.get(w); return !!st && !asked.has(w) && (st.cardStatus === 'missing' || (!ownPic.has(w) && st.status === 'missing')); });
    for (let i = 0; i < missing.length; i += MAX_WORDS) {
      const b = missing.slice(i, i + MAX_WORDS);
      b.forEach((w) => asked.add(w));
      const only = b.filter((w) => ownPic.has(w));
      const r = await call('POST', '/api/wordpics', only.length ? { words: b, cardOnly: only } : { words: b });
      const rest = () => missing.slice(i).forEach((w) => blocked.add(w)); // nothing more is started this page load: no box, no polling for these
      if (!r) { rest(); break; }
      if (r.status === 403 || r.status === 503) { canMake = false; rest(); break; }
      if (r.status === 429 || !r.ok) { rest(); break; }
      const got = parseMake(r.data, b);
      for (const [w, st] of got) {
        cache.set(w, st);
        if (st.status === 'missing' && !ownPic.has(w)) blocked.add(w); // the account left it (over the hourly limit)
        else started.push(w);
      }
      if (r.data && r.data.limited === true) { missing.slice(i + MAX_WORDS).forEach((w) => blocked.add(w)); break; }
    }
    return started;
  }
  /**
   * P2 for the words that are "missing", when this session may make them (canMake), batches of 20 one after another. Answers the words that were started.
   * A 403, 429 or 503, or `limited`, ends it: the words left are not expected any more this page load. Never rejects.
   */
  const ensure = (words, o = {}) => queue(() => ensureNow(words, o));

  /** Look up, then ask for what is missing: what a screen does before it draws the pictures. */
  async function prepare(words, o = {}) {
    const list = wordsOf(words, o);
    await ensure(list, o);
    return new Map(list.filter((w) => cache.has(w)).map((w) => [w, cache.get(w)]));
  }

  /** Fire and forget, for a grown-up's save (a week, a word list): P1 then one P2 for the missing words. Never waits, never rejects, never reports. */
  function request(words, o = {}) {
    return ensure(words, o).then(() => {}, () => {});
  }

  const picPending = (w) => { const st = cache.get(w); return !!st && !ownPic.has(w) && !blocked.has(w) && !gaveUp.has(w) && (st.status === 'making' || st.status === 'missing') && canMake; };
  const cardPending = (w) => { const st = cache.get(w); return !!st && st.cardStatus === 'making'; };

  /**
   * Re-ask P1 every POLL_MS (WATCH_MS in all) for words whose picture or card text is still being made, while isShowing() says the screen is still there
   * (and not while isPaused(), the tab hidden). First ask after `first` ms (default POLL_MS; a screen that comes back asks at once).
   * onReady(word, { ..., url }) when the picture is ready; onCard(word, item) when the card text arrives; onGone(word) when the picture turns out to be none or the
   * time is up; onStop(words) when the screen has gone before it was over (the claim on those words is released). Answers { stop, pending }.
   */
  function watch(words, { isShowing = () => true, isPaused = () => false, onReady = () => {}, onCard = () => {}, onGone = () => {}, onStop = () => {}, hidden = null, first = POLL_MS } = {}) {
    let pending = wordsOf(words, { hidden }).filter((w) => picPending(w) || cardPending(w));
    const startedAt = now();
    let timer = null;
    let stopped = false;
    const cardShown = new Set();
    const finish = () => { stopped = true; if (timer !== null) clearTimer(timer); timer = null; };
    const stopAll = () => { const left = pending; pending = []; finish(); try { onStop(left); } catch (e) { /* ignore */ } };
    const giveUp = () => { const left = pending; pending = []; finish(); left.forEach((w) => { if (picPending(w)) { gaveUp.add(w); try { onGone(w); } catch (e) { /* ignore */ } } }); try { onStop([]); } catch (e) { /* ignore */ } };
    const schedule = (delay) => {
      if (stopped) return;
      if (!pending.length) { finish(); return; }
      if (off || halted) { giveUp(); return; }
      const wait = nextAsk(startedAt, now());
      if (wait === null) { giveUp(); return; }
      timer = setTimer(tick, delay === undefined ? wait : Math.min(delay, wait));
    };
    async function tick() {
      timer = null;
      if (stopped) return;
      if (!isShowing()) { stopAll(); return; } // the screen has gone: the claim is let go, nothing is shown
      if (isPaused()) { schedule(); return; } // a hidden tab does not poll
      await lookup(pending, { fresh: true });
      if (stopped) return;
      if (!isShowing()) { stopAll(); return; }
      const still = [];
      for (const w of pending) {
        const st = cache.get(w) || {};
        let keep = false;
        if (st.cardStatus === 'ready' && st.card && !cardShown.has(w)) { cardShown.add(w); try { onCard(w, st); } catch (e) { /* ignore */ } }
        if (st.status === 'ready') { try { onReady(w, { ...st, url: imageUrl(base(), w, st.v) }); } catch (e) { /* ignore */ } }
        else if (st.status === 'none' || blocked.has(w) || (st.status === 'missing' && !canMake)) { gaveUp.add(w); try { onGone(w); } catch (e) { /* ignore */ } }
        else keep = true;
        if (!keep && st.cardStatus === 'making') keep = true; // the picture is settled; the card text is still on its way
        if (keep) still.push(w);
      }
      pending = still;
      schedule();
    }
    schedule(first);
    return { stop: finish, get pending() { return pending.slice(); } };
  }

  return {
    get off() { return off || halted; },
    get canMake() { return canMake && !off && !halted; },
    /** SB13: once a P1 has answered this page load, whether this session may make anything is known (not stored anywhere). */
    get looked() { return looked; },
    lookup, ensure, prepare, request, watch,
    /** P3: where a ready picture is. */
    url: (word, v) => (off ? '' : imageUrl(base(), word, v)),
    /** P4 (SB12): where a Cantonese recording of a card is ('' when the part or version is not valid, or the feature is off). */
    voice: (word, part, v) => (off ? '' : voiceUrl(base(), String(word).toLowerCase(), part, v)),
    /** What the cache holds for a word, or null. */
    state: (word) => cache.get(String(word).toLowerCase()) || null,
    /** For drawing, synchronously: { url } when the picture is ready, { wait: true } when a maker's screen expects one, else null. */
    peek(word) {
      const w = String(word).toLowerCase();
      if (off || halted || gaveUp.has(w) || blocked.has(w) || ownPic.has(w)) return null; // a word with a picture of its own never waits for another
      const st = cache.get(w);
      if (!st) return null;
      if (st.status === 'ready') return { url: imageUrl(base(), w, st.v) };
      if (canMake && (st.status === 'missing' || st.status === 'making')) return { wait: true };
      return null;
    },
    /** The account's card text for a word (not yet checked by cards-doc), or null. Only when its cardStatus is ready. */
    card: (word) => { const st = cache.get(String(word).toLowerCase()); return st && st.cardStatus === 'ready' && st.card ? st.card : null; },
    /** Is the card text of this word still being made? */
    cardMaking: (word) => cardPending(String(word).toLowerCase()),
    /** A picture that would not load: it is not shown again this page load. */
    failed(word) { const w = String(word).toLowerCase(); const st = cache.get(w); if (st) cache.set(w, { ...st, status: 'none' }); gaveUp.add(w); },
    forget() { cache.clear(); asked.clear(); ownPic.clear(); gaveUp.clear(); blocked.clear(); canMake = false; looked = false; },
  };
}
