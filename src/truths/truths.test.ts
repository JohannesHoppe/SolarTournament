import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { codeRows, docRows, type Truth } from './truth';

const DOCS = join(import.meta.dirname, '../../docs/truths');
const tables = import.meta.glob<{ TRUTHS: Truth[] }>('./*.truths.ts', { eager: true });
const areas = Object.fromEntries(Object.entries(tables).map(([path, module]) => [path.replace(/^\.\/|\.truths\.ts$/g, ''), module.TRUTHS]));
const docs = readdirSync(DOCS).filter((file) => file.endsWith('.md') && file !== 'README.md').map((file) => file.replace(/\.md$/, ''));

const key = (row: { id: string; variant: string }) => `${row.id} / ${row.variant}`;

describe('the foreign truths', () => {
  it('have a code table for every doc of docs/truths and a doc for every code table', () => {
    expect(Object.keys(areas).sort()).toEqual([...docs].sort());
    expect(docs.length).toBeGreaterThan(0);
  });

  for (const area of docs) {
    const truths = areas[area] ?? [];
    describe(area, () => {
      it('lists every row of its doc in its code table and every row of its code table in its doc, alike', () => {
        const fromDoc = docRows(readFileSync(join(DOCS, `${area}.md`), 'utf8'));
        expect(fromDoc.length).toBeGreaterThan(0);
        expect(new Set(fromDoc.map(key)).size).toBe(fromDoc.length);
        const sort = (rows: typeof fromDoc) => [...rows].sort((a, b) => key(a).localeCompare(key(b)));
        expect(sort(codeRows(truths))).toEqual(sort(fromDoc));
      });

      it('gives every row a check by the production code or the reason none can be', () => {
        for (const truth of truths) {
          expect(new Set(truths.map((t) => t.id)).size, 'ids unique').toBe(truths.length);
          expect(!!truth.check !== !!truth.external, `${truth.id}: exactly one of check and external`).toBe(true);
          expect(Object.keys(truth.expected).length, `${truth.id}: at least one variant`).toBeGreaterThan(0);
          expect(truth.source.length, `${truth.id}: a source`).toBeGreaterThan(0);
        }
      });

      for (const truth of truths.filter((t) => t.check)) {
        for (const [variant, expected] of Object.entries(truth.expected)) {
          it(`${truth.id} (${variant}): ${truth.requirement}`, async () => {
            expect(await truth.check!(variant)).toBe(expected);
          });
        }
      }
    });
  }
});
