// A word's details for the study pages and games. A curriculum word has them
// all. A typed word has only its letters here; meaningsFor() fills in what
// Wordbright's meanings know (fetched only when such a word is studied).
import * as D from './data.js';
import * as S from './store.js';
import * as W from './words-doc.js';
import { hiddenWords } from './study-doc.js';
import { guardEntry } from './test-guard.js';

const NONE = { partOfSpeech: 'word', definition: '', example: '' };
const looked = new Map(); // word -> meaning
export const findEntry = (w) => D.entry(w) || D.allWords().find((e) => e.word.toLowerCase() === w.toLowerCase()) || null;

/** Always an entry the pages can draw. */
export function entryFor(word) {
  return findEntry(word) || { word, ipa: '', chunks: [word], meaning: looked.get(word) || NONE };
}
/**
 * The entry for the screen (SB4-E/F): while a group's test is due, an example sentence that holds one of its words is left out.
 * For what a child reads (study cards, sentence cards, the example list), never for what is only heard in a test.
 */
export function shown(w) {
  if (!w || !S.currentPlayer()) return w;
  return guardEntry(w, hiddenWords(S.readWords(), W.localDay(Date.now())));
}
export const hasMeaning = (word) => !!entryFor(word).meaning.definition;

let meanings = null;
async function wordbrightMeanings() {
  if (!meanings) {
    meanings = import('../../wordbright/js/meanings.js').then(({ createMeanings }) => createMeanings(async (path) => {
      const res = await fetch('../wordbright/' + path);
      if (!res.ok) throw new Error('No meanings');
      return res.json();
    }));
    meanings.catch(() => { meanings = null; });
  }
  return meanings;
}

// SB11: the pages call meaningsFor(words) just before they draw a list of words, so it is also where the account's pictures are looked up (and, for a
// maker, asked for): wordpics-views.js gives the function (it never waits long and never fails). Nothing happens while WORDPICS_API is false.
let prepareHook = null;
export function useWordPrep(fn) { prepareHook = typeof fn === 'function' ? fn : null; }
/** Fill in the typed words' meanings. Never fails: a word with no meaning still works. */
export async function meaningsFor(words) {
  // the meanings and the account's pictures are looked up side by side, so the wait is the longer of the two (the pictures' own wait is at most 2.5 s)
  await Promise.all([fillMeanings(words), prepareHook ? Promise.resolve().then(() => prepareHook(words)).catch(() => {}) : null]);
}
async function fillMeanings(words) {
  const typed = words.filter((w) => !findEntry(w) && !looked.has(w));
  if (!typed.length) return;
  try {
    const m = await wordbrightMeanings();
    const found = await m.lookup(typed);
    // Not Wiktionary's (src: 'wikt'): those need a credit link, which only Wordbright's panel has.
    // SB14 (D52): and never its example sentence (the entry's `e` field): a dictionary sentence ("He disobeyed his supervisor and was fired.") is not written for a child, so no page
    // that a child reads or hears (study cards, the sentence card, Hello, Peek, games, the sentence builder, a test) can get one from here. A typed word's sentence is
    // the card's `say` (the account's, checked), which the chapter pages and the match card use.
    for (const [w, e] of found) if (e.m && e.src !== 'wikt') looked.set(w, { partOfSpeech: e.p || 'word', definition: e.m, example: '' });
  } catch (e) { /* no meanings to hand: the word still works */ }
}
