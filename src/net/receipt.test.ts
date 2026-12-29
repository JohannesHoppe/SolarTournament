import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost, type ReceiptEnv } from '../../functions/receipt';
import { newIdentity } from './identity';
import { RECEIPT_KEY, receiptFrom, Receipts, roomHash } from './receipt';
import { toBase64Url } from './webpush';

/** The receipts of a room (net/receipt) and the function that signs them (functions/receipt.ts), against each other. */

const GAME = 'https://solartournament.games/receipt';
const HERE = { 'sec-fetch-site': 'same-origin' };

/** A key pair as the project keeps it: the private half for the environment, the public one for the browsers. */
async function keys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const secret = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  return { env: { ROOM_RECEIPT_KEY: `${btoa(String.fromCharCode(...secret))}\n` }, key: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))) };
}

const ask = (env: ReceiptEnv, body: unknown, url = GAME, headers: Record<string, string> = HERE) =>
  onRequestPost({ env, request: new Request(url, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }) });

/** The browser's fetch, answered by the function. */
const served = (env: ReceiptEnv) =>
  vi.stubGlobal('fetch', vi.fn((path: string, init: RequestInit) => onRequestPost({ env, request: new Request(new URL(path, GAME), { ...init, headers: { ...(init.headers as Record<string, string>), ...HERE } }) })));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the receipt of a room', () => {
  it('holds for its room, its browser and its time, and for nothing else', async () => {
    const { env, key } = await keys();
    served(env);
    const { id } = await newIdentity();
    const mine = new Receipts('abcdefgh', id, key);
    await mine.ask();
    const own = mine.own!;
    expect(Math.abs(own.t - Date.now())).toBeLessThan(5000);
    expect(own.asked).toBeLessThanOrEqual(own.at);
    const held = async (code: string, peer: string, t = own.t, s = own.s) => {
      const then = vi.fn();
      new Receipts(code, 'other', key).check(peer, { t, s }, then);
      await new Promise((resolve) => setTimeout(resolve, 20));
      // a forged one is told too: what waits for the check goes on
      expect(then).toHaveBeenCalledTimes(1);
      return then.mock.calls[0][0] === t;
    };
    expect(await held('abcdefgh', id)).toBe(true);
    expect(await held('abcdefgi', id)).toBe(false);
    expect(await held('abcdefgh', (await newIdentity()).id)).toBe(false);
    expect(await held('abcdefgh', id, own.t - 1)).toBe(false);
    expect(await held('abcdefgh', id, own.t, 'x')).toBe(false);
  });

  it('is asked for once, and never names the room to the server but by its hash', async () => {
    const { env, key } = await keys();
    served(env);
    const { id } = await newIdentity();
    const receipts = new Receipts('secretroom', id, key);
    await receipts.ask();
    await receipts.ask();
    const then = vi.fn();
    receipts.again(then);
    const calls = vi.mocked(fetch).mock.calls;
    expect(calls).toHaveLength(1);
    expect(calls[0][1]!.body).toBe(JSON.stringify({ room: await roomHash('secretroom'), id }));
    expect(then).not.toHaveBeenCalled();
  });

  it('is asked for again after no answer, and not after a refusal', async () => {
    const { env, key } = await keys();
    const { id } = await newIdentity();
    const receipts = new Receipts('abcdefgh', id, key);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    await receipts.ask();
    // a server's error is no refusal
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
    const failed = vi.fn();
    receipts.again(failed);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(failed).not.toHaveBeenCalled();
    served(env);
    await new Promise<void>((resolve) => receipts.again(resolve));
    expect(receipts.own).not.toBeNull();
    served({});
    const refused = new Receipts('abcdefgh', id, key);
    await refused.ask();
    refused.again(failed);
    expect(refused.own).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('signed with another key than the browsers know is not used, and the console says so', async () => {
    served((await keys()).env);
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const receipts = new Receipts('abcdefgh', (await newIdentity()).id);
    await receipts.ask();
    expect(receipts.own).toBeNull();
    expect(warned).toHaveBeenCalledOnce();
  });

  it('is read only in its form', () => {
    expect(receiptFrom({ t: 5, s: 'x', more: 1 })).toEqual({ t: 5, s: 'x' });
    for (const broken of [null, undefined, 'x', {}, { t: '5', s: 'x' }, { t: 0, s: 'x' }, { t: 1e15, s: 'x' }, { t: 5 }]) expect(receiptFrom(broken)).toBeNull();
    // the public key the game ships is a point on the curve
    return expect(crypto.subtle.importKey('raw', Uint8Array.from(atob(RECEIPT_KEY.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])).resolves.toBeDefined();
  });
});

describe('the function that signs receipts', () => {
  it("answers only the game's own pages on its own domains", async () => {
    const { env } = await keys();
    const body = { room: await roomHash('abcdefgh'), id: (await newIdentity()).id };
    expect((await ask(env, body, 'https://solartournament.pages.dev/receipt')).status).toBe(403);
    expect((await ask(env, body, GAME, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    for (const headers of [HERE, {}]) {
      const answer = await ask(env, body, 'https://test.solartournament.games/receipt', headers);
      expect(answer.status).toBe(200);
      expect(answer.headers.get('x-content-type-options')).toBe('nosniff');
      expect(answer.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('signs nothing without a key, and never says what a broken one holds', async () => {
    const body = { room: await roomHash('abcdefgh'), id: (await newIdentity()).id };
    expect(await (await ask({}, body)).json()).toEqual({ off: 'not set up' });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const broken of ['no base64!', btoa('no key')]) {
      expect(await (await ask({ ROOM_RECEIPT_KEY: broken }, body)).json()).toEqual({ off: 'not set up' });
      expect(JSON.stringify(logged.mock.calls)).not.toContain(broken);
    }
  });

  it('refuses whatever is no room and id', async () => {
    const { env } = await keys();
    const room = await roomHash('abcdefgh');
    const { id } = await newIdentity();
    for (const body of ['', 'null', '{', { room }, { id }, { room: 'abcdefgh', id }, { room, id: 'me' }, { room, id: `${id}x` }, { room, id, more: 'x'.repeat(300) }]) {
      expect((await ask(env, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await ask(env, { room, id }, GAME, { ...HERE, 'content-length': '9999' })).status).toBe(400);
  });
});
