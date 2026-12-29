import { fromBase64Url, toBase64Url } from './webpush';

/**
 * Who a browser is in a tournament. Trystero's peer ids are whatever a browser writes into its
 * signaling, so anyone could answer as another Host. Every page therefore makes a key of its own
 * (ECDSA P-256, its private half never leaves WebCrypto, nothing of it is kept), its id is the
 * hash of that key, and the first thing two browsers do on a new connection is to sign it for
 * each other (see TrysteroTransport): both keys, both nonces, the room and the two ends'
 * certificates of this very connection. A browser between two others ends each connection with
 * a certificate of its own, so a signature it passes on fits no other connection.
 */

const CURVE = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGNING = { name: 'ECDSA', hash: 'SHA-256' };
/** The characters of an id: a ship's id carries it between colons (see ownerOf in net/session). */
const ID_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** An id's length: some 119 bits of the key's hash, far beyond finding another key with the same. */
const ID_LENGTH = 20;
/** A public key as the browsers send it: the 65 bytes of a point on the curve in base64url. */
const KEY_TEXT = /^[\w-]{87}$/;
/** A signature: 64 bytes in base64url. */
const SIGNATURE_TEXT = /^[\w-]{86}$/;
/** A nonce: 16 random bytes in base64url. */
const NONCE_TEXT = /^[\w-]{22}$/;

export interface Identity {
  readonly id: string;
  /** The public key as the other browsers get it. */
  readonly key: string;
  sign(text: string): Promise<string>;
}

const encoder = new TextEncoder();

/** The id that goes with a public key. */
export async function idOf(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(key)));
  return Array.from(hash.subarray(0, ID_LENGTH), (byte) => ID_CHARACTERS[byte % ID_CHARACTERS.length]).join('');
}

/** A new key and its id. */
export async function newIdentity(): Promise<Identity> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ['sign', 'verify']);
  const key = toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  return {
    id: await idOf(key),
    key,
    sign: async (text) => toBase64Url(new Uint8Array(await crypto.subtle.sign(SIGNING, pair.privateKey, encoder.encode(text)))),
  };
}

let own: Promise<Identity> | null = null;
/** This page's identity, the same in every room it opens. */
export const ownIdentity = () =>
  (own ??= newIdentity().catch((error) => {
    // the next attempt makes a new one
    own = null;
    throw error;
  }));

/** Whether `signature` is the one of `key`'s owner under `text`. */
export async function signedBy(key: string, text: string, signature: unknown): Promise<boolean> {
  if (typeof signature !== 'string' || !SIGNATURE_TEXT.test(signature)) return false;
  try {
    const imported = await crypto.subtle.importKey('raw', fromBase64Url(key), CURVE, false, ['verify']);
    return await crypto.subtle.verify(SIGNING, imported, fromBase64Url(signature), encoder.encode(text));
  } catch {
    // no point on the curve
    return false;
  }
}

/** What a browser says first on a connection: its key and a nonce for the other to sign. */
export type Hello = { k: string; n: string };

/** A hello as it arrived, or null. */
export function helloFrom(x: unknown): Hello | null {
  const { k, n } = (x ?? {}) as Partial<Record<keyof Hello, unknown>>;
  return typeof k === 'string' && KEY_TEXT.test(k) && typeof n === 'string' && NONCE_TEXT.test(n) ? { k, n } : null;
}

export const newNonce = () => toBase64Url(crypto.getRandomValues(new Uint8Array(16)));

/** The certificates a session description names (`a=fingerprint`), each once and in one order: browsers write them once or once for each medium. Empty without any. */
export function certificates(sdp: string | undefined): string {
  const found = (sdp ?? '').matchAll(/^a=fingerprint:(\S+) (\S+)\s*$/gim);
  return [...new Set(Array.from(found, ([, hash, print]) => `${hash} ${print}`.toLowerCase()))].sort().join(',');
}

/** One end of a connection: what it said first, and its certificates. */
export type End = { hello: Hello; certificates: string };

/** What the browser at `signer` signs for the one at `other`. */
export const statement = (app: string, room: string, signer: End, other: End) =>
  JSON.stringify([app, room, signer.hello.k, signer.hello.n, signer.certificates, other.hello.k, other.hello.n, other.certificates]);
