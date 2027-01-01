# tools/sky

The stars of the real sky of the arenas in the solar system, packed into `public/assets/sky/stars.bin` (source, license and what is kept: `public/assets/sky/README.md`). The Milky Way and the fainter stars are generated in code by the game itself (`src/world/milkyway.ts`); nothing here makes them.

| File | What it does |
|---|---|
| `stars.csv` | What Wikidata (CC0) says of the 8,876 bright stars it numbers: number (HR), place (J2000), magnitudes in V, B, G and J, color index B−V, spectral type; an empty field is not known there |
| `stars.ts` | Packs that table into `stars.bin`: `npm run sky`, a second, only when the table or the packing changes |
| `fetch.ts` | Asks Wikidata's query service again and rewrites `stars.csv`: `npm run sky:fetch`, half a minute, only to take corrections made there in. It leaves out the entries that are no stars, a place entered wrongly, and of several items with one number all but the brightest; look at the difference before committing it |

Both the table and `stars.bin` (71 KB) are committed, so neither the build nor a developer needs these otherwise. How the table is read and packed (`readStars`, `packStars`), the star file's layout, how a magnitude becomes a brightness and a color index a color are in `src/world/starfile.ts`, shared with the game, so the file is made with the very functions that read it back; `src/world/starmap.test.ts` checks the shipped file.
