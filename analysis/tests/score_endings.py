"""Scores empties.py against the right answers: score_endings.py [-v] FILES... (heard .npz with the .json beside each).

The grid and the first drop are given, as a DJ's own library gives them, so this scores the rule and nothing before it.
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import empties
import judge


def bars_of(z, t):
    """The bars as judge.py measures them on the right grid, and how many come before the track's own bar 1."""
    g = t["beats"]
    T = (g[-1] - g[0]) / (len(g) - 1)
    edge, B = judge.bars(z, dict(T=T, p=g[0]), 0)
    return edge, B, round((g[0] - edge[0]) / (4 * T))


def one(f):
    with open(f[:-4] + ".json") as h:
        t = json.load(h)
    edge, B, skip = bars_of(dict(np.load(f)), t)
    r = empties.empties(B, t["first"] + skip) or dict(bar=None, bands=[], sure=0.0)
    got = None if r["bar"] is None else r["bar"] - skip
    want = t["empties"]
    right = got is None if want is None else got is not None and abs(got - want) <= 1
    return dict(name=os.path.basename(f)[:-4], case=t["case"], style=t["style"], want=want, got=got, sure=r["sure"], right=right,
                band=right and (want is None or any(b in t["band"] for b in r["bands"])), heard=" and ".join(r["bands"]), should=t["band"])


def main(files, verbose):
    R = [one(f) for f in files]
    wrong = [r for r in R if not r["right"]]
    ends = [r for r in R if r["want"] is not None and r["right"]]
    print(f"{len(R)} tracks. Right within a bar: {len(R) - len(wrong)}, to the bar: {sum(r['got'] == r['want'] for r in R)}")
    print(f"Of {len(wrong)} misses, {sum(r['sure'] < empties.SURE for r in wrong)} marked unsure. Unsure but right: {sum(r['sure'] < empties.SURE for r in R if r['right'])}")
    print(f"The band that went is among those named: {sum(r['band'] for r in ends)} of {len(ends)}")
    for r in sorted(R, key=lambda r: (r["right"], r["sure"])):
        if verbose or not r["right"]:
            print(f"  {r['name']} {r['case']:13} {r['style']:8} {'right' if r['right'] else 'WRONG'} bar {r['want']} got {r['got']}, {r['sure']:.2f} sure, {r['heard']} (should be {r['should']})")


if __name__ == "__main__":
    main([a for a in sys.argv[1:] if a != "-v"], "-v" in sys.argv)
