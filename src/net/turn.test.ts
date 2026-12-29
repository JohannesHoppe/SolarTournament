import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { monthlyGb, MONTHLY_BUDGET_GB, onRequestGet, USAGE_MEMORY_MS } from '../../functions/turn';

const env = { TURN_KEY_ID: 'key', TURN_KEY_API_TOKEN: 'token', CLOUDFLARE_ACCOUNT_ID: 'account', TURN_ANALYTICS_TOKEN: 'analytics' };
const request = (host = 'solartournament.games', site: string | null = 'same-origin') => new Request(`https://${host}/turn`, { headers: site === null ? {} : { 'sec-fetch-site': site } });
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp'], username: 'u', credential: 'c' }];

/** The analytics' answer for a month whose relay sent `bytes` (no group at all for undefined, as for an account without traffic). */
const usage = (bytes?: number) => Response.json({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: bytes === undefined ? [] : [{ sum: { egressBytes: bytes } }] }] } }, errors: null });

/** Answers the analytics with `analytics` and the TURN service with `turn`, and keeps every request. */
function upstream(analytics: () => Response | Promise<Response>, turn: () => Response = () => Response.json({ iceServers: ICE })) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    calls.push({ url: String(url), init });
    return String(url).includes('/graphql') ? analytics() : turn();
  });
  return calls;
}

// the function keeps one reading of the month's traffic for USAGE_MEMORY_MS: each test starts past the last one's
let now = Date.UTC(2026, 11, 10, 12);
beforeEach(() => {
  now += 2 * USAGE_MEMORY_MS;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the TURN credentials of /turn (functions/turn.ts)', () => {
  it('names only a fixed reason when the analytics cannot be read: what they answered stays in the log', async () => {
    const secret = 'account 1234abcd has no access to zone internal-billing';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ errors: [{ message: secret }], data: null }), { status: 200 }));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const answer = await onRequestGet({ env, request: request() });
    const text = await answer.text();
    expect(JSON.parse(text)).toEqual({ iceServers: [], off: 'budget unreadable' });
    expect(text).not.toContain('1234abcd');
    expect(log.mock.calls.flat().join(' ')).toContain(secret);
  });

  it("answers only the game's own domains and pages, and a browser that names no site", async () => {
    const calls = upstream(() => usage(0));
    for (const refused of [request('solartournament.pages.dev'), request('evil.example'), request(undefined, 'cross-site'), request(undefined, 'same-site')]) {
      const answer = await onRequestGet({ env, request: refused });
      expect(answer.status).toBe(403);
      expect(await answer.json()).toEqual({ iceServers: [], off: 'foreign site' });
    }
    expect(calls).toEqual([]);
    // an older browser (Safari before 16.4) names no site and is answered
    expect((await (await onRequestGet({ env, request: request('test.solartournament.games', null) })).json()).iceServers).toEqual(ICE);
  });

  it('hands out nothing and asks nobody without the TURN key', async () => {
    const calls = upstream(() => usage(0));
    for (const without of [{}, { TURN_KEY_ID: 'key' }, { TURN_KEY_API_TOKEN: 'token' }]) expect(await (await onRequestGet({ env: without, request: request() })).json()).toEqual({ iceServers: [], off: 'not set up' });
    expect(calls).toEqual([]);
  });

  it('counts a month it cannot read as spent: no analytics token, no answer, a refusal, no account', async () => {
    const cases: [Partial<typeof env>, () => Response | Promise<Response>, string][] = [
      [{ TURN_ANALYTICS_TOKEN: undefined }, () => usage(0), 'no analytics token'],
      [{}, () => Promise.reject(new Error('offline')), 'analytics unreachable'],
      [{}, () => new Response('denied', { status: 403 }), 'analytics answered 403'],
      [{}, () => Response.json({ data: { viewer: { accounts: [] } } }), 'analytics: no account'],
    ];
    for (const [change, analytics, reason] of cases) {
      now += 2 * USAGE_MEMORY_MS;
      vi.setSystemTime(now);
      const calls = upstream(analytics);
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(await (await onRequestGet({ env: { ...env, ...change }, request: request() })).json()).toEqual({ iceServers: [], off: 'budget unreadable' });
      expect(log.mock.calls.at(-1)?.[0]).toBe(`turn: budget unreadable: ${reason}`);
      // the TURN service is never asked for a credential
      expect(calls.some(({ url }) => url.includes('rtc.live.cloudflare.com'))).toBe(false);
      vi.restoreAllMocks();
    }
  });

  it("hands out credentials for six hours below the month's budget, and none from the budget on", async () => {
    let bytes = (MONTHLY_BUDGET_GB - 0.001) * 1e9;
    const calls = upstream(() => usage(bytes));
    const answer = await onRequestGet({ env, request: request() });
    expect(answer.headers.get('x-content-type-options')).toBe('nosniff');
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.json()).toEqual({ iceServers: ICE });
    const [analytics, turn] = calls;
    // the month so far, in UTC, read with the analytics token
    expect(JSON.parse(String(analytics.init?.body)).variables).toEqual({ account: 'account', from: '2026-12-01', to: new Date(now).toISOString().slice(0, 10) });
    expect(new Headers(analytics.init?.headers).get('authorization')).toBe('Bearer analytics');
    expect(turn.url).toBe('https://rtc.live.cloudflare.com/v1/turn/keys/key/credentials/generate-ice-servers');
    expect(new Headers(turn.init?.headers).get('authorization')).toBe('Bearer token');
    expect(JSON.parse(String(turn.init?.body))).toEqual({ ttl: 21600 });
    now += 2 * USAGE_MEMORY_MS;
    vi.setSystemTime(now);
    bytes = MONTHLY_BUDGET_GB * 1e9;
    expect(await (await onRequestGet({ env, request: request() })).json()).toEqual({ iceServers: [], off: 'monthly budget spent' });
  });

  it('takes a month without any relay traffic for none spent', async () => {
    upstream(() => usage());
    expect(await monthlyGb(env)).toMatchObject({ gb: 0 });
  });

  it("reads the month's traffic once in USAGE_MEMORY_MS, however many credentials go out", async () => {
    const calls = upstream(() => usage(1e9));
    for (let i = 0; i < 5; i++) await onRequestGet({ env, request: request() });
    vi.setSystemTime(now + USAGE_MEMORY_MS - 1);
    await onRequestGet({ env, request: request() });
    expect(calls.filter(({ url }) => url.includes('/graphql'))).toHaveLength(1);
    vi.setSystemTime(now + USAGE_MEMORY_MS + 1);
    await onRequestGet({ env, request: request() });
    expect(calls.filter(({ url }) => url.includes('/graphql'))).toHaveLength(2);
  });

  it("names Cloudflare's refusal of a credential, never its status, to the public", async () => {
    upstream(
      () => usage(0),
      () => new Response('internal', { status: 500 }),
    );
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const text = await (await onRequestGet({ env, request: request() })).text();
    expect(JSON.parse(text)).toEqual({ iceServers: [], off: 'Cloudflare answered' });
    expect(text).not.toContain('500');
    expect(log.mock.calls.flat().join(' ')).toContain('status 500');
  });

  it('says that the TURN service gave no answer when it cannot be reached or answers without JSON', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const turn of [() => new Response('<html>'), () => { throw new Error('unreachable'); }]) {
      upstream(() => usage(0), turn);
      const answer = await onRequestGet({ env, request: request() });
      expect(await answer.json()).toEqual({ iceServers: [], off: 'no answer' });
    }
    expect(log.mock.calls.flat().join(' ')).toContain('unreachable');
  });
});
