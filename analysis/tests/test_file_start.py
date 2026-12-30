"""Ticks at known times, in files that start in every way we know of. Each has to land within 1 ms."""
import io
import os
import sys

import numpy as np
import pytest
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from file_start import _crc16, _frame, mp3_start, read, start_of

RATES = 44100, 48000


def ticks(rate):
    y = np.zeros(rate * 8, "float32")
    for k in range(1, 8):
        y[k * rate : k * rate + 60] = np.sin(np.arange(60) * 0.7) * 0.8
    return y


def times(y, rate):
    """When each tick arrives, in seconds."""
    y = np.abs(y)
    out = []
    for k in range(1, 8):
        a = int((k - 0.2) * rate)
        part = y[a : a + int(0.4 * rate)]
        out.append((a + int(np.argmax(part > 0.3 * part.max()))) / rate)
    return np.array(out)


def mp3(rate, stereo=False, mode="CONSTANT"):
    y = ticks(rate)
    f = io.BytesIO()
    sf.write(f, np.stack([y, y], 1) if stereo else y, rate, format="MP3", bitrate_mode=mode)
    return f.getvalue()


def parts(b):
    i = 0
    if b[:3] == b"ID3":
        i = 10 + (b[6] << 21 | b[7] << 14 | b[8] << 7 | b[9])
    n = _frame(b, i)[0]
    tag = max(b.find(b"Info", i, i + n), b.find(b"Xing", i, i + n))
    return i, n, tag, b.find(b"LAME", i, i + n)


def variant(b, name):
    i, n, tag, enc = parts(b)
    c = bytearray(b)
    if name == "no information frame":
        return bytes(c[i + n :])
    if name == "no encoder part":
        c[enc : enc + 36] = bytes(36)
    if name == "other encoder name":
        c[enc : enc + 9] = b"Lavc60.31"
    if name == "checksum zero":
        c[enc + 34 : enc + 36] = b"\0\0"
    if name == "picture in front":
        size = 300000
        head = b"ID3\3\0\0" + bytes([size >> 21 & 127, size >> 14 & 127, size >> 7 & 127, size & 127])
        c = bytearray(head + b"\xff\xfb\x90\x00" * (size // 4)) + c[i:]
    if name == "stray bytes in front":
        c = bytearray(b"\0\xff\xfb\x07" * 50) + c[i:]
    return bytes(c)


KINDS = {
    "as written": "info+delay",
    "no information frame": "plain",
    "no encoder part": "info",
    "other encoder name": "info+delay, checksum wrong",
    "checksum zero": "info+delay, checksum wrong",
    "picture in front": "info+delay",
    "stray bytes in front": "info+delay",
}


@pytest.mark.parametrize("rate", RATES)
@pytest.mark.parametrize("name", KINDS)
@pytest.mark.parametrize("stereo,mode", [(False, "CONSTANT"), (True, "CONSTANT"), (True, "VARIABLE")])
def test_mp3_ticks_land_where_the_start_says(tmp_path, rate, name, stereo, mode):
    p = tmp_path / "a.mp3"
    p.write_bytes(variant(mp3(rate, stereo, mode), name))
    y, r, s = read(str(p))
    assert s.kind == KINDS[name]
    assert r == rate and 8 * rate <= len(y) < 8 * rate + 3000
    assert np.abs(times(y, r) - np.arange(1, 8)).max() < 0.001


@pytest.mark.parametrize("rate", RATES)
def test_shift_matches_a_player_that_skips_nothing(tmp_path, rate):
    """Hide the information frame's name, and the decoder plays it as sound and keeps the padding."""
    b = bytearray(mp3(rate))
    s = mp3_start(bytes(b))
    _, _, tag, _ = parts(b)
    whole = bytearray(b)
    whole[tag : tag + 4] = b"Zzzz"
    for c, info in ((bytes(whole), True), (bytes(b[s.skip :]), False)):
        y, r = sf.read(io.BytesIO(c), dtype="float32")  # may stop early, so look at the first tick only
        first = int(np.argmax(np.abs(y) > 0.3 * np.abs(y).max())) / r
        assert abs(first - 1 - s.shift(info=info)) < 0.001
    assert round(s.shift() * rate) == 1105 and round(s.shift(info=True) * rate) == 2257


def test_checksum_is_the_standard_one():
    assert _crc16(b"123456789") == 0xBB3D


def test_wav_is_exact(tmp_path):
    p = tmp_path / "a.wav"
    sf.write(p, ticks(44100), 44100)
    y, r, s = read(str(p))
    assert s.shift(info=True) == 0 and np.abs(times(y, r) - np.arange(1, 8)).max() < 0.001


def test_not_an_mp3(tmp_path):
    p = tmp_path / "a.mp3"
    p.write_bytes(b"not music " * 5000)
    with pytest.raises(ValueError):
        start_of(str(p))


@pytest.mark.parametrize("rate", RATES)
@pytest.mark.parametrize("how", ["edit list", "iTunes note"])
def test_m4a(tmp_path, rate, how):
    """Needs PyAV to make and decode AAC. It isn't one of our requirements: its download holds GPL parts."""
    av = pytest.importorskip("av")
    p = str(tmp_path / "a.m4a")
    with av.open(p, "w") as f:
        st = f.add_stream("aac", rate=rate, layout="mono", bit_rate=192000)
        fr = av.AudioFrame.from_ndarray(ticks(rate)[None], format="fltp", layout="mono")
        fr.sample_rate, fr.pts = rate, 0
        for x in (fr, None):
            for q in st.encode(x):
                f.mux(q)

    def everything(path):  # every sample in the file, padding included
        with av.open(path, options={"ignore_editlist": "1"}) as f:
            st = f.streams.audio[0]
            st.codec_context.flags2 |= av.codec.context.Flags2.skip_manual
            y = np.concatenate([x.to_ndarray()[0] for x in f.decode(st)])
        return y[:, None], rate

    raw = everything(p)[0][:, 0]
    if how == "iTunes note":
        s0 = start_of(p)
        b = bytearray(open(p, "rb").read())
        i = b.find(b"elst")
        b[i : i + 4] = b"free"
        note = b"iTunSMPB\0\0\0\0data 00000000 %08X 00000000 0000000000000000 " % s0.padding
        b += len(note).to_bytes(4, "big").rjust(4, b"\0") + b"free" + note
        open(p, "wb").write(b)
    s = start_of(p)
    assert s.known and s.padding >= 1024
    late = times(raw, rate) - np.arange(1, 8)
    assert np.abs(late - s.shift()).max() < 0.001
