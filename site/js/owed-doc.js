// SB10 (D43): the meaning game a sitting still owes. Pure rules, plus the device note that keeps them (the storage is passed in).
//
// A Step-by-step sitting ends with Learn the meanings and then Match (the last three words it finished). If the child stops (or the time runs out, or
// the page is left) before that is played, the words are kept with the place, per player and per stone, and shown FIRST the next time that stone opens
// (Carry on, the next sitting, the next day). Once played, never again for those words.
// FIX-1 (D43): the note is made ONLY when the sitting stops while Learn/Match is showing, or after its last word and before Learn/Match is reached. A stop
// before that point keeps a LATE note ({ late: 1 }): the words done so far are carried and played at the END of the next sitting, merged with that
// sitting's own words (the cards cap kept, the newest words win); it never leads the next sitting and Today never offers it. The note lives in the place record the runner already keeps
// (`sb.sbs:<player>`, device only, never synced) as an optional `owed` map { '<gid>|<step>': { words, at } }; a place without it reads as before.
import { RULES } from './sbs-rules.js';

export const OWED_DAYS = 7; // a note older than this is dropped (the words of a week long gone; a Friday stop still counts on the next Thursday)
const DAY_MS = 24 * 3600000;
const lc = (w) => String(w).toLowerCase();
export const owedKey = (gid, step) => String(gid) + '|' + String(step);
export const placeKeyOf = (player) => (player ? 'sb.sbs:' + player : '');

/** The words a sitting owes: the last cards-many words it finished, when a game is to follow and has not been played; else []. Fewer than two: nothing is owed. */
export function owedWords(s) {
  if (!s || !s.then || s.thenDone) return [];
  const words = [...new Set((s.done || []).map((x) => lc(x.word)))].slice(-RULES.session.thenGame.cards);
  return words.length >= 2 ? words : [];
}

const okWords = (w, late = false) => Array.isArray(w) && w.length >= (late ? 1 : 2) && w.length <= 12 && w.every((x) => typeof x === 'string' && /^.{1,40}$/.test(x));
/** The owed map without old or malformed notes. */
export function pruneOwed(map, now) {
  const out = {};
  if (!map || typeof map !== 'object') return out;
  for (const [k, v] of Object.entries(map)) {
    if (!/^[^|]{1,60}\|[a-z]{3,10}$/.test(k) || !v || !okWords(v.words, !!v.late) || !Number.isFinite(v.at)) continue;
    if (now - v.at > OWED_DAYS * DAY_MS || v.at > now + DAY_MS) continue;
    out[k] = { words: v.words.map(lc), at: v.at, ...(v.late ? { late: 1 } : {}) };
  }
  return out;
}
/** A new map holding `words` for the stone (a note needs two words, a late one needs one; fewer: the stone's note is dropped). `late` marks words carried to the end of the next sitting. */
export function setOwed(map, gid, step, words, now, late = false) {
  const out = { ...pruneOwed(map, now) };
  const k = owedKey(gid, step);
  if (okWords(words, late)) out[k] = { words: words.map(lc), at: now, ...(late ? { late: 1 } : {}) }; else delete out[k];
  return out;
}
/** The words owed for one stone to play FIRST, or [] (a late note is not owed first). */
export function owedFor(map, gid, step, now) {
  const v = pruneOwed(map, now)[owedKey(gid, step)];
  return v && !v.late ? v.words : [];
}
/** The words carried to the end of the next sitting for one stone, or []. */
export function lateFor(map, gid, step, now) {
  const v = pruneOwed(map, now)[owedKey(gid, step)];
  return v && v.late ? v.words : [];
}
/** The words a sitting has finished, oldest first, each once (a game's cards are taken from the newest end). */
export const doneWords = (s) => [...new Set(((s && s.done) || []).map((x) => lc(x.word)))];
/** Carried words and a sitting's own words as one list for the game: each once, never more than `cap`, the newest words kept. */
export function mergeLate(carried, words, cap = RULES.session.thenGame.cards) {
  return [...new Set([...(carried || []).map(lc), ...(words || []).map(lc)])].slice(-cap);
}

// ---- the device note ---------------------------------------------------------------------------------------------------
/** The whole place record as stored, or null. */
function readRec(storage, player) {
  const k = placeKeyOf(player);
  if (!k || !storage) return null;
  try { const v = JSON.parse(storage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
}
/** The owed map kept for a player (pruned). */
export function readOwedMap(storage, player, now = Date.now()) {
  const r = readRec(storage, player);
  return pruneOwed(r && r.owed, now);
}
/** Words owed for a stone of a player to play first, or []. */
export function readOwed(storage, player, gid, step, now = Date.now()) { return owedFor(readOwedMap(storage, player, now), gid, step, now); }
/** Words carried to the end of the next sitting, or []. */
export function readLate(storage, player, gid, step, now = Date.now()) { return lateFor(readOwedMap(storage, player, now), gid, step, now); }
/** Keeps (or drops, with too few words) a stone's owed (or, with `late`, carried) words in the player's place record. Returns true when written. */
export function writeOwed(storage, player, gid, step, words, now = Date.now(), late = false) {
  const k = placeKeyOf(player);
  if (!k || !storage) return false;
  try {
    const r = readRec(storage, player) || {};
    const owed = setOwed(r.owed, gid, step, words, now, late);
    const next = { ...r, owed };
    if (!Object.keys(owed).length) delete next.owed;
    if (!Object.keys(next).length || (!next.gid && !next.owed)) storage.removeItem(k);
    else if (!next.gid) storage.setItem(k, JSON.stringify({ v: 1, only: 1, owed, at: now })); // no place of its own: only the note
    else storage.setItem(k, JSON.stringify(next));
    return true;
  } catch (e) { return false; }
}
/** The place a stone may restore: never a note-only record. */
export const isPlace = (r) => !!r && r.v === 1 && !r.only && typeof r.gid === 'string';
/** What to store when the runner writes a place: the place `v` plus the note already kept (a place write never loses it). */
export function placeWithOwed(storage, player, v, now = Date.now()) {
  const owed = readOwedMap(storage, player, now);
  return { v: 1, ...v, ...(Object.keys(owed).length ? { owed } : {}), at: now };
}
/** What stays when the place is cleared: the note alone (or nothing). */
export function clearedPlace(storage, player, now = Date.now()) {
  const owed = readOwedMap(storage, player, now);
  return Object.keys(owed).length ? { v: 1, only: 1, owed, at: now } : null;
}
