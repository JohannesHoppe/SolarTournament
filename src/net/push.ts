import type { Locale } from '../i18n/i18n';
import { fromBase64Url } from './webpush';

/**
 * The notification when a public tournament opens, on the browser's side: subscribing and
 * unsubscribing through the service worker (public/push-sw.js) and the function /push
 * (functions/push.ts), and the lead browser's word that its public tournament is open.
 * Nothing is sent before the Host asks for notifications; the browser keeps the subscription
 * itself (PushManager), the game keeps nothing of it.
 */

/** The service worker that shows the notifications. */
const WORKER = '/push-sw.js';
/** A lead browser says its tournament is open again this often (ms); see OPEN_HEARTBEAT in functions/push.ts. */
const HEARTBEAT_MS = 120_000;

const post = (body: unknown) => fetch('/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Whether this browser can take pushes at all. */
export const pushSupported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window;

/** The server's VAPID key, or null while the push is not set up there (or cannot be reached). */
export async function pushKey(): Promise<string | null> {
  if (!pushSupported()) return null;
  try {
    const answer = await fetch('/push');
    if (!answer.ok) return null;
    const { key } = (await answer.json()) as { key?: unknown };
    return typeof key === 'string' && /^[\w-]{80,100}$/.test(key) ? key : null;
  } catch {
    return null;
  }
}

/** The subscription this browser holds, if any. */
async function current(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(WORKER);
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** This browser's subscription as the server keeps it: from how many open public tournaments on it hears, and until when it is paused (s since 1970, 0: it is not); null without one. */
export async function pushStatus(): Promise<{ from: number; snoozed: number } | null> {
  if (!pushSupported()) return null;
  try {
    const subscription = await current();
    if (!subscription) return null;
    const { from, snoozed } = (await (await post({ status: subscription.endpoint })).json()) as { from?: unknown; snoozed?: unknown };
    return typeof from === 'number' ? { from, snoozed: typeof snoozed === 'number' ? snoozed : 0 } : null;
  } catch {
    return null;
  }
}

/** Pauses the subscription until `until` (s since 1970, see snoozeUntil in net/pushtext), 0 to hear again at once. */
export async function pausePush(until: number): Promise<boolean> {
  try {
    const subscription = await current();
    return !!subscription && (await post({ snooze: subscription.endpoint, until })).ok;
  } catch {
    return false;
  }
}

/** Changes from how many open public tournaments on the subscription hears. */
export async function setPushFrom(from: number, locale: Locale): Promise<boolean> {
  try {
    const subscription = await current();
    return !!subscription && (await post({ subscribe: subscription.toJSON(), locale, from })).ok;
  } catch {
    return false;
  }
}

/** Asks for notifications and subscribes; false when the Host or the browser says no, or the server refuses. */
export async function subscribe(key: string, locale: Locale, from = 1): Promise<boolean> {
  try {
    if ((await Notification.requestPermission()) !== 'granted') return false;
    const registration = await navigator.serviceWorker.register(WORKER);
    await navigator.serviceWorker.ready;
    // a subscription the server does not hold (made for another key, or forgotten) is ended first: the browser takes a new key only on a new one
    const held = await registration.pushManager.getSubscription();
    if (held) {
      // (a server out of reach throws here, and the one held, which may well work, is kept)
      await post({ unsubscribe: held.endpoint });
      await held.unsubscribe();
    }
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(key) });
    const answer = await post({ subscribe: subscription.toJSON(), locale, from });
    if (answer.ok) return true;
    await subscription.unsubscribe();
    return false;
  } catch {
    return false;
  }
}

/** Ends the subscription, here and on the server. */
export async function unsubscribe(): Promise<void> {
  try {
    const subscription = await current();
    if (!subscription) return;
    await post({ unsubscribe: subscription.endpoint }).catch(() => undefined);
    await subscription.unsubscribe();
  } catch {
    // nothing held, nothing to end
  }
}

/**
 * The lead browser's word that its public tournament is open: at once for a new room, then every
 * HEARTBEAT_MS. A tournament between the tabs of one browser (`local`, the address's `?local=1`)
 * is open to nobody else and is never reported.
 */
export class OpenBeat {
  private room = '';
  private at = -Infinity;

  constructor(private readonly local: boolean) {}

  /** Called while this browser announces `room` in the lobby (every frame is fine), with null once it stops. */
  beat(room: string | null, nowMs: number) {
    if (!room || this.local) {
      this.room = '';
      return;
    }
    if (room === this.room && nowMs - this.at < HEARTBEAT_MS) return;
    this.room = room;
    this.at = nowMs;
    void carryOn(post({ open: room }));
  }
}

/** Calls of a notification asked for at most (see `more` in functions/push.ts): MAX_SUBSCRIPTIONS / PUSH_BATCH there. */
export const MAX_CALLS = 200;
/** The pause between them (ms). */
export const CALL_GAP_MS = 1000;

/** A notification that goes out over several calls is carried on by the browser that started it, call after call while the server says more are left. */
async function carryOn(answer: Promise<Response>): Promise<void> {
  try {
    for (let call = 0; call < MAX_CALLS; call++) {
      const { more } = (await (await answer).json()) as { more?: unknown };
      if (more !== true) return;
      await new Promise((resolve) => setTimeout(resolve, CALL_GAP_MS));
      answer = post({ more: 1 });
    }
  } catch {
    // the rest goes out from the next heartbeat of an open tournament (see `more` there)
  }
}
