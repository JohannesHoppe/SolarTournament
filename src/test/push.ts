import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { d1Store, handle, migrate, PRODUCTION, type D1Like, type D1Result, type D1Statement } from '../../functions/push';
import { toBase64Url } from '../net/webpush';

/**
 * A D1 database for the tests: SQLite in memory (Node's own `node:sqlite`, the engine D1 runs),
 * behind the few calls of D1's client API the push function makes (`prepare`, `bind`, `run`,
 * `batch`, a batch in one transaction that takes effect whole or not at all). What D1 reports of a
 * statement is reckoned as an upper bound: rows written are the rows a statement changed, each
 * once more for every index of its table (D1 counts a row in an index a write touches), rows read
 * the rows it returned and changed. `counted.calls` counts the calls D1 would take (a batch is one),
 * `queries` every statement run, for their plans (see `scans`).
 */
export function sqliteD1() {
  const sql = new DatabaseSync(':memory:');
  const queries: string[] = [];
  const counted = { calls: 0 };
  const total = () => (sql.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
  const indexes = (table: string) => sql.prepare(`PRAGMA index_list(${table})`).all().length;

  const execute = (query: string, values: unknown[]): D1Result => {
    queries.push(query);
    const statement = sql.prepare(query);
    const before = total();
    const rows = statement.columns().length > 0 ? (statement.all(...(values as SQLInputValue[])) as Record<string, unknown>[]) : (statement.run(...(values as SQLInputValue[])), []);
    const changed = total() - before;
    const table = /^\s*(?:INSERT(?:\s+OR\s+\w+)?\s+INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM)\s+(\w+)/i.exec(query)?.[1];
    return { results: rows, meta: { rows_read: rows.length + changed, rows_written: table ? changed * (1 + indexes(table)) : 0 } };
  };

  const statement = (query: string, values: unknown[] = []): D1Statement & { query: string; values: unknown[] } => ({
    query,
    values,
    bind: (...next: unknown[]) => statement(query, next),
    run: async <T,>() => {
      counted.calls++;
      return execute(query, values) as D1Result<T>;
    },
  });

  const db: D1Like = {
    prepare: (query) => statement(query),
    async batch(statements) {
      counted.calls++;
      sql.exec('BEGIN');
      try {
        const results = statements.map((s) => {
          const { query, values } = s as ReturnType<typeof statement>;
          return execute(query, values);
        });
        sql.exec('COMMIT');
        return results;
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };

  /** The tables the statements run since `from` read whole (a SCAN in SQLite's plan, of the table or all of an index) rather than searched through an index (a SEARCH). */
  const scans = (from = 0) =>
    queries.slice(from).flatMap((query) => {
      if (!/^\s*(SELECT|INSERT|UPDATE|DELETE)/i.test(query)) return [];
      const plan = sql.prepare(`EXPLAIN QUERY PLAN ${query}`).all(...Array<null>(parameters(query)).fill(null)) as { detail: string }[];
      return plan.map((step) => /^SCAN (\w+)/.exec(step.detail)?.[1]).filter((table): table is string => !!table);
    });

  return { db, sql, queries, counted, scans };
}

/** A VAPID public key's shape (87 characters of base64url) for the stores of the tests. */
export const TEST_KEY = `B${'A'.repeat(86)}`;

/**
 * The push function's store of a site on a database of its own (or `shared`, another store's,
 * for two sites in one database), with the database's tables read back: the subscriptions by
 * endpoint, the tournaments' keys, the days' budgets and the state.
 */
export function pushStore(site = PRODUCTION, key = TEST_KEY, shared?: ReturnType<typeof sqliteD1>) {
  const d1 = shared ?? sqliteD1();
  const store = d1Store(d1.db, site, key);
  const rows = (query: string) => {
    try {
      return d1.sql.prepare(query).all() as Record<string, unknown>[];
    } catch {
      // the table is not made yet
      return [];
    }
  };
  const subs = () => new Map(rows('SELECT rowid AS id, * FROM subscriptions').map((row) => [row.endpoint as string, row]));
  const rooms = () => rows('SELECT * FROM tournaments');
  const days = () => new Map(rows('SELECT * FROM days').map((row) => [row.day as string, row as { writes: number; reads: number }]));
  const state = () => new Map(rows('SELECT * FROM state').map((row) => [row.key as string, row.value as number]));
  /** Sets a day's budgets used, as if the day had spent them. */
  const spent = async (day: string, writes: number, reads = 0) => {
    await store.day(day, 0);
    d1.sql.prepare('INSERT INTO days (day, writes, reads) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET writes = excluded.writes, reads = excluded.reads').run(day, writes, reads);
  };
  /** Makes the tables as the first statement would, outside the store, so its first call counts only its own rows. */
  const ready = () => migrate(d1.db, key);
  return { ...d1, d1, store, subs, rooms, days, state, spent, ready };
}

const strip = (value: string) => value.replace(/\s+/g, '');
/** RFC 8291's example (section 5 and appendix A): the keys, salt and secret, and the header and ciphertext they make. */
export const RFC = {
  plaintext: 'V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  header: strip('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z 9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml mlMoZIIgDll6e3vCYLocInmYWAmS6Tlz AC8wEqKK6PBru3jl7A8'),
  ciphertext: strip('8pfeW0KbunFT06SuDKoJH9Ql87S1QUrd irN6GcG7sFz1y1sqLgVi1VhjVkHsUoEs bI_0LpXMuGvnzQ'),
};

/** A point on P-256 a browser's key could be: the curve's generator, uncompressed. */
export const POINT = 'BGsX0fLhLEJH-Lzm5WOkQPJ3A32BLeszoPShOUXYmMKWT-NC4v4af5uO5-tKfA-eFivOM1drMV7Oy7ZAaDe_UfU';
/** 65 bytes that are no point on the curve. */
export const OFF_CURVE = toBase64Url(Uint8Array.from([4, ...new Uint8Array(64).fill(7)]));
/** A browser's subscription on Google's push service, numbered. */
export const subscription = (n: number) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: POINT, auth: toBase64Url(new Uint8Array(16).fill(n % 256)) } });

/** Runs `work` with the function's log of errors kept quiet, and returns what it logged. */
export async function quietly(work: () => Promise<unknown>): Promise<string> {
  const error = console.error;
  const logged: unknown[] = [];
  console.error = (...line: unknown[]) => void logged.push(...line);
  try {
    await work();
  } finally {
    console.error = error;
  }
  return logged.join('\n');
}

/** Whose subscribers a tournament opened on a site notifies, production's and the test stage's kept in one database. */
export async function notifiedOn(site: 'production' | 'test stage'): Promise<string> {
  const d1 = sqliteD1();
  const production = pushStore(PRODUCTION, TEST_KEY, d1);
  const test = pushStore('test.solartournament.games', TEST_KEY, d1);
  await handle(production.store, { subscribe: subscription(1), locale: 'en' }, 0);
  await handle(test.store, { subscribe: subscription(2), locale: 'en' }, 0);
  const own = site === 'production' ? production : test;
  const sent = (await handle(own.store, { open: 'room-one-aaaaaa' }, 1000)).send ?? [];
  const mine = site === 'production' ? subscription(1).endpoint : subscription(2).endpoint;
  return sent.length === 1 && sent[0].endpoint === mine ? 'its own subscribers only' : `${sent.length} subscribers`;
}

/** A site whose VAPID key changed: `old`'s store took subscription 1 under another key, `now`'s holds the key in use, one database. */
export async function keyChanged() {
  const d1 = sqliteD1();
  const old = pushStore(PRODUCTION, `C${'A'.repeat(86)}`, d1);
  await handle(old.store, { subscribe: subscription(1), locale: 'en' }, 0);
  return { old, now: pushStore(PRODUCTION, TEST_KEY, d1) };
}

/** How many parameters (`?1` … `?n`) a statement takes. */
const parameters = (query: string) => Math.max(0, ...[...query.matchAll(/\?(\d+)/g)].map((m) => Number(m[1])));
