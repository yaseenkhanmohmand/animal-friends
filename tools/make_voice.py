#!/usr/bin/env python3
"""Generate the app's voice-over clips with Kokoro-82M (Apache-2.0 TTS).

Reads assets/audio/phrases.json ({"key": "Text to speak"}) and writes one clip
per key to assets/audio/voice/<key>.mp3 (mono, 24 kHz, ~64 kbps, silence
trimmed to ~50-80 ms each side, loudness levelled across clips). js/audio.js plays
that file when it exists and falls back to the browser voice otherwise.

Re-runs are incremental: assets/audio/voice/_index.json records, per key, a hash
of the text actually spoken (after the overrides below), the voice, the speed
and the processing version. A clip is only regenerated when one of those
changed, the mp3 is missing or empty, or --force is given. Clips whose key has
left the manifest are reported (pass --prune to delete them).

Requirements: Python with `kokoro` (>=0.9), `soundfile` and `numpy`, the
hexgrad/Kokoro-82M weights (downloaded/cached by Hugging Face on first use),
and ffmpeg on PATH (or at /opt/homebrew/bin/ffmpeg).

Usage (from the repo root; any Python env that has kokoro installed works):
    PY="/path/to/venv/bin/python"   # any Python with kokoro installed
    "$PY" tools/make_voice.py                    # new / changed phrases only
    "$PY" tools/make_voice.py --only lion,found_trex
    "$PY" tools/make_voice.py --force            # regenerate everything
    "$PY" tools/make_voice.py --voice af_bella --speed 0.9
    "$PY" tools/make_voice.py --dry-run          # show what would be (re)made
    "$PY" tools/make_voice.py --phonemes         # print phonemes, no audio
    "$PY" tools/make_voice.py --out-dir /tmp/x --only lion   # test elsewhere

Adding a game: add its lines to phrases.json and run the script. Check the
`--phonemes` output for new words. If a word is mis-read, add it to
WORD_PHONEMES (applies everywhere) or the key to PRONUNCIATION_OVERRIDES.

Spoken-text syntax (overrides only; the manifest stays plain text):
  [word](/phonemes/)   Kokoro/misaki inline phonemes for that word.
  " | "                Synthesise the parts separately and join them with a
                       short pause (used for syllable-chunked dinosaur names).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "assets" / "audio" / "phrases.json"
OUT_DIR = ROOT / "assets" / "audio" / "voice"
INDEX_NAME = "_index.json"

DEFAULT_VOICE = "af_heart"
DEFAULT_SPEED = 0.85
SAMPLE_RATE = 24000
BITRATE = "64k"
# Bump when the audio processing changes so every clip is regenerated.
PROCESS_VERSION = 2

EDGE_MS = 50            # silence kept before and after speech
CHUNK_PAUSE_MS = 180    # pause between " | " parts
TRIM_DB = -42           # frames this far below the clip peak count as silence
TARGET_RMS_DB = -19.0   # loudness of the speech frames
PEAK_CEIL_DB = -1.0     # never let a peak exceed this
LONG_CLIP_S = 6.0

# Whole-word phoneme fixes applied to every phrase (case-insensitive match on
# the word, punctuation kept). Phonemes use misaki's US set (see --phonemes).
WORD_PHONEMES: dict[str, str] = {
    # misaki spells this out as letters ("G R R R").
    "grrr": "ɡɹˈɹɹ",
    # Common ways to write a growl/roar in future phrases.
    "grr": "ɡɹˈɹɹ",
    "rawr": "ɹˈɑɹ",
    "hmm": "hˈmmm",
    # misaki gives "mm" with no stress, which comes out clipped.
    "mmm": "mˈmmm",
    # Match the manifest's chunking "Spi-no-saur-us" (SPY-no-SAWR-us, a
    # standard pronunciation) everywhere, instead of misaki's "spin-o".
    "spinosaurus": "spˌInəsˈɔɹəs",
}

# Per-key spoken text that replaces the manifest text. Keep the words the same
# as the manifest; only change how they are said.
CHUNK = " | "
PRONUNCIATION_OVERRIDES: dict[str, str] = {
    # Syllable-chunked names: each syllable said on its own with a short pause,
    # instead of being run together (and mis-read: "saur" as "sour",
    # "i" as "eye").
    "found_trex": "[T](/tˈi/). | [Rex](/ɹˈɛks/). | T-rex has tiny arms!",
    "found_triceratops": CHUNK.join(["[Tri](/tɹˈI/)", "[cer](/sˈɛɹ/)", "[a](/ə/)", "[tops](/tˈɑps/)",
                                     "Triceratops has three horns!"]),
    "found_stegosaurus": CHUNK.join(["[Steg](/stˈɛɡ/)", "[o](/ˈO/)", "[saur](/sˈɔɹ/)", "[us](/ˈʌs/)",
                                     "Stegosaurus has plates on its back!"]),
    "found_brachiosaurus": CHUNK.join(["[Brach](/bɹˈæk/)", "[i](/ˈi/)", "[o](/ˈO/)", "[saur](/sˈɔɹ/)",
                                       "[us](/ˈʌs/)", "Brachiosaurus has a very long neck!"]),
    "found_velociraptor": CHUNK.join(["[Ve](/vˈə/)", "[loc](/lˈɑs/)", "[i](/ˈɪ/)", "[rap](/ɹˈæp/)",
                                      "[tor](/tˈɔɹ/)", "Velociraptor runs very fast!"]),
    "found_ankylosaurus": CHUNK.join(["[An](/ˈæŋ/)", "[ky](/kˈɪ/)", "[lo](/lˈO/)", "[saur](/sˈɔɹ/)",
                                      "[us](/ˈʌs/)", "Ankylosaurus has a club tail!"]),
    "found_spinosaurus": CHUNK.join(["[Spi](/spˈI/)", "[no](/nˈO/)", "[saur](/sˈɔɹ/)", "[us](/ˈʌs/)",
                                     "Spinosaurus has a sail on its back!"]),
    "found_pteranodon": CHUNK.join(["[Pter](/tˈɛɹ/)", "[an](/ˈæn/)", "[o](/ə/)", "[don](/dˈɑn/)",
                                    "Pteranodon can fly!"]),
}


# --------------------------------------------------------------------------

def find_ffmpeg() -> str:
    for c in (shutil.which("ffmpeg"), "/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"):
        if c and Path(c).exists():
            return c
    sys.exit("ffmpeg not found; install it (brew install ffmpeg).")


def apply_word_phonemes(text: str) -> str:
    if not WORD_PHONEMES:
        return text
    pat = re.compile(r"(?<![\[\w])(" + "|".join(map(re.escape, WORD_PHONEMES)) + r")(['’]s)?(?![\w\]])", re.I)

    def sub(m):
        ph = WORD_PHONEMES[m.group(1).lower()]
        if m.group(2):  # possessive: "spinosaurus's" -> ...ᵻz, "cat's" -> ...s, else ...z
            last = ph.rstrip("ˈˌ")[-1:]
            ph += "ᵻz" if last in "szʃʒʧʤ" else "s" if last in "ptkfθ" else "z"
        return f"[{m.group(0)}](/{ph}/)"

    return pat.sub(sub, text)


def spoken_text(key: str, text: str) -> str:
    return apply_word_phonemes(PRONUNCIATION_OVERRIDES.get(key, text))


def text_hash(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()[:16]


def load_index(path: Path) -> dict:
    try:
        data = json.loads(path.read_text("utf-8"))
        return data.get("clips", {}) if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_index(path: Path, clips: dict) -> None:
    data = {"_note": "Written by tools/make_voice.py; do not edit by hand.",
            "clips": dict(sorted(clips.items()))}
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", "utf-8")
    os.replace(tmp, path)


def synth(pipeline, spoken: str, voice: str, speed: float):
    import numpy as np

    parts = [p.strip() for p in spoken.split(CHUNK) if p.strip()]
    gap = np.zeros(int(SAMPLE_RATE * CHUNK_PAUSE_MS / 1000), dtype=np.float32)
    out = []
    for i, part in enumerate(parts):
        pieces = []
        for result in pipeline(part, voice=voice, speed=speed, split_pattern=r"\n+"):
            audio = result.audio
            if audio is not None:
                pieces.append(audio.numpy() if hasattr(audio, "numpy") else np.asarray(audio))
        if not pieces:
            raise RuntimeError(f"no audio for {part!r}")
        seg = trim(np.concatenate(pieces).astype(np.float32), keep_ms=0 if len(parts) > 1 else EDGE_MS)
        if i:
            out.append(gap)
        out.append(seg)
    audio = np.concatenate(out)
    if len(parts) > 1:
        audio = pad(audio)
    return level(audio)


def frame_db(audio, frame: int):
    import numpy as np

    n = max(1, len(audio) // frame)
    f = audio[: n * frame].reshape(n, frame) if len(audio) >= frame else audio.reshape(1, -1)
    rms = np.sqrt(np.mean(f.astype(np.float64) ** 2, axis=1) + 1e-12)
    return 20 * np.log10(rms)


def trim(audio, keep_ms: int = EDGE_MS):
    import numpy as np

    frame = int(SAMPLE_RATE * 0.005)  # 5 ms frames
    db = frame_db(audio, frame)
    loud = np.where(db > db.max() + TRIM_DB)[0]
    if not len(loud):
        return audio
    start = max(0, loud[0] * frame - frame)          # one frame of lead-in
    end = min(len(audio), (loud[-1] + 2) * frame)    # and of tail
    a = audio[start:end].copy()
    fade = min(len(a) // 4, int(SAMPLE_RATE * 0.004))
    if fade > 1:
        ramp = np.linspace(0, 1, fade, dtype=np.float32)
        a[:fade] *= ramp
        a[-fade:] *= ramp[::-1]
    return pad(a, keep_ms)


def pad(audio, ms: int = EDGE_MS):
    import numpy as np

    z = np.zeros(int(SAMPLE_RATE * ms / 1000), dtype=np.float32)
    return np.concatenate([z, audio, z])


def level(audio):
    """Scale so the speech frames sit at TARGET_RMS_DB, peaks capped at PEAK_CEIL_DB."""
    import numpy as np

    db = frame_db(audio, int(SAMPLE_RATE * 0.02))
    active = db[db > db.max() - 30]
    speech_db = 10 * np.log10(np.mean(10 ** (active / 10))) if len(active) else db.max()
    peak = float(np.max(np.abs(audio))) or 1.0
    # Let brief peaks go up to 6 dB over the ceiling; the soft limiter below
    # rounds them off, so a single plosive does not make the whole clip quiet.
    gain_db = min(TARGET_RMS_DB - speech_db, PEAK_CEIL_DB + 6 - 20 * np.log10(peak))
    y = audio * (10 ** (gain_db / 20))
    ceil = 10 ** (PEAK_CEIL_DB / 20)
    knee = ceil * 0.6
    mag = np.abs(y)
    over = mag > knee
    mag[over] = knee + (ceil - knee) * np.tanh((mag[over] - knee) / (ceil - knee))
    return (np.sign(y) * mag).astype(np.float32)


def encode(ffmpeg: str, audio, dest: Path) -> None:
    import soundfile as sf

    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        wav = Path(td) / "clip.wav"
        sf.write(wav, audio, SAMPLE_RATE, subtype="FLOAT")
        tmp = Path(td) / "clip.mp3"
        subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(wav), "-ac", "1", "-ar", str(SAMPLE_RATE),
                        "-c:a", "libmp3lame", "-b:a", BITRATE, "-map_metadata", "-1", str(tmp)], check=True)
        shutil.move(str(tmp), dest)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--voice", default=DEFAULT_VOICE, help=f"Kokoro voice (default {DEFAULT_VOICE})")
    ap.add_argument("--speed", type=float, default=DEFAULT_SPEED, help=f"speech speed (default {DEFAULT_SPEED})")
    ap.add_argument("--only", help="comma-separated keys to (re)generate")
    ap.add_argument("--force", action="store_true", help="regenerate even if unchanged")
    ap.add_argument("--manifest", type=Path, default=MANIFEST)
    ap.add_argument("--out-dir", type=Path, default=OUT_DIR, help="where clips go (default assets/audio/voice)")
    ap.add_argument("--dry-run", action="store_true", help="list what would be generated")
    ap.add_argument("--phonemes", action="store_true", help="print the phonemes Kokoro will use; no audio")
    ap.add_argument("--prune", action="store_true", help="delete clips whose key is no longer in the manifest")
    args = ap.parse_args()

    try:
        phrases = json.loads(args.manifest.read_text("utf-8"))
    except (OSError, ValueError) as e:
        sys.exit(f"Cannot read {args.manifest}: {e}")
    if not isinstance(phrases, dict):
        sys.exit("Manifest must be a flat {key: text} object.")
    bad = [k for k, v in phrases.items() if not isinstance(v, str) or not v.strip()
           or not re.fullmatch(r"[A-Za-z0-9_-]+", k)]
    for k in bad:
        print(f"skip {k!r}: invalid key or empty text", file=sys.stderr)
    phrases = {k: v for k, v in phrases.items() if k not in bad}

    keys = list(phrases)
    if args.only:
        wanted = [k.strip() for k in args.only.split(",") if k.strip()]
        missing = [k for k in wanted if k not in phrases]
        if missing:
            sys.exit(f"Not in manifest: {', '.join(missing)}")
        keys = wanted

    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    index_path = out_dir / INDEX_NAME
    index = load_index(index_path)

    def entry(k):
        s = spoken_text(k, phrases[k])
        return {"hash": text_hash(s), "voice": args.voice, "speed": args.speed, "v": PROCESS_VERSION}

    todo = []
    for k in keys:
        mp3 = out_dir / f"{k}.mp3"
        old = index.get(k, {})
        old_cmp = {f: old.get(f) for f in ("hash", "voice", "speed", "v")}
        if args.force or not mp3.exists() or mp3.stat().st_size == 0 or old_cmp != entry(k):
            todo.append(k)

    stale = sorted(p.stem for p in out_dir.glob("*.mp3") if p.stem not in phrases)
    if stale:
        if args.prune and not args.dry_run:
            for k in stale:
                (out_dir / f"{k}.mp3").unlink()
                index.pop(k, None)
            print(f"Pruned {len(stale)} clips no longer in the manifest: {', '.join(stale)}")
        else:
            print(f"Clips not in the manifest (use --prune to delete): {', '.join(stale)}")

    if args.dry_run:
        print(f"{len(todo)} of {len(keys)} clips would be generated:")
        for k in todo:
            print(f"  {k}: {spoken_text(k, phrases[k])}")
        return 0

    import warnings
    warnings.filterwarnings("ignore")
    os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
    from kokoro import KPipeline

    if args.phonemes:
        g2p = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M", model=False)
        for k in keys:
            s = spoken_text(k, phrases[k])
            ph = " | ".join(r.phonemes for part in s.split(CHUNK) for r in g2p(part))
            print(f"{k:24} {ph}")
        return 0

    if not todo:
        print(f"All {len(keys)} clips are up to date.")
        if args.prune and stale:
            save_index(index_path, index)
        return 0

    ffmpeg = find_ffmpeg()
    pipeline = KPipeline(lang_code=args.voice[0], repo_id="hexgrad/Kokoro-82M")
    failed = []
    for n, k in enumerate(todo, 1):
        s = spoken_text(k, phrases[k])
        try:
            audio = synth(pipeline, s, args.voice, args.speed)
            encode(ffmpeg, audio, out_dir / f"{k}.mp3")
        except Exception as e:  # keep going; report at the end
            failed.append(k)
            print(f"[{n}/{len(todo)}] {k}: FAILED ({e})", file=sys.stderr)
            continue
        dur = len(audio) / SAMPLE_RATE
        index[k] = {**entry(k), "text": phrases[k], "seconds": round(dur, 2)}
        flag = "  (long)" if dur > LONG_CLIP_S else ""
        print(f"[{n}/{len(todo)}] {k}: {dur:.2f}s{flag}")
        if n % 20 == 0:
            save_index(index_path, index)
    save_index(index_path, index)
    print(f"Done: {len(todo) - len(failed)} generated, {len(failed)} failed.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
