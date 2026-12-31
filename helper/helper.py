"""Hands the player your rekordbox playlists and music, on this computer only.

    python3 helper/helper.py [--export FILE] [--page FILE] [--numbers FILE] [--no-open] [--check]

It reads rekordbox's own XML export and the music files it names, and changes neither. It never opens rekordbox's
database. It answers only this computer, only at an address made up afresh each time, and hands over a file only by
its number in the export, never by a path. Press Ctrl-C or close the window to stop it.
"""
import argparse
import hmac
import json
import math
import os
import re
import secrets
import signal
import stat
import subprocess
import sys
import threading
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

SOUND = {"mp3": "audio/mpeg", "m4a": "audio/mp4", "wav": "audio/wav"}  # what Chrome plays by itself
CLOUD_ONLY = 0x40000000  # macOS's mark on a file that's only a stand-in: opening it would download it
RULES = "; ".join([  # what the page may do. It can only talk to this helper, so no track name can leave through it
    "default-src 'none'", "script-src 'unsafe-inline' blob:", "worker-src blob:", "style-src 'unsafe-inline'", "font-src data:",
    "img-src data:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"])
# The end-of-set numbers the page may hand back. Numbers only, by these names, so nothing about a track can be in them
NUMBERS = ("listed", "usable", "left_out", "gone", "missing", "streaming", "no_grid", "no_key", "no_cues", "cue_off", "no_drums", "drums_off", "slides", "other", "shift_ms_middle", "shift_ms_most",
           "tracks", "mixes", "set_s", "lost_ms", "skipped_ms", "waits", "failed")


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
        self.tracks, self.playlists, ids, places = [], [], {}, {}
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
        return dict(k=k, name=e.get("Name") or "No name", artist=e.get("Artist") or "", genre=(e.get("Genre") or "").strip(), key=(e.get("Tonality") or "").strip(),
                    secs=number(e.get("TotalTime")), grid=[g for g in grid if g[1] > 0], cues=cues, path=path_of(e.get("Location")))

    def _lists(self, node, above, ids, places):
        for n in node.findall("NODE"):
            name = above + [n.get("Name") or "No name"]
            if n.get("Type") == "0":
                self._lists(n, name, ids, places)
            else:
                look = ids if n.get("KeyType") == "0" else places
                keys = [t.get("Key") for t in n.findall("TRACK")]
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

    def playlist(self, n):
        out = []
        for k in self.playlists[n]["tracks"]:
            t = {x: v for x, v in self.tracks[k].items() if x != "path"}
            out.append(dict(t, file=self.file(k)[1] or "ok"))
        return dict(name=self.playlists[n]["name"], gone=self.playlists[n]["gone"], tracks=out)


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
            return self._json(L.playlist(ask[1]))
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

    def do_POST(self):
        size = int(number(self.headers.get("Content-Length"), -1))
        if self._allowed() != ("numbers", None) or not self.headers.get("Origin") or not 0 < size < 4000:
            return self._no()
        try:
            v = json.loads(self.rfile.read(size))
            got = {k: round(float(v[k]), 1) for k in NUMBERS if type(v.get(k)) in (int, float) and math.isfinite(v[k])}
        except (ValueError, AttributeError):
            return self._no(400)
        if self.server.numbers and got:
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


def serve(library, page, numbers=None, port=0):
    s = ThreadingHTTPServer(("127.0.0.1", port), Helper)
    s.daemon_threads = True
    s.library, s.page, s.numbers, s.token = library, page, numbers, secrets.token_urlsafe(24)
    return s, f"http://127.0.0.1:{s.server_port}/{s.token}/"


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    a = argparse.ArgumentParser(description="Play your rekordbox playlists in mix n match, on this computer only.")
    a.add_argument("--export", help="rekordbox's XML export. Without this, the newest one in your home folder")
    a.add_argument("--page", default=os.path.join(here, "..", "player", "mix-n-match.html"))
    a.add_argument("--numbers", help="where to keep the last set's numbers: counts and times, no names")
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
    s, address = serve(library, a.page, a.numbers)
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
    s.server_close()
    print("Stopped.")


if __name__ == "__main__":
    main()
