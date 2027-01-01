# The big moments' sounds

Mixes the recorded sounds of a round's start, a fight and a nova into one file for the game, `public/assets/sounds/epic/epic.mp3`, with an index of where each mix lies (`epic.json`). Run by `npm run sounds`, which `npm run dev` and `npm run build` call; a render whose inputs did not change is kept.

The recordings are bought (Ocular Sounds, "Quantum" and "Next-Gen UI"). Their license allows them in a game and forbids handing them on as files, so they lie in a private repository, and neither they nor the mixes are committed here or put into a release or an artifact. **Whoever builds without them hears nothing in those places**; everything else plays.

| File | What it does |
|---|---|
| `cues.ts` | The mixes: which sounds, when each strikes, how loud, how fast |
| `mix.ts` | Lays a mix's sounds over each other; makes a recording go round without a seam |
| `source.ts` | Finds the recordings: the folder `SOUNDS_DIR`, a checkout at `../SolarTournament-Sounds/repo`, or the private repository through the read-only key in `SOUNDS_DEPLOY_KEY` (its line breaks may be written as `\n`), at the commit pinned there |
| `render.ts` | Renders all of it, evens out the loudness and writes the file and its index. A key that does not work stops every build but Cloudflare's: CI has mixed the same sounds before it, and a site without them is better than no new site |
| `places.ts` | By hand (`npm run places -- <folder>`): mixes the loops of the rooms the clone stands in in person, `public/assets/sounds/places/`, and cuts the thunder, `public/assets/sounds/thunder/`, and what strikes the hull, `public/assets/sounds/hull/`, from CC0 recordings of Freesound (`rooms`, `thunder` or `hull` after the folder makes one alone). Those are free, so they are kept in this repository |

A new recording goes into the private repository first; then its commit is pinned in `source.ts`. The game plays the mixes in `src/sound/epic.ts` and `src/sound/audio.ts`.
