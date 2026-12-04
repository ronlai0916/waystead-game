#!/usr/bin/env node
// make-audio.mjs: one-off static audio for the Waystead Comprehension and Phonics games.
// Node 20+, no npm packages. Makes MP3 files with Google Cloud Text-to-Speech (REST) and
// writes a manifest so a re-run only pays for text that changed. The games never call Google.
//
// THE KEY. Read from --key-file PATH (use /dev/stdin), or from the environment variable
// GOOGLE_TTS_API_KEY (removed from process.env as soon as it is read). It is held only in a
// variable, sent in the X-Goog-Api-Key header (never in a URL), and never printed or written.
// Best way on the server (the key never sits in the shell):
//   sudo cat /run/waystead-secrets/.../GOOGLE_TTS_API_KEY | node make-audio.mjs ... --key-file /dev/stdin --go
//
// SAFETY. Nothing is sent to Google without --go. --dry-run prints the plan and the characters.
//
//   node make-audio.mjs --passages set-b.json [--passages more.json] --phonics sound-urls.json --out out --dry-run
//   node make-audio.mjs ...same... --go
//   node make-audio.mjs --list-voices --go          (lists en-GB and yue-HK voices Google offers)
//   node make-audio.mjs --audition --passages set-b.json --go   (one sample per candidate voice)
import { readFile, writeFile, mkdir, rename, stat, mkdtemp, rm } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const TTS_URL = "https://texttospeech.googleapis.com/v1/text:synthesize";
export const VOICES_URL = "https://texttospeech.googleapis.com/v1/voices";
export const FREE_CHARS = 1_000_000; // per month, per voice type (WaveNet/Neural2; check the pricing page)
export const PRICE_PER_MILLION = { neural: 16, chirp: 30, standard: 4, studio: 160 }; // US$, rough, check the pricing page
export const DEFAULT_EN = "en-GB-Neural2-A";
export const DEFAULT_YUE = "yue-HK-Chirp3-HD-Leda"; // Ron's account repo already uses it; unverified until a real run
export const STOP_MAX_SECONDS_NOTE = "voiced stops b d g j: schwa then trimmed to 0.09 s of sound; voiceless p t k ch: bare IPA";
export const DEFAULT_YUE_FALLBACK = "yue-HK-Standard-A";
export const EN_AUDITION = ["en-GB-Studio-C", "en-GB-Neural2-A", "en-GB-Neural2-C", "en-GB-Neural2-F", "en-GB-Neural2-N", "en-GB-Neural2-O", "en-GB-Wavenet-A", "en-GB-Wavenet-C", "en-GB-Wavenet-F"];
export const YUE_AUDITION = ["yue-HK-Chirp3-HD-Leda", "yue-HK-Chirp3-HD-Aoede", "yue-HK-Chirp3-HD-Kore", "yue-HK-Chirp3-HD-Zephyr", "yue-HK-Standard-A", "yue-HK-Standard-C"];

// Letters and Sounds 44 phonemes: label -> [British IPA, example word]. Labels match gpc.json / sound-urls.json.
export const PHONEMES = {
  s: ["s", "sun"], t: ["t", "tap"], p: ["p", "pin"], n: ["n", "net"], m: ["m", "map"], d: ["d", "dog"], g: ["g", "got"],
  k: ["k", "kit"], f: ["f", "fan"], v: ["v", "van"], b: ["b", "bat"], h: ["h", "hat"], l: ["l", "leg"], r: ["r", "run"],
  j: ["dʒ", "jam"], w: ["w", "web"], y: ["j", "yes"], z: ["z", "zip"], ch: ["tʃ", "chip"], sh: ["ʃ", "shop"],
  th: ["θ", "thin"], dh: ["ð", "this"], ng: ["ŋ", "ring"], zh: ["ʒ", "vision"],
  a: ["æ", "cat"], e: ["e", "egg"], i: ["ɪ", "pin"], o: ["ɒ", "hot"], u: ["ʌ", "up"], oo_short: ["ʊ", "book"], uh: ["ə", "ladder"],
  ee: ["iː", "see"], ur: ["ɜː", "burn"], or: ["ɔː", "for"], ar: ["ɑː", "car"], oo: ["uː", "moon"],
  ai: ["eɪ", "rain"], igh: ["aɪ", "night"], oi: ["ɔɪ", "coin"], oa: ["əʊ", "boat"], ow: ["aʊ", "cow"],
  ear: ["ɪə", "hear"], air: ["eə", "fair"], ure: ["ʊə", "sure"],
};
// Stops and affricates cannot be said alone. Voiceless p t k ch are sent as the bare IPA (a burst, no vowel).
// Voiced b d g j need a very short schwa to be heard at all, then ffmpeg cuts the clip to 0.09 s of sound.
export const VOICELESS_STOPS = new Set(["p", "t", "k", "ch"]);
export const VOICED_STOPS = new Set(["b", "d", "g", "j"]);
export const STOPS = new Set([...VOICELESS_STOPS, ...VOICED_STOPS]);
export const STOP_MAX_SECONDS = 0.09; // audible 0.09 s; the MP3 file reads about 0.14 s because of encoder padding
export const STOP_FADE = 0.03;
export const ALL_GAP = 0.3; // seconds of silence between sentences in all.mp3
// Year 3-4 chunk clips: file name -> [IPA, letters shown]
export const CHUNKS = { shun: ["ʃən", "shun"], zhun: ["ʒən", "zhun"], cher: ["tʃə", "cher"], us: ["əs", "us"], zher: ["ʒə", "zher"], yoo: ["juː", "yoo"] };
const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const sha = (x) => createHash("sha256").update(x).digest("hex");
const xmlEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function parseArgs(argv) {
  const o = { passages: [], out: "out", enVoice: DEFAULT_EN, yueVoice: DEFAULT_YUE, yueFallback: DEFAULT_YUE_FALLBACK, rate: 0.9, maxChars: 250_000, only: null };
  const flags = new Set(["--dry-run", "--go", "--list-voices", "--audition", "--no-ffmpeg", "--help"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { if (i + 1 >= argv.length) throw new Error(`${a} needs a value`); return argv[++i]; };
    if (flags.has(a)) o[a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = true;
    else if (a === "--passages") o.passages.push(val());
    else if (a === "--phonics") o.phonics = val();
    else if (a === "--out") o.out = val();
    else if (a === "--key-file") o.keyFile = val();
    else if (a === "--en-voice") o.enVoice = val();
    else if (a === "--yue-voice") o.yueVoice = val();
    else if (a === "--yue-fallback") o.yueFallback = val();
    else if (a === "--rate") o.rate = Number(val());
    else if (a === "--max-chars") o.maxChars = Number(val());
    else if (a === "--only") o.only = val().split(",");
    else throw new Error(`Unknown option ${a}`);
  }
  return o;
}

const kindOf = (voice) => (/chirp/i.test(voice) ? "chirp" : /standard/i.test(voice) ? "standard" : /studio/i.test(voice) ? "studio" : "neural");
const noRateVoice = (voice) => /chirp/i.test(voice); // Chirp 3 HD takes no speakingRate

export async function loadPassages(files, log) {
  const list = [];
  for (const f of files) {
    const raw = JSON.parse(await readFile(f, "utf8"));
    const arr = Array.isArray(raw) ? raw : raw.passages;
    if (!Array.isArray(arr)) throw new Error(`${f}: expected an array of passages or {passages: [...]}`);
    for (const p of arr) {
      if (!p.id || !SAFE_ID.test(p.id)) throw new Error(`${f}: passage id ${JSON.stringify(p.id)} is missing or not [A-Za-z0-9_-]`);
      if (!Array.isArray(p.sentences) || !p.sentences.length) throw new Error(`${f}: ${p.id} has no sentences`);
      list.push(p);
    }
  }
  const seen = new Set();
  for (const p of list) { if (seen.has(p.id)) throw new Error(`Duplicate passage id ${p.id}`); seen.add(p.id); }
  return list;
}

export async function loadLabels(file) {
  const raw = JSON.parse(await readFile(file, "utf8"));
  const labels = Array.isArray(raw) ? raw : Object.keys(raw);
  for (const l of labels) {
    if (!SAFE_ID.test(l)) throw new Error(`Bad phoneme label ${l}`);
    if (!PHONEMES[l]) throw new Error(`Phoneme label ${l} has no IPA in make-audio.mjs: add it`);
  }
  return labels;
}

// The job list: every file this run could make, with the exact request that makes it.
export function buildJobs(passages, labels, o, warn) {
  const jobs = [];
  const want = (k) => !o.only || o.only.includes(k);
  const speak = (inner) => `<speak>${inner}</speak>`;
  for (const p of passages) {
    if (want("en")) {
      const parts = [];
      p.sentences.forEach((t, i) => { const rel = `en/${p.id}/${i + 1}.mp3`; parts.push(rel); jobs.push({ rel, group: "en", lang: "en-GB", voice: o.enVoice, text: t.trim(), rate: o.rate }); });
      jobs.push({ rel: `en/${p.id}/all.mp3`, group: "en", concat: parts, gap: ALL_GAP });
    }
    if (want("yue")) {
      if (!Array.isArray(p.yue) || !p.yue.length) { warn(`${p.id}: no yue field, Cantonese skipped`); continue; }
      if (p.yue.length !== p.sentences.length) { warn(`${p.id}: yue has ${p.yue.length} lines but sentences has ${p.sentences.length}, Cantonese skipped`); continue; }
      const parts = [];
      p.yue.forEach((t, i) => { const rel = `yue/${p.id}/${i + 1}.mp3`; parts.push(rel); jobs.push({ rel, group: "yue", lang: "yue-HK", voice: o.yueVoice, fallback: o.yueFallback, text: String(t).trim(), rate: o.rate }); });
      jobs.push({ rel: `yue/${p.id}/all.mp3`, group: "yue", concat: parts, gap: ALL_GAP });
    }
  }
  if (labels && want("phonics")) {
    for (const l of labels) {
      const [ipa, word] = PHONEMES[l];
      const voiced = VOICED_STOPS.has(l);
      const ph = voiced ? ipa + "ə" : ipa;
      const letter = l.replace("_short", "");
      const soundSsml = speak(`<phoneme alphabet="ipa" ph="${xmlEsc(ph)}">${xmlEsc(letter)}</phoneme>`);
      jobs.push({ rel: `phonics/${l}.mp3`, group: "phonics", lang: "en-GB", voice: o.enVoice, rate: STOPS.has(l) ? 1.0 : o.rate, text: `[${ipa}] ${l}`, ssml: soundSsml, trimStop: voiced });
      if (STOPS.has(l)) {
        // sound clip (trimmed) + a separate "as in word." clip, joined by ffmpeg
        const asin = `phonics/_parts/${l}-asin.mp3`;
        jobs.push({ rel: asin, group: "phonics", lang: "en-GB", voice: o.enVoice, rate: o.rate, text: `as in ${word}.` });
        jobs.push({ rel: `phonics/${l}-word.mp3`, group: "phonics", concat: [`phonics/${l}.mp3`, asin], gap: 0.15, needFfmpeg: true,
          fallback1: { lang: "en-GB", voice: o.enVoice, rate: o.rate, text: `${letter}, as in ${word}`, ssml: speak(`<phoneme alphabet="ipa" ph="${xmlEsc(ph)}">${xmlEsc(letter)}</phoneme><break time="200ms"/>, as in <break time="150ms"/>${xmlEsc(word)}.`) } });
      } else {
        jobs.push({ rel: `phonics/${l}-word.mp3`, group: "phonics", lang: "en-GB", voice: o.enVoice, rate: o.rate, text: `${letter}, as in ${word}`,
          ssml: speak(`<phoneme alphabet="ipa" ph="${xmlEsc(ph)}">${xmlEsc(letter)}</phoneme><break time="200ms"/>, as in <break time="150ms"/>${xmlEsc(word)}.`) });
      }
    }
    for (const [name, [ipa, letters]] of Object.entries(CHUNKS))
      jobs.push({ rel: `phonics/chunk-${name}.mp3`, group: "phonics", lang: "en-GB", voice: o.enVoice, rate: o.rate, text: `[${ipa}] ${letters}`,
        ssml: speak(`<phoneme alphabet="ipa" ph="${xmlEsc(ipa)}">${xmlEsc(letters)}</phoneme>`) });
  }
  return jobs;
}

export const chars = (j) => (j.ssml ?? j.text ?? "").length; // SSML tags count toward Google's characters
const inputHash = (j, ffmpegOn) => sha(JSON.stringify({ l: j.lang, v: j.voice, f: j.fallback ?? null, r: j.rate, t: j.ssml ?? j.text, trim: j.trimStop ? (ffmpegOn ? STOP_MAX_SECONDS : "off") : null, nr: 0 }));

export function estimate(jobs, manifest, ffmpegOn, outDir) {
  const byGroup = {};
  let total = 0, todo = 0, skip = 0;
  for (const j of jobs) {
    if (j.concat) continue;
    const prev = manifest.files[j.rel];
    const same = prev && prev.input === inputHash(j, ffmpegOn) && (!outDir || existsSync(path.join(outDir, j.rel)));
    if (same) { skip++; continue; }
    todo++;
    const g = (byGroup[j.group] ??= { files: 0, chars: 0, voice: j.voice });
    g.files++; g.chars += chars(j); total += chars(j);
  }
  const byKind = {};
  for (const g of Object.values(byGroup)) { const k = kindOf(g.voice); byKind[k] = (byKind[k] ?? 0) + g.chars; }
  let usd = 0;
  for (const [k, c] of Object.entries(byKind)) usd += (Math.max(0, c - FREE_CHARS) / 1e6) * PRICE_PER_MILLION[k];
  return { byGroup, total, todo, skip, usd, byKind };
}

function haveFfmpeg() { return spawnSync("ffmpeg", ["-version"], { stdio: "ignore", env: { PATH: process.env.PATH } }).status === 0; }

export async function main(argv, deps = {}) {
  const log = deps.log ?? ((s) => console.log(s));
  const warn = deps.warn ?? ((s) => console.warn("WARNING: " + s));
  const doFetch = deps.fetch ?? fetch;
  const sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const env = deps.env ?? process.env;
  const o = parseArgs(argv);
  if (o.help || (!o.dryRun && !o.go && !o.listVoices && !o.audition)) {
    log("Usage: node make-audio.mjs --passages FILE [--passages FILE] --phonics sound-urls.json --out out (--dry-run | --go)\nOther: --list-voices, --audition, --only en,yue,phonics, --en-voice, --yue-voice, --rate 0.9, --max-chars N, --no-ffmpeg\nNo call to Google is made without --go.");
    return 0;
  }
  const ffmpegOn = !o.noFfmpeg && (deps.ffmpeg ?? haveFfmpeg());
  const passages = o.passages.length ? await loadPassages(o.passages, log) : [];
  const labels = o.phonics ? await loadLabels(o.phonics) : null;
  const outDir = path.resolve(o.out);
  const manifestPath = path.join(outDir, "manifest.json");
  let manifest = { version: 1, files: {} };
  if (existsSync(manifestPath)) manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.files ??= {};

  // Key: variable only. Never printed.
  let key = "";
  if (o.keyFile) key = readFileSync(o.keyFile, "utf8").trim();
  if (!key) key = (env.GOOGLE_TTS_API_KEY ?? "").trim();
  delete process.env.GOOGLE_TTS_API_KEY; // no child process (ffmpeg) ever inherits it
  const needKey = () => { if (!key) throw new Error("No key: pipe it with --key-file /dev/stdin, or set GOOGLE_TTS_API_KEY (see RUN.md). Nothing was sent."); };

  let lastCall = 0;
  const gap = 250; // ms between requests: 4 a second, under the 5 a second limit
  async function call(url, init, what) {
    for (let attempt = 0; ; attempt++) {
      const wait = lastCall + gap - Date.now();
      if (wait > 0) await sleep(wait);
      lastCall = Date.now();
      let res;
      try { res = await doFetch(url, { ...init, headers: { ...(init.headers ?? {}), "X-Goog-Api-Key": key } }); }
      catch { if (attempt >= 5) throw new Error(`${what}: network error after ${attempt + 1} tries`); await sleep(1000 * 2 ** attempt); continue; }
      if (res.status === 429 || res.status >= 500) {
        if (attempt >= 5) throw Object.assign(new Error(`${what}: HTTP ${res.status} after ${attempt + 1} tries`), { status: res.status });
        const ra = Number(res.headers?.get?.("retry-after"));
        await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      if (!res.ok) throw Object.assign(new Error(`${what}: HTTP ${res.status}`), { status: res.status });
      return res;
    }
  }

  if (o.listVoices) {
    if (!o.go) { log("--list-voices calls Google (one free listing request per language). Add --go."); return 0; }
    needKey();
    for (const lang of ["en-GB", "yue-HK"]) {
      const res = await call(`${VOICES_URL}?languageCode=${lang}`, { method: "GET" }, `voices ${lang}`);
      const j = await res.json();
      log(`\n${lang}:`);
      for (const v of (j.voices ?? []).sort((a, b) => a.name.localeCompare(b.name))) log(`  ${v.name}  ${v.ssmlGender ?? ""}`);
    }
    return 0;
  }

  const is4xx = (e) => e.status >= 400 && e.status < 500 && e.status !== 429;
  const refused = new Set(), noRate = new Set();
  async function synth1(j, voice, withRate) {
    const audioConfig = { audioEncoding: "MP3", sampleRateHertz: 24000 };
    if (withRate && j.rate) audioConfig.speakingRate = j.rate;
    const body = { input: j.ssml ? { ssml: j.ssml } : { text: j.text }, voice: { languageCode: j.lang, name: voice }, audioConfig };
    const res = await call(TTS_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, `synthesize ${j.rel}`);
    const data = await res.json();
    if (!data.audioContent) throw new Error(`synthesize ${j.rel}: no audio in the answer`);
    return Buffer.from(data.audioContent, "base64");
  }
  // Chirp 3 HD: if Google refuses speakingRate, try once without it and remember that for the run.
  async function synth(j, voice) {
    const useRate = !noRate.has(voice);
    try { return await synth1(j, voice, useRate); }
    catch (e) {
      if (useRate && /chirp/i.test(voice) && is4xx(e)) {
        const b = await synth1(j, voice, false);
        noRate.add(voice); warn(`${voice} refused speakingRate, now sent without it`);
        return b;
      }
      throw e;
    }
  }

  if (o.audition) {
    const sample = passages[0] ? { en: passages[0].sentences.slice(0, 2).join(" "), yue: passages[0].yue?.slice(0, 2).join("") } : { en: "In September 1939, many children left London by train.", yue: "" };
    const sp = (ph, t) => `<speak><phoneme alphabet="ipa" ph="${ph}">${t}</phoneme></speak>`;
    const list = [];
    for (const v of EN_AUDITION) {
      list.push({ name: v, voice: v, lang: "en-GB", text: sample.en });
      list.push({ name: `${v}__s`, voice: v, lang: "en-GB", ssml: sp("s", "s") });
      list.push({ name: `${v}__igh`, voice: v, lang: "en-GB", ssml: sp("aɪ", "igh") });
      list.push({ name: `${v}__b-schwa`, voice: v, lang: "en-GB", ssml: sp("bə", "b") });
      list.push({ name: `${v}__p-bare`, voice: v, lang: "en-GB", ssml: sp("p", "p") });
      list.push({ name: `${v}__r-plain`, voice: v, lang: "en-GB", ssml: sp("r", "r") });
      list.push({ name: `${v}__r-turned`, voice: v, lang: "en-GB", ssml: sp("ɹ", "r") });
    }
    if (sample.yue) for (const v of YUE_AUDITION) list.push({ name: v, voice: v, lang: "yue-HK", text: sample.yue });
    const n = list.reduce((t, x) => t + (x.ssml ?? x.text).length, 0);
    log(`Audition: ${list.length} short clips, ${n} characters.`);
    if (!o.go) { log("Dry. Add --go to make them in " + path.join(outDir, "audition")); return 0; }
    needKey();
    await mkdir(path.join(outDir, "audition"), { recursive: true });
    for (const x of list) {
      try { await writeFile(path.join(outDir, "audition", `${x.name}.mp3`), await synth({ rel: x.name, lang: x.lang, text: x.text, ssml: x.ssml, rate: o.rate }, x.voice)); log("  made " + x.name); }
      catch (e) { warn(`${x.name}: ${e.message} (voice not offered?)`); }
    }
    return 0;
  }

  let jobs = buildJobs(passages, labels, o, warn);
  if (!ffmpegOn) jobs = jobs.filter((j) => !j.rel.includes("/_parts/")).map((j) => (j.needFfmpeg ? { rel: j.rel, group: j.group, flagsExtra: ["word-clip-has-schwa"], ...j.fallback1 } : j));
  const est = estimate(jobs, manifest, ffmpegOn, outDir);
  log(`Voices: English ${o.enVoice} (rate ${o.rate}); Cantonese ${o.yueVoice} (fallback ${o.yueFallback}); phonics ${o.enVoice}.`);
  log(`ffmpeg: ${ffmpegOn ? "found (stop sounds will be trimmed under " + STOP_MAX_SECONDS + " s; all.mp3 joined cleanly)" : "NOT used (stop sounds left untrimmed and flagged; all.mp3 joined by plain concatenation)"}`);
  log(`Files in plan: ${jobs.length} (${jobs.filter((j) => j.concat).length} are joins of other files, no characters). Unchanged and skipped: ${est.skip}. To make now: ${est.todo}.`);
  for (const [g, v] of Object.entries(est.byGroup)) log(`  ${g.padEnd(8)} ${String(v.files).padStart(5)} files ${String(v.chars).padStart(8)} characters  (${v.voice})`);
  log(`Total characters to send: ${est.total}. Free tier ${FREE_CHARS.toLocaleString("en-GB")} a month for each voice type. Rough extra cost: about US$${est.usd.toFixed(2)} (prices are an estimate; check Google's pricing page).`);
  if (o.dryRun || !o.go) {
    if (o.dryRun) for (const j of jobs) log(`  ${j.concat ? "join " : "make "} ${j.rel}${j.concat ? ` (${j.concat.length} parts)` : `  ${chars(j)} chars  ${j.voice}`}`);
    log("Dry run: nothing was sent to Google.");
    return 0;
  }
  if (est.total > o.maxChars) throw new Error(`${est.total} characters is over --max-chars ${o.maxChars}. Raise it on purpose if that is right.`);
  needKey();

  await mkdir(outDir, { recursive: true });
  const save = async () => { const tmp = manifestPath + ".tmp"; await writeFile(tmp, JSON.stringify(manifest, null, 2)); await rename(tmp, manifestPath); };
  let made = 0, skipped = 0, failed = 0, joined = 0;
  const ffmpeg = (args) => spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8", env: { PATH: process.env.PATH } });

  async function trimStop(buf) {
    const dir = await mkdtemp(path.join(tmpdir(), "audio-"));
    try {
      const inp = path.join(dir, "in.mp3"), outp = path.join(dir, "out.mp3");
      await writeFile(inp, buf);
      const r = ffmpeg(["-i", inp, "-af", `silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02,atrim=0:${STOP_MAX_SECONDS},afade=t=out:st=${(STOP_MAX_SECONDS - STOP_FADE).toFixed(3)}:d=${STOP_FADE}`, "-ar", "24000", "-ac", "1", "-b:a", "64k", outp]);
      if (r.status !== 0) return null;
      return await readFile(outp);
    } finally { await rm(dir, { recursive: true, force: true }); }
  }

  for (const j of jobs.filter((x) => !x.concat)) {
    const file = path.join(outDir, j.rel);
    const input = inputHash(j, ffmpegOn);
    const prev = manifest.files[j.rel];
    if (prev && prev.input === input && existsSync(file) && sha(await readFile(file)) === prev.sha256) { skipped++; continue; }
    try {
      let voice = j.voice, buf;
      if (j.fallback && refused.has(j.voice)) voice = j.fallback;
      try { buf = await synth(j, voice); }
      catch (e) {
        if (j.fallback && voice === j.voice && is4xx(e)) { refused.add(j.voice); warn(`${j.voice} refused (HTTP ${e.status}); using ${j.fallback} for the rest of this run`); voice = j.fallback; buf = await synth(j, voice); }
        else throw e;
      }
      const flags = [...(j.flagsExtra ?? [])];
      if (j.trimStop) {
        const t = ffmpegOn ? await trimStop(buf) : null;
        if (t) buf = t; else flags.push(ffmpegOn ? "trim-failed-untrimmed" : "stop-sound-untrimmed");
      }
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, buf);
      manifest.files[j.rel] = { sha256: sha(buf), input, text: j.text, voice, chars: chars(j), bytes: buf.length, ...(flags.length ? { flags } : {}) };
      await save();
      made++;
    } catch (e) { failed++; warn(`${j.rel}: ${e.message}`); }
  }

  // all.mp3: join the sentence files in order (no extra characters spent)
  for (const j of jobs.filter((x) => x.concat)) {
    const partEntries = j.concat.map((r) => manifest.files[r]);
    if (j.concat.some((r, i) => !partEntries[i] || !existsSync(path.join(outDir, r)))) { warn(`${j.rel}: a part is missing, not joined`); continue; }
    const gap = j.gap ?? 0;
    const input = sha(partEntries.map((e) => e.sha256 + e.input).join(",") + "|gap" + gap + (ffmpegOn ? "|ff" : "|raw"));
    const prev = manifest.files[j.rel];
    const file = path.join(outDir, j.rel);
    if (prev && prev.input === input && existsSync(file)) { continue; }
    const bufs = await Promise.all(j.concat.map((r) => readFile(path.join(outDir, r))));
    let buf = null;
    if (ffmpegOn) {
      const dir = await mkdtemp(path.join(tmpdir(), "audio-"));
      try {
        const lines = [];
        let silence = null;
        if (gap > 0) {
          silence = path.join(dir, "silence.mp3");
          if (ffmpeg(["-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", String(gap), "-b:a", "48k", silence]).status !== 0) silence = null;
        }
        j.concat.forEach((r, i) => { if (i && silence) lines.push(`file '${silence}'`); lines.push(`file '${path.join(outDir, r).replace(/'/g, "'\\''")}'`); });
        const list = path.join(dir, "list.txt");
        await writeFile(list, lines.join("\n"));
        const outp = path.join(dir, "all.mp3");
        const r = ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-ar", "24000", "-ac", "1", "-b:a", "48k", outp]);
        if (r.status === 0) buf = await readFile(outp);
      } finally { await rm(dir, { recursive: true, force: true }); }
    }
    const flags = [];
    if (!buf) { buf = Buffer.concat(bufs); flags.push(gap ? "joined-by-concatenation-no-gap" : "joined-by-concatenation"); }
    await writeFile(file, buf);
    manifest.files[j.rel] = { sha256: sha(buf), input, text: j.concat.map((r) => manifest.files[r].text).join(" "), voice: partEntries[0].voice, chars: 0, bytes: buf.length, parts: j.concat, ...(flags.length ? { flags } : {}) };
    await save();
    joined++;
  }
  const v = createHash("sha256").update(Object.keys(manifest.files).sort().map((k) => manifest.files[k].sha256).join("")).digest("hex");
  manifest.version = v.slice(0, 10); // use as ?v= on every audio URL so an edit is never stale on the iPad
  for (const e of Object.values(manifest.files)) e.v = e.sha256.slice(0, 8);
  await save();
  log(`Done. Made ${made}, skipped (unchanged) ${skipped}, joined ${joined}, failed ${failed}. Manifest: ${manifestPath} (version ${manifest.version}).`);
  const flagged = Object.entries(manifest.files).filter(([, v]) => v.flags?.length);
  if (flagged.length) log("Flagged: " + flagged.map(([k, v]) => `${k} [${v.flags.join(",")}]`).join("; "));
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error("ERROR: " + e.message); process.exit(1); });
}
