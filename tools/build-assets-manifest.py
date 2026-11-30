#!/usr/bin/env python3
"""
Write site/data/assets.json: the pictures and audio files that actually exist.

The app reads this list so it only asks for files that are there (no 404s);
anything missing falls back to a placeholder picture or the device voice.
Run it after adding pictures or audio:

    python3 tools/build-assets-manifest.py
"""
import hashlib
import json
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"


def real_jpeg(p):
    """A picture counts only if it is at least 1 KB and starts FF D8 (not a 0-byte or broken file)."""
    try:
        return p.stat().st_size >= 1024 and p.open("rb").read(2) == b"\xff\xd8"
    except OSError:
        return False


def names(folder, suffix):
    d = SITE / folder
    if not d.is_dir():
        return []
    return sorted(p.name for p in d.iterdir() if p.suffix.lower() == suffix and p.stat().st_size > 0 and (suffix != ".jpg" or real_jpeg(p)))


def main():
    curriculum = json.loads((SITE / "data" / "curriculum.json").read_text())
    wanted_images = set()
    wanted_words = set()
    for block in ("year_1", "year_2", "year_3_4", "year_5_6"):
        for ch in curriculum.get(block, {}).get("chapters", []):
            for w in ch["words"]:
                if w.get("image"):
                    wanted_images.add(w["image"])
                wanted_words.add(w["word"].lower())

    images = [f for f in names("assets/images", ".jpg") if f in wanted_images]
    words = [f[:-4] for f in names("assets/audio/words", ".mp3") if f[:-4] in wanted_words]
    letters = [f[:-4] for f in names("assets/audio/letters", ".mp3") if len(f) == 5]

    # A short fingerprint of all the audio: the app adds it to each MP3's
    # address (?v=…), so remade recordings reach phones past every cache.
    h = hashlib.sha256()
    for w in words:
        h.update((SITE / "assets/audio/words" / (w + ".mp3")).read_bytes())
    for L in letters:
        h.update((SITE / "assets/audio/letters" / (L + ".mp3")).read_bytes())
    # Story day's sentences (tools/generate-story-audio.py): "<chapter>-<sentence>".
    stories = [f[:-4] for f in names("assets/audio/stories", ".mp3")]
    out = {"images": images, "audioWords": words, "audioLetters": letters, "audioStories": stories,
           "audioVersion": h.hexdigest()[:10] if (words or letters) else ""}
    (SITE / "data" / "assets.json").write_text(json.dumps(out, indent=1) + "\n")
    print(f"assets.json: {len(images)} of {len(wanted_images)} pictures, "
          f"{len(words)} of {len(wanted_words)} word audio, {len(letters)} of 26 letter audio")


if __name__ == "__main__":
    main()
