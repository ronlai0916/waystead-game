# Making the game audio (one-off): Ron's steps

You do each step, check the output matches, then go on. The key is never in git, never in a file and never on screen. The games never call Google: they only play the MP3 files this makes.

**What gets made** (38,441 characters for the 40 passages in sets a2, b2 and c, the 44 sounds and 6 chunk clips; far under Google's free 1,000,000 a month):
- English: one file per sentence plus `all.mp3` per passage (300 ms between sentences), in `en/<passage>/`.
- Cantonese: the same in `yue/<passage>/`.
- Phonics: `phonics/<label>.mp3` (the sound), `phonics/<label>-word.mp3` ("s, as in sun") and `phonics/chunk-<name>.mp3` (shun, zhun, cher, us, zher, yoo).
- `manifest.json`: every file's checksum and text, and a `version` to put after `?v=` on audio URLs.

## Step 1 (you, in a browser): the key

**Reuse the key you already have.** Spellbright's voices and the account site's Cantonese already use a Google Text-to-Speech key, kept in OCI Vault as `account-GOOGLE_TTS_API_KEY` and mounted for the account service. Use that one. A new `games-` secret would need a new service in the waystead-server manifest that nothing mounts, so do not make one.

Check in the Google Cloud console (console.cloud.google.com) that the key's API restriction includes "Cloud Text-to-Speech API". If it has an IP restriction, it must include waystead-prod. Billing must be on and a budget alert of 5 pounds is wise.

**Expected:** nothing to type. If the key is restricted to the wrong thing, a later step answers HTTP 403: stop and tell Claude.

## Step 2 (server): the script and the tools

The script is in the waystead-game repo at `tools/audio/`, and the passages and sound list are in `content/audio-src/`. Pull the game repo first (`cd ~/waystead-game && (umask 022 && git pull --ff-only)`), then:
```bash
cd ~/waystead-game/tools/audio && ls
```
**Expected:** `RUN.md  make-audio.mjs  test-mock.mjs`

```bash
node -v; ffmpeg -version | head -1; ffprobe -version | head -1
```
**Expected:** `v20` or higher (v22 is fine), then a line starting `ffmpeg version`, then one starting `ffprobe version`. If ffmpeg is missing: `sudo apt-get install -y ffmpeg`. Without it the stop sounds (b d g j) stay untrimmed and are flagged, and all.mp3 has no gaps.

Make the audio folders now, as you (ubuntu), so a later nginx restart never creates them owned by root:
```bash
mkdir -p /home/ubuntu/waystead-audio/en /home/ubuntu/waystead-audio/yue /home/ubuntu/waystead-audio/phonics && ls -ld /home/ubuntu/waystead-audio /home/ubuntu/waystead-audio/*
```
**Expected:** four lines, each starting `drwx` and showing `ubuntu ubuntu`. If any shows `root root`, stop and tell Claude.

Run the offline self-test (no network, no key; takes under a minute):
```bash
node test-mock.mjs
```
**Expected:** the last line is `ALL MOCK TESTS PASSED. calls=` and a number. Anything else: stop and tell Claude.

Find where the secret lives (this prints paths only, never the value):
```bash
sudo find /run/waystead-secrets -name '*GOOGLE_TTS*'
```
**Expected:** one path ending in `GOOGLE_TTS_API_KEY`, for example `/run/waystead-secrets/account/GOOGLE_TTS_API_KEY`. Call it `KEYPATH` below. If nothing is printed, tell Claude (the secret is not mounted on this server).

## Step 3 (server): dry run, listen, then the real run

Dry run (sends nothing, needs no key). The three passage files and `phonics-sounds.json` are in `content/audio-src/`, shown here as `$P`:
```bash
cd ~/waystead-game/tools/audio && P=~/waystead-game/content/audio-src && node make-audio.mjs --passages $P/set-a2.json --passages $P/set-b2.json --passages $P/set-c.json --phonics $P/phonics-sounds.json --out /home/ubuntu/waystead-audio --dry-run | grep -v '^  make\|^  join'
```
**Expected:**
```
Voices: English en-GB-Neural2-A (rate 0.9); Cantonese yue-HK-Chirp3-HD-Leda (fallback yue-HK-Standard-A); phonics en-GB-Neural2-A.
ffmpeg: found (...)
Files in plan: 992 (88 are joins of other files, no characters). Unchanged and skipped: 0. To make now: 904.
  en         405 files    23401 characters
  yue        405 files     7987 characters
  phonics     94 files     7053 characters
Total characters to send: 38441. ... Rough extra cost: about US$0.00 ...
Dry run: nothing was sent to Google.
```
There should be no `no yue field` warnings.

**Listen first, to choose the voices** (about 4,500 characters; the key is piped in and never stored):
```bash
cd ~/waystead-game/tools/audio && P=~/waystead-game/content/audio-src && sudo cat KEYPATH | node make-audio.mjs --key-file /dev/stdin --passages $P/set-a2.json --out /home/ubuntu/waystead-audio --audition --go
```
**Expected:** a list of `made ...` lines (en-GB-Studio-C, the Neural2 and Wavenet voices, each with sound clips for s, igh, b, p and two versions of r, then the Cantonese voices). A voice Google does not offer prints a WARNING and is skipped. List the real voice names:
```bash
sudo cat KEYPATH | node make-audio.mjs --key-file /dev/stdin --list-voices --go
```
**Expected:** two lists, `en-GB:` and `yue-HK:`. Copy the clips to your Mac and listen: `scp -r ubuntu@<server>:waystead-audio/audition .` Listen for: the s, igh and b sounds (b should not say "buh"), and which `r` sounds right. If you like another voice, add `--en-voice NAME` or `--yue-voice NAME` to the real run. (Spellbright uses en-GB-Studio-C; choose it if you want the games to sound the same.)

**The real run**, in tmux so a dropped connection does not stop it:
```bash
tmux new -s audio
```
```bash
cd ~/waystead-game/tools/audio && P=~/waystead-game/content/audio-src && sudo cat KEYPATH | node make-audio.mjs --key-file /dev/stdin --passages $P/set-a2.json --passages $P/set-b2.json --passages $P/set-c.json --phonics $P/phonics-sounds.json --out /home/ubuntu/waystead-audio --go
```
**Expected:** the same plan lines as the dry run, then after about 4 to 6 minutes (it paces itself to 4 requests a second): `Done. Made 904, skipped (unchanged) 0, joined 88, failed 0.` and `(version xxxxxxxxxx)`. Note the version for the games:
```bash
node -p "require('/home/ubuntu/waystead-audio/manifest.json').version"
```
**Expected:** the same `xxxxxxxxxx`. Paste it to Claude. A `Flagged:` line should not appear when ffmpeg is present. If `failed` is more than 0, run the same command again: it only does the missing ones. If tmux was cut off: `tmux attach -t audio`. The key was only in the pipe: nothing to unset.

To change a sentence later, edit the text and run the same command: only that file goes to Google, its `all.mp3` is joined again, and the manifest `version` changes.

## Step 4 (server): where nginx serves it

The audio stays outside the repo, like the htpasswd file, so it can never be committed by mistake. The repo already has the change (it came with the same patch); what it does:
1. `docker-compose.yml`, under `volumes:` (mounted read-only, no copy step):
```
- /home/ubuntu/waystead-audio/en:/usr/share/nginx/html/audio/en:ro
- /home/ubuntu/waystead-audio/yue:/usr/share/nginx/html/audio/yue:ro
- /home/ubuntu/waystead-audio/phonics:/usr/share/nginx/html/audio/phonics:ro
```
2. `.gitignore`: add `/audio/` (belt and braces).
3. `nginx/default.conf`: a `location ^~ /audio/ { ... }` block with `Cache-Control "no-cache"` (nginx checks with the ETag, so an edited sentence is never stale for a week), and the same security headers as the other blocks (repeated, because nginx drops outside headers in a block that has its own `add_header`). nginx already knows `.mp3` is `audio/mpeg`. The CSP `media-src 'self'` already allows same-origin audio, so it does not change. The games add `?v=<manifest version>` as well.

The three folders must exist before the first start (Step 2 made them). Then:
First test the new nginx settings in a throw-away container (the live site is untouched):
```bash
cd ~/waystead-game && sudo docker compose run --rm --no-deps web nginx -t
```
**Expected:** `syntax is ok` and `test is successful`. Anything else: stop and tell Claude; the live site keeps running.

Then restart the game container with the new mounts:
```bash
cd ~/waystead-game && sudo docker compose up -d --force-recreate web
```
**Expected:** `Container waystead-game-web  Recreated` (or `Started`). The site blinks for a few seconds.

## Step 5 (server): checks

File count (the plan's 992 includes 8 helper clips under `_parts` that the game does not use, so expect 992 in total):
```bash
find /home/ubuntu/waystead-audio -name '*.mp3' -not -path '*/audition/*' | wc -l
```
**Expected:** `992`

Play one file over the web:
```bash
curl -sI https://game.waystead.co.uk/audio/phonics/s.mp3 | head -8
```
**Expected:** `HTTP/2 200`, `content-type: audio/mpeg`, a `content-length` of a few thousand bytes or more, and `cache-control: no-cache`. A 404 means the mounts or the nginx block are not in place yet.

Last check, by ear: open the phonics game on the iPad and press b, d, g, j, p, t, k and ch. Each should be a short sound, not "buh" with a long vowel.
