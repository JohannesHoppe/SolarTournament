import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkSubscription, DAILY_READS, DAILY_WRITES, handle, onRequestGet, OPEN_HEARTBEAT, PUSH_GAP, sendAll, sourceOf, TOURNAMENT_KEEP, type Target } from '../../functions/push';
import { onRequestPost as signReceipt } from '../../functions/receipt';
import { MAX_LOOKS, stepsOf, unpackLooks, type Looks } from '../game/hangar';
import { initLocale, setLocale } from '../i18n/i18n';
import { CALL_GAP_MS, MAX_CALLS, OpenBeat } from '../net/push';
import { pushText } from '../net/pushtext';
import { newIdentity } from '../net/identity';
import { Receipts, roomHash } from '../net/receipt';
import { newRoom, roomFragment } from '../net/room';
import { freshKeys, toBase64Url } from '../net/webpush';
import { GAME_URL, shareLink } from '../share';
import { headersFile, PRODUCTION_BRANCH } from '../../tools/cloudflare/headers';
import { appliedHeaders } from './pagesheaders';
import { keyChanged, notifiedOn, OFF_CURVE, POINT, pushStore, quietly, sqliteD1, subscription, TEST_KEY } from '../test/push';
import { ALL, type Truth } from './truth';

const ROOT = join(import.meta.dirname, '../..');
const page = (name: string) => readFileSync(join(ROOT, name), 'utf8');
/** The privacy policy as a reader sees it: its text without markup, soft hyphens and line breaks. */
const POLICY = page('datenschutz.html')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&shy;/g, '')
  .replace(/\s+/g, ' ');
const says = (phrase: string) => POLICY.includes(phrase);
/** `named` when the policy says every phrase, else the first it misses. */
const named = (...phrases: string[]) => phrases.find((phrase) => !says(phrase)) ?? 'named';

/** The browser's storage keys of the game, each with the words the policy names it by (§4). */
const STORAGE_WORDS: Record<string, string> = {
  callsign: 'dein Rufzeichen',
  tint: 'die Farbe, die du dir ausgesucht hast',
  best: 'persönliche Bestpunktzahl',
  'school-step': 'bis zu welcher Übung',
  school: 'welche Kurse du abgeschlossen hast',
  tips: 'Nicoles Einweisungen und Tipps',
  radio: 'ob das Radio an oder aus ist',
  'radio-volume': 'wie laut es spielt',
  solo: 'letzte Solo-Runde',
  laps: 'beste Rennrunde',
  hangar: 'deinen Hangar',
  campaign: 'Lot 7731',
  quality: 'Grafikqualität',
};

/** Every localStorage key the game's code defines (a `…_KEY` constant naming `solartournament.<key>`). */
function storageKeys(): string[] {
  const files = (dir: string): string[] =>
    readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? (entry.name === 'test' || entry.name === 'truths' ? [] : files(`${dir}/${entry.name}`)) : entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [`${dir}/${entry.name}`] : []));
  return [...new Set(files('src').flatMap((file) => [...page(file).matchAll(/const \w+_KEY = '(solartournament\.[\w-]+)'/g)].map((m) => m[1].slice('solartournament.'.length))))].sort();
}

/** A browser's localStorage for the length of a check. */
function withStorage<T>(dataset: Record<string, string>, work: (kept: Map<string, string>) => T): T {
  const kept = new Map<string, string>();
  const globals = globalThis as Record<string, unknown>;
  const before = { localStorage: globals.localStorage, document: globals.document, location: globals.location };
  globals.localStorage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
  // a page of the built site: it names its siblings in every language (see builtSite)
  globals.document = { documentElement: { dataset, lang: '' }, querySelector: (selector: string) => (selector.includes('hreflang') ? {} : null) };
  globals.location = { search: '' };
  try {
    return work(kept);
  } finally {
    globals.localStorage = before.localStorage;
    globals.document = before.document;
    globals.location = before.location;
    setLocale('en');
  }
}

/** A subscription switched off on a day whose budgets stand at `writes` and `reads`. */
async function switchedOff(writes: number, reads: number): Promise<string> {
  const { store, subs, spent } = pushStore();
  await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
  await spent('1970-01-01', writes, reads);
  await handle(store, { unsubscribe: subscription(1).endpoint }, 10);
  return subs().size === 0 ? 'deleted' : 'kept';
}

/** A subscription after the push service answered `status` (or with a key off P-256). */
async function afterRefusal(variant: string): Promise<string> {
  const { store, subs } = pushStore();
  const offCurve = variant === 'key off P-256';
  const target: Target = { ...subscription(1), keys: { ...subscription(1).keys, p256dh: offCurve ? OFF_CURVE : POINT }, locale: 'en', id: 0 };
  await store.subscribe(target, 'en', 1, 0);
  await quietly(async () => sendAll(store, [target], 1, { keys: await freshKeys(), subject: 'https://solartournament.games' }, 1000, async () => new Response(null, { status: offCurve ? 201 : Number(variant) })));
  return subs().size === 0 ? 'forgotten' : 'kept';
}

/** Whether a tournament heard a day ago is gone after a call of the kind `variant`. */
async function sweptBy(variant: string): Promise<string> {
  const d1 = sqliteD1();
  const { store, rooms } = pushStore(undefined, TEST_KEY, d1);
  const now = Date.now() / 1000;
  await handle(store, { open: 'kessler-s-revenge-k7m2pq' }, now - TOURNAMENT_KEEP - 10);
  if (variant === 'the next report') await handle(store, { open: 'another-room-x7m2pq' }, now);
  if (variant === 'any other call') await handle(store, { status: subscription(1).endpoint }, now);
  if (variant === 'the key asked for') {
    const keys = await freshKeys();
    await onRequestGet({ env: { PUSH_DB: d1.db, VAPID_PUBLIC_KEY: toBase64Url(keys.publicKey), VAPID_PRIVATE_KEY: toBase64Url(keys.privateKey) }, request: new Request('https://solartournament.games/push'), waitUntil: () => {} });
  }
  return rooms().some((row) => row.room !== undefined && (row.heard as number) < now - TOURNAMENT_KEEP) ? 'kept' : 'deleted';
}

/** What the lead browser posts to /push while it announces its public tournament. */
async function reports(local: boolean): Promise<string> {
  const before = globalThis.fetch;
  let posts = 0;
  globalThis.fetch = (async () => (posts++, new Response('{}'))) as typeof fetch;
  try {
    new OpenBeat(local).beat('kessler-s-revenge-k7m2pq', 0);
    await new Promise((resolve) => setTimeout(resolve, 0));
  } finally {
    globalThis.fetch = before;
  }
  return posts > 0 ? 'reported' : 'never reported';
}

/** The German names of the upgrade steps another browser is told of (see packLooks). */
const LOOK_WORDS: Record<keyof Looks, string> = { flame: 'Antriebsflamme', neon: 'Neon', radiators: 'Radiatoren', drive: 'Haupttriebwerk', thrusters: 'Steuerdüsen', tubes: 'Torpedorohre', plating: 'Panzerung' };

/** The columns a subscription is kept with, each with the words the policy names it by (§6). */
const SUBSCRIPTION_WORDS: Record<string, string> = {
  endpoint: 'dessen Adresse und Schlüssel',
  p256dh: 'dessen Adresse und Schlüssel',
  auth: 'dessen Adresse und Schlüssel',
  locale: 'zusammen mit der Sprache',
  from_open: 'ab wie vielen offenen Turnieren',
  created: 'dem Zeitpunkt der Anmeldung',
  site: 'der Adresse, unter der du dich angemeldet hast',
  vapid: 'dem öffentlichen Schlüssel, mit dem diese Website ihre Benachrichtigungen unterschreibt',
  snoozed: 'den Zeitpunkt, bis zu dem du keine Benachrichtigung bekommst',
  seen: 'dem Zeitpunkt, zu dem du zuletzt die Liste der Turniere geöffnet hast',
};

/** A subscription made at 0, the list of tournaments opened (or not) after 80 days, and a call of /push after 100: kept or deleted, and the count of all with it. */
async function expiredBy(variant: string): Promise<string> {
  if (variant === 'the policy') return named('Hast du die Liste der Turniere 90 Tage lang nicht geöffnet', 'lösche ich dein Abonnement auch');
  const day = 24 * 60 * 60;
  const { store, subs } = pushStore();
  await handle(store, { subscribe: subscription(1), locale: 'de' }, 0);
  if (variant === 'the list opened within 90 days') await handle(store, { status: subscription(1).endpoint }, 80 * day);
  await handle(store, { open: 'kessler-s-revenge-k7m2pq' }, 100 * day);
  const kept = subs().has(subscription(1).endpoint);
  const total = (await store.known('2027-01-01', 100 * day, subscription(2).endpoint)).total;
  return `${kept ? 'kept' : 'deleted'}, counted ${total}`;
}

const UNTESTABLE_P2P = 'a WebRTC connection between browsers runs only in a browser; checked by the browser tests (e2e, two tabs) and by hand against the policy when the network code changes';

export const TRUTHS: Truth[] = [
  {
    id: 'DS-01',
    requirement: 'the policy names every entry the game keeps in localStorage (thirteen)',
    source: 'datenschutz.html §4 ("legt es im Speicher deines Browsers (localStorage, kein Cookie) wenige Einträge ab: …"); CLAUDE.md "the thirteen localStorage entries"',
    expected: { [ALL]: '13 keys, each named' },
    check: () => {
      const keys = storageKeys();
      const unknown = keys.filter((key) => !(key in STORAGE_WORDS));
      if (unknown.length) return `not in the table: ${unknown.join(', ')}`;
      const missing = keys.filter((key) => !says(STORAGE_WORDS[key]));
      return missing.length ? `not named: ${missing.join(', ')}` : `${keys.length} keys, each named`;
    },
  },
  {
    id: 'DS-02',
    requirement: 'the language stands in the page’s address and is never stored',
    source: 'datenschutz.html §4 ("Die Sprache steht in der Adresse der Seite … Dafür wird nichts gespeichert und nichts übertragen")',
    expected: { 'page at its address in a language (/de)': 'nothing stored, named', 'page at the English address': 'nothing stored, named' },
    check: (variant) =>
      withStorage(variant.startsWith('page at its address') ? { locale: 'de' } : {}, (kept) => {
        initLocale();
        return `${kept.size ? `stored: ${[...kept.keys()].join(', ')}` : 'nothing stored'}, ${named('Die Sprache steht in der Adresse der Seite')}`;
      }),
  },
  {
    id: 'DS-03',
    requirement: 'the radio page keeps only the last pressed track (title and WAV) in IndexedDB, a new one replacing it',
    source: 'datenschutz.html §4 ("in seiner IndexedDB, nur den letzten, mit seinem Titel … ein neu gepresster Track ersetzt ihn")',
    expected: { [ALL]: 'one record' },
    external: 'IndexedDB exists only in a browser (src/music/kept.ts keeps one record under the key "last"); checked by the browser test of the radio page and by hand',
  },
  {
    id: 'DS-04',
    requirement: 'the radio page reads the data chips from the campaign entry, writes nothing there and sends nothing',
    source: 'datenschutz.html §4 ("sie schreibt dort nichts und schickt nichts weg")',
    expected: { [ALL]: 'read only' },
    external: 'the radio page runs only in a browser (src/radio-page.ts reads CAMPAIGN_KEY through storageGet alone); checked by hand',
  },
  {
    id: 'DS-05',
    requirement: 'the browser storage needs no consent as strictly necessary for what the Host uses',
    source: 'datenschutz.html §4 ("§ 25 Abs. 2 Nr. 2 TDDDG")',
    expected: { [ALL]: 'strictly necessary' },
    external: 'a legal judgment, no code can check it',
  },
  {
    id: 'DS-06',
    requirement: 'the tabs of one browser tell each other only that the radio page plays; nothing leaves the browser',
    source: 'datenschutz.html (Kurzfassung: data arise only through Cloudflare, an online tournament, notifications, sharing or e-mail)',
    expected: { [ALL]: 'nothing leaves the browser' },
    external: 'a BroadcastChannel exists only in a browser (src/music/radio.ts, the channel solartournament.on-air carries an empty beat); checked by hand',
  },
  {
    id: 'DS-07',
    requirement: 'the contact address reads as it is without JavaScript, never rewritten by Cloudflare’s e-mail obfuscation',
    source: 'https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/ "Prevent Cloudflare from obfuscating email": "Add the following comment in the page HTML code: <!--email_off-->contact@example.com<!--/email_off-->"',
    expected: { [ALL]: 'wrapped in email_off' },
    check: () => (/<\!--email_off-->\s*<a href="mailto:[^"]+">[^<]+<\/a>\s*<\!--\/email_off-->/.test(page('datenschutz.html')) ? 'wrapped in email_off' : 'not wrapped'),
  },
  {
    id: 'DS-08',
    requirement: 'hosting by Cloudflare Pages, Network Error Logging named',
    source: 'datenschutz.html §2 ("Cloudflare bittet deinen Browser außerdem, Verbindungsfehler zu melden (Network Error Logging)")',
    expected: { [ALL]: 'named' },
    external: 'Cloudflare adds the NEL and Report-To headers itself (a setting of its network, not of the repo); checked by a GET of the live site’s headers',
  },
  {
    id: 'DS-09',
    requirement: 'connections to the relays only while a tournament or the list of tournaments is open, closed when both are left',
    source: 'datenschutz.html §5 ("Ohne Online-Turnier und ohne die Liste der Turniere entsteht keine dieser Verbindungen")',
    expected: { [ALL]: 'only while used' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-10',
    requirement: 'signaling over the shipped list of public Nostr relays, Trystero’s own list if none answers, no list fetched at runtime',
    source: 'datenschutz.html §5 ("steht in einer festen Liste, die mit dem Spiel ausgeliefert wird … Eine Relay-Liste wird während des Spiels nirgends abgerufen")',
    expected: { [ALL]: 'shipped list' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-11',
    requirement: 'the public address is asked of Cloudflare’s STUN server',
    source: 'datenschutz.html §5 ("Deine öffentliche Adresse fragt dein Browser beim STUN-Server von Cloudflare ab")',
    expected: { [ALL]: 'Cloudflare STUN' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-12',
    requirement: 'TURN credentials fetched from this website on joining and on opening the list, refreshed during the connection',
    source: 'datenschutz.html §5 ("holt dein Browser beim Beitreten zu einem Turnier und beim Öffnen der Liste … kurzlebige Zugangsdaten von dieser Website ab, und während der Verbindung regelmäßig frische")',
    expected: { [ALL]: 'on join and list' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-13',
    requirement: 'the others see callsign, color, ship type, points and the game’s events; their browsers learn the IP',
    source: 'datenschutz.html §5 ("Die anderen im Turnier sehen dein Rufzeichen, deine Farbe, deinen Schiffstyp, deine Punkte und alles, was im Spiel passiert")',
    expected: { [ALL]: 'named' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-14',
    requirement: 'the policy names every upgrade step other browsers are told of (a ship state’s lo)',
    source: 'datenschutz.html §4 ("wie dein Schiff aussieht (Typ, Neon und Antriebsflamme) und bis zu welcher Stufe Radiatoren, Haupttriebwerk, Steuerdüsen, Torpedorohre und Panzerung im Hangar aufgerüstet sind")',
    expected: { [ALL]: 'flame, neon, radiators, drive, thrusters, tubes, plating; named' },
    check: () => {
      const steps = stepsOf(unpackLooks(MAX_LOOKS, 'human'));
      const told = (Object.keys(steps) as (keyof Looks)[]).filter((key) => steps[key] > 0);
      return `${told.join(', ')}; ${named(...told.map((key) => LOOK_WORDS[key]))}`;
    },
  },
  {
    id: 'DS-15',
    requirement: 'cheat reports go between the browsers only, a majority of the flying Hosts (at least two) names a cheater; nothing stored or sent to the operator',
    source: 'datenschutz.html §5 ("Gespeichert oder an mich geschickt wird davon nichts")',
    expected: { [ALL]: 'between browsers only' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-16',
    requirement: 'the ping to every peer about once a second, kept between the browsers',
    source: 'datenschutz.html §5 ("etwa einmal pro Sekunde schickt er jedem anderen Browser im Turnier eine winzige Nachricht")',
    expected: { [ALL]: 'between browsers only' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-17',
    requirement: 'the DJ’s typed title words go to the other browsers, stored nowhere',
    source: 'datenschutz.html §5 ("gehen diese Worte als Titel an die Browser aller anderen im Turnier … gespeichert werden sie nirgends")',
    expected: { [ALL]: 'between browsers only' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-18',
    requirement: 'the room’s code, name and settings stand behind the # of the link, never sent to the web server',
    source: 'datenschutz.html §5 ("stehen hinter dem #-Zeichen in der Adresszeile und im Einladungslink; dieser Teil der Adresse wird nicht an den Webserver geschickt")',
    expected: { [ALL]: 'behind the #' },
    check: () => {
      const room = newRoom('Kessler', true, true, 'race');
      const fragment = roomFragment(room);
      return fragment.startsWith('#') && fragment.includes(room.code) ? 'behind the #' : fragment;
    },
  },
  {
    id: 'DS-19',
    requirement: 'the lobby lists a public tournament’s name, code, modes, Hosts, bots and time left; private ones never',
    source: 'datenschutz.html §5 ("Name und Code des Turniers, seine Spielmodi, die Zahl der Hosts, ob Bots mitfliegen, und die Restzeit der Runde … Private Turniere erscheinen dort nie")',
    expected: { [ALL]: 'named' },
    external: UNTESTABLE_P2P,
  },
  {
    id: 'DS-20',
    requirement: 'the policy names every column a subscription is kept with',
    source: 'datenschutz.html §6 ("schickt dessen Adresse und Schlüssel an diese Website, zusammen mit der Sprache … zusammen mit dem Zeitpunkt der Anmeldung, der Adresse, unter der du dich angemeldet hast … und dem öffentlichen Schlüssel")',
    expected: { [ALL]: '10 columns, each named' },
    check: async () => {
      const { store, subs } = pushStore();
      await handle(store, { subscribe: subscription(1), locale: 'de' }, 0);
      const columns = Object.keys([...subs().values()][0]).filter((column) => column !== 'id');
      const unknown = columns.filter((column) => !(column in SUBSCRIPTION_WORDS));
      if (unknown.length) return `not in the table: ${unknown.join(', ')}`;
      const missing = columns.filter((column) => !says(SUBSCRIPTION_WORDS[column]));
      return missing.length ? `not named: ${missing.join(', ')}` : `${columns.length} columns, each named`;
    },
  },
  {
    id: 'DS-21',
    requirement: 'the push services named: Google, Mozilla, Apple, Microsoft; others refused',
    source: 'datenschutz.html §6 ("je nach Browser bei Google, Mozilla, Apple oder Microsoft")',
    expected: { Google: 'taken, named', Mozilla: 'taken, named', Apple: 'taken, named', Microsoft: 'taken, named', 'any other host': 'refused' },
    check: async (variant) => {
      const host = { Google: 'fcm.googleapis.com', Mozilla: 'updates.push.services.mozilla.com', Apple: 'web.push.apple.com', Microsoft: 'wns2-par02p.notify.windows.com', 'any other host': 'push.example.net' }[variant];
      const taken = (await checkSubscription({ ...subscription(1), endpoint: `https://${host}/x` })) !== null;
      return variant === 'any other host' ? (taken ? 'taken' : 'refused') : `${taken ? 'taken' : 'refused'}, ${named(`bei Google, Mozilla, Apple oder Microsoft`)}`;
    },
  },
  {
    id: 'DS-22',
    requirement: 'of a tournament reported open, only a hash of its code and the time are kept; the hash called pseudonymous, never irreversible',
    source: 'datenschutz.html §6 ("nur einen Hashwert des Turniercodes und den Zeitpunkt (der Hashwert ist pseudonym …)")',
    expected: { [ALL]: 'hash only, called pseudonymous' },
    check: async () => {
      const { store, rooms } = pushStore();
      await handle(store, { open: 'kessler-s-revenge-k7m2pq' }, 0, 'source');
      const kept = JSON.stringify(rooms());
      const hashOnly = !kept.includes('kessler') && rooms().length === 1;
      return `${hashOnly ? 'hash only' : 'code kept'}, ${says('pseudonym') && !says('nicht umkehrbar') ? 'called pseudonymous' : 'called irreversible'}`;
    },
  },
  {
    id: 'DS-23',
    requirement: 'the network of a report kept as a hash keyed with a secret and the day, IPv6 by its first 64 bits, never the address',
    source: 'datenschutz.html §6 ("die IP-Adresse, bei IPv6 nur ihre ersten 64 Bit, mit einem geheimen Schlüssel und dem Tag gehasht; die Adresse selbst speichere ich nicht … der Wert ändert sich jeden Tag")',
    expected: { [ALL]: 'keyed, daily, by the first 64 bits' },
    check: async () => {
      const a = await sourceOf('2001:db8:0:1::5', 'secret', '2026-12-08');
      const sameLine = (await sourceOf('2001:db8:0:1:ffff::9', 'secret', '2026-12-08')) === a;
      const daily = (await sourceOf('2001:db8:0:1::5', 'secret', '2026-12-09')) !== a;
      const keyed = (await sourceOf('2001:db8:0:1::5', 'other', '2026-12-08')) !== a;
      return [keyed ? 'keyed' : 'unkeyed', daily ? 'daily' : 'lasting', sameLine ? 'by the first 64 bits' : 'by the whole address'].join(', ');
    },
  },
  {
    id: 'DS-24',
    requirement: 'a tournament’s hash, time and network hash deleted after a day, by the first call of /push after it of any kind, not only by the next report',
    source: 'datenschutz.html §6 ("Nach einem Tag wird alles gelöscht.")',
    expected: { 'the next report': 'deleted', 'any other call': 'deleted', 'the key asked for': 'deleted' },
    check: sweptBy,
  },
  {
    id: 'DS-25',
    requirement: 'the notification says how many public tournaments are open, names no tournament, and opens the list on the game’s address in the Host’s language',
    source: 'datenschutz.html §6 ("Sie sagt, wie viele öffentliche Turniere gerade offen sind, nennt aber weder den Namen noch den Code eines Turniers; ein Tipp darauf öffnet die Liste der Turniere"); SEO-13: links within the site lead to the canonical address in the language read',
    expected: { en: 'the count, no tournament, opens /#tournaments', de: 'the count, no tournament, opens /de#tournaments' },
    check: (variant) => {
      const text = pushText(variant as 'en' | 'de', 2);
      return `${text.title.includes('2') ? 'the count' : 'no count'}, ${Object.keys(text).join() === 'title,body,url,actions' ? 'no tournament' : 'more fields'}, opens ${text.url}`;
    },
  },
  {
    id: 'DS-26',
    requirement: 'at most one notification every 15 minutes; the longest a tournament opening within the gap waits, and the spread of a notification in batches, as the constants make them',
    source: 'datenschutz.html §6 ("Höchstens alle 15 Minuten … bis zu 17 Minuten später gemeldet … die letzten erreicht sie bis zu dreieinhalb Minuten nach den ersten")',
    expected: { [ALL]: 'every 15 min, waits up to 17 min, batches over 200 s; named' },
    check: () =>
      `every ${PUSH_GAP / 60} min, waits up to ${(PUSH_GAP + OPEN_HEARTBEAT) / 60} min, batches over ${(MAX_CALLS * CALL_GAP_MS) / 1000} s; ${named(`Höchstens alle ${PUSH_GAP / 60} Minuten`, `bis zu ${(PUSH_GAP + OPEN_HEARTBEAT) / 60} Minuten später gemeldet`, 'bis zu dreieinhalb Minuten nach den ersten')}`,
  },
  {
    id: 'DS-27',
    requirement: 'a pause keeps the time until which no notification comes, and nothing else',
    source: 'datenschutz.html §6 ("speichert zu deinem Abonnement den Zeitpunkt, bis zu dem du keine Benachrichtigung bekommst")',
    expected: { [ALL]: 'its time kept, paused until then' },
    check: async () => {
      const { store, subs } = pushStore();
      await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
      await handle(store, { subscribe: subscription(2), locale: 'en' }, 0);
      await handle(store, { snooze: subscription(1).endpoint, until: 5000 }, 10);
      const kept = subs().get(subscription(1).endpoint)?.snoozed === 5000;
      const sent = (await handle(store, { open: 'room-one-aaaaaa' }, 1000)).send ?? [];
      return `${kept ? 'its time kept' : 'not kept'}, ${sent.length === 1 && sent[0].endpoint === subscription(2).endpoint ? 'paused until then' : 'not paused'}`;
    },
  },
  {
    id: 'DS-28',
    requirement: 'switching notifications off deletes the subscription, whatever the day’s budgets',
    source: 'datenschutz.html §6 ("Abschalten kannst du sie jederzeit mit demselben Knopf: Dann löscht diese Website dein Abonnement"; consent revocable at any time, Art. 7 Abs. 3 DSGVO)',
    expected: { 'budgets left': 'deleted', 'write budget spent': 'deleted', 'read budget spent': 'deleted' },
    check: (variant) => switchedOff(variant === 'write budget spent' ? DAILY_WRITES : 0, variant === 'read budget spent' ? DAILY_READS : 0),
  },
  {
    id: 'DS-29',
    requirement: 'a subscription is deleted when the push service says it is unknown or gone (404, 410) or its key takes no encryption; any other refusal keeps it, and the policy says so',
    source: 'datenschutz.html §6 ("Meldet der Push-Dienst ein Abonnement als unbekannt oder erloschen (HTTP-Status 404 oder 410 …) … Lehnt der Push-Dienst eine Benachrichtigung aus einem anderen Grund ab, bleibt das Abonnement bestehen")',
    expected: { '404': 'forgotten', '410': 'forgotten', '400': 'kept', '403': 'kept', '429': 'kept', 'key off P-256': 'forgotten', 'the policy': 'named' },
    check: (variant) => (variant === 'the policy' ? named('HTTP-Status 404 oder 410', 'aus einem anderen Grund ab, bleibt das Abonnement bestehen') : afterRefusal(variant)),
  },
  {
    id: 'DS-30',
    requirement: 'the notification of a site (production, test stage) goes only to that site’s subscribers, and the policy says so',
    source: 'datenschutz.html §6 ("der Adresse, unter der du dich angemeldet hast (das Spiel oder seine Testversion; jede benachrichtigt nur über ihre eigenen Turniere)")',
    expected: { production: 'its own subscribers only', 'test stage': 'its own subscribers only', 'the policy': 'named' },
    check: (variant) => (variant === 'the policy' ? named('jede benachrichtigt nur über ihre eigenen Turniere') : notifiedOn(variant as 'production')),
  },
  {
    id: 'DS-31',
    requirement: 'legal bases: tournament lit. b, notifications lit. a, reports of open tournaments lit. f, sharing lit. a, hosting and e-mail lit. f',
    source: 'datenschutz.html §2, §5, §6, §7, §9',
    expected: { [ALL]: 'as stated' },
    external: 'a legal judgment, no code can check it',
  },
  {
    id: 'DS-32',
    requirement: 'every page with the share button is named',
    source: 'datenschutz.html §7 ("Auf jedem Bildschirm des Spiels, auf der Radioseite, im Piloten-Handbuch und auf der Seite, die das Spiel vorstellt, gibt es einen kleinen Teilen-Knopf")',
    expected: { 'the game': 'shares the game, named', 'the radio page': 'shares the game, named', 'the handbook': 'shares the game, named', 'the about page': 'shares the game, named' },
    check: (variant) => {
      const where = ({ 'the game': 'menu', 'the radio page': 'radio', 'the handbook': 'handbook', 'the about page': 'about' } as const)[variant as 'the game'];
      const phrase = { menu: 'Auf jedem Bildschirm des Spiels', radio: 'auf der Radioseite', handbook: 'im Piloten-Handbuch', about: 'auf der Seite, die das Spiel vorstellt' }[where];
      return `${shareLink(where).url === GAME_URL ? 'shares the game' : 'shares something else'}, ${named(phrase)}`;
    },
  },
  {
    id: 'DS-33',
    requirement: 'the kill clip is recorded in the browser and never uploaded',
    source: 'datenschutz.html §7 ("es wird nirgends hochgeladen")',
    expected: { [ALL]: 'never uploaded' },
    external: 'recording (MediaRecorder) exists only in a browser (src/view/clip.ts makes no request); checked by hand',
  },
  {
    id: 'DS-34',
    requirement: 'the ads are invented satire, no ad network, no data',
    source: 'datenschutz.html §8',
    expected: { [ALL]: 'no ad network' },
    external: 'drawn in the browser (src/game/satire-ads.ts makes no request); the Content Security Policy allows no other origin; checked by hand',
  },
  {
    id: 'DS-35',
    requirement: 'a link to another website (GitHub, the credits’ sources) sends no referrer',
    source: 'datenschutz.html §10 ("auch nicht, von welcher Seite du kommst")',
    expected: { production: 'no-referrer on every page', test: 'no-referrer on every page' },
    check: (variant) => {
      const file = headersFile(variant === 'production' ? PRODUCTION_BRANCH : 'stage_test');
      const pages = ['/', '/de', '/about', '/about-fr', '/handbook', '/radio', '/impressum.html', '/datenschutz.html', '/404.html'];
      const host = variant === 'production' ? 'https://solartournament.games' : 'https://test.solartournament.games';
      const every = pages.every((path) => appliedHeaders(file, host + path).some(([name, value]) => name.toLowerCase() === 'referrer-policy' && value === 'no-referrer'));
      return every ? 'no-referrer on every page' : 'a page that sends a referrer';
    },
  },
  {
    id: 'DS-36',
    requirement: 'the admin page shows the operator’s figures only, no player’s data',
    source: 'UNBELEGT: the policy does not name /admin, as it handles no player’s data (functions/admin.ts shows counts only, behind Cloudflare Access)',
    expected: { [ALL]: 'counts only' },
    external: 'Cloudflare Access in front of it is a setting of the dashboard; the page’s figures are checked in src/net/admin.test.ts',
  },
  {
    id: 'DS-37',
    requirement: 'the summary names every case in which data arise: hosting, online tournament, notifications, sharing, e-mail',
    source: 'datenschutz.html Kurzfassung ("Daten fallen nur an, weil Cloudflare die Seite ausliefert, und sonst nur, wenn du ein Online-Turnier spielst, dich über offene Turniere benachrichtigen lässt, etwas teilst oder mir schreibst")',
    expected: { [ALL]: 'named' },
    check: () => named('wenn du ein Online-Turnier spielst, dich über offene Turniere benachrichtigen lässt, etwas teilst oder mir schreibst'),
  },
  {
    id: 'DS-38',
    requirement: 'the service worker the notifications need is named, with that it stays registered after switching off',
    source: 'datenschutz.html §6 ("trägt dein Browser für diese Website einen Service Worker ein … er bleibt auch nach dem Abschalten eingetragen, tut ohne Abonnement aber nichts")',
    expected: { [ALL]: 'named' },
    check: () => named('einen Service Worker ein', 'er bleibt auch nach dem Abschalten eingetragen'),
  },
  {
    id: 'DS-39',
    requirement: 'a subscription made for a VAPID key the site no longer uses is forgotten, and the policy says so',
    source: 'datenschutz.html §6 ("oder wurde es für einen Schlüssel dieser Website angelegt, den sie nicht mehr verwendet, lösche ich es ebenfalls"); RFC 8292 §4.2',
    expected: { [ALL]: 'forgotten, named' },
    check: async () => {
      const { now } = await keyChanged();
      const sent = (await handle(now.store, { open: 'room-one-aaaaaa' }, 1000)).send ?? [];
      await quietly(async () => sendAll(now.store, sent, 1, { keys: await freshKeys(), subject: 'https://solartournament.games' }, 1000, async () => new Response(null, { status: 201 })));
      return `${now.subs().size === 0 ? 'forgotten' : 'kept'}, ${named('den sie nicht mehr verwendet, lösche ich es ebenfalls')}`;
    },
  },
  {
    id: 'DS-40',
    requirement: 'only a public tournament open to others is reported to /push: never one between the tabs of one browser (?local=1)',
    source: 'datenschutz.html §6 ("Wenn ein öffentliches Turnier aufmacht, meldet der Browser, der es leitet, das dieser Website"), Art. 6 Abs. 1 lit. f: a tournament nobody else can join is no news to the subscribers',
    expected: { 'online (Trystero)': 'reported', '?local=1 (tabs of one browser)': 'never reported' },
    check: (variant) => reports(variant.startsWith('?local')),
  },
  {
    id: 'DS-41',
    requirement: 'asking for the VAPID key before switching on carries nothing of the Host and keeps nothing',
    source: 'datenschutz.html §6 ("Nur wenn du das ausdrücklich einschaltest … passiert Folgendes"); a GET of the key is a page request as in §2',
    expected: { [ALL]: 'the key only' },
    check: async () => {
      const keys = await freshKeys();
      const answer = await onRequestGet({ env: { PUSH_DB: sqliteD1().db, VAPID_PUBLIC_KEY: toBase64Url(keys.publicKey), VAPID_PRIVATE_KEY: toBase64Url(keys.privateKey) }, request: new Request('https://solartournament.games/push'), waitUntil: () => {} });
      return Object.keys(await answer.json()).join() === 'key' ? 'the key only' : 'more';
    },
  },
  {
    id: 'DS-42',
    requirement: 'no cookies, no tracking, nothing loaded from third-party servers',
    source: 'datenschutz.html §3 ("Schrift, Musik, Stimmen, Grafiken und Programmcode liegen auf derselben Website und werden nicht von fremden Servern nachgeladen"); CLAUDE.md "Nothing is loaded from third-party servers at runtime"',
    expected: { [ALL]: 'same origin only' },
    external: 'the Content Security Policy (default-src self; connect-src self and the shipped relays) is written by vite.config.ts into the build’s _headers and served by Cloudflare; checked by a GET of the live site’s headers. Cloudflare’s own scripts on its pages (e-mail obfuscation) are kept off the contact address by DS-07',
  },
  {
    id: 'DS-43',
    requirement: 'a subscription whose Host has not opened the list of tournaments for 90 days (nor subscribed) is deleted by the next call of /push, the count of all taken down with it, and the policy says so',
    source: 'datenschutz.html §6 ("Hast du die Liste der Turniere 90 Tage lang nicht geöffnet (ein Tipp auf eine Benachrichtigung öffnet sie), lösche ich dein Abonnement auch"); storage limitation, Art. 5 Abs. 1 lit. e DSGVO',
    expected: { 'not opened for 90 days': 'deleted, counted 0', 'the list opened within 90 days': 'kept, counted 1', 'the policy': 'named' },
    check: expiredBy,
  },
  {
    id: 'DS-44',
    requirement: 'joining a tournament sends only the hash of its code and the browser’s random id for a signed time; nothing is stored',
    source: 'datenschutz.html §5 ("Er schickt dafür einen Hashwert des Turniercodes und seine Kennung … Ich speichere von alldem nichts")',
    expected: { [ALL]: 'room, id; time and signature back; named' },
    check: async () => {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const secret = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
      const fetched = globalThis.fetch;
      let sent: Record<string, unknown> = {};
      let back: Record<string, unknown> = {};
      globalThis.fetch = async (path, init) => {
        sent = JSON.parse(String(init?.body));
        // nothing but the key in its environment: no database to store anything in
        const answer = await signReceipt({ env: { ROOM_RECEIPT_KEY: btoa(String.fromCharCode(...secret)) }, request: new Request(new URL(String(path), 'https://solartournament.games'), init) });
        back = await answer.clone().json();
        return answer;
      };
      try {
        await new Receipts('abcdefgh', (await newIdentity()).id, toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))).ask();
      } finally {
        globalThis.fetch = fetched;
      }
      if (sent.room !== (await roomHash('abcdefgh'))) return 'the code itself';
      return `${Object.keys(sent).join(', ')}; ${Object.keys(back).join() === 't,s' ? 'time and signature' : 'more'} back; ${named('Hashwert des Turniercodes und seine Kennung', 'Ich speichere von alldem nichts')}`;
    },
  },
];
