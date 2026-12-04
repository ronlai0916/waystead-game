// Offline test: a mock fetch (no network) that answers with a real tiny MP3 made by ffmpeg.
// Run: node test-mock.mjs   (needs ffmpeg and ffprobe). Expected last line: ALL MOCK TESTS PASSED
import { main } from "./make-audio.mjs";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";

const dir = mkdtempSync(path.join(tmpdir(), "mk-"));
const mp3 = path.join(dir, "tone.mp3");
assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=300:duration=0.8", "-ar", "24000", "-ac", "1", mp3]).status, 0);
const tone = readFileSync(mp3).toString("base64");

const SECRET = "TEST-KEY-DO-NOT-PRINT-123";
let calls = [], printed = [];
const mkResp = (status, extra = {}) => ({ ok: status < 300, status, headers: { get: (h) => extra.ra && h === "retry-after" ? "0" : null }, json: async () => (status < 300 ? { audioContent: tone } : {}) });
const mockFetch = async (url, init) => {
  const body = JSON.parse(init.body);
  calls.push({ url, key: init.headers["X-Goog-Api-Key"], body });
  const v = body.voice.name;
  if (v.includes("Aoede")) return mkResp(400);                                            // always refused
  if (v.includes("Leda") && body.audioConfig.speakingRate !== undefined) return mkResp(400); // refuses a rate
  if (calls.length === 3) return mkResp(429, { ra: true });                               // one 429 -> retry
  return mkResp(200);
};
const deps = { fetch: mockFetch, sleep: async () => {}, env: { GOOGLE_TTS_API_KEY: SECRET }, log: (s) => printed.push(s), warn: (s) => printed.push("W: " + s) };

// fixture passages (no yue on the first set)
const mk = (id, n) => ({ id, title: id, sentences: Array.from({ length: n }, (_, i) => `Sentence number ${i + 1} of ${id}.`) });
const setA = [mk("t-01", 7), mk("t-02", 8)];
const fa = path.join(dir, "a.json"); writeFileSync(fa, JSON.stringify(setA));
const withYue = [{ ...mk("y-01", 3), yue: ["一。", "二。", "三。"] }, { ...mk("y-02", 4), yue: ["太少。"] }];
const fy = path.join(dir, "y.json"); writeFileSync(fy, JSON.stringify(withYue));
const labels = path.join(dir, "labels.json"); writeFileSync(labels, JSON.stringify({ s: 1, b: 1, p: 1, igh: 1, oo_short: 1, ch: 1, ure: 1, k: 1 }));
const out = path.join(dir, "out");
const args = ["--passages", fa, "--phonics", labels, "--out", out];
const rd = () => JSON.parse(readFileSync(path.join(out, "manifest.json"), "utf8"));
const dur = (f) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout);

// 1. dry run and no --go: no call
assert.equal(await main([...args, "--dry-run"], deps), 0);
assert.equal(await main(args, deps), 0);
assert.equal(calls.length, 0, "no call without --go");
// 2. real (mock) run
printed = [];
assert.equal(await main([...args, "--go"], deps), 0, printed.join("\n"));
assert(printed.some((l) => l.includes("no yue field")));
assert(!existsSync(path.join(out, "yue")));
let m = rd();
assert(m.version && m.files["en/t-01/1.mp3"].v, "manifest version and per-file v for cache busting");
for (const [k, v] of Object.entries(m.files)) assert.equal(v.sha256, createHash("sha256").update(readFileSync(path.join(out, k))).digest("hex"), k);
assert.equal(m.files["en/t-01/1.mp3"].text, setA[0].sentences[0]);
// phonics: 8 labels x2, 6 chunks, 4 asin parts (b p ch k)
for (const f of ["s", "b", "p", "ch", "k", "s-word", "b-word", "ure-word", "chunk-shun", "chunk-yoo", "_parts/b-asin"]) assert(existsSync(path.join(out, `phonics/${f}.mp3`)), f);
// stops: voiced trimmed under 0.15 s; voiceless p/t/k/ch get no schwa
assert(dur(path.join(out, "phonics/b.mp3")) < 0.15, "b trimmed: " + dur(path.join(out, "phonics/b.mp3")));
assert(dur(path.join(out, "phonics/s.mp3")) > 0.7, "s untouched");
const ssmls = calls.map((c) => c.body.input.ssml).filter(Boolean);
assert(ssmls.some((x) => x.includes('ph="bə"')), "b has schwa");
assert(ssmls.some((x) => x.includes('ph="p"')) && !ssmls.some((x) => x.includes('ph="pə"')), "p has no schwa");
assert(ssmls.some((x) => x.includes('ph="aɪ"')), "igh /aɪ/");
assert(ssmls.some((x) => x.includes('ph="ʊə"')), "ure /ʊə/");
// b-word = sound + 'as in bat.' (two clips joined), longer than the sound alone
assert(m.files["phonics/b-word.mp3"].parts.length === 2 && dur(path.join(out, "phonics/b-word.mp3")) > dur(path.join(out, "phonics/b.mp3")) + 0.7);
assert(calls.some((c) => c.body.input.text === "as in bat."));
// all.mp3 = parts + 300 ms gaps
const nS = setA[0].sentences.length;
const parts = Array.from({ length: nS }, (_, i) => dur(path.join(out, `en/t-01/${i + 1}.mp3`))).reduce((a, b) => a + b, 0);
const all = dur(path.join(out, "en/t-01/all.mp3"));
assert(Math.abs(all - (parts + 0.3 * (nS - 1))) < 0.4, `all.mp3 ${all} vs ${parts} + gaps`);
// key: header only, never printed, never in manifest, removed from process.env
assert(calls.every((c) => c.key === SECRET && !c.url.includes(SECRET)));
assert(!printed.join("\n").includes(SECRET) && !JSON.stringify(m).includes(SECRET));
assert.equal(process.env.GOOGLE_TTS_API_KEY, undefined);
// 3. re-run: nothing sent
const before = calls.length; printed = [];
assert.equal(await main([...args, "--go"], deps), 0);
assert.equal(calls.length, before, "unchanged text must not call Google");
assert(printed.some((l) => /Made 0, skipped \(unchanged\) \d+/.test(l)), printed.join("|"));
// 3b. dry-run counts a deleted file as to-make, not skipped
unlinkSync(path.join(out, "en/t-01/2.mp3")); printed = [];
await main([...args, "--dry-run"], deps);
assert(printed.some((l) => /To make now: 1\./.test(l)), printed.find((l) => l.startsWith("Files in plan")));
// 4. one sentence changed: exactly one call (the deleted file is remade by the same run) 
const changed = JSON.parse(JSON.stringify(setA)); changed[0].sentences[3] += " Really.";
const fc = path.join(dir, "c.json"); writeFileSync(fc, JSON.stringify(changed));
const b4 = calls.length;
await main(["--passages", fc, "--phonics", labels, "--out", out, "--go"], deps);
assert.equal(calls.length, b4 + 2, "changed sentence + deleted file only");
assert(rd().files["en/t-01/all.mp3"].text.includes("Really."));
// 5. Cantonese: Leda refuses a rate -> retried without it (no fallback); wrong length warned
printed = [];
await main(["--passages", fy, "--out", out, "--only", "yue", "--go"], deps);
assert(printed.some((l) => l.includes("y-02") && l.includes("lines")));
assert(printed.some((l) => l.includes("Leda refused speakingRate")), "retry without rate");
assert(!printed.some((l) => l.includes("using yue-HK-Standard-A")), "no fallback needed");
assert(existsSync(path.join(out, "yue/y-01/all.mp3")) && !existsSync(path.join(out, "yue/y-02")));
const yc = calls.filter((c) => c.body.voice.languageCode === "yue-HK");
assert(yc[0].body.audioConfig.speakingRate === 0.9, "Cantonese asked at 0.9");
// 6. a voice refused outright: warned once, fallback used for the rest of the run
printed = []; const b6 = calls.length;
await main(["--passages", fy, "--out", path.join(dir, "out2"), "--only", "yue", "--yue-voice", "yue-HK-Chirp3-HD-Aoede", "--go"], deps);
assert.equal(printed.filter((l) => l.includes("Aoede refused")).length, 1, "one refusal warning");
assert.equal(calls.slice(b6).filter((c) => c.body.voice.name.includes("Aoede")).length, 2, "Aoede tried with then without rate, then never again");
assert(calls.slice(b6).filter((c) => c.body.voice.name === "yue-HK-Standard-A").length === 3);
// 7. audition makes Studio-C and phoneme clips
printed = []; await main(["--passages", fy, "--out", out, "--audition", "--go"], deps);
assert(existsSync(path.join(out, "audition/en-GB-Studio-C.mp3")) && existsSync(path.join(out, "audition/en-GB-Neural2-A__igh.mp3")) && existsSync(path.join(out, "audition/en-GB-Neural2-A__r-turned.mp3")));
console.log("ALL MOCK TESTS PASSED. calls=" + calls.length);
rmSync(dir, { recursive: true, force: true });
