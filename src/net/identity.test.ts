import { describe, expect, it } from 'vitest';
import { certificates, helloFrom, idOf, newIdentity, newNonce, ownIdentity, signedBy } from './identity';

describe("a browser's identity", () => {
  it('is the hash of its key: twenty letters and digits, the same for a key every time, another for another', async () => {
    const [a, b] = [await newIdentity(), await newIdentity()];
    expect(a.id).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(await idOf(a.key)).toBe(a.id);
    expect(b.id).not.toBe(a.id);
    // one for the page, in every room
    expect(await ownIdentity()).toBe(await ownIdentity());
  });

  it('is proven by its signature under the very text, and by nothing else', async () => {
    const [a, b] = [await newIdentity(), await newIdentity()];
    const signature = await a.sign('text');
    expect(await signedBy(a.key, 'text', signature)).toBe(true);
    expect(await signedBy(a.key, 'other text', signature)).toBe(false);
    expect(await signedBy(b.key, 'text', signature)).toBe(false);
    for (const no of [undefined, 7, '', 'x'.repeat(5000)]) expect(await signedBy(a.key, 'text', no)).toBe(false);
    // a key that is no point on the curve
    expect(await signedBy('A'.repeat(87), 'text', signature)).toBe(false);
  });

  it('says hello with a key and a nonce of the right form only', async () => {
    const { key } = await newIdentity();
    const hello = { k: key, n: newNonce() };
    expect(helloFrom({ ...hello, more: 1 })).toEqual(hello);
    for (const no of [null, 'text', {}, { k: key }, { ...hello, k: `${key}A` }, { ...hello, n: '' }, { ...hello, n: 5 }]) expect(helloFrom(no)).toBeNull();
  });

  it('reads the certificates of a connection alike however its description writes them', () => {
    const once = 'v=0\r\na=fingerprint:sha-256 AB:CD\r\nm=application\r\n';
    const each = 'v=0\nm=audio\na=fingerprint:SHA-256 ab:cd\nm=application\na=fingerprint:sha-256 AB:CD\n';
    expect(certificates(once)).toBe('sha-256 ab:cd');
    expect(certificates(each)).toBe(certificates(once));
    expect(certificates('a=fingerprint:sha-256 02\na=fingerprint:sha-256 01')).toBe('sha-256 01,sha-256 02');
    for (const none of [undefined, '', 'v=0']) expect(certificates(none)).toBe('');
  });
});
