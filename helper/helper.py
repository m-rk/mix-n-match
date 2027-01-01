"""Hands the player your rekordbox playlists and music, on this computer only.

    python3 helper/helper.py [--export FILE] [--page FILE] [--numbers FILE] [--no-open] [--check]
                             [--model FILE [--heard FILE]] [--decided FILE] [--library FILE]

It reads rekordbox's own XML export and the music files it names, and changes neither. It never opens rekordbox's
database. It answers only this computer, only at an address made up afresh each time, and hands over a file only by
its number in the export, never by a path. Press Ctrl-C or close the window to stop it.

With --model, the page can also ask our beat finder (analysis/finder.py) about a track it isn't sure of. The page sends the
sound, which goes straight to the finder and never onto the disk. What it heard is kept in --heard, by track number.

What you accept or skip on the page is kept in --decided, by track number. With --library, the page can
send what you accepted to a made-up library (send.py). It's never sent to rekordbox.
"""
import argparse
import hashlib
import hmac
import importlib.util
import json
import math
import os
import re
import secrets
import select
import signal
import socket
import stat
import subprocess
import sys
import threading
import time
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from send import MOST, Refused, Sender, is_lock

SOUND = {"mp3": "audio/mpeg", "m4a": "audio/mp4", "wav": "audio/wav"}  # what Chrome plays by itself
CLOUD_ONLY = 0x40000000  # macOS's mark on a file that's only a stand-in: opening it would download it
RULES = "; ".join([  # what the page may do. It can only talk to this helper, so no track name can leave through it
    "default-src 'none'", "script-src 'unsafe-inline' blob:", "worker-src blob:", "style-src 'unsafe-inline'", "font-src data:",
    "img-src data:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"])
# The end-of-set numbers the page may hand back. Numbers only, by these names, so nothing about a track can be in them
NUMBERS = ("listed", "usable", "left_out", "gone", "missing", "streaming", "no_grid", "no_key", "no_cues", "cue_off", "no_drums", "drums_off", "slides", "jumps", "other", "unsure", "confirmed", "shift_ms_middle", "shift_ms_most",
           "waits", "failed")
# The same for how the last set played. These stay until another one plays
PLAYED = ("tracks", "mixes", "set_s", "played_s", "lost_ms", "skipped_ms", "frames", "late", "late_two", "late_most_ms", "slow", "slow_most_ms", "sound_mb", "page_mb")
# What can be decided about a track. The values are numbers and true or false only, so nothing about a track can be in them
DECIDE = ("bpm", "grid", "start", "cue", "genre", "drop")
SENDS = ("bpm", "grid", "start", "cue", "drop")  # what can be sent to the library
LONGEST = 2 * 44100 * 60 * 20  # bytes of sound the page may send for one track: 20 minutes


def number(text, other=0.0):
    try:
        v = float(text)
        return v if math.isfinite(v) else other
    except (TypeError, ValueError):
        return other


def newest_export(folder):
    """The newest rekordbox export right inside a folder, or None."""
    found = []
    for d in os.scandir(folder):
        try:
            if not d.name.lower().endswith(".xml") or not d.is_file():
                continue
            with open(d.path, "rb") as f:
                if b"<DJ_PLAYLISTS" in f.read(4096):
                    found.append((d.stat().st_mtime, d.path))
        except OSError:
            pass
    return max(found)[1] if found else None


def path_of(location):
    """The file an export's address names on this computer, or None for a streaming track."""
    u = urlsplit(location)
    if u.scheme != "file" or u.netloc not in ("", "localhost") or not u.path.startswith("/"):
        return None
    p = unquote(location.split("://", 1)[1][len(u.netloc):])  # a # or ? in a name is part of the name
    return None if "\0" in p else p


class Library:
    """Everything the export says that the player needs. Track numbers count from 0, in the export's order."""

    def __init__(self, export):
        self.tracks, self.playlists, self.locked, self.knows_locks, ids, places = [], [], set(), False, {}, {}
        root = None
        for event, e in ET.iterparse(export, events=("start", "end")):
            if root is None:
                root = e
                if e.tag != "DJ_PLAYLISTS":
                    raise ValueError("not a rekordbox export")
            elif event == "end" and e.tag == "TRACK" and e.get("Location") is not None:
                k = len(self.tracks)
                ids[e.get("TrackID")] = places[e.get("Location")] = k
                self.tracks.append(self._track(k, e))
                e.clear()
            elif event == "end" and e.tag == "PLAYLISTS":
                for n in e.findall("NODE"):
                    self._lists(n, [], ids, places)

    @staticmethod
    def _track(k, e):
        grid = sorted([number(t.get("Inizio")), number(t.get("Bpm")), int(number(t.get("Battito"), 1))] for t in e.findall("TEMPO"))
        cues = {}
        for q in e.findall("POSITION_MARK"):
            n = int(number(q.get("Num"), -1))
            if 0 <= n <= 7 and q.get("Start"):
                cues["ABCDEFGH"[n]] = number(q.get("Start"))
        num = e.get("TrackID") or ""
        return dict(k=k, id=num if re.fullmatch(r"[0-9]{1,18}", num) else None, name=e.get("Name") or "No name", artist=e.get("Artist") or "", genre=(e.get("Genre") or "").strip(), key=(e.get("Tonality") or "").strip(),
                    secs=number(e.get("TotalTime")), grid=[g for g in grid if g[1] > 0], cues=cues, place=e.get("Location"), path=path_of(e.get("Location")))

    def _lists(self, node, above, ids, places):
        for n in node.findall("NODE"):
            name = above + [n.get("Name") or "No name"]
            if n.get("Type") == "0":
                self._lists(n, name, ids, places)
            else:
                look = ids if n.get("KeyType") == "0" else places
                keys = [t.get("Key") for t in n.findall("TRACK")]
                if is_lock(n.get("Name")):  # the export doesn't say which tracks have Analysis Lock on, so a playlist can
                    self.knows_locks = True
                    self.locked.update(self.tracks[look[k]]["id"] for k in keys if k in look)
                self.playlists.append(dict(name=" / ".join(name), tracks=[look[k] for k in keys if k in look], gone=sum(k not in look for k in keys)))

    def file(self, k):
        """(path, None) if track k can be handed over, or (None, why not)."""
        if not 0 <= k < len(self.tracks):
            return None, "unknown"
        p = self.tracks[k]["path"]
        if p is None:
            return None, "streaming"
        kind = os.path.splitext(p)[1][1:].lower()
        try:
            s = os.stat(p)
        except PermissionError:
            return None, "blocked"
        except (OSError, ValueError):
            return None, "missing"
        if not stat.S_ISREG(s.st_mode):
            return None, "missing"
        if kind not in SOUND:
            return None, "kind"
        if getattr(s, "st_flags", 0) & CLOUD_ONLY:
            return None, "cloud"
        return (p, None) if os.access(p, os.R_OK) else (None, "blocked")

    def playlist(self, n, finder=None, decided=None, sender=None):
        out, holds = [], {}
        for p in self.playlists:
            for k in set(p["tracks"]):
                holds.setdefault(k, []).append(p["name"])
        for k in self.playlists[n]["tracks"]:
            t = {x: v for x, v in self.tracks[k].items() if x not in ("path", "id", "place")}
            path, why = self.file(k)
            num = self.tracks[k]["id"]
            out.append(dict(t, file=why or "ok", exact=bool(path) and path.lower().endswith(".wav"), lists=holds[k], locked=num in self.locked, sent=sender.of(num) if sender and num else {}, heard=finder.known(self.tracks[k]["id"], path) if finder and path else None, decided=decided.of(self.tracks[k]["id"]) if decided else {}))
        return dict(name=self.playlists[n]["name"], gone=self.playlists[n]["gone"], finder=bool(finder), keeps=bool(decided and decided.saved), sends=bool(sender), last=sender.last() if sender else 0, knows_locks=self.knows_locks, tracks=out)


class Decided:
    """What was accepted, skipped or picked, by the export's track number. Without a file, it lasts until the helper stops.

    It outlives a changed music file and a new beat finder. Whether it still fits the track is for the page to say.
    """

    def __init__(self, saved=None):
        self.saved, self.one, self.all = saved, threading.Lock(), {}
        try:
            with open(saved) as f:
                v = json.load(f)["decided"]
            self.all = {k: {x: y for x, y in t.items() if x in DECIDE and self.fits(y)} for k, t in v.items()}
        except FileNotFoundError:
            pass
        except (OSError, TypeError, ValueError, KeyError, AttributeError):  # not ours, or damaged: never write over it
            if saved:
                self.saved = None
                print("The file with your choices can't be read, so it's left alone. New choices last until this window closes.", flush=True)

    @staticmethod
    def fits(v):
        return isinstance(v, dict) and 0 < len(v) <= 12 and all(re.fullmatch("[a-z]{1,12}", k) and (type(x) is bool or type(x) in (int, float) and math.isfinite(x)) for k, x in v.items())

    def of(self, num):
        with self.one:
            return dict(self.all.get(num, {}))

    def say(self, num, kind, value):
        """Keep one decision, or take it back with None. False if it couldn't be saved, and then nothing has changed."""
        with self.one:
            was, t = self.all.get(num), dict(self.all.get(num, {}))
            t.pop(kind, None)
            if value is not None:
                t[kind] = value
            self.all.pop(num, None)
            if t:
                self.all[num] = t
            if not self.saved:
                return True
            try:
                with open(self.saved + ".new", "w") as f:
                    json.dump(dict(decided=self.all), f)
                os.replace(self.saved + ".new", self.saved)
                return True
            except OSError:
                self.all.pop(num, None)
                if was is not None:
                    self.all[num] = was
                return False


class Finder:
    """Our beat finder, as a program of its own that hears one track at a time. It starts when it's first needed.

    What it heard is kept by the export's track number, with the file's size and time and the finder's own version. If any
    of those changes, the track counts as not heard. Nothing kept says what a track is called or where it is.
    """

    IDLE, SLOWEST = 30, 90  # seconds until it's stopped when there's nothing to hear, and the longest it may take over one track

    def __init__(self, folder, model, saved=None, python=sys.executable):
        self.command, self.saved, self.program = [python, "-I", "-B", os.path.join(folder, "finder.py"), model], saved, None
        self.one, self.idle, self.closed, version = threading.Lock(), None, False, hashlib.sha256()
        for f in ("finder.py", "hear.py", "judge.py"):
            with open(os.path.join(folder, f), "rb") as g:
                version.update(g.read())
        with open(model, "rb") as g:
            while part := g.read(1 << 20):
                version.update(part)
        self.version, self.heard = version.hexdigest()[:16], {}
        try:
            with open(saved) as f:
                v = json.load(f)
            if v["version"] == self.version:
                self.heard = dict(v["heard"])
        except (OSError, TypeError, ValueError, KeyError):
            pass

    def known(self, num, path):
        v = self.heard.get(num)
        try:
            s = os.stat(path)
        except OSError:
            return None
        return v["beat"] if isinstance(v, dict) and v.get("file") == [s.st_size, s.st_mtime_ns] else None

    def hear(self, num, path, sound, gone):
        """The steady beat in this sound, or None if the finder couldn't be used. gone() says nobody is waiting any more."""
        s = os.stat(path)
        with self.one:
            if self.idle:
                self.idle.cancel()
            beat = self._ask(sound, gone)
            if beat is None:
                self._stop()
                return None
            self.idle = threading.Timer(self.IDLE, self._rest)
            self.idle.daemon = True
            self.idle.start()
            if num:
                self.heard[num] = dict(file=[s.st_size, s.st_mtime_ns], beat=beat)
                self._save()
            return beat

    def _ask(self, sound, gone):
        if self.closed or gone():
            return None
        if self.program is None or self.program.poll() is not None:
            self._stop()
            try:
                self.program = subprocess.Popen(self.command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, start_new_session=True)
            except OSError:
                return None
        p = self.program

        def give():
            try:
                p.stdin.write(b"%d\n" % (len(sound) // 2))
                p.stdin.write(sound)
                p.stdin.flush()
            except (OSError, ValueError):
                pass

        threading.Thread(target=give, daemon=True).start()
        end = time.monotonic() + self.SLOWEST
        while not select.select([p.stdout], [], [], 0.2)[0]:
            if self.closed or gone() or time.monotonic() > end:
                return None
        try:
            v = json.loads(p.stdout.readline())
            beat = {k: float(v[k]) for k in ("T", "p", "slide") if k in v and math.isfinite(v[k])}
            return dict(beat, more=self._more(v["more"])) if "more" in v else beat
        except (ValueError, TypeError, KeyError, AttributeError):  # it stopped, or can't run here
            return None

    @staticmethod
    def _more(v):
        """What it made of the whole track: numbers only, by these names."""
        num = lambda x: None if x is None else float(x)
        return dict({k: float(v[k]) for k in ("bpm", "T", "p", "slide", "bpm_sure", "one_sure")}, starts=[num(x) for x in v["starts"]],
                    maybe=[dict(time=float(d["time"]), bar=int(d["bar"]), start=num(d["start"])) for d in v["maybe"]])

    def _save(self):
        if not self.saved:
            return
        try:
            with open(self.saved + ".new", "w") as f:
                json.dump(dict(version=self.version, heard=self.heard), f)
            os.replace(self.saved + ".new", self.saved)
        except OSError:
            pass  # it's still known until the helper stops

    def _rest(self):
        if self.one.acquire(blocking=False):
            try:
                self._stop()
            finally:
                self.one.release()

    def _stop(self):
        p, self.program = self.program, None
        if p is None:
            return
        p.kill()
        p.wait()
        for f in (p.stdin, p.stdout):
            try:
                f.close()
            except OSError:
                pass

    def close(self):
        self.closed = True
        with self.one:
            if self.idle:
                self.idle.cancel()
            self._stop()


class Helper(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version, sys_version = "helper", ""
    timeout = 60

    def log_message(self, *a):
        pass  # names and addresses stay out of the window

    def _allowed(self):
        """Only this page, at this address, may ask."""
        here = f"127.0.0.1:{self.server.server_port}"
        if self.headers.get_all("Host") != [here] or self.headers.get("Origin", "http://" + here) != "http://" + here:
            return None
        if self.headers.get("Sec-Fetch-Site", "none") not in ("none", "same-origin"):
            return None
        m = re.fullmatch(r"/([\w-]+)/([a-z]*)(?:/(\d{1,7}))?", self.path)
        if not m or not hmac.compare_digest(m[1], self.server.token):
            return None
        return m[2], None if m[3] is None else int(m[3])

    def _send(self, code, kind, body, size=None):
        self.send_response(code)
        for k, v in (("Content-Type", kind), ("Content-Length", str(len(body) if size is None else size)), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"),
                     ("Referrer-Policy", "no-referrer"), ("Cross-Origin-Resource-Policy", "same-origin"), ("Cross-Origin-Opener-Policy", "same-origin"), ("Content-Security-Policy", RULES)):
            self.send_header(k, v)
        self.end_headers()
        if size is None:
            self.wfile.write(body)

    def _no(self, code=404):
        self.close_connection = True
        self._send(code, "text/plain", b"No")

    def _json(self, v):
        self._send(200, "application/json", json.dumps(v).encode())

    def do_GET(self):
        ask, L = self._allowed(), self.server.library
        if ask == ("", None):
            with open(self.server.page, "rb") as f:
                return self._send(200, "text/html; charset=utf-8", f.read())
        if ask == ("library", None):
            return self._json([dict(name=p["name"], count=len(p["tracks"]) + p["gone"]) for p in L.playlists])
        if ask and ask[0] == "playlist" and ask[1] is not None and ask[1] < len(L.playlists):
            return self._json(L.playlist(ask[1], self.server.finder, self.server.decided, self.server.sender))
        if ask and ask[0] == "audio" and ask[1] is not None:
            return self._audio(ask[1])
        self._no()

    def _audio(self, k):
        path, why = self.server.library.file(k)
        try:
            f = open(path, "rb") if path else None
        except OSError:
            f = None
        if not f:
            return self._no()
        with f:
            left = os.fstat(f.fileno()).st_size
            self._send(200, SOUND[os.path.splitext(path)[1][1:].lower()], b"", left)
            try:
                while left > 0:
                    b = f.read(min(1 << 18, left))
                    if not b:
                        self.close_connection = True
                        return
                    self.wfile.write(b)
                    left -= len(b)
            except (BrokenPipeError, ConnectionResetError, TimeoutError):
                self.close_connection = True

    def _gone(self):
        """Whether the page has closed or given up on this answer."""
        try:
            return bool(select.select([self.connection], [], [], 0)[0]) and not self.connection.recv(1, socket.MSG_PEEK)
        except (OSError, ValueError):
            return True

    def _hear(self, k, size):
        path = self.server.library.file(k)[0]
        if not self.server.finder or not path or not 2 * 44100 <= size <= LONGEST or size % 2:
            return self._no()
        try:
            sound = self.rfile.read(size)
            beat = self.server.finder.hear(self.server.library.tracks[k]["id"], path, sound, self._gone) if len(sound) == size else None
            return self._no(503) if beat is None else self._json(beat)
        except (OSError, TimeoutError):  # the page closed, or the file went away
            self.close_connection = True

    def _played(self):
        """How the last set played, from the numbers kept before."""
        try:
            with open(self.server.numbers) as f:
                v = json.load(f)
            return {k: v[k] for k in PLAYED if k in v}
        except (OSError, ValueError, TypeError):
            return {}

    def _decide(self, k, size):
        """Keep what was decided about track k: {"kind": ..., "value": {...} or null}."""
        try:
            v = json.loads(self.rfile.read(size))
            kind, value = v["kind"], v["value"]
        except (ValueError, TypeError, KeyError):
            return self._no(400)
        num = self.server.library.tracks[k]["id"]
        if not num or not isinstance(kind, str) or kind not in DECIDE or not (value is None or Decided.fits(value)):
            return self._no(400)
        return self._json(True) if self.server.decided.say(num, kind, value) else self._no(503)

    def _send_on(self, size):
        """Send what was accepted to the made-up library: {"list": [{"k": ..., "kind": ..., "value": {...}}]}."""
        try:
            items = []
            for x in json.loads(self.rfile.read(size))["list"]:
                k, kind, value = x["k"], x["kind"], x["value"]
                if type(k) is not int or not 0 <= k < len(self.server.library.tracks) or not self.server.library.tracks[k]["id"] or kind not in SENDS or not Decided.fits(value):
                    raise ValueError
                items.append((self.server.library.tracks[k], kind, value))
            if not 0 < len(items) <= MOST:
                raise ValueError
        except (ValueError, TypeError, KeyError):
            return self._no(400)
        try:
            no = self.server.sender.send(items, self.server.library.locked)
            self._sent(sent=len(items) - len(no), no=no)
        except Refused as e:
            self._sent(refused=str(e))

    def _take_back(self):
        try:
            self._sent(back=self.server.sender.undo())
        except Refused as e:
            self._sent(refused=str(e))

    def _sent(self, **more):
        """What happened, and everything that's in the library now, by the player's track numbers."""
        every = self.server.sender.every()
        self._json(dict(more, last=self.server.sender.last(), all={t["k"]: every[t["id"]] for t in self.server.library.tracks if t["id"] in every}))

    def do_POST(self):
        size = int(number(self.headers.get("Content-Length"), -1))
        ask = self._allowed()
        if ask and ask[0] == "hear" and ask[1] is not None and self.headers.get("Origin"):
            return self._hear(ask[1], size)
        if ask and ask[0] == "decide" and ask[1] is not None and ask[1] < len(self.server.library.tracks) and self.headers.get("Origin") and 0 < size < 1000:
            return self._decide(ask[1], size)
        if ask == ("send", None) and self.server.sender and self.headers.get("Origin") and 0 < size < 400 * MOST:
            return self._send_on(size)
        if ask == ("takeback", None) and self.server.sender and self.headers.get("Origin") and size == 0:
            return self._take_back()
        if ask != ("numbers", None) or not self.headers.get("Origin") or not 0 < size < 4000:
            return self._no()
        try:
            v = json.loads(self.rfile.read(size))
            got = {k: round(float(v[k]), 1) for k in NUMBERS + PLAYED if type(v.get(k)) in (int, float) and math.isfinite(v[k])}
        except (ValueError, AttributeError):
            return self._no(400)
        if self.server.numbers and got:
            if "played_s" not in got:
                got = {**self._played(), **got}
            with open(self.server.numbers, "w") as f:
                json.dump(got, f, indent=1)
        self._json(True)


def check(library):
    """What's there, in counts only: no name, path or address, so it can be shown to anyone."""
    why, good = {}, set()
    for t in library.tracks:
        w = library.file(t["k"])[1] or ("no grid" if not t["grid"] else "no key" if not t["key"] else "no cue A or C" if not {"A", "C"} <= t["cues"].keys() else None)
        why[w] = why.get(w, 0) + 1
        if w is None:
            good.add(t["k"])
    say = {None: "with a file, grid, key and cues A and C", "missing": "not where the export says", "blocked": "not allowed to be read", "cloud": "only in the cloud", "kind": "a kind Chrome can't play", "streaming": "streaming"}
    print(f"Tracks: {len(library.tracks)}")
    for w, n in sorted(why.items(), key=lambda x: -x[1]):
        print(f"  {say.get(w, w)}: {n}")
    sizes = [len(good.intersection(p["tracks"])) for p in library.playlists]
    print(f"Playlists: {len(sizes)}, with 5 or more such tracks: {sum(n >= 5 for n in sizes)}, with 20 or more: {sum(n >= 20 for n in sizes)}")


def serve(library, page, numbers=None, port=0, finder=None, decided=None, sender=None):
    s = ThreadingHTTPServer(("127.0.0.1", port), Helper)
    s.daemon_threads = True
    s.library, s.page, s.numbers, s.finder, s.decided, s.sender, s.token = library, page, numbers, finder, decided or Decided(), sender, secrets.token_urlsafe(24)
    return s, f"http://127.0.0.1:{s.server_port}/{s.token}/"


def finder_for(folder, model, saved):
    """The beat finder, or None if this Python can't run it. The player does without."""
    if not model or not all(importlib.util.find_spec(m) for m in ("numpy", "scipy", "soxr", "torch", "beat_this")):
        return None
    try:
        return Finder(folder, model, saved)
    except OSError:
        return None


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    a = argparse.ArgumentParser(description="Play your rekordbox playlists in mix n match, on this computer only.")
    a.add_argument("--export", help="rekordbox's XML export. Without this, the newest one in your home folder")
    a.add_argument("--page", default=os.path.join(here, "..", "player", "mix-n-match.html"))
    a.add_argument("--numbers", help="where to keep the last set's numbers: counts and times, no names")
    a.add_argument("--finder", default=os.path.join(here, "..", "analysis"), help="the folder with finder.py")
    a.add_argument("--model", help="the beat finder's model. Without it, the page does without the finder")
    a.add_argument("--heard", help="where to keep what the beat finder heard: track numbers and times, no names")
    a.add_argument("--decided", help="where to keep what you accept, skip or pick: track numbers and values, no names. Without it, that lasts until the helper stops")
    a.add_argument("--library", help="a made-up library in rekordbox's XML format, to send what you accept to. Any other file is refused")
    a.add_argument("--no-open", action="store_true", help="print the address and don't open Chrome")
    a.add_argument("--check", action="store_true", help="print counts of what can be played, and stop")
    a = a.parse_args()
    export = a.export or newest_export(os.path.expanduser("~"))
    if not export:
        sys.exit("No rekordbox export found in your home folder. In rekordbox: File, Export Collection in xml format.")
    if not os.path.isfile(a.page):
        sys.exit("The page isn't built yet. Run: python3 player/build.py")
    print("Reading your rekordbox export…", flush=True)
    try:
        library = Library(export)
    except (OSError, ET.ParseError, ValueError) as e:
        sys.exit(f"That export can't be read ({type(e).__name__}). Nothing was changed.")
    if a.check:
        return check(library)
    try:
        sender = Sender(a.library, export) if a.library else None
    except Refused as e:
        sys.exit(f"{e}. Nothing was changed.")
    s, address = serve(library, a.page, a.numbers, finder=finder_for(a.finder, a.model, a.heard), decided=Decided(a.decided), sender=sender)
    print(f"{len(library.tracks)} tracks and {len(library.playlists)} playlists. Nothing in rekordbox or your music is changed.")
    stop = lambda *_: threading.Thread(target=s.shutdown, daemon=True).start()
    for n in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(n, stop)
    if a.no_open:
        print(address, flush=True)
    elif sys.platform == "darwin" and subprocess.run(["open", "-a", "Google Chrome", address], stderr=subprocess.DEVNULL).returncode == 0:
        print("It's open in Chrome. Keep this window open while you play. Close it to stop.", flush=True)
    else:
        print("Open this in Chrome, on this computer:\n" + address, flush=True)
    s.serve_forever(poll_interval=0.2)
    if s.finder:
        s.finder.close()
    s.server_close()
    print("Stopped.")


if __name__ == "__main__":
    main()
