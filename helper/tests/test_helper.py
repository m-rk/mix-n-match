"""The helper on a made-up export: what it reads, what it hands over, and what it refuses."""
import hashlib
import http.client
import json
import os
import sys
import threading
from urllib.parse import quote

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from helper import Library, check, newest_export, path_of, serve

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


def test_changes_nothing(run):
    s, root, ask, tmp, files = run
    look = lambda: {p: (hashlib.sha256(p.read_bytes()).hexdigest(), p.stat().st_mtime_ns) for p in sorted(tmp.rglob("*")) if p.is_file()}
    before = look()
    for p in ("/", "/library", "/playlist/0", "/audio/0", "/audio/1", "/audio/2"):
        ask(root + p)
    for m in ("PUT", "DELETE", "HEAD", "OPTIONS"):
        assert ask(root + "/audio/0", m)[0] == 501
    assert look() == before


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
