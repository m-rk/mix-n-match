# mix n match in detail

The [front page](../README.md) shows what it does and how to start. This page has the rest.

## The player

`player/` plans a set from a few settings and plays it, counting down each move and saying why. `python3 player/build.py` makes it into one page, `player/mix-n-match.html`. Opened as a file, that page uses made-up tracks, with music it makes itself. It works without an internet connection and sends nothing anywhere.

With the made-up tracks, "To check" shows examples of fixes. Accepting one changes nothing outside the page. With a playlist of your own it shows real ones: see [What to tidy](#what-to-tidy).

## Your own playlists

In rekordbox, choose File, then Export Collection in xml format, and save it in your home folder. Then:

```
python3 player/build.py
python3 helper/helper.py
```

It opens in Chrome. Pick a playlist, and it listens to each track once, then plans a set and plays it. Press Ctrl-C to stop. It needs Python 3.10 or later, and nothing else.

- **What it reads:** the export and the music files it names. It changes neither, and never opens rekordbox's database.
- **What it needs from a track:** a beat grid, a key, and hot cues A (where to start) and C (the drop). D (the breakdown) and E (the second drop) help it choose where to leave. Without those, it goes by where the sound thins out. Tracks it can't use are listed with the reason.
- **No cue C:** with the beat finder, you can pick the drop yourself. It offers the three likeliest places, stacked so you can count the bars, and plays each one round and round. Use one, pick your own spot, or say none fit. The start is counted back from your pick in fours, unless the track has a cue A before it. Nothing is picked for you, and a track isn't mixed until you've picked. Picks are kept with `--decided FILE`, by rekordbox's track number, and never written to rekordbox or the music.
- **BPM and grid:** rekordbox's. Each grid is moved by up to a tenth of a second, and never by more than a fifth of a beat, so it sits on the kicks and snares in the sound. The clearest parts of the track decide, so an off-beat bass line doesn't count against it. If the drums sit somewhere else, or the grid drifts off them or jumps to another part of the beat, the track is left out.
- **Beat finder, if you want it:** some right grids seem to drift, often because of the bass line. Our beat finder can hear those tracks too, once you've picked a playlist. It never sees the grid. If it hears the same tempo, and the same beats to within 10 ms, the track plays. If not, the list says what it heard. It never changes a grid. You can start with the rest while it listens. It waits whenever music plays, and carries on once you pause.
- **Tempo:** a track is sped up or slowed by up to 4%, and its pitch moves with it.
- **Files:** MP3, M4A and WAV. Streaming tracks are left out.
- **Privacy:** the helper answers only this computer, at an address made up afresh each time, and hands over only files in the export. The page can only talk to the helper. Nothing is sent anywhere.

While a set plays, nothing heavy runs beside it. Only the next track is made ready, slowly and well before it's needed, and played tracks are let go except for their last mix. With `--numbers FILE`, the helper keeps counts of how the last set played, every half minute: sound lost, pictures that came late, slow steps and memory. They're numbers only, with no names.

To use the beat finder, set it up as [the analysis page](../analysis/README.md) says, and start the helper with that Python:

```
.venv/bin/python helper/helper.py --model small0.ckpt --heard heard.json --decided decided.json
```

`heard.json` keeps what it heard, by rekordbox's track number and never by name, so each track is heard once. It's heard again if the file or the beat finder changes. A changed grid is held against what was heard before. The sound itself is never saved. `decided.json` keeps what you accept, skip and pick, by track number too. Without it, your choices last until the helper stops.

`python3 helper/helper.py --check` prints how many tracks and playlists can be played, without any names.

## What to tidy

With the beat finder set up, "To check" lists what we'd change in the playlist you picked. It works through the tracks in the background, including those that can't be mixed, and waits while music plays.

- **BPM:** the wrong tempo, half or double the right one, or slightly off so the beats slide.
- **Grid:** off the beat, a tempo that changes when the music's doesn't, or the 1 on the wrong beat.
- **Start cue:** no hot cue A, or one that isn't a whole number of 4-bar blocks before cue C. It needs a cue C to count from.
- **Drop cue:** a hot cue C that's off the beat, or a beat away from the start of a bar. A track with no cue C says "Pick from 3", which opens [the picker](#your-own-playlists). It's never accepted with the others. If it can't be mixed for another reason, it only shows where the drop may be.

A suggestion shows only where the analysis is sure, and where the player's own grid check agrees. So most tracks get none, and some faults go unmentioned. It can't tell when an MP3 or M4A grid is under about 60 ms late, as programs differ by up to 51 ms on where such a file starts. How often each kind is right is on [the analysis page](../analysis/README.md#what-to-check-suggests).

Accept and Skip are remembered by mix n match only. Nothing is written to rekordbox, the export or your music, and mixes still use rekordbox's own grid and cues, or the drop you picked where there's no cue C. A track with all eight hot cues in use shows the better spot, without a way to accept it.

Click a track's name to see all it has now beside what's suggested: BPM, grid, key, start cue, drop cue, genre and playlists, with its hot cues along a line. Key, genre and playlists only show what's there. There's no suggestion for those yet.

**Locked tracks:** the export doesn't say which tracks have Analysis Lock on. Put them in a playlist called "Analysis Lock" and export again. They then say "Locked" first, are left out when you accept many, and are never sent. Without that playlist, the page says it can't tell which are locked.

## Sending what you accept

For now this only goes to a made-up library, to try it out. **Nothing is sent to rekordbox, and "sent" doesn't mean rekordbox has changed.**

```
node player/tests/made-up-library.js FOLDER
.venv/bin/python helper/helper.py --export FOLDER/export.xml --library FOLDER/library.xml --model small0.ckpt --decided decided.json
```

The library is a file in rekordbox's own XML format, marked as made up. The helper refuses any other file, and the export itself. "Send" lists what will go, and what has to wait and why.

- **What changes:** only the tracks you accepted something for. Everything else stays byte for byte the same. Only cues A and C are ever written. No cue is ever removed, and a track with all eight hot cues keeps them as they are.
- **Undo:** the library is kept as it was before each send, in a folder beside it. "Undo the last send" puts it back, also after a restart. If something else has changed the library since, it's left alone.
- **Checked first:** a change isn't sent if the track no longer has what the suggestion was made from.
- **What has to wait:** a new place for the grid in an MP3 or M4A, as rekordbox and Chrome can differ by up to 51 ms on where such a file starts. Half or double speed can go, because rekordbox's own beats show where the grid belongs. So can the 1 on the wrong beat.

**Not known yet:** what rekordbox does when it imports an XML with a track it already has. The [rekordbox 7 manual](https://cdn.rekordbox.com/files/20250925103803/rekordbox7.2.3_manual_EN.pdf) says only that "Import To Collection" adds the selected track to the collection. Neither it nor the [XML format list](https://cdn.rekordbox.com/files/20200410160904/xml_format_list.pdf) says whether the grid and cues are replaced, added to or left. That has to be tried in rekordbox before any of this goes near a real library.

## Track analysis

`analysis/` works out a track's BPM, grid, drops and start, with how sure it is of each, and where a track starts to empty. The player uses that last part, from its own copy of the rule. "To check" uses the rest, if you set up the beat finder. See [its own page](../analysis/README.md).

## Tests

```
bin/check
```

It runs every test, builds the page and stops at the first failure. It needs Node and Python 3, uses no network and installs nothing. When there are Python tests, they need numpy, soundfile and pytest: set `MNM_PYTHON` to a Python that has them.

`screens.js`, `sound.js`, `to-check.js`, `pick.js`, `playlist.js`, `suggestions.js`, `sending.js`, `pick-real.js`, `whole-set.js`, `playing.js` and `listening.js` in `player/tests/` drive a real browser, so `bin/check` leaves them out. They need [Playwright](https://playwright.dev). For example: `node player/tests/screens.js chromium player/mix-n-match.html`. The last seven use a playlist through the helper: `made-up-library.js` makes a library for them, and needs ffmpeg. `listening.js` checks that the beat finder stops when music plays, and carries on after. `playing.js` adds up the work done while a mix plays, in processor time and memory. `endings.js` scores the player on tracks from `analysis/tests/make_endings.py`, without a browser. So does `grids.js`: it tries each track with its right grid and with wrong ones, and counts which the player takes. `suggest.js` tries each track with one thing wrong at a time, and counts how often each kind of suggestion in "To check" is right.
