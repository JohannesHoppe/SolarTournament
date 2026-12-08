/**
 * Foreign truths: what the game must follow without deciding it itself (a protocol, a law, a
 * service's API, a keyboard's layout, a license), as a table in code that mirrors the binding
 * table in `docs/truths/<area>.md` row for row (see docs/truths/README.md).
 *
 * Every row names, for each variant it holds in, the result the source demands, written as the
 * one line the doc's table shows. A row checked in code carries `check`, which runs the real
 * production code for that variant and returns its result as that same line; the contract test
 * (`truths.test.ts`) compares the two, and the doc's table with this one. A row nothing in Node can
 * check (a setting in Cloudflare's dashboard, a legal judgment) carries `external` with the reason
 * instead, and the doc says the same.
 */

/** The variant of a rule that holds alike everywhere. */
export const ALL = 'all';

export interface Truth {
  /** The row's id, the same in the doc, e.g. `KB-03`. */
  readonly id: string;
  /** What the source demands, in a few words. */
  readonly requirement: string;
  /** Where the source says so: a URL with its section, or a file:line, with its wording. */
  readonly source: string;
  /** Each variant the rule holds in, with the result the source demands as one line. */
  readonly expected: Readonly<Record<string, string>>;
  /** Runs the production code for a variant and returns its result as one line. */
  readonly check?: (variant: string) => string | Promise<string>;
  /** Why no code can check this row; the row is then checked by hand when its source or code changes. */
  readonly external?: string;
}

/** One row of a doc's table: its id, variant and the expected line. */
export interface DocRow {
  readonly id: string;
  readonly variant: string;
  readonly expected: string;
  readonly external: boolean;
}

/** A row id: letters, a dash and digits (`DS-01`, `KB-12`). */
const ID = /^[A-Z][A-Z0-9]*-\d+$/;

/**
 * The rows of a doc's binding table: every line `| ID | Variant | Requirement | Source | Expected | Code |`
 * whose first cell is an id. The expected cell is the line in backticks, or `external: <reason>`.
 */
export function docRows(markdown: string): DocRow[] {
  const rows: DocRow[] = [];
  for (const line of markdown.split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = splitRow(line);
    if (cells.length < 6 || !ID.test(cells[0])) continue;
    const expected = cells[4];
    const code = /^`(.*)`$/.exec(expected);
    rows.push({ id: cells[0], variant: cells[1], expected: code ? code[1] : expected, external: !code });
  }
  return rows;
}

/** A table row's cells, a `\|` inside a cell kept as `|`. */
function splitRow(line: string): string[] {
  const cells = line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/);
  return cells.map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

/** The rows a code table stands for, as the doc must list them. */
export function codeRows(truths: readonly Truth[]): DocRow[] {
  return truths.flatMap((truth) =>
    Object.entries(truth.expected).map(([variant, expected]) => ({
      id: truth.id,
      variant,
      expected: truth.external ? `external: ${truth.external}` : expected,
      external: !!truth.external,
    })),
  );
}
