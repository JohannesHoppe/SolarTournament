import { toBase64Url } from '../net/webpush';

const text = new TextEncoder();
/** A JSON value as a part of a token (base64url). */
export const part = (value: unknown) => toBase64Url(text.encode(JSON.stringify(value)));

/**
 * A Cloudflare Access team of its own, `name`: its key pair, its keys as Access serves them at
 * `https://<name>.cloudflareaccess.com/cdn-cgi/access/certs` (anything else answers 404), and
 * tokens signed with its key, under a key id of choice.
 */
export async function team(name = 'haushoppe', kid = 'k1') {
  const pair = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid };
  const certs = async (url: string) => (url === `https://${name}.cloudflareaccess.com/cdn-cgi/access/certs` ? Response.json({ keys: [jwk] }) : new Response(null, { status: 404 }));
  const sign = async (claims: Record<string, unknown>, keyId = kid, alg = 'RS256') => {
    const unsigned = `${part({ alg, kid: keyId })}.${part(claims)}`;
    return `${unsigned}.${toBase64Url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, text.encode(unsigned))))}`;
  };
  return { jwk, certs, sign };
}
