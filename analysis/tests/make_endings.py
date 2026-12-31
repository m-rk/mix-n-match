"""Makes test tracks with many kinds of ending, and the bar where each one starts to empty.

    make_endings.py OUT build|unseen|fresh|grids FIRST LAST

40 in each set, and 120 in grids. The rules were worked out on build and unseen, and fresh was scored once at the end. grids was only
ever used to score the player's grid check, in player/tests/grids.js. All four are used up now:
add a set with a new seed to test a changed rule.
Drum and bass, breaks and two-step garage make up most of them. All the sound comes from make_tracks.py.

"Starts to empty" is the first bar of the last lasting loss: from there on, the bass, the drums or the music is
clearly thinner and never comes back to what it was. Tracks that stop dead, or play on in full, have no such bar.
"""
import json
import sys

import numpy as np
import soundfile as sf
from make_tracks import SR, track

SEEDS = {"build": 21, "unseen": 22, "fresh": 23, "grids": 24}
STYLES = ["dnb", "breaks", "garage", "dnb", "house", "dnb", "breaks", "garage", "techno", "dubstep"]
KINDS = ["bass first", "kick first", "tops first", "beat first", "music first", "slow fade", "bass fades", "long goodbye", "stops dead", "tease"]


def ending(r, kind):
    """The sections after the last full one, and which bands go first (none: it never empties)."""
    n = lambda *v: int(r.choice(v))
    last = ("outro", n(4, 8), dict(bass=0.0, drums=str(r.choice(["hats", "kick"]))))
    drums = dict(bass=0.0, stab=0.0)
    if kind == "bass first":
        return [("groove", n(8, 16), dict(bass=0.0, stab=r.uniform(0.1, 0.3))), ("groove", n(8, 16), drums), last], "bass"
    if kind == "kick first":  # the bass plays on over hats alone
        return [("drop", n(8, 16), dict(drums="hats")), ("groove", n(8, 16), dict(drums, drums="hats"))], "drums"
    if kind == "tops first":  # hats and snares go, the kick and bass stay
        return [("drop", n(8, 16), dict(drums="kick")), ("groove", n(8, 16), dict(drums, drums="kick"))], "drums"
    if kind == "beat first":  # straight into music with no beat, and never back
        return [("break", n(16, 24), dict(bass=r.uniform(0.0, 0.3), drums="none"))], "drums or bass"
    if kind == "music first":  # the tune and chords stop, the beat and bass roll on, then the bass goes
        return [("groove", n(8, 16), dict(stab=0.0, bass=0.6, hats=1)), ("groove", n(8, 16), drums), last], "music"
    if kind == "slow fade":  # everything, a little quieter each bar
        k = n(16, 24)
        return [("drop" if i % 8 == 0 else "groove", 1, dict(bass=0.55, stab=0.34, hats=1, level=(1 - (i + 1) / (k + 1)) ** 1.5)) for i in range(k)], "drums, bass or music"
    if kind == "bass fades":  # only the bass, over a few bars
        k = n(4, 8)
        return [("groove", 1, dict(bass=0.55 * (1 - (i + 1) / k), stab=0.3, hats=1)) for i in range(k)] + [("groove", n(8, 16), drums), last], "bass"
    if kind == "long goodbye":  # a breakdown, then a beat that's back without its bass
        return [("break", n(8, 16), {}), ("groove", n(16, 24), dict(bass=0.0, stab=r.uniform(0.0, 0.15)))], "bass"
    if kind == "stops dead":
        return [], None
    return [("groove", 8, dict(bass=0.0, stab=0.2)), ("drop", n(8, 16), {}), ("groove", n(8, 16), drums), last], "bass"  # tease: thins, comes back, then goes


def plan(r, i):
    """A whole track. Before the ending there are breakdowns, short gaps and thin blocks that all come back."""
    n = lambda *v: int(r.choice(v))
    kind = KINDS[(i + i // 10) % 10]
    s = [("intro", n(8, 16), {}), ("break", n(4, 8), {}), ("build", n(4, 8), {})]
    first = sum(b for _, b, _ in s)

    def full(bars):
        """One long full stretch, some with a hole that comes back: a bar or two with no drums, or eight thin bars."""
        how = r.choice(["plain", "gap", "thin bass", "thin drums"], p=[0.45, 0.25, 0.15, 0.15])
        if how == "gap":
            g = n(1, 2)
            return [("drop", bars - g, {}), ("break", g, dict(bass=float(r.choice([0.0, 0.5])))), ("drop", 16, {})]
        if how == "thin bass":
            return [("drop", bars, {}), ("groove", 8, dict(bass=0.0, stab=0.3)), ("drop", 8, {})]
        if how == "thin drums":
            return [("drop", bars, {}), ("drop", 8, dict(drums=str(r.choice(["kick", "hats"])))), ("drop", 16, {})]
        return [("drop", bars, {})]

    s += full(n(16, 32))
    if r.random() < 0.75:
        s += [("break", n(8, 16, 24), {}), ("build", n(4, 8), {})] + full(n(16, 32))
    if r.random() < 0.15:  # not every track keeps to blocks of four
        s.append(("drop", 2, dict(crash=False, fill=False)))
    end, band = ending(r, kind)
    s, parts = alive(r, s), [alive(r, [e]) for e in end]  # an odd number of bars comes out as the next even one
    at = sum(b for p in [s] + (parts[:2] if kind == "tease" else []) for _, b, _ in p)
    return kind, sum(parts, s), first, at if band else None, band


def alive(r, sections):
    """Real drops don't hold still. The bass, chords and level move a little every two bars, and now and then the kick
    sits out the last bar of eight."""
    out = []
    for name, bars, o in sections:
        if name not in ("drop", "groove") or bars < 4:
            out.append((name, bars, o))
            continue
        usual = dict(bass=0.55, stab=0.34) if name == "drop" else dict(bass=0.32, stab=0.16)
        for k in range(0, bars, 2):
            v = dict(usual, **o)
            v.update(bass=v["bass"] * r.uniform(0.75, 1.3), stab=v["stab"] * r.uniform(0.7, 1.35), crash=k == 0, fill=k + 2 >= bars)
            v["level"] = v.get("level", 1.0) * 10 ** (r.normal(0, 0.5) / 20)
            rest = v.get("drums", "full") == "full" and k % 8 == 6 and r.random() < 0.25
            out += [(name, 1, dict(v, fill=False)), (name, 1, dict(v, drums="hats", crash=False))] if rest else [(name, 2, v)]
    return out


def make(half, i):
    r = np.random.default_rng([SEEDS[half], i])
    kind, sections, first, at, band = plan(r, i)
    x, t = track(r, STYLES[(i * 7 + i // 10) % 10], plan=sections)
    ones = t["beats"][::4]
    return x, dict(t, case=kind, first=first, empties=at, band=band, time=None if at is None else ones[at], grid=t["beats"])


if __name__ == "__main__":
    out, half, a, z = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    for i in range(a, z):
        x, answers = make(half, i)
        name = f"{out}/{half}_{i:02d}"
        sf.write(name + ".mp3", x, SR, format="MP3")
        with open(name + ".json", "w") as f:
            json.dump(answers, f)
