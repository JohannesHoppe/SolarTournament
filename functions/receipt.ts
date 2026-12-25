import { toBase64Url } from '../src/net/webpush';
import { receiptText } from '../src/net/receipt';
import { DATA_HEADERS, HOSTS } from './turn';

/**
 * POST /receipt: a signed word on since when a browser is in a tournament's room, so that nobody
 * takes a room's lead by claiming an age (see src/net/receipt). The browser sends the hash of the
 * room's code and its id, and gets the server's time and a signature over all three. Nothing is
 * kept, nothing is counted, and no other service is asked: one signature a call. The key is the
 * secret ROOM_RECEIPT_KEY (PKCS #8 in base64, ECDSA P-256); without it there are no receipts, and
 * the browsers elect their lead without.
 */

export interface ReceiptEnv {
  ROOM_RECEIPT_KEY?: string;
}

/** The longest body taken (characters): a hash and an id need some 90. */
const MAX_BODY = 256;
/** A SHA-256 in base64url. */
const ROOM = /^[\w-]{43}$/;
/** A browser's id (see src/net/identity). */
const ID = /^[A-Za-z0-9]{20}$/;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: DATA_HEADERS });

export async function onRequestPost({ env, request }: { env: ReceiptEnv; request: Request }): Promise<Response> {
  // as /turn: only the game's own pages on the game's own domains
  const site = request.headers.get('sec-fetch-site');
  if (!HOSTS.has(new URL(request.url).hostname) || (site !== null && site !== 'same-origin')) return json({ off: 'foreign site' }, 403);
  if (!env.ROOM_RECEIPT_KEY) return json({ off: 'not set up' });
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return json({ off: 'bad request' }, 400);
  let asked: { room?: unknown; id?: unknown } | null = null;
  try {
    const text = await request.text();
    if (text.length <= MAX_BODY) asked = JSON.parse(text);
  } catch {
    // no JSON
  }
  const { room, id } = asked ?? {};
  if (typeof room !== 'string' || !ROOM.test(room) || typeof id !== 'string' || !ID.test(id)) return json({ off: 'bad request' }, 400);
  try {
    const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(env.ROOM_RECEIPT_KEY.trim()), (byte) => byte.charCodeAt(0)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const t = Date.now();
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(receiptText(room, id, t)));
    return json({ t, s: toBase64Url(new Uint8Array(signature)) });
  } catch {
    // never the key's text, nor what WebCrypto says of it
    console.error('receipt: ROOM_RECEIPT_KEY is no PKCS #8 key on P-256');
    return json({ off: 'not set up' });
  }
}
