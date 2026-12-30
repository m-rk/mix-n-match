# mix-n-match

Automixes tracks from a rekordbox library and shows each transition as it happens, so you can learn it. For every track it plays, it suggests fixes: BPM, grid, key, cue points for the start and the drop, genre and playlists.

## Try it

`player/` plans a set from a few settings and plays it, counting down each move and saying why. For now it uses made-up tracks, with music the page makes itself. It doesn't read a rekordbox library yet.

```
python3 player/build.py
```

Then open `player/mix-n-match.html` in Chrome. It works without an internet connection and sends nothing anywhere.

"To check" shows how fixes will look. They're examples: accepting one changes nothing outside the page.

## Track analysis

`analysis/` works out a track's BPM, grid, drops and start, with how sure it is of each. The player doesn't use it yet. See `analysis/README.md`.

## Tests

```
bin/check
```

It runs every test, builds the page and stops at the first failure. It needs Node and Python 3, uses no network and installs nothing. When there are Python tests, they need numpy, soundfile and pytest: set `MNM_PYTHON` to a Python that has them.

`screens.js`, `sound.js` and `to-check.js` in `player/tests/` drive a real browser, so `bin/check` leaves them out. They need [Playwright](https://playwright.dev). For example: `node player/tests/screens.js chromium player/mix-n-match.html`.

## Licence

MIT. See `LICENSE`. The two fonts in `player/fonts/` are under the SIL Open Font License, with their licences beside them.
