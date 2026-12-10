import { describe, expect, it, vi } from 'vitest';
import { onRequestGet, page, validAccess } from '../../functions/admin';
import { part, team } from '../test/access';
import { handle } from '../../functions/push';
import { pushStore, sqliteD1, subscription, TEST_KEY } from '../test/push';

const NOW = 1_800_000_000;
const good = { iss: 'https://haushoppe.cloudflareaccess.com', aud: ['app-aud'], exp: NOW + 600 };

describe('the admin page', () => {
  it('lets in only a valid Access token of its team and application', async () => {
    const { certs, sign } = await team();
    expect(await validAccess(await sign(good), 'haushoppe', 'app-aud', NOW, certs)).toBe(true);
    expect(await validAccess(await sign({ ...good, aud: ['other'] }), 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    expect(await validAccess(await sign({ ...good, exp: NOW - 1 }), 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    expect(await validAccess(await sign({ ...good, iss: 'https://evil.cloudflareaccess.com' }), 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    expect(await validAccess(await sign(good, 'unknown'), 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    const token = await sign(good);
    const [head, , signature] = token.split('.');
    expect(await validAccess(`${head}.${part({ ...good, aud: ['app-aud'], exp: NOW + 99999 })}.${signature}`, 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    expect(await validAccess(null, 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    expect(await validAccess('a.b', 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    // a token not valid yet, or with a malformed nbf, is no key either
    expect(await validAccess(await sign({ ...good, nbf: NOW + 60 }), 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    expect(await validAccess(await sign({ ...good, nbf: 'now' }), 'haushoppe', 'app-aud', NOW, certs)).toBe(false);
    expect(await validAccess(await sign({ ...good, nbf: NOW - 60 }), 'haushoppe', 'app-aud', NOW, certs)).toBe(true);
  });

  it('fetches the keys again for a key Access just rotated in, at most once a minute', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(NOW * 1000);
      const { certs, sign } = await team();
      expect(await validAccess(await sign(good), 'haushoppe', 'app-aud', NOW, certs)).toBe(true);
      // Access rotates: its new key signs, and the old list kept knows it not
      const rotated = await team();
      let fetched = 0;
      const counted = async (url: string) => (fetched++, rotated.certs(url));
      const fresh = await rotated.sign(good, 'k2');
      const served = async (url: string) => (fetched++, Response.json({ keys: [{ ...((await (await rotated.certs(url)).json()) as { keys: JsonWebKey[] }).keys[0], kid: 'k2' }] }));
      expect(await validAccess(fresh, 'haushoppe', 'app-aud', NOW, counted)).toBe(false);
      expect(fetched).toBe(0);
      vi.setSystemTime(NOW * 1000 + 61_000);
      expect(await validAccess(fresh, 'haushoppe', 'app-aud', NOW, served)).toBe(true);
      expect(fetched).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('is not found without Access set up or without a token', async () => {
    const request = new Request('https://solartournament.games/admin');
    expect((await onRequestGet({ env: {}, request })).status).toBe(404);
    expect((await onRequestGet({ env: { ACCESS_TEAM: 'haushoppe', ACCESS_AUD: 'app-aud' }, request })).status).toBe(404);
  });

  it('shows the figures, and says what is not set up or unreadable', () => {
    const html = page({ site: 'solartournament.games', push: { subscribers: 1234, writes: 77, open: 2, heardToday: 9, lastPush: NOW - 300, pushes: 5000 }, turnGb: 12.5, now: NOW });
    expect(html).toContain('1.234');
    expect(html).toContain('77 of 50.000');
    expect(html).toContain('5 min ago');
    expect(html).toContain('12.50 GB of 500 GB');
    expect(html).toContain('<th>Site</th><td>solartournament.games</td>');
    const bare = page({ site: 'solartournament.games', push: null, turnGb: null, now: NOW });
    expect(bare).toContain('not set up');
    expect(bare).toContain('unreadable');
  });
  it('answers only on the game domains, with its own security headers', async () => {
    const { certs, sign } = await team();
    const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => certs(String(url)));
    // two hours on: the keys the tests before kept are stale and fetched anew from this team
    const later = NOW + 7200;
    vi.useFakeTimers();
    vi.setSystemTime(later * 1000);
    try {
      const env = { ACCESS_TEAM: 'haushoppe', ACCESS_AUD: 'app-aud' };
      const token = await sign({ ...good, exp: later + 600 });
      const headers = { 'cf-access-jwt-assertion': token };
      // the raw Pages address has no Access in front: not found, the token not even looked at
      const raw = await onRequestGet({ env, request: new Request('https://solartournament.pages.dev/admin', { headers }) });
      expect(raw.status).toBe(404);
      expect(fetched).not.toHaveBeenCalled();
      const answer = await onRequestGet({ env, request: new Request('https://solartournament.games/admin', { headers }) });
      expect(answer.status).toBe(200);
      expect(answer.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
      expect(answer.headers.get('x-content-type-options')).toBe('nosniff');
      expect(answer.headers.get('referrer-policy')).toBe('no-referrer');
    } finally {
      vi.useRealTimers();
      fetched.mockRestore();
    }
  });

  it("shows the push's figures of the site it is asked on: production's or the test stage's", async () => {
    const { certs, sign } = await team();
    const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => certs(String(url)));
    const later = NOW + 4 * 7200;
    vi.useFakeTimers();
    vi.setSystemTime(later * 1000);
    try {
      const d1 = sqliteD1();
      const production = pushStore(undefined, TEST_KEY, d1);
      const test = pushStore('test.solartournament.games', TEST_KEY, d1);
      await handle(production.store, { subscribe: subscription(1), locale: 'en' }, later);
      for (const n of [2, 3, 4]) await handle(test.store, { subscribe: subscription(n), locale: 'en' }, later);
      const env = { ACCESS_TEAM: 'haushoppe', ACCESS_AUD: 'app-aud', PUSH_DB: d1.db };
      const headers = { 'cf-access-jwt-assertion': await sign({ ...good, exp: later + 600 }) };
      const shown = async (host: string) => (await onRequestGet({ env, request: new Request(`https://${host}/admin`, { headers }) })).text();
      const onTest = await shown('test.solartournament.games');
      expect(onTest).toContain('<th>Site</th><td>test.solartournament.games</td>');
      expect(onTest).toContain('<th>Push subscribers</th><td>3</td>');
      expect(await shown('solartournament.games')).toContain('<th>Push subscribers</th><td>1</td>');
    } finally {
      vi.useRealTimers();
      fetched.mockRestore();
    }
  });
});
