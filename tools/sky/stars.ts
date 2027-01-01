/**
 * Packs the stars of the real sky (see src/world/starmap.ts) into public/assets/sky/stars.bin
 * from tools/sky/stars.csv, what Wikidata (CC0) knows of them (written by tools/sky/fetch.ts):
 * every star of it with its place (J2000), its magnitude as its brightness and its color index
 * B−V as its color. How the table is read and packed is src/world/starfile.ts's (`readStars`,
 * `packStars`). Run with `npm run sky`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packStars, readStars } from '../../src/world/starfile.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '../../public/assets/sky/stars.bin');

const stars = readStars(readFileSync(join(here, 'stars.csv'), 'utf8'));
const file = packStars(stars);
writeFileSync(out, file);
console.log(`${stars.length} stars written to ${out} (${file.byteLength} bytes)`);
