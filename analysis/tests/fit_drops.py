"""Learns weights.json's drop weights from made-up tracks: fit_drops.py FILES... (heard .npz with the .json beside each)."""
import json
import os
import sys

import numpy as np
from scipy.optimize import minimize

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import judge


def picture(z):
    g = judge.check_tempo(z, judge.fit_grid(z))[0]  # so learn the tempo first, with fit_tempo.py
    return (g["T"], *judge.bars(z, g, judge.beat_one(z, g)[0]))


def examples(T, edge, B, truth):
    X, y = [], []
    for b in range(4, len(B["lo"]) - 6):
        near = min((abs(edge[b] - t) / T for t in truth["drops"]), default=99)
        X.append(judge.drop_clues(B, b))
        y.append(near < 0.5)
    return X, y


def learn(X, y, hold=0.0005):
    X, y = np.array(X), np.array(y, float)
    mean, scale = X.mean(0), X.std(0) + 1e-6
    A = np.c_[(X - mean) / scale, np.ones(len(X))]
    weigh = np.where(y > 0, len(y) / 4 / y.sum(), 1.0)

    def loss(w):
        v = A @ w
        p = 1 / (1 + np.exp(-v))
        l = np.logaddexp(0, v) - y * v
        return (weigh * l).mean() + hold * w[:-1] @ w[:-1] / 2, A.T @ (weigh * (p - y)) / len(y) + hold * np.r_[w[:-1], 0]

    w = minimize(loss, np.zeros(A.shape[1]), jac=True).x
    return dict(mean=mean.round(4).tolist(), scale=scale.round(4).tolist(), weight=w[:-1].round(4).tolist(), bias=round(float(w[-1]), 4))


if __name__ == "__main__":
    X, y = [], []
    for f in sys.argv[1:]:
        with open(f[:-4] + ".json") as t:
            a, b = examples(*picture(dict(np.load(f))), json.load(t))
        X, y = X + a, y + b
    to = os.path.join(HERE, "weights.json")
    with open(to) as f:
        w = json.load(f)
    w["drops"] = learn(X, y)
    with open(to, "w") as f:
        json.dump(w, f, indent=1)
    print(len(sys.argv) - 1, "tracks,", len(y), "bars,", int(sum(y)), "drops")
