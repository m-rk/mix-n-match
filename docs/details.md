# mix n match in detail

The [front page](../README.md) shows what it does and how to start. This page has the rest.

## The player

`player/` plans a set from a few settings and plays it, counting down each move and saying why. `python3 player/build.py` makes it into one page, `player/mix-n-match.html`. Opened as a file, that page uses made-up tracks, with music it makes itself. It works without an internet connection and sends nothing anywhere.

"To check" shows how fixes will look. They're examples: accepting one changes nothing outside the page.

## Your own playlists

In rekordbox, choose File, then Export Collection in xml format, and save it in your home folder. Then:

```
python3 player/build.py
python3 helper/helper.py
```

It opens in Chrome. Pick a playlist, and it listens to each track once, then plans a set and plays it. Press Ctrl-C to stop. It needs Python 3.10 or later, and nothing else.

- **What it reads:** the export and the music files it names. It changes neither, and never opens rekordbox's database.
- **What it needs from a track:** a beat grid, a key, and hot cues A (where to start) and C (the drop). D (the breakdown) and E (the second drop) help it choose where to leave. Without those, it goes by where the sound thins out. Tracks it can't use are listed with the reason.
- **BPM and grid:** rekordbox's. Each grid is moved by up to a tenth of a second, and never by more than a fifth of a beat, so it sits on the kicks and snares in the sound. The clearest parts of the track decide, so an off-beat bass line doesn't count against it. If the drums sit somewhere else, or the grid drifts off them or jumps to another part of the beat, the track is left out.
- **Beat finder, if you want it:** some right grids seem to drift, often because of the bass line. Our beat finder can hear those tracks too, once you've picked a playlist. It never sees the grid. If it hears the same tempo, and the same beats to within 10 ms, the track plays. If not, the list says what it heard. It never changes a grid. You can start with the rest while it listens, and it waits while a mix plays.
- **Tempo:** a track is sped up or slowed by up to 4%, and its pitch moves with it.
- **Files:** MP3, M4A and WAV. Streaming tracks are left out.
- **Privacy:** the helper answers only this computer, at an address made up afresh each time, and hands over only files in the export. The page can only talk to the helper. Nothing is sent anywhere.

To use the beat finder, set it up as [the analysis page](../analysis/README.md) says, and start the helper with that Python:

```
.venv/bin/python helper/helper.py --model small0.ckpt --heard heard.json
```

`heard.json` keeps what it heard, by rekordbox's track number and never by name, so each track is heard once. It's heard again if the file or the beat finder changes. A changed grid is held against what was heard before. The sound itself is never saved.

`python3 helper/helper.py --check` prints how many tracks and playlists can be played, without any names.

## Track analysis

`analysis/` works out a track's BPM, grid, drops and start, with how sure it is of each, and where a track starts to empty. The player uses that last part, from its own copy of the rule, and the beat finder if you set it up. See [its own page](../analysis/README.md).

## Tests

```
bin/check
```

It runs every test, builds the page and stops at the first failure. It needs Node and Python 3, uses no network and installs nothing. When there are Python tests, they need numpy, soundfile and pytest: set `MNM_PYTHON` to a Python that has them.

`screens.js`, `sound.js`, `to-check.js`, `playlist.js`, `whole-set.js` and `listening.js` in `player/tests/` drive a real browser, so `bin/check` leaves them out. They need [Playwright](https://playwright.dev). For example: `node player/tests/screens.js chromium player/mix-n-match.html`. The last three play a playlist through the helper: `made-up-library.js` makes a library for them, and needs ffmpeg. `listening.js` checks that the sound keeps going while the beat finder listens. `endings.js` scores the player on tracks from `analysis/tests/make_endings.py`, without a browser. So does `grids.js`: it tries each track with its right grid and with wrong ones, and counts which the player takes.
