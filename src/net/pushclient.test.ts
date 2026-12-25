import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CALL_GAP_MS, MAX_CALLS, OpenBeat, pausePush, pushKey, pushStatus, pushSupported, setPushFrom, subscribe, unsubscribe } from './push';
import { fromBase64Url } from './webpush';
import { TEST_KEY } from '../test/push';

/** A subscription as the browser's PushManager holds it. */
function held(endpoint = 'https://fcm.googleapis.com/fcm/send/1') {
  return { endpoint, toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: vi.fn(async () => true) };
}

/** The browser of a Host: its service worker's registration holding `subscription` (or none), its answer to the permission asked, and every POST to /push with its body. */
function browser(subscription: ReturnType<typeof held> | null, permission: NotificationPermission = 'granted') {
  const made = held('https://fcm.googleapis.com/fcm/send/new');
  const pushManager = { getSubscription: vi.fn(async () => subscription), subscribe: vi.fn(async (_options: { applicationServerKey: Uint8Array }) => made) };
  const registration = { pushManager };
  const serviceWorker = { getRegistration: vi.fn(async () => registration), register: vi.fn(async () => registration), ready: Promise.resolve(registration) };
  vi.stubGlobal('navigator', { serviceWorker });
  vi.stubGlobal('window', { PushManager: class {}, Notification: class {} });
  vi.stubGlobal('Notification', { requestPermission: vi.fn(async () => permission) });
  const posts: unknown[] = [];
  let answer: (body: Record<string, unknown>) => Response = () => Response.json({ ok: true });
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    if (!init?.method) return Response.json({ key: TEST_KEY });
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    posts.push(body);
    return answer(body);
  });
  return { posts, made, pushManager, serviceWorker, answers: (next: typeof answer) => void (answer = next) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the notification in the browser', () => {
  it('is not offered where the browser cannot take pushes, and asks the server nothing there', async () => {
    vi.stubGlobal('navigator', {});
    const fetched = vi.spyOn(globalThis, 'fetch');
    expect(pushSupported()).toBe(false);
    expect(await pushKey()).toBeNull();
    expect(await pushStatus()).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });

  it("takes the server's key only as a VAPID public key, and none when the server has none or cannot be reached", async () => {
    browser(null);
    expect(pushSupported()).toBe(true);
    expect(await pushKey()).toBe(TEST_KEY);
    for (const answer of [Response.json({ key: null }), Response.json({ key: 'short' }), Response.json({ key: `${TEST_KEY}"><script>` }), new Response('down', { status: 503 })]) {
      vi.mocked(fetch).mockResolvedValueOnce(answer);
      expect(await pushKey()).toBeNull();
    }
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'));
    expect(await pushKey()).toBeNull();
  });

  it('asks the server what the subscription it holds chose, and nothing without one', async () => {
    const none = browser(null);
    expect(await pushStatus()).toBeNull();
    expect(none.posts).toEqual([]);
    const subscribed = browser(held());
    subscribed.answers(() => Response.json({ from: 2, snoozed: 1_800_000_000 }));
    expect(await pushStatus()).toEqual({ from: 2, snoozed: 1_800_000_000 });
    expect(subscribed.posts).toEqual([{ status: 'https://fcm.googleapis.com/fcm/send/1' }]);
    subscribed.answers(() => Response.json({ from: 3 }));
    expect(await pushStatus()).toEqual({ from: 3, snoozed: 0 });
    // a subscription the server does not hold (or of another key) is none
    subscribed.answers(() => Response.json({ from: null, snoozed: 0 }));
    expect(await pushStatus()).toBeNull();
    subscribed.answers(() => new Response('not json'));
    expect(await pushStatus()).toBeNull();
  });

  it('pauses and changes the subscription it holds, and says no without one or when the server refuses', async () => {
    const b = browser(held());
    expect(await pausePush(1_800_000_000)).toBe(true);
    expect(await setPushFrom(3, 'de')).toBe(true);
    expect(b.posts).toEqual([
      { snooze: 'https://fcm.googleapis.com/fcm/send/1', until: 1_800_000_000 },
      { subscribe: { endpoint: 'https://fcm.googleapis.com/fcm/send/1', keys: { p256dh: 'p', auth: 'a' } }, locale: 'de', from: 3 },
    ]);
    b.answers(() => Response.json({ error: 'budget spent' }, { status: 503 }));
    expect(await pausePush(0)).toBe(false);
    expect(await setPushFrom(1, 'en')).toBe(false);
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    expect(await pausePush(0)).toBe(false);
    expect(await setPushFrom(1, 'en')).toBe(false);
    const none = browser(null);
    expect(await pausePush(0)).toBe(false);
    expect(await setPushFrom(1, 'en')).toBe(false);
    expect(none.posts).toEqual([]);
  });

  it('subscribes only once the Host allows notifications, ending first a subscription the server may not hold', async () => {
    const denied = browser(null, 'denied');
    expect(await subscribe(TEST_KEY, 'fr', 2)).toBe(false);
    expect(denied.serviceWorker.register).not.toHaveBeenCalled();
    const old = held('https://fcm.googleapis.com/fcm/send/old');
    const b = browser(old);
    expect(await subscribe(TEST_KEY, 'fr', 2)).toBe(true);
    expect(b.serviceWorker.register).toHaveBeenCalledWith('/push-sw.js');
    expect(old.unsubscribe).toHaveBeenCalled();
    // with the server's key, as the bytes the browser takes
    expect(b.pushManager.subscribe.mock.calls[0][0].applicationServerKey).toEqual(fromBase64Url(TEST_KEY));
    expect(b.posts).toEqual([{ unsubscribe: 'https://fcm.googleapis.com/fcm/send/old' }, { subscribe: b.made.toJSON(), locale: 'fr', from: 2 }]);
    expect(b.made.unsubscribe).not.toHaveBeenCalled();
  });

  it('keeps the subscription it holds while the server cannot be reached', async () => {
    const old = held();
    const b = browser(old);
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    expect(await subscribe(TEST_KEY, 'en')).toBe(false);
    expect(old.unsubscribe).not.toHaveBeenCalled();
    expect(b.pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('ends a subscription the server refused at once, and says no', async () => {
    const b = browser(null);
    b.answers((body) => ('subscribe' in body ? Response.json({ error: 'full' }, { status: 503 }) : Response.json({ ok: true })));
    expect(await subscribe(TEST_KEY, 'en')).toBe(false);
    expect(b.made.unsubscribe).toHaveBeenCalled();
    expect(b.posts).toEqual([{ subscribe: b.made.toJSON(), locale: 'en', from: 1 }]);
    b.pushManager.subscribe.mockRejectedValueOnce(new Error('push service unreachable'));
    expect(await subscribe(TEST_KEY, 'en')).toBe(false);
  });

  it('ends the subscription on the server and in the browser, the browser even when the server cannot be reached', async () => {
    const subscription = held();
    const b = browser(subscription);
    await unsubscribe();
    expect(b.posts).toEqual([{ unsubscribe: 'https://fcm.googleapis.com/fcm/send/1' }]);
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    await unsubscribe();
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(2);
    const none = browser(null);
    await unsubscribe();
    expect(none.posts).toEqual([]);
    // a browser that cannot even look ends nothing, and throws nothing
    none.serviceWorker.getRegistration.mockRejectedValue(new Error('no worker'));
    await expect(unsubscribe()).resolves.toBeUndefined();
  });
});

describe("the lead browser's word that its public tournament is open", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('goes out at once for a new room, then every two minutes, and never for the tabs of one browser', async () => {
    const b = browser(null);
    b.answers(() => Response.json({ ok: true, more: false }));
    const local = new OpenBeat(true);
    local.beat('room-one-aaaaaa', 0);
    expect(b.posts).toEqual([]);
    const beat = new OpenBeat(false);
    beat.beat('room-one-aaaaaa', 0);
    beat.beat('room-one-aaaaaa', 119_999);
    expect(b.posts).toEqual([{ open: 'room-one-aaaaaa' }]);
    beat.beat('room-one-aaaaaa', 120_000);
    beat.beat('room-two-bbbbbb', 120_001);
    // stopped and started again, the same room is new
    beat.beat(null, 120_002);
    beat.beat('room-two-bbbbbb', 120_003);
    expect(b.posts).toEqual([{ open: 'room-one-aaaaaa' }, { open: 'room-one-aaaaaa' }, { open: 'room-two-bbbbbb' }, { open: 'room-two-bbbbbb' }]);
  });

  it('carries on a notification call after call, a second apart, while the server says more are left', async () => {
    const b = browser(null);
    let left = 3;
    b.answers(() => Response.json({ ok: true, more: left-- > 0 }));
    new OpenBeat(false).beat('room-one-aaaaaa', 0);
    await vi.advanceTimersByTimeAsync(CALL_GAP_MS - 1);
    expect(b.posts).toEqual([{ open: 'room-one-aaaaaa' }]);
    await vi.advanceTimersByTimeAsync(10 * CALL_GAP_MS);
    expect(b.posts).toEqual([{ open: 'room-one-aaaaaa' }, { more: 1 }, { more: 1 }, { more: 1 }]);
  });

  it('asks no more than MAX_CALLS times, and stops when an answer cannot be read', async () => {
    const b = browser(null);
    b.answers(() => Response.json({ ok: true, more: true }));
    new OpenBeat(false).beat('room-one-aaaaaa', 0);
    await vi.advanceTimersByTimeAsync((MAX_CALLS + 10) * CALL_GAP_MS);
    // the word that opened it, and MAX_CALLS calls after
    expect(b.posts).toHaveLength(1 + MAX_CALLS);
    const broken = browser(null);
    broken.answers(() => new Response('<!doctype html>'));
    new OpenBeat(false).beat('room-one-aaaaaa', 0);
    await vi.advanceTimersByTimeAsync(5 * CALL_GAP_MS);
    expect(broken.posts).toHaveLength(1);
  });
});
