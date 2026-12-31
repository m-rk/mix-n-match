"""The quick part: turns what hear.py heard into BPM, a grid, beat 1, drops and the start.

Every answer comes with a certainty from 0 to 1, so an unsure one can be shown as unsure.
"""
import json
import os

import numpy as np

HOP = 64 / 22050.0
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "weights.json")) as _f:
    WEIGHTS = json.load(_f)
CLAIM = 0.8  # how sure a drop has to be before we say there is one. Not right often enough to fill one in without asking
LEAN = 8.0  # how much better 80 to 95 BPM has to look than its double, when the double is what was heard
SECOND_LOOK = True  # whether to search the whole track for a tempo when the hits don't line up with the one heard
QUIET = -20  # dB below a track's loud parts: a bar with nothing above this counts as silent when looking for the start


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
    """Weighs the tempo against its half and double. Returns the best grid and how sure.

    Broken beats at 160 to 190 can look like half that, so halving one takes more than a slight edge.
    """
    w, picks = WEIGHTS["tempo"], []
    heard = 60 / g["T"]
    for T, p in ((g["T"], g["p"]), (g["T"] / 2, g["p"] % (g["T"] / 2)), (g["T"] * 2, g["p"]), (g["T"] * 2, g["p"] + g["T"])):
        c = tempo_clues(z, T, p) if 60 <= 60 / T <= 200 else None
        if c is not None:
            lean = LEAN if heard >= 95 and 80 <= 60 / T < 95 else 0
            picks.append(((c / w["scale"]) @ w["weight"] - lean, T, p))
    if not picks:
        return g, 0.0
    v = np.array([q[0] for q in picks])
    p = np.exp(v - v.max())
    best = int(v.argmax())
    T = picks[best][1]
    sure = sum(a for a, q in zip(p, picks) if q[1] == T) / p.sum()  # both ways of halving are the same tempo
    return dict(g, bpm=60 / T, T=T, p=picks[best][2]), float(sure)


def search_tempo(z, g):
    """A second look for when the hits line up poorly with g: the tempo that fits the whole track's hits far better, or None.

    It finds the tempo, or its half or double, but not where the beats fall.
    """
    e = hits(z)
    ours = max(pile(e, g["T"] * (1 + s))[0] for s in np.linspace(-5e-5, 5e-5, 5))
    if ours >= 2.5:
        return None
    n = 1 << int(np.ceil(np.log2(len(e) * 2)))
    wave = np.abs(np.fft.rfft(e - e.mean(), n))
    f = np.exp(np.arange(0, np.log(200 / 60), 1.5e-4))  # beats a second, 60 to 200 BPM
    fits = sum(np.interp(f * k * HOP * n, np.arange(len(wave)), wave) / np.sqrt(k) for k in (1, 2, 3, 4, 6, 8))
    likely = []
    for i in np.argsort(-fits):
        if all(abs(f[i] / q - 1) > 0.01 for q in likely):
            likely.append(f[i])
        if len(likely) == 6:
            break
    best = (0.0, 0.0)
    for T in 1 / np.array(likely):
        for span, num in ((0.0006, 81), (0.00002, 21)):
            s, T = max((pile(e, t)[0], t) for t in T * (1 + np.linspace(-span, span, num)))
        best = max(best, (s, T))
    if ours >= 0.7 * best[0]:
        return None
    bpm = 60 / best[1]
    T = 60 / (round(bpm) if abs(bpm - round(bpm)) < 0.03 else bpm)
    return dict(g, bpm=60 / T, T=T, p=pile(e, T)[1])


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


def bar_clues(B):
    """The same clues for every bar that could be the first drop, so the bars can be weighed against each other. Returns (bars, clues)."""
    b = np.arange(4, len(B["lo"]) - 6)
    if len(b) < 5:
        return b[:0], np.zeros((0, len(WEIGHTS["first_drop"]["weight"])))
    mid = lambda q, a, z: np.array([np.median(B[q][max(0, k + a) : k + z]) for k in b])
    up = {q: mid(q, 0, 8) - mid(q, -4, 0) for q in ("bass", "hi", "mid", "snap")}
    beat = np.minimum(B["beat"], 20) / 10
    beat = np.array([np.median(beat[k : k + 8]) - np.median(beat[k - 4 : k]) for k in b])
    soon, later = (np.minimum(mid("bass", a, z), mid("hi", a, z)) for a, z in ((0, 4), (4, 8)))
    quiet = np.zeros(len(b))  # how long the bass has been away, up to 16 bars
    for i, k in enumerate(b):
        j = k - 1
        while j >= 0 and k - 1 - j < 16 and B["bass"][j] < -8:
            j -= 1
        quiet[i] = (k - 1 - j) / 16
    lift = np.clip(up["bass"], 0, 15) / 15 + np.clip(up["hi"], 0, 8) / 8 + np.clip(up["snap"], 0, 0.6) / 0.6
    change = np.abs(np.clip(up["bass"], -15, 15)) / 15 + np.abs(np.clip(up["hi"], -8, 8)) / 8 + np.abs(np.clip(up["snap"], -0.6, 0.6)) / 0.6
    peak = np.array([change[i] * (change[i] >= change[max(0, i - 1) : i + 2].max()) for i in range(len(b))])

    def on(m):  # do the track's other big changes fall on the same line as this bar, counting in m bars?
        s = np.array([peak[b % m == r].sum() for r in range(m)])
        s = s / max(1e-6, s.sum())
        return np.minimum((s[b % m] - peak / max(1e-6, peak.sum())) * 2, 1)

    beats = np.where(B["beat"] > WEIGHTS["beat_depth"])[0]
    first = int(beats[0]) if len(beats) else 0
    far = np.clip(np.log2(np.maximum(b - first, 1) / 32), -4, 3)  # 0 at 32 bars in
    before = [lift[: i - 7].max() if i > 7 else 0 for i in range(len(b))]
    after = [lift[i + 8 :].max() if i + 8 < len(b) else 0 for i in range(len(b))]
    return b, np.stack([
        np.clip(up["bass"], -12, 12) / 10, np.clip(up["hi"], -12, 12) / 10, np.clip(up["mid"], -12, 12) / 10, np.clip(up["snap"], -1, 1),
        np.clip(beat, -1.5, 1.5), np.clip(B["bass"][b] - B["bass"][b - 1], -12, 12) / 10,
        np.maximum(mid("bass", 0, 8), -15) / 10, np.maximum(mid("hi", 0, 8), -15) / 10, mid("snap", 0, 8), np.clip(later - soon, -6, 12) / 10, quiet,
        on(4), on(8), on(16), far / 2, far**2 / 4, before, after, lift, (b - first) % 4 == 0, (b - first) % 8 == 0], 1).astype(float)


def first_drop(B):
    """The three likeliest places for the first drop as (bar, certainty). Every bar competes with the others, and with there being no drop."""
    w = WEIGHTS["first_drop"]
    b, X = bar_clues(B)
    v = np.r_[X @ w["weight"], w["none"]]
    p = np.exp(v - v.max())
    p = p / p.sum()
    best = []
    for i in np.argsort(-p[:-1]):
        if all(abs(b[i] - k) > 1 for k, _ in best):
            best.append((int(b[i]), float(p[i])))
        if len(best) == 3:
            break
    return best


def drops(B, cap=1.0):
    """The drops we claim, first one first, and the three likeliest places for the first. No drop is surer than cap."""
    best = [(b, min(p, cap)) for b, p in first_drop(B)]
    if not best or best[0][1] < CLAIM:
        return [], best
    n, w = len(B["lo"]), WEIGHTS["drops"]
    v = np.full(n, -99.0)
    for b in range(4, n - 6):
        v[b] = (drop_clues(B, b) - w["mean"]) / w["scale"] @ w["weight"] + w["bias"]
    p = 1 / (1 + np.exp(-v))
    more = [(b, min(float(p[b]), cap)) for b in range(best[0][0] + 8, n - 6) if p[b] == p[max(0, b - 3) : b + 4].max()]
    return [best[0]] + [q for q in more if q[1] >= CLAIM], best


def start(B, drop):
    """The start is a whole number of 4-bar blocks before the drop: the furthest block with sound in it, with or without a beat."""
    sound = np.maximum(np.maximum(B["lo"], B["mid"]), B["hi"]) > QUIET
    best = None
    for b in range(drop - 4, -1, -4):
        if np.sum(sound[b : b + 4]) >= 3:
            best = b
    return best


def judge(z):
    g = fit_grid(z)
    if g is None:
        return None
    g, tempo_sure = check_tempo(z, g)
    other, placed = search_tempo(z, g) if SECOND_LOOK else None, 1.0
    if other:  # the beat model lost its way: offer the tempo as a guess, and don't trust where the beats fall
        g, tempo_sure = check_tempo(z, other)
        tempo_sure, placed = min(tempo_sure, 0.75), 0.4
    one, sure = beat_one(z, g)
    sure = min(sure, placed)
    edge, B = bars(z, g, one)
    found, best = drops(B, min(tempo_sure, placed))
    r = dict(g, bpm_sure=tempo_sure, one=one, one_sure=sure, edge=edge, bars=B, drops=[dict(time=float(edge[b]), bar=b, sure=p) for b, p in found],
             best=[], start=None)
    for b, p in best:  # each choice has its own start, only as sure as the drop it's counted from
        s = start(B, b)
        r["best"].append(dict(time=float(edge[b]), bar=b, sure=p, start=None if s is None else float(edge[s])))
    if best:
        r["start"] = r["best"][0]["start"]
    return r
