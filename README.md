<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/mark-on-dark.svg">
  <img src="assets/mark-on-light.svg" alt="" width="112">
</picture>

# mix n match

**mix n match gives you mixing skills and refines your library.**

It plans a set, plays it, and shows you every move on the decks before it happens, with the reason why.

<p><img src="docs/pictures/mid-mix.png" alt="Two decks in the middle of a bass swap, with both tracks' waveforms, the mixer and the move being made" width="100%"></p>

</div>

- **Watch real transitions.** Every fader, EQ and filter move is drawn on the decks and the mixer as you hear it.
- **Use your own music.** Pick a rekordbox playlist and it plans the set from your grids, keys and hot cues.
- **Keep it to yourself.** It runs on your computer and sends nothing anywhere. It never changes your music or your rekordbox library.

## Try it now

You need Chrome and Python 3.10 or later. Get the code with the green **Code** button above, open a terminal in its folder, and run:

```
python3 player/build.py
```

Then open `player/mix-n-match.html` in Chrome and press Play. It starts with made-up tracks, so you don't need any music.

### Play your own playlists

1. In rekordbox, choose **File**, then **Export Collection in xml format**, and save it in your home folder.
2. Run `python3 helper/helper.py`. It opens in Chrome.
3. Pick a playlist. It listens to each track once, plans a set and plays it.

Your tracks need a beat grid, a key, and two hot cues: A where you'd start the track, and C on the drop. With the beat finder, you can pick the drop here if there's no C. [What it needs and what it reads](docs/details.md#your-own-playlists) has the rest.

## Know what's coming, and why

<p><img src="docs/pictures/next-move.png" alt="Drop in 2 bars: pull fader 2 all the way down, because the new track drops there and should be alone" width="100%"></p>

It counts down to each move, says exactly what to do, and explains the choice. Missed it? Watch the move again. With the made-up tracks, you can slow it to half speed too.

## Practise the mixes you want

<p><img src="docs/pictures/plan-a-set.png" alt="Settings for genre, how far the key can move, which transitions to use and how quickly it moves on" width="100%"></p>

Choose the genres, how far the key can move, and the pace. Turn off any transitions you don't want: bass swaps, filter fades or quick cuts. It plans the set to fit.

## See what could be tidied

<p><img src="docs/pictures/to-check.png" alt="Made-up tracks with a suggested BPM, grid, start cue or drop cue for each, to accept or skip" width="100%"></p>

**To check** listens to a playlist of yours and suggests fixes to BPM, grids, start cues and drop cues, each with the reason. It says nothing where it isn't sure. Accept or skip each one, and undo any of them. It needs [the beat finder](docs/details.md#your-own-playlists), an optional extra.

## What it can't do yet

- **Fixes stay in mix n match.** It remembers what you accept, but doesn't send it to rekordbox or use it in mixes yet. Sending only works with [a made-up library](docs/details.md#sending-what-you-accept) so far. It doesn't suggest genres, keys or playlists for your own tracks.
- **It needs your cues.** It only suggests where the start and the drop may be, so a track without hot cues A and C is left out, unless it only needs its drop and you pick it here.
- **It can't play everything.** Streaming tracks are left out, and so are tracks whose grid seems to drift or jump off the drums. It tells you which, and why. Some of those grids are right: [the beat finder](docs/details.md#your-own-playlists), an optional extra, lets in the ones it agrees with.
- **It plays MP3, M4A and WAV,** in Chrome only.
- **It shows you, but doesn't listen to you.** It can't yet follow what you do on your own decks.

## More

- [How it works with your music, and how to run the tests](docs/details.md)
- [The track analysis](analysis/README.md), which works out BPM, grid, drops and start for the suggestions

MIT licence. See [LICENSE](LICENSE). The two fonts in `player/fonts/` are under the SIL Open Font License, with their licences beside them.
