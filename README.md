# mix-n-match

Automixes tracks from a rekordbox library and shows each transition as it happens, so you can learn it. For every track it plays, it suggests fixes: BPM, grid, key, cue points for the start and the drop, genre and playlists.

## Try it

`player/` plans a set from a few settings and plays it, counting down each move and saying why. Opened as a file, it uses made-up tracks, with music the page makes itself.

```
python3 player/build.py
```

Then open `player/mix-n-match.html` in Chrome. It works without an internet connection and sends nothing anywhere.

"To check" shows how fixes will look. They're examples: accepting one changes nothing outside the page.

## Track analysis

`analysis/` works out a track's BPM, grid, drops and start, with how sure it is of each, and where a track starts to empty. The player only uses that last part, from its own copy of the rule. See `analysis/README.md`.

## Play your own playlists

In rekordbox, choose File, then Export Collection in xml format, and save it in your home folder. Then:

```
python3 player/build.py
python3 helper/helper.py
```

It opens in Chrome. Pick a playlist, and it listens to each track once, then plans a set and plays it. Press Ctrl-C to stop. It needs Python 3.10 or later, and nothing else.

- **What it reads:** the export and the music files it names. It changes neither, and never opens rekordbox's database.
- **What it needs from a track:** a beat grid, a key, and hot cues A (where to start) and C (the drop). D (the breakdown) and E (the second drop) help it choose where to leave. Without those, it goes by where the sound thins out. Tracks it can't use are listed with the reason.
- **BPM and grid:** rekordbox's. Each grid is moved by up to a tenth of a second, and never by more than a fifth of a beat, so it sits on the kicks and snares in the sound. The clearest parts of the track decide, so an off-beat bass line doesn't count against it. If the drums sit somewhere else, or the grid drifts off them, the track is left out.
- **Tempo:** a track is sped up or slowed by up to 4%, and its pitch moves with it.
- **Files:** MP3, M4A and WAV. Streaming tracks are left out.
- **Privacy:** the helper answers only this computer, at an address made up afresh each time, and hands over only files in the export. The page can only talk to the helper. Nothing is sent anywhere.

`python3 helper/helper.py --check` prints how many tracks and playlists can be played, without any names.

## Tests

```
bin/check
```

It runs every test, builds the page and stops at the first failure. It needs Node and Python 3, uses no network and installs nothing. When there are Python tests, they need numpy, soundfile and pytest: set `MNM_PYTHON` to a Python that has them.

`screens.js`, `sound.js`, `to-check.js`, `playlist.js` and `whole-set.js` in `player/tests/` drive a real browser, so `bin/check` leaves them out. They need [Playwright](https://playwright.dev). For example: `node player/tests/screens.js chromium player/mix-n-match.html`. The last two play a playlist through the helper: `made-up-library.js` makes a library for them, and needs ffmpeg. `endings.js` scores the player on tracks from `analysis/tests/make_endings.py`, without a browser. So does `grids.js`: it tries each track with its right grid and with wrong ones, and counts which the player takes.

## Licence

MIT. See `LICENSE`. The two fonts in `player/fonts/` are under the SIL Open Font License, with their licences beside them.
