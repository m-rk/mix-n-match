# Track analysis

Works out a track's BPM, grid, beat 1, drops and start, each with a certainty. It only reads files. It's a tool for trying out the analysis: using Python here doesn't settle what the app is built with.

| File | What it does |
|---|---|
| `file_start.py` | Finds where the music really begins in an MP3 or M4A, so times match what other players show |
| `hear.py` | The slow part, about 3 seconds a track: finds beats, hits and loudness |
| `judge.py` | The quick part: turns those into answers |
| `empties.py` | Finds where a track starts to empty for good, so it can be mixed out there |
| `weights.json` | What the quick part learned from made-up tracks |

## How it decides

- **Tempo:** a small beat model hears two half-minutes. The tempo is then weighed against its half and its double, by where kicks, snares and hats fall within the beat.
- **Drops:** every bar is scored on what changes there in the bass, low end, middle, top and drums. It offers three choices, and says there's a drop only when it's at least 80% sure.
- **Start:** a whole number of 4-bar blocks before the first drop, at the furthest block that has a beat.

## Try it

```sh
pip install -r requirements.txt
python tests/make_tracks.py OUT tempo-build 0 20
python tests/listen.py small0.ckpt HEARD OUT/*.mp3
cp OUT/*.json HEARD/
python tests/score.py -v HEARD/*.npz
pytest tests
```

`small0.ckpt` is the small model from [Beat This!](https://github.com/CPJKU/beat_this), whose page lists where to get it.

To learn the weights again, run `tests/fit_tempo.py` and then `tests/fit_drops.py` on the heard files. Learn only from sets `1`, `tempo-build` and `drops-build`. Set `2` and the two `unseen` sets are for scoring.

## Scores

On made-up tracks only. They can't show how well it works on real music.

The `unseen` sets were listened to and scored once, after the rules were fixed. The `build` sets were learned from, so their scores are a best case.

| | Unseen | Build |
|---|---|---|
| Tempo right, tempo sets | 20 of 20 | 20 of 20 |
| First choice of drop right, drops sets | 27 of 30 | 28 of 30 |
| Drop among the best three | 29 of 30 | 29 of 30 |
| Drop claimed on a track without one | 0 of 3 | 0 of 3 |
| Start right, where the drop is right | 24 of 24 | 25 of 25 |

On set `2`, the easier tracks, 43 have a steady tempo: BPM 43, beat 1 40, first drop 39, start 35. Five of those tracks start a number of bars before the drop that isn't a multiple of four, so the 4-bar rule can't find their start.

Beat 1 can be wrong while its certainty is high, and the drop and start then move with it.

## Where a track starts to empty

`empties.py` reads the bar-by-bar levels from `judge.py` and a drop. Each band is held against its own level when the track is full, bar for bar over a four-bar phrase. A band has emptied at the first bar after which it never gets back near that level, so a breakdown before a second drop doesn't count. The answer is the first band to go: its bar, how many bars after the drop, which bands thinned out, and how sure it is. It never reads hot cues.

`player/empties.js` is the same rule for the player. `tests/empties.json` holds both to the same answers, so change them together.

`tests/make_endings.py` makes tracks with ten kinds of ending, 40 in each set. In most of them drum and bass, breaks or garage drums play. The right grid and drop are given, so the score covers this rule only.

```sh
python tests/make_endings.py OUT build 0 40
python tests/listen.py small0.ckpt HEARD OUT/*.mp3
cp OUT/*.json HEARD/
python tests/score_endings.py -v HEARD/*.npz
```

Made-up tracks only. `unseen` was scored once, and two of its misses came out sure. The rule was then changed, so `unseen` counts as learned from too. `fresh` was made after that first score, and scored once with the changed rule.

| | Fresh | Unseen, first rule | Unseen | Build |
|---|---|---|---|---|
| Right within a bar | 39 of 40 | 35 of 40 | 35 of 40 | 36 of 40 |
| Misses marked unsure | 1 of 1 | 3 of 5 | 5 of 5 | 4 of 4 |
| Right but marked unsure | 14 | 9 | 8 | 9 |

`node player/tests/endings.js` scores the player's version from the sound files. On `fresh` it was right on 36 of the 37 tracks it could use, and its one miss was marked unsure. It left out three because it couldn't hold the grid to their drums.

It can't hear everything:

- When only the kick and snare leave and the bass plays on, the levels hardly move. It may answer with a later bar.
- When a loud kick covers the bass, the bass leaving can go unheard. It may name the music instead.
- A fade has no exact bar, so it's always less sure of one.

## Licences

All the test music is made by `tests/make_tracks.py`. Nothing is sampled.

| Package | Licence |
|---|---|
| beat-this | MIT. Its page gives no separate licence for the trained model, so the model is downloaded, not kept here |
| torch, torchaudio | BSD and other permissive licences |
| soundfile | BSD. Its download includes libsndfile, which is LGPL |
| soxr | LGPL 2.1 or later |
| numpy, scipy | BSD |
| pytest | MIT |

One test makes M4A files with PyAV and is skipped without it. PyAV isn't in `requirements.txt`, because its download includes GPL parts. On a Mac, M4A files are read with the system's own converter.
