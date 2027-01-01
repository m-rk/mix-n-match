"""Puts what you accepted into a made-up rekordbox library, and takes it back.

The library is a file in rekordbox's own XML format, marked as made up: its PRODUCT is called MADE_UP. Any other file is
refused, so a real one can't be written by mistake. rekordbox's database is never opened.

Only the tracks you accepted something for are touched, and everything else stays byte for byte the same. Each time, the
file as it was is kept first, in a folder beside it, so the last send can be undone, also after a restart.
"""
import hashlib
import json
import math
import os
import re
import shutil
import threading
import time
from xml.parsers import expat

MADE_UP = "Made-up library"
MOST = 2000  # changes in one send
ATTRIBUTE = re.compile(rb"""\s+([\w:.-]+)\s*=\s*("[^"]*"|'[^']*')""")
# Why something wasn't sent, as the page says it
WHY = dict(gone="It isn’t in the library", other="The library has something else there now", locked="Locked in rekordbox", full="All eight hot cues are in use",
           loop="That cue is a loop", used="That cue is already in use", odd="It doesn’t fit the track", sent="Already sent")


class Refused(Exception):
    """Nothing was changed. The reason is fit to show."""


def same(a, b, by=0.0021):
    return abs(a - b) < by


def fine(*v):
    return all(type(x) in (int, float) and math.isfinite(x) for x in v)


def tag_end(data, at):
    """Just past the > of the tag that starts here. A > inside quotes doesn't count."""
    quote = None
    for i in range(at, len(data)):
        c = data[i:i + 1]
        if quote:
            quote = None if c == quote else quote
        elif c in (b'"', b"'"):
            quote = c
        elif c == b">":
            return i + 1
    raise Refused("The library can’t be read")


def put(tag, **values):
    """The same tag with these attributes changed, or added at its end."""
    for name, v in values.items():
        v = str(v).encode()
        at = tag.index(b" ") if b" " in tag else len(tag)
        for m in ATTRIBUTE.finditer(tag, at):
            if m[1] == name.encode():
                tag = tag[:m.start(2)] + b'"' + v + b'"' + tag[m.end(2):]
                break
        else:
            close = len(tag) - (2 if tag.endswith(b"/>") else 1)
            tag = tag[:close].rstrip() + b" " + name.encode() + b'="' + v + b'"' + tag[close:]
    return tag


class Track:
    """One track of the library, and where each part of it is in the file."""

    def __init__(self, start, attrs):
        self.start, self.attrs, self.parts = start, attrs, []  # parts: [tag name, attributes, start, end]

    def grid(self):
        return sorted([float(a["Inizio"]), float(a["Bpm"]), int(float(a.get("Battito", 1)))] for n, a, *_ in self.parts if n == "TEMPO")

    def hot(self):
        """Hot cues by number, 0 for A: the parts that set each."""
        out = {}
        for p in self.parts:
            if p[0] == "POSITION_MARK" and 0 <= int(float(p[1].get("Num", -1))) <= 7:
                out.setdefault(int(float(p[1]["Num"])), []).append(p)
        return out


def read(data, wanted):
    """(the product's name, {track number: [Track]}, the numbers in a playlist called Analysis Lock)."""
    if b"\0" in data[:200]:
        raise Refused("The library can’t be read")
    product, found, locked, way, here, lists = [None], {}, set(), [], [None], []
    p = expat.ParserCreate()

    def start(name, a):
        way.append(name)
        if name == "PRODUCT" and product[0] is None:
            product[0] = a.get("Name")
        elif name == "TRACK" and way[-2:-1] == ["COLLECTION"]:
            if a.get("TrackID") in wanted:
                here[0] = Track(p.CurrentByteIndex, a)
                found.setdefault(a["TrackID"], []).append(here[0])
        elif name == "NODE":
            lists.append(a.get("Type") == "1" and a.get("KeyType") == "0" and is_lock(a.get("Name")))
        elif name == "TRACK" and lists and lists[-1]:
            locked.add(a.get("Key"))
        elif here[0] and way[-2] == "TRACK":
            here[0].parts.append([name, a, p.CurrentByteIndex, None])

    def end(name):
        at, t = p.CurrentByteIndex, here[0]
        way.pop()
        if name == "NODE":
            lists.pop()
        if not t:
            return
        if name == "TRACK":
            t.close = at if data[at:at + 2] == b"</" else None  # None for <TRACK ... />
            here[0] = None
        elif way[-1] == "TRACK":
            t.parts[-1][3] = tag_end(data, at if data[at:at + 2] == b"</" else t.parts[-1][2])

    p.StartElementHandler, p.EndElementHandler = start, end
    try:
        p.Parse(data, True)
    except expat.ExpatError:
        raise Refused("The library can’t be read") from None
    return product[0], found, locked


def is_lock(name):
    return (name or "").strip().casefold() == "analysis lock"


def change(data, t, kind, v, was, put_here):
    """The edits for one accepted suggestion, as (start, end, new bytes), or the key of WHY it can't be done.

    `was` is the track as the page knew it: its grid and its cues, with what has been sent since.
    `put_here` is where this same send has already put a cue of this track, by number, and is added to.
    """
    hot, grid = t.hot(), t.grid()
    if kind in ("bpm", "grid"):
        if len(grid) != len(was["grid"]) or any(not (same(a[0], b[0]) and same(a[1], b[1]) and a[2] == b[2]) for a, b in zip(grid, was["grid"])):
            return "other"
        rows = [p for p in t.parts if p[0] == "TEMPO"]
        if kind == "grid" and "beats" in v:
            n = v["beats"]
            if n not in (-1, 1, 2):
                return "odd"
            return [(p[2], tag_end(data, p[2]), put(data[p[2]:tag_end(data, p[2])], Battito=(int(float(p[1].get("Battito", 1))) - 1 - n) % 4 + 1)) for p in rows]
        bpm, at, one = v.get("to") if kind == "bpm" else v.get("bpm"), v.get("from"), v.get("one")
        if not fine(bpm, at, one) or not 20 <= bpm <= 400 or not 0 <= at < 60 or one not in (1, 2, 3, 4) or not rows:
            return "odd"
        first, end = rows[0], tag_end(data, t.start)
        edits = [(first[2], tag_end(data, first[2]), put(data[first[2]:tag_end(data, first[2])], Inizio=f"{at:.3f}", Bpm=f"{bpm:.2f}", Battito=int(one)))]
        edits += [(p[2], p[3], b"") for p in rows[1:]]
        return edits + ([(t.start, end, put(data[t.start:end], AverageBpm=f"{bpm:.2f}"))] if "AverageBpm" in t.attrs else [])
    # The rest are cues, and only ever A and C. A full track never has one added or moved
    if len(hot) >= 8:
        return "full"
    places = {n: float(p[0][1]["Start"]) for n, p in hot.items()}
    for n, letter in ((0, "A"), (2, "C")):
        if (n in places) != (letter in was["cues"]) or n in places and not same(places[n], was["cues"][letter]):
            return "other"
    want = {0: v.get("a"), 2: v.get("c")} if kind == "drop" else {0 if kind == "start" else 2: v.get("to")}
    want = {n: x for n, x in want.items() if x is not None}
    if not want or not fine(*want.values()) or any(not 0 <= x < 36000 for x in want.values()):
        return "odd"
    if want.keys() & put_here.keys():
        return "used"
    after = {**places, **put_here, **want}
    if kind == "drop" and (2 not in want or 0 not in after) or 0 in after and 2 in after and after[0] >= after[2]:
        return "odd"
    edits = []
    for n, x in want.items():
        if n in hot:
            p = hot[n][0]
            if kind == "drop":
                return "used"
            if len(hot[n]) > 1 or p[1].get("Type", "0") != "0":
                return "loop"
            edits.append((p[2], tag_end(data, p[2]), put(data[p[2]:tag_end(data, p[2])], Start=f"{x:.3f}")))
        else:
            new = f'<POSITION_MARK Name="" Type="0" Start="{x:.3f}" Num="{n}"/>'.encode()
            if t.close is None:
                return "odd"
            edits.append((t.close, t.close, new))
    put_here.update(want)
    return edits


class Sender:
    """The made-up library, what has been sent to it, and the way back."""

    def __init__(self, file, export):
        self.file, self.one = os.path.realpath(file), threading.RLock()
        self.folder = self.file + ".sent"
        if os.path.exists(export) and os.path.samefile(self.file, export):
            raise Refused("That’s the export itself, which is never written to")
        self._made_up(self._data())
        self.steps = self._load()

    def _data(self):
        try:
            with open(self.file, "rb") as f:
                return f.read()
        except OSError:
            raise Refused("The library can’t be read") from None

    @staticmethod
    def _made_up(data, wanted=()):
        name, found, locked = read(data, set(wanted))
        if name != MADE_UP:
            raise Refused("That library isn’t marked as made up, so it’s left alone")
        return found, locked

    def _load(self):
        try:
            with open(os.path.join(self.folder, "steps.json")) as f:
                steps = json.load(f)["steps"]
            for s in steps:
                if not re.fullmatch(r"\d+\.xml", s["kept"]) or not isinstance(s["what"], list):
                    raise ValueError
        except FileNotFoundError:
            return []
        except (OSError, ValueError, KeyError, TypeError):
            raise Refused("The list of what was sent can’t be read, so nothing more is sent") from None
        if steps and steps[-1]["before"] == hashlib.sha256(self._data()).hexdigest():
            steps.pop()  # it stopped after noting this one and before writing it
        return steps

    def _write(self, file, data):
        with open(file + ".new", "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        if os.path.exists(file):
            shutil.copymode(file, file + ".new")
        os.replace(file + ".new", file)

    def _note(self, steps):
        self._write(os.path.join(self.folder, "steps.json"), json.dumps(dict(steps=steps)).encode())

    def of(self, num):
        """What this track has been sent and still has: {kind: value}."""
        with self.one:
            return {kind: v for s in self.steps for n, kind, v in s["what"] if n == num}

    def every(self):
        """What each track has been sent and still has: {track number: {kind: value}}."""
        with self.one:
            out = {}
            for s in self.steps:
                for n, kind, v in s["what"]:
                    out.setdefault(n, {})[kind] = v
            return out

    def last(self):
        with self.one:
            return len(self.steps[-1]["what"]) if self.steps else 0

    def _was(self, track):
        """The track as the export had it, with what has been sent since."""
        was = dict(grid=track["grid"], cues=dict(track["cues"]))
        for kind, v in self.of(track["id"]).items():
            if kind in ("start", "cue"):
                was["cues"]["A" if kind == "start" else "C"] = v["to"]
            elif kind == "drop":
                was["cues"].update({k.upper(): v[k] for k in ("a", "c") if k in v})
        return was

    def send(self, items, locked):
        """Send [(track, kind, value)]. Returns what wasn't sent, as {index: why}. One step to undo, however many there are."""
        with self.one:
            data, no, edits, what, done = self._data(), {}, [], [], set()
            cues = {}
            found, more = self._made_up(data, {t["id"] for t, *_ in items})
            for i, (track, kind, v) in enumerate(items):
                num, here = track["id"], found.get(track["id"], [])
                if (num, kind) in done or kind in self.of(num):
                    no[i] = WHY["sent"]
                elif len(here) != 1 or here[0].attrs.get("Location") != track["place"]:
                    no[i] = WHY["gone"]
                elif num in locked or num in more:
                    no[i] = WHY["locked"]
                else:
                    try:
                        e = change(data, here[0], kind, v, self._was(track), cues.setdefault(num, {}))
                    except (ValueError, KeyError, TypeError, OverflowError):
                        e = "odd"
                    if isinstance(e, str) or any(a < z and x < b for a, b, _ in e for x, z, _ in edits):  # two can't change the same spot at once
                        no[i] = WHY[e if isinstance(e, str) else "odd"]
                        continue
                    edits += e
                    what.append([num, kind, v])
                    done.add((num, kind))
            if not what:
                return no
            new = data
            for a, b, x in sorted(edits, key=lambda e: e[:2], reverse=True):
                new = new[:a] + x + new[b:]
            self._check(found, new, what)
            try:
                os.makedirs(self.folder, mode=0o700, exist_ok=True)
                n = 1 + max([int(f[:-4]) for f in os.listdir(self.folder) if re.fullmatch(r"\d+\.xml", f)], default=0)
                self._write(os.path.join(self.folder, f"{n}.xml"), data)
                steps = self.steps + [dict(kept=f"{n}.xml", before=hashlib.sha256(data).hexdigest(), after=hashlib.sha256(new).hexdigest(), when=int(time.time()), what=what)]
                self._note(steps)
                if self._data() != data:
                    raise Refused("The library changed just now. Try again")
                self._write(self.file, new)
            except (OSError, Refused) as e:
                try:
                    self._note(self.steps)
                except OSError:
                    pass  # the next start sees that the library never changed
                raise e if isinstance(e, Refused) else Refused("The library couldn’t be written, so nothing was sent") from None
            self.steps = steps
            return no

    @classmethod
    def _check(cls, before, new, what):
        """Read the result back before it's written: no cue may be lost, and only A and C may have moved."""
        after, _ = cls._made_up(new, before)
        kinds = {}
        for num, kind, _ in what:
            kinds.setdefault(num, set()).add(kind)
        spots = lambda t, free: sorted((p[1].get("Num"), sorted(p[1].items())) for p in t.parts if p[0] == "POSITION_MARK" and p[1].get("Num") not in free)
        for num, old in before.items():
            if len(after.get(num, ())) != len(old):
                raise Refused("The result didn’t read back right, so nothing was sent")
            for a, b in zip(old, after[num]):
                k = kinds.get(num, set())
                free = ({"0"} if k & {"start", "drop"} else set()) | ({"2"} if k & {"cue", "drop"} else set())
                if spots(a, free) != spots(b, free) or not a.hot().keys() <= b.hot().keys() or a.attrs.get("Location") != b.attrs.get("Location") or not k & {"bpm", "grid"} and a.grid() != b.grid():
                    raise Refused("The result didn’t read back right, so nothing was sent")

    def undo(self):
        """Put the library back as it was before the last send. Returns how many changes that took back."""
        with self.one:
            if not self.steps:
                raise Refused("There’s nothing to undo")
            s, now = self.steps[-1], self._data()
            self._made_up(now)
            if hashlib.sha256(now).hexdigest() != s["after"]:
                raise Refused("The library has changed since, so it’s left alone. The one from before is kept beside it")
            try:
                with open(os.path.join(self.folder, s["kept"]), "rb") as f:
                    old = f.read()
                if hashlib.sha256(old).hexdigest() != s["before"]:
                    raise Refused("The kept library isn’t as it was, so nothing was undone")
                self._write(self.file, old)
            except OSError:
                raise Refused("The library couldn’t be put back") from None
            self.steps = self.steps[:-1]
            try:
                self._note(self.steps)
            except OSError:
                pass  # the next start sees that it was put back
            return len(s["what"])
