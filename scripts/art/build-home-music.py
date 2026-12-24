"""Builds public/assets/audio/home-music.mp3 from assets/source/audio/desert-run.wav.

Layout: [last 0.5 s of loop][32 s loop][first 0.5 s of loop][silence 0.5 s][ending]
The pads make the loop survive MP3 encoder/decoder delay: any shifted 32 s window is periodic.
Needs numpy, scipy and ffmpeg. Run from anywhere: python scripts/art/build-home-music.py
"""
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/audio/desert-run.wav"
OUTPUT = ROOT / "public/assets/audio/home-music.mp3"

RATE = 48_000
BEAT = 32_000  # 90 BPM
BAR = 4 * BEAT
FADE = 960  # 20 ms crossfade, placed just before each bar line so downbeats stay intact
PAD = RATE // 2
ENDING_SECONDS = 4.0

# Bars of the recording (0 and 1: riff on E, 2: turnaround back to E), as three 4-bar phrases.
ARRANGEMENT = [0, 1, 0, 2, 0, 0, 1, 2, 0, 1, 1, 2]
LOOP = len(ARRANGEMENT) * BAR


def build_loop(source):
    loop = np.zeros((LOOP, 2))
    ramp = np.sin(np.linspace(0, np.pi / 2, FADE)) ** 2  # complementary: adjacent bars rebuild exactly
    for slot, bar in enumerate(ARRANGEMENT):
        start = bar * BAR
        # Nothing precedes the first sample, so bar 0 gets a mirrored lead-in.
        lead = source[start - FADE:start] if start else source[FADE:0:-1]
        segment = np.concatenate([lead, source[start:start + BAR]])
        segment[:FADE] *= ramp[:, None]
        segment[-FADE:] *= ramp[::-1, None]
        np.add.at(loop, (np.arange(len(segment)) + slot * BAR - FADE) % LOOP, segment)
    return loop


def add_variation(loop):
    """Own synthesis on the later phrases: a soft shaker and, in the last one, low E and B plucks."""
    rng = np.random.default_rng(1)
    noise_filter = butter(2, [5000, 11000], "bandpass", fs=RATE, output="sos")
    length = RATE // 12
    envelope = np.minimum(np.arange(length) / 240, 1) * np.exp(-np.arange(length) / 900)
    for step in range(4 * 16, len(ARRANGEMENT) * 16):  # sixteenth notes from phrase two on
        hit = sosfilt(noise_filter, rng.standard_normal(length)) * envelope
        level = 0.022 if step % 4 == 2 else 0.011
        at = step * BEAT // 4
        loop[at:at + length] += (hit * level)[: LOOP - at, None]

    t = np.arange(BEAT) / RATE
    for bar in range(8, 11):
        for beat, hz in ((1.5, 123.47), (3.5, 82.41)):
            tone = sum(np.sin(2 * np.pi * hz * n * t) * np.exp(-t * (5 + 3 * n)) / n for n in range(1, 6))
            tone *= np.minimum(t / 0.004, 1) * np.minimum((t[-1] - t) / 0.02, 1)
            at = int((bar * 4 + beat) * BEAT)
            loop[at:at + BEAT] += tone[:, None] * 0.07


def build_ending(source):
    """The recording's own final hit (8 s, start of bar four) and ring-out."""
    hit = 3 * BAR
    ending = source[hit - FADE:hit + int(ENDING_SECONDS * RATE)].copy()
    ending[:FADE] *= (np.sin(np.linspace(0, np.pi / 2, FADE)) ** 2)[:, None]
    tail = int(1.5 * RATE)
    ending[-tail:] *= (np.cos(np.linspace(0, np.pi / 2, tail)) ** 2)[:, None]
    return ending


def main():
    rate, data = wavfile.read(SOURCE)
    assert rate == RATE and data.dtype == np.int16
    source = data / 32768.0
    loop = build_loop(source)
    add_variation(loop)
    ending = build_ending(source)
    audio = np.concatenate([loop[-PAD:], loop, loop[:PAD], np.zeros((PAD, 2)), ending])
    assert np.abs(audio).max() < 1
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / "home-music.wav"
        wavfile.write(wav, RATE, np.round(audio * 32767).astype(np.int16))
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "2", str(OUTPUT)],
            check=True,
        )
    print(f"loop {PAD / RATE}-{(PAD + LOOP) / RATE}s, ending at {(3 * PAD + LOOP) / RATE}s "
          f"(hit {FADE / RATE}s later), {OUTPUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
