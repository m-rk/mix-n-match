"""The helper on a made-up export: what it reads, what it hands over, and what it refuses."""
import hashlib
import http.client
import json
import os
import sys
import socket
import stat
import threading
import time
from urllib.parse import quote

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from helper import Decided, Finder, Library, check, finder_for, newest_export, path_of, serve

NAMES = ['Näme 50% #1 & "two" <b>', "Plain", "Gone", "Streamed", "Picture"]


@pytest.fixture
def place(tmp_path):
    music = tmp_path / "Mü sic"
    music.mkdir()
    files = [music / "a 50% #1 ?.mp3", music / "b.m4a", music / "gone.mp3", None, music / "c.jpg"]
    for i, f in enumerate(files):
        if f and "gone" not in f.name:
            f.write_bytes(bytes([i]) * (300000 + i))
    (music / "private.mp3").write_bytes(b"not in the export")
    where = ["file://localhost" + quote(str(f)) if f else "file://localhosttidal:tracks:123" for f in files]
    esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;")
    rows = "".join(f'''<TRACK TrackID="{i + 11}" Name="{esc(n)}" Artist="Nobody" Genre=" House " Tonality="8A" TotalTime="300" Location="{w}">
      <TEMPO Inizio="60.5" Bpm="125.70" Battito="3"/><TEMPO Inizio="0.025" Bpm="126.00" Battito="1"/><TEMPO Inizio="x" Bpm="nan" Battito="1"/>
      <POSITION_MARK Name="" Type="0" Start="0.025" Num="-1"/><POSITION_MARK Type="0" Start="0.025" Num="0"/><POSITION_MARK Type="4" Start="61.5" End="63" Num="2"/></TRACK>''' for i, (n, w) in enumerate(zip(NAMES, where)))
    x = tmp_path / "export.xml"
    x.write_text(f'''<?xml version="1.0" encoding="UTF-8"?><DJ_PLAYLISTS Version="1.0.0"><PRODUCT Name="rekordbox"/><COLLECTION Entries="5">{rows}</COLLECTION>
      <PLAYLISTS><NODE Type="0" Name="ROOT"><NODE Type="0" Name="Folder"><NODE Name="All" Type="1" KeyType="0">{"".join(f'<TRACK Key="{i}"/>' for i in (15, 11, 12, 13, 14, 99))}</NODE></NODE>
      <NODE Name="By place" Type="1" KeyType="1"><TRACK Key="{where[1]}"/></NODE><NODE Name="Empty" Type="1" KeyType="0"/></NODE></PLAYLISTS></DJ_PLAYLISTS>''', encoding="utf-8")
    page = tmp_path / "page.html"
    page.write_text("<p>page</p>")
    return tmp_path, x, page, files


@pytest.fixture
def run(place):
    tmp, x, page, files = place
    s, address = serve(Library(str(x)), str(page), str(tmp / "numbers.json"))
    threading.Thread(target=s.serve_forever, kwargs=dict(poll_interval=0.02), daemon=True).start()
    root = "/" + s.token

    def ask(path, method="GET", body=None, **head):
        c = http.client.HTTPConnection("127.0.0.1", s.server_port, timeout=5)
        head = {k.replace("_", "-"): v for k, v in head.items()}
        c.request(method, path, body, {"Host": f"127.0.0.1:{s.server_port}", **head})
        r = c.getresponse()
        return r.status, r.read(), dict(r.getheaders())

    yield s, root, ask, tmp, files
    s.shutdown()
    s.server_close()


def test_reads_tracks_and_playlists(place):
    L = Library(str(place[1]))
    assert [t["name"] for t in L.tracks] == NAMES
    t = L.tracks[0]
    assert t["grid"] == [[0.025, 126.0, 1], [60.5, 125.7, 3]] and t["cues"] == {"A": 0.025, "C": 61.5} and t["genre"] == "House"
    assert L.playlists == [dict(name="Folder / All", tracks=[4, 0, 1, 2, 3], gone=1), dict(name="By place", tracks=[1], gone=0), dict(name="Empty", tracks=[], gone=0)]
    assert [L.file(k)[1] for k in range(-1, 6)] == ["unknown", None, None, "missing", "streaming", "kind", "unknown"]


def test_hands_over_the_page_lists_and_sound(run):
    s, root, ask, tmp, files = run
    code, body, head = ask(root + "/")
    assert (code, body) == (200, b"<p>page</p>")
    assert "default-src 'none'" in head["Content-Security-Policy"] and "connect-src 'self'" in head["Content-Security-Policy"]
    assert json.loads(ask(root + "/library")[1])[0] == dict(name="Folder / All", count=6)
    p = json.loads(ask(root + "/playlist/0")[1])
    assert [t["file"] for t in p["tracks"]] == ["kind", "ok", "ok", "missing", "streaming"]
    assert str(tmp) not in json.dumps(p) and "path" not in p["tracks"][0]
    code, body, head = ask(root + "/audio/0")
    assert code == 200 and body == files[0].read_bytes() and head["Content-Type"] == "audio/mpeg"


@pytest.mark.parametrize("path", ["/", "/library", "/x/library", "{r}", "{r}/audio/2", "{r}/audio/3", "{r}/audio/4", "{r}/audio/5", "{r}/audio/-1", "{r}/audio/../library", "{r}/audio/private.mp3",
                                  "{r}/audio/%2e%2e%2fprivate.mp3", "{r}/playlist/3", "{r}/playlist", "{r}/export", "{r}//etc/passwd", "{r}/library?x=1", "http://other/{r}/library"])
def test_refuses_other_addresses(run, path):
    s, root, ask, *_ = run
    assert ask(path.replace("{r}", root))[:2] == (404, b"No")


@pytest.mark.parametrize("head", [dict(Host="localhost:1"), dict(Host="evil.example"), dict(Origin="http://evil.example"), dict(Origin="null"), dict(Sec_Fetch_Site="cross-site"), dict(Sec_Fetch_Site="same-site")])
def test_refuses_other_pages(run, head):
    s, root, ask, *_ = run
    assert ask(root + "/library", **head)[0] == 404


def test_listens_on_this_computer_only_with_a_new_address_each_time(place):
    L = Library(str(place[1]))
    a, one = serve(L, "x")
    b, two = serve(L, "x")
    assert a.server_address[0] == "127.0.0.1" and a.token != b.token and len(a.token) >= 32 and one.startswith("http://127.0.0.1:")
    a.server_close(), b.server_close()


def test_keeps_numbers_only(run):
    s, root, ask, tmp, _ = run
    me = f"http://127.0.0.1:{s.server_port}"
    send = lambda v, **h: ask(root + "/numbers", "POST", json.dumps(v), **h)[0]
    assert send(dict(tracks=3)) == 404 and send(dict(tracks=3), Origin="http://evil.example") == 404 and not (tmp / "numbers.json").exists()
    assert send(dict(tracks=3, lost_ms=1.26, waits="a name", mixes=True, title="a name", set_s=float("nan")), Origin=me) == 200
    assert json.loads((tmp / "numbers.json").read_text()) == dict(tracks=3, lost_ms=1.3)
    assert send([1], Origin=me) == 400 and send("x" * 5000, Origin=me) == 404


def test_keeps_how_the_last_set_played(run):
    s, root, ask, tmp, _ = run
    send = lambda v: ask(root + "/numbers", "POST", json.dumps(v), Origin=f"http://127.0.0.1:{s.server_port}")[0]
    kept = lambda: json.loads((tmp / "numbers.json").read_text())
    assert send(dict(usable=3, played_s=61, late=2, half=True)) == 200 and kept() == dict(usable=3, played_s=61, late=2)
    assert send(dict(usable=5)) == 200 and kept() == dict(usable=5, played_s=61, late=2)  # another playlist was opened
    assert send(dict(usable=5, played_s=30)) == 200 and kept() == dict(usable=5, played_s=30)  # and another set played
    (tmp / "numbers.json").write_text("not json")
    assert send(dict(usable=1)) == 200 and kept() == dict(usable=1)


def test_changes_nothing(run):
    s, root, ask, tmp, files = run
    look = lambda: {p: (hashlib.sha256(p.read_bytes()).hexdigest(), p.stat().st_mtime_ns) for p in sorted(tmp.rglob("*")) if p.is_file()}
    before = look()
    for p in ("/", "/library", "/playlist/0", "/audio/0", "/audio/1", "/audio/2"):
        ask(root + p)
    for m in ("PUT", "DELETE", "HEAD", "OPTIONS"):
        assert ask(root + "/audio/0", m)[0] == 501
    assert look() == before


# Stands in for the beat finder: it counts what it's given. The first sample says what else to do
FAKE = """
import json, os, sys, time
open(sys.argv[1] + ".pid", "w").write(str(os.getpid()))
while line := sys.stdin.buffer.readline():
    n = int(line) * 2
    b = sys.stdin.buffer.read(n)
    how = b[0]
    if how == 1: sys.exit(1)
    if how == 2: time.sleep(60)
    if how == 4:
        print(json.dumps(dict(T=0.5, p=1, slide=0, more=dict(bpm=120, T=0.5, p=0.1, slide=0, bpm_sure=1, one_sure=1, starts=[None, 0], maybe=[dict(time=9, bar=1, start=None, name="a name")], name="a name"))), flush=True)
        continue
    print(json.dumps({} if how == 3 else dict(T=0.5, p=len(b) / 1e6, slide=0.001, name="a name")), flush=True)
"""
SOUND_BYTES = 2 * 44100 * 2


@pytest.fixture
def finder(run, tmp_path_factory):
    s, root, ask, tmp, files = run
    d = tmp_path_factory.mktemp("finder")
    for f, text in (("finder.py", FAKE), ("hear.py", ""), ("judge.py", ""), ("model", "m")):
        (d / f).write_text(text)
    make = lambda: Finder(str(d), str(d / "model"), str(d / "heard.json"))
    s.finder = make()
    me = f"http://127.0.0.1:{s.server_port}"
    hear = lambda k, how=0, size=SOUND_BYTES, **h: ask(root + f"/hear/{k}", "POST", bytes([how]) + bytes(size - 1), **(h or dict(Origin=me)))
    yield s, root, ask, files, d, hear, make
    if s.finder:
        s.finder.close()


def running(d):
    """Whether the fake finder is still there."""
    try:
        os.kill(int((d / "model.pid").read_text()), 0)
        return True
    except (OSError, ValueError):
        return False


def soon(f):
    end = time.monotonic() + 5
    while not f() and time.monotonic() < end:
        time.sleep(0.02)
    return f()


def test_asks_the_finder_and_keeps_what_it_heard(finder):
    s, root, ask, files, d, hear, make = finder
    listed = lambda: {t["k"]: t["heard"] for t in json.loads(ask(root + "/playlist/0")[1])["tracks"]}
    assert set(listed().values()) == {None}
    beat = dict(T=0.5, p=SOUND_BYTES / 1e6, slide=0.001)
    code, body, _ = hear(0)
    assert code == 200 and json.loads(body) == beat and listed()[0] == beat and listed()[1] is None
    assert json.loads(hear(1, 3)[1]) == {} and listed()[1] == {}  # heard, and no steady beat in it
    kept = (d / "heard.json").read_text()
    assert set(json.loads(kept)["heard"]) == {"11", "12"} and stat.S_ISREG(os.stat(d / "heard.json").st_mode)
    assert not any(w in kept for w in ("name", "Plain", "Nobody", ".mp3", str(files[0].parent)))
    s.finder.close()
    s.finder = make()  # started again: it's still known
    assert listed()[0] == beat
    os.utime(files[0], ns=(1, 1))  # the file changed
    assert listed()[0] is None and listed()[1] == {}
    (d / "judge.py").write_text("# a new version")
    s.finder = make()
    assert set(listed().values()) == {None}


def test_passes_on_the_whole_analysis_in_numbers(finder):
    s, root, ask, files, d, hear, make = finder
    v = json.loads(hear(0, 4)[1])
    assert v["more"] == dict(bpm=120, T=0.5, p=0.1, slide=0, bpm_sure=1, one_sure=1, starts=[None, 0], maybe=[dict(time=9, bar=1, start=None)])
    assert v in [t["heard"] for t in json.loads(ask(root + "/playlist/0")[1])["tracks"] if t["k"] == 0]


def test_keeps_what_was_decided(run):
    s, root, ask, tmp, files = run
    keep, me = tmp / "decided.json", f"http://127.0.0.1:{s.server_port}"
    s.decided = Decided(str(keep))
    say = lambda k, v, **h: ask(root + f"/decide/{k}", "POST", json.dumps(v).encode(), **(h or dict(Origin=me)))[0]
    got = lambda: json.loads(ask(root + "/playlist/0")[1])
    first = lambda: next(t["decided"] for t in got()["tracks"] if t["k"] == 0)
    yes = dict(yes=True, now=63.5, to=127)
    assert got()["keeps"] is True and first() == {}
    assert say(0, dict(kind="bpm", value=yes)) == 200 and say(0, dict(kind="drop", value=dict(none=True, secs=200.5))) == 200
    assert first() == dict(bpm=yes, drop=dict(none=True, secs=200.5))
    assert set(json.loads(keep.read_text())["decided"]) == {"11"}  # the track's number, and no name or path
    os.utime(files[0], ns=(1, 1))
    s.decided = Decided(str(keep))  # started again, and the file changed: it's still known
    assert first()["bpm"] == yes
    assert say(0, dict(kind="bpm", value=None)) == 200 and say(0, dict(kind="drop", value=None)) == 200 and json.loads(keep.read_text()) == dict(decided={})
    for bad in (dict(kind="name", value=yes), dict(kind="bpm", value=dict(to="a name")), dict(kind="bpm", value={}), dict(kind="bpm", value=dict(a=[1])), dict(kind=[], value=yes), dict(kind="bpm"), [1]):
        assert say(0, bad) == 400
    assert say(99, dict(kind="bpm", value=yes)) == 404 and say(0, dict(kind="bpm", value=yes), Origin="http://evil.example") == 404
    assert json.loads(keep.read_text()) == dict(decided={})
    s.decided.saved = str(tmp / "no such folder" / "x")
    assert say(0, dict(kind="bpm", value=yes)) == 503 and first() == {}  # not saved, and it says so


def test_choices_without_a_file_and_with_a_damaged_one(run):
    s, root, ask, tmp, files = run
    s.decided = Decided()
    assert s.decided.say("11", "bpm", dict(yes=True)) and json.loads(ask(root + "/playlist/0")[1])["keeps"] is False
    bad = tmp / "bad.json"
    bad.write_text("{not json")
    d = Decided(str(bad))
    assert d.say("11", "bpm", dict(yes=True)) and d.of("11") == dict(bpm=dict(yes=True)) and bad.read_text() == "{not json"


def test_the_finder_is_only_for_this_page_and_real_tracks(finder):
    s, root, ask, files, d, hear, make = finder
    assert hear(0, Origin="http://evil.example")[0] == 404 and hear(0, Host_="x")[0] == 404
    assert [hear(k)[0] for k in (2, 3, 4, 99)] == [404] * 4  # gone, streaming, a picture, not there
    assert hear(0, size=1000)[0] == 404 and hear(0, size=SOUND_BYTES + 1)[0] == 404
    assert not (d / "model.pid").exists()  # it never even started
    s.finder = None
    assert hear(0)[0] == 404 and json.loads(ask(root + "/playlist/0")[1])["finder"] is False


def test_carries_on_when_the_finder_fails(finder):
    s, root, ask, files, d, hear, make = finder
    assert hear(0, 1)[0] == 503 and hear(0)[0] == 200  # it stopped, and is started again for the next one
    s.finder.SLOWEST = 0.3
    assert hear(0, 2)[0] == 503 and soon(lambda: not running(d))


def test_the_finder_stops_when_the_page_closes_and_when_idle(finder):
    s, root, ask, files, d, hear, make = finder
    c = socket.create_connection(("127.0.0.1", s.server_port))
    c.sendall(f"POST {root}/hear/0 HTTP/1.1\r\nHost: 127.0.0.1:{s.server_port}\r\nOrigin: http://127.0.0.1:{s.server_port}\r\nContent-Length: {SOUND_BYTES}\r\n\r\n".encode() + b"\2" + bytes(SOUND_BYTES - 1))
    assert soon(lambda: running(d))
    c.close()
    assert soon(lambda: not running(d))
    s.finder.IDLE = 0.2
    assert hear(0)[0] == 200 and running(d) and soon(lambda: not running(d)) and hear(0)[0] == 200
    s.finder.IDLE = 30
    assert hear(0)[0] == 200 and running(d)
    s.finder.close()
    assert not running(d)


def test_does_without_the_finder_when_it_cannot_run(tmp_path, monkeypatch):
    assert finder_for(str(tmp_path), None, None) is None
    monkeypatch.setattr("importlib.util.find_spec", lambda m: None if m == "beat_this" else True)
    assert finder_for(str(tmp_path), "model", None) is None
    monkeypatch.setattr("importlib.util.find_spec", lambda m: True)
    assert finder_for(str(tmp_path), str(tmp_path / "gone"), None) is None


def test_check_prints_counts_only(place, capsys):
    check(Library(str(place[1])))
    out = capsys.readouterr().out
    assert "Tracks: 5" in out and "cues A and C: 2" in out and "not where the export says: 1" in out and "Playlists: 3, with 5 or more such tracks: 0" in out
    assert not any(n in out for n in NAMES + ["Nobody", "House", "Folder", str(place[0])])


def test_finds_the_newest_export(place):
    tmp, x, *_ = place
    (tmp / "other.xml").write_text("<plist/>")
    old = tmp / "old.xml"
    old.write_text('<?xml version="1.0"?><DJ_PLAYLISTS/>')
    os.utime(old, (1, 1))
    assert newest_export(str(tmp)) == str(x)
    assert newest_export(str(tmp / "Mü sic")) is None


@pytest.mark.parametrize("where,want", [("file://localhost/a%20b%23.mp3", "/a b#.mp3"), ("file:///a#1.mp3", "/a#1.mp3"), ("file://localhosttidal:tracks:1", None), ("file://server/a.mp3", None), ("http://localhost/a.mp3", None), ("/a.mp3", None), ("file://localhost/a%00.mp3", None)])
def test_reads_addresses(where, want):
    assert path_of(where) == want
