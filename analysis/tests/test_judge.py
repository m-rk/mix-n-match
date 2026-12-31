"""The judging rules on small made-up inputs. No audio and no beat model."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import judge


def track(n=96, drop=32):
    """Bars with a beat all through, and the bass, top and hats coming up at the drop."""
    up = np.arange(n) >= drop
    return dict(lo=np.where(up, 0.0, -12), mid=np.where(up, 0.0, -6), hi=np.where(up, 0.0, -8), bass=np.where(up, 0.0, -20),
                beat=np.full(n, 15.0), snap=np.where(up, 0.8, 0.2))


def clicks(bpm, secs=120):
    """What was heard, for a plain kick and offbeat hat at one tempo."""
    n = int(secs / judge.HOP)
    z = {k: np.zeros(n) for k in ("rise_lo", "rise_mid", "rise_hi")}
    for beat in np.arange(0.1, secs - 1, 60 / bpm):
        z["rise_lo"][int(beat / judge.HOP)] = 1
        z["rise_hi"][int((beat + 30 / bpm) / judge.HOP)] = 1
    return dict(z, dur=secs)


def test_first_drop_is_where_everything_comes_up():
    best = judge.first_drop(track())
    assert best[0][0] == 32
    assert sum(p for _, p in best) <= 1


def test_no_drop_is_surer_than_the_tempo_allows():
    found, best = judge.drops(track(), 0.4)
    assert found == [] and best[0] == (32, 0.4)


def test_start_counts_an_opening_without_a_beat_but_not_silence():
    B = track(n=96, drop=40)
    B["beat"][:16] = 0
    assert judge.start(B, 40) == 0  # 16 bars of music before the beat comes in
    for q in ("lo", "mid", "hi"):
        B[q][:8] = -30
    assert judge.start(B, 40) == 8


def test_each_choice_of_drop_has_its_own_start(monkeypatch):
    B = track(n=96, drop=40)
    for q in ("lo", "mid", "hi"):
        B[q][:4] = -30  # nothing in the first 4 bars, so the furthest block depends on where the drop is
    for name, answer in (("fit_grid", {}), ("check_tempo", ({}, 1.0)), ("search_tempo", None), ("beat_one", (0, 1.0)), ("bars", (np.arange(97.0), B)),
                         ("first_drop", [(40, 0.9), (22, 0.05), (4, 0.01)])):
        monkeypatch.setattr(judge, name, lambda *_, answer=answer: answer)
    r = judge.judge({})
    assert [d["start"] for d in r["best"]] == [4, 6, None] and r["start"] == 4


def test_a_track_with_no_change_or_too_short_claims_nothing():
    assert judge.drops(track(drop=999))[0] == []
    assert judge.drops(track(n=8, drop=4)) == ([], [])


def test_halving_a_fast_tempo_takes_more_when_the_fast_one_was_heard(monkeypatch):
    # clues that favour the half slightly, whatever the sound
    monkeypatch.setattr(judge, "tempo_clues", lambda z, T, p: np.array([1.0 if 60 / T < 100 else 0.0]))
    monkeypatch.setitem(judge.WEIGHTS, "tempo", dict(scale=np.array([1.0]), weight=np.array([2.0])))
    grid = lambda bpm: dict(bpm=bpm, T=60 / bpm, p=0.0)
    assert round(judge.check_tempo({}, grid(174.0))[0]["bpm"]) == 174
    assert round(judge.check_tempo({}, grid(87.0))[0]["bpm"]) == 87


def test_second_look_finds_the_tempo_and_leaves_a_good_one_alone():
    z = clicks(170)
    other = judge.search_tempo(z, dict(bpm=123.25, T=60 / 123.25, p=0.0))
    assert min(abs(other["bpm"] / 170 - k) for k in (0.5, 1, 2)) < 0.001
    assert judge.search_tempo(z, dict(bpm=170.0, T=60 / 170, p=0.1)) is None
