import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createEvent, subscribe } from 'trystero';
import { vi } from 'vitest';
import { onRequestGet as admin, validAccess } from '../../functions/admin';
import { onRequestPost as receipt } from '../../functions/receipt';
import { MONTHLY_BUDGET_GB, onRequestGet as turn } from '../../functions/turn';
import { headersFile, RELAY_SOURCES } from '../../tools/cloudflare/headers';
import { MAX_FILE_BYTES, siteProblems } from '../../tools/cloudflare/limits';
import { relayMessage, reportedRelays, subscriptionId, type Report } from '../../tools/relays/nostr';
import { TURN_REFRESH_MS, withRelays } from '../net/transport';
import { team } from '../test/access';
import { ROOT } from '../test/site';
import { appliedHeaders } from './pagesheaders';
import { ALL, type Truth } from './truth';

/** The stages as Cloudflare builds them: the branch of the build, and the address asked for. */
const STAGES: Record<string, [string | undefined, string]> = {
  'production: solartournament.games': ['stage_prod', 'https://solartournament.games/'],
  'production: solartournament.pages.dev': ['stage_prod', 'https://solartournament.pages.dev/'],
  'production: a deployment at <hash>.solartournament.pages.dev': ['stage_prod', 'https://0a1b2c3d.solartournament.pages.dev/radio'],
  'test stage: test.solartournament.games': ['stage_test', 'https://test.solartournament.games/'],
  'test stage: stage-test.solartournament.pages.dev': ['stage_test', 'https://stage-test.solartournament.pages.dev/handbook-de'],
  'a build that knows no branch: solartournament.games': [undefined, 'https://solartournament.games/'],
};
/** What a page of a stage is sent, as Cloudflare applies the stage's `_headers`, the policy's text named only. */
const stageHeaders = (variant: string) => {
  const [branch, url] = STAGES[variant];
  return appliedHeaders(headersFile(branch), url)
    .map(([name, value]) => `${name}: ${name === 'Content-Security-Policy' ? '<policy>' : value}`)
    .join('; ');
};
const SECURE = 'Content-Security-Policy: <policy>; X-Content-Type-Options: nosniff; Referrer-Policy: no-referrer';
const HIDDEN = `${SECURE}; X-Robots-Tag: noindex`;

/** Cloudflare's answer to generate-ice-servers, as its documentation shows it (generate-credentials, "Create credentials"). */
const DOCUMENTED_ICE = [
  { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:443'] },
  {
    urls: [
      'turn:turn.cloudflare.com:3478?transport=udp',
      'turn:turn.cloudflare.com:3478?transport=tcp',
      'turns:turn.cloudflare.com:5349?transport=tcp',
      'turn:turn.cloudflare.com:443?transport=udp',
      'turn:turn.cloudflare.com:80?transport=tcp',
      'turns:turn.cloudflare.com:443?transport=tcp',
    ],
    username: 'user',
    credential: 'secret',
  },
];
const TURN_ENV = { TURN_KEY_ID: '<TURN_KEY_ID>', TURN_KEY_API_TOKEN: '<TURN_KEY_API_TOKEN>', CLOUDFLARE_ACCOUNT_ID: '<account>', TURN_ANALYTICS_TOKEN: '<analytics>' };
const usageAnswer = (egressBytes: number | null) =>
  Response.json({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: egressBytes === null ? [] : [{ sum: { egressBytes } }] }] } } });

/**
 * Runs `task` with the network answered by `answer` (every request it gets is kept) and the clock
 * set two hours past the last such run, so what another check left kept in a function (a reading
 * of the month's traffic, an Access team's keys) is stale and fetched again.
 */
let clock = Date.UTC(2030, 0, 15);
async function offline<T>(answer: (url: string, init?: RequestInit) => Response | Promise<Response>, task: (requests: [string, RequestInit | undefined][]) => Promise<T>): Promise<T> {
  const requests: [string, RequestInit | undefined][] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    requests.push([String(url), init]);
    return answer(String(url), init);
  }) as typeof fetch;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime((clock += 7_200_000));
  try {
    return await task(requests);
  } finally {
    vi.useRealTimers();
    globalThis.fetch = real;
  }
}
/** /turn asked from the game's page, the analytics reporting `egressBytes` (null: no traffic group this month), Cloudflare answering with its documented servers. */
const askTurn = (egressBytes: number | null, analytics?: () => Response) =>
  offline(
    (url) => (url.includes('graphql') ? (analytics?.() ?? usageAnswer(egressBytes)) : Response.json({ iceServers: DOCUMENTED_ICE }, { status: 201 })),
    async (requests) => {
      const answer = await turn({ env: TURN_ENV, request: new Request('https://solartournament.games/turn', { headers: { 'sec-fetch-site': 'same-origin' } }) });
      return { answer, body: (await answer.json()) as { iceServers: typeof DOCUMENTED_ICE; off?: string }, requests, today: new Date().toISOString().slice(0, 10) };
    },
  );
const outcome = ({ body }: { body: { iceServers: unknown[]; off?: string } }) => (body.off ? `off: ${body.off}` : 'credentials');

/** A token of the team `angular`'s application, at the clock's now. */
const ACCESS = { ACCESS_TEAM: 'angular', ACCESS_AUD: 'app-aud' };
const claims = () => ({ iss: 'https://angular.cloudflareaccess.com', aud: ['app-aud'], exp: Math.floor(Date.now() / 1000) + 600 });

/** Whether /admin takes a token of the team's own key with the claims a variant names. */
async function claimsCheck(variant: string): Promise<string> {
  const own = await team('angular', `claims-${variant}`);
  const now = Math.floor(Date.now() / 1000);
  const good = { ...claims(), nbf: now - 60 };
  const { nbf: _, ...withoutNbf } = good;
  const tokens: Record<string, () => Promise<string>> = {
    valid: () => own.sign(good),
    'without nbf': () => own.sign(withoutNbf),
    'alg HS256': () => own.sign(good, undefined, 'HS256'),
    'iss of another team': () => own.sign({ ...good, iss: 'https://evil.cloudflareaccess.com' }),
    'aud without the tag': () => own.sign({ ...good, aud: ['other'] }),
    'exp passed': () => own.sign({ ...good, exp: now - 1 }),
    'nbf in the future': () => own.sign({ ...good, nbf: now + 60 }),
    'signed by another key': async () => (await team('angular', `claims-${variant}`)).sign(good),
  };
  return (await validAccess(await tokens[variant](), 'angular', 'app-aud', now, own.certs)) ? 'accepted' : 'refused';
}

export const TRUTHS: Truth[] = [
  {
    id: 'CF-01',
    requirement: 'every page of every stage keeps the security headers; every stage but production and every raw Pages address adds noindex, once',
    source:
      "Pages headers: \"An incoming request which matches multiple rules' URL patterns will inherit all rules' headers\"; \"If a header is applied twice in the _headers file, the values are joined with a comma separator\"; example 'https://:project.pages.dev/* X-Robots-Tag: noindex'. Two rules of one pattern: UNBELEGT (observed: the later one took the earlier one's place on test.solartournament.games)",
    expected: {
      'production: solartournament.games': SECURE,
      'production: solartournament.pages.dev': HIDDEN,
      'production: a deployment at <hash>.solartournament.pages.dev': HIDDEN,
      'test stage: test.solartournament.games': HIDDEN,
      'test stage: stage-test.solartournament.pages.dev': HIDDEN,
      'a build that knows no branch: solartournament.games': SECURE,
    },
    check: stageHeaders,
  },
  {
    id: 'CF-02',
    requirement: 'a _headers file of at most 100 rules, each line at most 2,000 characters with its indent',
    source: 'Pages limits, "Headers": "A _headers file can have a maximum of 100 header rules." "Each header line in a _headers file can have a maximum of 2,000 characters."',
    expected: {
      production: '3 of at most 100 rules, every line within 2,000 characters',
      'test stage': '1 of at most 100 rules, every line within 2,000 characters',
      'a line of 2,001 characters': 'refused',
    },
    check: (variant) => {
      try {
        // the indent of two and "X-Long: " make 2,001 characters
        const file = variant === 'a line of 2,001 characters' ? headersFile('stage_prod', [`X-Long: ${'a'.repeat(1991)}`]) : headersFile(variant === 'production' ? 'stage_prod' : 'stage_test');
        const rules = file.split('\n').filter((line) => line && !line.startsWith(' ')).length;
        return `${rules} of at most 100 rules, ${file.split('\n').every((line) => line.length <= 2000) ? 'every line within 2,000 characters' : 'a line too long'}`;
      } catch {
        return 'refused';
      }
    },
  },
  {
    id: 'CF-03',
    requirement: "a Function's answer carries its own X-Content-Type-Options: nosniff",
    source: 'Pages headers: "Custom headers defined in the _headers file are not applied to responses generated by Pages Functions"',
    expected: { '/turn: a foreign site': 'nosniff', '/turn: not set up': 'nosniff', '/turn: credentials': 'nosniff', '/admin: not found': 'nosniff', '/receipt: a foreign site': 'nosniff' },
    check: async (variant) => {
      const answer = await {
        '/turn: a foreign site': () => turn({ env: TURN_ENV, request: new Request('https://solartournament.pages.dev/turn') }),
        '/turn: not set up': () => turn({ env: {}, request: new Request('https://solartournament.games/turn') }),
        '/turn: credentials': async () => (await askTurn(0)).answer,
        '/receipt: a foreign site': () => receipt({ env: {}, request: new Request('https://solartournament.pages.dev/receipt', { method: 'POST' }) }),
        '/admin: not found': () => admin({ env: {}, request: new Request('https://solartournament.games/admin') }),
      }[variant]!();
      return answer.headers.get('x-content-type-options') ?? 'missing';
    },
  },
  {
    id: 'CF-04',
    requirement: 'Pages writes _routes.json itself, so static files never invoke a Function',
    source:
      'Pages Functions routing: "This file will be automatically generated if a functions directory is detected in your project when you publish your project with Pages CI or Wrangler."; Functions pricing: "requests to static assets are free and unlimited"',
    expected: { [ALL]: 'no _routes.json of our own; Functions /admin, /push, /receipt, /turn' },
    check: () => {
      const functions = readdirSync(resolve(ROOT, 'functions')).filter((file) => file.endsWith('.ts')).map((file) => `/${file.replace(/\.ts$/, '')}`);
      return `${existsSync(resolve(ROOT, 'public/_routes.json')) ? 'a _routes.json of our own' : 'no _routes.json of our own'}; Functions ${functions.sort().join(', ')}`;
    },
  },
  {
    id: 'CF-05',
    requirement: 'TURN credentials by POST to generate-ice-servers with the key id, the bearer token and a ttl',
    source:
      'Realtime TURN, generate-credentials, "Create credentials": curl https://rtc.live.cloudflare.com/v1/turn/keys/$TURN_KEY_ID/credentials/generate-ice-servers --header "Authorization: Bearer $TURN_KEY_API_TOKEN" --header "Content-Type: application/json" --data \'{"ttl": 86400}\'; "The 201 (Created) response"',
    expected: { [ALL]: 'POST https://rtc.live.cloudflare.com/v1/turn/keys/<TURN_KEY_ID>/credentials/generate-ice-servers; Bearer <TURN_KEY_API_TOKEN>; application/json; ttl; 201 taken' },
    check: async () => {
      const { requests, body } = await askTurn(0);
      const [url, init] = requests.find(([to]) => to.startsWith('https://rtc.live'))!;
      const headers = init?.headers as Record<string, string>;
      const sent = JSON.parse(String(init?.body)) as { ttl?: unknown };
      return `${init?.method} ${url}; ${headers.authorization}; ${headers['content-type']}; ${typeof sent.ttl === 'number' ? 'ttl' : 'no ttl'}; ${body.iceServers.length ? '201 taken' : '201 refused'}`;
    },
  },
  {
    id: 'CF-06',
    requirement: 'credentials hold at most 48 hours, renewed in the session before they expire',
    source:
      'Realtime TURN FAQ: "You can set a expiration time for a credential up to 48 hours in the future"; generate-credentials: "credentials can be refreshed during a WebRTC session using the RTCPeerConnection setConfiguration() API"',
    expected: { [ALL]: 'ttl 21600 s, within 172800 s; renewed after 10800 s' },
    check: async () => {
      const { requests } = await askTurn(0);
      const { ttl } = JSON.parse(String(requests.find(([to]) => to.startsWith('https://rtc.live'))![1]?.body)) as { ttl: number };
      return `ttl ${ttl} s, ${ttl <= 48 * 3600 ? 'within' : 'beyond'} 172800 s; renewed after ${TURN_REFRESH_MS / 1000} s`;
    },
  },
  {
    id: 'CF-07',
    requirement: "the servers Cloudflare names reach the browser as it names them, its STUN server once",
    source:
      'Realtime TURN, generate-credentials: the answer lists stun 3478 and 443, turn 3478 udp and tcp, turns 5349, turn 443 udp, turn 80 tcp, turns 443 tcp; realtime/turn "Service address and ports" (no port the browser must be kept from)',
    expected: { "/turn: Cloudflare's answer": 'handed on unchanged', 'the browser: stun:stun.cloudflare.com:3478': 'once' },
    check: async (variant) => {
      const { body } = await askTurn(0);
      if (variant === "/turn: Cloudflare's answer") return JSON.stringify(body.iceServers) === JSON.stringify(DOCUMENTED_ICE) ? 'handed on unchanged' : 'changed';
      const count = withRelays(body.iceServers).flatMap((server) => server.urls).filter((url) => url === 'stun:stun.cloudflare.com:3478').length;
      return count === 1 ? 'once' : `${count} times`;
    },
  },
  {
    id: 'CF-08',
    requirement: 'credentials only for a signed-in user, else anyone can use the TURN key',
    source:
      'Realtime TURN, generate-credentials, Worker example: "Check that the request comes from a signed-in user before issuing credentials. Otherwise anyone can use your TURN key." (advice, not a MUST)',
    expected: { [ALL]: 'external' },
    external:
      "the game has no sign-in; /turn answers only on the game's domains and to its own pages (Sec-Fetch-Site), and the zone's rate limit (five answers per ten seconds an IP, functions/turn.ts) is a rule in Cloudflare's dashboard that no code can read (UNBELEGT), seen from outside only when Johannes runs `npm run verify:limits` by hand; the monthly budget caps the cost",
  },
  {
    id: 'CF-09',
    requirement: 'TURN traffic within the free 1,000 GB a month: nothing handed out from the budget on',
    source:
      'Realtime pricing: "The first 1,000 GB each month is free. SFU and TURN share this allowance"; TURN FAQ: traffic "following successful authentication"',
    expected: { budget: '500 GB, half of the 1,000 GB free', '499.9 GB sent this month': 'credentials', '500 GB sent this month': 'off: monthly budget spent' },
    check: async (variant) => {
      if (variant === 'budget') return `${MONTHLY_BUDGET_GB} GB, ${MONTHLY_BUDGET_GB * 2 === 1000 ? 'half of' : 'not half of'} the 1,000 GB free`;
      return outcome(await askTurn(variant.startsWith('499.9') ? 499.9e9 : 500e9));
    },
  },
  {
    id: 'CF-10',
    requirement: "the month the free allowance counts: the calendar month or the account's billing cycle",
    source: 'Realtime pricing: "each month" (UNBELEGT: neither the pricing page nor the TURN FAQ says which month)',
    expected: { [ALL]: 'external' },
    external: 'the function reads the UTC calendar month; whether Cloudflare counts the same month is UNBELEGT and shows only on an invoice, and half the allowance as the budget covers a month that is not aligned',
  },
  {
    id: 'CF-11',
    requirement: "the month's TURN traffic read from the GraphQL analytics: egressBytes of callsTurnUsageAdaptiveGroups between two dates for one account; what cannot be read counts as spent",
    source:
      'Realtime TURN analytics: endpoint https://api.cloudflare.com/client/v4/graphql, "egressBytes: Total bytes sent from TURN servers to clients", filter { date_geq, date_leq }; GraphQL limits: "An account-scoped query can include only 1 account"',
    expected: {
      'the query': 'callsTurnUsageAdaptiveGroups sum egressBytes; one account; date_geq the 1st of the UTC month, date_leq today',
      'no traffic group this month': 'credentials',
      'an errors entry': 'off: budget unreadable',
      'analytics unreachable': 'off: budget unreadable',
    },
    check: async (variant) => {
      if (variant === 'no traffic group this month') return outcome(await askTurn(null));
      if (variant === 'an errors entry') return outcome(await askTurn(0, () => Response.json({ errors: [{ message: 'no' }], data: null })));
      if (variant === 'analytics unreachable') return outcome(await askTurn(0, () => new Response('down', { status: 503 })));
      const { requests, today } = await askTurn(0);
      const { query, variables } = JSON.parse(String(requests.find(([to]) => to.includes('graphql'))![1]?.body)) as { query: string; variables: { from: string; to: string } };
      return [
        /callsTurnUsageAdaptiveGroups\(filter: \{ date_geq: \$from, date_leq: \$to \}.*sum \{ egressBytes \}/.test(query) ? 'callsTurnUsageAdaptiveGroups sum egressBytes' : 'another query',
        /accounts\(filter: \{ accountTag: \$account \}\)/.test(query) ? 'one account' : 'accounts unfiltered',
        `date_geq ${variables.from === `${today.slice(0, 8)}01` ? 'the 1st of the UTC month' : variables.from}, date_leq ${variables.to === today ? 'today' : variables.to}`,
      ].join('; ');
    },
  },
  {
    id: 'CF-12',
    requirement: 'at most 300 GraphQL queries in five minutes: one reading kept per instance for five minutes',
    source: 'GraphQL Analytics limits: "The default quota is 300 GraphQL queries over 5-minute window"; TURN FAQ: "TURN usage shows up in analytics in 30 seconds."',
    expected: { [ALL]: 'requests at 0 s, 299 s and 301 s ask the analytics 2 times' },
    check: () =>
      offline(
        (url) => (url.includes('graphql') ? usageAnswer(0) : Response.json({ iceServers: DOCUMENTED_ICE })),
        async (requests) => {
          const start = Date.now();
          for (const second of [0, 299, 301]) {
            vi.setSystemTime(start + second * 1000);
            await turn({ env: TURN_ENV, request: new Request('https://solartournament.games/turn') });
          }
          return `requests at 0 s, 299 s and 301 s ask the analytics ${requests.filter(([url]) => url.includes('graphql')).length} times`;
        },
      ),
  },
  {
    id: 'CF-13',
    requirement: 'a GraphQL node limits the time range one query may ask for',
    source:
      'GraphQL Analytics limits, "Node limits and availability": "the maximum time period (in seconds) that can be requested in one query"; no figure for callsTurnUsageAdaptiveGroups (UNBELEGT)',
    expected: { [ALL]: 'external' },
    external:
      "the node's range on this account's plan is in Cloudflare's schema, not its documentation (UNBELEGT); a month's range too long for it would read as unreadable and switch the relay off late in a month; checked by a query near a month's end",
  },
  {
    id: 'CF-14',
    requirement: 'the Access token taken from the Cf-Access-Jwt-Assertion header, not the cookie',
    source: 'Cloudflare Access, Validate JWTs: "We recommend validating the Cf-Access-Jwt-Assertion header instead of the CF_Authorization cookie"',
    expected: { 'token in the Cf-Access-Jwt-Assertion header': '200', 'token only in the CF_Authorization cookie': '404' },
    check: async (variant) => {
      const { certs, sign } = await team('angular', 'header-key');
      return offline(
        (url) => (url.includes('cloudflareaccess') ? certs(url) : usageAnswer(0)),
        async () => {
          const token = await sign(claims());
          const headers: Record<string, string> = variant.includes('header') ? { 'cf-access-jwt-assertion': token } : { cookie: `CF_Authorization=${token}` };
          return String((await admin({ env: ACCESS, request: new Request('https://solartournament.games/admin', { headers }) })).status);
        },
      );
    },
  },
  {
    id: 'CF-15',
    requirement: "an Access token taken only signed RS256 by the team's key, issued by the team, for the application, not expired and already valid",
    source:
      'Cloudflare Access, Validate JWTs: "Select the RS256 algorithm"; "confirm that iss matches your expected team domain ... Do not trust a domain solely because it appears in the token"; "confirm that aud contains your application\'s AUD tag, exp is in the future, and nbf is not in the future"',
    expected: {
      valid: 'accepted',
      'without nbf': 'accepted',
      'alg HS256': 'refused',
      'iss of another team': 'refused',
      'aud without the tag': 'refused',
      'exp passed': 'refused',
      'nbf in the future': 'refused',
      'signed by another key': 'refused',
    },
    check: (variant) => offline(() => new Response(null, { status: 404 }), () => claimsCheck(variant)),
  },
  {
    id: 'CF-16',
    requirement: "Access rotates its signing key; a key rotated in is fetched, never hard-coded",
    source: 'Cloudflare Access, Validate JWTs: "By default, Access rotates the signing key every 6 weeks ... Previous keys remain valid for 7 days after rotation"',
    expected: { [ALL]: 'a token of the key rotated in accepted, the keys fetched again' },
    check: () =>
      offline(
        () => new Response(null, { status: 404 }),
        async () => {
          const first = await team('rotating', 'old');
          const now = () => Math.floor(Date.now() / 1000);
          const token = { iss: 'https://rotating.cloudflareaccess.com', aud: ['app-aud'], exp: now() + 3600 };
          await validAccess(await first.sign(token), 'rotating', 'app-aud', now(), first.certs);
          const rotated = await team('rotating', 'new');
          let fetched = 0;
          const both = async () => (fetched++, Response.json({ keys: [first.jwk, rotated.jwk] }));
          vi.setSystemTime(Date.now() + 61_000);
          const accepted = await validAccess(await rotated.sign(token), 'rotating', 'app-aud', now(), both);
          return `a token of the key rotated in ${accepted ? 'accepted' : 'refused'}, the keys ${fetched ? 'fetched again' : 'not fetched'}`;
        },
      ),
  },
  {
    id: 'CF-17',
    requirement: 'a Pages wrangler.toml names name, pages_build_output_dir and compatibility_date; no secret in [vars]',
    source:
      'Pages Functions, Wrangler configuration: "name ... required", "pages_build_output_dir ... required", "compatibility_date ... required"; Pages Functions bindings: "Do not use vars to store sensitive information"',
    expected: { [ALL]: 'name, pages_build_output_dir, compatibility_date set; [vars] holds no secret' },
    check: () => {
      const toml = readFileSync(resolve(ROOT, 'wrangler.toml'), 'utf8');
      const top = toml.split(/^\[/m)[0];
      const set = ['name', 'pages_build_output_dir', 'compatibility_date'].filter((key) => new RegExp(`^${key} = "[^"]+"`, 'm').test(top));
      const vars = (/^\[vars\]\n([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(toml)?.[1] ?? '').split('\n').filter((line) => /^\w+ =/.test(line)).map((line) => line.split(' ')[0]);
      const secrets = vars.filter((name) => /TOKEN|PRIVATE|SECRET|PASSWORD/.test(name));
      return `${set.join(', ')} set; [vars] holds ${secrets.length ? secrets.join(', ') : 'no secret'}`;
    },
  },
  {
    id: 'CF-18',
    requirement: 'at most 500 builds a month, each within 20 minutes',
    source: 'Pages limits, "Builds": "Builds per month | 500"; "Builds time out after 20 minutes."',
    expected: { [ALL]: 'external' },
    external:
      "the workflow CI moves both stages for every commit it passes (two builds a commit, .github/workflows/ci.yml); the month's count is Cloudflare's, read in its dashboard (some 116 builds from 2026-11-08 to 2026-12-08)",
  },
  {
    id: 'CF-19',
    requirement: 'a site of at most 20,000 files, each at most 25 MiB; the build refuses one Pages would not take',
    source:
      'Pages limits, "Files": "Cloudflare Pages sites can contain up to 20,000 files on the Free plan"; "The maximum file size for a single Cloudflare Pages site asset is 25 MiB."',
    expected: { 'a file of 25 MiB': 'taken', 'a file of 25 MiB and a byte': 'refused', '20,000 files': 'taken', '20,001 files': 'refused' },
    check: (variant) => {
      const files = {
        'a file of 25 MiB': [{ path: 'voice.mp3', size: MAX_FILE_BYTES }],
        'a file of 25 MiB and a byte': [{ path: 'voice.mp3', size: MAX_FILE_BYTES + 1 }],
        '20,000 files': Array.from({ length: 20_000 }, (_, i) => ({ path: `${i}`, size: 1 })),
        '20,001 files': Array.from({ length: 20_001 }, (_, i) => ({ path: `${i}`, size: 1 })),
      }[variant]!;
      return siteProblems(files).length ? 'refused' : 'taken';
    },
  },
  {
    id: 'CF-20',
    requirement: "every relay a browser may connect to stands in the policy's connect-src, on every stage",
    source: "UNBELEGT: no external source; the game's own rule (vite.config.ts, CLAUDE.md), so the policy never cuts the online tournament",
    expected: { 'production: solartournament.games': 'every relay allowed', 'test stage: test.solartournament.games': 'every relay allowed' },
    check: (variant) => {
      const policy = appliedHeaders(headersFile(STAGES[variant][0]), STAGES[variant][1]).find(([name]) => name === 'Content-Security-Policy')?.[1];
      if (!policy) return 'no policy';
      const allowed = new Set(/connect-src ([^;]*)/.exec(policy)![1].split(' '));
      const missing = RELAY_SOURCES.filter((relay) => !allowed.has(relay));
      return missing.length ? `missing ${missing.join(' ')}` : 'every relay allowed';
    },
  },
  {
    id: 'NOSTR-01',
    requirement: "a subscription's id is a non-empty string of at most 64 characters",
    source: 'NIP-01: "<subscription_id> is an arbitrary, non-empty string of max length 64 chars"',
    expected: { [ALL]: 'REQ with an id of 1 to 64 characters' },
    check: () => {
      const [type, id] = JSON.parse(subscribe(subscriptionId(), 'topic')) as [string, string];
      return `${type} with an id of ${id.length >= 1 && id.length <= 64 ? '1 to 64' : id.length} characters`;
    },
  },
  {
    id: 'NOSTR-02',
    requirement: 'a refused subscription (CLOSED) fails the probe; a NOTICE, of no rule, does not',
    source: 'NIP-01: "CLOSED messages MUST be sent in response to a REQ when the relay refuses to fulfill it"; "This NIP defines no rules for how NOTICE messages should be sent or treated."',
    expected: { CLOSED: 'refused', NOTICE: 'aside', AUTH: 'aside', EOSE: 'answer' },
    check: (variant) => relayMessage([variant, 'sub', 'text']),
  },
  {
    id: 'NOSTR-03',
    requirement: 'the write probe publishes ephemeral events, which relays do not store',
    source: 'NIP-01: "for kind n such that 20000 <= n < 30000, events are ephemeral"',
    expected: { [ALL]: 'ephemeral kind' },
    check: async () => {
      const { kind } = (JSON.parse(await createEvent('solartournament-relay-check', '{}')) as [string, { kind: number }])[1];
      return kind >= 20000 && kind < 30000 ? 'ephemeral kind' : `kind ${kind}`;
    },
  },
  {
    id: 'NOSTR-04',
    requirement: "a monitor's report names its relay by the d tag, normalized; R tags name requirements, a false one with a ! before it",
    source:
      'NIP-66: "The only required tag is the d tag, which MUST be set to the relay\'s normalized URL"; "rtt-open - The relay\'s open round-trip time in milliseconds"; "R - Keys corresponding to requirements ... including auth, writes, pow, and payment. False values should be specified using a ! prefix"',
    expected: {
      'd wss://Relay.Example.com/': 'wss://relay.example.com',
      'd with a path': 'not taken',
      'R auth': 'not taken',
      'R !auth': 'wss://relay.example.com',
      'without rtt-open': 'not taken',
    },
    check: (variant) => {
      const tags: Record<string, string[][]> = {
        'd wss://Relay.Example.com/': [['d', 'wss://Relay.Example.com/'], ['rtt-open', '80']],
        'd with a path': [['d', 'wss://relay.example.com/nostr'], ['rtt-open', '80']],
        'R auth': [['d', 'wss://relay.example.com'], ['rtt-open', '80'], ['R', 'auth']],
        'R !auth': [['d', 'wss://relay.example.com'], ['rtt-open', '80'], ['R', '!auth']],
        'without rtt-open': [['d', 'wss://relay.example.com']],
      };
      const reports: Report[] = ['monitor-a', 'monitor-b'].map((pubkey) => ({ pubkey, tags: tags[variant] }));
      return reportedRelays(reports)[0] ?? 'not taken';
    },
  },
  {
    id: 'NOSTR-05',
    requirement: 'no single monitor trusted: a relay taken from the directory only when two monitors report it',
    source: 'NIP-66: "Clients MUST NOT require 30166 events to function."; "Clients SHOULD NOT trust a single source."',
    expected: { 'one monitor': 'not taken', 'two monitors': 'taken' },
    check: (variant) => {
      const monitors = variant === 'one monitor' ? ['monitor-a'] : ['monitor-a', 'monitor-b'];
      return reportedRelays(monitors.map((pubkey) => ({ pubkey, tags: [['d', 'wss://relay.example.com'], ['rtt-open', '80']] }))).length ? 'taken' : 'not taken';
    },
  },
];
