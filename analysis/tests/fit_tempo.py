"""Learns weights.json's tempo weights from made-up tracks: fit_tempo.py FILES... (heard .npz with the .json beside each).

Each track asks one question: of its true tempo, half and double, which looks right?
"""
import json
import os
import sys

import numpy as np
from scipy.optimize import minimize

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import judge


def choices(z, truth):
    """Clues for each tempo it could be, the right one first."""
    T = 60 / truth["bpm"]
    p = truth["beats"][0] % T
    tries = [(T, p), (T / 2, p % (T / 2)), (2 * T, p), (2 * T, p + T)]
    return np.array([judge.tempo_clues(z, a, b) for a, b in tries if 60 <= 60 / a <= 200])


def learn(tracks, hold=0.003):
    scale = np.concatenate(tracks).std(0) + 1e-6

    def loss(w):
        total, slope = 0, np.zeros(len(w))
        for a in tracks:
            x = a / scale
            v = x @ w
            p = np.exp(v - v.max())
            p /= p.sum()
            total -= np.log(p[0] + 1e-12)
            slope += p @ x - x[0]
        return total / len(tracks) + hold * w @ w / 2, slope / len(tracks) + hold * w

    w = minimize(loss, np.zeros(len(scale)), jac=True).x
    return dict(scale=scale.round(5).tolist(), weight=w.round(4).tolist())


if __name__ == "__main__":
    tracks = []
    for f in sys.argv[1:]:
        with open(f[:-4] + ".json") as t:
            truth = json.load(t)
        if not truth["drift"]:
            tracks.append(choices(dict(np.load(f)), truth))
    to = os.path.join(HERE, "weights.json")
    with open(to) as f:
        w = json.load(f)
    w["tempo"] = learn(tracks)
    with open(to, "w") as f:
        json.dump(w, f, indent=1)
    print(len(tracks), "tracks")
