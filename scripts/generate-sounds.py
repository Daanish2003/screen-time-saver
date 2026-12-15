#!/usr/bin/env python3
"""Synthesizes the three reward sounds (level-up, badge, chime) as short 16-bit mono WAVs.

Pure sine tones with a soft attack and exponential decay, so there is no third-party audio and no
licence to track. Run from the repo root: python3 scripts/generate-sounds.py
"""
import math
import struct
import wave
from pathlib import Path

RATE = 22050
OUT = Path(__file__).resolve().parent.parent / "apps/native/assets/sounds"

# name -> list of (frequency Hz, start s, length s)
SOUNDS = {
    "level-up": [(523.25, 0.00, 0.22), (659.25, 0.12, 0.22), (783.99, 0.24, 0.45)],
    "badge": [(880.00, 0.00, 0.18), (1318.51, 0.10, 0.40)],
    "chime": [(698.46, 0.00, 0.50)],
}


def render(notes):
    total = max(start + length for _, start, length in notes) + 0.05
    samples = [0.0] * int(total * RATE)
    for freq, start, length in notes:
        first = int(start * RATE)
        for i in range(int(length * RATE)):
            t = i / RATE
            attack = min(1.0, t / 0.01)
            decay = math.exp(-5.0 * t / length)
            samples[first + i] += 0.35 * attack * decay * math.sin(2 * math.pi * freq * t)
    return samples


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, notes in SOUNDS.items():
        data = b"".join(
            struct.pack("<h", int(max(-1.0, min(1.0, s)) * 32767)) for s in render(notes)
        )
        with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(data)


if __name__ == "__main__":
    main()
