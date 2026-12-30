"""The quick part: turns what hear.py heard into BPM, a grid, beat 1, drops and the start.

Every answer comes with a certainty from 0 to 1, so an unsure one can be shown as unsure.
"""
import json
import os

import numpy as np

HOP = 64 / 22050.0
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "weights.json")) as _f:
    WEIGHTS = json.load(_f)
CLAIM = 0.8  # how sure a drop has to be before we say there is one


def db(x):
    return 10 * np.log10(x + 1e-9)


# ------------------------------------------------------------------ tempo and grid
def hits(z):
    """One line of attack strength, with kicks, middle and hats weighed together."""
    parts = [(z["rise_" + b], w) for b, w in (("lo", 1.0), ("mid", 0.5), ("hi", 0.7))]
    e = sum(np.minimum(w * r / (np.percentile(r, 99.5) + 1e-9), 3) for r, w in parts)
    k = np.hanning(7)
    return np.convolve(np.minimum(e, 3), k / k.sum(), "same")


def on_lines(e, T, p):
    t = np.arange(p, len(e) * HOP - 0.01, T)
    return np.interp(t / HOP, np.arange(len(e)), e).mean()


def pile(e, T, near=None, bins=96):
    """Lay every beat on top of the others: a sharp pile means the tempo is right. Returns (sharpness, where).

    With near, only looks within an eighth of a beat of there, so a loud off-beat can't win.
    """
    ph = ((np.arange(len(e)) * HOP / T) % 1 * bins).astype(int)
    h = np.bincount(ph, e, bins) / np.bincount(ph, minlength=bins)
    h = h + 0.5 * (np.roll(h, 1) + np.roll(h, -1))
    mean = h.mean()
    if near is not None:
        away = (np.arange(bins) + 0.5) / bins - near / T
        h = np.where(np.abs(away - np.round(away)) <= 0.125, h, 0)
    k = int(h.argmax())
    return h[k] / mean, (k + 0.5) / bins * T


def fit_grid(z):
    """One straight grid: a rough tempo from the beats heard, then the exact one from hits over the whole track."""
    e, b = hits(z), np.asarray(z["beats"])
    parts = [q for q in np.split(b, np.where(np.diff(b) > 3)[0] + 1) if len(q) > 5] if len(b) >= 8 else []
    if not parts:
        return None
    gaps = np.concatenate([np.diff(q) for q in parts])
    T = np.median(gaps)
    T = gaps[np.abs(gaps / T - 1) < 0.12].mean()
    g = T * np.linspace(0.975, 1.025, 501)
    T = g[sum(len(q) * np.abs(np.exp(2j * np.pi * q[None] / g[:, None]).mean(1)) for q in parts).argmax()]
    for span, num in ((0.006, 301), (0.00006, 25)):
        T = max((pile(e, t), t) for t in T * (1 + np.linspace(-span, span, num)))[1]
    p = pile(e, T, np.angle(np.exp(2j * np.pi * b / T).mean()) / (2 * np.pi) * T)[1]  # the hits nearest the beats heard
    s, p = max((on_lines(e, T, (p + d) % T), (p + d) % T) for d in np.linspace(-0.008, 0.008, 33))
    bpm = 60 / T
    for r in (round(bpm), round(bpm * 2) / 2):  # most tracks are made at a whole number
        if 0 < abs(bpm - r) < 0.06:
            t, mid = 60 / r, len(e) * HOP / 2
            m = p + np.round((mid - p) / T) * T
            q = max((on_lines(e, t, (m + d) % t), (m + d) % t) for d in np.linspace(-0.012, 0.012, 49))
            if q[0] > 0.97 * s:
                bpm, T, p = float(r), t, q[1]
                break
    # does one straight grid hold? line it up again in each stretch and see if it slides
    t, x, ds, slide = np.arange(p, len(e) * HOP - 0.05, T), np.arange(len(e)), np.linspace(-0.06, 0.06, 61), []
    for q in np.array_split(t, max(4, len(t) // 32)):
        v = np.array([np.interp((q + d) / HOP, x, e).mean() for d in ds])
        if v.max() > 2.5 * np.median(v) + 1e-6:
            slide.append(ds[v.argmax()])
    w = np.array(slide) if len(slide) > 2 else np.zeros(3)
    return dict(bpm=float(bpm), T=float(T), p=float(p), slide=float(np.percentile(w, 90) - np.percentile(w, 10)))


def tempo_clues(z, T, p):
    """How a track looks if T is the beat: where its kicks, middle and hats fall within a beat, and from beat to beat."""
    n = int((float(z["dur"]) - p) / T / 16)
    if n < 2:
        return None
    at = p + T * (np.arange(n * 16 * 8) / 8)  # eight places in every beat
    out = []
    for b in ("lo", "mid", "hi"):
        r = np.minimum(z["rise_" + b] / (np.percentile(z["rise_" + b], 99.5) + 1e-9), 1)
        r = np.maximum.reduce([np.roll(r, k) for k in range(-4, 5, 2)])  # forgive 12 ms either way
        v = np.interp(at / HOP, np.arange(len(r)), r, right=0).reshape(n, 16, 8)
        w = v.mean((1, 2))
        v = v[w >= np.percentile(w, 60)]  # the busiest stretches tell the most
        c = v.mean(1)  # stretch by place in the beat
        even, odd = v[:, ::2], v[:, 1::2]
        out += [c[:, 0].mean(), c[:, 4].mean(), c[:, [2, 6]].mean(), c[:, 1::2].mean(),
                np.abs(even[:, :, 0].mean(1) - odd[:, :, 0].mean(1)).mean(), np.abs(even[:, :, 4].mean(1) - odd[:, :, 4].mean(1)).mean(),
                np.abs(v[:, ::4, 0].mean(1) - v[:, 2::4, 0].mean(1)).mean() + np.abs(v[:, 1::4, 0].mean(1) - v[:, 3::4, 0].mean(1)).mean()]
    s = np.log2(60 / T / 125)
    return np.array(out + [s, s * s])


def check_tempo(z, g):
    """Weighs the tempo against its half and double. Returns the best grid and how sure."""
    w, picks = WEIGHTS["tempo"], []
    for T, p in ((g["T"], g["p"]), (g["T"] / 2, g["p"] % (g["T"] / 2)), (g["T"] * 2, g["p"]), (g["T"] * 2, g["p"] + g["T"])):
        c = tempo_clues(z, T, p) if 60 <= 60 / T <= 200 else None
        if c is not None:
            picks.append(((c / w["scale"]) @ w["weight"], T, p))
    if not picks:
        return g, 0.0
    v = np.array([q[0] for q in picks])
    p = np.exp(v - v.max())
    best = int(v.argmax())
    T = picks[best][1]
    sure = sum(a for a, q in zip(p, picks) if q[1] == T) / p.sum()  # both ways of halving are the same tempo
    return dict(g, bpm=60 / T, T=T, p=picks[best][2]), float(sure)


def beat_one(z, g):
    """Which of the four beats is the 1 (0 to 3), and how sure."""
    k = np.round((np.asarray(z["ones"]) - g["p"]) / g["T"]).astype(int)
    v = np.bincount(k % 4, minlength=4)
    return int(v.argmax()), float(v.max() / max(1, v.sum()))


# ------------------------------------------------------------------ the track, bar by bar
def bars(z, g, one):
    T = g["T"]
    p = (g["p"] + one * T) % (4 * T)
    if p > 4 * T - 0.05:
        p -= 4 * T
    n = int((float(z["dur"]) - p) / (4 * T))
    edge = p + np.arange(n + 1) * 4 * T
    B = {k: np.zeros(n) for k in ("lo", "mid", "hi", "bass", "beat", "snap")}
    for k in range(n):
        a, b = max(0, int(edge[k] / HOP)), int(edge[k + 1] / HOP)
        for q in ("lo", "mid", "hi"):
            B[q][k] = db(z["loud_" + q][a:b].mean())
        step = {q: z["loud_" + q][a:b][: (b - a) // 32 * 32].reshape(32, -1).mean(1) for q in ("lo", "hi")}
        B["bass"][k] = db(np.sort(step["lo"])[8:20].mean())  # the low end with the kicks left out
        snap = z["rise_hi"][a:b][: (b - a) // 16 * 16].reshape(16, -1).max(1)
        B["snap"][k] = np.minimum(snap, 2).mean()  # hats and snares, however loud
        for q in step:  # a beat leaves loud steps and quiet ones, a held note doesn't
            level = db(np.sort(step[q])[-4:].mean())
            depth = level - db(np.sort(step[q])[4:12].mean())
            B["beat"][k] = max(B["beat"][k], depth if level > db(np.percentile(z["loud_" + q], 98)) - 32 else 0)
    for q in ("lo", "mid", "hi", "bass"):
        B[q] = np.clip(B[q] - np.percentile(B[q], 90), -30, 6)
    return edge, B


def drop_clues(B, b):
    """What changes at bar b. Bass, middle and top all have to be there after it, and something missing before."""
    names = "bass", "lo", "mid", "hi"
    at = lambda f, a, z: np.array([f(B[q][a:z]) for q in names])
    after, before, first, last = at(np.median, b, b + 8), at(np.median, b - 4, b), at(np.mean, b, b + 1), at(np.mean, b - 1, b)
    full = lambda v: min(v[0], v[2] + 2, v[3])
    soon, later = at(np.median, b, b + 4), at(np.median, b + 4, b + 8)  # a false drop steps up again a few bars on
    snap = [np.median(B["snap"][b : b + 8]), np.median(B["snap"][b - 4 : b]), B["snap"][b], B["snap"][b - 1]]
    beat = [min(np.median(B["beat"][a:z]), 20) / 10 for a, z in ((b, b + 8), (b - 4, b))]
    return np.concatenate([
        np.clip(after - before, -12, 12) / 10, np.clip(after - last, -12, 12) / 10, np.clip(first - last, -12, 12) / 10,
        np.maximum(after, -15) / 10, np.maximum(before, -15) / 10,
        [np.clip(full(after) - full(before), -15, 15) / 10, max(full(after), -20) / 10, np.clip(full(first) - full(last), -15, 15) / 10,
         max(full(first), -20) / 10, snap[0], snap[0] - snap[1], snap[2] - snap[3]], beat,
        np.maximum(soon, -15) / 10, np.clip(later - soon, -12, 12) / 10, [max(full(soon), -20) / 10]])


def drops(B):
    """Every likely drop as (bar, certainty). The first one is our choice, then the next most likely."""
    n, w = len(B["lo"]), WEIGHTS["drops"]
    v = np.full(n, -99.0)
    for b in range(4, n - 6):
        v[b] = (drop_clues(B, b) - w["mean"]) / w["scale"] @ w["weight"] + w["bias"]
    p = 1 / (1 + np.exp(-v))
    peaks = [(b, float(p[b])) for b in range(4, n - 6) if p[b] == p[max(0, b - 3) : b + 4].max() and p[b] > 0.005]
    sure = [q for q in peaks if q[1] >= CLAIM]
    if not sure:
        return [], sorted(peaks, key=lambda q: -q[1])
    return sure, [sure[0]] + sorted((q for q in peaks if q != sure[0]), key=lambda q: -q[1])


def start(B, drop):
    """The start is a whole number of 4-bar blocks before the drop: the furthest block that has a beat."""
    best = None
    for b in range(drop - 4, -1, -4):
        if np.sum(B["beat"][b : b + 4] > WEIGHTS["beat_depth"]) >= 3:
            best = b
    return best


def judge(z):
    g = fit_grid(z)
    if g is None:
        return None
    g, tempo_sure = check_tempo(z, g)
    one, sure = beat_one(z, g)
    edge, B = bars(z, g, one)
    found, best = drops(B)
    r = dict(g, bpm_sure=tempo_sure, one=one, one_sure=sure, edge=edge, bars=B, drops=[dict(time=float(edge[b]), bar=b, sure=p) for b, p in found],
             best=[dict(time=float(edge[b]), bar=b, sure=p) for b, p in best[:3]], start=None)
    if found:
        b = start(B, found[0][0])
        r["start"] = None if b is None else float(edge[b])
    return r
