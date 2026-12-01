// SB14 (D52): the card of a word on the old chapter pages (Study, Spell it out, Quick game), for a year's chapter and for a grown-up's own chapter.
// It is the same card content as "Learn the meaning" (cards-doc.js cardOf, in the same order: card file, the account's card, the curriculum meaning, and for a
// typed word only, last of all, its dictionary definition) with the Chinese and the Cantonese key (SB12). A dictionary EXAMPLE sentence is never part of it:
// word-info.js no longer keeps one for a typed word, and the sentence shown is the card's `say` (a file's, the account's, or the curriculum's), held to the test guard.
import * as S from './store.js';
import * as W from './words-doc.js';
import * as Cards from './cards-doc.js';
import * as WPV from './wordpics-views.js';
import { hiddenWords } from './study-doc.js';
import { esc, boldWord, pictureState, picture } from './ui.js';
import { studyPicture } from './study-views.js';
import { cantoneseKey, mountCantonese } from './sbs-views.js';

const wordTry = (fn, otherwise) => { try { return fn(); } catch (e) { return otherwise; } };
const fetchJson = async (url) => { const res = await fetch(url); if (res.status === 404) throw new Error('none'); if (!res.ok) throw new Error('fail'); return res.json(); };
const dueNow = () => wordTry(() => (S.currentPlayer() ? hiddenWords(S.readWords(), W.localDay(Date.now())) : new Set()), new Set());

/** The card (cards-doc cardOf) of an entry as it is now: what the card files, the account and the curriculum know at this moment. */
export function cardFor(entry) {
  return Cards.cardOf(entry.word, entry, { hidden: dueNow(), hasImage: wordTry(() => pictureState(entry) === 'ready' && !!entry.image, false), ...WPV.cardExtras(entry.word) });
}
/** The entry the pictures and the games read, with the card's meaning and sentence in place of whatever the entry held (`card` rides along for the Chinese and the key). */
export const cardEntry = (entry, card) => ({ ...entry, meaning: { ...(entry.meaning || {}), definition: card.means, example: card.say }, card });

/**
 * Fetch the card files and look the words up with the account (P1), never longer than 2.5 s, never rejecting. A year's chapter passes `key` ('ch:<id>') and `chapter` (all its words): its words go through
 * SB13's `onTheGo` (once per chapter per page load, a word whose test is due never, `cardOnly` for a word with its own picture, a non-maker only the look-up). An own chapter
 * is already hooked by own-views.js (`own:<oid>`), so it passes no key: look-up only.
 */
export async function loadChapterCards(words, { key = '', chapter = null } = {}) {
  if (key) WPV.onTheGo(key, chapter || words); // the whole chapter, whichever page asks first (a one-word page must not use up the chapter's turn)
  await Promise.all([Cards.loadCards(words, fetchJson), WPV.lookupWords(words)]);
}
/** A short fingerprint of a list of cards: a page draws again only when it changed. */
export const cardsKey = (cards) => JSON.stringify(cards.map((c) => [c.word, c.means, c.say, c.tip, c.zh, c.v, c.cantonese, c.picKind, c.pic, c.jpg, c.acctPic, c.colour]));

/** The picture part of a card on these pages: a card file's svg when the word has no picture of its own, else what the page always showed (jpg, approved, account, sentence card, tile). */
export function cardPicture(eff, card, { plain = false } = {}) {
  if (card.pic && pictureState(eff) !== 'ready') return '<div class="pic" data-pic><img src="' + esc(card.pic) + '" alt="' + esc(card.alt) + '" width="200" height="150" loading="lazy" decoding="async"></div>';
  return plain ? picture(eff) : studyPicture(eff); // plain: the lettered tile (a page that shows the sentence itself)
}
/** Does the card show no picture (the sentence card, WP9, takes the picture's place)? Its body then has the card's full width. */
export const cardHasNoPic = (eff, card) => !(card.pic && pictureState(eff) !== 'ready') && pictureState(eff) === 'none' && !!eff.meaning.example;

/** What the card says: the meaning with its Chinese, the sentence with its Chinese (`sentence` false when a sentence card already shows it), the tip. */
export function cardText(card, { sentence = true } = {}) {
  const zh = card.zh;
  return (card.means ? '<p data-cmeans>' + esc(card.means) + '</p>' + (zh && zh.means ? '<p class="s6-zh" lang="zh-HK" data-zh="means">' + esc(zh.means) + '</p>' : '') : '')
    + (sentence && card.say ? '<p class="example" data-csay>' + boldWord(card.say, card.word) + '</p>' : '')
    + (card.say && zh && zh.say ? '<p class="s6-zh" lang="zh-HK" data-zh="say">' + esc(zh.say) + '</p>' : '')
    + (card.tip ? '<p class="small" data-ctip><b>Remember:</b> ' + esc(card.tip) + '</p>' : '');
}

// ---- updating a card in place (a card that arrives after the page has drawn) -----------------------------------------------------
const node = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };
/**
 * Draw nothing again: `root` (a word's card on the page) already shows `root.__parts`; give it the new `parts` ({ colour, nopic, pic, line, text, key }, html strings) and change
 * only what differs: the picture, the meta line, the text (meaning, sentence, Chinese, tip) and the Cantonese key. Nothing else is touched, so a focused button stays focused,
 * a running Cantonese recording keeps playing (its key is kept; a key already there is only given the new card), and the Spell page's letter highlight is not lost.
 * Hooks in the markup: the first child is the picture, `[data-cword]` the word, `[data-cline]` the meta line, `[data-ctext]` the text, `keyAfter` the button the key sits after.
 * `card` is the cards-doc card; `onPic(root)` is called when the picture was replaced (a sentence card's Hear button needs wiring).
 */
export function adoptCard(root, parts, card) { root.__parts = parts; root.__card = card; root.__canto = mountCantonese(root, card); }
export function patchCard(root, parts, card, { keyAfter, onPic = () => {} } = {}) {
  const prev = root.__parts || {};
  if (prev.colour !== parts.colour) { root.classList.remove('cc-' + prev.colour); root.classList.add('cc-' + parts.colour); }
  if (!!prev.nopic !== !!parts.nopic) root.classList.toggle('wordcard--nopic', !!parts.nopic);
  if (prev.pic !== parts.pic) { const old = root.firstElementChild; const n = node(parts.pic); if (old && n) { old.replaceWith(n); onPic(root); } }
  if (prev.line !== parts.line) {
    const old = root.querySelector('[data-cline]');
    if (old && parts.line) old.replaceWith(node(parts.line));
    else if (old) old.remove();
    else if (parts.line) { const at = root.querySelector('[data-cword]'); if (at) at.after(node(parts.line)); }
  }
  if (prev.text !== parts.text) { const t = root.querySelector('[data-ctext]'); if (t) t.innerHTML = parts.text; }
  const key = root.querySelector('[data-cantonese]');
  if (card.cantonese.length && !key) {
    const at = root.querySelector(keyAfter);
    if (at) { at.after(node(cantoneseKey(card))); if (root.__canto) root.__canto.stop(); root.__card = card; root.__canto = mountCantonese(root, card); }
  } else if (key && !card.cantonese.length) {
    if (key.getAttribute('aria-pressed') !== 'true') key.remove(); // one that is playing is left to finish
  } else if (key && root.__card) Object.assign(root.__card, card); // the key stays (and keeps playing); it reads the card's new words and version on its next press
  root.__parts = parts;
}
/** Run `change` and keep the page where it was: the first card that starts in view (else the last one in view) stays at the same height, whatever grows above it (Safari has no scroll anchoring). */
export function keepPlace(cards, change) {
  const list = [...cards];
  const at = list.find((el) => el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().top < window.innerHeight) || list.filter((el) => el.getBoundingClientRect().bottom > 0).pop() || null;
  const top = at ? at.getBoundingClientRect().top : 0;
  change();
  if (at && at.isConnected) { const d = at.getBoundingClientRect().top - top; if (d) window.scrollBy(0, d); }
}
export { cantoneseKey };
