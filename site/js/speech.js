// Audio: the bundled British MP3s when they exist (same voice on every device);
// otherwise, signed in, the Waystead voice from the account's voice server
// (G8c, voice/server.js); otherwise, or when it does not answer within 2.5 s,
// the device's voice, chosen by voice/voice.js (G8): the best British voice,
// or the player's own choice from the look menu (sb.voice). Letters are
// always the bundled MP3 or the device's voice.
import { hasWordAudio, hasLetterAudio, wordAudioUrl, letterAudioUrl, hasStoryAudio, storyAudioUrl } from './data.js';
import { createSpeaker, savedVoice } from './voice/voice.js';
import { createHear, fetchRecording } from './voice/server.js';

let current = null;
let runId = 0;
let speaker = null;

// The one speaker (null on a device that cannot speak).
export function getSpeaker() {
  if (!speaker && typeof globalThis.speechSynthesis !== 'undefined' && typeof globalThis.SpeechSynthesisUtterance === 'function') speaker = createSpeaker();
  return speaker;
}

// G8c: who is signed in, for the Waystead voice (app.js sets it; null: none).
let accountNow = () => null;
export function useVoiceAccount(fn) { accountNow = fn; }
let currentUrl = null;

// SB12: while the Cantonese key's recording plays, `cantoneseEnd` says it is over (it ended, failed, or anything else started: stop() calls it).
let cantoneseEnd = null;

export function stop() {
  runId += 1;
  if (cantoneseEnd) { const f = cantoneseEnd; cantoneseEnd = null; try { f(); } catch (e) { /* ignore */ } }
  if (current) {
    current.pause();
    current = null;
  }
  if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = null; }
  if (getSpeaker()) getSpeaker().cancel();
  if (typeof hearWord !== 'undefined') hearWord.cancel();
}

// A Waystead recording's Blob; resolves true when it played to the end.
function playBlob(blob) {
  const url = URL.createObjectURL(blob);
  currentUrl = url;
  return playFile(url);
}

const hearWord = createHear({
  get speaker() { return getSpeaker(); },
  account: () => accountNow(),
  online: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
  savedVoice: () => { try { return savedVoice(globalThis.localStorage); } catch (e) { return ''; } },
  playBlob,
});

// The look menu's sample for a Waystead voice.
export const hearSample = () => { stop(); return hearWord('hello'); };

function playFile(url) {
  return new Promise((resolve) => {
    const a = new Audio(url);
    current = a;
    a.onended = () => resolve(true);
    a.onerror = () => resolve(false);
    a.play().catch(() => resolve(false));
  });
}

function sayAloud(text, rate) {
  const sp = getSpeaker();
  return sp ? sp.speak(text, { rate }) : Promise.resolve(false);
}

async function wordOnce(word) {
  if (hasWordAudio(word)) {
    const ok = await playFile(wordAudioUrl(word));
    if (ok) return true;
  }
  return !!(await hearWord(word, { rate: 0.9 }));
}
async function letterOnce(L) {
  if (hasLetterAudio(L)) {
    const ok = await playFile(letterAudioUrl(L));
    if (ok) return true;
  }
  return sayAloud(L.toUpperCase(), 0.75);
}

export function speak(word) {
  stop();
  return wordOnce(word);
}

/** A sentence, in the device's voice (the Waystead voice speaks single words only). Resolves when it ends. */
export function sayLine(text) {
  stop();
  return sayAloud(text, 0.95);
}

/** One sentence of a story: its recording in the Waystead voice when it has one (tools/generate-story-audio.py), else the device's. */
export async function sayStoryLine(key, text) {
  stop();
  if (hasStoryAudio(key) && await playFile(storyAudioUrl(key))) return true;
  return sayAloud(text, 0.95);
}

/** How long one Cantonese recording may take to arrive (a first one is made by Google while the child waits). */
export const CANTONESE_TIMEOUT_MS = 4000;

/**
 * SB12 (D50): play the account's Cantonese recordings one after the other (urls, in order), each fetched with credentials as an MP3 blob. Any failure (a 404, 429,
 * 503, a network error, no answer in 4 s, a file that will not play) ends it quietly: the device's own Cantonese voice is NEVER used (it sounds odd). English speech
 * stops first; anything else that starts speaking, or stop(), ends it. `onEnd()` is called once, whichever way it ends. Resolves true when every recording played.
 */
export async function sayCantonese(urls, { onEnd = () => {}, fetchImpl, timeoutMs = CANTONESE_TIMEOUT_MS } = {}) {
  stop();
  const mine = runId;
  let ended = false;
  const finish = () => { if (ended) return; ended = true; if (cantoneseEnd === finish) cantoneseEnd = null; try { onEnd(); } catch (e) { /* ignore */ } };
  cantoneseEnd = finish;
  try {
    for (const url of urls) {
      if (mine !== runId) return false;
      const blob = await fetchRecording(url, { timeoutMs, ...(fetchImpl ? { fetchImpl } : {}) });
      if (mine !== runId || !blob) return false;
      const played = await playBlob(blob);
      if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = null; }
      if (mine !== runId || !played) return false;
    }
    return true;
  } catch (e) {
    return false;
  } finally {
    if (mine === runId) finish(); // a stop() has already ended it
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Spell the word letter by letter, then say it whole. onLetter(i) highlights
// letter i (or -1 when finished). Stops early if anything else starts playing.
export async function spellOut(word, onLetter) {
  stop();
  const mine = runId;
  const letters = [...word];
  for (let i = 0; i < letters.length; i += 1) {
    if (mine !== runId) return;
    onLetter(i);
    await letterOnce(letters[i]);
    await sleep(320);
  }
  if (mine !== runId) return;
  onLetter(-1);
  await sleep(250);
  if (mine !== runId) return;
  await wordOnce(word);
}
