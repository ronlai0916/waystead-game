// SB11 (D49, contract v1/v2): word pictures and card text made on demand by the Waystead account. THIS FILE IS PURE: no fetch, no DOM, no clock.
// The account answers three things (WP-P.md): P1 GET /api/wordpics?words=a,b (where words stand, with the card text when it is ready),
// P2 POST /api/wordpics {words} (maker families only: start what is missing), P3 GET /api/wordpics/image/<word>?v=<v> (the picture).
// A child never sees any of this: no word about making, limits or errors. Nothing here is ever stored on the device.
import { normaliseAccountCard } from './cards-doc.js';

export const MAX_WORDS = 20; // P1 and P2 take at most 20 words a call
export const POLL_MS = 4000; // a screen that waits for a picture asks again this often ...
export const WATCH_MS = 60000; // ... for at most this long
export const WORD_RE = /^[a-z]{2,24}$/;
export const V_RE = /^[0-9a-f]{8}$/;
export const STATUSES = Object.freeze(['ready', 'making', 'none', 'missing']);

/**
 * The words the account may be asked about: lower case, [a-z]{2,24}, once each, and never a word whose test is due (`hidden`, a Set of lower-case
 * words: the test guard) or one the caller wants left out altogether (`skip`, a Set or a function). SB12: a word with its own picture is no longer skipped: it is
 * asked about too, for its card text only (see wordpics.js `cardOnly`).
 */
export function askable(words, { hidden = null, skip = null } = {}) {
  const seen = new Set();
  const out = [];
  for (const w of Array.isArray(words) ? words : []) {
    const k = typeof w === 'string' ? w.trim().toLowerCase() : '';
    if (!WORD_RE.test(k) || seen.has(k)) continue;
    if (hidden && typeof hidden.has === 'function' && hidden.has(k)) continue;
    if (skip && (typeof skip === 'function' ? skip(k) : typeof skip.has === 'function' && skip.has(k))) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
}

/** The list cut into calls of at most `n` words, in order. */
export function batches(list, n = MAX_WORDS) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

/**
 * One item of a P1 or P2 answer, checked: { status, v, card, cardStatus } or null when it is not an item for a word asked.
 * `status` is the PICTURE's, `cardStatus` the card text's (the real account sends both). An unknown status is 'none'. A picture that says 'ready' without
 * a valid `v` (8 hex) is not ready: 'none' (never an address with no version in it). The card is kept only when cardStatus is 'ready' and the text passes.
 */
export function parseItem(it, want) {
  if (!it || typeof it.word !== 'string' || !want.has(it.word)) return null;
  let status = STATUSES.includes(it.status) ? it.status : 'none';
  const v = status === 'ready' && typeof it.v === 'string' && V_RE.test(it.v) ? it.v : '';
  if (status === 'ready' && !v) status = 'none';
  const card = normaliseAccountCard(it.card, it.word);
  const cardStatus = card && (it.cardStatus === undefined || it.cardStatus === 'ready') ? 'ready' : STATUSES.includes(it.cardStatus) && it.cardStatus !== 'ready' ? it.cardStatus : 'none';
  return { status, v, card: cardStatus === 'ready' ? card : null, cardStatus };
}

/** A P1 answer, checked against the words asked: { canMake, items: Map(word -> item) } or null when it is not an answer. */
export function parseLookup(data, asked) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.items)) return null;
  const want = new Set(asked);
  const items = new Map();
  for (const it of data.items) { const x = parseItem(it, want); if (x) items.set(it.word, x); }
  return { canMake: data.canMake === true, items };
}

/** P2's answer: Map(word -> item) for the words asked, read in full like P1's (a word another family just made comes back ready, with its v). */
export function parseMake(data, asked) {
  const want = new Set(asked);
  const out = new Map();
  for (const it of data && Array.isArray(data.items) ? data.items : []) { const x = parseItem(it, want); if (x) out.set(it.word, x); }
  return out;
}

/** P3: where a ready picture is (v is in the address, so a new picture is a new address). */
export const imageUrl = (origin, word, v) => String(origin).replace(/\/+$/, '') + '/api/wordpics/image/' + encodeURIComponent(word) + (V_RE.test(v || '') ? '?v=' + v : '');

/** SB12, P4: where a word's Cantonese recording is (part 'means' or 'say'; `v` is the card version, so new text is a new address). '' for anything else. */
export const voiceUrl = (origin, word, part, v) => (WORD_RE.test(word || '') && (part === 'means' || part === 'say') && V_RE.test(v || '')
  ? String(origin).replace(/\/+$/, '') + '/api/wordpics/voice/' + encodeURIComponent(word) + '?part=' + part + '&v=' + v : '');

/**
 * Where a word's picture comes from, in the one order every screen uses:
 *   'static'  the jpg that ships with the game
 *   'account' the account has one that is ready
 *   'watch'   a maker's account is expecting one (it is being made, or P2 is asked for it): reserve the box and watch
 *   'none'    nothing: no picture, no message
 * `state` is the cached P1 item ({ status }) or null when the word was never looked up.
 */
export function sourceFor({ hasStatic, state, canMake }) {
  if (hasStatic) return 'static';
  if (state && state.status === 'ready') return 'account';
  if (canMake && state && (state.status === 'missing' || state.status === 'making')) return 'watch';
  return 'none';
}

/** The watch: ask again every POLL_MS while the screen shows, for WATCH_MS at most. `due` is when the next ask is, or null when the watch is over. */
export function nextAsk(startedAt, now) {
  const elapsed = now - startedAt;
  if (elapsed >= WATCH_MS) return null;
  return Math.min(POLL_MS, WATCH_MS - elapsed);
}

/** alt text: the card's own, else "Picture for <word>" (the wording the game always used). */
export const altFor = (word, cardAlt) => (cardAlt && String(cardAlt).trim() ? String(cardAlt).trim() : 'Picture for ' + word);
