/**
 * Packs the stars of the real sky (see src/world/starmap.ts) into public/assets/sky/stars.bin
 * from the Yale Bright Star Catalogue, 5th revised edition (Hoffleit and Warren, 1991), as NASA's
 * HEASARC distributes it (its table BSC5P): every star of it with its place (J2000), its
 * magnitude (the field `vmag`) as its brightness, and its color index B−V (or, where it gives
 * none, its spectral class) as its color. How the table is read and packed is
 * src/world/starfile.ts's (`readCatalogue`, `packStars`).
 *
 * The catalogue (about 0.9 MB) is fetched once into npm's cache directory (SKY_SOURCES moves it)
 * and used only if its SHA-256 is the one pinned here. Run with `npm run sky`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPinned, sha256, toolCache, writeWhole } from '../pinned.ts';
import { packStars, readCatalogue } from '../../src/world/starfile.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const out = join(root, 'public/assets/sky/stars.bin');
const cache = process.env.SKY_SOURCES ?? join(toolCache(), 'sky');

/** The catalogue as HEASARC's archive serves it, and its SHA-256 as fetched on 2026-10-30. */
const SOURCE = {
  url: 'https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_bsc5p.tdat.gz',
  file: 'heasarc_bsc5p.tdat.gz',
  sha256: '122628cde2d8bedf7e16ddf5f888167ac58c04b5592d6155408ce297f3073931',
};

async function source(): Promise<Buffer> {
  const path = join(cache, SOURCE.file);
  if (existsSync(path)) {
    const bytes = readFileSync(path);
    if (sha256(bytes) === SOURCE.sha256) return bytes;
  }
  console.log(`Fetching ${SOURCE.url}`);
  const bytes = await fetchPinned(SOURCE.url, SOURCE.file, SOURCE.sha256);
  mkdirSync(cache, { recursive: true });
  writeWhole(path, bytes);
  return bytes;
}

const stars = readCatalogue(gunzipSync(await source()).toString('latin1'));
const file = packStars(stars);
writeFileSync(out, file);
console.log(`${stars.length} stars written to ${out} (${file.byteLength} bytes)`);
