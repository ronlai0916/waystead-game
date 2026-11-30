// SB10 (D44, D46): the meaning card of a word, for "Learn the meaning" before the match game and for Peek in it. Pure apart from `loadCards`, which
// is given the function that fetches a JSON file (never a global), so Node can test it.
//
// A card is the curriculum's own meaning (definition, example, the jpg it has) merged with an OPTIONAL file `data/cards/<lower-word>.json`
//   { "v": 1, "word", "colour": sky|leaf|sun|berry|sea|plum, "means", "say", "tip", "alt", "pic": "<word>.svg" }
// The file is fetched lazily and kept in memory. A missing file (404), a network failure or bad JSON means "no file": the card is built from the
// curriculum alone. Every field of a file is checked and length-capped here, whatever the file says, and the colour is one of the fixed six (else derived
// from the word, always the same). The test guard applies to the sentence exactly as it does on the study cards: a sentence that holds a word whose test
// is due is never shown (`hidden` is hiddenWords(...)).
import { mentionsHidden } from './test-guard.js';

export const COLOURS = Object.freeze(['sky', 'leaf', 'sun', 'berry', 'sea', 'plum']);
/** The most words and characters a field may hold (D46): `means` 16 words, `say` 14, `tip` 12, `alt` 10. */
export const CAPS = Object.freeze({ means: { words: 16, chars: 140 }, say: { words: 14, chars: 120 }, tip: { words: 12, chars: 100 }, alt: { words: 10, chars: 90 } });
export const CARD_DIR = 'data/cards/';
export const PIC_DIR = 'assets/cards/';
const WORD = /^[a-z]{1,30}$/;
const PIC = /^[a-z]{1,30}\.svg$/;

const lc = (w) => String(w == null ? '' : w).toLowerCase();
/** The file name part of a word ('guard'), or '' when the word cannot have a file (a hyphen, an apostrophe, a capital-only oddity). */
export const cardKey = (word) => (WORD.test(lc(word)) ? lc(word) : '');
export const cardUrl = (word) => (cardKey(word) ? CARD_DIR + cardKey(word) + '.json' : '');

/** The same colour for the same word, every time: a small fixed hash of its letters. */
export function derivedColour(word) {
  let h = 7;
  for (const ch of lc(word)) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return COLOURS[h % COLOURS.length];
}
export const colourOf = (word, wanted) => (COLOURS.includes(wanted) ? wanted : derivedColour(word));

/** Plain text, one line: no tags, no control characters, no runs of spaces, at most `words` words and `chars` characters. Anything else gives ''. */
export function cleanText(v, { words, chars }) {
  if (typeof v !== 'string') return '';
  const t = v.replace(/[\u0000-\u001f\u007f<>`]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  let list = t.split(' ').slice(0, words);
  let out = list.join(' ');
  while (out.length > chars && list.length > 1) { list = list.slice(0, -1); out = list.join(' '); }
  return out.length > chars ? out.slice(0, chars).trim() : out;
}

/** A curriculum meaning of more than 16 words shows its first sentence (never cut mid-sentence: with no full stop it stays whole and the card grows to hold it). */
export function shortMeaning(text) {
  const t = String(text || '');
  if (t.split(' ').filter(Boolean).length <= CAPS.means.words) return t;
  const m = t.match(/^.*?[.!?](?=\s|$)/);
  return m ? m[0].trim() : t;
}

/** A file's fields, checked: { colour, means, say, tip, alt, pic } or null when it is not a card for this word. */
export function normaliseCard(raw, word) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const key = cardKey(word);
  if (!key || raw.v !== 1 || lc(raw.word) !== key) return null;
  return {
    colour: COLOURS.includes(raw.colour) ? raw.colour : '',
    means: cleanText(raw.means, CAPS.means), say: cleanText(raw.say, CAPS.say), tip: cleanText(raw.tip, CAPS.tip), alt: cleanText(raw.alt, CAPS.alt),
    pic: typeof raw.pic === 'string' && PIC.test(raw.pic) && raw.pic === key + '.svg' ? raw.pic : '',
  };
}

/**
 * SB11 (contract v2): the card text the account made on demand (P1 `card`), checked with the same rules as a file: the colour is one of the six,
 * every field is plain text under its cap, `means` must be there (else there is no card) and `say` must hold the word as a whole word. Anything else gives null.
 */
export function normaliseAccountCard(raw, word) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const key = cardKey(word);
  if (!key) return null;
  const means = cleanText(raw.means, CAPS.means);
  if (!means) return null;
  const say = cleanText(raw.say, CAPS.say);
  const holds = say && new RegExp('(^|[^a-z])' + key + '([^a-z]|$)', 'i').test(say);
  return { colour: COLOURS.includes(raw.colour) ? raw.colour : '', means, say: holds ? say : '', tip: cleanText(raw.tip, CAPS.tip), alt: cleanText(raw.alt, CAPS.alt) };
}

// ---- the files, kept in memory --------------------------------------------------------------------------------------------
const kept = new Map(); // word key -> normalised card | null (looked for, none)
const retried = new Set(); // words whose fetch failed once (not a 404): asked once more, then kept as none
/** Forget everything (tests). */
export const forgetCards = () => { kept.clear(); retried.clear(); };
/** Put a loaded file in memory by hand (tests): the same checks as a fetch. */
export function rememberCard(word, raw) { const k = cardKey(word); if (k) kept.set(k, normaliseCard(raw, word)); }
/** The file of a word as kept, or null. */
export const keptCard = (word) => kept.get(cardKey(word)) || null;

/**
 * Fetches the files of these words once each (getJson(url) -> parsed JSON; it may reject or give anything). A word that has been looked for is not asked
 * again. Never rejects: a 404, a failure or bad JSON leaves that word with no file.
 */
export async function loadCards(words, getJson) {
  await Promise.all([...new Set((words || []).map(cardKey).filter(Boolean))].filter((k) => !kept.has(k)).map(async (k) => {
    let card = null;
    let failed = false;
    try { card = normaliseCard(await getJson(CARD_DIR + k + '.json'), k); } catch (e) { card = null; failed = !(e && e.message === 'none'); } // a 404 is "none" for good; a network failure is tried once more on the next show
    if (failed && !retried.has(k)) { retried.add(k); return; }
    kept.set(k, card);
  }));
}

// ---- the card --------------------------------------------------------------------------------------------------------------
/**
 * The card for a word: { word, chunks, tricky, colour, means, say, tip, alt, pic, jpg, picKind: 'svg' | 'jpg' | 'acct' | 'wait' | 'none', fromFile }.
 *   entry   the curriculum entry (its chunks, tricky letters, meaning { definition, example } and image)
 *   opts    { raw (a loaded file; default the one kept in memory), hidden (Set of words whose test is due), hasImage (the jpg exists; default: the entry names one),
 *           account (SB11: the account's card text, normaliseAccountCard), wp (SB11: { url } an account picture that is ready, or { wait: true } one expected) }
 * Text, field by field: the file (D46), then the account's card, then the curriculum. The picture: the card's own svg, else the entry's jpg, else the
 * account's picture when ready ('acct'), else a reserved box when one is expected ('wait'), else none.
 */
export function cardOf(word, entry, opts = {}) {
  const e = entry || {};
  const w = String(word);
  const file = opts.raw !== undefined ? normaliseCard(opts.raw, w) : keptCard(w);
  const m = e.meaning || {};
  const hidden = opts.hidden;
  // the account's text is made, not curated: its means and alt are held to the test guard as well (a card whose means or alt names a word whose test is due is not used at all)
  const acct0 = opts.account ? normaliseAccountCard(opts.account, w) : null;
  const acct = acct0 && !mentionsHidden(acct0.means, hidden) && !mentionsHidden(acct0.alt, hidden) ? acct0 : null;
  const sentence = [file && file.say, acct && acct.say, m.example].find((x) => x && !mentionsHidden(x, hidden)) || '';
  const tipOf = [file && file.tip, acct && acct.tip].find((x) => x && !mentionsHidden(x, hidden));
  const tip = tipOf || '';
  const wp = opts.wp || null;
  const acctPic = wp && typeof wp.url === 'string' ? wp.url : '';
  const jpgOk = opts.hasImage === undefined ? !!e.image : !!opts.hasImage;
  const jpg = jpgOk && typeof e.image === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(e.image) ? 'assets/images/' + e.image : '';
  const svg = file && file.pic ? PIC_DIR + file.pic : '';
  const chunks = Array.isArray(e.chunks) && e.chunks.join('') === w ? e.chunks : [w];
  return {
    word: w, chunks, tricky: e.tricky || '', colour: colourOf(w, (file && file.colour) || (acct && acct.colour)),
    means: (file && file.means) || (acct && acct.means) || shortMeaning(cleanText(m.definition, { words: 40, chars: 240 })), say: sentence, tip,
    alt: (file && file.alt) || (acct && acct.alt) || 'Picture for ' + w,
    pic: svg, jpg, acctPic, picKind: svg ? 'svg' : jpg ? 'jpg' : acctPic ? 'acct' : wp && wp.wait ? 'wait' : 'none', fromFile: !!file, fromAccount: !file && !!acct,
  };
}

/** What Hear says for a card: the word, what it means, the sentence, the tip. */
export function cardLines(card, { means = 'What it means', say = 'In a sentence', tip = 'Remember' } = {}) {
  return [card.word + '.', card.means ? means + ': ' + card.means : '', card.say ? say + ': ' + card.say : '', card.tip ? tip + ': ' + card.tip : ''].filter(Boolean).join(' ');
}
