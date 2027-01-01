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

- **Tempo:** a small beat model hears two half-minutes. The tempo is then weighed against its half and its double, by where kicks, snares and hats fall within the beat. If the model heard a fast tempo, calling it 80 to 95 BPM takes stronger evidence, because broken beats can look half as fast.
- **A second look:** when the hits line up poorly with that tempo, it searches the whole track for one that fits far better. That finds the tempo but not where the beats fall, so the tempo, beat 1 and drops are all marked unsure.
- **First drop:** every bar competes with every other bar, and with there being no drop. The clues are what changes there in the bass, middle, top and drums, how far in it is, and whether other big changes fall on the same 4, 8 or 16-bar line. It offers three choices, and claims a drop only when it's at least 80% sure. On real music those claims aren't right often enough to fill a drop in, so the player's `from-analysis.js` always offers the three and waits for someone to pick.
- **Later drops:** once the first is claimed, the bars after it are scored one at a time.
- **Start:** a whole number of 4-bar blocks before the first choice of drop, at the furthest block with sound in at least 3 of its bars, with or without a beat. Sound means the bass, middle or top is within 20 dB of the track's loud parts. It's only as sure as that drop. Each of the three choices comes with its own start.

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

To learn the weights again, run `tests/fit_tempo.py` and then `tests/fit_drops.py` on the heard files. Learn only from sets `1`, `tempo-build` and `drops-build`. Set `2` and the `unseen` sets are for scoring. `broken-build` was used to work out the second look, not to learn weights.

## Scores

On made-up tracks only. They can't show how well it works on real music.

The `unseen` sets were listened to and scored after the rules were fixed. The `build` sets were used to work the rules out, so their scores are a best case. The first choice of drop counts whether or not it's claimed. A drop is where the count of bars puts it: when the build ends on that line and the full sound only comes later, the line is the right answer. These scores use that rule, which came after the drop weights were learned. The lean away from 80 to 95 BPM went from 4 to 8 after that, which changed no unseen score.

| | Unseen | Build |
|---|---|---|
| Tempo right, tempo sets | 20 of 20 | 19 of 20 |
| First choice of drop right, drops sets | 25 of 30 | 24 of 30 |
| Drop among the best three | 28 of 30 | 28 of 30 |
| First drop claimed, and right | 8 of 12 | 8 of 9 |
| Drop claimed on a track without one | 0 of 3 | 0 of 3 |
| Start right, where the drop is right | 10 of 22 | 11 of 21 |

The one wrong tempo is a slow track at 88 BPM. The beat model heard it at double speed, and the lean away from 80 to 95 BPM kept it there, with high certainty.

The broken sets have loose, played-sounding beats and are harder:

| | Unseen | Build |
|---|---|---|
| Tempo right | 27 of 30 | 29 of 30 |
| Right tempo, but marked unsure | 2 | 2 |
| First choice of drop right | 21 of 30 | 19 of 30 |
| Drop among the best three | 23 of 30 | 26 of 30 |
| First drop claimed, and right | 3 of 3 | 5 of 6 |
| Start right | 12 of 26 | 15 of 27 |

Every wrong tempo there was halved, and one wasn't marked unsure. The scores first given here were wrong, because the made-up tracks were at fault: their drums stopped after the first bar of each section. The second look was worked out on those tracks, and hasn't been shown to help on proper ones.

On set `2`, the easier tracks, 43 have a steady tempo: BPM 43, beat 1 40, first choice of drop 33, start 32. It claims 31 first drops, 29 of them right.

**The start rule does worse here than the one before it.** Over all eight made-up sets, on the 216 tracks with a steady tempo and a drop, it gets 135 starts right. The old rule, which waited for a beat, got 193. It got 22 of 22 and 21 of 21 on the drops sets, 22 of 26 and 24 of 27 on the broken ones, and 35 on set `2`.

A check on real music decided it, with the marks written down first, and there the new rule was clearly better. The made-up tracks mislead here because of what they call the start. Many open with music that has no beat, and their answer is always the first beat after it. The new rule counts that music as part of the track, so it answers earlier.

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

`node player/tests/endings.js` scores the player's version from the sound files. On `fresh` it was right on 39 of 40 tracks, and its one miss was marked unsure.

`node player/tests/grids.js` scores the player's grid check: each track is tried with its right grid and with wrong ones. `grids` is 120 tracks made after the rule was fixed, and scored once. The loose beats are the 53 tracks with a drop from `broken-build` and `broken-unseen` in `make_tracks.py`. The grid check wasn't tuned on them.

| | `grids` | Loose beats |
|---|---|---|
| Right grid, left out | 2 of 120 | 3 of 53 |
| Moved a quarter of a beat, used | 0 of 240 | 0 of 106 |
| Moved half a beat, used | 1 of 240 | 0 of 106 |
| Drifts a tenth of a beat over the track, used | 0 of 240 | 0 of 106 |
| Drifts 0.3 of a beat, used | 3 of 240 | 0 of 106 |
| Jumps a quarter of a beat halfway, used | 25 of 240 | 16 of 106 |

One of the two left out of `grids` had under 24 bars after the drop, which has nothing to do with the grid. The figures first given here for loose beats were far worse, because the made-up tracks were at fault: their drums stopped after the first bar of each section.

Real music is harder than either set. A bass note just behind the kick, or a sound file that starts well off its grid in a fast track, can still get a right grid left out.

It can't hear everything:

- When only the kick and snare leave and the bass plays on, the levels hardly move. It may answer with a later bar.
- When a loud kick covers the bass, the bass leaving can go unheard. It may name the music instead.
- A fade has no exact bar, so it's always less sure of one.

## The beat finder's say on a grid

`finder.py` lets the player's helper ask the beat finder about a track. It hears the sound and never the grid, and answers with one steady beat. The player asks only when the drums seem to slide against the grid. The track is used if the finder hears the same tempo, and every beat agrees to within 10 ms once one shift is taken out. Half or double the tempo isn't enough, as that couldn't show a grid that's half a beat out.

`tests/make_grids.py` makes seven kinds of track to test that, 50 of each in `unseen`. Each is tried with its right grid and 16 wrong ones.

```sh
python tests/make_grids.py OUT unseen bass 0 50
FINDER="python small0.ckpt" node ../player/tests/grids.js OUT/bass_unseen_*.mp3
```

On those 350 tracks, the finder let in no wrong grid that the player's own check had kept out. It helped one kind, the bass note just behind the kick. Its scores, without the finder and with it:

| Bass note just behind the kick | Without | With |
|---|---|---|
| Right grid, left out | 31 of 50 | 7 of 50 |
| Right grid, sound 50 ms off it, left out | 62 of 100 | 22 of 100 |
| Right grid, BPM rounded, left out | 28 of 50 | 7 of 50 |

On the other six kinds, the scores are the same with the finder and without it. Each wrong grid was tried 100 times on each kind:

| Grid | Tight | Loose | Halftime | Bass | Slow | Loud off-beat bass | Sound 70 ms off |
|---|---|---|---|---|---|---|---|
| Right, left out (of 50) | 0 | 3 | 2 | 7 with, 31 without | 1 | 18 | 50 |
| Moved a quarter of a beat, used | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| Moved a third of a beat, used | 0 | 0 | 0 | 1 | 0 | 18 | 0 |
| Moved half a beat, used | 0 | 1 | 2 | 0 | 1 | 36 | 0 |
| Drifts a tenth of a beat, used | 0 | 0 | 0 | 10 | 0 | 0 | 0 |
| Drifts 0.3 of a beat, used | 0 | 0 | 0 | 5 | 0 | 0 | 0 |
| Drifts a whole beat, used | 0 | 0 | 0 | 2 | 0 | 1 | 0 |
| Jumps a quarter of a beat halfway, used | 13 | 10 | 11 | 1 | 16 | 0 | 5 |
| Jumps a quarter of a beat three quarters through, used | 66 | 73 | 64 | 24 | 49 | 32 | 3 |

So on those tracks the player's own check had two weak spots, which the finder didn't change. It often missed a jump late in a track. And when an off-beat bass is louder than the kick, it can take a grid that's a third or half a beat out. Tracks whose sound sits 70 ms off the grid are left out as off the grid, not as sliding, so the finder isn't asked about them.

## A grid that jumps

The first weak spot now has its own check, in the player. It lays each eight bars of kicks and snares over one bar, and compares what comes after each point with what came before. If the drums fit clearly better somewhere else in the beat, the track is left out. Music that jumps while its grid doesn't is left out too.

It was worked out on `build` and `unseen`. What it had to reach was written down before `fresh` was made: 50 more tracks of each kind, scored once. Wrong grids used, of 100 tries on each kind, before and after:

| Grid | Tight | Loose | Halftime | Bass | Slow | Loud off-beat bass | Sound 70 ms off |
|---|---|---|---|---|---|---|---|
| Jumps halfway | 12, now 0 | 11, now 1 | 10, now 0 | 2, now 0 | 6, now 0 | 1, now 0 | 1, now 0 |
| Jumps three quarters through | 58, now 4 | 80, now 1 | 63, now 4 | 34, now 1 | 62, now 6 | 39, now 6 | 4, now 0 |

No other wrong grid got through more often. The cost was one halftime track of the 350, left out with its right grid. That's 1 in 50 for its kind, which is the most that was allowed. The second weak spot is still there.

## What To check suggests

`player/suggest.js` turns this into suggestions for a real track. It holds what rekordbox has against what the analysis hears, and shows a suggestion only when the player's own grid check backs it up. `finder.py` hands it the tempo, beat 1, the three likeliest drops and the start counted back from every bar, each in numbers only.

`node player/tests/suggest.js` tries each made-up track as rekordbox would have it with nothing wrong, and then with one thing wrong at a time. A suggestion is right if it puts back what was there.

```sh
python tests/make_grids.py OUT checks tight 0 15
FINDER="python small0.ckpt" node ../player/tests/suggest.js OUT/*.mp3
```

The rules were worked out on 112 tracks from `unseen`. Then the pass marks were written down: a kind stays only if 98 in 100 are right where it says "Sure" and 90 in 100 where it says "Fairly sure", and at most 1 in 100 tracks with nothing wrong may get one. `checks` is 105 new tracks, 15 of each of the seven kinds, scored once:

| Kind | Right, where sure | Right, where fairly sure |
|---|---|---|
| BPM | 229 of 229 | 132 of 132 |
| Grid | 696 of 697 | 282 of 283 |
| Start cue | 203 of 203 | 149 of 150 |
| Drop cue, moved onto the beat or the bar | 183 of 183 | 122 of 122 |

None of the 105 tracks got a suggestion with nothing wrong, whichever cues it had. It stays quiet a lot, because it has to be sure:

| What was wrong | Found |
|---|---|
| Tempo half, double, or 0.05 to 1.3 BPM out | 344 of 525 |
| Tempo 0.02 BPM out | 17 of 105 |
| Grid a quarter, a third or half a beat out | 532 of 840 |
| Grid jumps a quarter of a beat halfway | 72 of 105 |
| Grid changes tempo halfway when the music doesn't | 46 of 105 |
| The 1 on the wrong beat | 328 of 630 |
| Cue C off the beat, or a beat out | 305 of 525 |
| No cue A, or cue A up to a bar out | 352 of 496 |

Made-up tracks with one fault at a time are easier than real ones, so expect less of it on real music.

Four kinds aren't suggested:

- **Where the drop is**, for a track with no cue C. Our first choice isn't right often enough, as the scores above show, so the three places are only shown.
- **Genre.** Nothing here hears it, and made-up tracks can't test it, as their genre is only the tempo and drum pattern we gave them. Even so, a guess from those two got 78 in 100 right among house, techno, trance and disco.
- **Key.** Nothing here hears it yet.
- **A grid under about 60 ms late**, as rekordbox and Chrome can differ by up to 51 ms on where an MP3 or M4A starts.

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
