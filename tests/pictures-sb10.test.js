// SB10 PICTURES-TOOL (D48): every curriculum word has a picture prompt (or "none"), no prompt asks for writing,
// and the curriculum's `image` names are sane.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// The prompts for the new words are merged into tools/image-prompts.json, so the "every word has a prompt"
// check is strict. (Set this to false only to let that one check report instead of fail.)
const EXPECT_MERGE = true;

const root = new URL('../', import.meta.url);
const real = JSON.parse(readFileSync(new URL('site/data/curriculum.json', root), 'utf8'));
const prompts = JSON.parse(readFileSync(new URL('tools/image-prompts.json', root), 'utf8'));
const BLOCKS = ['year_1', 'year_2', 'year_3_4', 'year_5_6'];
const entries = BLOCKS.flatMap((b) => (real[b]?.chapters || []).flatMap((c) => c.words));
const lowWords = [...new Set(entries.map((e) => e.word.toLowerCase()))];
const promptOf = (low) => { for (const [k, v] of Object.entries(prompts)) if (k.toLowerCase() === low) return v; return undefined; };

test('the curriculum has 608 lower-case words', () => {
  assert.equal(lowWords.length, 608);
});

test('every curriculum word has a prompt or "none" (strict once EXPECT_MERGE)', (t) => {
  const missing = lowWords.filter((w) => typeof promptOf(w) !== 'string' || !promptOf(w).trim());
  if (!EXPECT_MERGE) t.diagnostic(`${missing.length} words await the merge of the new prompts`);
  else assert.deepEqual(missing, []);
  assert.ok(lowWords.length - missing.length >= 213);
});

test('no prompt for a word without a picture yet asks for text, letters, words, numbers, signs, logos or speech bubbles', (t) => {
  // The 213 older prompts already made their pictures (some say "number sign" or "speech bubble"); they are listed, not failed:
  // the Opus picture check judges the pictures themselves. Every prompt still to be used must be clean.
  const bad = /\b(text|texts|letter|letters|word|words|number|numbers|sign|signs|signpost|logo|logos|label|labels|caption|speech bubble|speech bubbles|thought bubble|thought bubbles|writing|written|spell|spelling|alphabet)\b/i;
  const madeAlready = new Set(entries.filter((e) => e.image && existsSync(new URL('site/assets/images/' + e.image, root))).map((e) => e.word.toLowerCase()));
  const asks = (k, v) => typeof v === 'string' && v.trim().toLowerCase() !== 'none' && bad.test(v);
  const fresh = Object.entries(prompts).filter(([k, v]) => !madeAlready.has(k.toLowerCase()) && asks(k, v)).map(([k, v]) => `${k}: ${v}`);
  const old = Object.entries(prompts).filter(([k, v]) => madeAlready.has(k.toLowerCase()) && asks(k, v)).map(([k]) => k);
  t.diagnostic(`${old.length} older prompts (pictures already made) mention text, signs or bubbles: ${old.join(', ')}`);
  assert.deepEqual(fresh, []);
});

test('every prompt is a non-empty string', () => {
  for (const [k, v] of Object.entries(prompts)) assert.ok(typeof v === 'string' && v.trim().length > 0, k);
});

test('every curriculum image is <lower-word>.jpg or an existing file', () => {
  for (const e of entries) {
    if (e.image === undefined) continue;
    assert.match(e.image, /^[A-Za-z0-9._-]{1,80}\.jpg$/, e.word);
    assert.ok(e.image === e.word.toLowerCase() + '.jpg' || existsSync(new URL('site/assets/images/' + e.image, root)), `${e.word}: ${e.image}`);
  }
});

test('one word has one image name across its entries', () => {
  const seen = new Map();
  for (const e of entries) {
    if (!e.image) continue;
    const k = e.word.toLowerCase();
    if (seen.has(k)) assert.equal(e.image, seen.get(k), k);
    seen.set(k, e.image);
  }
});

test("curriculum.json round-trips exactly as the picture tool writes it", () => {
  const raw = readFileSync(new URL('site/data/curriculum.json', root), 'utf8');
  const text = JSON.stringify(JSON.parse(raw), null, 2);
  assert.equal(raw.replace(/\n$/, ''), text);
});

test("build-chapters' checks still pass", () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('tools/build-chapters.mjs', root))], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('generate-images.py plan runs without a key', { skip: spawnSync('python3', ['--version']).status !== 0 }, () => {
  const env = { ...process.env, XAI_API_KEY: '' };
  const r = spawnSync('python3', [fileURLToPath(new URL('tools/generate-images.py', root)), 'plan'], { encoding: 'utf8', env });
  assert.match(r.stdout, /608 curriculum words/);
  assert.match(r.stdout, /Caps: 650 calls, \$12\.00/);
  if (EXPECT_MERGE) assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('generate-images.py selftest passes (fake call and fake sips: limit, 3 in a row, atomic save, 0-byte, redo)', { skip: spawnSync('python3', ['--version']).status !== 0 }, () => {
  const env = { ...process.env, XAI_API_KEY: '' };
  const r = spawnSync('python3', [fileURLToPath(new URL('tools/generate-images.py', root)), 'selftest'], { encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /selftest: all passed/);
});
