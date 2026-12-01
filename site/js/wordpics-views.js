// SB11 (D49): the page side of the account's on-demand word pictures. wordpics.js is the client (no DOM); this file gives it to the screens:
//   - ui.js's picture() and the meaning cards ask `peek(word)` (a picture that is ready, or a box that is expected, or nothing);
//   - `prepare(words)` looks the words up (and, for a maker, asks for the missing ones) just before a screen draws, never waiting long;
//   - a watcher on <main> finds every kept box (`[data-wp]`), asks again every 4 s while it is on screen (60 s at most) and fades the picture in;
//   - `requestForWords(words)` is what a grown-up's save fires (fire and forget).
// OFF (WORDPICS_API = false in wordpics.js): none of this makes a request and every screen is exactly as it was.
// A child never sees a word about making, limits or errors; a box that never fills is taken away quietly.
import { createWordPics, WORDPICS_API } from './wordpics.js';
import { createBoxes } from './wordpics-boxes.js';
import { accountOrigin } from './account/config.js';
import * as S from './store.js';
import * as W from './words-doc.js';
import { hiddenWords } from './study-doc.js';
import { findEntry, useWordPrep } from './word-info.js';
import * as D from './data.js';
import { useSavedWords } from './own-data.js';
import { useWordPics, wordPicFailed, ownPictureOf } from './ui.js';
import { normaliseAccountCard, keptCard } from './cards-doc.js';
import { mentionsHidden } from './test-guard.js';
import { askable } from './wordpics-doc.js';

let client = null;
export const wp = () => client || (client = createWordPics({ origin: accountOrigin(typeof location === 'undefined' ? null : location), signedIn: () => !!S.currentPlayer(), online: () => navigator.onLine !== false }));
/** For tests and the smoke: forget the client (a new one is made on the next use). */
export const resetWordPics = () => { client = null; boxes = null; wentOnTheGo.clear(); };

const hidden = () => { try { return S.currentPlayer() ? hiddenWords(S.readWords(), W.localDay(Date.now())) : new Set(); } catch (e) { return new Set(); } };
/**
 * A word that already has a picture of its own (its jpg, a grown-up's approved picture, or a card file's svg) is asked about for its CARD TEXT only (SB12: every
 * word's card gets Chinese): P2 carries it in `cardOnly`, so no picture is ever made for it (it would spend the maker's allowance on a picture nobody sees).
 */
const hasStatic = (word) => {
  try {
    const e = findEntry(word);
    if (e && D.hasImage(e)) return true;
    if (ownPictureOf(word)) return true;
    const k = keptCard(word);
    return !!(k && k.pic);
  } catch (e) { return false; }
};

useWordPrep((words) => prepare(words));
useSavedWords((words) => requestForWords(words));
useWordPics({ peek: (word) => wp().peek(word), failed: (word) => wp().failed(word) });

/** Today's picture facts for a word: what cardOf() takes as `wp` and `account`. Nothing when the feature is off or the word is unknown. */
export const cardExtras = (word) => { try { return { wp: wp().peek(word), account: wp().card(word), canMake: wp().canMake }; } catch (e) { return {}; } };
/** SB12, P4: where a word's Cantonese recording is (`part` 'means' or 'say', `v` the card's version), or '' when it cannot be asked for. */
export const cantoneseUrl = (word, part, v) => { try { return wp().voice(word, part, v); } catch (e) { return ''; } };
/**
 * A word with no meaning of ours (a typed one) gets the account's card text as its meaning, when the account has made one (contract v2).
 * Anything else comes back as it was. The match game then has a definition to ask about, and the card is a full card.
 */
export function withAccountMeaning(entry) {
  try {
    if (!entry || (entry.meaning && entry.meaning.definition)) return entry;
    const card = normaliseAccountCard(wp().card(entry.word), entry.word);
    const due = hidden(); // the test guard covers what the account wrote: a card whose means or alt names a word whose test is due is not used
    if (!card || mentionsHidden(card.means, due) || mentionsHidden(card.alt, due)) return entry;
    return { ...entry, meaning: { partOfSpeech: (entry.meaning && entry.meaning.partOfSpeech) || 'word', definition: card.means, example: card.say && !mentionsHidden(card.say, due) ? card.say : '' } };
  } catch (e) { return entry; }
}
/** Is the feature live on this page (a request may be made)? */
export const wordPicsLive = () => { try { return !wp().off; } catch (e) { return false; } };

/**
 * Before a screen draws: look these words up and, for a family that may make them, ask for the missing ones. Waits at most `timeoutMs` (a slow account never
 * holds a screen), never rejects, and never asks about a word whose test is due or that has its own jpg.
 */
export async function prepare(words, { timeoutMs = 2500 } = {}) {
  if (!wordPicsLive()) return;
  let timer = null;
  try {
    await Promise.race([wp().prepare(words, { hidden: hidden(), cardOnly: hasStatic }), new Promise((r) => { timer = setTimeout(r, timeoutMs); })]);
  } catch (e) { /* no picture: nothing else changes */ } finally { if (timer !== null) clearTimeout(timer); }
}

/**
 * SB14: a look-up only (P1, never a request to make anything), for a page that shows the card the account already has (the old chapter pages). Waits at most
 * `timeoutMs`, never rejects, never reads a word whose test is due or asks the account about it. Asking to make is `onTheGo`'s job (SB13 rules), not this one's.
 */
export async function lookupWords(words, { timeoutMs = 2500 } = {}) {
  if (!wordPicsLive()) return;
  let timer = null;
  try {
    await Promise.race([wp().lookup(words, { hidden: hidden(), cardOnly: hasStatic }), new Promise((r) => { timer = setTimeout(r, timeoutMs); })]);
  } catch (e) { /* nothing to show */ } finally { if (timer !== null) clearTimeout(timer); }
}

/** A grown-up saved a week or a word list: ask for the words' pictures to be made (a family that may make them only). Never waits, never reports. */
export function requestForWords(words) {
  try { wp().request(words, { hidden: hidden(), cardOnly: hasStatic }); } catch (e) { /* ignore */ }
}

/**
 * SB13 (D51): make it on the go. Words saved before the account switch was on (or whose cards are still missing) are made when a maker family's session opens
 * Today, a week's group page or any job of a week (and an own chapter being studied): ONE background P1 + P2 for the week's askable words, `key` once per page
 * load (a week's id, 'own:<oid>'). Words whose test is due are never in it; a word with its own picture goes as `cardOnly` (hasStatic). Never waits, never
 * changes the screen, never rejects; a non-maker (P1 canMake false) or any failure (off, 401, 403, 429, 503, offline) means nothing, with no retry.
 * The client's own de-dupe (`asked`) means a Learn screen opened afterwards does not ask for the same words again.
 */
const wentOnTheGo = new Set();
export function onTheGo(key, words) {
  try {
    const k = String(key || '');
    if (!k || wentOnTheGo.has(k) || !wordPicsLive()) return;
    if (wp().looked && !wp().canMake) return; // this page load already knows this session cannot make anything: no more look-ups or asks (not stored: the next load looks again)
    const list = askable(words, { hidden: hidden() });
    if (!list.length) return; // nothing to ask (or all hidden): the week may still be tried when its test is done
    wentOnTheGo.add(k);
    go(list);
  } catch (e) { /* nothing changes */ }
}
/**
 * A typed word (no entry of ours) may have a grown-up's approved picture (SB6), which is not known until its look-up has answered: it is never sent before then,
 * or P2 would make a picture nobody sees. Curriculum words need no wait. If that look-up fails or is slow, the typed words are left out (Learn asks for them
 * after its own look-up); the others still go.
 */
async function go(list) {
  try {
    const typed = list.filter((w) => !findEntry(w));
    let approved = new Map();
    let send = list;
    if (typed.length) {
      const got = await import('./pictures-views.js').then((m) => m.approvedFor(typed)).catch(() => null);
      if (got) approved = got; else send = list.filter((w) => !typed.includes(w));
    }
    const due = hidden(); // read again: the wait may have been long enough for a test to fall due
    wp().request(send, { hidden: due, cardOnly: (w) => approved.has(w) || hasStatic(w) });
  } catch (e) { /* nothing changes */ }
}

// ---- the boxes that wait for a picture ----------------------------------------------------------------------------------------
function fill(el, word, url) {
  const alt = el.hasAttribute('data-alt') ? el.getAttribute('data-alt') : 'Picture for ' + word; // the builder passes '' on purpose
  const img = document.createElement('img');
  img.setAttribute('crossorigin', 'use-credentials'); // before src: the request is a credentialed CORS one from the start
  img.src = url;
  img.alt = alt;
  img.decoding = 'async';
  img.className = 'wp-fade';
  const isCard = el.hasAttribute('data-cardpic');
  if (isCard) {
    img.width = 200; img.height = 200;
    img.setAttribute('data-cardimg', ''); img.setAttribute('data-wpcard', '');
    img.addEventListener('error', () => { wordPicFailed(word); el.remove(); });
    el.removeAttribute('data-wp'); el.removeAttribute('aria-hidden'); el.removeAttribute('data-alt');
    el.append(img);
  } else {
    img.setAttribute('data-wppic', word);
    el.replaceWith(img); // the ui.js error listener takes the tile's place if it cannot load
  }
  const show = () => requestAnimationFrame(() => img.classList.add('is-in'));
  if (img.complete && img.naturalWidth) show(); else img.addEventListener('load', show, { once: true });
}
/** No picture came: the box shows what the screen showed before SB11 (the tile in the same box, the sentence card, or nothing). A meaning card has no picture box then. */
function drop(el) {
  if (el.hasAttribute('data-cardpic')) { el.remove(); return; }
  const outer = el.closest('[data-fbo]');
  if (outer) { outer.outerHTML = outer.getAttribute('data-fbo'); return; }
  const fb = el.getAttribute('data-fb');
  if (fb !== null) {
    const box = document.createElement('div');
    box.innerHTML = fb;
    if (el.closest('[data-sbs], .b6')) box.querySelectorAll('b, br').forEach((x) => x.remove()); // a screen that spells the word never shows its letter
    el.replaceWith(...box.childNodes);
    return;
  }
  el.remove();
}
const boxesOf = () => createBoxes({ client: wp(), hidden, fill, drop, isPaused: () => typeof document !== 'undefined' && document.hidden });
let boxes = null;
function scan(node) {
  if (!node || node.nodeType !== 1) return;
  const found = node.matches && node.matches('[data-wp]') ? [node] : [];
  found.push(...node.querySelectorAll('[data-wp]'));
  if (found.length) (boxes || (boxes = boxesOf())).add(found);
}
let watching = false;
/** Start looking for kept boxes under <main> (once, and only while the switch is on: off, nothing is observed). A box already ready when seen is filled at once. */
export function startWordPics(root) {
  if (watching || !WORDPICS_API || !root || typeof MutationObserver !== 'function') return;
  watching = true;
  new MutationObserver((muts) => { for (const m of muts) m.addedNodes.forEach(scan); }).observe(root, { childList: true, subtree: true });
  scan(root);
}
