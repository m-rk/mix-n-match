"""Makes test tracks from sums only, so there are no samples to license, with exact answers beside each one.

    make_tracks.py OUT SET FIRST LAST

Sets: 1 and 2 are the first, easier tracks. Each harder set comes in two halves: build it on one half,
and leave the other unseen until the end.
    tempo-build, tempo-unseen   20 each: 12 fast with sparse or half-time drums, 8 slow that mustn't be doubled
    drops-build, drops-unseen   30 each: bass through the build, quieter first drop, short gap, false drop, no drop
    broken-build, broken-unseen 30 each: loose broken beats at 160 to 180, shuffled two-step, breaks, and slow ones with quick hats

A drop is where the count of bars puts it. When the build ends on that line and the full sound only comes later, the line is the drop.
"""
import json
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

SR = 44100
MAJOR, MINOR = [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]
NAMES = "C C# D Eb E F F# G Ab A Bb B".split()
# style: tempo range, drum pattern
STYLES = {
    "house": ((120, 129), "four"), "techno": ((128, 146), "four"), "trance": ((134, 142), "four"),
    "disco": ((110, 122), "four"), "garage": ((130, 136), "2step"), "breaks": ((126, 140), "breaks"),
    "dnb": ((170, 177), "dnb"), "dubstep": ((138, 144), "half"), "hiphop": ((84, 100), "boom"),
}
# steps of 16 in a bar: kicks, snares
PATTERNS = {
    "four": ([0, 4, 8, 12], [4, 12]), "2step": ([0, 10], [4, 12]), "breaks": ([0, 3, 10], [4, 12]),
    "dnb": ([0, 10], [4, 12]), "half": ([0, 6], [8]), "boom": ([0, 7, 10], [4, 12]),
    "half bare": ([0], [8]), "half roll": ([0, 10], [8]), "jungle": ([0, 2, 10], [4, 7, 9, 12, 15]), "one drop": ([8], [8]),
}
PROGRESSIONS = [0, 0, 5, 6], [0, 5, 2, 6], [0, 3, 0, 4], [0, 0, 0, 0], [0, 6, 5, 6], [5, 6, 0, 0], [0, 2, 3, 3]


def hz(n):
    return 440 * 2 ** ((n - 69) / 12)


def flt(x, f, kind):
    f = np.clip(f, 20, 20000) if np.isscalar(f) else np.array(f)
    return sosfilt(butter(2, f / (SR / 2), kind, output="sos"), x)


def secs(s):
    return np.arange(int(s * SR)) / SR


def fade(x, s=0.005):
    n = min(len(x), int(s * SR))
    x[-n:] *= np.linspace(1, 0, n)
    return x


class Kit:
    def __init__(k, r):
        lo, hi, dec = r.uniform(42, 58), r.uniform(130, 320), r.uniform(0.09, 0.22)
        t = secs(0.4)
        ph = 2 * np.pi * np.cumsum(lo + (hi - lo) * np.exp(-t * r.uniform(25, 50))) / SR
        body = np.tanh(r.uniform(1, 2.5) * np.sin(ph) * np.exp(-t / dec)) * 0.9
        k.kick = fade(body + r.standard_normal(len(t)) * np.exp(-t * 280) * r.uniform(0.03, 0.2), 0.04)
        t = secs(0.3)
        f = r.uniform(900, 2200)
        body = np.sin(2 * np.pi * r.uniform(160, 230) * t) * np.exp(-t * 25) * r.uniform(0, 0.5)
        k.snare = fade(flt(r.standard_normal(len(t)), [f * 0.6, min(f * 4, 16000)], "band") * np.exp(-t / r.uniform(0.04, 0.1)) + body, 0.02)
        t = secs(0.08)
        k.hat = fade(flt(r.standard_normal(len(t)), r.uniform(6000, 9500), "high") * np.exp(-t / r.uniform(0.008, 0.025)))
        t = secs(0.3)
        k.open = fade(flt(r.standard_normal(len(t)), r.uniform(5500, 8500), "high") * np.exp(-t / r.uniform(0.04, 0.09)))
        t = secs(2)
        k.crash = fade(flt(r.standard_normal(len(t)), 4000, "high") * np.exp(-t / 0.5))


def easy_sections(r):
    intro = int(r.choice([16, 16, 32, 8]))
    s = [("intro", intro)]
    if r.random() < 0.5:
        s.append(("groove", int(r.choice([8, 16]))))
    b, u = int(r.choice([8, 16])), int(r.choice([4, 8, 8, 16]))
    s += [("break", b), ("build", u)]
    if r.random() < 0.2:
        s.append(("fake", int(r.choice([1, 2, 4]))))  # a held-back bar or more before the drop
    s += [("drop", int(r.choice([16, 32])))]
    if r.random() < 0.55:
        s += [("break", int(r.choice([8, 16]))), ("build", int(r.choice([4, 8]))), ("drop", 16)]
    return s + [("outro", int(r.choice([8, 16])))]


# ---------------------------------------------------------------- the harder sets
def hard_intro(r):
    """The beat can come in as a kick, hats or a full loop, after some music with no beat at all."""
    s = []
    if r.random() < 0.4:
        s.append(("open", int(r.choice([4, 8, 16])), {}))
    n = int(r.choice([8, 16, 32]))
    how = str(r.choice(["full", "kick", "hats", "quiet"]))
    a = n // 2 if how in ("kick", "hats") else n
    s.append(("intro", a, dict(drums=how if how in ("kick", "hats") else "full", level=0.45 if how == "quiet" else 1.0)))
    if a < n:
        s.append(("groove", n - a, dict(bass=0.0)))
    return s


def hard_drops(r, i):
    """Sections for one of the five hard cases. A drop is always a whole number of 4-bar blocks after the start."""
    case = ["bass through", "quiet first", "short gap", "false drop", "no drop", "bass through", "quiet first", "short gap", "false drop", "quiet first"][i % 10]
    pick = lambda *v: v[int(r.integers(len(v)))]
    second = [("break", pick(8, 16), {}), ("build", pick(4, 8), {}), ("drop", pick(16, 32), {})]
    outro = [("outro", pick(8, 16), {})]
    if case == "no drop":
        kind = pick("steady", "steady", "no beat")
        if kind == "no beat":
            return case, [("open", pick(16, 32), {}), ("break", 16, {}), ("open", 16, {}), ("break", pick(8, 16), {})]
        g = dict(bass=r.uniform(0.3, 0.5))
        s = [("intro", pick(8, 16), dict(bass=g["bass"]))]
        for k in range(pick(4, 5, 6)):
            s.append(("groove", pick(8, 16), dict(g, stab=float(k % 2) * 0.2, hats=pick(1, 2))))
        return case, s + [("outro", 8, dict(bass=g["bass"]))]
    s = hard_intro(r)
    if r.random() < 0.4:
        s.append(("groove", pick(8, 16), {}))
    if case == "bass through":
        b = r.uniform(0.38, 0.52)
        drums = str(pick("none", "kick"))
        s += [("break", pick(4, 8, 16), dict(bass=b, drums=drums)), ("build", pick(4, 8), dict(bass=b, drums="kick" if drums == "kick" else "roll"))]
        s += [("drop", pick(16, 32), {})] + (second if r.random() < 0.6 else [])
    elif case == "quiet first":
        s += [("break", pick(4, 8, 16), {}), ("build", pick(4, 8), {}), ("drop", pick(16, 32), dict(level=r.uniform(0.42, 0.65)))] + second
    elif case == "short gap":
        gap = pick(1, 2)
        s += [("groove", 16 - gap, dict(bass=r.uniform(0.3, 0.45))), ("gap", gap, {}), ("drop", pick(16, 32), {})] + (second if r.random() < 0.5 else [])
    elif case == "false drop":
        s += [("break", pick(8, 16), {}), ("build", pick(4, 8), {}), ("false", pick(4, 8), dict(drums="full", level=0.8)), ("drop", pick(16, 32), {})] + (second if r.random() < 0.5 else [])
    return case, s + outro


def hard_tempo(r, i):
    """12 fast tracks whose drums run at half speed or leave a lot out, then 8 slow ones with busy hats."""
    fast = i % 20 < 12
    if fast:
        pattern = ["half bare", "half", "half roll", "dnb", "jungle", "half bare"][i % 6]
        bpm = r.uniform(165, 178)
        hats = int(r.choice([2, 4])) if pattern in ("half", "dnb") else 2
        # some stay sparse all the way, others open up in the second drop
        later = dict(pattern="dnb", hats=1) if r.random() < 0.5 else {}
    else:
        pattern = ["boom", "one drop", "four", "boom"][i % 4]
        bpm = r.uniform(78, 104)
        hats, later = int(r.choice([1, 2])), {}
    n = lambda *v: int(r.choice(v))
    s = [("intro", n(8, 16), {}), ("break", n(8, 16), {}), ("build", 8, {}), ("drop", n(16, 32), {}),
         ("break", n(8, 16), {}), ("build", 8, {}), ("drop", n(16, 32), later), ("outro", 8, {})]
    return ("fast " if fast else "slow ") + pattern, pattern, round(bpm) if r.random() < 0.6 else round(bpm, 2), hats, s


def loose_beat(r, kind):
    """Two bars of a played-sounding beat, as (sound, step of 32, loudness): main hits, quiet ghost hits, and uneven hats."""
    hits = []
    for bar in (0, 16):
        if kind == "two-step":
            kicks, snares = [0, int(r.choice([10, 10, 11, 7]))], [4, 12]
        elif kind == "slow":
            kicks, snares = [0, int(r.choice([7, 10])), int(r.choice([8, 10]))], [4, 12]
        elif kind == "half":
            kicks, snares = [0, int(r.choice([6, 10, 11]))], [8]
        else:
            kicks, snares = [0] * int(bar == 0 or r.random() < 0.7) + [int(r.choice([10, 10, 11, 6]))], [4, int(r.choice([12, 12, 12, 14]))]
            if r.random() < 0.3:
                kicks.append(int(r.choice([2, 3, 13])))
        hits += [("kick", bar + k, r.uniform(0.75, 0.95)) for k in sorted(set(kicks))]
        hits += [("snare", bar + k, r.uniform(0.32, 0.45)) for k in snares]
        ghosts = r.choice([1, 3, 6, 7, 9, 11, 14, 15], int(r.integers(1, 5)), replace=False)
        hits += [("snare", bar + int(k), r.uniform(0.05, 0.16)) for k in ghosts]
        every = 1 if kind == "slow" else int(r.choice([1, 2, 2]))
        lean = int(r.choice([4, 8]))  # the hats' loud step: every beat, or every other
        hits += [("hat", bar + k, r.uniform(0.7, 1.0) if k % lean == 2 % lean else r.uniform(0.15, 0.7)) for k in range(0, 16, every)]
    return hits


def broken(r, i):
    """20 of 30 at 160 to 180, 5 shuffled two-step, 2 breaks, 3 slow ones with quick hats that mustn't be doubled."""
    k = i % 10
    kind = "half" if k in (2, 5) else "loose" if k < 6 or k == 6 and i % 20 < 10 else ["two-step", "two-step", "breaks", "slow"][k - 6]
    lo, hi = {"half": (165, 176), "loose": (162, 178), "two-step": (129, 137), "breaks": (126, 140), "slow": (80, 95)}[kind]
    bpm = r.uniform(lo, hi)
    swing = r.uniform(0.25, 0.65) if kind == "two-step" else r.uniform(0, 0.2)
    case, plan = hard_drops(r, int(r.choice([0, 0, 1, 2, 3, 4, 5, 7])))
    return f"{kind}, {case}", round(bpm) if r.random() < 0.8 else round(bpm, 2), swing, plan, loose_beat(r, kind), loose_beat(r, kind)


def right_drops(sections):
    """Where each drop belongs. A fake or held-back drop counts from its own line, and the full sound after it isn't another drop."""
    out, held = [], False
    for s in sections:
        line = s["name"] in ("fake", "false")
        if line or s["name"] == "drop" and not held:
            out.append(s["time"])
        held = line
    return out


def track(r, style, hard=None, plan=None):
    """The sound, and the right answers. A plan, if given, is used instead of making one up."""
    (lo, hi), pattern = STYLES.get(style, ((0, 0), "four"))
    kind = r.random()
    bpm = round(r.uniform(lo, hi)) if kind < 0.6 else round(r.uniform(lo, hi), 2)
    drift = 0.0
    if r.random() < 0.1:  # % tempo change across the track, so no fixed grid can fit
        drift = r.uniform(0.3, 1.0) * r.choice([-1, 1])
    tonic, minor = int(r.integers(12)), bool(r.random() < 0.68)
    scale, kit = MINOR if minor else MAJOR, Kit(r)
    swing = r.uniform(0.0, 0.3) if style in ("garage", "hiphop", "house") and r.random() < 0.6 else 0
    case, hatstep, played = style, None, None
    if hard:
        drift = 0.0
        if hard[0] == "tempo":
            case, pattern, bpm, hatstep, plan = hard_tempo(r, hard[1])
            swing = r.uniform(0, 0.25) if case.startswith("slow") and r.random() < 0.5 else 0
        elif hard[0] == "broken":
            case, bpm, swing, plan, *played = broken(r, hard[1])
        else:
            case, plan = hard_drops(r, hard[1])
    elif plan:
        drift = 0.0
    else:
        plan = [(n, b, {}) for n, b in easy_sections(r)]
    bars = sum(b for _, b, _ in plan)
    pre = r.choice(["none", "silence", "ambient", "pickup"], p=[0.2, 0.35, 0.25, 0.2])
    lead = {"none": r.uniform(0, 0.03), "silence": r.uniform(0.05, 2.5), "ambient": r.uniform(2, 14), "pickup": r.uniform(0.0, 0.4) + 240 / bpm}[pre]
    beats = bars * 4 + 1
    per = 60 / (bpm * (1 + drift / 100 * np.arange(beats) / beats))
    bt = lead + np.concatenate([[0], np.cumsum(per)])
    at = lambda beat: np.interp(beat, np.arange(len(bt)), bt)
    size = int((at(bars * 4) + 3) * SR)
    drums, music, bass, kicks = np.zeros(size), np.zeros(size), np.zeros(size), []

    def put(buf, x, beat, g):
        i = int(round(at(beat) * SR))
        n = min(len(x), size - i)
        if n > 0:
            buf[i : i + n] += x[:n] * g

    prog = list(PROGRESSIONS[int(r.integers(7))])
    if not minor and prog == [0, 0, 0, 0]:
        prog = [0, 0, 3, 4]
    base = 36 + tonic if tonic < 7 else 24 + tonic
    beatlen, cache = 60 / bpm, {}
    note = lambda d, o=0: base + 12 * o + scale[d % 7] + 12 * (d // 7)

    def synth(notes, dur, cut, shape):
        key = tuple(notes), round(dur, 3), int(cut), shape
        if key in cache:
            return cache[key]
        t = secs(dur)
        x = np.zeros(len(t))
        for n in notes:
            for d in (-0.004, 0.004):
                p = hz(n) * (1 + d) * t + r.random()
                x += (2 * (p % 1) - 1) if shape == "saw" else np.sign(np.sin(2 * np.pi * p)) * 0.6 if shape == "sq" else np.sin(2 * np.pi * p)
        x = flt(x, cut, "low") / len(notes)
        x *= np.minimum(1, t / 0.006)
        cache[key] = fade(x, min(0.05, dur / 3))
        return cache[key]

    shape, bshape = r.choice(["saw", "sq", "sin"]), r.choice(["saw", "sin", "sq"])
    bsteps = sorted(r.choice(16, int(r.integers(4, 9)), replace=False))
    bsteps = sorted(set([0] + [int(v) for v in bsteps]))
    stabs = sorted(int(v) for v in r.choice(16, int(r.integers(2, 6)), replace=False))
    tune = [(int(s), int(r.choice([0, 2, 4, 7, 9, 11, 1, 3]))) for s in sorted(r.choice(16, 5, replace=False))]
    truth, bar, seen = [], 0, 0
    hatg, bright = r.uniform(0.06, 0.2), r.uniform(0.7, 1.4)
    step = lambda b, s: b * 4 + s / 4 + (swing / 4 if s % 2 else 0)
    for name, n, o in plan:
        truth.append(dict(name=name, bar=bar, bars=n, time=float(at(bar * 4))))
        K, H = PATTERNS[o.get("pattern", pattern)]
        full = name == "drop"
        play = o.get("drums", "full" if name in ("intro", "groove", "outro", "drop") else "none")
        whole = play
        for k in range(n):
            b, play = bar + k, whole
            d = prog[b % 4]
            chord = [note(d, 2), note(d + 2, 2), note(d + 4, 2)] + ([note(d + 6, 2)] if r.random() < 0.3 else [])
            if played and play in ("full", "kick", "hats"):
                for what, s, g in played[int(full)]:  # one beat for the drop, another for the rest
                    if s // 16 == k % 2 and (play == "full" or what == play.replace("hats", "hat")):
                        put(drums, getattr(kit, what), step(b, s % 16) + r.normal(0, 0.006), g * (hatg * 1.2 if what == "hat" else 1))
                        if what == "kick":
                            kicks.append(step(b, s % 16))
                play = "played"
            if play in ("full", "kick"):
                for s in K:
                    put(drums, kit.kick, step(b, s), 0.85)
                    kicks.append(step(b, s))
            if play == "full" and (name != "intro" or k >= n // 2):
                for s in H:
                    put(drums, kit.snare, step(b, s), 0.35)
            if play in ("full", "hats"):
                for s in range(0, 16, o.get("hats") or hatstep or (1 if full or style in ("dnb", "techno") else 2)):
                    put(drums, kit.hat, step(b, s), hatg * (1 if s % 4 == 2 else 0.6))
            if play == "full":
                if pattern == "four":
                    for s in (2, 6, 10, 14):
                        put(drums, kit.open, step(b, s), 0.16)
                if k == n - 1 and r.random() < 0.7 and o.get("fill", True):
                    for s in (12, 13, 14, 15):
                        put(drums, kit.snare, step(b, s), 0.12 + 0.05 * (s - 12))
            elif name == "break" and play != "played" and r.random() < 0.35:
                for s in range(0, 16, 4):
                    put(drums, kit.hat, step(b, s), hatg * 0.6)
            elif name == "build" and play != "played":
                v = (k + 1) / n
                for s in range(0, 16, 4 if v <= 0.5 else 2 if v <= 0.75 else 1):
                    put(drums, kit.snare, step(b, s), 0.06 + 0.22 * v * (1 if s % 4 == 0 else 0.7))
            if name in ("build", "gap") and k == 0:
                t = secs(at((b + n) * 4) - at(b * 4))
                put(drums, flt(r.standard_normal(len(t)) * (t / t[-1]) ** 2, 3000, "high"), b * 4, 0.18)
            plays = full or name == "groove" or (name == "intro" and k >= n // 2) or (name == "outro" and k < n // 2)
            level = o.get("bass", 0.55 if full else 0.32 if plays else 0)
            if hard and name == "intro" and "bass" not in o:
                level = 0
            if level:
                for s in bsteps:
                    long = 2 if s + 2 not in bsteps and s + 1 not in bsteps else 1
                    put(bass, synth([note(d)], beatlen * 0.24 * long, 700 * bright if full else 260, bshape), step(b, s), level)
                if full:
                    put(bass, synth([note(d)], beatlen * 1.9, 120, "sin"), step(b, 0), 0.2)
            stab = o.get("stab", 0.34 if full else 0.16 if name == "groove" else 0)
            if stab:
                for s in stabs:
                    put(music, synth(chord, beatlen * 0.4, (3800 if full else 1500) * bright, shape), step(b, s), stab)
            if name in ("break", "build", "fake", "open") or (name == "intro" and k >= n // 2 and seen % 2 == 0):
                cut = 900 + (1800 * (k + 1) / n if name == "build" else 0)
                put(music, synth(chord, beatlen * 4, cut * bright, shape), b * 4, 0.3 if name != "intro" else 0.1)
            if full or (name in ("break", "build") and k % 2 == 0):
                for s, m in tune:
                    put(music, synth([note(m, 3)], beatlen * 0.35, 4500 * bright, "sin" if shape == "sin" else "sq"), step(b, s), 0.13)
            if k == 0 and name in ("drop", "break") and o.get("crash", True):
                put(drums, kit.crash, b * 4, 0.22)
        bar += n
        seen += 1
    for b in kicks:  # duck music and bass under each kick
        i = int(at(b) * SR)
        n = min(int(0.2 * SR), size - i)
        g = 1 - 0.6 * np.linspace(1, 0, n) ** 2
        music[i : i + n] *= g
        bass[i : i + n] *= g
    for t, (_, _, o) in zip(truth, plan):
        if o.get("level", 1.0) != 1.0:
            a, z = int(t["time"] * SR), int(at((t["bar"] + t["bars"]) * 4) * SR)
            for x in (drums, music, bass):
                x[a:z] *= o["level"]
    if pre == "ambient":
        n = int(lead * SR)
        t = np.arange(n) / SR
        x = sum(np.sin(2 * np.pi * hz(note(q, 2)) * t + q) for q in (0, 2, 4)) * 0.07 * np.minimum(1, t / 1.5)
        music[:n] += x + flt(r.standard_normal(n), 900, "low") * 0.03
    if pre == "pickup":
        for q in range(4):
            i = int((lead - (4 - q) * beatlen / 2) * SR)
            if i >= 0:
                drums[i : i + len(kit.snare)] += kit.snare * (0.12 + 0.05 * q)
    x = drums + music + bass + r.standard_normal(size) * 10 ** (-r.uniform(65, 80) / 20)
    x = np.tanh(x * r.uniform(0.8, 1.6))
    x *= 0.9 / np.abs(x).max()
    beat = [s for s in truth if s["name"] not in ("open", "break")]
    return x.astype(np.float32), dict(
        style=case, bpm=float(bpm), drift=float(drift), key=NAMES[tonic] + (" minor" if minor else " major"), tonic=tonic, minor=minor,
        lead=str(pre), start=float(beat[0]["time"]) if beat else None, beats=[round(float(v), 5) for v in bt[: bars * 4]],
        drops=right_drops(truth), sections=truth)


SETS = {"1": (1, None), "2": (2, None), "tempo-build": (11, "tempo"), "tempo-unseen": (12, "tempo"), "drops-build": (13, "drops"), "drops-unseen": (14, "drops"),
        "broken-build": (15, "broken"), "broken-unseen": (16, "broken")}


def make(which, i):
    seed, hard = SETS[which]
    r = np.random.default_rng([seed, i])
    names = list(STYLES)
    if hard == "drops":
        names = ["house", "techno", "breaks", "trance", "garage", "dnb", "dubstep"]
    return track(r, names[i % len(names)], hard and (hard, i))


if __name__ == "__main__":
    out, which, first, last = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    for i in range(first, last):
        x, answers = make(which, i)
        name = f"{out}/{which}_{i:02d}"
        sf.write(name + ".mp3", x, SR, format="MP3")
        with open(name + ".json", "w") as f:
            json.dump(answers, f)
