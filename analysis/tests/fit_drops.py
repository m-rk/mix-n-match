"""Learns weights.json's drop weights from made-up tracks: fit_drops.py FILES... (heard .npz with the .json beside each).

"first_drop" picks the first drop by weighing every bar against the others. "drops" then finds any later ones.
"""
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


def first_example(T, edge, B, truth):
    """One track's clues, and which row is the first drop: -1 for no drop, None if it isn't on a bar we can use."""
    b, X = judge.bar_clues(B)
    if not truth["drops"]:
        return X, -1
    away = np.abs(edge[b] - truth["drops"][0])
    return X, int(away.argmin()) if away.min() < T / 2 else None


def learn_first(tracks, hold=0.01):
    k = tracks[0][0].shape[1]

    def loss(w):
        l, g = 0.0, np.zeros(k + 1)
        for X, y in tracks:
            v = np.r_[X @ w[:-1], w[-1]]
            p = np.exp(v - v.max())
            p = p / p.sum()
            l -= np.log(p[y] + 1e-12)
            g[:-1] += X.T @ p[:-1] - (X[y] if y >= 0 else 0)
            g[-1] += p[-1] - (y == -1)
        return l / len(tracks) + hold * (w @ w) / 2, g / len(tracks) + hold * w

    w = minimize(loss, np.zeros(k + 1), jac=True, method="L-BFGS-B", options=dict(maxiter=400)).x.round(2)
    return dict(weight=w[:-1].tolist(), none=float(w[-1]))


if __name__ == "__main__":
    X, y, firsts = [], [], []
    for f in sys.argv[1:]:
        with open(f[:-4] + ".json") as t:
            truth = json.load(t)
        seen = picture(dict(np.load(f)))
        a, b = examples(*seen, truth)
        X, y = X + a, y + b
        firsts.append(first_example(*seen, truth))
    to = os.path.join(HERE, "weights.json")
    with open(to) as f:
        w = json.load(f)
    w["drops"] = learn(X, y)
    w["first_drop"] = learn_first([q for q in firsts if len(q[0]) and q[1] is not None])
    with open(to, "w") as f:
        json.dump(w, f, indent=1)
    print(len(sys.argv) - 1, "tracks,", len(y), "bars,", int(sum(y)), "drops")
