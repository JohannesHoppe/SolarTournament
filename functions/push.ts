/**
 * /push: the notification when a public tournament opens. A Cloudflare Pages Function of this
 * Pages project, its subscriptions in the D1 database bound as PUSH_DB.
 *
 * - GET: the VAPID public key a browser subscribes with, or `{ key: null }` while the push is
 *   not set up (no database, no key); the game then shows no button for it.
 * - POST `{ subscribe: PushSubscription, locale, from }`: keeps a browser's subscription, the
 *   Host's language and from how many open public tournaments on it wants to hear (1 to MAX_FROM).
 * - POST `{ unsubscribe: endpoint }`: forgets it, whatever the day's budgets.
 * - POST `{ status: endpoint }`: from how many open tournaments on that subscription hears (or
 *   null without one, or with one made for another VAPID key), and until when it is paused (0
 *   when it is not).
 * - POST `{ snooze: endpoint, until }`: pauses a subscription until `until` (s since 1970, at most
 *   SNOOZE_MAX ahead), 0 to hear again at once; the notification offers it as its buttons.
 * - POST `{ open: room }`: the lead browser of a public tournament says it is open, once when it
 *   starts announcing it and every OPEN_HEARTBEAT seconds after. A tournament not heard of
 *   before (or not for TOURNAMENT_FORGET seconds) is new: the number of open ones rose, and the
 *   notification (saying how many are open) goes to every subscriber whose number is reached, at
 *   most one every PUSH_GAP seconds for all tournaments of a site together. A new one heard within
 *   the gap is kept as waiting, and the first word of any open tournament after the gap sends it:
 *   no tournament goes unannounced, and none waits longer than the gap and a heartbeat.
 *   Nobody can prove a tournament open (it lives between the browsers), so each word is kept
 *   with its source, a keyed hash of the sender's network that changes every day: a source
 *   counts as one open tournament, and one that had another heard within SOURCE_GAP opens no new
 *   one, so a script with one line sends no more notifications than a Host would.
 * - POST `{ more: 1 }`: a notification goes out PUSH_BATCH subscriptions a call (a function may
 *   only make so many requests); the answer to the call that started it and to each of these
 *   says whether more are left, and the lead browser asks again until none are.
 *
 * Each site the function answers on (the game's production and its test stage, see siteOf) keeps
 * its own subscriptions, tournaments and notifications in the one database: a tournament of one
 * site never notifies the subscribers of the other.
 *
 * The VAPID keys come from the project's environment (VAPID_PUBLIC_KEY a plain variable in
 * wrangler.toml, VAPID_PRIVATE_KEY a secret in the dashboard, the raw private scalar in
 * base64url). Each subscription keeps the public key it was made for: a push service takes a push
 * only signed by that key (RFC 8292 §4.2), so one made for another key is forgotten. The
 * notification names no tournament: what a Host typed as its name never goes to anyone's lock
 * screen.
 *
 * Costs: D1 has a daily allowance of rows written and rows read for the whole account; this
 * function counts what D1 reports of every statement it runs (rows_read, rows_written) and keeps
 * to DAILY_WRITES and DAILY_READS of them, refusing to write or to read much beyond (the game works
 * on without, the lobby needs none of this). Forgetting a subscription and the sweep of old
 * tournaments and of subscriptions not seen for SUBSCRIPTION_KEEP only delete, and run whatever the
 * budgets. A call is one Worker invocation, which may
 * make SUBREQUESTS requests, D1's calls (a batch is one) and the pushes together.
 */
import { pushRequest, fromBase64Url, toBase64Url, vapidToken, VAPID_TTL, type Subscription, type Vapid } from '../src/net/webpush';
import { MAX_FROM, pushText } from '../src/net/pushtext';
import { LOCALES, type Locale } from '../src/i18n/i18n';
import { HOSTS } from './turn';

/** What D1 answers to a statement: the rows (for a query) and what it counted (see D1's return object). */
export interface D1Result<T = Record<string, unknown>> {
  results?: T[] | null;
  meta?: { rows_read?: number; rows_written?: number };
}
/** A prepared statement of D1's client API. */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
/** The few calls of D1 this function makes (see Cloudflare's D1 client API): a batch runs in one transaction and counts as one call. */
export interface D1Like {
  prepare(query: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}

interface Env {
  PUSH_DB?: D1Like;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
}

/** Rows written a day (UTC) beyond which the function writes nothing but deletions: half of D1's free 100,000, the rest is room for everything else the account runs. */
export const DAILY_WRITES = 50_000;
/** Rows read a day (UTC) beyond which the function reads no more than a few rows a call: 2 of D1's free 5 million, room for the calls not counted (see UNCOUNTED_READS) and everything else. */
export const DAILY_READS = 2_000_000;
/** The most rows a call that writes nothing may read without being counted: counting it would cost a row written. The free plan's 100,000 requests a day (WORKERS_REQUESTS) bound what all of them read together. */
export const UNCOUNTED_READS = 10;
/** Requests a day the Workers free plan takes, Pages Functions among them; beyond it Cloudflare answers them itself. */
export const WORKERS_REQUESTS = 100_000;
/** The most rows a call writes besides deletions (a tournament's row, the notification's state, the count): a call starts writing only with this much left of DAILY_WRITES. */
export const CALL_WRITES = 64;
/** Requests one invocation of a free plan's function may make, D1's calls (a batch is one) and fetches together. */
export const SUBREQUESTS = 50;
/** A lead browser repeats that its tournament is open this often (s). */
export const OPEN_HEARTBEAT = 120;
/** A tournament not heard of for this long (s) is gone; heard of again, it counts as new. */
export const TOURNAMENT_FORGET = 10 * 60;
/** At most one notification this often (s), for all tournaments of a site together, so nobody's phone is flooded. */
export const PUSH_GAP = 15 * 60;
/** The longest pause a subscription takes (s): a day and a half, enough for a night and a morning. */
export const SNOOZE_MAX = 36 * 60 * 60;
/** Subscriptions kept at most, all sites together; beyond it a new one is refused. */
export const MAX_SUBSCRIPTIONS = 5000;
/**
 * A subscription whose Host has not opened the list of tournaments for this long (s), nor
 * subscribed, is deleted by the next call of /push, of any kind: 90 days. A subscription on an
 * endpoint that never answers (a push service keeps it, or it was made up) would otherwise hold its
 * place among the MAX_SUBSCRIPTIONS for good; a Host who taps a notification opens the list.
 */
export const SUBSCRIPTION_KEEP = 90 * 24 * 60 * 60;
/** A subscription's last visit is written again only once it is this old (s): a day, so opening the list again and again writes nothing. */
export const SEEN_EVERY = 24 * 60 * 60;
/** Pushes sent in one call (see `more`): with the D1 calls around them, a call stays within SUBREQUESTS. */
export const PUSH_BATCH = 25;
/** Pushes on their way at the same time (a Worker holds at most six connections open), and how long a push service has to answer (ms): a whole batch stays within the 30 s Cloudflare lets a call run on after its answer. */
const PUSHES_AT_ONCE = 6;
const PUSH_TIMEOUT = 5000;
/** A source (see sourceOf) whose other tournament was heard within this long (s) opens no new one: a Host plays one tournament at a time. */
export const SOURCE_GAP = 60 * 60;
/** Tournaments heard within this are kept and counted on the admin page as the last day's (s); older rows are deleted by the next call of /push, of any kind. */
export const TOURNAMENT_KEEP = 24 * 60 * 60;
/** Open tournaments counted at most: the notification says how many are open, and a count never reads more rows than this. */
export const OPEN_CAP = 200;
/** A VAPID token is used again for its push service while it holds at least this long (s): signed afresh at most every six hours, never more often than Apple's once an hour. */
const TOKEN_RENEW = VAPID_TTL / 2;
/** A tournament's word heard again within this long (s) is not written again: its lead says it every OPEN_HEARTBEAT. */
const HEARD_EVERY = OPEN_HEARTBEAT / 2;
/** The longest endpoint taken (characters): push services' addresses are far shorter. */
const MAX_ENDPOINT = 1000;
/** The longest body a POST may have (bytes): a subscription with the longest endpoint is well under it; anything longer is refused before it is read whole. */
export const MAX_BODY = 4096;
/** The most rows one call reads: a batch of subscriptions found among all of them, the open tournaments counted, a few lookups. A call that reads starts only with this much left of DAILY_READS. */
const CALL_READS = MAX_SUBSCRIPTIONS + OPEN_CAP + 100;

/** The game's production site; the rows kept before sites were told apart are its. */
export const PRODUCTION = 'solartournament.games';
/** The sites /push answers on, each keeping its own subscriptions and tournaments: a request's host. */
export const SITES = [...HOSTS];
/** The site a request belongs to: its host. */
export const siteOf = (url: string) => new URL(url).hostname;

/** A subscription a notification goes to: its number in the table, the Host's language, and whether it was made for another VAPID key (`stale`: it is forgotten, not pushed). */
export type Target = Subscription & { locale: Locale; id: number; stale?: boolean };

/** A notification going out over several calls: how many tournaments it says are open, when it started (a pause is judged by then), the last subscription it went to. */
export interface Pushing {
  open: number;
  at: number;
  after: number;
}

/** What the day has used of the budgets (rows written, rows read). */
export interface Used {
  writes: number;
  reads: number;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;

/**
 * The push services the browsers subscribe with, as their own documentation names the hosts
 * (Mozilla's autopush: push.services.mozilla.com and its subdomains, updates-push.services.mozaws.net;
 * Apple's: *.push.apple.com) or as browsers hand them out (Google's FCM for Chrome, Edge and those
 * built on Chromium; Microsoft's WNS): a subscription is taken only with an endpoint on one of
 * them, so the function never posts to an address someone else names. An entry starting with a
 * dot takes the host's subdomains.
 */
export const PUSH_SERVICES = ['fcm.googleapis.com', 'push.services.mozilla.com', '.push.services.mozilla.com', 'updates-push.services.mozaws.net', '.push.apple.com', '.notify.windows.com'];

/** Whether an endpoint lies on one of the PUSH_SERVICES. */
function onPushService(endpoint: string): boolean {
  let host: string;
  try {
    host = new URL(endpoint).hostname;
  } catch {
    return false;
  }
  return PUSH_SERVICES.some((service) => (service.startsWith('.') ? host.endsWith(service) : host === service));
}

/**
 * A subscription as a browser sends it, checked; null when anything is off. Its key must be a
 * point on P-256 that WebCrypto takes for ECDH, as every push is encrypted to it: a key nothing
 * can be encrypted for would only hold a place among the MAX_SUBSCRIPTIONS.
 */
export async function checkSubscription(value: unknown): Promise<Subscription | null> {
  if (typeof value !== 'object' || value === null) return null;
  const { endpoint, keys } = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (!isText(endpoint, MAX_ENDPOINT) || !endpoint.startsWith('https://') || !onPushService(endpoint)) return null;
  if (!keys || !isText(keys.p256dh, 100) || !isText(keys.auth, 40)) return null;
  // a P-256 point uncompressed, an auth secret of 16 bytes
  if (!(await encryptable(keys.p256dh))) return null;
  try {
    if (fromBase64Url(keys.auth).length !== 16) return null;
  } catch {
    return null;
  }
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/** The push's figures of a site: subscribers, the day's writes against the budget, tournaments open now and heard of in the last day, the last notification and the pushes sent in all. */
export interface PushStats {
  subscribers: number;
  writes: number;
  open: number;
  heardToday: number;
  lastPush: number;
  pushes: number;
}

/** What a POST asks for, or why it is refused. */
export type PushAnswer = { status: number; body: unknown; send?: Target[]; open?: number };

const dayOf = (now: number) => new Date(now * 1000).toISOString().slice(0, 10);
const canWrite = (used: Used) => used.writes + CALL_WRITES <= DAILY_WRITES;
const canRead = (used: Used) => used.reads + CALL_READS <= DAILY_READS;
const BAD = { status: 400, body: { error: 'bad request' } };
const OK = { status: 200, body: { ok: true } };
const SPENT = { status: 503, body: { error: 'budget spent' } };

/**
 * The function's rules on a POST's body, at `now` (s), from `source` (see sourceOf; null when not
 * known): subscribe, unsubscribe, pause, or a tournament open (and whether that sends the
 * notification to `send`), or the next of a notification's calls. What the call made D1 count is
 * added to the day's budgets at its end.
 */
export async function handle(store: PushStore, body: unknown, now: number, source: string | null = null): Promise<PushAnswer> {
  try {
    return await decide(store, body, now, source);
  } finally {
    await store.account(dayOf(now));
  }
}

async function decide(store: PushStore, body: unknown, now: number, source: string | null): Promise<PushAnswer> {
  const day = dayOf(now);
  if (typeof body !== 'object' || body === null) return BAD;
  const request = body as { subscribe?: unknown; locale?: unknown; from?: unknown; unsubscribe?: unknown; status?: unknown; open?: unknown; snooze?: unknown; until?: unknown; more?: unknown };

  if ('status' in request) {
    if (!isText(request.status, MAX_ENDPOINT)) return BAD;
    const known = await store.known(day, now, request.status);
    // a subscription of another key holds nothing the push services take: the browser subscribes anew
    if (known.from === null || !known.current) return { status: 200, body: { from: null, snoozed: 0 } };
    // the Host opened the list of tournaments: the subscription is kept SUBSCRIPTION_KEEP from now
    if (canWrite(known.used)) await store.seen(request.status, now);
    return { status: 200, body: { from: known.from, snoozed: known.snoozed > now ? known.snoozed : 0 } };
  }

  if ('snooze' in request) {
    const until = request.until;
    if (!isText(request.snooze, MAX_ENDPOINT) || typeof until !== 'number' || !Number.isFinite(until) || until < 0 || until > now + SNOOZE_MAX) return BAD;
    const known = await store.known(day, now, request.snooze);
    if (known.from === null) return { status: 404, body: { error: 'not subscribed' } };
    if (!canWrite(known.used)) return SPENT;
    await store.snooze(request.snooze, until);
    return OK;
  }

  if ('subscribe' in request) {
    const subscription = await checkSubscription(request.subscribe);
    if (!subscription) return { status: 400, body: { error: 'bad subscription' } };
    const locale = LOCALES.includes(request.locale as Locale) ? (request.locale as Locale) : 'en';
    const from = Number.isInteger(request.from) && (request.from as number) >= 1 && (request.from as number) <= MAX_FROM ? (request.from as number) : 1;
    const known = await store.known(day, now, subscription.endpoint);
    // a Host already subscribed changes its choice however full the table is
    if (known.from === null && known.total >= MAX_SUBSCRIPTIONS) return { status: 503, body: { error: 'full' } };
    if (!canWrite(known.used)) return SPENT;
    await store.subscribe(subscription, locale, from, now);
    return OK;
  }

  if ('unsubscribe' in request) {
    // switching off always deletes: a deletion only frees room, and reads a row or two by the endpoint's key
    if (!isText(request.unsubscribe, MAX_ENDPOINT)) return BAD;
    await store.forget([request.unsubscribe], now);
    return OK;
  }

  if ('open' in request) {
    // a room's code: six to 64 small letters, digits and dashes (roomCode in src/net/room.ts)
    if (typeof request.open !== 'string' || !/^[a-z0-9-]{6,64}$/.test(request.open)) return BAD;
    const room = await roomKey(request.open, store.site);
    const look = await store.look(day, now, room, source);
    // a word said again at once changes nothing, and writes nothing
    if (look.before !== null && now - look.before < HEARD_EVERY) return OK;
    const fresh = look.before === null || now - look.before > TOURNAMENT_FORGET;
    // one source, one tournament at a time: a new one beside another is not kept at all
    if (fresh && look.busy) return OK;
    if (!canWrite(look.used) || !canRead(look.used)) return SPENT;
    // a new tournament waits to be told of from the start: whatever fails after this, the next word of any open one tells it
    await store.heard(room, now, source, fresh && !look.waiting);
    // a heartbeat: a notification whose calls stopped (its lead left) is carried on by this lead
    if (!fresh && !look.waiting) return { status: 200, body: { ok: true, more: look.pushing !== null } };
    if (now - look.lastPush < PUSH_GAP) {
      // within the gap: a new one waits for the gap's end, announced by the next word of any open tournament;
      // a notification whose calls stopped is carried on here too
      return { status: 200, body: { ok: true, more: look.pushing !== null } };
    }
    const open = await store.openCount(now);
    const send = await store.subscriptions(open, now, -1, PUSH_BATCH);
    // nobody asked to hear of this many: the gap stays open for the next
    if (!send.length) {
      await store.setWaiting(false);
      return OK;
    }
    // the gap taken in one statement: of two calls at once, only one sends; that one may have
    // counted before this tournament was kept, which waits for the next
    if (!(await store.claim(now))) return OK;
    const more = send.length === PUSH_BATCH;
    await store.started(send.length, more ? { open, at: now, after: send[send.length - 1].id } : null);
    return { status: 200, body: { ok: true, more }, send, open };
  }

  if ('more' in request) {
    // the next of a notification's calls; the first to take it sends it, a second call at once finds it taken
    const { used, pushing } = await store.pending(day, now);
    if (!pushing) return { status: 200, body: { ok: true, more: false } };
    if (!canWrite(used) || !canRead(used)) return SPENT;
    const send = await store.subscriptions(pushing.open, pushing.at, pushing.after, PUSH_BATCH);
    const next = send.length === PUSH_BATCH ? send[send.length - 1].id : -1;
    if (!(await store.advance(pushing.after, next))) return { status: 200, body: { ok: true, more: true } };
    if (!send.length) return { status: 200, body: { ok: true, more: false } };
    await store.countPushes(send.length);
    return { status: 200, body: { ok: true, more: next >= 0 }, send, open: pushing.open };
  }

  return BAD;
}

/**
 * Where a request comes from, as a keyed hash that changes every day: the sender's network (an
 * IPv4 address, the first 64 bits of an IPv6 one, which a single line is handed), hashed with
 * a key derived from the `secret` and the day, so neither the table nor anyone reading it can
 * tell an address from it, nor follow a source from one day to the next. Null when the address
 * is not known. The hash's key is derived by HKDF under its own label, so the secret (the VAPID
 * private key) is used as it is for signing alone.
 */
export async function sourceOf(address: string | null, secret: string, day: string): Promise<string | null> {
  if (!address) return null;
  let network = address.trim().toLowerCase();
  if (network.includes(':')) {
    const [head, tail = ''] = network.split('::');
    const left = head ? head.split(':') : [];
    const right = network.includes('::') && tail ? tail.split(':') : [];
    const groups = network.includes('::') ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
    network = groups
      .slice(0, 4)
      .map((group) => group.replace(/^0+(?=.)/, ''))
      .join(':');
  }
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'HKDF', false, ['deriveKey']);
  const hmac = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode('source') }, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', hmac, new TextEncoder().encode(`${day} ${network}`)));
  return hex(digest.slice(0, 12));
}

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * A room's code kept only as its hash (pseudonymous: the code itself is public in the lobby while
 * the tournament is open): the database never holds a code to join by. The hash is of the code
 * and its site (production's of the code alone, as its rows have always been keyed), so the same
 * code named on another site is another row: a word on the test stage never touches a running
 * tournament of production, nor the other way round.
 */
export async function roomKey(code: string, site = PRODUCTION): Promise<string> {
  const keyed = site === PRODUCTION ? code.toLowerCase() : `${site} ${code.toLowerCase()}`;
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(keyed))).slice(0, 12));
}

/** The state keys of a site's notification; production's kept under its name since the keys were first given one. */
const STATE_KEYS = ['lastPush', 'pushes', 'pushOpen', 'pushAt', 'pushAfter', 'waiting'] as const;
type StateKey = (typeof STATE_KEYS)[number];

/** A VAPID public key as the environment holds it and a subscription keeps it (base64url, unpadded). */
const KEY = /^[\w-]{80,100}$/;

/** What makes a statement fail on a database whose tables predate it. */
const SCHEMA_ERROR = /no such (table|column)|has no column named/i;

/**
 * Brings the database to the tables this function uses, on a live database with rows, as often as
 * it is called: tables made where missing; columns added where missing, with the values the rows
 * before them hold (a subscription's site is production's and its key the one `key` names, the one
 * key there has been; a day's reads 0); the indexes; the state's keys under their site; the count
 * of subscriptions. Three calls; a second run at the same time finds its columns there and leaves
 * them. Each added column has a default, so no row is rewritten. Returns what D1 answered, for
 * the rows it counted.
 */
export async function migrate(db: D1Like, key: string): Promise<D1Result[]> {
  if (!KEY.test(key)) throw new Error('migrate: no VAPID public key');
  const made = await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS subscriptions (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, locale TEXT NOT NULL, from_open INTEGER NOT NULL, created INTEGER NOT NULL, snoozed REAL NOT NULL DEFAULT 0, site TEXT NOT NULL DEFAULT '${PRODUCTION}', vapid TEXT NOT NULL DEFAULT '${key}', seen INTEGER NOT NULL DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS tournaments (room TEXT PRIMARY KEY, heard INTEGER NOT NULL, source TEXT, site TEXT NOT NULL DEFAULT '${PRODUCTION}')`,
      'CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, writes INTEGER NOT NULL, reads INTEGER NOT NULL DEFAULT 0)',
      'CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value REAL NOT NULL)',
      'CREATE TABLE IF NOT EXISTS tokens (aud TEXT NOT NULL, k TEXT NOT NULL, token TEXT NOT NULL, exp INTEGER NOT NULL, PRIMARY KEY (aud, k))',
    ].map((query) => db.prepare(query)),
  );
  const tables = ['subscriptions', 'tournaments', 'days'] as const;
  const info = await db.batch(tables.map((table) => db.prepare(`PRAGMA table_info(${table})`)));
  const has = (table: (typeof tables)[number], column: string) => (info[tables.indexOf(table)].results ?? []).some((row) => row.name === column);
  const columns: [(typeof tables)[number], string, string][] = [
    ['subscriptions', 'snoozed', 'REAL NOT NULL DEFAULT 0'],
    ['subscriptions', 'site', `TEXT NOT NULL DEFAULT '${PRODUCTION}'`],
    ['subscriptions', 'vapid', `TEXT NOT NULL DEFAULT '${key}'`],
    ['subscriptions', 'seen', 'INTEGER NOT NULL DEFAULT 0'],
    ['tournaments', 'source', 'TEXT'],
    ['tournaments', 'site', `TEXT NOT NULL DEFAULT '${PRODUCTION}'`],
    ['days', 'reads', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  const statements = [
    ...columns.filter(([table, column]) => !has(table, column)).map(([table, column, type]) => `ALTER TABLE ${table} ADD COLUMN ${column} ${type}`),
    'CREATE INDEX IF NOT EXISTS subscriptions_site ON subscriptions (site)',
    'CREATE INDEX IF NOT EXISTS subscriptions_seen ON subscriptions (seen)',
    // a subscription kept before its last visit was: seen when it was made
    'UPDATE subscriptions SET seen = created WHERE seen = 0',
    'CREATE INDEX IF NOT EXISTS tournaments_site ON tournaments (site, heard)',
    'CREATE INDEX IF NOT EXISTS tournaments_source ON tournaments (source, heard)',
    `UPDATE OR IGNORE state SET key = key || '@${PRODUCTION}' WHERE key IN (${STATE_KEYS.map((name) => `'${name}'`).join(', ')})`,
    "INSERT OR IGNORE INTO state (key, value) SELECT 'subscribers', COUNT(*) FROM subscriptions",
  ];
  try {
    return [...made, ...info, ...(await db.batch(statements.map((query) => db.prepare(query))))];
  } catch (error) {
    // another call migrated at the same time and added the columns first
    if (!(error instanceof Error && /duplicate column/i.test(error.message))) throw error;
    return [...made, ...info];
  }
}

/**
 * The store on D1 for one site (see siteOf) and the VAPID public key in use (`key`; empty where
 * only figures are read, see functions/admin.ts). A statement that fails because the tables predate
 * it brings them up to date (see migrate) and runs again. Every statement's rows read and written,
 * as D1 reports them, are summed up until `account` adds them to the day's budgets.
 */
export function d1Store(db: D1Like, site = PRODUCTION, key = '') {
  const tally: Used = { writes: 0, reads: 0 };
  const count = (results: D1Result[]) => {
    for (const result of results) {
      tally.reads += result.meta?.rows_read ?? 0;
      tally.writes += result.meta?.rows_written ?? 0;
    }
    return results;
  };
  const statement = (query: string, ...values: unknown[]) => db.prepare(query).bind(...values);
  /** Runs statements as one batch (one call), migrating once where the tables predate them. */
  const batch = async (...statements: [string, ...unknown[]][]): Promise<Record<string, unknown>[][]> => {
    const work = async () => count(await db.batch(statements.map(([query, ...values]) => statement(query, ...values)))).map((result) => result.results ?? []);
    try {
      return await work();
    } catch (error) {
      if (!KEY.test(key) || !(error instanceof Error) || !SCHEMA_ERROR.test(error.message)) throw error;
      count(await migrate(db, key));
      return work();
    }
  };
  const first = <T>(rows: Record<string, unknown>[]) => (rows[0] as T | undefined) ?? null;
  const at = (name: StateKey) => `${name}@${site}`;

  /** The tournaments gone for a day, deleted on every site: they and their sources are of no use any more. */
  const sweepTournaments = (now: number): [string, ...unknown[]] => [`DELETE FROM tournaments WHERE site IN (${SITES.map((_, i) => `?${i + 2}`).join(', ')}) AND heard < ?1`, now - TOURNAMENT_KEEP, ...SITES];
  /** The subscriptions not seen for SUBSCRIPTION_KEEP, deleted on every site, the count taken down by as many (read by the index on `seen`: only the expired rows). */
  const expire = (now: number): [string, ...unknown[]][] => [
    ["UPDATE state SET value = value - (SELECT COUNT(*) FROM subscriptions WHERE seen < ?1) WHERE key = 'subscribers' AND EXISTS (SELECT 1 FROM subscriptions WHERE seen < ?1)", now - SUBSCRIPTION_KEEP],
    ['DELETE FROM subscriptions WHERE seen < ?1', now - SUBSCRIPTION_KEEP],
  ];
  /** What every call deletes first: tournaments and subscriptions gone. Three statements, read by position before a call's own. */
  const sweep = (now: number): [string, ...unknown[]][] => [sweepTournaments(now), ...expire(now)];
  const usedOf = (day: string): [string, ...unknown[]] => ['SELECT writes, reads FROM days WHERE day = ?1', day];
  const used = (rows: Record<string, unknown>[]): Used => ({ writes: Number(first<Used>(rows)?.writes ?? 0), reads: Number(first<Used>(rows)?.reads ?? 0) });
  const stateOf = (): [string, ...unknown[]] => [`SELECT key, value FROM state WHERE key IN (${STATE_KEYS.map((_, i) => `?${i + 1}`).join(', ')})`, ...STATE_KEYS.map(at)];
  const valueOf = (rows: Record<string, unknown>[], name: StateKey) => rows.find((row) => row.key === at(name))?.value as number | undefined;
  const pushingOf = (rows: Record<string, unknown>[]): Pushing | null => {
    const after = valueOf(rows, 'pushAfter');
    return after === undefined || after < 0 ? null : { open: valueOf(rows, 'pushOpen') ?? 1, at: valueOf(rows, 'pushAt') ?? 0, after };
  };
  /** A subscription forgotten, the count taken down with it only where it was kept. */
  const forgetting = (endpoint: string): [string, ...unknown[]][] => [
    ["UPDATE state SET value = value - 1 WHERE key = 'subscribers' AND EXISTS (SELECT 1 FROM subscriptions WHERE endpoint = ?1 AND site = ?2)", endpoint, site],
    ['DELETE FROM subscriptions WHERE endpoint = ?1 AND site = ?2', endpoint, site],
  ];
  const setState = (name: StateKey, value: number): [string, ...unknown[]] => ['INSERT INTO state (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value', at(name), value];
  const addState = (name: StateKey, value: number): [string, ...unknown[]] => ['INSERT INTO state (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = value + excluded.value', at(name), value];

  return {
    site,
    key,
    /** What D1 counted of the statements run since the last `account`. */
    tally,
    /** Deletes the tournaments gone for a day and the subscriptions not seen for SUBSCRIPTION_KEEP (GET's call: it reads and writes nothing else). */
    async sweep(now: number) {
      await batch(...sweep(now));
    },
    /** What the day has used, after the sweep. */
    async day(day: string, now: number): Promise<Used> {
      const [, , , rows] = await batch(...sweep(now), usedOf(day));
      return used(rows);
    },
    /** A tournament's word: when it was heard last, whether its source had another within SOURCE_GAP, the site's notification, the day's budgets. One call. */
    async look(day: string, now: number, room: string, source: string | null) {
      const [, , , days, heard, busy, state] = await batch(
        ...sweep(now),
        usedOf(day),
        ['SELECT heard FROM tournaments WHERE room = ?1 AND site = ?2', room, site],
        ['SELECT 1 AS busy FROM tournaments WHERE source = ?1 AND heard >= ?2 AND room <> ?3 AND site = ?4 LIMIT 1', source, now - SOURCE_GAP, room, site],
        stateOf(),
      );
      return {
        used: used(days),
        before: (first<{ heard: number }>(heard)?.heard ?? null) as number | null,
        busy: source !== null && busy.length > 0,
        lastPush: valueOf(state, 'lastPush') ?? -Infinity,
        waiting: (valueOf(state, 'waiting') ?? 0) > 0,
        pushing: pushingOf(state),
      };
    },
    /** A subscription as kept (null without one), whether it was made for the key in use, the count of all, the day's budgets. One call. */
    async known(day: string, now: number, endpoint: string) {
      const [, , , days, kept, total] = await batch(...sweep(now), usedOf(day), ['SELECT from_open, snoozed, vapid FROM subscriptions WHERE endpoint = ?1 AND site = ?2', endpoint, site], ["SELECT value FROM state WHERE key = 'subscribers'"]);
      const row = first<{ from_open: number; snoozed: number; vapid: string }>(kept);
      return { used: used(days), from: row?.from_open ?? null, snoozed: row?.snoozed ?? 0, current: row?.vapid === key, total: Number(first<{ value: number }>(total)?.value ?? 0) };
    },
    /** The notification still going out and the day's budgets. One call. */
    async pending(day: string, now: number) {
      const [, , , days, state] = await batch(...sweep(now), usedOf(day), stateOf());
      return { used: used(days), pushing: pushingOf(state) };
    },
    /** Keeps a tournament as heard of now, from `source` (see sourceOf; null for none known). */
    async heard(room: string, now: number, source: string | null, waiting = false) {
      await batch(...(waiting ? [setState('waiting', 1)] : []), ['INSERT INTO tournaments (room, heard, source, site) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(room) DO UPDATE SET heard = ?2, source = ?3, site = ?4', room, now, source, site]);
    },
    async setWaiting(waiting: boolean) {
      await batch(setState('waiting', waiting ? 1 : 0));
    },
    /** Takes the gap for a notification at `now`, in one statement; false when another notification went out within PUSH_GAP. */
    async claim(now: number) {
      const [rows] = await batch(['INSERT INTO state (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE value <= ?3 RETURNING value', at('lastPush'), now, now - PUSH_GAP]);
      return rows.length > 0;
    },
    /** A notification started: its pushes counted, and its next calls (null: it went to everyone at once). */
    async started(pushes: number, pushing: Pushing | null) {
      await batch(setState('waiting', 0), addState('pushes', pushes), ...(pushing ? [setState('pushOpen', pushing.open), setState('pushAt', pushing.at), setState('pushAfter', pushing.after)] : [setState('pushAfter', -1)]));
    },
    /** Moves the notification going out on from the subscription `after` to `next` (-1: done); false if another call moved it first. */
    async advance(after: number, next: number) {
      const [rows] = await batch(['UPDATE state SET value = ?2 WHERE key = ?3 AND value = ?1 RETURNING value', after, next, at('pushAfter')]);
      return rows.length > 0;
    },
    async countPushes(pushes: number) {
      await batch(addState('pushes', pushes));
    },
    /** The tournaments of this site heard of within TOURNAMENT_FORGET, those of one source counted once, at most OPEN_CAP. */
    async openCount(now: number) {
      const [rows] = await batch(['SELECT COUNT(DISTINCT k) AS n FROM (SELECT COALESCE(source, room) AS k FROM tournaments WHERE site = ?1 AND heard >= ?2 LIMIT ?3)', site, now - TOURNAMENT_FORGET, OPEN_CAP]);
      return Number(first<{ n: number }>(rows)?.n ?? 0);
    },
    /**
     * The next `limit` subscriptions of this site after the one numbered `after` (-1: from the
     * first) that asked to hear of `open` tournaments or fewer and are not paused at `now`, in the
     * order of their numbers; with them those made for another key, marked `stale`.
     */
    async subscriptions(open: number, now: number, after: number, limit: number): Promise<Target[]> {
      const [rows] = await batch(['SELECT rowid AS id, endpoint, p256dh, auth, locale, vapid FROM subscriptions WHERE site = ?1 AND rowid > ?2 AND (vapid <> ?3 OR (from_open <= ?4 AND snoozed <= ?5)) ORDER BY rowid LIMIT ?6', site, after, key, open, now, limit]);
      return (rows as { id: number; endpoint: string; p256dh: string; auth: string; locale: Locale; vapid: string }[]).map(({ id, endpoint, p256dh, auth, locale, vapid }) => ({ id, endpoint, keys: { p256dh, auth }, locale, ...(vapid !== key ? { stale: true } : {}) }));
    },
    /** Keeps a subscription for this site and key, counted among all where it is new. */
    async subscribe(subscription: Subscription, locale: Locale, from: number, now: number) {
      await batch(
        ["INSERT INTO state (key, value) SELECT 'subscribers', 1 WHERE NOT EXISTS (SELECT 1 FROM subscriptions WHERE endpoint = ?1) ON CONFLICT(key) DO UPDATE SET value = value + 1", subscription.endpoint],
        [
          'INSERT INTO subscriptions (endpoint, p256dh, auth, locale, from_open, created, site, vapid, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?6) ON CONFLICT(endpoint) DO UPDATE SET p256dh = ?2, auth = ?3, locale = ?4, from_open = ?5, vapid = ?8, seen = ?6 WHERE site = ?7',
          subscription.endpoint,
          subscription.keys.p256dh,
          subscription.keys.auth,
          locale,
          from,
          now,
          site,
          key,
        ],
      );
    },
    /** Forgets subscriptions of this site (an endpoint not kept changes nothing), and sweeps. One call. */
    async forget(endpoints: string[], now: number) {
      await batch(...sweep(now), ...endpoints.flatMap(forgetting));
    },
    /** Keeps the time the Host opened the list of tournaments, where the one kept is older than SEEN_EVERY (else it writes nothing). */
    async seen(endpoint: string, now: number) {
      await batch(['UPDATE subscriptions SET seen = ?3 WHERE endpoint = ?1 AND site = ?2 AND seen < ?4', endpoint, site, now, now - SEEN_EVERY]);
    },
    /** Pauses a subscription until `until` (0: no more). */
    async snooze(endpoint: string, until: number) {
      await batch(['UPDATE subscriptions SET snoozed = ?3 WHERE endpoint = ?1 AND site = ?2', endpoint, site, until]);
    },
    /** The VAPID tokens kept for the push services of these endpoints' origins, signed by the key in use. */
    async tokens(audiences: string[]): Promise<Map<string, { token: string; exp: number }>> {
      if (!audiences.length) return new Map();
      const [rows] = await batch([`SELECT aud, token, exp FROM tokens WHERE k = ?1 AND aud IN (${audiences.map((_, i) => `?${i + 2}`).join(', ')})`, key, ...audiences]);
      return new Map((rows as { aud: string; token: string; exp: number }[]).map(({ aud, token, exp }) => [aud, { token, exp }]));
    },
    /** Keeps the tokens signed anew. One call. */
    async keepTokens(signed: { aud: string; token: string; exp: number }[]) {
      await batch(...signed.map(({ aud, token, exp }): [string, ...unknown[]] => ['INSERT INTO tokens (aud, k, token, exp) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(aud, k) DO UPDATE SET token = ?3, exp = ?4', aud, key, token, exp]));
    },
    /** After a batch of pushes: forgets the subscriptions found gone and drops expired tokens. One call. */
    async finish(gone: string[], now: number) {
      await batch(['DELETE FROM tokens WHERE exp < ?1', now], ...gone.flatMap(forgetting));
    },
    /** The figures of the admin page (functions/admin.ts) for this site. One call. */
    async stats(day: string, now: number): Promise<PushStats> {
      const [subscribers, days, open, heardToday, state] = await batch(
        ['SELECT COUNT(*) AS n FROM subscriptions WHERE site = ?1', site],
        usedOf(day),
        ['SELECT COUNT(DISTINCT k) AS n FROM (SELECT COALESCE(source, room) AS k FROM tournaments WHERE site = ?1 AND heard >= ?2 LIMIT ?3)', site, now - TOURNAMENT_FORGET, OPEN_CAP],
        ['SELECT COUNT(*) AS n FROM tournaments WHERE site = ?1 AND heard >= ?2', site, now - TOURNAMENT_KEEP],
        stateOf(),
      );
      const n = (rows: Record<string, unknown>[]) => Number(first<{ n: number }>(rows)?.n ?? 0);
      return { subscribers: n(subscribers), writes: used(days).writes, open: n(open), heardToday: n(heardToday), lastPush: valueOf(state, 'lastPush') ?? -Infinity, pushes: valueOf(state, 'pushes') ?? 0 };
    },
    /**
     * Adds what D1 counted since the last call to the day's budgets, and the counter's own row (an
     * index row with it where the day is new). A call that wrote nothing and read no more than
     * UNCOUNTED_READS is not counted: counting it would write a row.
     */
    async account(day: string) {
      if (tally.writes === 0 && tally.reads <= UNCOUNTED_READS) {
        tally.reads = 0;
        return;
      }
      try {
        await batch(['INSERT INTO days (day, writes, reads) VALUES (?1, ?2, ?3) ON CONFLICT(day) DO UPDATE SET writes = writes + ?2, reads = reads + ?3', day, tally.writes + 2, tally.reads]);
      } catch (error) {
        console.error(`push: the day's budgets not counted: ${error instanceof Error ? error.message : 'the database answered nothing'}`);
      } finally {
        // the counter's own statement is in the 2 rows added
        tally.writes = tally.reads = 0;
      }
    },
  };
}

/** The store of a site on D1 (see d1Store). */
export type PushStore = ReturnType<typeof d1Store>;

/**
 * The private key's text as pasted into the dashboard, down to its base64: quotes, a PEM armor and
 * line breaks taken off, and from a JSON object (a JWK, or a file of both keys) its private field.
 */
function privateText(value: string): string {
  let text = value.trim().replace(/^["']|["']$/g, '');
  if (text.startsWith('{')) {
    const fields = JSON.parse(text) as Record<string, unknown>;
    const found = ['d', 'privateKey', 'private_key', 'private', 'VAPID_PRIVATE_KEY'].map((name) => fields[name]).find((field) => typeof field === 'string');
    text = typeof found === 'string' ? found : '';
  }
  return text.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
}

/**
 * The VAPID keys from the environment, or null while they are not set, unreadable or not one pair.
 * The private key is taken as its raw scalar (32 bytes) or as a PKCS #8 key, in base64 or base64url,
 * bare, as PEM or in JSON (see privateText); a test signature checks it against the public key.
 */
export async function vapidOf(env: Env): Promise<Vapid | null> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return null;
  try {
    const publicKey = fromBase64Url(env.VAPID_PUBLIC_KEY.trim());
    let privateKey = fromBase64Url(privateText(env.VAPID_PRIVATE_KEY));
    if (privateKey.length !== 32) {
      const key = await crypto.subtle.importKey('pkcs8', privateKey, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
      privateKey = fromBase64Url((await crypto.subtle.exportKey('jwk', key)).d!);
    }
    if (publicKey.length !== 65 || privateKey.length !== 32) return null;
    return (await onePair(publicKey, privateKey)) ? { keys: { publicKey, privateKey }, subject: 'https://solartournament.games' } : null;
  } catch {
    return null;
  }
}

/** Whether the private key signs what the public key verifies. */
async function onePair(publicKey: Uint8Array<ArrayBuffer>, privateKey: Uint8Array<ArrayBuffer>): Promise<boolean> {
  const curve = { name: 'ECDSA', namedCurve: 'P-256' };
  const signing = { name: 'ECDSA', hash: 'SHA-256' };
  const x = toBase64Url(publicKey.subarray(1, 33));
  const y = toBase64Url(publicKey.subarray(33, 65));
  const sign = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d: toBase64Url(privateKey) }, curve, false, ['sign']);
  const verify = await crypto.subtle.importKey('raw', publicKey, curve, false, ['verify']);
  const probe = new TextEncoder().encode('vapid');
  return crypto.subtle.verify(signing, verify, await crypto.subtle.sign(signing, sign, probe), probe);
}

/**
 * Whether a push service's answer says the subscription itself is gone for good, so it is
 * forgotten: 404 and 410 only. Every other refusal (a 400 or 403 for a VAPID token or a header the
 * push services take amiss, 401, 413, 429) may be the function's own fault, the same for every
 * subscriber, and forgetting on it would empty the table at once.
 */
export function refusedForGood(status: number): boolean {
  return status === 404 || status === 410;
}

/**
 * Why a push service refused a push, for the log: the reason its answer names (Apple's `reason`,
 * Mozilla's `errno`, `error` and `message`), else the start of its text; never an address, as a
 * subscription's endpoint must not reach the logs (RFC 8030 §8.5).
 */
export function refusalReason(text: string): string {
  let reason = text;
  try {
    const body = JSON.parse(text) as Record<string, unknown>;
    reason = ['reason', 'errno', 'error', 'message']
      .map((name) => body?.[name])
      .filter((value) => typeof value === 'string' || typeof value === 'number')
      .join(' ');
  } catch {
    // not JSON: its text as it is
  }
  return reason
    .replace(/https?:\/\/\S+/g, '<address>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/** Whether a key is a point on P-256, so a message can be encrypted for it. */
async function encryptable(p256dh: string): Promise<boolean> {
  try {
    const point = fromBase64Url(p256dh);
    if (point.length !== 65) return false;
    await crypto.subtle.importKey('raw', point, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    return true;
  } catch {
    return false;
  }
}

/**
 * Sends the notification to subscriptions, each in its Host's language; forgets those the push
 * service says are gone (see refusedForGood), those whose key nothing can be encrypted for and
 * those made for another VAPID key. A push that fails for any other reason (the signing, the
 * network) forgets nothing. A push service's VAPID token is signed once and used again while it
 * holds (see TOKEN_RENEW), kept in the store between calls. Every request this makes is counted
 * among the call's SUBREQUESTS: one call for the tokens, one to keep those
 * signed anew, one push a target, one call at the end.
 */
export async function sendAll(store: PushStore, targets: Target[], open: number, vapid: Vapid, now: number, post: typeof fetch = fetch) {
  const audiences = [...new Set(targets.map((target) => new URL(target.endpoint).origin))];
  const tokens = await store.tokens(audiences);
  const gone: string[] = [];
  const signed: { aud: string; token: string; exp: number }[] = [];
  const pushes: { endpoint: string; request: Awaited<ReturnType<typeof pushRequest>> }[] = [];
  for (const target of targets) {
    if (target.stale || !(await encryptable(target.keys.p256dh))) {
      // a subscription no push can reach: made for another key, or a key nothing can be encrypted for
      console.error(`push: a subscription ${target.stale ? 'of another VAPID key' : 'with a key off P-256'} forgotten`);
      gone.push(target.endpoint);
      continue;
    }
    try {
      const aud = new URL(target.endpoint).origin;
      let kept = tokens.get(aud);
      if (!kept || kept.exp - now < TOKEN_RENEW) {
        kept = { token: await vapidToken(target.endpoint, vapid, now), exp: Math.floor(now) + VAPID_TTL };
        tokens.set(aud, kept);
        signed.push({ aud, ...kept });
      }
      pushes.push({ endpoint: target.endpoint, request: await pushRequest(target, JSON.stringify(pushText(target.locale, open)), vapid, kept.token) });
    } catch (error) {
      console.error(`push: ${error instanceof Error ? error.message : 'building the push failed'}`);
    }
  }
  // kept before the first push: the notification's next call, a second later, uses them again
  if (signed.length) await store.keepTokens(signed);
  // one that does not answer holds up nobody but its few neighbours, and not for long
  for (let i = 0; i < pushes.length; i += PUSHES_AT_ONCE) {
    await Promise.all(
      pushes.slice(i, i + PUSHES_AT_ONCE).map(async ({ endpoint, request }) => {
        try {
          const answer = await post(request.url, { ...request.init, signal: AbortSignal.timeout(PUSH_TIMEOUT) });
          if (refusedForGood(answer.status)) gone.push(endpoint);
          else if (!answer.ok) {
            const reason = refusalReason(await answer.text().catch(() => ''));
            console.error(`push: the push service answered ${answer.status}${reason ? ` (${reason})` : ''}`);
          }
        } catch (error) {
          console.error(`push: ${error instanceof Error ? error.message : 'sending failed'}`);
        }
      }),
    );
  }
  await store.finish(gone, now);
  await store.account(dayOf(now));
}

/**
 * A request's body as text, or null when it is longer than `max` bytes: refused by its stated
 * length at once, else read chunk by chunk and dropped the moment it passes `max`.
 */
export async function bodyText(request: Request, max: number): Promise<string | null> {
  const stated = Number(request.headers.get('content-length'));
  if (Number.isFinite(stated) && stated > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/**
 * The public key to subscribe with, or null and what of the setup is missing (nothing secret);
 * only on the game's own domains. Every call sweeps the tournaments gone for a day and the
 * subscriptions not seen for SUBSCRIPTION_KEEP.
 */
export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  if (!HOSTS.has(siteOf(request.url))) return json({ error: 'foreign site' }, 403);
  const vapid = await vapidOf(env);
  if (env.PUSH_DB && vapid) {
    const now = Date.now() / 1000;
    const store = d1Store(env.PUSH_DB, siteOf(request.url), env.VAPID_PUBLIC_KEY!.trim());
    try {
      await store.sweep(now);
      await store.account(dayOf(now));
    } catch (error) {
      console.error(`push: ${error instanceof Error ? error.message : 'the sweep failed'}`);
    }
    return json({ key: env.VAPID_PUBLIC_KEY!.trim() });
  }
  return json({ key: null, missing: !env.PUSH_DB ? 'database' : !env.VAPID_PRIVATE_KEY ? 'private key' : 'a readable key pair' });
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request, waitUntil }) => {
  // only the game's own pages: a current browser says where a request comes from
  const fetchSite = request.headers.get('sec-fetch-site');
  if (!HOSTS.has(siteOf(request.url)) || (fetchSite !== null && fetchSite !== 'same-origin')) return json({ error: 'foreign site' }, 403);
  const vapid = await vapidOf(env);
  if (!env.PUSH_DB || !vapid) return json({ error: 'not set up' }, 503);
  const text = await bodyText(request, MAX_BODY);
  if (text === null) return json({ error: 'too long' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'bad request' }, 400);
  }
  const store = d1Store(env.PUSH_DB, siteOf(request.url), env.VAPID_PUBLIC_KEY!.trim());
  const now = Date.now() / 1000;
  const source = await sourceOf(request.headers.get('cf-connecting-ip'), env.VAPID_PRIVATE_KEY!, dayOf(now));
  const answer = await handle(store, body, now, source);
  if (answer.send?.length) waitUntil(sendAll(store, answer.send, answer.open ?? 1, vapid, now));
  return json(answer.body, answer.status);
};

/** The few parts of a Pages Function's context used here. */
type PagesFunction<E> = (context: { env: E; request: Request; waitUntil(promise: Promise<unknown>): void }) => Response | Promise<Response>;
