# tools/check

One command for every quality gate, so none is forgotten.

- `check.ts`: runs the gates one after another and sums them up in a table (pass or FAIL, seconds); every gate runs even when an earlier one failed, and the exit code is not zero when any failed.
  - `npm run check`: types (`typecheck`), duplicated code and style rules (`dupes`), the unit tests with their coverage (`coverage`, the translations' completeness among them; a folder under its floor in `vitest.config.ts` fails it). A few minutes at most; run it before every commit.
  - `npm run check:full`: the same, then the campaign's jobs flown by a simulated Host (`jobs`, a few minutes, see `src/test/jobsuite.ts`), the story's jobs flown by a casual Host (`jobs:casual`, the casual gate, a few minutes more), the whole story in one sitting (`story`, see `src/test/story.ts`), the voices (`voice`, rendered before the dev server needs them), the listening round over new spoken lines (`voice:listen`, see `tools/voice/listen.ts`), the browser tests (`e2e`, against the dev server, which it starts if none runs) and the balance runs (`balance`, about fifty minutes). Run it after changes to bots, weapons, damage, a mode's rules, the network or the round flow, and every few merges.
