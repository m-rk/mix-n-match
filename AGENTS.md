# Instructions for coding agents

mix-n-match automixes a rekordbox library, teaches transitions by showing them live, and suggests fixes to each track.

## This repo is public

Anyone can read everything committed here: code, tests, docs, pictures, file names, commit messages and pull requests. Once pushed, treat it as public for good.

- No personal details: names, emails, addresses, home folder paths, computer names, account names or chat links.
- No real library: track lists, playlists, play counts, cue points, exports, databases, or pictures of them. Tests and pictures use made-up tracks and artists.
- No keys or tokens. Settings that differ between people come from a config file outside the repo.
- Keep features general, so they work with anyone's library.
- Check the whole change for these before each commit, images and generated files included.

## Rules

- The player is a page for Chrome, in plain HTML, CSS and JavaScript with no dependencies. A small helper program on the same computer (`helper/`, plain Python with no dependencies) hands it playlists and music files, and never writes to either. Propose anything beyond that with reasons before adding it.
- Never open, copy or change a real rekordbox library. Test on a made-up one.
- Suggestions only: nothing changes a track until it's accepted, and every write keeps a backup and can be undone.
- Keep music files, track lists and playlists out of this repo. Test sounds are made by us or openly licensed, with source and licence written beside them.
- Send no track details to an outside service until that's been agreed.
- Don't remove or work around copy protection.
