# public/assets/sky

The stars of the real sky of the arenas in the solar system (see `src/world/starmap.ts`, loaded by `src/assets.ts`), packed by `tools/sky/stars.ts` (`npm run sky`) from the Yale Bright Star Catalogue. The Milky Way behind them is generated in code (`src/world/milkyway.ts`), as are the stars fainter than the catalogue's limit; nothing of either lies here.

| File | What it is |
|---|---|
| `stars.bin` | The catalogue's 9,096 stars, the brightest first, 8 bytes each (see `src/world/starfile.ts`): right ascension and declination in the celestial frame (ICRF/J2000 equatorial; uint16 each), color (3 bytes, linear, the brightest channel 255), and brightness (a byte on a logarithmic scale). 73 KB. |

## Source and license

The Yale Bright Star Catalogue, 5th revised edition (preliminary version): D. Hoffleit and W. H. Warren Jr., "The Bright Star Catalogue, 5th Revised Ed. (Preliminary Version)", Astronomical Data Center, NSSDC/ADC, 1991 (catalogue V/50). Used as NASA's High Energy Astrophysics Science Archive Research Center (HEASARC) distributes it, as its table BSC5P ([description](https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/bsc5p.html)):

- `heasarc_bsc5p.tdat.gz` from https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_bsc5p.tdat.gz (913,895 bytes, SHA-256 `122628cde2d8bedf7e16ddf5f888167ac58c04b5592d6155408ce297f3073931`, fetched 2026-10-30; the tool fetches it into npm's cache and uses it only with this hash). Its header says `table_security = public`.

License: the two sources say different things, and which holds for the game's use is open (a legal question for Johannes; see `docs/truths/sky.md`, SKY-01).

- NASA's open data portal lists this very dataset, ["Bright Star Catalog"](https://data.nasa.gov/dataset/bright-star-catalog) ("The BSC5P database table contains data derived from the Bright Star Catalog, 5th Edition, preliminary", publisher "High Energy Astrophysics Science Archive Research Center", identifier `ivo://nasa.heasarc/bsc5p`), with `accessLevel` "public" and `license` "https://www.usa.gov/government-works" (its rights field reads "other-license-specified"; read 2026-12-08). U.S. government works are not protected by U.S. copyright law (17 U.S.C. § 105).
- HEASARC's description of the table, "A Note on Licensing" (read 2026-12-08): "The HEASARC provides this catalog as a resource to the astronomical community solely for the purposes of scientific research. The HEASARC does not own the copyright and, therefore, does not control the licensing for commercial usage, nor can we clarify its terms of use beyond its usage in scientific research or provide legal advice on intellectual property rights. The last printed version of the Yale Bright Star Catalog was the 4th edition, and it is copyright by Yale University Observatory. While the last version (the preliminary 5th edition), the one that the HEASARC has in its database, was never made available in a printed form. It is possible that Yale University Observatory and/or the authors listed in the References section still retain the copyright and intellectual property rights on this 5th edition."

The two statements disagree. What `stars.bin` takes of the catalogue are scientific data, the stars' places, magnitudes and colors; Johannes judged them free to use, credited as below (2026-12-10). As USAGov's page on government works says, government materials are never used so as to imply an agency's endorsement: the game's use implies none by NASA. Credit: Hoffleit and Warren (1991), Yale University Observatory and NASA's Astronomical Data Center; distributed by NASA's HEASARC.

## Changes

- Of each star only its place (J2000; its proper motion is not applied), its magnitude and its color index B−V (for the 310 stars without B−V, the middle of its spectral class's main sequence) are kept; the 14 entries that are no stars (novae, clusters, galaxies kept for their numbers) are left out.
- The magnitude is the field `vmag`, which HEASARC labels "Photographic Magnitude": on the UBV system for most stars, reduced to it from the Harvard Revised Photometry of 1908 for 234 (code R), the original HR magnitude for 72 (code H); all are taken alike, as are values the catalogue flags uncertain or questionable.
- The magnitude becomes the star's brightness by Pogson's ratio: 1 at the sixth magnitude, 10^0.4 (about 2.512) times as bright for each magnitude brighter (`magnitudeFlux`), Sirius about 964. The byte keeps it on a logarithmic scale, 16 steps to a doubling from 1/64 up to about 980, which holds Sirius.
- The color index becomes the color of a black body as hot as Ballesteros's formula (2012) says, seen through the CIE 1931 color matching functions in sRGB, a quarter paler (`starColor`).
