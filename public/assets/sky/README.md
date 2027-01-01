# public/assets/sky

The stars of the real sky of the arenas in the solar system (see `src/world/starmap.ts`, loaded by `src/assets.ts`), packed by `tools/sky/stars.ts` (`npm run sky`) from what Wikidata knows of them. The Milky Way behind them is generated in code (`src/world/milkyway.ts`), as are the fainter stars; nothing of either lies here.

| File | What it is |
|---|---|
| `stars.bin` | 8,876 stars, the brightest first, 8 bytes each (see `src/world/starfile.ts`): right ascension and declination in the celestial frame (ICRF/J2000 equatorial; uint16 each), color (3 bytes, linear, the brightest channel 255), and brightness (a byte on a logarithmic scale). 71 KB. |

## Source and license

[Wikidata](https://www.wikidata.org), read through its query service on 2026-12-29: every star it gives a number of the Bright Star Catalogue (`P528`, "HR 2491"), with its right ascension and declination (`P6257`, `P6258`), its apparent magnitudes (`P1215`) by their passbands (`P1227`), its color index (`P1458`) and its spectral class (`P215`). The answer lies in `tools/sky/stars.csv`.

License: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Wikidata:Licensing: "All structured data from the main, Property, Lexeme, and EntitySchema namespaces is available under the Creative Commons CC0 License". No credit is asked for; the game names the source all the same.

## Changes

- Of each star only its place (J2000; its proper motion is not applied), its magnitude and its color index B−V are kept. Left out are entries that are no stars (novae, clusters, galaxies), one whose place is entered wrongly, those whose right ascension and declination are the same number, and those without a place or a magnitude.
- The magnitude is the one in V. For the 186 stars without it, it is reckoned from Gaia's G or from J and the color (`readStars`).
- The color index is B less V, else the one given (`P1458` sometimes means U−B, so it comes second), else the middle of the spectral class's main sequence.
- The magnitude becomes the star's brightness by Pogson's ratio: 1 at the sixth magnitude, 10^0.4 (about 2.512) times as bright for each magnitude brighter (`magnitudeFlux`), Sirius about 964. The byte keeps it on a logarithmic scale, 16 steps to a doubling from 1/64 up to about 980, which holds Sirius.
- The color index becomes the color of a black body as hot as Ballesteros's formula (2012) says, seen through the CIE 1931 color matching functions in sRGB, a quarter paler (`starColor`).
