"""Where the music really begins in a sound file.

MP3 and AAC encoders add a little silence in front of the music, and an MP3 often opens with an
information frame that holds no sound. Players differ on whether they skip these, so two programs can
disagree by 25 to 51 ms about the same beat. This reads the file's own bytes to work out how much is there.

read() gives the sound with zero at the first sample of the music, whatever the file's start looks like.
Start.padding and Start.info turn that into the time another player would show.
"""
import io
import os
import struct
import subprocess
import tempfile
from dataclasses import dataclass

import soundfile as sf

MP3_DECODER_DELAY = 529  # samples every MP3 decoder adds
USUAL_MP3_DELAY = 576  # what the most used encoder adds, for files that don't say
RATES = {3: (44100, 48000, 32000), 2: (22050, 24000, 16000), 0: (11025, 12000, 8000)}
KBPS_1 = (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320)
KBPS_2 = (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160)


@dataclass
class Start:
    kind: str  # plain, info, info+delay, info+delay, checksum wrong, m4a, exact
    rate: int
    padding: int = 0  # samples of silence in front of the music once decoded
    info: int = 0  # samples a player adds if it plays the information frame as sound
    known: bool = True  # False when the file doesn't say, and the usual padding is assumed
    skip: int = 0  # bytes before the first frame with sound

    def shift(self, padding=True, info=False):
        """Seconds to add to our times for a player that keeps the padding, and maybe the information frame."""
        return (self.padding * padding + self.info * info) / self.rate


def _frame(b, i):
    """MPEG layer 3 frame header at i: (bytes long, sample rate, samples, side info bytes), or None."""
    if i + 4 > len(b) or b[i] != 0xFF or b[i + 1] & 0xE0 != 0xE0:
        return None
    version, layer = b[i + 1] >> 3 & 3, b[i + 1] >> 1 & 3
    kbps, rate = b[i + 2] >> 4, b[i + 2] >> 2 & 3
    if version == 1 or layer != 1 or kbps in (0, 15) or rate == 3:
        return None
    first, mono = version == 3, b[i + 3] >> 6 == 3
    hz = RATES[version][rate]
    size = (144000 if first else 72000) * (KBPS_1 if first else KBPS_2)[kbps] // hz + (b[i + 2] >> 1 & 1)
    side = (17 if mono else 32) if first else (9 if mono else 17)
    return size, hz, 1152 if first else 576, side


def _next_frame(b, i, reach):
    """First real frame from i on: one that's followed by another like it."""
    for k in range(i, min(len(b), i + reach)):
        f = _frame(b, k)
        if f:
            g = _frame(b, k + f[0])
            if g and g[1] == f[1]:
                return k
    return None


def _count_frames(b, i):
    n = 0
    while i is not None and i < len(b):
        f = _frame(b, i)
        if f:
            n, i = n + 1, i + f[0]
        else:
            i = _next_frame(b, i, 1 << 16)
    return n


def _with_true_start(b, s):
    """The same sound behind an information frame that's right.

    The decoder skips the padding that frame gives and trusts its count of frames. Without the count it
    guesses the length from the first frame, and can stop well short in a file whose bitrate varies.
    """
    h = bytearray(b[s.skip : s.skip + 4])
    h[1] |= 1  # no frame checksum
    h[2] = h[2] & 0x0C | (0x90 if h[1] >> 3 & 3 == 3 else 0xC0)  # 128 kbit/s: room for the whole note
    size, _, _, side = _frame(h, 0)
    delay = s.padding - MP3_DECODER_DELAY
    note = b"Info" + struct.pack(">II", 1, _count_frames(b, s.skip))
    note += b"LAME3.100" + bytes(12) + bytes([delay >> 4, (delay & 15) << 4, 0]) + bytes(10)
    head = bytes(h) + bytes(side) + note
    head += struct.pack(">H", _crc16(head))
    return head + bytes(size - len(head)) + b[s.skip :]


def _crc16(data):
    """The checksum the information frame carries for itself."""
    c = 0
    for x in data:
        c ^= x
        for _ in range(8):
            c = c >> 1 ^ 0xA001 if c & 1 else c >> 1
    return c


def mp3_start(b):
    i = 0
    while b[i : i + 3] == b"ID3" and len(b) > i + 10:
        n = b[i + 6] << 21 | b[i + 7] << 14 | b[i + 8] << 7 | b[i + 9]
        i += 10 + n + (10 if b[i + 5] & 16 else 0)
    i = _next_frame(b, i, 1 << 20)
    if i is None:
        raise ValueError("no MP3 frames found")
    f = _frame(b, i)
    size, rate, samples, side = f
    usual = USUAL_MP3_DELAY + MP3_DECODER_DELAY
    at = i + 4 + side
    if b[i + 36 : i + 40] == b"VBRI":
        return Start("info", rate, usual, samples, False, i + size)
    if b[at : at + 4] not in (b"Xing", b"Info"):
        return Start("plain", rate, usual, 0, False, i)
    flags = b[at + 7]
    e = at + 8 + 4 * (flags & 1) + 4 * (flags >> 1 & 1) + 100 * (flags >> 2 & 1) + 4 * (flags >> 3 & 1)
    if not b[e : e + 4].strip(b"\0") or e + 36 > i + size:
        return Start("info", rate, usual, samples, False, i + size)
    delay = b[e + 21] << 4 | b[e + 22] >> 4
    right = struct.unpack(">H", b[e + 34 : e + 36])[0] == _crc16(b[i : e + 34])
    kind = "info+delay" if right else "info+delay, checksum wrong"
    return Start(kind, rate, delay + MP3_DECODER_DELAY, samples, delay > 0, i + size)


def _boxes(b, i, end):
    while i + 8 <= end:
        n, name, head = struct.unpack(">I", b[i : i + 4])[0], b[i + 4 : i + 8], 8
        if n == 1:
            n, head = struct.unpack(">Q", b[i + 8 : i + 16])[0], 16
        n = n or end - i
        if n < head:
            return
        yield name, i + head, min(end, i + n)
        i += n


def _find(b, path, i=0, end=None):
    end = len(b) if end is None else end
    for name, a, z in _boxes(b, i, end):
        if name == path[0]:
            if len(path) == 1:
                yield a, z
            else:
                yield from _find(b, path[1:], a, z)


def m4a_start(b):
    """AAC's padding comes from the file's edit list, or else from the note iTunes leaves."""
    for t0, t1 in _find(b, [b"moov", b"trak"]):
        kinds = [b[a + 8 : a + 12] for a, _ in _find(b, [b"mdia", b"hdlr"], t0, t1)]
        if kinds != [b"soun"]:
            continue
        a, _ = next(_find(b, [b"mdia", b"mdhd"], t0, t1))
        rate = struct.unpack(">I", b[a + (20 if b[a] else 12) :][:4])[0]
        for a, _ in _find(b, [b"edts", b"elst"], t0, t1):
            wide, n = b[a], struct.unpack(">I", b[a + 4 : a + 8])[0]
            for k in range(n):
                at = a + 8 + k * (20 if wide else 12)
                media = struct.unpack(">q", b[at + 8 : at + 16])[0] if wide else struct.unpack(">i", b[at + 4 : at + 8])[0]
                if media >= 0:
                    return Start("m4a", rate, media, 0, True)
        i = b.find(b"iTunSMPB")
        if i > 0:
            words = b[i : i + 200].split(b" 00000000 ", 1)
            if len(words) == 2:
                return Start("m4a", rate, int(words[1].split()[0], 16), 0, True)
        return Start("m4a", rate, 2112, 0, False)
    raise ValueError("no sound track found")


def start_of(path):
    kind = os.path.splitext(path)[1].lower()
    if kind in (".m4a", ".mp4", ".aac"):
        with open(path, "rb") as f:
            return m4a_start(f.read())
    if kind == ".mp3":
        with open(path, "rb") as f:
            return mp3_start(f.read())
    return Start("exact", sf.info(path).samplerate)


def _afconvert(path):
    """macOS's own converter. It skips AAC's padding by itself."""
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, "a.wav")
        subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16", path, out], check=True, timeout=120,
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return sf.read(out, dtype="float32", always_2d=True)


def read(path, m4a=_afconvert):
    """(sound as one channel, sample rate, Start). Zero is the first sample of the music."""
    s = start_of(path)
    if s.kind == "m4a":
        y, rate = m4a(path)
        return y.mean(1), rate, s
    if s.kind == "exact":
        y, rate = sf.read(path, dtype="float32", always_2d=True)
        return y.mean(1), rate, s
    with open(path, "rb") as f:
        b = f.read()
    y, rate = sf.read(io.BytesIO(_with_true_start(b, s)), dtype="float32", always_2d=True)
    return y.mean(1), rate, s
