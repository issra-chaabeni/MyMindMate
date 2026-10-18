#!/usr/bin/env python3
"""
Generates the bundled MindMate AI soundscapes.

Every file is synthesised here from scratch, so the audio is original and can be
released as CC0 / public domain. No third-party recordings are downloaded and no
copyrighted music is redistributed.

    python3 scripts/generate-audio.py

Output: client/public/audio/*.wav  (16 kHz mono 16-bit PCM, ~20 s seamless loops)

Requires only the Python standard library.
"""
from __future__ import annotations

import math
import os
import random
import struct
import wave

SAMPLE_RATE = 16_000
SECONDS = 20.0
CROSSFADE = 0.6  # seconds crossfaded at the loop point so loops are seamless

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "client", "public", "audio")

Random = random.Random


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def one_pole_lowpass(samples: list[float], cutoff_hz: float) -> list[float]:
    """Simple one-pole IIR low-pass filter."""
    alpha = 1.0 - math.exp(-2.0 * math.pi * cutoff_hz / SAMPLE_RATE)
    out: list[float] = []
    prev = 0.0
    for value in samples:
        prev += alpha * (value - prev)
        out.append(prev)
    return out


def one_pole_highpass(samples: list[float], cutoff_hz: float) -> list[float]:
    alpha = 1.0 - math.exp(-2.0 * math.pi * cutoff_hz / SAMPLE_RATE)
    out: list[float] = []
    prev_in = 0.0
    prev_out = 0.0
    for value in samples:
        prev_out = alpha * (prev_out + value - prev_in)
        prev_in = value
        out.append(prev_out)
    return out


def white_noise(n: int, rng: random.Random) -> list[float]:
    return [rng.uniform(-1.0, 1.0) for _ in range(n)]


def brown_noise(n: int, rng: random.Random, leak: float = 0.995) -> list[float]:
    out: list[float] = []
    value = 0.0
    for _ in range(n):
        value = value * leak + rng.uniform(-1.0, 1.0) * 0.12
        out.append(value)
    return out


def normalise(samples: list[float], peak: float = 0.72) -> list[float]:
    largest = max((abs(value) for value in samples), default=0.0)
    if largest == 0.0:
        return samples
    scale = peak / largest
    return [value * scale for value in samples]


def loopify(samples: list[float], crossfade_seconds: float = CROSSFADE) -> list[float]:
    """
    Makes the tail fade into the head so the file loops without a click.
    Returns exactly SECONDS worth of samples.
    """
    fade = int(crossfade_seconds * SAMPLE_RATE)
    total = int(SECONDS * SAMPLE_RATE)
    if len(samples) < total + fade:
        samples = samples + [0.0] * (total + fade - len(samples))

    tail = samples[total : total + fade]
    out = samples[:total]
    for index in range(fade):
        weight = index / float(fade)
        out[index] = out[index] * weight + tail[index] * (1.0 - weight)
    return out


def add_tone(
    buffer: list[float],
    start: float,
    duration: float,
    frequency: float,
    amplitude: float,
    decay: float = 4.0,
    harmonics: tuple[float, ...] = (1.0, 0.4, 0.18, 0.08),
    detune: float = 0.0,
):
    """Adds a plucked/bell-like note with exponential decay and a few harmonics."""
    begin = int(start * SAMPLE_RATE)
    length = int(duration * SAMPLE_RATE)
    for offset in range(length):
        index = begin + offset
        if index >= len(buffer):
            break
        t = offset / SAMPLE_RATE
        envelope = math.exp(-decay * t / duration) * min(1.0, t / 0.012)
        value = 0.0
        for harmonic_index, weight in enumerate(harmonics, start=1):
            freq = frequency * harmonic_index * (1.0 + detune)
            value += weight * math.sin(2.0 * math.pi * freq * t)
        buffer[index] += value * envelope * amplitude


def add_pad(buffer: list[float], start: float, duration: float, frequency: float, amplitude: float):
    """Slow-attack, slow-release sine pad."""
    begin = int(start * SAMPLE_RATE)
    length = int(duration * SAMPLE_RATE)
    for offset in range(length):
        index = begin + offset
        if index >= len(buffer):
            break
        t = offset / SAMPLE_RATE
        progress = t / duration
        envelope = math.sin(math.pi * min(1.0, max(0.0, progress))) ** 0.8
        value = math.sin(2.0 * math.pi * frequency * t) + 0.5 * math.sin(2.0 * math.pi * frequency * 1.5 * t + 0.7)
        buffer[index] += value * envelope * amplitude


def add_pop(buffer: list[float], start: float, amplitude: float, rng: random.Random):
    """Short crackle transient."""
    begin = int(start * SAMPLE_RATE)
    length = int(0.05 * SAMPLE_RATE)
    for offset in range(length):
        index = begin + offset
        if index >= len(buffer):
            break
        t = offset / SAMPLE_RATE
        envelope = math.exp(-90.0 * t)
        buffer[index] += rng.uniform(-1.0, 1.0) * envelope * amplitude


def add_chirp(buffer: list[float], start: float, base: float, amplitude: float):
    """A short birdsong-like frequency sweep."""
    begin = int(start * SAMPLE_RATE)
    length = int(0.35 * SAMPLE_RATE)
    for offset in range(length):
        index = begin + offset
        if index >= len(buffer):
            break
        t = offset / SAMPLE_RATE
        progress = t / 0.35
        frequency = base * (1.0 + 0.55 * math.sin(progress * math.pi * 2.4))
        envelope = math.sin(math.pi * progress) ** 1.6
        buffer[index] += math.sin(2.0 * math.pi * frequency * t) * envelope * amplitude


def add_drip(buffer: list[float], start: float, amplitude: float, rng: random.Random):
    """A water droplet: fast downward sine sweep."""
    begin = int(start * SAMPLE_RATE)
    length = int(0.08 * SAMPLE_RATE)
    base = rng.uniform(900.0, 1600.0)
    for offset in range(length):
        index = begin + offset
        if index >= len(buffer):
            break
        t = offset / SAMPLE_RATE
        frequency = base * (1.0 - 0.6 * min(1.0, t / 0.08))
        envelope = math.exp(-38.0 * t)
        buffer[index] += math.sin(2.0 * math.pi * frequency * t) * envelope * amplitude


CHORDS = {
    "Fmaj9": [174.61, 220.00, 261.63, 329.63],
    "Cmaj7": [130.81, 164.81, 196.00, 246.94],
    "Am7": [110.00, 130.81, 164.81, 220.00],
    "G6": [98.00, 146.83, 196.00, 246.94],
}


# ---------------------------------------------------------------------------
# Track builders
# ---------------------------------------------------------------------------

def build_lofi() -> list[float]:
    rng = Random(11)
    n = int((SECONDS + CROSSFADE) * SAMPLE_RATE)
    buffer = [0.0] * n

    progression = ["Fmaj9", "Cmaj7", "Am7", "G6"]
    bar = 5.0
    for bar_index in range(int(SECONDS / bar) + 1):
        chord = CHORDS[progression[bar_index % len(progression)]]
        start = bar_index * bar
        for note_index, frequency in enumerate(chord):
            add_pad(buffer, start, bar * 0.95, frequency, 0.16 - note_index * 0.015)
            if note_index % 2 == 0:
                add_tone(buffer, start + 0.1, 2.4, frequency, 0.10, decay=3.0, detune=0.002)

    # Gentle heartbeat pulse.
    for beat in range(int(SECONDS * 1.2)):
        start = beat * (1.0 / 1.2)
        add_tone(buffer, start, 0.28, 58.0, 0.16, decay=7.0, harmonics=(1.0, 0.25))

    # Warm the top end and add a quiet vinyl-style hiss.
    noise = one_pole_lowpass(white_noise(n, rng), 5200.0)
    for index in range(n):
        buffer[index] = buffer[index] * 0.92 + noise[index] * 0.035

    return one_pole_lowpass(buffer, 6000.0)


def build_piano(bright: bool) -> list[float]:
    rng = Random(23 if bright else 29)
    n = int((SECONDS + CROSSFADE) * SAMPLE_RATE)
    buffer = [0.0] * n

    if bright:
        melody = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 493.88]
        step = 1.25
        for index in range(int(SECONDS / step) + 1):
            add_tone(buffer, index * step, 2.6, melody[index % len(melody)], 0.22, decay=3.4)
            if index % 4 == 0:
                add_pad(buffer, index * step, step * 4, melody[index % len(melody)] / 2.0, 0.09)
    else:
        progression = ["Cmaj7", "Am7", "Fmaj9", "G6"]
        bar = 5.0
        for bar_index in range(int(SECONDS / bar) + 1):
            chord = CHORDS[progression[bar_index % len(progression)]]
            start = bar_index * bar
            for offset, frequency in enumerate(chord):
                add_tone(buffer, start + offset * 0.18, 4.2, frequency, 0.17, decay=2.6)

    air = one_pole_lowpass(white_noise(n, rng), 7000.0)
    for index in range(n):
        buffer[index] += air[index] * 0.012

    return buffer


def build_rain(close: bool) -> list[float]:
    rng = Random(41 if close else 43)
    n = int((SECONDS + CROSSFADE) * SAMPLE_RATE)

    hiss = white_noise(n, rng)
    if close:
        body = one_pole_lowpass(hiss, 4200.0)
        body = one_pole_highpass(body, 260.0)
        buffer = [value * 0.34 for value in body]
        for _ in range(int(SECONDS * 14)):
            add_pop(buffer, rng.uniform(0.0, SECONDS), rng.uniform(0.05, 0.14), rng)
        for _ in range(int(SECONDS * 3)):
            add_drip(buffer, rng.uniform(0.0, SECONDS), rng.uniform(0.05, 0.11), rng)
    else:
        body = one_pole_lowpass(hiss, 900.0)
        buffer = [value * 0.85 for value in body]
        swell = one_pole_lowpass(white_noise(n, rng), 0.25)
        for index in range(n):
            buffer[index] *= 0.75 + 0.5 * abs(swell[index]) * 4.0

    return buffer


def build_forest() -> list[float]:
    rng = Random(53)
    n = int((SECONDS + CROSSFADE) * SAMPLE_RATE)

    bed = one_pole_lowpass(white_noise(n, rng), 1400.0)
    buffer = [value * 0.16 for value in bed]

    for _ in range(int(SECONDS * 1.6)):
        add_chirp(buffer, rng.uniform(0.0, SECONDS), rng.uniform(1900.0, 3600.0), rng.uniform(0.05, 0.14))
    for _ in range(int(SECONDS * 8)):
        add_pop(buffer, rng.uniform(0.0, SECONDS), rng.uniform(0.01, 0.04), rng)

    return buffer


def build_ocean() -> list[float]:
    rng = Random(67)
    n = int((SECONDS + CROSSFADE) * SAMPLE_RATE)

    base = one_pole_lowpass(white_noise(n, rng), 2200.0)
    # Two slow swell oscillators at different rates keep the loop interesting.
    buffer = []
    for index in range(n):
        t = index / SAMPLE_RATE
        swell = 0.5 + 0.5 * math.sin(2.0 * math.pi * t / 7.0)
        swell *= 0.7 + 0.3 * math.sin(2.0 * math.pi * t / 3.3 + 1.1)
        buffer.append(base[index] * (0.12 + 0.55 * swell))

    return one_pole_lowpass(buffer, 3500.0)


def build_fireplace() -> list[float]:
    rng = Random(71)
    n = int((SECONDS + CROSSFADE) * SAMPLE_RATE)

    buffer = [value * 0.55 for value in one_pole_lowpass(brown_noise(n, rng), 700.0)]
    for _ in range(int(SECONDS * 9)):
        add_pop(buffer, rng.uniform(0.0, SECONDS), rng.uniform(0.08, 0.32), rng)

    return buffer


def build_noise(kind: str) -> list[float]:
    rng = Random(83 if kind == "white" else 89)
    n = int((SECONDS + CROSSFADE) * SAMPLE_RATE)
    if kind == "white":
        return [value * 0.22 for value in one_pole_lowpass(white_noise(n, rng), 7000.0)]
    return [value * 0.85 for value in one_pole_lowpass(brown_noise(n, rng), 2400.0)]


def build_drift() -> list[float]:
    rng = Random(97)
    n = int((SECONDS + CROSSFADE) * SAMPLE_RATE)
    buffer = [0.0] * n

    layers = [65.41, 98.00, 130.81, 196.00, 261.63]
    for index, frequency in enumerate(layers):
        add_pad(buffer, index * 0.9, 12.0, frequency, 0.10)
        add_pad(buffer, 8.0 + index * 0.7, 11.0, frequency * 1.5, 0.045)

    air = one_pole_lowpass(white_noise(n, rng), 900.0)
    for index in range(n):
        buffer[index] += air[index] * 0.05

    return buffer


TRACKS = {
    "lofi-quiet-pages.wav": build_lofi,
    "piano-morning-light.wav": lambda: build_piano(bright=True),
    "piano-study-room.wav": lambda: build_piano(bright=False),
    "rain-on-window.wav": lambda: build_rain(close=True),
    "rain-distant.wav": lambda: build_rain(close=False),
    "forest-birdsong.wav": build_forest,
    "ocean-waves.wav": build_ocean,
    "fireplace-crackle.wav": build_fireplace,
    "white-noise-soft.wav": lambda: build_noise("white"),
    "brown-noise.wav": lambda: build_noise("brown"),
    "instrumental-drift.wav": build_drift,
}


def write_wav(path: str, samples: list[float]) -> None:
    peak = {"white-noise-soft.wav": 0.42, "brown-noise.wav": 0.52, "rain-on-window.wav": 0.62,
            "rain-distant.wav": 0.6, "forest-birdsong.wav": 0.55, "fireplace-crackle.wav": 0.58}.get(path, 0.72)
    data = normalise(samples, peak=peak)
    frames = bytearray()
    for value in data:
        clipped = max(-1.0, min(1.0, value))
        frames += struct.pack("<h", int(clipped * 32767))
    with wave.open(path, "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(SAMPLE_RATE)
        handle.writeframes(bytes(frames))


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"Writing soundscapes to {os.path.normpath(OUT_DIR)}\n")
    total_bytes = 0
    for filename, builder in TRACKS.items():
        path = os.path.join(OUT_DIR, filename)
        samples = loopify(normalise(builder(), peak=1.0))
        write_wav(path, samples)
        size = os.path.getsize(path)
        total_bytes += size
        print(f"  ✓ {filename:<26} {size / 1024:7.1f} KiB")

    print(f"\n{len(TRACKS)} files, {total_bytes / 1024 / 1024:.1f} MiB total.")
    print("Licence: generated by this script, released as CC0 / public domain.\n")


if __name__ == "__main__":
    main()
