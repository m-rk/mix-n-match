"""Scores judge.py against the right answers: score.py [-v] FILES... (heard .npz with the .json beside each)."""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import judge

SURE = 0.8


def one(f):
    z = dict(np.load(f))
    with open(f[:-4] + ".json") as h:
        t = json.load(h)
    r, q = judge.judge(z), dict(name=os.path.basename(f)[:-4], case=t["style"], drift=t["drift"], truth=t)
    if r is None:
        return dict(q, bpm=False)
    T, beats = r["T"], np.array(t["beats"])
    q["got"], q["bpm"] = r, abs(r["bpm"] - t["bpm"]) <= 0.05
    ratio = r["bpm"] / t["bpm"]
    q["octave"] = "halved" if abs(ratio - 0.5) < 0.01 else "doubled" if abs(ratio - 2) < 0.04 else ""
    off = (beats - r["p"] + T / 2) % T - T / 2
    q["grid"] = float(np.percentile(np.abs(off), 95) * 1000)
    q["one"] = bool(q["bpm"] and abs(((r["p"] + r["one"] * T - beats[0]) / T + 2) % 4 - 2) < 0.25)
    near = lambda a, b: abs(a - b) < 0.1
    got, true = [d["time"] for d in r["drops"]], t["drops"]
    if true:
        q["first"] = bool(r["best"] and near(r["best"][0]["time"], true[0]))  # our first choice, claimed or not
        q["three"] = any(near(d["time"], true[0]) for d in r["best"])
        q["all"] = len(got) == len(true) and all(map(near, got, true))
    else:
        q["first"] = q["three"] = q["all"] = not got
    q["claimed"], q["claim_right"] = bool(got), bool(got and true and near(got[0], true[0]))
    q["start"] = None if not true else r["start"] is not None and near(r["start"], t["start"])
    return q


def main(files, verbose):
    R = [one(f) for f in files]
    S = [r for r in R if not r["drift"]]
    n = lambda k, rows=S: sum(bool(r.get(k)) for r in rows)
    print(f"{len(R)} tracks, {len(S)} with a steady tempo")
    wrong = [r for r in S if not r["bpm"]]
    unsure = sum(r["got"].get("bpm_sure", 1) < SURE for r in wrong if "got" in r)
    print(f"BPM right {n('bpm')}, halved {sum(r['octave'] == 'halved' for r in S)}, doubled {sum(r['octave'] == 'doubled' for r in S)}. "
          f"Of {len(wrong)} misses, {unsure} marked unsure. Unsure but right: {sum(r['bpm'] and r['got'].get('bpm_sure', 1) < SURE for r in S)}")
    print(f"grid within 10 ms {sum(r.get('grid', 99) < 10 for r in S)}, beat 1 {n('one')}")
    none = [r for r in S if not r["truth"]["drops"]]
    print(f"first drop {n('first')}, in the best three {n('three')}, every drop {n('all')}. No drop in {len(none)}, and one claimed in {sum(not r['first'] for r in none)}")
    print(f"first drop claimed, so at least 80% sure: {n('claimed')}, and right on {n('claim_right')} of those")
    ok = [r for r in S if r["truth"]["drops"] and r.get("first")]
    print(f"start {n('start')} of {sum(bool(r['truth']['drops']) for r in S)}. Where the first drop is right: {n('start', ok)} of {len(ok)}")
    if verbose:
        for r in S:
            g, t = r.get("got"), r["truth"]
            if g and not (r["bpm"] and r["first"] and r["one"] and r["start"] is not False):
                print(f"  {r['name']} ({r['case']}) BPM {t['bpm']} got {g['bpm']:.2f} | beat 1 {r['one']} | start {t['start']} got {g['start']}"
                      f" | drops {[round(x, 1) for x in t['drops']]} got {[(round(d['time'], 1), round(d['sure'], 2)) for d in g['best']]}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "-v"]
    main(args, "-v" in sys.argv)
