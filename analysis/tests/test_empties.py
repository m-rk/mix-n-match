"""Bars drawn by hand, and real readings of made-up tracks that player/empties.js has to answer the same way."""
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import empties

FULL = dict(lo=0, bass=0, mid=-2, hi=-2)
BREAK = dict(lo=-30, bass=-30, mid=0, hi=-20)
NO_BASS = dict(FULL, lo=-3, bass=-10)


def track(*parts):
    """(levels, bars) one after another, after 8 quiet bars. The drop is bar 8."""
    rows = [BREAK] * 8 + [levels for levels, n in parts for _ in range(n)]
    return {q: [r[q] for r in rows] for q in FULL}


def test_it_names_the_bar_the_bars_after_the_drop_and_the_band():
    r = empties.empties(track((FULL, 32), (NO_BASS, 16)), 8)
    assert (r["bar"], r["after"], r["bands"]) == (40, 32, ["bass"]) and r["sure"] >= empties.SURE
    r = empties.empties(track((FULL, 32), (dict(FULL, hi=-20), 8), (dict(NO_BASS, hi=-20), 16)), 8)
    assert (r["bar"], r["bands"]) == (40, ["drums"])


@pytest.mark.parametrize("gap", [4, 8, 16, 24, 32])
def test_a_breakdown_before_a_second_drop_is_not_the_end(gap):
    r = empties.empties(track((FULL, 24), (BREAK, gap), (FULL, 24), (NO_BASS, 16)), 8)
    assert r["bar"] == 8 + 24 + gap + 24 and r["sure"] >= empties.SURE
    assert empties.empties(track((FULL, 24), (BREAK, gap), (FULL, 24)), 8)["bar"] is None


def test_a_track_that_stops_dead_never_empties():
    r = empties.empties(track((FULL, 48), (dict.fromkeys(FULL, -30), 6)), 8)
    assert r["bar"] is None and r["bands"] == [] and r["end"] == 56


def test_a_fade_or_a_restless_track_is_unsure():
    fade = [({q: v - 0.8 * k for q, v in FULL.items()}, 1) for k in range(1, 20)]
    assert empties.empties(track((FULL, 32), *fade), 8)["sure"] < empties.SURE
    B = track((FULL, 32), (NO_BASS, 16))
    B["bass"] = [v + 3 * ((k * 7) % 5 - 2) for k, v in enumerate(B["bass"])]
    assert empties.empties(B, 8)["sure"] < empties.SURE


def test_everything_gone_at_once_is_unsure():
    r = empties.empties(track((FULL, 32), (dict(lo=-30, bass=-30, mid=-30, hi=-4), 16)), 8)
    assert r["bar"] == 40 and r["sure"] < empties.SURE


def test_too_little_to_go_on_gives_no_answer():
    assert empties.empties(track((FULL, 8)), 8) is None
    assert empties.empties({q: [-30] * 60 for q in FULL}, 8) is None


def test_answers_kept_beside_the_readings():
    with open(os.path.join(HERE, "empties.json")) as f:
        for t in json.load(f):
            r = empties.empties(t["bars"], t["drop"])
            assert dict(r, sure=round(r["sure"], 4)) == t["says"], t["ending"]
