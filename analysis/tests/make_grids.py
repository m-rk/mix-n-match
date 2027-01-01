"""Tracks for scoring which grids the player takes, in player/tests/grids.js: make_grids.py OUT SET KIND FIRST LAST

    tight    drums on the beat, in ten styles
    loose    loose, played-sounding beats
    half     fast, with drums at half speed
    bass     fast, with a bass note close behind the kick
    late     fast, and tried with grids 70 ms off the sound
    slow     70 to 95 BPM, where a beat finder may hear double
    offbeat  a bass note halfway between the beats, louder than the kick

SET is build, unseen, fresh or checks. The beat finder's say was worked out on build, and unseen was scored once.
The check for a grid that jumps was worked out on those two, and fresh was scored once.
player/tests/suggest.js scores the suggestions in To check: worked out on unseen, then checks was scored once.
"""
import json
import sys

import numpy as np
import soundfile as sf
from make_endings import STYLES, plan
from make_tracks import SR, broken, track
from make_tracks import STYLES as DRUMS

KINDS = ["tight", "loose", "half", "bass", "late", "slow", "offbeat"]
SEEDS = {"build": 251, "unseen": 252, "fresh": 253, "checks": 254}
HALF = ["half", "half bare", "half roll", "one drop"]
for k in HALF:
    DRUMS["fast " + k] = ((165, 178), k)
DRUMS.update({"fast": ((165, 178), "dnb"), "slow four": ((70, 95), "four"), "slow boom": ((70, 95), "boom"), "slow breaks": ((70, 95), "breaks")})


def notes(r, x, t, first, at, level):
    """A short low note `at` beats after each beat from the drop on, with eight bars in 32 left out."""
    beats, T = np.array(t["beats"]), 60 / t["bpm"]
    n = int(SR * 0.3 * T)
    s = np.arange(n) / SR
    note = np.sin(2 * np.pi * r.uniform(45, 65) * s) * np.minimum(1, s / 0.002) * np.minimum(1, (n / SR - s) / 0.02)
    peak = np.abs(x).max()
    for i in range(first * 4, len(beats)):
        a = int((beats[i] + at * T) * SR)
        if i // 32 % 4 != 3 and a + n < len(x):
            x[a : a + n] += (note * level * peak)[:, None] if x.ndim > 1 else note * level * peak
    return (x * peak / np.abs(x).max()).astype(np.float32)


def make(half, kind, i):
    r = np.random.default_rng([SEEDS[half], KINDS.index(kind), i])
    if kind == "loose":
        while True:
            x, t = track(r, "dnb", ("broken", i))
            if t["drops"]:
                break
        first = next(s["bar"] for s in t["sections"] if abs(s["time"] - t["drops"][0]) < 0.01)
    else:
        _, sections, first, _, _ = plan(r, i)
        style = {"tight": STYLES[(i * 7 + i // 10) % 10], "half": "fast " + HALF[i % 4], "slow": ["slow four", "slow boom", "slow breaks"][i % 3]}.get(kind, "fast")
        x, t = track(r, style, plan=sections)
        if kind == "bass":
            x = notes(r, x, t, first, r.uniform(0.1, 0.16), r.uniform(0.35, 0.7))
        if kind == "offbeat":
            x = notes(r, x, t, first, 0.5, r.uniform(0.7, 1.0))
    return x, dict(t, kind=kind, first=first)


if __name__ == "__main__":
    out, half, kind, a, z = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
    for i in range(a, z):
        x, answers = make(half, kind, i)
        name = f"{out}/{kind}_{half}_{i:02d}"
        sf.write(name + ".mp3", x, SR, format="MP3")
        with open(name + ".json", "w") as f:
            json.dump(answers, f)
