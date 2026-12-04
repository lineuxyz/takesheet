"""Speak the reel's narration with a local Kokoro model and lay each line at its scripted time.

Usage, from docs/showcase/reel:
    python voice/make_narration.py

Reads   data/narration.<language>.json
Writes  public/voice/vesper.<language>.wav   24 kHz, mono, 16-bit, 12 s
        voice/narration-report.json          timings, levels and the SHA-256 of each file

Environment: Python 3.12 with mlx-audio 0.6.9, misaki[en] and soundfile. The model weights must
already be on the machine. This script never downloads them: it turns the hub client offline
before anything is imported, and stops if the weights are missing. Nothing is sent anywhere.

Every line is spoken at the same speed. A line that runs past the end of its segment, or leaves
less than MIN_GAP_S before the next one, is an error: the fix is to retime the script, never to
speed one line up.

Each track is then brought to the same loudness (TARGET_LUFS) under a peak ceiling. The voices
differ in how far their peaks stand above their loudness, so reaching the target takes a limiter:
the report says how many decibels it took off the loudest syllables of each language.
"""
import hashlib
import json
import os
import platform
import sys
from importlib.metadata import version
from pathlib import Path

os.environ.setdefault("HF_HUB_OFFLINE", "1")

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from mlx_audio.tts.utils import load_model  # noqa: E402
from scipy.ndimage import minimum_filter1d, uniform_filter1d  # noqa: E402
from scipy.signal import lfilter, resample_poly  # noqa: E402

MODEL_ID = "mlx-community/Kokoro-82M-bf16"
MODEL_LICENSE = "Apache-2.0"
VOICES = {
    "en": {"lang_code": "b", "voice": "bf_emma"},
    "pt-BR": {"lang_code": "p", "voice": "pf_dora"},
    "es": {"lang_code": "e", "voice": "ef_dora"},
}
SPEED = 1.0
TOTAL_S = 12.0
MIN_GAP_S = 0.2            # silence kept between the end of one line and the start of the next
SILENCE_FLOOR = 0.01       # samples under this level at the ends of a line are trimmed
EDGE_PAD_S = 0.03
FADE_S = 0.005
PAUSE_MIN_S = 0.12         # a quiet stretch this long inside a line is reported as a pause
TARGET_LUFS = -14.0        # the loudness target in references/export.md, a takesheet default
PEAK_CEILING_DB = -2.0     # sample peak; leaves room for resampling and AAC under -1 dB true peak
LIMITER_WINDOW_S = 0.04
GAIN_PASSES = 20           # the limiter takes back part of each gain step, so the gain is found in passes
LUFS_CLOSE_ENOUGH = 0.05
BLOCK_S, HOP_S = 0.4, 0.1  # BS.1770 gating blocks


def k_weighting(rate):
    """The two filters of ITU-R BS.1770 for this sample rate, as (b, a) pairs."""
    k = np.tan(np.pi * 1681.974450955533 / rate)
    vh = 10 ** (3.999843853973347 / 20)
    vb = vh ** 0.4996667741545416
    q = 0.7071752369554196
    a0 = 1 + k / q + k * k
    shelf = ([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0])
    k = np.tan(np.pi * 38.13547087602444 / rate)
    q = 0.5003270373238773
    a0 = 1 + k / q + k * k
    highpass = ([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0])
    return shelf, highpass


def integrated_lufs(audio, rate):
    """Integrated loudness of a mono signal, with the absolute and relative gates of BS.1770-4."""
    weighted = audio.astype(np.float64)
    for b, a in k_weighting(rate):
        weighted = lfilter(b, a, weighted)
    block, hop = int(BLOCK_S * rate), int(HOP_S * rate)
    power = np.array([np.mean(weighted[i:i + block] ** 2) for i in range(0, weighted.size - block + 1, hop)])
    loudness = -0.691 + 10 * np.log10(np.maximum(power, 1e-12))
    kept = power[loudness > -70]
    if kept.size == 0:
        raise SystemExit("the track is silent")
    relative = -0.691 + 10 * np.log10(kept.mean()) - 10
    return float(-0.691 + 10 * np.log10(power[(loudness > -70) & (loudness > relative)].mean()))


def db(value):
    return float(20 * np.log10(max(value, 1e-9)))


def true_peak_db(audio):
    """Peak of the signal resampled four times over, which is how true peak is estimated."""
    return db(float(np.max(np.abs(resample_poly(audio.astype(np.float64), 4, 1)))))


def limit(audio, ceiling, rate):
    """Hold every sample under `ceiling` with a gain curve smoothed over LIMITER_WINDOW_S."""
    need = 1.0 / np.maximum(np.abs(audio) / ceiling, 1.0)
    window = int(LIMITER_WINDOW_S * rate) | 1
    gain = uniform_filter1d(minimum_filter1d(need, size=window, mode="nearest"), size=window, mode="nearest")
    return audio * gain, gain


def to_target(track, rate):
    """Bring the track to TARGET_LUFS under PEAK_CEILING_DB. Returns the audio and what was done."""
    ceiling = 10 ** (PEAK_CEILING_DB / 20)
    source = track.astype(np.float64)
    gain_db = TARGET_LUFS - integrated_lufs(source, rate)
    out, curve = limit(source * 10 ** (gain_db / 20), ceiling, rate)
    for _ in range(GAIN_PASSES):
        short_by = TARGET_LUFS - integrated_lufs(out, rate)
        if abs(short_by) < LUFS_CLOSE_ENOUGH:
            break
        gain_db += short_by
        out, curve = limit(source * 10 ** (gain_db / 20), ceiling, rate)
    levels = {
        "integrated_lufs": round(integrated_lufs(out, rate), 2),
        "sample_peak_db": round(db(float(np.max(np.abs(out)))), 2),
        "true_peak_db": round(true_peak_db(out), 2),
        "gain_db": round(gain_db, 2),
        "limiter_max_reduction_db": round(-db(float(curve.min())), 2),
        "limiter_active_share": round(float(np.mean(curve < 0.999)), 4),
    }
    return out.astype(np.float32), levels


def trim(audio, rate):
    """Cut the silence at both ends of a spoken line and fade the edges."""
    loud = np.flatnonzero(np.abs(audio) > SILENCE_FLOOR)
    if loud.size == 0:
        raise SystemExit("a line came out silent")
    pad = int(EDGE_PAD_S * rate)
    line = audio[max(loud[0] - pad, 0): loud[-1] + pad].copy()
    fade = int(FADE_S * rate)
    ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
    line[:fade] *= ramp
    line[-fade:] *= ramp[::-1]
    return line


def pauses(line, rate, start_s):
    """Quiet stretches inside a line, as [from, to] in seconds on the timeline."""
    loud = np.flatnonzero(np.abs(line) > SILENCE_FLOOR)
    gaps = np.flatnonzero(np.diff(loud) > PAUSE_MIN_S * rate)
    return [[round(start_s + loud[i] / rate, 2), round(start_s + loud[i + 1] / rate, 2)] for i in gaps]


def speak(model, text, cfg):
    parts = [np.asarray(r.audio, dtype=np.float32).reshape(-1) for r in model.generate(text=text, voice=cfg["voice"], speed=SPEED, lang_code=cfg["lang_code"])]
    return np.concatenate(parts)


def place(model, cfg, segments, rate):
    """Speak each segment and lay it at its start. Returns the track and one row per segment."""
    track = np.zeros(int(TOTAL_S * rate), dtype=np.float32)
    rows = []
    for index, seg in enumerate(segments):
        line = trim(speak(model, seg["text"], cfg), rate)
        spoken = line.size / rate
        next_start = segments[index + 1]["start_s"] if index + 1 < len(segments) else TOTAL_S + MIN_GAP_S
        limit_s = min(seg["end_s"], next_start - MIN_GAP_S)
        start = int(round(seg["start_s"] * rate))
        if seg["start_s"] + spoken > limit_s:
            raise SystemExit(f'{seg["id"]} is spoken in {spoken:.2f} s and must end by {limit_s:.2f} s. Retime the script.')
        track[start:start + line.size] += line
        rows.append({
            "id": seg["id"], "text": seg["text"], "start_s": seg["start_s"], "end_s": seg["end_s"],
            "spoken_s": round(spoken, 3), "spoken_end_s": round(seg["start_s"] + spoken, 3),
            "silence_after_s": round(min(next_start, TOTAL_S) - seg["start_s"] - spoken, 3),
            "pauses": pauses(line, rate, seg["start_s"]),
        })
    return track, rows


def render_language(model, lang, cfg, reel, rate):
    script = json.loads((reel / "data" / f"narration.{lang}.json").read_text(encoding="utf-8"))
    track, rows = place(model, cfg, script["segments"], rate)
    audio, levels = to_target(track, rate)
    path = reel / "public" / "voice" / f"vesper.{lang}.wav"
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(path, audio, rate, subtype="PCM_16")
    print(lang, levels, [(r["id"], r["spoken_s"], r["spoken_end_s"]) for r in rows])
    return {
        **cfg, "file": f"public/voice/{path.name}", "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "bytes": path.stat().st_size, "levels": levels, "segments": rows,
    }


def main(reel):
    model = load_model(MODEL_ID)
    rate = int(model.config.sample_rate)
    report = {
        "generated_by": "docs/showcase/reel/voice/make_narration.py",
        "model": MODEL_ID, "model_license": MODEL_LICENSE, "runs": "on this machine; nothing was sent to a service",
        "environment": {"python": platform.python_version(), "mlx-audio": version("mlx-audio"), "misaki": version("misaki"), "soundfile": version("soundfile")},
        "sample_rate": rate, "channels": 1, "total_s": TOTAL_S, "speed": SPEED,
        "target_lufs": TARGET_LUFS, "peak_ceiling_db": PEAK_CEILING_DB, "min_gap_s": MIN_GAP_S,
        "levels_measured_by": "this script (ITU-R BS.1770 gating, true peak at four times the sample rate)",
        "languages": {lang: render_language(model, lang, cfg, reel, rate) for lang, cfg in VOICES.items()},
    }
    (reel / "voice" / "narration-report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent)
