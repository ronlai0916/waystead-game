#!/usr/bin/env python3
"""
Make a picture for every curriculum word with xAI's cheapest image model
(grok-imagine-image, $0.02 each, 1:1, 512 px JPEG). The words are every one in
year_1, year_2, year_3_4 and year_5_6 of site/data/curriculum.json, one picture
per lower-case word. The prompt for each word is in tools/image-prompts.json;
the value "none" means never make a picture for that word. A word with no
prompt stops the run with a clear message.

The key is read from the XAI_API_KEY environment variable if it is set, else
from the macOS Keychain (waystead-game/XAI_API_KEY) inside this script, and
only when a call is needed. It is never printed, logged or written anywhere.

    python3 tools/generate-images.py plan                 what would be made, the cost and the caps (no key, no call)
    python3 tools/generate-images.py make [--limit N]     make what's missing (try --limit 5 first)
    python3 tools/generate-images.py redo word1,word2     make these again (overwrites them)
    python3 tools/generate-images.py pack                 zip the pictures to ~/Downloads/spellbright-pictures.zip

A picture goes to site/assets/images/<file>, where <file> is the entry's
`image` if it has one, else <lower-word>.jpg (a 512x512 JPEG, resized with
macOS `sips`). When a word has a picture, every entry of that word in
site/data/curriculum.json that has no `image` gets `"image": "<file>"` (an
existing `image` is never changed; nothing else in the file changes).

Every call counts towards CALL_CAP and USD_CAP, retries and failures included,
across runs (tools/.image-calls.json, git-ignored). At a cap it stops and
prints what is left. Ends by rebuilding site/data/assets.json
(tools/build-assets-manifest.py).

--limit N counts calls started (failures too), not pictures made. Three failures
in a row stop the run. A refused key stops it at once. Any stop exits with 1.
A picture is saved through a temp file and counts only if it is a real JPEG
(starts FF D8, at least 1 KB); a 0-byte or broken file is treated as missing,
and a failed redo keeps the old picture. No vendor text is ever printed.

    python3 tools/generate-images.py selftest             checks the above with fakes (no network, no key)

(The old --only and --redo options are gone: use `redo`.)
"""
import argparse
import base64
import contextlib
import io
import re
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
OUT = SITE / "assets" / "images"
CURRICULUM = SITE / "data" / "curriculum.json"
PROMPTS = ROOT / "tools" / "image-prompts.json"
LEDGER = ROOT / "tools" / ".image-calls.json"
ZIP = Path.home() / "Downloads" / "spellbright-pictures.zip"
BLOCKS = ("year_1", "year_2", "year_3_4", "year_5_6")
ENDPOINT = "https://api.x.ai/v1/images/generations"
MODEL = "grok-imagine-image"
PRICE = 0.02
CALL_CAP, USD_CAP = 650, 12.00
MIN_BYTES = 1024
MAX_FAILS_IN_A_ROW = 3

STYLE = (
    "Flat children's book illustration, friendly and gentle, soft rounded shapes, "
    "simple clean composition with one clear subject in the centre, plain warm cream "
    "background, limited palette of deep teal, warm amber and soft charcoal with a few "
    "natural accent colours, suitable for a 9-year-old in the UK. "
    "No words, no letters, no numbers unless asked, no writing or signs anywhere in the "
    "picture, no logos, no watermark, nothing scary."
)


# ---- ledger and key ----

class CapReached(Exception):
    pass


class KeyRefused(Exception):
    pass


class StopRun(Exception):
    """Stop the whole run with this message (exit 1)."""


def ledger():
    if LEDGER.exists():
        try:
            s = json.loads(LEDGER.read_text())
            return {"calls": int(s.get("calls", 0)), "usd": float(s.get("usd", 0.0))}
        except (OSError, ValueError, TypeError, AttributeError):
            sys.exit(f"The call ledger ({LEDGER}) cannot be read. Nothing was sent. "
                     "Fix or delete that file (deleting it resets the count), then run again.")
    return {"calls": 0, "usd": 0.0}


def spend(state, usd):
    """Count one call BEFORE it is sent; the ledger is replaced atomically."""
    state["calls"] += 1
    state["usd"] = round(state["usd"] + usd, 4)
    tmp = LEDGER.with_name(LEDGER.name + ".tmp")
    try:
        tmp.write_text(json.dumps(state))
        os.replace(tmp, LEDGER)
    except OSError as e:
        raise StopRun(f"Could not write the call ledger ({e.strerror or 'file error'}). Nothing was sent. "
                      "This is a disk or permission problem, not the key.")


def at_cap(state):
    return state["calls"] >= CALL_CAP or state["usd"] + PRICE > USD_CAP + 1e-9


def get_key():
    key = os.environ.get("XAI_API_KEY", "").strip()
    if key:
        return key
    r = subprocess.run(["security", "find-generic-password", "-s", "waystead-game/XAI_API_KEY", "-w"],
                       capture_output=True, text=True)
    if r.returncode != 0 or not r.stdout.strip():
        sys.exit("No key: set XAI_API_KEY, or put it in the Keychain as waystead-game/XAI_API_KEY.")
    return r.stdout.strip()


# ---- the words ----

class Words:
    """Curriculum words, one per lower-case word, with every entry of each."""

    def __init__(self, path=CURRICULUM):
        self.path = path
        self.raw = path.read_text()
        self.data = json.loads(self.raw)
        self.entries = {}   # lower word -> [entry, ...] in file order
        self.order = []
        for b in BLOCKS:
            for ch in self.data.get(b, {}).get("chapters", []):
                for e in ch["words"]:
                    low = e["word"].lower()
                    if low not in self.entries:
                        self.entries[low] = []
                        self.order.append(low)
                    self.entries[low].append(e)

    def file(self, low):
        for e in self.entries[low]:
            if e.get("image"):
                return e["image"]
        return low + ".jpg"

    def set_image(self, low):
        """Write `image` onto each entry of the word that has none. Never changes one."""
        f = self.file(low)
        for e in self.entries[low]:
            if not e.get("image"):
                e["image"] = f

    def save(self):
        text = json.dumps(self.data, indent=2, ensure_ascii=False)
        if self.raw.endswith("\n"):
            text += "\n"
        if text != self.raw:
            self.path.write_text(text)
            self.raw = text


def sync_existing(words):
    """A picture already on disk but not named in the curriculum: name it (no call)."""
    for low in words.order:
        if good_jpeg(OUT / words.file(low)):
            words.set_image(low)


def prompt_for(prompts, low):
    for k, v in prompts.items():
        if k.lower() == low:
            return v
    return None


# ---- one picture ----

AUTH_WORDS = re.compile(r"key|auth|token|permission|\bip\b", re.I)


def is_auth_problem(code, body):
    """401/403, or a 400 whose body talks about the key, auth, a token, permission or an IP."""
    return code in (401, 403) or (code == 400 and bool(AUTH_WORDS.search(body or "")))


def reason_for(code):
    if code == 429:
        return "too many requests"
    if code >= 500:
        return "server error"
    return "request not accepted"


def call(key, prompt, state):
    """One picture. Every HTTP attempt counts towards the caps, retries and failures too.
    Nothing the vendor sends back is ever printed: only the status code and a fixed reason."""
    body = json.dumps({
        "model": MODEL,
        "prompt": prompt,
        "n": 1,
        "aspect_ratio": "1:1",
        "response_format": "b64_json",
    }).encode()
    for attempt in range(3):
        if at_cap(state):
            raise CapReached()
        req = urllib.request.Request(ENDPOINT, data=body, method="POST", headers={
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "User-Agent": "waystead-game/1.0",
        })
        spend(state, PRICE)
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                data = json.loads(r.read())
            return base64.b64decode(data["data"][0]["b64_json"])
        except urllib.error.HTTPError as e:
            try:
                text = e.read().decode(errors="replace")
            except Exception:
                text = ""
            if is_auth_problem(e.code, text):
                raise KeyRefused()
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {e.code} ({reason_for(e.code)})")
        except urllib.error.URLError:
            if attempt < 2:
                time.sleep(5)
                continue
            raise RuntimeError("could not reach the server")
        except (KeyError, IndexError, TypeError, ValueError):
            raise RuntimeError("the answer had no usable picture")
    raise RuntimeError("no answer after 3 tries")


def good_jpeg(path):
    """A real picture: a file of at least 1 KB that starts FF D8. Anything else counts as missing."""
    try:
        if path.stat().st_size < MIN_BYTES:
            return False
        with open(path, "rb") as f:
            return f.read(2) == b"\xff\xd8"
    except OSError:
        return False


def convert(src, dst):
    subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "78",
                    "-Z", "512", str(src), "--out", str(dst)],
                   check=True, capture_output=True)


def save_jpeg(raw, dest):
    """Convert into a temp file in the same folder, check it, then replace dest. On any
    failure dest (an older good picture, if any) is left exactly as it was."""
    tmp_out = dest.with_name(dest.stem + ".tmp.jpg")
    with tempfile.NamedTemporaryFile(suffix=".img", delete=False) as t:
        t.write(raw)
        tmp_in = t.name
    try:
        convert(tmp_in, tmp_out)
        if not good_jpeg(tmp_out):
            raise RuntimeError("the picture came back unusable")
        os.replace(tmp_out, dest)
    finally:
        for p in (tmp_in, tmp_out):
            with contextlib.suppress(OSError):
                os.unlink(p)


def describe(ex):
    if isinstance(ex, subprocess.CalledProcessError) or isinstance(ex, FileNotFoundError) and ex.filename == "sips":
        return "the picture could not be converted (sips failed)"
    if isinstance(ex, OSError):
        return f"could not save the picture ({ex.strerror or 'file error'}); a disk or permission problem, not the key"
    if isinstance(ex, RuntimeError):
        return str(ex)
    return "unexpected error (" + type(ex).__name__ + ")"


# ---- steps ----

def work_out(words, prompts):
    """(todo, skipped_none, no_prompt) for the words with no picture file yet."""
    todo, none, missing = [], [], []
    for low in words.order:
        p = prompt_for(prompts, low)
        if p is None:
            missing.append(low)
        elif p.strip().lower() == "none":
            none.append(low)
        elif not good_jpeg(OUT / words.file(low)):
            todo.append(low)
    return todo, none, missing


def stop_if_no_prompts(missing):
    if missing:
        sys.exit(f"{len(missing)} word(s) have no prompt in tools/image-prompts.json (a prompt, or \"none\"). "
                 f"First: {', '.join(missing[:10])}{' ...' if len(missing) > 10 else ''}. Add them, then run again.")


def plan(words, prompts):
    todo, none, missing = work_out(words, prompts)
    state = ledger()
    done = sum(1 for low in words.order if good_jpeg(OUT / words.file(low)))
    print(f"{len(words.order)} curriculum words (one per lower-case word).")
    print(f"  already have a picture: {done}")
    print(f"  to make: {len(todo)}, about ${len(todo) * PRICE:.2f}")
    print(f"  \"none\" (never a picture): {len(none)}" + (f"  ({', '.join(none[:12])}{' ...' if len(none) > 12 else ''})" if none else ""))
    print(f"  no prompt yet: {len(missing)}")
    print(f"Caps: {CALL_CAP} calls, ${USD_CAP:.2f}. Used so far: {state['calls']} calls, ${state['usd']:.2f}. "
          f"Room left: {max(0, CALL_CAP - state['calls'])} calls, ${max(0.0, USD_CAP - state['usd']):.2f}.")
    stop_if_no_prompts(missing)


def finish():
    subprocess.run([sys.executable, str(ROOT / "tools" / "build-assets-manifest.py")], check=False)


def run(words, prompts, lows, redo, limit):
    """Make the pictures for `lows`. Writes the curriculum's image names as it goes.
    Exits 1 on any stop (refused key, 3 failures in a row, a cap, a failure)."""
    state = ledger()
    try:
        OUT.mkdir(parents=True, exist_ok=True)
    except OSError as e:
        sys.exit(f"Cannot use the pictures folder ({e.strerror or 'file error'}). A disk or permission problem.")
    key = None
    made = failed = attempts = streak = 0
    stop = None
    try:
        for low in lows:
            if limit and attempts >= limit:
                print(f"Reached --limit {limit} (it counts calls started, failures too).")
                break
            if at_cap(state):
                raise CapReached()
            if key is None:
                key = get_key()
            dest = OUT / words.file(low)
            prompt = prompt_for(prompts, low).rstrip(". ") + ". " + STYLE
            attempts += 1
            try:
                save_jpeg(call(key, prompt, state), dest)
            except KeyRefused:
                stop = "The key was refused (check the key and that this Mac's IP is on its allow-list). The server said 400, 401 or 403."
                break
            except (CapReached, StopRun):
                raise
            except Exception as ex:
                failed += 1
                streak += 1
                print(f"  FAILED {low}: {describe(ex)}  (call {state['calls']} of {CALL_CAP})")
                if streak >= MAX_FAILS_IN_A_ROW:
                    stop = f"Stopped: {MAX_FAILS_IN_A_ROW} failures in a row. Fix the cause, then run again."
                    break
                continue
            streak = 0
            words.set_image(low)
            made += 1
            print(f"  made {dest.name}  (call {state['calls']} of {CALL_CAP}, ${state['usd']:.2f})", flush=True)
    except CapReached:
        stop = f"Stopped at the cap ({state['calls']} of {CALL_CAP} calls, ${state['usd']:.2f} of ${USD_CAP:.2f})."
    except StopRun as ex:
        stop = str(ex)
    finally:
        words.save()
    if stop:
        print(stop)
    left = [low for low in lows if not good_jpeg(OUT / words.file(low))]
    if left:
        print(f"{len(left)} still without a picture: " + ", ".join(left[:30]) + (" ..." if len(left) > 30 else ""))
    print(f"\nDone: {made} made, {failed} failed, {attempts} calls started. Used {state['calls']} of {CALL_CAP} calls, ${state['usd']:.2f} of ${USD_CAP:.2f}.")
    finish()
    if stop or failed:
        sys.exit(1)


def pack(words):
    files = sorted({words.file(low) for low in words.order if good_jpeg(OUT / words.file(low))})
    ZIP.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_STORED) as z:
        for f in files:
            z.write(OUT / f, f)
    print(f"{len(files)} pictures in {ZIP} ({ZIP.stat().st_size / 1048576:.1f} MB)")


# ---- self-test: fakes only, no network, no key, nothing in the repo is touched ----

def selftest():
    global OUT, LEDGER, ZIP, call, convert, get_key, finish
    saved = (OUT, LEDGER, ZIP, call, convert, get_key, finish)
    fails = []

    def check(name, ok):
        print(("  ok   " if ok else "  FAIL ") + name)
        if not ok:
            fails.append(name)

    def attempt(fn, *args):
        """Run fn, return (exit code or None, printed text)."""
        buf = io.StringIO()
        code = None
        with contextlib.redirect_stdout(buf):
            try:
                fn(*args)
            except SystemExit as e:
                code = e.code if isinstance(e.code, int) else 1
        return code, buf.getvalue()

    jpeg = b"\xff\xd8" + b"x" * 2000
    try:
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            OUT, LEDGER, ZIP = d / "img", d / "calls.json", d / "z" / "p.zip"
            get_key = lambda: "fake-key"
            finish = lambda: None
            names = ["w%d" % i for i in range(10)]
            cur = {"year_1": {"chapters": [{"words": [{"word": n} for n in names]}]}}
            cpath = d / "curriculum.json"
            prompts = {n: "a " + n for n in names}

            def fresh():
                cpath.write_text(json.dumps(cur, indent=2) + "\n")
                if LEDGER.exists():
                    LEDGER.unlink()
                if OUT.exists():
                    for f in OUT.iterdir():
                        f.unlink()
                return Words(cpath)

            def good_convert(src, dst):
                Path(dst).write_bytes(jpeg)

            convert = good_convert
            n = {"calls": 0}

            def failing(key, prompt, state):
                n["calls"] += 1
                spend(state, PRICE)
                raise RuntimeError("HTTP 500 (server error)")

            def working(key, prompt, state):
                n["calls"] += 1
                spend(state, PRICE)
                return b"raw"

            # 1. --limit counts calls started, failures too
            w = fresh(); n["calls"] = 0; call = failing
            code, out = attempt(run, w, prompts, names, False, 2)
            check("limit counts failed calls (2 calls, exit 1)", n["calls"] == 2 and code == 1)
            # 2. three failures in a row stop the run
            w = fresh(); n["calls"] = 0
            code, out = attempt(run, w, prompts, names, False, 0)
            check("3 failures in a row stop the run (3 calls, exit 1, says why)", n["calls"] == 3 and code == 1 and "3 failures in a row" in out)
            check("failed words stay listed as still without a picture", "10 still without a picture" in out)
            # a success in between resets the streak
            w = fresh(); n["calls"] = 0; seq = iter([0, 0, 1, 0, 0, 1, 0, 0, 1, 0])

            def mixed(key, prompt, state):
                if next(seq):
                    return working(key, prompt, state)
                return failing(key, prompt, state)
            call = mixed
            code, out = attempt(run, w, prompts, names, False, 0)
            check("two failures then a success do not stop the run", n["calls"] == 10 and (OUT / "w2.jpg").exists())
            # 3. atomic save, no temp left, image name written
            w = fresh(); call = working
            code, out = attempt(run, w, prompts, names[:2], False, 0)
            check("good run: pictures valid, exit 0, no temp files",
                  code is None and good_jpeg(OUT / "w0.jpg") and not list(OUT.glob("*.tmp*"))
                  and '"image": "w0.jpg"' in cpath.read_text())
            # ledger written before the call
            w = fresh()

            def crash(key, prompt, state):
                spend(state, PRICE)
                seen = json.loads(LEDGER.read_text())["calls"]
                raise RuntimeError("seen %d" % seen)
            call = crash
            code, out = attempt(run, w, prompts, names[:1], False, 0)
            check("the ledger holds the count before the answer comes back", "seen 1" in out)
            # 4. 0-byte and non-JPEG files count as missing
            w = fresh(); OUT.mkdir(parents=True, exist_ok=True)
            (OUT / "w0.jpg").write_bytes(b"")
            (OUT / "w1.jpg").write_bytes(b"\x89PNG" + b"x" * 3000)
            (OUT / "w2.jpg").write_bytes(jpeg)
            todo, _, _ = work_out(w, prompts)
            check("0-byte and non-JPEG files are to make; a real one is not", "w0" in todo and "w1" in todo and "w2" not in todo)
            sync_existing(w)
            check("sync_existing names only the real picture", w.entries["w2"][0].get("image") and not w.entries["w0"][0].get("image"))
            w.save()
            ZIP.parent.mkdir(parents=True, exist_ok=True)
            attempt(pack, w)
            with zipfile.ZipFile(ZIP) as z:
                check("pack leaves out the empty and broken files", z.namelist() == ["w2.jpg"])
            # 5. a failed redo keeps the old picture
            w = fresh(); OUT.mkdir(parents=True, exist_ok=True)
            (OUT / "w0.jpg").write_bytes(jpeg)
            old = (OUT / "w0.jpg").read_bytes()
            call = working
            convert = lambda src, dst: Path(dst).write_bytes(b"")
            code, out = attempt(run, w, prompts, ["w0"], True, 0)
            check("redo with a 0-byte result keeps the old picture and exits 1",
                  code == 1 and (OUT / "w0.jpg").read_bytes() == old and not list(OUT.glob("*.tmp*")))
            def bad_sips(src, dst):
                Path(dst).write_bytes(b"half")
                raise subprocess.CalledProcessError(1, "sips")
            convert = bad_sips
            code, out = attempt(run, w, prompts, ["w0"], True, 0)
            check("redo with failing sips keeps the old picture", code == 1 and (OUT / "w0.jpg").read_bytes() == old and not list(OUT.glob("*.tmp*")))
            convert = good_convert
            # 6. key refused: exit 1, clear message; OS error is not "key refused"
            w = fresh()

            def refused(key, prompt, state):
                spend(state, PRICE)
                raise KeyRefused()
            call = refused
            code, out = attempt(run, w, prompts, names, False, 0)
            check("refused key stops at once with exit 1", code == 1 and "key was refused" in out and "0 made" in out)
            w = fresh(); call = working
            OUT_real = OUT
            def disk_full(src, dst):
                raise PermissionError(13, "Permission denied")
            convert = disk_full
            code, out = attempt(run, w, prompts, names[:1], False, 0)
            check("an OS permission error is not reported as a refused key", code == 1 and "key was refused" not in out and "not the key" in out)
            convert = good_convert
            # 7. HTTP classification, and no vendor text printed
            check("401/403 and 400 about key/auth/token/permission/IP are auth problems",
                  is_auth_problem(401, "") and is_auth_problem(403, "") and is_auth_problem(400, "Incorrect API key provided: xa***")
                  and is_auth_problem(400, "caller IP not allowed") and not is_auth_problem(400, "prompt was rejected") and not is_auth_problem(500, "key"))
            call = saved[3]
            real_urlopen, real_sleep = urllib.request.urlopen, time.sleep
            time.sleep = lambda s: None

            def fake_open(body, code):
                def f(req, timeout=0):
                    raise urllib.error.HTTPError(ENDPOINT, code, "x", {}, io.BytesIO(body))
                return f
            try:
                for body, code_, want_auth in ((b"Incorrect API key provided: xa***SECRET", 400, True), (b"VENDORTEXT bad prompt", 400, False), (b"VENDORTEXT", 503, False)):
                    urllib.request.urlopen = fake_open(body, code_)
                    w = fresh()
                    code, out = attempt(run, w, prompts, names[:1], False, 0)
                    check(f"HTTP {code_} body is never printed ({'auth' if want_auth else 'other'})",
                          code == 1 and "SECRET" not in out and "VENDORTEXT" not in out and ("key was refused" in out) == want_auth)
            finally:
                urllib.request.urlopen, time.sleep = real_urlopen, real_sleep
    finally:
        OUT, LEDGER, ZIP, call, convert, get_key, finish = saved
    print("\nselftest: " + ("all passed" if not fails else f"{len(fails)} FAILED"))
    if fails:
        sys.exit(1)


def main():
    ap = argparse.ArgumentParser(description="Pictures for every curriculum word.")
    ap.add_argument("step", choices=["plan", "make", "redo", "pack", "selftest"])
    ap.add_argument("names", nargs="*", help="redo: word1,word2")
    ap.add_argument("--limit", type=int, default=0, help="make: at most N pictures")
    ap.add_argument("--prompts", default="", help="another prompts file (for tests)")
    a = ap.parse_args()

    if a.step == "selftest":
        selftest()
        return
    words = Words()
    if a.step == "pack":
        pack(words)
        return
    prompts = json.loads((Path(a.prompts) if a.prompts else PROMPTS).read_text())
    if a.step == "plan":
        plan(words, prompts)
        return
    _, _, missing = work_out(words, prompts)
    stop_if_no_prompts(missing)
    if a.step == "make":
        sync_existing(words)
        todo, none, _ = work_out(words, prompts)
        if none:
            print(f"{len(none)} word(s) are \"none\": no picture, skipped.")
        run(words, prompts, todo, False, a.limit)
    else:
        names = [n.strip().lower() for x in a.names for n in x.split(",") if n.strip()]
        if not names:
            sys.exit("redo needs words: redo word1,word2")
        unknown = [n for n in names if n not in words.entries]
        if unknown:
            sys.exit("Not in the word list: " + ", ".join(unknown))
        refused = [n for n in names if prompt_for(prompts, n).strip().lower() == "none"]
        if refused:
            sys.exit("These are \"none\" (never a picture): " + ", ".join(refused))
        run(words, prompts, list(dict.fromkeys(names)), True, 0)


if __name__ == "__main__":
    main()
