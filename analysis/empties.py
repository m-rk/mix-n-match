"""Finds where a track starts to empty for good after its drop, so it can be mixed out there.

It reads the bar-by-bar levels from judge.bars() and a drop, and never a hot cue. player/empties.js is the same rule
for the page, and tests/empties.json holds both to the same answers.

A band has emptied at the first bar after which it never gets back near its usual level. A breakdown before a second
drop comes back, so it isn't an ending. The answer is the first band to go.
"""

BANDS = {"bass": ("bass", 2.5), "drums": ("hi", 2.5), "music": ("mid", 4.0)}  # our name: judge's name, least dB that counts
CLOSE = 1.0  # dB under its usual level that still counts as full
LEAST = 4  # bars that have to be left. With fewer, the track just stops
GONE = 12.0  # dB lost that leaves nothing of a band
SURE = 0.8


def middle(v):
    v = sorted(v)
    return (v[len(v) // 2] + v[(len(v) - 1) // 2]) / 2


def mean(v):
    return sum(v) / len(v)


def last_bar(B, drop):
    """Where the sound stops. Silence and the last ring aren't something to mix over."""
    n = len(B["lo"])
    while n > drop and max(B[q][n - 1] for q in ("lo", "mid", "hi")) < -18:
        n -= 1
    return n


def full_bars(B, drop, end):
    """The bars with bass, drums and music all near their best."""
    top = {q: sorted(B[q][drop:end])[int((end - drop) * 0.7)] for q in ("bass", "hi")}
    both = [b for b in range(drop, end) if B["bass"][b] > top["bass"] - 6 and abs(B["hi"][b] - top["hi"]) < 4]
    music = sorted(B["mid"][b] for b in both)[int(len(both) * 0.7)] if both else 0.0  # after a short drop, a long bare ending isn't full
    return [b for b in both if B["mid"][b] > music - 6]


def loss(v, full, floor, drop, end):
    """Where this band goes for good, or None. Each bar is held against the same bar of a four-bar phrase, as basslines move."""
    whole = middle([v[f] for f in full])

    def usual(bars):
        return [middle([v[f] for f in bars if f % 4 == k] or [whole]) for k in range(4)]

    want = usual(full)
    rest = middle([abs(v[f] - want[f % 4]) for f in full])  # how much it moves from bar to bar while it's full
    need = min(8.0, max(floor, 4 * rest))  # a restless band has to lose more
    under = lambda b, w: w[b % 4] - v[b]
    b = end - 1
    while b >= drop and mean([under(k, want) for k in range(max(drop, b - 3), b + 1)]) > need:
        b -= 1
    if b < drop + 4 or end - 1 - b < LEAST - 1:
        return None
    before = [f for f in full if f <= b - 2][-24:]
    want = usual(before) if len(before) >= 8 else want
    s = b + 1  # the exact bar: back over bars already low, then on over bars still full
    while s > drop + 4 and under(s - 1, want) > CLOSE:
        s -= 1
    while s < end - LEAST and under(s, want) <= CLOSE:
        s += 1
    if (s - drop) % 4 == 1 and v[s - 1] > want[(s - 1) % 4] + 1:  # a crash rings over the first empty bar
        s -= 1
    went = [under(k, want) for k in range(s, end)]
    size = middle(went)
    slow = next((k for k, x in enumerate(went) if x >= min(need, size) * 0.8), len(went))
    least = min(mean(went[k : k + 4]) for k in range(1, max(2, len(went) - 3)))  # how close it ever comes to being back
    sinks = mean(went[4:8]) / max(0.5, mean(went[1:4])) if len(went) >= 8 else 1.0  # over 1, it's still falling after four bars: a fade
    return dict(bar=s, size=size, need=need, slow=slow, least=least, sinks=sinks, rest=rest)


def ramp(x, none, all):
    return min(1.0, max(0.0, (x - none) / (all - none)))


def certainty(x, found, full, drop):
    """How sure one band's answer is, from 0 to 1. Each doubt takes a share away."""
    k = x["bar"]
    clear = ramp(min(x["size"], 1.5 * x["least"]) / x["need"], 0.8, 2.0)  # well past the least loss, and never nearly back
    before = ramp(len([f for f in full if k - 8 <= f < k]) / 8, 0.0, 0.6)  # straight from full. After a breakdown, it may have gone sooner
    sinks = max(y["sinks"] for y in found if y["bar"] <= k + 6)
    sudden = (1 - 0.12 * min(4, x["slow"])) * (1 - 0.4 * ramp(sinks, 1.4, 2.0))  # a slow fade has no exact bar
    calm = 1 - 0.35 * ramp(x["rest"], 0.6, 1.2)  # in a restless track the exact bar is a guess
    line = 1.0 if (k - drop) % 4 == 0 else 0.93  # most tracks change on a line of four bars
    return 0.97 * (0.4 + 0.6 * clear) * (0.5 + 0.5 * before) * sudden * calm * line


def empties(B, drop):
    """Where the track starts to empty: the bar, bars from the drop, the bands that thin out and how sure it is.

    bar is None when it plays on in full until it stops. The whole answer is None when the track can't be read.
    """
    B = {q: [float(x) for x in B[q]] for q in ("lo", "bass", "mid", "hi")}
    end = last_bar(B, drop)
    full = full_bars(B, drop, end) if end - drop >= 12 else []
    if len(full) < 8:
        return None
    found = [dict(x, band=n) for n, (q, floor) in BANDS.items() for x in [loss(B[q], full, floor, drop, end)] if x]
    if not found:
        still = len([f for f in full if f >= end - 8]) / 8
        return dict(bar=None, after=None, bands=[], sure=0.95 * ramp(still, 0.0, 0.75), end=end)
    first = min(x["bar"] for x in found)
    together = [x for x in found if x["bar"] <= first + 1]  # went within a bar of each other. The clearest one gives the bar
    x = max(together, key=lambda x: certainty(x, found, full, drop))
    sure = certainty(x, found, full, drop)
    if {x["band"] for x in together if x["size"] >= GONE} >= {"bass", "music"}:
        sure *= 0.7  # it's already empty here, so it most likely began earlier with something we can't hear, such as the kick
    return dict(bar=x["bar"], after=x["bar"] - drop, bands=[x["band"] for x in together], sure=sure, end=end)
