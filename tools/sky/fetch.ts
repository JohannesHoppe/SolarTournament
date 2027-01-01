/**
 * Asks Wikidata (CC0) for the bright stars and writes what it knows of them into tools/sky/stars.csv,
 * which tools/sky/stars.ts packs for the game: every star Wikidata gives a number of the Bright Star
 * Catalogue ("HR 2491"), with its place, its magnitudes and its color.
 *
 * Run with `npm run sky:fetch`, only to take Wikidata's corrections in; the table is committed, so
 * nothing else asks. Three questions, some ten seconds each.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), 'stars.csv');

/** The star `?s` and its number `?hr`. */
const NUMBERED = '?s p:P528 ?c . ?c ps:P528 ?hr ; pq:P972 wd:Q499138 .';

/** The passbands (P1227) read of a star's apparent magnitudes (P1215), by their items. */
const BANDS: Record<string, 'v' | 'b' | 'g' | 'j'> = { Q4892529: 'v', Q6746395: 'b', Q66659648: 'g', Q15991308: 'j' };

/** Entries that bear a number and are no stars: novae, clusters and galaxies. */
const NO_STARS = new Set([92, 95, 182, 1057, 1841, 2472, 2496, 3515, 3671, 6309, 6515, 7189, 7539, 8296, 9602]);

/** Entries whose place in Wikidata is not the star's. */
const MISPLACED = new Set([5959]);

async function ask(select: string, where: string): Promise<string[][]> {
  const query = `SELECT ${select} WHERE { ${NUMBERED} ${where} }`;
  const answer = await fetch(`https://query.wikidata.org/sparql?${new URLSearchParams({ query })}`, {
    headers: { Accept: 'text/csv', 'User-Agent': 'star-table/1.0' },
    signal: AbortSignal.timeout(90_000),
  });
  if (!answer.ok) throw new Error(`Wikidata answered HTTP ${answer.status}`);
  const text = await answer.text();
  if (text.includes('Exception')) throw new Error('Wikidata cut its answer short');
  return text.trim().split(/\r?\n/).slice(1).map((line) => line.split(','));
}

interface Row {
  places: string[];
  v: number[];
  b: number[];
  g: number[];
  j: number[];
  bv: number[];
  type: string;
}
/** What each item of Wikidata says, by the star's number: a double star's parts can share one. */
const numbered = new Map<number, Map<string, Row>>();
/** The row of `item`, a star numbered `name`; none for a component's number or an entry left out. */
function rowOf(item: string, name: string): Row | null {
  const hr = Number(/^HR (\d+)$/.exec(name)?.[1] ?? NaN);
  if (Number.isNaN(hr) || NO_STARS.has(hr) || MISPLACED.has(hr)) return null;
  if (!numbered.has(hr)) numbered.set(hr, new Map());
  const items = numbered.get(hr)!;
  if (!items.has(item)) items.set(item, { places: [], v: [], b: [], g: [], j: [], bv: [], type: '' });
  return items.get(item)!;
}

for (const [item, hr, ra, dec] of await ask('?s ?hr ?ra ?dec', '?s wdt:P6257 ?ra ; wdt:P6258 ?dec .')) {
  // where the two are alike, one of them was entered as the other
  if (ra !== dec && Math.abs(Number(dec)) <= 90) rowOf(item, hr)?.places.push(`${Number(ra).toFixed(4)},${Number(dec).toFixed(4)}`);
}
for (const [item, hr, value, band] of await ask('?s ?hr ?v ?band', '?s p:P1215 ?m . ?m ps:P1215 ?v ; pq:P1227 ?band .')) {
  const field = BANDS[band.split('/').pop()!];
  if (field && value !== '') rowOf(item, hr)?.[field].push(Number(value));
}
for (const [item, hr, bv, type] of await ask('?s ?hr ?bv ?type', 'OPTIONAL { ?s wdt:P1458 ?bv } OPTIONAL { ?s wdt:P215 ?type }')) {
  const row = rowOf(item, hr);
  if (!row) continue;
  if (bv) row.bv.push(Number(bv));
  // the first in the alphabet where there are several, so the table does not depend on the answer's order
  if (type && (!row.type || type < row.type)) row.type = type;
}

/** The brightest of several measurements, or nothing. */
const brightest = (values: number[]) => (values.length ? String(Math.min(...values)) : '');
/** How bright an item is at its brightest, in the first passband it has of the three a star is packed by. */
const light = (row: Row) => Math.min(...[row.v, row.g, row.j].find((values) => values.length)!);
const lines = [...numbered]
  .sort(([a], [b]) => a - b)
  .flatMap(([hr, items]): [number, Row][] => {
    const usable = [...items].filter(([, row]) => row.places.length && (row.v.length || row.g.length || row.j.length));
    // of several items the brightest is the star the number means (the first by its name where two are alike)
    usable.sort(([a, x], [b, y]) => light(x) - light(y) || (a < b ? -1 : 1));
    return usable.length ? [[hr, usable[0][1]]] : [];
  })
  .map(([hr, row]) => [hr, row.places.sort()[0], ...[row.v, row.b, row.g, row.j, row.bv].map(brightest), row.type.replace(/[",]/g, '')].join(','));
writeFileSync(out, `hr,ra,dec,v,b,g,j,bv,type\n${lines.join('\n')}\n`);
console.log(`${lines.length} stars written to ${out}`);
