import { describe, expect, it, vi } from 'vitest';
import {
  bodyText,
  checkSubscription,
  d1Store,
  DAILY_READS,
  DAILY_WRITES,
  handle,
  MAX_BODY,
  MAX_SUBSCRIPTIONS,
  migrate,
  onRequestGet,
  onRequestPost,
  refusalReason,
  refusedForGood,
  OPEN_HEARTBEAT,
  PUSH_GAP,
  sendAll,
  SEEN_EVERY,
  SNOOZE_MAX,
  SUBSCRIPTION_KEEP,
  SUBREQUESTS,
  TOURNAMENT_FORGET,
  TOURNAMENT_KEEP,
  vapidOf,
  PUSH_BATCH,
  SOURCE_GAP,
  sourceOf,
  type Target,
} from '../../functions/push';
import { freshKeys, fromBase64Url, toBase64Url } from './webpush';
import type { D1Like } from '../../functions/push';
import { pushText, snoozeUntil } from './pushtext';
import { keyChanged, notifiedOn, OFF_CURVE, POINT, pushStore, sqliteD1, subscription, TEST_KEY } from '../test/push';

const vapid = async () => ({ keys: await freshKeys(), subject: 'https://solartournament.games' });
const sum = (days: Map<string, { writes: number }>) => [...days.values()].reduce((a, b) => a + b.writes, 0);

describe('the notification when a public tournament opens', () => {
  it('takes only a well-formed subscription over https, on a push service the browsers use', async () => {
    expect(await checkSubscription(subscription(1))).toEqual(subscription(1));
    expect(await checkSubscription({ ...subscription(1), endpoint: 'http://fcm.googleapis.com/x' })).toBeNull();
    // only the browsers' push services: the function never posts to an address someone else names
    expect(await checkSubscription({ ...subscription(1), endpoint: 'https://push.example.net/x' })).toBeNull();
    expect(await checkSubscription({ ...subscription(1), endpoint: 'https://fcm.googleapis.com.example.net/x' })).toBeNull();
    expect(await checkSubscription({ ...subscription(1), endpoint: 'https://evilpush.services.mozilla.com.example/x' })).toBeNull();
    for (const endpoint of [
      'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://push.services.mozilla.com/wpush/abc',
      'https://updates-push.services.mozaws.net/push/x',
      'https://web.push.apple.com/x',
      'https://wns2-par02p.notify.windows.com/w/?token=x',
    ])
      expect((await checkSubscription({ ...subscription(1), endpoint }))?.endpoint).toBe(endpoint);
    expect(await checkSubscription({ ...subscription(1), keys: { p256dh: 'abc', auth: 'abc' } })).toBeNull();
    expect(await checkSubscription({ ...subscription(1), keys: { p256dh: POINT, auth: '!!' } })).toBeNull();
    expect(await checkSubscription('nonsense')).toBeNull();
  });

  it('refuses a key that is no point on P-256: nothing could be encrypted for it, and it would only hold a place', async () => {
    const { store, subs, days } = pushStore();
    expect(fromBase64Url(OFF_CURVE)).toHaveLength(65);
    expect(await checkSubscription({ ...subscription(1), keys: { ...subscription(1).keys, p256dh: OFF_CURVE } })).toBeNull();
    expect((await handle(store, { subscribe: { ...subscription(1), keys: { ...subscription(1).keys, p256dh: OFF_CURVE } }, locale: 'en' }, 0)).status).toBe(400);
    expect(subs().size).toBe(0);
    expect(days().size).toBe(0);
  });

  it('keeps and forgets a subscription, in the language the Host chose, with its site and key', async () => {
    const { store, subs, state } = pushStore();
    expect((await handle(store, { subscribe: subscription(1), locale: 'de' }, 1000)).status).toBe(200);
    expect(subs().get(subscription(1).endpoint)).toMatchObject({ locale: 'de', site: 'solartournament.games', vapid: TEST_KEY, created: 1000 });
    await handle(store, { subscribe: subscription(2), locale: 'xx' }, 1000);
    expect(subs().get(subscription(2).endpoint)?.locale).toBe('en');
    // a Host choosing again is no new subscriber
    await handle(store, { subscribe: subscription(2), locale: 'fr', from: 2 }, 1000);
    expect(state().get('subscribers')).toBe(2);
    await handle(store, { unsubscribe: subscription(1).endpoint }, 1000);
    await handle(store, { unsubscribe: subscription(9).endpoint }, 1000);
    expect(subs().has(subscription(1).endpoint)).toBe(false);
    expect(state().get('subscribers')).toBe(1);
  });

  it('deletes a subscription switched off whatever the day’s budgets', async () => {
    const { store, subs, spent } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 1000);
    await spent('1970-01-01', DAILY_WRITES, DAILY_READS);
    expect((await handle(store, { subscribe: subscription(2), locale: 'en' }, 1000)).status).toBe(503);
    expect((await handle(store, { unsubscribe: subscription(1).endpoint }, 1000)).status).toBe(200);
    expect(subs().size).toBe(0);
  });

  it('notifies of a new tournament, never again of one still open, and at most once every PUSH_GAP', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    expect((await handle(store, { open: 'kessler-s-revenge-k7m2pq' }, 1000)).send).toHaveLength(1);
    await handle(store, { open: 'alpha123' }, 1001);
    // the same tournament's heartbeats send nothing
    expect((await handle(store, { open: 'alpha123' }, 1120)).send).toBeUndefined();
    // another one within the gap neither: it waits
    expect((await handle(store, { open: 'beta4567' }, 1200)).send).toBeUndefined();
    expect((await handle(store, { open: 'beta4567' }, 1320)).send).toBeUndefined();
    // the gap's end: the next word of any open tournament announces the one that waited, once
    expect((await handle(store, { open: 'alpha123' }, 1000 + PUSH_GAP)).send).toHaveLength(1);
    expect((await handle(store, { open: 'beta4567' }, 1000 + PUSH_GAP + 60)).send).toBeUndefined();
    // after a gap with nothing waiting, a new one goes out at once
    expect((await handle(store, { open: 'gamma890' }, 1000 + 2 * PUSH_GAP)).send).toHaveLength(1);
    // one gone longer than TOURNAMENT_FORGET counts as new again
    expect((await handle(store, { open: 'alpha123' }, 1120 + TOURNAMENT_FORGET + 3 * PUSH_GAP)).send).toHaveLength(1);
  });

  it('never loses a tournament that opened within the gap: it is announced within the gap and a heartbeat', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    expect((await handle(store, { open: 'first-room' }, 1000)).send).toHaveLength(1);
    // a second opens a minute later; its own heartbeats carry it past the gap
    await handle(store, { open: 'second-room' }, 1060);
    let sent = 0;
    let at = 1060;
    for (; at < 1060 + PUSH_GAP + OPEN_HEARTBEAT; at += OPEN_HEARTBEAT) if ((await handle(store, { open: 'second-room' }, at)).send) sent++;
    expect(sent).toBe(1);
  });

  it('takes the gap in one statement: of two calls at once only one sends', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    const [a, b] = await Promise.all([handle(store, { open: 'room-one-aaaaaa' }, 1000, 'one'), handle(store, { open: 'room-two-bbbbbb' }, 1000, 'two')]);
    expect([a.send, b.send].filter(Boolean)).toHaveLength(1);
  });

  it('announces a tournament that lost the gap to another at the gap’s end', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    // the other call takes the gap between this one's look and its claim
    const beaten = { ...store, claim: async (now: number) => (await store.claim(now), false) };
    expect((await handle(beaten, { open: 'room-one-aaaaaa' }, 1000, 'one')).send).toBeUndefined();
    expect((await handle(store, { open: 'room-one-aaaaaa' }, 1000 + PUSH_GAP, 'one')).send).toHaveLength(1);
  });

  it('carries on a notification that stopped halfway while another tournament waits for the gap’s end', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    await handle(store, { open: 'room-one-aaaaaa' }, 1000, 'one');
    await store.started(1, { open: 1, at: 1000, after: 1 });
    expect((await handle(store, { open: 'room-two-bbbbbb' }, 1100, 'two')).body).toEqual({ ok: true, more: true });
  });

  it('refuses a room that is not a code and anything it does not know', async () => {
    const { store } = pushStore();
    expect((await handle(store, { open: 'a b; DROP' }, 0)).status).toBe(400);
    expect((await handle(store, { what: 1 }, 0)).status).toBe(400);
    expect((await handle(store, null, 0)).status).toBe(400);
    expect((await handle(store, { status: 7 }, 0)).status).toBe(400);
    expect((await handle(store, { unsubscribe: '' }, 0)).status).toBe(400);
  });

  it('keeps no room code, only its hash, and deletes it a day after it was heard on the next call of any kind', async () => {
    const { store, rooms } = pushStore();
    await handle(store, { open: 'secretroom1' }, 0);
    expect(rooms().some((row) => JSON.stringify(row).includes('secretroom1'))).toBe(false);
    expect(rooms()).toHaveLength(1);
    await handle(store, { status: subscription(1).endpoint }, TOURNAMENT_KEEP - 1);
    expect(rooms()).toHaveLength(1);
    await handle(store, { status: subscription(1).endpoint }, TOURNAMENT_KEEP + 1);
    expect(rooms()).toHaveLength(0);
  });

  it('writes nothing beyond the day’s budget, and starts again the next day', async () => {
    const { store, spent } = pushStore();
    await spent('1970-01-01', DAILY_WRITES - 1);
    expect((await handle(store, { open: 'alpha123' }, 1000)).status).toBe(503);
    expect((await handle(store, { open: 'alpha123' }, 24 * 60 * 60 + 1000)).status).toBe(200);
  });

  it('reads no more than a few rows a call once the day’s reads are spent', async () => {
    const { store, spent } = pushStore();
    await spent('1970-01-01', 0, DAILY_READS);
    expect((await handle(store, { open: 'alpha123' }, 1000)).status).toBe(503);
    expect((await handle(store, { more: 1 }, 1000)).body).toEqual({ ok: true, more: false });
  });

  it('counts what D1 counts, rows written and read, and nothing for a call that only looks up a row', async () => {
    const { store, days } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    const after = days().get('1970-01-01')!;
    // the subscription's row with its index rows, the count of subscribers, the counter's own row
    expect(after.writes).toBeGreaterThanOrEqual(5);
    await handle(store, { status: subscription(1).endpoint }, 0);
    expect(days().get('1970-01-01')).toEqual(after);
  });

  it('takes no subscription beyond MAX_SUBSCRIPTIONS, and reads no table whole to know it', async () => {
    const { store, subs, sql, queries, scans } = pushStore();
    await handle(store, { subscribe: subscription(0), locale: 'en' }, 0);
    sql.prepare("UPDATE state SET value = ? WHERE key = 'subscribers'").run(MAX_SUBSCRIPTIONS);
    const from = queries.length;
    expect((await handle(store, { subscribe: subscription(1), locale: 'en' }, 0)).status).toBe(503);
    expect(scans(from)).toEqual([]);
    // one already kept still changes its choice
    expect((await handle(store, { subscribe: subscription(0), locale: 'en', from: 3 }, 0)).status).toBe(200);
    expect(subs().get(subscription(0).endpoint)?.from_open).toBe(3);
  });

  it('writes nothing for an endpoint not subscribed', async () => {
    const { store, days, ready } = pushStore();
    await ready();
    expect((await handle(store, { snooze: subscription(9).endpoint, until: 100 }, 0)).status).toBe(404);
    expect((await handle(store, { unsubscribe: subscription(9).endpoint }, 0)).status).toBe(200);
    expect(days().size).toBe(0);
  });

  it('sends a notification to many subscribers over several calls, each going to the next of them once', async () => {
    const { store } = pushStore();
    const many = PUSH_BATCH * 2 + 3;
    for (let i = 0; i < many; i++) await handle(store, { subscribe: subscription(i), locale: 'en' }, 0);
    const first = await handle(store, { open: 'room-one-aaaaaa' }, 1000);
    expect(first.send).toHaveLength(PUSH_BATCH);
    expect(first.body).toEqual({ ok: true, more: true });
    // a heartbeat while it goes out says more are left
    expect((await handle(store, { open: 'room-one-aaaaaa' }, 1000 + OPEN_HEARTBEAT)).body).toEqual({ ok: true, more: true });
    const reached = new Set(first.send!.map((s) => s.endpoint));
    for (let call = 0; call < 5; call++) {
      const next = await handle(store, { more: 1 }, 1001 + call);
      for (const target of next.send ?? []) {
        expect(reached.has(target.endpoint)).toBe(false);
        reached.add(target.endpoint);
      }
      if (!(next.body as { more: boolean }).more) break;
    }
    expect(reached.size).toBe(many);
    expect((await handle(store, { more: 1 }, 1010)).send).toBeUndefined();
  });

  it('counts the tournaments of one source as one, and opens none beside another within SOURCE_GAP', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en', from: 2 }, 0);
    await handle(store, { subscribe: subscription(2), locale: 'en', from: 1 }, 0);
    expect((await handle(store, { open: 'room-one-aaaaaa' }, 1000, 'script')).send).toHaveLength(1);
    // the same source's made-up codes count nothing, and send nothing past the gap
    for (let i = 0; i < 5; i++) await handle(store, { open: `fake-room-${i}00000` }, 1100 + i, 'script');
    // its first tournament's heartbeat keeps it open
    await handle(store, { open: 'room-one-aaaaaa' }, 1000 + PUSH_GAP - 10, 'script');
    expect((await handle(store, { open: 'fake-room-900000' }, 1000 + PUSH_GAP, 'script')).send).toBeUndefined();
    // another source's tournament makes two open
    const other = await handle(store, { open: 'room-two-bbbbbb' }, 1000 + PUSH_GAP + 10, 'host');
    expect(other.open).toBe(2);
    expect(other.send).toHaveLength(2);
    expect((await handle(store, { open: 'fake-room-800000' }, 1000 + TOURNAMENT_FORGET + 2 * PUSH_GAP, 'script')).send).toBeUndefined();
    // past SOURCE_GAP since its last word the source opens a new one again
    expect((await handle(store, { open: 'room-three-cccc' }, 1000 + SOURCE_GAP + 2 * PUSH_GAP, 'script')).send).toHaveLength(1);
  });

  it('keeps a source as a keyed hash of its network that changes every day', async () => {
    const a = await sourceOf('203.0.113.7', 'secret', '2026-11-10');
    expect(a).toMatch(/^[0-9a-f]{24}$/);
    // keyed by a key derived from the secret, never by the secret (the VAPID private key) itself
    const plain = await crypto.subtle.importKey('raw', new TextEncoder().encode('secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const withSecret = new Uint8Array(await crypto.subtle.sign('HMAC', plain, new TextEncoder().encode('2026-11-10 203.0.113.7')));
    expect(a).not.toBe([...withSecret.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join(''));
    expect(await sourceOf('203.0.113.7', 'other', '2026-11-10')).not.toBe(a);
    expect(await sourceOf('203.0.113.7', 'secret', '2026-11-11')).not.toBe(a);
    expect(await sourceOf('203.0.113.8', 'secret', '2026-11-10')).not.toBe(a);
    // an IPv6 line by its first 64 bits, however it is written
    const six = await sourceOf('2001:db8:0:1::5', 'secret', '2026-11-10');
    expect(await sourceOf('2001:0db8:0000:0001:ffff:1:2:3', 'secret', '2026-11-10')).toBe(six);
    expect(await sourceOf('2001:db8:0:2::5', 'secret', '2026-11-10')).not.toBe(six);
    expect(await sourceOf(null, 'secret', '2026-11-10')).toBeNull();
  });

  it('sends each Host the notification in its language and forgets a subscription the push service says is gone', async () => {
    const { store, subs } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'de' }, 0);
    const [target] = await store.subscriptions(1, 0, -1, 10);
    const sent: string[] = [];
    await sendAll(store, [target], 1, await vapid(), 1000, async (url: string | URL | Request) => {
      sent.push(String(url));
      return new Response(null, { status: 410 });
    });
    expect(sent).toEqual([target.endpoint]);
    expect(subs().has(target.endpoint)).toBe(false);
    expect(pushText('de', 1).title).not.toBe(pushText('en', 1).title);
    expect(pushText('en', 3).title).toBe('3 public tournaments are open');
    expect(pushText('de', 2).title).toContain('2');
    expect(pushText('fr', 1).url).toBe('/fr#tournaments');
    expect(pushText('en', 1).url).toBe('/#tournaments');
  });

  it('forgets a subscription nothing can be encrypted for, or that the push service says is gone, and keeps every other refusal, logging its reason', async () => {
    const { store, subs } = pushStore();
    const keys = await freshKeys();
    const answers: Record<string, number> = { bad: 400, forbidden: 403, later: 429, broken: 500, token: 401, long: 413, fine: 201, missing: 404, gone: 410 };
    const target = (name: string, p256dh = toBase64Url(keys.publicKey)): Target => ({ endpoint: `https://fcm.googleapis.com/send/${name}`, keys: { p256dh, auth: toBase64Url(new Uint8Array(16).fill(7)) }, locale: 'en', id: 0 });
    const targets = [target('off-curve', OFF_CURVE), ...Object.keys(answers).map((name) => target(name))];
    for (const kept of targets) await store.subscribe(kept, 'en', 1, 0);
    const sent: string[] = [];
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await sendAll(store, targets, 1, await vapid(), 1000, async (url: string | URL | Request) => {
      sent.push(String(url));
      return new Response(JSON.stringify({ reason: 'BadJwtToken', endpoint: String(url) }), { status: answers[String(url).split('/').pop()!] });
    });
    expect(logged.mock.calls.flat().join('\n')).toContain('403 (BadJwtToken)');
    expect(logged.mock.calls.flat().join('\n')).not.toContain('fcm.googleapis.com');
    logged.mockRestore();
    // the key off the curve never reaches the push service
    expect(sent).not.toContain(target('off-curve').endpoint);
    // a 400 or 403 may be the function's own token or header, the same for every subscriber: kept
    expect([...subs().keys()].map((endpoint) => endpoint.split('/').pop()).sort()).toEqual(['bad', 'broken', 'fine', 'forbidden', 'later', 'long', 'token']);
    expect([404, 410].every(refusedForGood)).toBe(true);
    expect([200, 201, 400, 401, 403, 413, 429, 500, 503].some(refusedForGood)).toBe(false);
  });

  it('names a refusal’s reason without an address', () => {
    expect(refusalReason('{"reason":"BadJwtToken"}')).toBe('BadJwtToken');
    expect(refusalReason('{"code":410,"errno":106,"error":"Gone","message":"see https://push.example/x"}')).toBe('106 Gone see <address>');
    expect(refusalReason('plain text at https://push.example/abc')).toBe('plain text at <address>');
    expect(refusalReason('')).toBe('');
  });

  it('forgets no subscription when building the push fails for every one of them', async () => {
    const { store, subs } = pushStore();
    const keys = await freshKeys();
    const targets: Target[] = [1, 2, 3].map((n) => ({ endpoint: `https://fcm.googleapis.com/send/${n}`, keys: { p256dh: toBase64Url(keys.publicKey), auth: toBase64Url(new Uint8Array(16).fill(7)) }, locale: 'en', id: 0 }));
    for (const kept of targets) await store.subscribe(kept, 'en', 1, 0);
    // a VAPID key pair the signing cannot use: every push fails before it is sent
    const broken = { keys: { publicKey: new Uint8Array(65), privateKey: new Uint8Array(32) }, subject: 'https://solartournament.games' };
    let posts = 0;
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await sendAll(store, targets, 1, broken as unknown as Parameters<typeof sendAll>[3], 1000, async () => (posts++, new Response(null, { status: 201 })));
    logged.mockRestore();
    expect(posts).toBe(0);
    expect(subs().size).toBe(3);
  });

  it('keeps a new VAPID token before the first push, and reaches everyone past a push service that never answers', async () => {
    const { store } = pushStore();
    const targets: Target[] = [1, 2, 3].map((n) => ({ ...subscription(n), locale: 'en', id: n }));
    const kept: number[] = [];
    const sent: string[] = [];
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => AbortSignal.abort(new Error('no answer in time')));
    await sendAll(store, targets, 1, await vapid(), 1000, async (url: string | URL | Request, init?: RequestInit) => {
      kept.push((await store.tokens([new URL(String(url)).origin])).size);
      if (String(url) === targets[0].endpoint) return new Promise<Response>((_, reject) => reject(init!.signal!.reason));
      sent.push(String(url));
      return new Response(null, { status: 201 });
    });
    expect(kept).toEqual([1, 1, 1]);
    expect(sent.sort()).toEqual([targets[1].endpoint, targets[2].endpoint].sort());
    expect(logged.mock.calls.flat().join(' ')).toContain('no answer in time');
    vi.restoreAllMocks();
  });

  it('signs one VAPID token for a push service and uses it again across calls while it holds', async () => {
    const { store } = pushStore();
    const signer = await vapid();
    const targets: Target[] = [1, 2, 3].map((n) => ({ ...subscription(n), locale: 'en', id: n }));
    const tokens: string[] = [];
    const post = async (_url: string | URL | Request, init?: RequestInit) => {
      tokens.push(((init?.headers as Record<string, string>).Authorization.match(/t=([^,]+)/) ?? [])[1]);
      return new Response(null, { status: 201 });
    };
    await sendAll(store, targets, 1, signer, 1000, post);
    await sendAll(store, targets, 1, signer, 1000 + 3600, post);
    expect(new Set(tokens).size).toBe(1);
    // past half its life it is signed anew
    await sendAll(store, targets.slice(0, 1), 1, signer, 1000 + 7 * 3600, post);
    expect(new Set(tokens).size).toBe(2);
  });

  it('forgets a subscription made for another VAPID key, and tells its browser to subscribe anew', async () => {
    const { now } = await keyChanged();
    expect((await handle(now.store, { status: subscription(1).endpoint }, 10)).body).toEqual({ from: null, snoozed: 0 });
    await handle(now.store, { subscribe: subscription(2), locale: 'en' }, 10);
    const sent = await handle(now.store, { open: 'room-one-aaaaaa' }, 1000);
    expect(sent.send?.map((s) => [s.endpoint, !!s.stale])).toEqual([
      [subscription(1).endpoint, true],
      [subscription(2).endpoint, false],
    ]);
    const posted: string[] = [];
    await sendAll(now.store, sent.send!, 1, await vapid(), 1000, async (url: string | URL | Request) => (posted.push(String(url)), new Response(null, { status: 201 })));
    expect(posted).toEqual([subscription(2).endpoint]);
    expect([...now.subs().keys()]).toEqual([subscription(2).endpoint]);
    expect(now.state().get('subscribers')).toBe(1);
  });

  it('keeps each site apart: a tournament of the test stage notifies only its subscribers', async () => {
    expect(await notifiedOn('test stage')).toBe('its own subscribers only');
    expect(await notifiedOn('production')).toBe('its own subscribers only');
    const d1 = sqliteD1();
    const production = pushStore(undefined, TEST_KEY, d1);
    const test = pushStore('test.solartournament.games', TEST_KEY, d1);
    await handle(production.store, { subscribe: subscription(1), locale: 'en' }, 0);
    // each site's gap is its own; a site cannot see, pause or end another's subscription
    expect((await handle(test.store, { open: 'room-one-aaaaaa' }, 1000)).send).toBeUndefined();
    expect((await handle(production.store, { open: 'room-two-bbbbbb' }, 1010)).send?.map((s) => s.endpoint)).toEqual([subscription(1).endpoint]);
    expect((await handle(test.store, { status: subscription(1).endpoint }, 1010)).body).toEqual({ from: null, snoozed: 0 });
    await handle(test.store, { unsubscribe: subscription(1).endpoint }, 1010);
    expect(production.subs().has(subscription(1).endpoint)).toBe(true);
    expect((await production.store.stats('1970-01-01', 1010)).subscribers).toBe(1);
  });

  it('announces a tournament on production though its Host has another open on the test stage', async () => {
    const d1 = sqliteD1();
    const production = pushStore(undefined, TEST_KEY, d1).store;
    const stage = pushStore('stage_test', TEST_KEY, d1).store;
    await handle(production, { subscribe: subscription(1), locale: 'en' }, 0);
    await handle(stage, { open: 'room-one-aaaaaa' }, 1000, 'host');
    expect((await handle(production, { open: 'room-two-bbbbbb' }, 1100, 'host')).send).toHaveLength(1);
  });

  it('keeps a tournament of one site apart from the same code named on the other: it is never announced again', async () => {
    const d1 = sqliteD1();
    const production = pushStore(undefined, TEST_KEY, d1);
    const test = pushStore('test.solartournament.games', TEST_KEY, d1);
    await handle(production.store, { subscribe: subscription(1), locale: 'en' }, 0);
    const code = 'real-hosts-room-abcdef';
    expect((await handle(production.store, { open: code }, 1000, 'host')).send).toHaveLength(1);
    // the running tournament's heartbeats for four hours, its code named on the test stage once a gap
    let again = 0;
    for (let t = 1000 + OPEN_HEARTBEAT; t < 1000 + 4 * 3600; t += OPEN_HEARTBEAT) {
      if ((t - 1000) % PUSH_GAP < OPEN_HEARTBEAT) await handle(test.store, { open: code }, t - 1, 'other');
      if ((await handle(production.store, { open: code }, t, 'host')).send?.length) again++;
    }
    expect(again).toBe(0);
    expect(production.rooms().map((row) => row.site).sort()).toEqual(['solartournament.games', 'test.solartournament.games']);
    expect(await production.store.openCount(1000 + 4 * 3600 - OPEN_HEARTBEAT)).toBe(1);
  });

  it('stays within a free plan’s subrequests in the call that sends, its tables brought up to date first, every push of it found gone', async () => {
    const { store, sql, counted, subs } = pushStore();
    for (let i = 0; i < PUSH_BATCH; i++) await handle(store, { subscribe: subscription(i), locale: 'en' }, 0);
    // a database whose tables predate a column the call reads: the call migrates them
    sql.exec('DROP INDEX subscriptions_site; ALTER TABLE days DROP COLUMN reads');
    counted.calls = 0;
    const answer = await handle(store, { open: 'room-one-aaaaaa' }, 1000);
    let posts = 0;
    await sendAll(store, answer.send!, 1, await vapid(), 1000, async () => (posts++, new Response(null, { status: 410 })));
    expect(answer.send).toHaveLength(PUSH_BATCH);
    expect(posts).toBe(PUSH_BATCH);
    expect(counted.calls + posts).toBeLessThanOrEqual(SUBREQUESTS);
    expect(subs().size).toBe(0);
  });
});

describe('the tables on a live database', () => {
  it('are brought up to date with their rows kept as production’s, as often as it runs', async () => {
    const { db, sql } = sqliteD1();
    // the tables as they stand before sites and keys were kept
    sql.exec(`CREATE TABLE subscriptions (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, locale TEXT NOT NULL, from_open INTEGER NOT NULL, created INTEGER NOT NULL, snoozed REAL NOT NULL DEFAULT 0);
      CREATE TABLE tournaments (room TEXT PRIMARY KEY, heard INTEGER NOT NULL, source TEXT);
      CREATE TABLE days (day TEXT PRIMARY KEY, writes INTEGER NOT NULL);
      CREATE TABLE state (key TEXT PRIMARY KEY, value REAL NOT NULL);
      INSERT INTO subscriptions VALUES ('${subscription(1).endpoint}', '${POINT}', 'x', 'de', 1, 5, 0), ('${subscription(2).endpoint}', '${POINT}', 'y', 'en', 2, 6, 0);
      INSERT INTO tournaments VALUES ('abc', 900, 'src');
      INSERT INTO days VALUES ('1970-01-01', 40);
      INSERT INTO state VALUES ('lastPush', 100), ('pushes', 7), ('waiting', 1);`);
    await migrate(db, TEST_KEY);
    await migrate(db, TEST_KEY);
    const { store, subs, rooms, days, state } = pushStore(undefined, TEST_KEY, { ...sqliteD1(), db, sql });
    // a row kept before its last visit was counts as seen when it was made
    expect([...subs().values()].map((row) => [row.site, row.vapid, row.locale, row.seen])).toEqual([
      ['solartournament.games', TEST_KEY, 'de', 5],
      ['solartournament.games', TEST_KEY, 'en', 6],
    ]);
    expect(rooms()).toEqual([{ room: 'abc', heard: 900, source: 'src', site: 'solartournament.games' }]);
    expect(days().get('1970-01-01')).toEqual({ day: '1970-01-01', writes: 40, reads: 0 });
    expect(Object.fromEntries(state())).toEqual({ 'lastPush@solartournament.games': 100, 'pushes@solartournament.games': 7, 'waiting@solartournament.games': 1, subscribers: 2 });
    expect((await handle(store, { status: subscription(1).endpoint }, 1000)).body).toEqual({ from: 1, snoozed: 0 });
    await expect(migrate(db, 'no key')).rejects.toThrow();
  });

  it('are made by the first statement that needs them, and an error of another kind is not taken for one', async () => {
    const { store, sql } = pushStore();
    expect(await store.day('1970-01-01', 0)).toEqual({ writes: 0, reads: 0 });
    sql.exec('DROP TABLE days; CREATE TABLE days (day TEXT PRIMARY KEY, writes INTEGER NOT NULL)');
    expect(await store.day('1970-01-01', 0)).toEqual({ writes: 0, reads: 0 });
    const figures = pushStore(undefined, '');
    await expect(figures.store.day('1970-01-01', 0)).rejects.toThrow(/no such table/);
  });
});

describe('the answers of /push', () => {
  /** The VAPID keys of a set-up function, with a database of its own. */
  async function env() {
    const keys = await freshKeys();
    return { PUSH_DB: sqliteD1().db, VAPID_PUBLIC_KEY: toBase64Url(keys.publicKey), VAPID_PRIVATE_KEY: toBase64Url(keys.privateKey) };
  }

  it('reads a body whole only up to MAX_BODY bytes, whether it says its length or not', async () => {
    const small = JSON.stringify({ subscribe: subscription(1) });
    expect(new TextEncoder().encode(small).length).toBeLessThan(MAX_BODY);
    expect(await bodyText(new Request('https://solartournament.games/push', { method: 'POST', body: small }), MAX_BODY)).toBe(small);
    const big = 'x'.repeat(MAX_BODY + 1);
    expect(await bodyText(new Request('https://solartournament.games/push', { method: 'POST', body: big }), MAX_BODY)).toBeNull();
    // a stream that never says its length is dropped the moment it passes the limit
    let pulled = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        controller.enqueue(new Uint8Array(1024));
      },
    });
    expect(await bodyText(new Request('https://solartournament.games/push', { method: 'POST', body: endless, duplex: 'half' } as RequestInit), MAX_BODY)).toBeNull();
    expect(pulled).toBeLessThan(10);
  });

  it('refuses a longer body with 413, before it is parsed, and what is not JSON with 400', async () => {
    const big = JSON.stringify({ subscribe: subscription(1), pad: 'x'.repeat(MAX_BODY) });
    expect((await onRequestPost({ env: await env(), request: new Request('https://solartournament.games/push', { method: 'POST', body: big }), waitUntil: () => {} })).status).toBe(413);
    expect((await onRequestPost({ env: await env(), request: new Request('https://solartournament.games/push', { method: 'POST', body: '{oops' }), waitUntil: () => {} })).status).toBe(400);
  });

  it('answers only on the game’s own domains and pages, without sniffing, and sends what a call started', async () => {
    const set = await env();
    const get = (host: string) => onRequestGet({ env: set, request: new Request(`https://${host}/push`), waitUntil: () => {} });
    const answer = await get('solartournament.games');
    expect(await answer.json()).toEqual({ key: set.VAPID_PUBLIC_KEY });
    expect(answer.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await get('solartournament.pages.dev')).status).toBe(403);
    expect(await (await onRequestGet({ env: {}, request: new Request('https://solartournament.games/push'), waitUntil: () => {} })).json()).toEqual({ key: null, missing: 'database' });
    const post = (body: unknown, headers: Record<string, string> = {}) => {
      const waits: Promise<unknown>[] = [];
      return Promise.resolve(onRequestPost({ env: set, request: new Request('https://test.solartournament.games/push', { method: 'POST', body: JSON.stringify(body), headers }), waitUntil: (work) => void waits.push(work) })).then((response) => ({ response, waits }));
    };
    expect((await post({ status: 'x' }, { 'sec-fetch-site': 'cross-site' })).response.status).toBe(403);
    expect((await onRequestPost({ env: { VAPID_PUBLIC_KEY: set.VAPID_PUBLIC_KEY }, request: new Request('https://solartournament.games/push', { method: 'POST', body: '{}' }), waitUntil: () => {} })).status).toBe(503);
    expect((await post({ subscribe: subscription(1), locale: 'en' })).response.status).toBe(200);
    const fetched = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 201 }));
    const { response, waits } = await post({ open: 'room-one-aaaaaa' }, { 'cf-connecting-ip': '203.0.113.7' });
    await Promise.all(waits);
    expect(await response.json()).toEqual({ ok: true, more: false });
    expect(fetched).toHaveBeenCalledTimes(1);
    fetched.mockRestore();
  });
});

describe('a pause of the notifications', () => {
  it('lasts an hour, or until 8 o’clock on the device’s clock, today while that is ahead, else tomorrow', () => {
    const at = (hours: number, minutes = 0) => new Date(2026, 10, 6, hours, minutes).getTime();
    expect(snoozeUntil('hour', at(14, 30))).toBe(at(15, 30) / 1000);
    expect(snoozeUntil('morning', at(2))).toBe(at(8) / 1000);
    expect(snoozeUntil('morning', at(8))).toBe(new Date(2026, 10, 7, 8).getTime() / 1000);
    expect(snoozeUntil('morning', at(23, 59))).toBe(new Date(2026, 10, 7, 8).getTime() / 1000);
    // never longer than the server takes
    expect(snoozeUntil('morning', at(8, 1)) - at(8, 1) / 1000).toBeLessThan(SNOOZE_MAX);
  });

  it('is offered as the notification’s buttons, in the Host’s language', () => {
    expect(pushText('en', 1).actions.map((a) => a.action)).toEqual(['hour', 'morning']);
    expect(pushText('de', 1).actions[0].title).not.toBe(pushText('en', 1).actions[0].title);
  });
});

describe('the VAPID keys from the environment', () => {
  it('takes the private key raw or as PKCS #8, and nothing unreadable', async () => {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const publicKey = toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
    const pkcs8 = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))));
    const raw = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d!;
    const fromPkcs8 = await vapidOf({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: pkcs8 });
    const fromRaw = await vapidOf({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: raw });
    expect(fromPkcs8 && toBase64Url(fromPkcs8.keys.privateKey)).toBe(raw);
    expect(fromRaw && toBase64Url(fromRaw.keys.privateKey)).toBe(raw);
    const pem = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`;
    for (const pasted of [pem, `"${raw}"`, JSON.stringify({ publicKey, privateKey: raw }), JSON.stringify({ kty: 'EC', crv: 'P-256', d: raw })]) {
      const found = await vapidOf({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: pasted });
      expect(found && toBase64Url(found.keys.privateKey)).toBe(raw);
    }
    const other = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    expect(await vapidOf({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', other.privateKey)).d! })).toBeNull();
    expect(await vapidOf({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: 'nonsense' })).toBeNull();
    expect(await vapidOf({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: '{"x":1}' })).toBeNull();
    expect(await vapidOf({ VAPID_PUBLIC_KEY: publicKey })).toBeNull();
  });
});

describe('from how many open tournaments a Host hears', () => {
  it('tells each Host only once its number is reached, and says how many are open', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en', from: 1 }, 0);
    await handle(store, { subscribe: subscription(2), locale: 'en', from: 2 }, 0);
    await handle(store, { subscribe: subscription(3), locale: 'en', from: 99 }, 0);
    const first = await handle(store, { open: 'room-one-aaaaaa' }, 1000);
    // a number out of bounds counts as 1
    expect(first.send?.map((s) => s.endpoint).sort()).toEqual([subscription(1).endpoint, subscription(3).endpoint].sort());
    expect(first.open).toBe(1);
    // the first one is still open, its lead says so on its heartbeat
    await handle(store, { open: 'room-one-aaaaaa' }, 1000 + PUSH_GAP - 60);
    // a second one opens after the gap: two are open, the second Host hears of it too
    const second = await handle(store, { open: 'room-two-bbbbbb' }, 1000 + PUSH_GAP);
    expect(second.open).toBe(2);
    expect(second.send?.map((s) => s.endpoint).sort()).toEqual([subscription(1).endpoint, subscription(2).endpoint, subscription(3).endpoint].sort());
  });

  it('keeps the gap open when nobody asked to hear of so few', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en', from: 3 }, 0);
    expect((await handle(store, { open: 'room-one-aaaaaa' }, 1000)).send).toBeUndefined();
    await handle(store, { subscribe: subscription(2), locale: 'en', from: 1 }, 1001);
    expect((await handle(store, { open: 'room-two-bbbbbb' }, 1002)).send).toHaveLength(1);
  });

  it('pauses a subscription until the time it asked for, and no longer than SNOOZE_MAX', async () => {
    const { store, spent } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    await handle(store, { subscribe: subscription(2), locale: 'en' }, 0);
    expect((await handle(store, { snooze: subscription(1).endpoint, until: 1000 + 3600 }, 1000)).status).toBe(200);
    expect((await handle(store, { status: subscription(1).endpoint }, 1100)).body).toEqual({ from: 1, snoozed: 4600 });
    // the paused one hears nothing while it is paused, the other does
    expect((await handle(store, { open: 'first-room' }, 1200)).send?.map((s) => s.endpoint)).toEqual([subscription(2).endpoint]);
    // past its pause it hears again, as once it asks to hear again at once
    expect((await handle(store, { open: 'second-room' }, 1200 + PUSH_GAP + 3600)).send).toHaveLength(2);
    expect((await handle(store, { snooze: subscription(1).endpoint, until: 0 }, 9000)).status).toBe(200);
    expect((await handle(store, { status: subscription(1).endpoint }, 9000)).body).toEqual({ from: 1, snoozed: 0 });
    // no pause beyond SNOOZE_MAX, none in the past but 0, nothing but a number
    expect((await handle(store, { snooze: subscription(1).endpoint, until: 9000 + SNOOZE_MAX + 1 }, 9000)).status).toBe(400);
    expect((await handle(store, { snooze: subscription(1).endpoint, until: -1 }, 9000)).status).toBe(400);
    expect((await handle(store, { snooze: subscription(1).endpoint, until: 'tomorrow' }, 9000)).status).toBe(400);
    await spent('1970-01-01', DAILY_WRITES);
    expect((await handle(store, { snooze: subscription(1).endpoint, until: 9500 }, 9000)).status).toBe(503);
  });

  it('keeps when the Host last opened the list at most once a day, and deletes a subscription not seen for SUBSCRIPTION_KEEP on any call, the count with it', async () => {
    const { store, subs, state } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    await handle(store, { subscribe: subscription(2), locale: 'en' }, 0);
    await handle(store, { status: subscription(1).endpoint }, SEEN_EVERY - 1);
    expect(subs().get(subscription(1).endpoint)?.seen).toBe(0);
    await handle(store, { status: subscription(1).endpoint }, SEEN_EVERY + 1);
    expect(subs().get(subscription(1).endpoint)?.seen).toBe(SEEN_EVERY + 1);
    await handle(store, { status: 'https://unknown' }, SUBSCRIPTION_KEEP + 2);
    expect([...subs().keys()]).toEqual([subscription(1).endpoint]);
    expect(state().get('subscribers')).toBe(1);
    // subscribing again counts as a visit
    await handle(store, { subscribe: subscription(1), locale: 'en' }, SUBSCRIPTION_KEEP + 3);
    expect(subs().get(subscription(1).endpoint)?.seen).toBe(SUBSCRIPTION_KEEP + 3);
  });

  it('says what a subscription chose, without writing within a day of its last visit', async () => {
    const { store, days } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en', from: 2 }, 0);
    const writes = sum(days());
    expect((await handle(store, { status: subscription(1).endpoint }, 0)).body).toEqual({ from: 2, snoozed: 0 });
    expect((await handle(store, { status: 'https://unknown' }, 0)).body).toEqual({ from: null, snoozed: 0 });
    expect(sum(days())).toBe(writes);
  });
});

describe('the edges of /push', () => {
  it('takes no subscription without both keys, or with an auth secret of another length than 16 bytes', async () => {
    const { endpoint, keys } = subscription(1);
    expect(await checkSubscription({ endpoint })).toBeNull();
    expect(await checkSubscription({ endpoint, keys: { p256dh: keys.p256dh } })).toBeNull();
    expect(await checkSubscription({ endpoint, keys: { ...keys, auth: toBase64Url(new Uint8Array(8)) } })).toBeNull();
    expect(await checkSubscription({ endpoint, keys: { ...keys, auth: toBase64Url(new Uint8Array(17)) } })).toBeNull();
  });

  it('takes an IPv6 line by its first 64 bits however the zeros are left out, at either end', async () => {
    const line = await sourceOf('2001:db8:0:1::', 'secret', '2026-11-10');
    expect(await sourceOf('2001:db8:0:1:0:0:0:0', 'secret', '2026-11-10')).toBe(line);
    expect(await sourceOf(' 2001:DB8:0:1::abcd ', 'secret', '2026-11-10')).toBe(line);
    // the loopback's line is the zeros
    expect(await sourceOf('::1', 'secret', '2026-11-10')).toBe(await sourceOf('0:0:0:0:ffff::', 'secret', '2026-11-10'));
  });

  it("carries a notification's next call on only while the day's budgets last", async () => {
    const { store, spent } = pushStore();
    for (let i = 0; i < PUSH_BATCH + 1; i++) await handle(store, { subscribe: subscription(i), locale: 'en' }, 0);
    expect((await handle(store, { open: 'room-one-aaaaaa' }, 1000)).body).toEqual({ ok: true, more: true });
    await spent('1970-01-01', DAILY_WRITES);
    expect(await handle(store, { more: 1 }, 1001)).toEqual({ status: 503, body: { error: 'budget spent' } });
    // the next day it goes on to the one left
    expect((await handle(store, { more: 1 }, 86_400 + 1)).send).toHaveLength(1);
  });

  it('ends a notification whose subscribers left before its next call, and sends nothing more', async () => {
    const { store } = pushStore();
    for (let i = 0; i < PUSH_BATCH; i++) await handle(store, { subscribe: subscription(i), locale: 'en' }, 0);
    // exactly a batch: more might be left, the next call finds out
    expect((await handle(store, { open: 'room-one-aaaaaa' }, 1000)).body).toEqual({ ok: true, more: true });
    const next = await handle(store, { more: 1 }, 1001);
    expect(next).toEqual({ status: 200, body: { ok: true, more: false } });
    expect((await handle(store, { more: 1 }, 1002)).body).toEqual({ ok: true, more: false });
  });

  it("sends each subscriber of a notification once when two calls carry it on at once", async () => {
    const { store } = pushStore();
    for (let i = 0; i < 2 * PUSH_BATCH + 1; i++) await handle(store, { subscribe: subscription(i), locale: 'en' }, 0);
    await handle(store, { open: 'room-one-aaaaaa' }, 1000);
    // a second call moves the notification on between the first call's look and its own move
    let second: Awaited<ReturnType<typeof handle>> | null = null;
    const racing = { ...store, advance: async (after: number, next: number) => ((second = await handle(store, { more: 1 }, 1001)), store.advance(after, next)) };
    const first = await handle(racing, { more: 1 }, 1001);
    expect(first).toEqual({ status: 200, body: { ok: true, more: true } });
    expect(second!.send).toHaveLength(PUSH_BATCH);
  });

  it('sends a notification once when another call takes the gap between its look and its claim', async () => {
    const { store } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    let other: Awaited<ReturnType<typeof handle>> | null = null;
    const racing = { ...store, claim: async (now: number) => ((other = await handle(store, { open: 'room-two-bbbbbb' }, now, 'two')), store.claim(now)) };
    const late = await handle(racing, { open: 'room-one-aaaaaa' }, 1000, 'one');
    expect(other!.send).toHaveLength(1);
    expect(late).toEqual({ status: 200, body: { ok: true } });
  });

  it("takes a migration another call ran at the same time, and no other error, for done", async () => {
    const { db } = sqliteD1();
    const raced = (message: string): D1Like => {
      let calls = 0;
      return { prepare: (query) => db.prepare(query), batch: async (statements) => (++calls === 3 ? Promise.reject(new Error(message)) : db.batch(statements)) };
    };
    expect((await migrate(raced('duplicate column name: snoozed'), TEST_KEY)).length).toBe(8);
    await expect(migrate(raced('disk I/O error'), TEST_KEY)).rejects.toThrow('disk I/O error');
  });

  it('looks up no token and asks no push service for a notification to nobody', async () => {
    const { store, queries } = pushStore();
    await store.day('1970-01-01', 0);
    const before = queries.length;
    let posts = 0;
    await sendAll(store, [], 1, await vapid(), 1000, async () => (posts++, new Response(null, { status: 201 })));
    expect(posts).toBe(0);
    expect(queries.slice(before).some((query) => query.includes('FROM tokens WHERE k ='))).toBe(false);
  });

  it("forgets nothing when a push service's answer cannot be read or the push cannot be sent, and logs it", async () => {
    const { store, subs } = pushStore();
    const targets: Target[] = [1, 2].map((n) => ({ ...subscription(n), locale: 'en', id: n }));
    for (const kept of targets) await store.subscribe(kept, 'en', 1, 0);
    const unreadable = new Response('x', { status: 500 });
    vi.spyOn(unreadable, 'text').mockRejectedValue(new Error('reset'));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const signer = await vapid();
    await sendAll(store, targets, 1, signer, 1000, async (url) => (String(url).endsWith('/1') ? unreadable : Promise.reject(new Error('network down'))));
    expect(logged.mock.calls.flat()).toEqual(expect.arrayContaining(['push: the push service answered 500', 'push: network down']));
    logged.mockRestore();
    expect(subs().size).toBe(2);
  });

  it("logs a day's budgets it could not count, and counts the next call afresh", async () => {
    const d1 = sqliteD1();
    let failing = true;
    const db: D1Like = { prepare: (query) => d1.db.prepare(query), batch: async (statements) => (failing && statements.some((s) => (s as unknown as { query: string }).query.startsWith('INSERT INTO days')) ? Promise.reject(new Error('D1 overloaded')) : d1.db.batch(statements)) };
    const { store, days } = pushStore(undefined, TEST_KEY, { ...d1, db });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await handle(store, { subscribe: subscription(1), locale: 'en' }, 0)).status).toBe(200);
    expect(logged).toHaveBeenCalledWith("push: the day's budgets not counted: D1 overloaded");
    logged.mockRestore();
    expect(store.tally).toEqual({ writes: 0, reads: 0 });
    failing = false;
    await handle(store, { subscribe: subscription(2), locale: 'en' }, 0);
    // only the second call's rows: the first one's were not counted twice
    expect(days().get('1970-01-01')!.writes).toBeLessThan(20);
  });

  it('refuses a body by the length it states, before reading it, and takes a request without one as empty', async () => {
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({ pull: (controller) => (pulled++, controller.enqueue(new Uint8Array(10))) });
    const stated = new Request('https://solartournament.games/push', { method: 'POST', body, headers: { 'content-length': String(MAX_BODY + 1) }, duplex: 'half' } as RequestInit);
    expect(await bodyText(stated, MAX_BODY)).toBeNull();
    expect(pulled).toBeLessThanOrEqual(1);
    expect(await bodyText(new Request('https://solartournament.games/push', { method: 'POST' }), MAX_BODY)).toBe('');
  });

  it('names what of its setup is missing, and answers its key when a sweep fails', async () => {
    const keys = await freshKeys();
    const publicKey = toBase64Url(keys.publicKey);
    const other = await freshKeys();
    const get = (env: Record<string, unknown>) => onRequestGet({ env, request: new Request('https://solartournament.games/push'), waitUntil: () => {} });
    const db = sqliteD1().db;
    expect(await (await get({ PUSH_DB: db, VAPID_PUBLIC_KEY: publicKey })).json()).toEqual({ key: null, missing: 'private key' });
    expect(await (await get({ PUSH_DB: db, VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: toBase64Url(other.privateKey) })).json()).toEqual({ key: null, missing: 'a readable key pair' });
    // a public key of another length than a P-256 point's is no pair
    expect(await vapidOf({ VAPID_PUBLIC_KEY: toBase64Url(keys.publicKey.slice(0, 64)), VAPID_PRIVATE_KEY: toBase64Url(keys.privateKey) })).toBeNull();
    const broken: D1Like = { prepare: (query) => db.prepare(query), batch: async () => Promise.reject(new Error('D1 is down')) };
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await (await get({ PUSH_DB: broken, VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: toBase64Url(keys.privateKey) })).json()).toEqual({ key: publicKey });
    expect(logged).toHaveBeenCalledWith('push: D1 is down');
    logged.mockRestore();
  });

  it('says what a subscription chose with the day\'s budget spent, and writes nothing for it', async () => {
    const { store, subs, days, spent } = pushStore();
    await handle(store, { subscribe: subscription(1), locale: 'en', from: 3 }, 0);
    const later = 3 * 86_400;
    await spent('1970-01-04', DAILY_WRITES);
    const seen = [...subs().values()][0].seen;
    expect((await handle(store, { status: subscription(1).endpoint }, later)).body).toEqual({ from: 3, snoozed: 0 });
    expect([...subs().values()][0].seen).toBe(seen);
    expect(days().get('1970-01-04')!.writes).toBe(DAILY_WRITES);
  });

  it('takes a database that answers its calls without rows or counts for an empty one', async () => {
    const mute = { bind: () => mute, run: async () => ({}) };
    const db: D1Like = { prepare: () => mute, batch: async (statements) => statements.map(() => ({})) };
    const store = d1Store(db, 'solartournament.games', TEST_KEY);
    expect(await store.stats('1970-01-01', 0)).toEqual({ subscribers: 0, writes: 0, open: 0, heardToday: 0, lastPush: -Infinity, pushes: 0 });
    expect(await store.openCount(0)).toBe(0);
    expect(await store.known('1970-01-01', 0, 'https://fcm.googleapis.com/x')).toEqual({ used: { writes: 0, reads: 0 }, from: null, snoozed: 0, current: false, total: 0 });
    expect(await store.claim(0)).toBe(false);
    expect(store.tally).toEqual({ writes: 0, reads: 0 });
  });

  it('refuses an endpoint that is no address at all', async () => {
    expect(await checkSubscription({ ...subscription(1), endpoint: 'https://[fcm.googleapis.com/1' })).toBeNull();
  });
});
