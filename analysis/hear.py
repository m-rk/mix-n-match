"""The slow part, about 3 seconds a track: turns sound into beats, hits and loudness that judge.py reads.

A small open beat model hears two half-minutes. Everything else covers the whole track.
"""
import numpy as np
import soxr
from scipy.signal import butter, sosfiltfilt

RATE = 22050
HOP = 64  # samples between readings: 2.9 ms
PART = 30  # seconds the beat model hears at a time
BANDS = {"lo": (35, 130), "mid": (300, 3000), "hi": (5000, 10500)}


def model(weights, threads=2):
    import torch
    from beat_this.inference import Audio2Beats

    torch.set_num_threads(threads)
    return Audio2Beats(checkpoint_path=weights, device="cpu")


def _band(y, lo, hi):
    """How sharply one band rises, and how loud it is, every HOP samples."""
    e = sosfiltfilt(butter(2, [lo / (RATE / 2), hi / (RATE / 2)], "band", output="sos"), y) ** 2
    k = np.hanning(HOP * 3 + 1)
    e = np.convolve(e, k / k.sum(), "same")[::HOP]
    level = np.log(e + 1e-7 * max(e.max(), 1e-9))
    return np.maximum(0, np.diff(level, prepend=level[0])).astype("float32"), e.astype("float32")


def hear(y, rate, beat_model):
    y = soxr.resample(np.asarray(y, "float32"), rate, RATE)
    z = dict(dur=len(y) / RATE)
    beats, ones = [], []
    for place in (0.3, 0.68):
        i = int(max(0, min(place * len(y), len(y) - PART * RATE)))
        for out, heard in zip((beats, ones), beat_model(y[i : i + PART * RATE], RATE)):
            out += [t + i / RATE for t in heard if 0.3 < t < PART - 0.3]
    z["beats"], z["ones"] = np.array(beats), np.array(ones)
    for name, (lo, hi) in BANDS.items():
        z["rise_" + name], z["loud_" + name] = _band(y, lo, hi)
    return z
