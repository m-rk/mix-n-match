"""Sending to a made-up library: the rules that must always hold, tried on thousands of made-up cases, and the ways it can go wrong."""
import json
import os
import random
import re
import sys
import xml.etree.ElementTree as ET
from xml.sax.saxutils import quoteattr

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import send
from helper import Library
from send import MADE_UP, WHY, Refused, Sender

ODD = ['a > b', "it's 'quoted'", 'Start="9.9"', "]]>", "é 音 🎚", "&amp;", "<TRACK>", " Num = '7' "]
KINDS = ("bpm", "grid", "start", "cue", "drop")


def build(r, n):
    """A made-up collection with everything a real one may have: odd names, loops, memory cues, grids in parts, empty tracks."""
    rows = []
    for i in range(n):
        q = lambda v: quoteattr(str(v)) if r.random() < 0.8 else "'" + str(v).replace("&", "&amp;").replace("<", "&lt;").replace("'", "&apos;") + "'"
        bpm, at = r.choice([62, 87.5, 124, 126.02, 174]), r.choice([0.025, 0.1, 1.5])
        attrs = [("TrackID", i + 1), ("Name", r.choice(ODD)), ("Artist", r.choice(ODD)), ("Comments", r.choice(ODD)), ("TotalTime", 300), ("Location", f"file://localhost/music/{i}.wav")]
        if r.random() < 0.8:
            attrs.append(("AverageBpm", f"{bpm:.2f}"))
        parts = [f'<TEMPO Inizio="{at:.3f}" Bpm="{bpm}" Metro="4/4" Battito="{r.randint(1, 4)}"/>']
        if r.random() < 0.2:
            parts.append(f'<TEMPO Inizio="{at + 60:.3f}" Bpm="{bpm + 1}" Metro="4/4" Battito="2"></TEMPO>')
        hot = range(8) if r.random() < 0.25 else [x for x in range(8) if r.random() < 0.45]
        for x in hot:
            loop = r.random() < 0.1
            parts.append(f'<POSITION_MARK Name={q(r.choice(ODD))} Type="{4 if loop else 0}" Start="{2 + x * 30 + r.random():.3f}"{" End=" + chr(34) + "299.5" + chr(34) if loop else ""} Num="{x}" Red="40" Green="226" Blue="20"/>')
        parts += [f'<POSITION_MARK Name="" Type="0" Start="{r.random() * 200:.3f}" Num="-1"/>' for _ in range(r.randint(0, 2))]
        if r.random() < 0.3:
            r.shuffle(parts)
        tag = "<TRACK " + r.choice([" ", "\n   "]).join(f"{k}={q(v)}" for k, v in attrs)
        rows.append(tag + "/>" if r.random() < 0.05 else tag + ">" + r.choice(["", "\n    "]).join(parts) + "\n  </TRACK>")
    return ('<?xml version="1.0" encoding="UTF-8"?>\r\n<!-- kept > as it is --><DJ_PLAYLISTS Version="1.0.0"><PRODUCT Name="%s" Version="1"/><COLLECTION Entries="%d">' % ("%s", n)
            + r.choice(["\n", "\r\n  "]).join(rows) + '</COLLECTION><PLAYLISTS><NODE Type="0" Name="ROOT"><NODE Name="All" Type="1" KeyType="0">'
            + "".join(f'<TRACK Key="{i + 1}"/>' for i in range(n)) + "</NODE></NODE></PLAYLISTS></DJ_PLAYLISTS>")


def ask(r, t):
    """Something the page might send for this track, often right and sometimes nonsense."""
    kind, c, g = r.choice(KINDS), t["cues"], t["grid"]
    if r.random() < 0.08:
        return kind, {"to": r.choice([-5, 1e9, True, 3]), "from": -1, "one": 9, "beats": 7, "bpm": 0, "c": -1}
    if kind == "bpm":
        return kind, {"now": g[0][1] if g else 1, "to": round(r.uniform(60, 180), 2), "from": round(r.uniform(0, 2), 3), "one": r.randint(1, 4)}
    if kind == "grid":
        return kind, {"now": 0, "to": 0, "beats": r.choice([-1, 1, 2])} if r.random() < 0.6 else {"now": 0, "to": 0.5, "bpm": 128.0, "from": 0.5, "one": 1}
    if kind == "drop":
        return kind, {"c": 62.5} if "A" in c else {"a": 0.5, "c": 62.5}
    return kind, {"now": c.get("A" if kind == "start" else "C", -1), "to": round(r.uniform(0, 5) if kind == "start" else r.uniform(50, 80), 3)}


def rows(data):
    """Each track's own bytes, and what's around them."""
    got = re.split(rb"(?s)(<TRACK\s+TrackID=.*?(?=<TRACK\s+TrackID=|</COLLECTION>))", data)
    return got[1::2], got[::2]


def cues(data):
    return {t.get("TrackID"): [dict(p.attrib) for p in t.findall("POSITION_MARK")] for t in ET.fromstring(data).find("COLLECTION")}


@pytest.fixture
def quick(monkeypatch):
    monkeypatch.setattr(os, "fsync", lambda f: None)  # the disk's own certainty isn't what's tried here


@pytest.mark.parametrize("seed", range(4))
def test_rules_that_always_hold(tmp_path, quick, seed):
    r, tried, done = random.Random(seed), 0, 0
    for turn in range(18):
        d = tmp_path / str(turn)
        d.mkdir()
        x, f, text = d / "export.xml", d / "library.xml", build(r, 30)
        x.write_bytes((text % "rekordbox").encode())
        f.write_bytes((text % MADE_UP).encode())
        L, s, past = Library(str(x)), Sender(str(f), str(x)), []
        locked = {str(i + 1) for i in range(30) if r.random() < 0.1}
        for _ in range(3):
            old = f.read_bytes()
            items = [(t, *ask(r, t)) for t in r.choices(L.tracks, k=r.choice([1, 10, 25]))]
            no = s.send(items, locked)
            new, sent = f.read_bytes(), [x for i, x in enumerate(items) if i not in no]
            tried, done = tried + len(items), done + len(sent)
            touched = {t["id"] for t, *_ in sent}
            assert not touched & locked
            # Nothing but the accepted tracks changes
            (a, around), (b, around2) = rows(old), rows(new)
            assert around == around2 and len(a) == len(b) == 30
            assert {str(i + 1) for i in range(30) if a[i] != b[i]} <= touched
            # No cue is ever lost, only A and C may change, a full track's never do, and each ends where it was sent
            ends = cues(new)
            for num, before in cues(old).items():
                after, mine = ends[num], {k: v for t, k, v in sent if t["id"] == num}
                fixed = lambda c: [p for p in c if p["Num"] not in ("0", "2")]
                assert fixed(before) == fixed(after)
                hot = {p["Num"] for p in before if p["Num"] != "-1"}
                assert hot <= {p["Num"] for p in after} and len(after) >= len(before)
                if len(hot) == 8 or not set(mine) & {"start", "cue", "drop"}:
                    assert before == after
                at = {p["Num"]: float(p["Start"]) for p in after}
                for k, n in (("start", "0"), ("cue", "2")):
                    assert k not in mine or abs(at[n] - mine[k]["to"]) < 0.001
                for p in before:  # a moved cue keeps its name and colour
                    assert p["Num"] not in ("0", "2") or any({**q, "Start": 0} == {**p, "Start": 0} for q in after)
            if sent:
                past.append(old)
            else:
                assert new == old
            if r.random() < 0.3:
                s = Sender(str(f), str(x))  # the helper was closed and opened again
        # Undo gives back the same bytes, one send at a time
        while past:
            assert s.undo() > 0
            assert f.read_bytes() == past.pop()
        with pytest.raises(Refused):
            s.undo()
        assert x.read_bytes() == (text % "rekordbox").encode()
    assert tried > 400 and done > 100


@pytest.fixture
def one(tmp_path):
    text = ('<DJ_PLAYLISTS><PRODUCT Name="%s"/><COLLECTION>'
            '<TRACK TrackID="1" Name="One" Location="file://localhost/1.mp3" AverageBpm="62.00"><TEMPO Inizio="0.100" Bpm="62.00" Battito="1"/><POSITION_MARK Name="in" Type="0" Start="0.600" Num="0"/><POSITION_MARK Type="0" Start="62.000" Num="2"/><POSITION_MARK Type="0" Start="90" Num="7"/></TRACK>'
            '<TRACK TrackID="2" Name="Two" Location="file://localhost/2.mp3"><TEMPO Inizio="0.100" Bpm="124" Battito="1"/></TRACK></COLLECTION>'
            '<PLAYLISTS><NODE Type="0" Name="ROOT">%s</NODE></PLAYLISTS></DJ_PLAYLISTS>')
    x, f = tmp_path / "export.xml", tmp_path / "library.xml"
    x.write_text(text % ("rekordbox", ""))
    f.write_text(text % (MADE_UP, ""))
    return Library(str(x)).tracks, x, f, text


def test_sends_each_kind(one):
    (t, u), x, f, _ = one
    s = Sender(str(f), str(x))
    assert s.send([(t, "bpm", {"now": 62, "to": 124, "from": 0.1, "one": 3}), (t, "start", {"now": 0.6, "to": 0.1}), (u, "drop", {"a": 0.1, "c": 62.0})], set()) == {}
    a, b = ET.parse(f).getroot().find("COLLECTION")
    assert a.get("AverageBpm") == "124.00" and dict(a.find("TEMPO").attrib) == dict(Inizio="0.100", Bpm="124.00", Battito="3")
    assert [(p.get("Num"), p.get("Start"), p.get("Name")) for p in a.findall("POSITION_MARK")] == [("0", "0.100", "in"), ("2", "62.000", None), ("7", "90", None)]
    assert sorted((p.get("Num"), p.get("Start")) for p in b.findall("POSITION_MARK")) == [("0", "0.100"), ("2", "62.000")]
    assert s.of("1").keys() == {"bpm", "start"} and s.last() == 3
    assert s.send([(t, "bpm", {"now": 62, "to": 124, "from": 0.1, "one": 3})], set()) == {0: WHY["sent"]}
    assert s.send([(u, "grid", {"beats": 1, "now": 0, "to": 0})], set()) == {}
    assert ET.parse(f).getroot().find("COLLECTION")[1].find("TEMPO").get("Battito") == "4"  # the 1 is now one beat later


def test_says_why_not(one):
    (t, u), x, f, text = one
    s, v = Sender(str(f), str(x)), {"now": 0.6, "to": 0.1}
    assert s.send([(t, "start", v)], {"1"}) == {0: WHY["locked"]}
    f.write_text(text % (MADE_UP, '<NODE Type="1" KeyType="0" Name=" analysis LOCK"><TRACK Key="1"/></NODE>'))  # locked since, in the library only
    assert s.send([(t, "start", v)], set()) == {0: WHY["locked"]}
    f.write_text((text % (MADE_UP, "")).replace('Start="0.600"', 'Start="0.700"'))
    assert s.send([(t, "start", v), (dict(t, place="file://localhost/other.mp3"), "start", v), (u, "start", {"now": -1, "to": 0.1})], set()) == {0: WHY["other"], 1: WHY["gone"]}


def test_refuses_anything_not_made_up(one):
    _, x, f, text = one
    with pytest.raises(Refused):
        Sender(str(x), str(x))
    for body in (text % ("rekordbox", ""), "not a library", "<DJ_PLAYLISTS/>"):
        f.write_text(body)
        with pytest.raises(Refused):
            Sender(str(f), str(x))
        assert f.read_text() == body
    assert sorted(p.name for p in f.parent.iterdir()) == ["export.xml", "library.xml"]


def test_undo_leaves_a_changed_library_alone(one):
    (t, _), x, f, text = one
    s = Sender(str(f), str(x))
    s.send([(t, "start", {"now": 0.6, "to": 0.1})], set())
    f.write_bytes(f.read_bytes() + b"\n")
    now = f.read_bytes()
    with pytest.raises(Refused):
        s.undo()
    assert f.read_bytes() == now and (f.parent / "library.xml.sent" / "1.xml").read_text() == text % (MADE_UP, "")


@pytest.mark.parametrize("stops_at", range(1, 4))
def test_a_stop_halfway_changes_nothing(one, monkeypatch, stops_at):
    (t, _), x, f, _ = one
    s, old, real, n = Sender(str(f), str(x)), f.read_bytes(), os.replace, [0]

    def replace(a, b):
        n[0] += 1
        if n[0] >= stops_at:
            raise OSError
        real(a, b)

    monkeypatch.setattr(send.os, "replace", replace)
    with pytest.raises(Refused):
        s.send([(t, "start", {"now": 0.6, "to": 0.1})], set())
    monkeypatch.undo()
    assert f.read_bytes() == old
    again = Sender(str(f), str(x))
    assert again.last() == 0 and again.send([(t, "start", {"now": 0.6, "to": 0.1})], set()) == {} and again.undo() == 1 and f.read_bytes() == old


def test_a_damaged_list_stops_sending(one):
    _, x, f, _ = one
    d = f.parent / "library.xml.sent"
    d.mkdir()
    (d / "steps.json").write_text(json.dumps(dict(steps=[dict(kept="../x.xml", what=[])])))
    with pytest.raises(Refused):
        Sender(str(f), str(x))


def test_the_page_can_send_and_take_back(one, tmp_path):
    import http.client
    import threading

    from helper import serve
    tracks, x, f, text = one
    x.write_text(text % ("rekordbox", '<NODE Type="1" KeyType="0" Name="Analysis Lock"><TRACK Key="2"/></NODE>'))
    page, old = tmp_path / "page.html", f.read_bytes()
    page.write_text("page")
    L = Library(str(x))
    assert L.knows_locks and L.locked == {"2"} and not Library(str(f)).knows_locks
    s, _ = serve(L, str(page), sender=Sender(str(f), str(x)))
    plain, _ = serve(L, str(page))
    for q in (s, plain):
        threading.Thread(target=q.serve_forever, kwargs=dict(poll_interval=0.02), daemon=True).start()

    def ask(q, way, what, body=None, origin=True):
        c = http.client.HTTPConnection("127.0.0.1", q.server_port, timeout=5)
        here = f"127.0.0.1:{q.server_port}"
        c.request(way, f"/{q.token}/{what}", body if body is None or type(body) is str else json.dumps(body), {"Host": here, **({"Origin": "http://" + here} if origin else {})})
        r = c.getresponse()
        return r.status, r.read()

    try:
        p = json.loads(ask(s, "GET", "playlist/0")[1])
        t = p["tracks"][0]
        assert (p["sends"], p["last"], p["knows_locks"], t["locked"], t["lists"], t["sent"]) == (True, 0, True, True, ["Analysis Lock"], {}) and "place" not in t and "id" not in t
        one_, v = [dict(k=0, kind="start", value=dict(now=0.6, to=0.1)), dict(k=1, kind="drop", value=dict(a=0.1, c=62.0))], dict(now=0.6, to=0.1)
        for wrong in ("no", {"list": []}, {"list": [dict(k=9, kind="start", value=v)]}, {"list": [dict(k=0, kind="genre", value=v)]}, {"list": [dict(k=0, kind="start", value={"to": "x"})]}, {"list": [dict(k=True, kind="start", value=v)]}):
            assert ask(s, "POST", "send", wrong)[0] == 400
        assert ask(s, "POST", "send", {"list": one_}, origin=False)[0] == 404 and ask(plain, "POST", "send", {"list": one_})[0] == 404 and ask(plain, "POST", "takeback", "")[0] == 404
        assert f.read_bytes() == old
        got = json.loads(ask(s, "POST", "send", {"list": one_})[1])
        assert got == dict(sent=1, no={"1": WHY["locked"]}, last=1, all={"0": {"start": v}})
        assert f.read_bytes() != old
        assert json.loads(ask(s, "POST", "takeback", "")[1]) == dict(back=1, last=0, all={}) and f.read_bytes() == old
        assert json.loads(ask(s, "POST", "takeback", "")[1])["refused"]
    finally:
        for q in (s, plain):
            q.shutdown()
            q.server_close()
