import { describe, expect, it } from 'vitest';
import { bodyText, checkSubscription, DAILY_WRITES, handle, MAX_BODY, MAX_SUBSCRIPTIONS, onRequestPost, refusedForGood, OPEN_HEARTBEAT, PUSH_GAP, sendAll, SNOOZE_MAX, TOURNAMENT_FORGET, vapidOf, PUSH_BATCH, SOURCE_GAP, sourceOf, type Pushing, type PushStore } from '../../functions/push';
import { freshKeys, fromBase64Url, toBase64Url, type Subscription } from './webpush';
import { pushText, snoozeUntil } from './pushtext';
import type { Locale } from '../i18n/i18n';

/** The function's store as a few maps, its writes counted as D1's would be. */
function memoryStore() {
  const days = new Map<string, number>();
  const rooms = new Map<string, { heard: number; source: string | null }>();
  const subs = new Map<string, Subscription & { locale: Locale; id: number; from?: number; snoozed?: number }>();
  let last = -Infinity;
  let waiting = false;
  let pushing: Pushing | null = null;
  let numbered = 0;
  const store: PushStore = {
    async spend(day, rows) {
      const writes = (days.get(day) ?? 0) + rows + 1;
      if (writes > DAILY_WRITES) return false;
      days.set(day, writes);
      return true;
    },
    lastHeard: async (room) => rooms.get(room)?.heard ?? null,
    heard: async (room, heard, source) => void rooms.set(room, { heard, source }),
    sourceBusy: async (source, room, since) => [...rooms].some(([other, kept]) => other !== room && kept.source === source && kept.heard >= since),
    lastPush: async () => last,
    setLastPush: async (now) => void (last = now),
    countPushes: async () => undefined,
    pushing: async () => pushing,
    setPushing: async (value) => void (pushing = value),
    async advance(after, next) {
      if (pushing?.after !== after) return false;
      pushing = next < 0 ? null : { ...pushing, after: next };
      return true;
    },
    waiting: async () => waiting,
    setWaiting: async (value) => void (waiting = value),
    stats: async () => ({ subscribers: subs.size, writes: 0, open: 0, heardToday: rooms.size, lastPush: last, pushes: 0 }),
    subscriptions: async (open, now, after, limit) =>
      [...subs.values()]
        .filter((s) => (s.from ?? 1) <= open && (s.snoozed ?? 0) <= now && s.id > after)
        .sort((a, b) => a.id - b.id)
        .slice(0, limit),
    countSubscriptions: async () => subs.size,
    openCount: async (now) => new Set([...rooms].filter(([, kept]) => kept.heard >= now - TOURNAMENT_FORGET).map(([room, kept]) => kept.source ?? room)).size,
    subscribe: async (s, locale, from) => void subs.set(s.endpoint, { ...s, locale, from, id: subs.get(s.endpoint)?.id ?? numbered++ }),
    unsubscribe: async (endpoint) => void subs.delete(endpoint),
    fromOf: async (endpoint) => subs.get(endpoint)?.from ?? null,
    snoozedOf: async (endpoint) => subs.get(endpoint)?.snoozed ?? 0,
    snooze: async (endpoint, until) => {
      const kept = subs.get(endpoint);
      if (kept) kept.snoozed = until;
    },
  };
  return { store, days, rooms, subs };
}

/** A point on P-256 a browser's key could be: the curve's generator, uncompressed. */
const POINT = toBase64Url(Uint8Array.from('046b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c2964fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'.match(/../g)!.map((byte) => parseInt(byte, 16))));
/** 65 bytes that are no point on the curve. */
const OFF_CURVE = toBase64Url(Uint8Array.from([4, ...new Uint8Array(64).fill(7)]));

const subscription = (n: number) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: POINT, auth: toBase64Url(new Uint8Array(16).fill(n % 256)) } });

describe('the notification when a public tournament opens', () => {
  it('takes only a well-formed subscription over https', async () => {
    expect(await checkSubscription(subscription(1))).toEqual(subscription(1));
    expect(await checkSubscription({ ...subscription(1), endpoint: 'http://fcm.googleapis.com/x' })).toBeNull();
    // only the browsers' push services: the function never posts to an address someone else names
    expect(await checkSubscription({ ...subscription(1), endpoint: 'https://push.example.net/x' })).toBeNull();
    expect(await checkSubscription({ ...subscription(1), endpoint: 'https://fcm.googleapis.com.example.net/x' })).toBeNull();
    for (const endpoint of ['https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) expect((await checkSubscription({ ...subscription(1), endpoint }))?.endpoint).toBe(endpoint);
    expect(await checkSubscription({ ...subscription(1), keys: { p256dh: 'abc', auth: 'abc' } })).toBeNull();
    expect(await checkSubscription('nonsense')).toBeNull();
  });

  it('refuses a key that is no point on P-256: nothing could be encrypted for it, and it would only hold a place', async () => {
    const { store, subs, days } = memoryStore();
    expect(fromBase64Url(OFF_CURVE)).toHaveLength(65);
    expect(await checkSubscription({ ...subscription(1), keys: { ...subscription(1).keys, p256dh: OFF_CURVE } })).toBeNull();
    expect((await handle(store, { subscribe: { ...subscription(1), keys: { ...subscription(1).keys, p256dh: OFF_CURVE } }, locale: 'en' }, 0)).status).toBe(400);
    expect(subs.size).toBe(0);
    expect(days.size).toBe(0);
  });

  it('keeps and forgets a subscription, in the language the Host chose', async () => {
    const { store, subs } = memoryStore();
    expect((await handle(store, { subscribe: subscription(1), locale: 'de' }, 1000)).status).toBe(200);
    expect(subs.get(subscription(1).endpoint)?.locale).toBe('de');
    await handle(store, { subscribe: subscription(2), locale: 'xx' }, 1000);
    expect(subs.get(subscription(2).endpoint)?.locale).toBe('en');
    await handle(store, { unsubscribe: subscription(1).endpoint }, 1000);
    expect(subs.has(subscription(1).endpoint)).toBe(false);
  });

  it('notifies of a new tournament, never again of one still open, and at most once every PUSH_GAP', async () => {
    const { store } = memoryStore();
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
    const { store } = memoryStore();
    await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
    expect((await handle(store, { open: 'first-room' }, 1000)).send).toHaveLength(1);
    // a second opens a minute later; its own heartbeats carry it past the gap
    await handle(store, { open: 'second-room' }, 1060);
    let sent = 0;
    let at = 1060;
    for (; at < 1060 + PUSH_GAP + OPEN_HEARTBEAT; at += OPEN_HEARTBEAT) if ((await handle(store, { open: 'second-room' }, at)).send) sent++;
    expect(sent).toBe(1);
  });

  it('refuses a room that is not a code and anything it does not know', async () => {
    const { store } = memoryStore();
    expect((await handle(store, { open: 'a b; DROP' }, 0)).status).toBe(400);
    expect((await handle(store, { what: 1 }, 0)).status).toBe(400);
    expect((await handle(store, null, 0)).status).toBe(400);
  });

  it('keeps no room code, only its hash', async () => {
    const { store, rooms } = memoryStore();
    await handle(store, { open: 'secretroom1' }, 0);
    expect([...rooms.keys()].some((key) => key.includes('secretroom1'))).toBe(false);
  });

  it('writes nothing beyond the day’s budget, and starts again the next day', async () => {
    const { store, days } = memoryStore();
    days.set('1970-01-01', DAILY_WRITES - 1);
    expect((await handle(store, { open: 'alpha123' }, 1000)).status).toBe(503);
    expect((await handle(store, { open: 'alpha123' }, 24 * 60 * 60 + 1000)).status).toBe(200);
  });

  it('takes no subscription beyond MAX_SUBSCRIPTIONS', async () => {
    const { store, subs } = memoryStore();
    for (let i = 0; i < MAX_SUBSCRIPTIONS; i++) subs.set(`x${i}`, { ...subscription(i), endpoint: `x${i}`, locale: 'en', id: i });
    expect((await handle(store, { subscribe: subscription(1), locale: 'en' }, 0)).status).toBe(503);
    // one already kept still changes its choice
    subs.delete('x0');
    subs.set(subscription(0).endpoint, { ...subscription(0), locale: 'en', id: 0, from: 1 });
    expect((await handle(store, { subscribe: subscription(0), locale: 'en', from: 3 }, 0)).status).toBe(200);
    expect(subs.get(subscription(0).endpoint)?.from).toBe(3);
  });

  it('writes nothing for an endpoint not subscribed', async () => {
    const { store, days } = memoryStore();
    expect((await handle(store, { snooze: subscription(9).endpoint, until: 100 }, 0)).status).toBe(404);
    expect((await handle(store, { unsubscribe: subscription(9).endpoint }, 0)).status).toBe(200);
    expect(days.size).toBe(0);
  });

  it('sends a notification to many subscribers over several calls, each going to the next of them once', async () => {
    const { store } = memoryStore();
    const many = PUSH_BATCH * 2 + 3;
    for (let i = 0; i < many; i++) await handle(store, { subscribe: subscription(i), locale: 'en' }, 0);
    const first = await handle(store, { open: 'room-one-aaaaaa' }, 1000);
    expect(first.send).toHaveLength(PUSH_BATCH);
    expect(first.body).toEqual({ ok: true, more: true });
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
    const { store } = memoryStore();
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
    const { store, subs } = memoryStore();
    const keys = await freshKeys();
    const target = { endpoint: 'https://push.example.net/send/gone', keys: { p256dh: toBase64Url(keys.publicKey), auth: toBase64Url(new Uint8Array(16).fill(7)) }, locale: 'de' as Locale, id: 0 };
    subs.set(target.endpoint, target);
    const sent: string[] = [];
    await sendAll(store, [target], 1, { keys: await freshKeys(), subject: 'https://solartournament.games' }, 1000, async (url: string | URL | Request) => {
      sent.push(String(url));
      return new Response(null, { status: 410 });
    });
    expect(sent).toEqual([target.endpoint]);
    expect(subs.has(target.endpoint)).toBe(false);
    expect(pushText('de', 1).title).not.toBe(pushText('en', 1).title);
    expect(pushText('en', 3).title).toBe('3 public tournaments are open');
    expect(pushText('de', 2).title).toContain('2');
    expect(pushText('fr', 1).url).toBe('/#tournaments');
  });

  it('forgets a subscription nothing can be encrypted for, or that the push service says is gone, and keeps every other refusal', async () => {
    const { store, subs } = memoryStore();
    const keys = await freshKeys();
    const target = (name: string, p256dh = toBase64Url(keys.publicKey)) => ({ endpoint: `https://push.example.net/send/${name}`, keys: { p256dh, auth: toBase64Url(new Uint8Array(16).fill(7)) }, locale: 'en' as Locale, id: 0 });
    const answers: Record<string, number> = { bad: 400, forbidden: 403, later: 429, broken: 500, token: 401, long: 413, fine: 201, missing: 404, gone: 410 };
    const targets = [target('off-curve', OFF_CURVE), ...Object.keys(answers).map((name) => target(name))];
    for (const kept of targets) subs.set(kept.endpoint, kept);
    const sent: string[] = [];
    await sendAll(store, targets, 1, { keys: await freshKeys(), subject: 'https://solartournament.games' }, 1000, async (url: string | URL | Request) => {
      sent.push(String(url));
      return new Response(null, { status: answers[String(url).split('/').pop()!] });
    });
    // the key off the curve never reaches the push service
    expect(sent).not.toContain(target('off-curve').endpoint);
    // a 400 or 403 may be the function's own token or header, the same for every subscriber: kept
    expect([...subs.keys()].map((endpoint) => endpoint.split('/').pop()).sort()).toEqual(['bad', 'broken', 'fine', 'forbidden', 'later', 'long', 'token']);
    expect([404, 410].every(refusedForGood)).toBe(true);
    expect([200, 201, 400, 401, 403, 413, 429, 500, 503].some(refusedForGood)).toBe(false);
  });

  it('forgets no subscription when building the push fails for every one of them', async () => {
    const { store, subs } = memoryStore();
    const keys = await freshKeys();
    const targets = [1, 2, 3].map((n) => ({ endpoint: `https://push.example.net/send/${n}`, keys: { p256dh: toBase64Url(keys.publicKey), auth: toBase64Url(new Uint8Array(16).fill(7)) }, locale: 'en' as Locale, id: 0 }));
    for (const kept of targets) subs.set(kept.endpoint, kept);
    // a VAPID key pair the signing cannot use: every push fails before it is sent
    const broken = { keys: { publicKey: new Uint8Array(65), privateKey: new Uint8Array(32) }, subject: 'https://solartournament.games' };
    let posts = 0;
    await sendAll(store, targets, 1, broken as unknown as Parameters<typeof sendAll>[3], 1000, async () => (posts++, new Response(null, { status: 201 })));
    expect(posts).toBe(0);
    expect(subs.size).toBe(3);
  });
});

describe('the body of a POST to /push', () => {
  /** The VAPID keys of a set-up function, with a database it never reaches here. */
  async function env() {
    const keys = await freshKeys();
    return { PUSH_DB: {} as never, VAPID_PUBLIC_KEY: toBase64Url(keys.publicKey), VAPID_PRIVATE_KEY: toBase64Url(keys.privateKey) };
  }

  it('is read whole only up to MAX_BODY bytes, whether it says its length or not', async () => {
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

  it('is refused with 413 when longer, before it is parsed', async () => {
    const big = JSON.stringify({ subscribe: subscription(1), pad: 'x'.repeat(MAX_BODY) });
    const answer = await onRequestPost({ env: await env(), request: new Request('https://solartournament.games/push', { method: 'POST', body: big }), waitUntil: () => {} });
    expect(answer.status).toBe(413);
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
    expect(await vapidOf({ VAPID_PUBLIC_KEY: publicKey })).toBeNull();
  });
});

describe('from how many open tournaments a Host hears', () => {
  it('tells each Host only once its number is reached, and says how many are open', async () => {
    const { store } = memoryStore();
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
    const { store } = memoryStore();
    await handle(store, { subscribe: subscription(1), locale: 'en', from: 3 }, 0);
    expect((await handle(store, { open: 'room-one-aaaaaa' }, 1000)).send).toBeUndefined();
    await handle(store, { subscribe: subscription(2), locale: 'en', from: 1 }, 1001);
    expect((await handle(store, { open: 'room-two-bbbbbb' }, 1002)).send).toHaveLength(1);
  });

  it('pauses a subscription until the time it asked for, and no longer than SNOOZE_MAX', async () => {
    const { store } = memoryStore();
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
  });

  it('says what a subscription chose, without writing', async () => {
    const { store, days } = memoryStore();
    await handle(store, { subscribe: subscription(1), locale: 'en', from: 2 }, 0);
    const writes = [...days.values()].reduce((a, b) => a + b, 0);
    expect((await handle(store, { status: subscription(1).endpoint }, 0)).body).toEqual({ from: 2, snoozed: 0 });
    expect((await handle(store, { status: 'https://unknown' }, 0)).body).toEqual({ from: null, snoozed: 0 });
    expect([...days.values()].reduce((a, b) => a + b, 0)).toBe(writes);
  });
});
