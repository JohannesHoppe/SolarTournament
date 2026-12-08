import { checkSubscription, CALL_WRITES, DAILY_READS, DAILY_WRITES, handle, MAX_SUBSCRIPTIONS, onRequestGet, onRequestPost, OPEN_CAP, PUSH_BATCH, PUSH_GAP, refusalReason, sendAll, SUBREQUESTS, UNCOUNTED_READS, WORKERS_REQUESTS, type D1Like, type Target } from '../../functions/push';
import { LOCALES } from '../i18n/i18n';
import { pushText } from '../net/pushtext';
import { encryptPush, freshKeys, fromBase64Url, MAX_MESSAGE, pushRequest, RECORD_SIZE, toBase64Url, vapidToken, type Vapid } from '../net/webpush';
import { keyChanged, notifiedOn, OFF_CURVE, POINT, pushStore, quietly, RFC, sqliteD1, subscription, TEST_KEY } from '../test/push';
import { ALL, type Truth } from './truth';

const RFC_KEYS = { p256dh: RFC.uaPublic, auth: RFC.auth };

/** Whether the game's code encrypts RFC 8291's example to its header and ciphertext. */
const matchesRfc = async () => {
  const body = await encryptPush(fromBase64Url(RFC.plaintext), RFC_KEYS, { publicKey: fromBase64Url(RFC.asPublic), privateKey: fromBase64Url(RFC.asPrivate) }, fromBase64Url(RFC.salt));
  return toBase64Url(body.slice(0, 86)) === RFC.header && toBase64Url(body.slice(86)) === RFC.ciphertext ? 'RFC 8291’s example to the byte' : 'differs from RFC 8291’s example';
};

const vapid = async (): Promise<Vapid> => ({ keys: await freshKeys(), subject: 'https://solartournament.games' });
const NOW = 1_800_000_000;
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/1';
/** A VAPID token's header and claims. */
async function token() {
  const signer = await vapid();
  const jwt = await vapidToken(ENDPOINT, signer, NOW);
  const [head, claims, signature] = jwt.split('.');
  const json = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64Url(part))) as Record<string, unknown>;
  return { signer, jwt, head: json(head), claims: json(claims), signature: fromBase64Url(signature), signed: `${head}.${claims}` };
}
/** The headers of a push the game sends. */
async function headers() {
  const signer = await vapid();
  const { init } = await pushRequest({ endpoint: ENDPOINT, keys: RFC_KEYS }, 'A tournament is open', signer, await vapidToken(ENDPOINT, signer, NOW));
  return { signer, headers: init.headers as Record<string, string>, body: init.body as Uint8Array };
}

/** What becomes of a subscription the push service answered `status`, and how often it was posted to. */
async function answered(status: number): Promise<string> {
  const { store, subs } = pushStore();
  const target: Target = { ...subscription(1), locale: 'en', id: 0 };
  await store.subscribe(target, 'en', 1, 0);
  let posts = 0;
  await quietly(async () => sendAll(store, [target], 1, await vapid(), NOW, async () => (posts++, new Response(null, { status }))));
  const kept = subs().size === 1 ? 'kept' : 'forgotten';
  return status === 429 ? `${kept}, ${posts === 1 ? 'not retried' : `posted ${posts} times`}` : status < 300 ? (kept === 'kept' ? 'success' : 'forgotten') : kept;
}

/** The VAPID tokens of pushes to one push service: in one call, in a later call while it holds, or past half its life. */
async function tokens(variant: string): Promise<string> {
  const { store } = pushStore();
  const signer = await vapid();
  const seen: string[] = [];
  const post = async (_url: string | URL | Request, init?: RequestInit) => (seen.push(/t=([^,]+)/.exec((init?.headers as Record<string, string>).Authorization)![1]), new Response(null, { status: 201 }));
  const targets: Target[] = [1, 2, 3].map((n) => ({ ...subscription(n), locale: 'en', id: n }));
  await sendAll(store, targets, 1, signer, NOW, post);
  if (variant === 'within one call') return new Set(seen).size === 1 ? 'one token' : `${new Set(seen).size} tokens`;
  await sendAll(store, targets, 1, signer, NOW + (variant === 'a later call within its life' ? 3600 : 7 * 3600), post);
  return new Set(seen).size === 1 ? 'one token' : 'signed anew';
}

/** A free plan's call that sends: D1's calls and the pushes together, its tables brought up to date first and every push of it found gone. */
async function subrequests(): Promise<string> {
  const { store, sql, counted } = pushStore();
  for (let i = 0; i < PUSH_BATCH; i++) await handle(store, { subscribe: subscription(i), locale: 'en' }, 0);
  sql.exec('DROP INDEX subscriptions_site; ALTER TABLE days DROP COLUMN reads');
  counted.calls = 0;
  const answer = await handle(store, { open: 'room-one-aaaaaa' }, 1000);
  let posts = 0;
  await sendAll(store, answer.send ?? [], 1, await vapid(), 1000, async () => (posts++, new Response(null, { status: 410 })));
  return posts === PUSH_BATCH && counted.calls + posts <= SUBREQUESTS ? `${PUSH_BATCH} pushes within ${SUBREQUESTS}` : `${counted.calls + posts} requests`;
}

/** Rows written as D1 reports them, against what the day's budget counts. */
async function writesCounted(): Promise<string> {
  const d1 = sqliteD1();
  let reported = 0;
  const db: D1Like = {
    prepare: (query) => d1.db.prepare(query),
    async batch(statements) {
      const results = await d1.db.batch(statements);
      reported += results.reduce((sum, result) => sum + (result.meta?.rows_written ?? 0), 0);
      return results;
    },
  };
  const { store, days } = pushStore(undefined, TEST_KEY, { ...d1, db });
  await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
  await handle(store, { open: 'room-one-aaaaaa' }, 1000);
  const counted = days().get('1970-01-01')?.writes ?? 0;
  // each counting statement adds its own row and an index row, 2, beside what it reports
  return counted >= reported ? 'all D1 reports, and the counter’s own' : `${counted} of ${reported}`;
}

const SERVICE_HOSTS: Record<string, string> = {
  'Google (FCM)': 'fcm.googleapis.com',
  'Mozilla (updates.push.services.mozilla.com)': 'updates.push.services.mozilla.com',
  'Mozilla (push.services.mozilla.com)': 'push.services.mozilla.com',
  'Mozilla (updates-push.services.mozaws.net)': 'updates-push.services.mozaws.net',
  'Apple (*.push.apple.com)': 'web.push.apple.com',
  'Microsoft (*.notify.windows.com)': 'wns2-par02p.notify.windows.com',
  'any other host': 'push.example.net',
};

export const TRUTHS: Truth[] = [
  {
    id: 'WP-01',
    requirement: 'a new P-256 ECDH key pair for every message',
    source: 'RFC 8291 §3.1: "When sending a push message, the application server also generates a new ECDH key pair on the same P-256 curve."',
    expected: { [ALL]: 'a fresh key every message' },
    check: async () => {
      const [a, b] = [await encryptPush(new Uint8Array([1]), RFC_KEYS), await encryptPush(new Uint8Array([1]), RFC_KEYS)];
      return toBase64Url(a.slice(21, 86)) !== toBase64Url(b.slice(21, 86)) ? 'a fresh key every message' : 'a key used twice';
    },
  },
  {
    id: 'WP-02',
    requirement: 'a random 16-octet salt for every message, never reused with the same keying material',
    source: 'RFC 8291 §3.4: "salt = random(16)"; RFC 8188 §2.1: "The same \'salt\' parameter value MUST NOT be reused for two different payload bodies that have the same input-keying material"',
    expected: { [ALL]: 'a fresh salt every message' },
    check: async () => {
      const [a, b] = [await encryptPush(new Uint8Array([1]), RFC_KEYS), await encryptPush(new Uint8Array([1]), RFC_KEYS)];
      return toBase64Url(a.slice(0, 16)) !== toBase64Url(b.slice(0, 16)) && a.slice(0, 16).length === 16 ? 'a fresh salt every message' : 'a salt used twice';
    },
  },
  {
    id: 'WP-03',
    requirement: 'IKM = HKDF(auth, ecdh_secret, "WebPush: info" 0x00 ua_public as_public, 32)',
    source: 'RFC 8291 §3.3, §3.4: "key_info = \\"WebPush: info\\" || 0x00 || ua_public || as_public"',
    expected: { [ALL]: 'RFC 8291’s example to the byte' },
    check: matchesRfc,
  },
  {
    id: 'WP-04',
    requirement: 'CEK = HKDF(salt, IKM, "Content-Encoding: aes128gcm" 0x00, 16)',
    source: 'RFC 8188 §2.2: "cek_info = \\"Content-Encoding: aes128gcm\\" || 0x00"',
    expected: { [ALL]: 'RFC 8291’s example to the byte' },
    check: matchesRfc,
  },
  {
    id: 'WP-05',
    requirement: 'NONCE = HKDF(salt, IKM, "Content-Encoding: nonce" 0x00, 12), SEQ 0 for the one record',
    source: 'RFC 8188 §2.3; RFC 8291 §3.4: "this omits the exclusive-OR … since push messages contain only a single record"',
    expected: { [ALL]: 'RFC 8291’s example to the byte' },
    check: matchesRfc,
  },
  {
    id: 'WP-06',
    requirement: 'AEAD_AES_128_GCM with no additional data and a 16-octet tag',
    source: 'RFC 8188 §2: "The additional data passed to each invocation of AEAD_AES_128_GCM is a zero-length octet sequence."',
    expected: { [ALL]: 'RFC 8291’s example to the byte' },
    check: matchesRfc,
  },
  {
    id: 'WP-07',
    requirement: 'a single record, its padding delimiter 0x02',
    source: 'RFC 8291 §4: "An application server MUST encrypt a push message with a single record."; RFC 8188 §2: "The last record uses a padding delimiter octet set to the value 2"',
    expected: { [ALL]: 'one record: header, message, delimiter, tag' },
    check: async () => ((await encryptPush(new Uint8Array(10), RFC_KEYS)).length === 86 + 10 + 1 + 16 ? 'one record: header, message, delimiter, tag' : 'more than one record'),
  },
  {
    id: 'WP-08',
    requirement: 'the plaintext fits the record and the body a push service must take, and what Mozilla delivers through a bridge (2744 bytes), in every language; a longer message is refused before it is sent',
    source: 'RFC 8291 §4 ("at most, 3993 octets of plaintext"; rs greater than plaintext, delimiter and tag); https://mozilla-services.github.io/autopush-rs/http.html "data may be limited to only 2744 bytes instead of the normal 4096 bytes"',
    expected: { en: 'under 2744 bytes', de: 'under 2744 bytes', es: 'under 2744 bytes', fr: 'under 2744 bytes', 'a longer message': 'refused' },
    check: async (variant) => {
      if (variant === 'a longer message') return encryptPush(new Uint8Array(MAX_MESSAGE + 1), RFC_KEYS).then(() => 'sent', () => 'refused');
      const bytes = new TextEncoder().encode(JSON.stringify(pushText(variant as (typeof LOCALES)[number], OPEN_CAP))).length;
      return bytes < MAX_MESSAGE && MAX_MESSAGE + 1 + 16 < RECORD_SIZE ? `under ${MAX_MESSAGE} bytes` : `${bytes} bytes`;
    },
  },
  {
    id: 'WP-09',
    requirement: 'header: salt (16), rs (uint32, network order, at least 18), idlen 65, keyid the uncompressed key (0x04 …): 86 octets',
    source: 'RFC 8188 §2.1 ("| salt (16) | rs (4) | idlen (1) | keyid (idlen) |"; "Record sizes smaller than 18 are invalid"); RFC 8291 §4 ("a 65-octet sequence that starts with a 0x04 octet")',
    expected: { [ALL]: 'rs 4096, idlen 65, keyid 0x04…, 86 octets' },
    check: async () => {
      const body = await encryptPush(new Uint8Array(1), RFC_KEYS);
      const rs = new DataView(body.buffer).getUint32(16);
      return `rs ${rs}, idlen ${body[20]}, keyid 0x0${body[21]}…, ${21 + body[20]} octets`;
    },
  },
  {
    id: 'WP-10',
    requirement: 'Content-Encoding exactly aes128gcm',
    source: 'RFC 8291 §4: "The Content-Encoding header field therefore has exactly one value, which is \'aes128gcm\'."',
    expected: { [ALL]: 'aes128gcm' },
    check: async () => (await headers()).headers['Content-Encoding'],
  },
  {
    id: 'WP-11',
    requirement: 'the UA public key (p256dh) must be a point on P-256 before it is used',
    source: 'RFC 8291 §7: "The user agent and application MUST verify that the public key they receive is on the P-256 curve."',
    expected: { 'a point on the curve': 'taken', 'off the curve': 'refused' },
    check: async (variant) => ((await checkSubscription({ ...subscription(1), keys: { ...subscription(1).keys, p256dh: variant === 'off the curve' ? OFF_CURVE : POINT } })) ? 'taken' : 'refused'),
  },
  {
    id: 'WP-12',
    requirement: 'the auth secret is 16 octets',
    source: 'RFC 8291 §3.2: "A user agent MUST generate and provide a hard-to-guess sequence of 16 octets"',
    expected: { '16 octets': 'taken', '15 octets': 'refused' },
    check: async (variant) => ((await checkSubscription({ ...subscription(1), keys: { p256dh: POINT, auth: toBase64Url(new Uint8Array(variant === '16 octets' ? 16 : 15)) } })) ? 'taken' : 'refused'),
  },
  {
    id: 'WP-13',
    requirement: 'the subscription reaches the server over an authenticated, confidential channel',
    source: 'RFC 8291 §2.1: "An application MUST use an authenticated, confidentiality-protected communications medium for this purpose."',
    expected: { [ALL]: 'https only' },
    external: 'Cloudflare answers http:// on the game’s domains with a redirect to https (a setting of the zone); checked by a HEAD of http://solartournament.games/push',
  },
  {
    id: 'WP-14',
    requirement: 'the push endpoint uses https',
    source: 'RFC 8030 §8: "All URIs therefore use the \'https\' scheme."',
    expected: { https: 'taken', http: 'refused' },
    check: async (variant) => ((await checkSubscription({ ...subscription(1), endpoint: `${variant}://fcm.googleapis.com/fcm/send/1` })) ? 'taken' : 'refused'),
  },
  {
    id: 'WP-15',
    requirement: 'the JWT’s aud is the origin of the push resource',
    source: 'RFC 8292 §2: "An \'aud\' (Audience) claim in the token MUST include the Unicode serialization of the origin (Section 6.1 of [RFC6454]) of the push resource URL."',
    expected: { [ALL]: 'https://fcm.googleapis.com' },
    check: async () => String((await token()).claims.aud),
  },
  {
    id: 'WP-16',
    requirement: 'exp included, at most 24 hours ahead',
    source: 'RFC 8292 §2: "An \'exp\' (Expiry) claim MUST be included … MUST NOT be more than 24 hours from the time of the request."',
    expected: { [ALL]: '12 h ahead' },
    check: async () => `${(Number((await token()).claims.exp) - NOW) / 3600} h ahead`,
  },
  {
    id: 'WP-17',
    requirement: 'sub a contact URI (mailto: or https:); Mozilla requires one, Apple refuses one that is no URL',
    source: 'RFC 8292 §2.1: "The \'sub\' claim SHOULD include a contact URI … either a \'mailto:\' … or an \'https:\' URI"; autopush HTTP API ("must contain a sub field"); Apple, BadJwtToken ("The JWT subject claim isn’t a URL or mailto:")',
    expected: { [ALL]: 'https://solartournament.games' },
    check: async () => String((await token()).claims.sub),
  },
  {
    id: 'WP-18',
    requirement: 'a JWS signed with ES256, header {typ: JWT, alg: ES256}, base64url without padding',
    source: 'RFC 8292 §2 ("MUST use ECDSA on the NIST P-256 curve … \'ES256\'"); RFC 7515 §2 Base64url ("with all trailing \'=\' characters omitted")',
    expected: { [ALL]: 'ES256, verified, unpadded' },
    check: async () => {
      const { signer, jwt, head, signature, signed } = await token();
      const key = await crypto.subtle.importKey('raw', signer.keys.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const verified = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, signature, new TextEncoder().encode(signed));
      return `${head.alg}, ${verified ? 'verified' : 'not verified'}, ${jwt.includes('=') ? 'padded' : 'unpadded'}`;
    },
  },
  {
    id: 'WP-19',
    requirement: 'the signing key differs from the key exchange’s',
    source: 'RFC 8292 §3.2: "An application server MUST select a different private key for the key exchange [RFC8291] and signing the authentication token."',
    expected: { [ALL]: 'different keys' },
    check: async () => {
      const { signer, body } = await headers();
      return toBase64Url(body.slice(21, 86)) !== toBase64Url(signer.keys.publicKey) ? 'different keys' : 'one key';
    },
  },
  {
    id: 'WP-20',
    requirement: 'Authorization: vapid t=<JWT>, k=<uncompressed public key, base64url>',
    source: 'RFC 8292 §3, §3.1, §3.2 (example "Authorization: vapid t=…, k=…")',
    expected: { [ALL]: 'vapid t=<jwt>, k=<key>' },
    check: async () => {
      const { signer, headers: h } = await headers();
      return h.Authorization.replace(/t=[\w-]+\.[\w-]+\.[\w-]+/, 't=<jwt>').replace(toBase64Url(signer.keys.publicKey), '<key>');
    },
  },
  {
    id: 'WP-21',
    requirement: 'the code encrypts RFC 8291’s example to its very bytes',
    source: 'RFC 8291 §5 and Appendix A',
    expected: { [ALL]: 'RFC 8291’s example to the byte' },
    check: matchesRfc,
  },
  {
    id: 'WP-22',
    requirement: 'a TTL header, a positive number of seconds',
    source: 'RFC 8030 §5.2: "An application server MUST include the TTL (Time-To-Live) header field"; Apple, BadTtl ("missing or isn’t a positive number")',
    expected: { [ALL]: '600' },
    check: async () => (await headers()).headers.TTL,
  },
  {
    id: 'WP-23',
    requirement: 'Urgency one of very-low, low, normal, high (MAY; high illustrated for time-sensitive alerts)',
    source: 'RFC 8030 §5.3 ("urgency-option = (\'very-low\' / \'low\' / \'normal\' / \'high\')"; Table 1 illustrative); Apple ("To attempt to deliver the notification immediately, specify high")',
    expected: { [ALL]: 'normal' },
    check: async () => (await headers()).headers.Urgency,
  },
  {
    id: 'WP-24',
    requirement: 'Topic optional, at most 32 base64url characters',
    source: 'RFC 8030 §5.4',
    expected: { [ALL]: 'none' },
    check: async () => (await headers()).headers.Topic ?? 'none',
  },
  {
    id: 'WP-25',
    requirement: '201 Created: the message was accepted',
    source: 'RFC 8030 §5: "A 201 (Created) response indicates that the push message was accepted."',
    expected: { [ALL]: 'success' },
    check: () => answered(201),
  },
  {
    id: 'WP-26',
    requirement: '404 (expired) and 410 (gone): the subscription is not used again',
    source: 'RFC 8030 §7.3: "A push service MUST return a 404 (Not Found) status code if an application server attempts to send a push message to an expired push message subscription."; autopush 404 "Push subscription is invalid.", 410 "Push subscription is no longer available."; Apple 410 "The device token has expired."',
    expected: { '404': 'forgotten', '410': 'forgotten' },
    check: (variant) => answered(Number(variant)),
  },
  {
    id: 'WP-27',
    requirement: '429: too many requests; the push service SHOULD say Retry-After',
    source: 'RFC 8030 §8.4',
    expected: { [ALL]: 'kept, not retried' },
    check: () => answered(429),
  },
  {
    id: 'WP-28',
    requirement: 'a push service must take a body of 4096 bytes or less',
    source: 'RFC 8030 §7.2: "Push services MUST NOT return a 413 status code in responses to an entity body that is 4096 bytes or less in size."',
    expected: { [ALL]: 'under 4096 bytes' },
    check: async () => {
      const longest = Math.max(...LOCALES.map((locale) => new TextEncoder().encode(JSON.stringify(pushText(locale, OPEN_CAP))).length));
      return (await encryptPush(new Uint8Array(longest), RFC_KEYS)).length <= 4096 ? 'under 4096 bytes' : 'over 4096 bytes';
    },
  },
  {
    id: 'WP-29',
    requirement: '400, 401, 403 describe the request (a VAPID token, a header), not the subscription: it is kept',
    source: 'RFC 8292 §2 ("MAY reject a request with a 403 … if the JWT signature or its claims are invalid"), §4.2 ("401 … if the authentication is absent; a 403 … if authentication is invalid")',
    expected: { '400': 'kept', '401': 'kept', '403': 'kept' },
    check: (variant) => answered(Number(variant)),
  },
  {
    id: 'WP-30',
    requirement: 'the server remembers the key a subscription was made for; one made for another key draws no push and is forgotten, its browser told to subscribe anew',
    source: 'RFC 8292 §4.2: "Application servers need to remember the key that was used when requesting the creation of a subscription." and "An application server that needs to replace its signing key needs to request the creation of a new subscription"',
    expected: { [ALL]: 'remembered; another key’s not pushed, forgotten, told null' },
    check: async () => {
      const { old, now } = await keyChanged();
      const remembered = old.subs().get(subscription(1).endpoint)?.vapid === old.store.key;
      const told = (await handle(now.store, { status: subscription(1).endpoint }, 1)).body as { from: unknown };
      const sent = (await handle(now.store, { open: 'room-one-aaaaaa' }, 1000)).send ?? [];
      let posts = 0;
      await quietly(async () => sendAll(now.store, sent, 1, await vapid(), 1000, async () => (posts++, new Response(null, { status: 201 }))));
      return `${remembered ? 'remembered' : 'not remembered'}; another key’s ${posts ? 'pushed' : 'not pushed'}, ${now.subs().size ? 'kept' : 'forgotten'}, told ${told.from}`;
    },
  },
  {
    id: 'WP-31',
    requirement: 'a VAPID token used again while it holds, never signed anew more often than once an hour (Apple)',
    source: 'RFC 8292 §5: "Application servers are therefore encouraged to reuse tokens"; Apple, Sending web push notifications in web apps and browsers: "Don’t refresh your JWT more frequently than once per hour."',
    expected: { 'within one call': 'one token', 'a later call within its life': 'one token', 'past half its life (6 h)': 'signed anew' },
    check: tokens,
  },
  {
    id: 'WP-32',
    requirement: 'the logs never reveal a subscription’s endpoint',
    source: 'RFC 8030 §8.5: "Server request logs can reveal subscription-related URIs"',
    expected: { [ALL]: 'no endpoint in the log' },
    check: async () => {
      const { store } = pushStore();
      const target: Target = { ...subscription(1), locale: 'en', id: 0 };
      const log = await quietly(async () => sendAll(store, [target], 1, await vapid(), NOW, async (url) => new Response(JSON.stringify({ reason: 'BadJwtToken', message: String(url) }), { status: 403 })));
      return log.includes('fcm.googleapis.com') ? 'the endpoint logged' : 'no endpoint in the log';
    },
  },
  {
    id: 'WP-33',
    requirement: 'pushes go only to the push services the browsers use, by the hosts their documentation names; never to an address someone else names',
    source:
      'https://mozilla-services.github.io/autopush-rs/http.html (the endpoint "should be considered \\"opaque\\"", examples on updates.push.services.mozilla.com, push.services.mozilla.com and updates-push.services.mozaws.net); Apple: "allow access for https://*.push.apple.com"; Google FCM and Microsoft WNS: UNBELEGT (no page of theirs names the hosts; fcm.googleapis.com and *.notify.windows.com as Chrome and Edge hand them out)',
    expected: Object.fromEntries(Object.keys(SERVICE_HOSTS).map((variant) => [variant, variant === 'any other host' ? 'refused' : 'taken'])),
    check: async (variant) => ((await checkSubscription({ ...subscription(1), endpoint: `https://${SERVICE_HOSTS[variant]}/wpush/abc` })) ? 'taken' : 'refused'),
  },
  {
    id: 'WP-34',
    requirement: 'the Content-Type of an aes128gcm body is not prescribed',
    source: 'RFC 8291 §5 (its example sends none); RFC 8030 §5',
    expected: { [ALL]: 'application/octet-stream' },
    check: async () => (await headers()).headers['Content-Type'],
  },
  {
    id: 'WP-35',
    requirement: 'the browser subscribes with userVisibleOnly and the VAPID key, and the service worker shows a notification for every push',
    source: 'RFC 8292 §4.1 ("An application might use the Push API [API] to provide the user agent with a public key"); W3C Push API: UNBELEGT (not read)',
    expected: { [ALL]: 'userVisibleOnly, a notification for every push' },
    external: 'PushManager exists only in a browser (src/net/push.ts subscribes with userVisibleOnly: true); the service worker’s showNotification is checked in src/net/pushsw.test.ts',
  },
  {
    id: 'WP-36',
    requirement: 'the JWS signature is exactly 64 octets (R || S)',
    source: 'RFC 7518 §3.4: "The JWS Signature value MUST be a 64-octet sequence."',
    expected: { [ALL]: '64 octets' },
    check: async () => `${(await token()).signature.length} octets`,
  },
  {
    id: 'WP-37',
    requirement: 'the JWT’s claims kept small',
    source: 'RFC 8292 §2.2: "the size of additional claims SHOULD be kept as small as possible"',
    expected: { [ALL]: 'aud, exp, sub' },
    check: async () => Object.keys((await token()).claims).join(', '),
  },
  {
    id: 'WP-38',
    requirement: 'no flood of pushes that would make a push service end the subscriptions: one notification a site every PUSH_GAP',
    source: 'RFC 8030 §8.4: "A push service or user agent MAY also terminate subscriptions (Section 7.3) that receive too many push messages."',
    expected: { [ALL]: 'one notification in 900 s' },
    check: async () => {
      const { store } = pushStore();
      await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
      let sent = 0;
      for (let i = 0; i < 6; i++) if ((await handle(store, { open: `room-${i}-aaaaaa` }, 1000 + i * 100, `source-${i}`)).send) sent++;
      return `${sent === 1 ? 'one notification' : `${sent} notifications`} in ${PUSH_GAP} s`;
    },
  },
  {
    id: 'WP-39',
    requirement: 'a refusal’s reason (Apple’s reason, Mozilla’s errno) is logged, so a refusal that hits every subscriber can be told',
    source: 'Apple, Sending web push notifications: the response "reason" key (BadJwtToken, BadWebPushRequest, BadAuthorizationHeader, BadVapidPublicKey); autopush HTTP API: errno, error, message',
    expected: { Apple: 'BadJwtToken', Mozilla: '109 Unauthorized' },
    check: (variant) => refusalReason(variant === 'Apple' ? '{"reason":"BadJwtToken"}' : '{"code":401,"errno":109,"error":"Unauthorized"}'),
  },
  {
    id: 'WP-40',
    requirement: 'the WebCrypto of Cloudflare’s Workers refuses a point off P-256 on its raw import, as Node’s does',
    source: 'RFC 8291 §7; Cloudflare Workers Web Crypto: UNBELEGT (its handling of off-curve points is not documented)',
    expected: { [ALL]: 'refused' },
    external: 'Node’s WebCrypto (the tests) refuses it (WP-11); the Workers runtime was not run here',
  },
  {
    id: 'PF-01',
    requirement: 'rows written counted as D1 counts them (index rows included), the day’s budget half of the free 100,000',
    source: 'https://developers.cloudflare.com/d1/platform/pricing/ ("Rows written | 100,000 / day"; "Indexes will add an additional written row when writes include the indexed column"; "Every query returns a meta object that contains a total count of the rows read (rows_read) and rows written (rows_written)"); was CF-D1-1',
    expected: { [ALL]: 'all D1 reports, and the counter’s own; 50,000 of 100,000' },
    check: async () => `${await writesCounted()}; ${DAILY_WRITES.toLocaleString('en')} of 100,000`,
  },
  {
    id: 'PF-02',
    requirement: 'a daily budget of rows read; no call reads a table whole to take a subscription; the calls not counted bounded by the requests a day',
    source: 'https://developers.cloudflare.com/d1/platform/pricing/ ("Rows read | 5 million / day"; "a SELECT * FROM table as a full table scan, this would count as 5,000 rows read"); https://developers.cloudflare.com/workers/platform/limits/ ("daily request limit of 100,000 requests"); was CF-D1-2, MISS-D1-FULL-READS',
    expected: { 'reads spent': 'refused', 'subscribing with the table full': 'no table read whole', 'all calls together': 'at most 3,000,000 of 5,000,000' },
    check: async (variant) => {
      const { store, sql, queries, scans, spent } = pushStore();
      if (variant === 'reads spent') {
        await spent('1970-01-01', 0, DAILY_READS);
        return (await handle(store, { open: 'room-one-aaaaaa' }, 1000)).status === 503 ? 'refused' : 'read on';
      }
      if (variant === 'subscribing with the table full') {
        await handle(store, { subscribe: subscription(0), locale: 'en' }, 0);
        sql.prepare("UPDATE state SET value = ? WHERE key = 'subscribers'").run(MAX_SUBSCRIPTIONS);
        const from = queries.length;
        const full = (await handle(store, { subscribe: subscription(1), locale: 'en' }, 0)).status === 503;
        return full && scans(from).length === 0 ? 'no table read whole' : `read whole: ${scans(from).join(', ')}`;
      }
      return `at most ${(DAILY_READS + WORKERS_REQUESTS * UNCOUNTED_READS).toLocaleString('en')} of 5,000,000`;
    },
  },
  {
    id: 'PF-03',
    requirement: 'no statements beyond the call’s own: the tables made only where a statement finds them missing',
    source: 'https://developers.cloudflare.com/d1/platform/limits/ ("Queries per Worker invocation … 50 (Free)"; "a db.batch() call counts as a single query"); was CF-D1-3',
    expected: { [ALL]: 'no DDL once the tables stand' },
    check: async () => {
      const { store, queries } = pushStore();
      await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
      const from = queries.length;
      await handle(store, { subscribe: subscription(2), locale: 'en' }, 0);
      return queries.slice(from).some((query) => /^\s*(CREATE|ALTER|PRAGMA)/i.test(query)) ? 'DDL on every call' : 'no DDL once the tables stand';
    },
  },
  {
    id: 'PF-04',
    requirement: 'the gap between notifications taken in one guarded statement, so two calls at once send one',
    source: 'https://developers.cloudflare.com/d1/sql-api/sql-statements/ ("use a single guarded UPDATE … WHERE … RETURNING … statement instead of separate read and write queries"); was CF-D1-4',
    expected: { [ALL]: 'one notification' },
    check: async () => {
      const { store } = pushStore();
      await handle(store, { subscribe: subscription(1), locale: 'en' }, 0);
      const answers = await Promise.all([handle(store, { open: 'room-one-aaaaaa' }, 1000, 'one'), handle(store, { open: 'room-two-bbbbbb' }, 1000, 'two')]);
      return `${answers.filter((answer) => answer.send).length === 1 ? 'one notification' : 'two notifications'}`;
    },
  },
  {
    id: 'PF-05',
    requirement: 'the database stays under the free 500 MB',
    source: 'https://developers.cloudflare.com/d1/platform/limits/ ("Maximum database size | 10 GB (Workers Paid) / 500 MB (Free)"); was CF-D1-5',
    expected: { [ALL]: 'under 500 MB' },
    check: () => {
      // a subscription's row at its longest (the endpoint at most 1,000 characters, the keys, site, VAPID key, numbers), as much again for each of its two indexes
      const row = 1000 + 100 + 40 + 64 + 100 + 64;
      return (MAX_SUBSCRIPTIONS * row * 3) / 1e6 < 500 ? 'under 500 MB' : 'over 500 MB';
    },
  },
  {
    id: 'PF-06',
    requirement: 'one call within the free plan’s 50 subrequests, D1’s calls and the pushes together',
    source: 'https://developers.cloudflare.com/workers/platform/limits/ ("A subrequest is any request a Worker makes using the Fetch API or to Cloudflare services like R2, KV, or D1."; "Subrequests per invocation | 50"); was CF-WORKERS-1, CF-WORKERS-3, MISS-SUBREQ-D1',
    expected: { [ALL]: '25 pushes within 50' },
    check: subrequests,
  },
  {
    id: 'PF-07',
    requirement: 'a call within the free plan’s 10 ms of CPU',
    source: 'https://developers.cloudflare.com/workers/platform/limits/ ("CPU time per HTTP request | 10 ms"); was CF-WORKERS-2',
    expected: { [ALL]: 'within 10 ms' },
    external: 'CPU time in Cloudflare’s runtime cannot be measured in Node (UNBELEGT: not measured); a batch of 25 pushes signs one token per push service and encrypts 25 messages',
  },
  {
    id: 'PF-08',
    requirement: 'the stages kept apart in one database: a site’s tournaments notify only its subscribers',
    source: 'https://developers.cloudflare.com/pages/functions/wrangler-configuration/ (without [env.preview], preview deployments take the top-level bindings: both stages share PUSH_DB); was CF-WRANGLER-2',
    expected: { production: 'its own subscribers only', 'test stage': 'its own subscribers only' },
    check: (variant) => notifiedOn(variant as 'production'),
  },
  {
    id: 'PF-09',
    requirement: '/push answers only on the game’s own domains, GET as POST',
    source: 'UNBELEGT: the project’s rule (functions/turn.ts HOSTS: "Only the game’s own domains answer (here and at /push)"); was CF-PUSH-HOST-1',
    expected: { 'GET on solartournament.pages.dev': '403', 'POST on solartournament.pages.dev': '403', 'GET on test.solartournament.games': '200' },
    check: async (variant) => {
      const keys = await freshKeys();
      const env = { PUSH_DB: sqliteD1().db, VAPID_PUBLIC_KEY: toBase64Url(keys.publicKey), VAPID_PRIVATE_KEY: toBase64Url(keys.privateKey) };
      const [method, , host] = variant.split(' ');
      const request = new Request(`https://${host}/push`, method === 'POST' ? { method, body: '{}' } : undefined);
      return String((await (method === 'GET' ? onRequestGet : onRequestPost)({ env, request, waitUntil: () => {} })).status);
    },
  },
  {
    id: 'PF-10',
    requirement: 'a Function’s answers carry their own headers: X-Content-Type-Options nosniff on /push',
    source: 'https://developers.cloudflare.com/pages/configuration/headers/ ("Custom headers defined in the _headers file are not applied to responses generated by Pages Functions"); was CF-HDR-3',
    expected: { [ALL]: 'nosniff' },
    check: async () => {
      const answer = await onRequestPost({ env: {}, request: new Request('https://solartournament.games/push', { method: 'POST', body: '{}' }), waitUntil: () => {} });
      return answer.headers.get('x-content-type-options') ?? 'none';
    },
  },
  {
    id: 'PF-11',
    requirement: 'a call starts writing only with room left for all it writes',
    source: 'https://developers.cloudflare.com/d1/platform/pricing/ ("When your account hits the daily read and/or write limits, you will not be able to run queries against D1")',
    expected: { [ALL]: 'refused with less than a call’s writes left' },
    check: async () => {
      const { store, spent } = pushStore();
      await spent('1970-01-01', DAILY_WRITES - CALL_WRITES + 1);
      return (await handle(store, { open: 'room-one-aaaaaa' }, 1000)).status === 503 ? 'refused with less than a call’s writes left' : 'wrote on';
    },
  },
];
