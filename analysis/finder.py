"""Hears tracks for the player's helper, one after another: finder.py MODEL

Each track comes in on stdin as a line with its number of samples, then that many 16-bit samples: one channel, 44.1 kHz.
Each answer is one line of JSON: the steady beat it heard, as T (seconds between beats), p (when one falls) and slide (seconds the
beat wanders over the track), or {} if it heard none. It isn't told the track's grid, so its answer can't lean towards it.
It keeps nothing, runs at the lowest priority, and stops when its input ends.
"""
import json
import os
import sys

import numpy as np

RATE = 44100


def main():
    os.nice(19)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import hear
    import judge

    model = hear.model(sys.argv[1], 2)
    while line := sys.stdin.buffer.readline():
        size = int(line) * 2
        sound = sys.stdin.buffer.read(size)
        if len(sound) < size:
            break
        try:
            g = judge.fit_grid(hear.hear(np.frombuffer(sound, "<i2") / 32768, RATE, model))
        except (ValueError, IndexError):  # too short or too quiet to say anything about
            g = None
        print(json.dumps({k: float(g[k]) for k in ("T", "p", "slide")} if g else {}), flush=True)


if __name__ == "__main__":
    main()
