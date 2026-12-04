"""Speak the narration of a photoreal film and write a quiet synthesised bed to sit under it.

Usage, from docs/showcase/reel:
    python voice/make_film_narration.py                                         the ring's film
    python voice/make_film_narration.py ../films/<name>/narration.<lang>.json <name>

Reads   ../ultra-realistic/narration.en.json, or the script given
Writes  public/voice/<name>.<lang>.wav       24 kHz, mono, 16-bit, 15 s, narration at -14 LUFS
        public/voice/vesper-film.bed.wav     24 kHz, mono, 16-bit, 15 s, a soft chord made of sines,
                                             shared by every film and written only if missing
        voice/film-narration-report[.<name>].json   timings, levels and the SHA-256 of each file

The language comes from the script. <name> defaults to vesper-film.

Same local model, voice, speed and loudness rules as make_narration.py, whose functions are used
here unchanged. The bed is arithmetic, not a recording and not a model: a handful of sine waves
with slow swells, so there is no music licence to clear.
"""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_narration as mn  # noqa: E402

TOTAL_S = 15.0
LANG = "en"
BED_PEAK_DB = -27.0
BED_FADE_IN_S, BED_FADE_OUT_S = 2.0, 2.5
# A major chord, low and open: (frequency in Hz, level). Each note is doubled a few cents apart.
BED_NOTES = [(110.0, 0.50), (164.81, 0.34), (220.0, 0.30), (277.18, 0.10), (329.63, 0.16)]
BED_DETUNE = 1.003
BED_SWELL_HZ = 0.11


def bed(rate):
    t = np.arange(int(TOTAL_S * rate)) / rate
    wave = np.zeros_like(t)
    for index, (freq, level) in enumerate(BED_NOTES):
        swell = 1.0 + 0.25 * np.sin(2 * np.pi * BED_SWELL_HZ * (1 + 0.17 * index) * t + index)
        wave += level * swell * (np.sin(2 * np.pi * freq * t) + np.sin(2 * np.pi * freq * BED_DETUNE * t + 1.3))
    envelope = np.minimum(1.0, t / BED_FADE_IN_S) * np.minimum(1.0, (TOTAL_S - t) / BED_FADE_OUT_S)
    wave *= envelope
    return (wave / np.max(np.abs(wave)) * 10 ** (BED_PEAK_DB / 20)).astype(np.float32)


def describe(path):
    return {"file": f"public/voice/{path.name}", "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "bytes": path.stat().st_size}


def main(reel, script_path=None, name="vesper-film"):
    """Without arguments: the Vésper film. With a script and a name: another film, same rules."""
    mn.TOTAL_S = TOTAL_S
    source = Path(script_path) if script_path else reel.parent / "ultra-realistic" / "narration.en.json"
    script = json.loads(source.read_text(encoding="utf-8"))
    lang = script["language"]
    model = mn.load_model(mn.MODEL_ID)
    rate = int(model.config.sample_rate)
    cfg = mn.VOICES[lang]
    track, rows = mn.place(model, cfg, script["segments"], rate)
    audio, levels = mn.to_target(track, rate)
    out = reel / "public" / "voice"
    out.mkdir(parents=True, exist_ok=True)
    voice_path, bed_path = out / f"{name}.{lang}.wav", out / "vesper-film.bed.wav"
    sf.write(voice_path, audio, rate, subtype="PCM_16")
    if not bed_path.exists():
        sf.write(bed_path, bed(rate), rate, subtype="PCM_16")
    report_name = "film-narration-report.json" if name == "vesper-film" else f"film-narration-report.{name}.json"
    report = {
        "generated_by": "docs/showcase/reel/voice/make_film_narration.py",
        "model": mn.MODEL_ID, "model_license": mn.MODEL_LICENSE, "runs": "on this machine; nothing was sent to a service",
        "sample_rate": rate, "channels": 1, "total_s": TOTAL_S, "speed": mn.SPEED, "target_lufs": mn.TARGET_LUFS,
        "narration": {**cfg, **describe(voice_path), "levels": levels, "segments": rows},
        "bed": {**describe(bed_path), "made_of": "sine waves written by this script", "peak_db": BED_PEAK_DB, "notes_hz": [n for n, _ in BED_NOTES]},
    }
    (reel / "voice" / report_name).write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(name, levels, [(r["id"], r["spoken_s"], r["spoken_end_s"]) for r in rows])


if __name__ == "__main__":
    # python voice/make_film_narration.py [<narration.json> <name>]
    main(Path(__file__).resolve().parent.parent, *sys.argv[1:3])
