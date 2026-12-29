import { signedBy } from './identity';
import { toBase64Url } from './webpush';

/**
 * Since when a browser is in a room, witnessed by the game's own server (functions/receipt.ts).
 * Who has been in a room longest leads it, and a browser can claim any age and make any number of
 * ids; so each asks for a receipt as it joins: the server signs the room, the browser's id and its
 * own clock, and keeps nothing. The browsers show each other their receipts and go by the times on
 * them alone (see Session.joinedTime). The server learns the room's hash, never its code.
 *
 * What a receipt does not prove is that its holder stayed: whoever was in a room before, kept the
 * page's key and comes back to the same room with a changed client still holds the old time.
 */

/** What the server signed: when (ms, its clock), and its signature. */
export type Receipt = { t: number; s: string };

/** The server's public key (the point on P-256 in base64url); the private one is the secret ROOM_RECEIPT_KEY of the Pages project. */
export const RECEIPT_KEY = 'BIcBTBwWMIpwGt5Y0kI45rA9QxyHTYFgAXR0rvHmFRDF1g_nOxxrn9Cb_K1tC9CN4AnKKPX6e2t1uW2Ma1GmbAc';
export const RECEIPT_PATH = '/receipt';
/** A slow answer is not waited for (ms). */
const PATIENCE_MS = 3000;
/** The latest time a receipt may name (ms): the year 2584, beyond any clock. */
const MAX_TIME = 19_400_000_000_000;

/** A room as the server hears of it: the hash of its code. */
export async function roomHash(code: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`solartournament room ${code}`))));
}

/** What the server signs. */
export const receiptText = (room: string, id: string, t: number) => JSON.stringify(['solartournament receipt', room, id, t]);

/** A receipt as it arrived, or null. */
export function receiptFrom(x: unknown): Receipt | null {
  const { t, s } = (x ?? {}) as Partial<Record<keyof Receipt, unknown>>;
  return typeof t === 'number' && Number.isInteger(t) && t > 0 && t < MAX_TIME && typeof s === 'string' ? { t, s } : null;
}

/** This browser's own receipt, with when it asked for it and when the answer came, on its own clock (s). */
export type OwnReceipt = Receipt & { asked: number; at: number };

/** What the session needs of the receipts; none between the tabs of one browser. */
export interface Witness {
  readonly own: OwnReceipt | null;
  /** Asks for the own receipt again where none could be had; `then` runs once one is there. */
  again(then: () => void): void;
  /** Checks a peer's receipt for this room; `then` gets its time (ms), or null for a forged one. */
  check(peer: string, receipt: Receipt, then: (time: number | null) => void): void;
}

const seconds = () => performance.now() / 1000;

export class Receipts implements Witness {
  own: OwnReceipt | null = null;
  /** The server gives none (not set up, another site): asking again changes nothing. */
  private refused = false;
  private asking = false;
  private readonly room: Promise<string>;

  constructor(code: string, private readonly id: string, private readonly key = RECEIPT_KEY) {
    this.room = roomHash(code);
  }

  /** Asks the server; without an answer the browser joins without a receipt. */
  async ask(): Promise<void> {
    if (this.own || this.refused || this.asking) return;
    this.asking = true;
    const asked = seconds();
    try {
      const room = await this.room;
      const answer = await fetch(RECEIPT_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ room, id: this.id }),
        signal: AbortSignal.timeout(PATIENCE_MS),
        cache: 'no-store',
      });
      const body: unknown = await answer.json();
      const at = seconds();
      const receipt = receiptFrom(body);
      if (receipt && (await signedBy(this.key, receiptText(room, this.id, receipt.t), receipt.s))) {
        this.own = { ...receipt, asked, at };
        return;
      }
      // a receipt the others would refuse is worth nothing: the server signs with another key
      if (receipt) console.warn('SolarTournament: the receipt of this room does not fit its key');
      this.refused = answer.status < 500;
    } catch {
      // no answer, or none of the function's (the dev server answers with a page)
    } finally {
      this.asking = false;
    }
  }

  again(then: () => void) {
    if (this.own || this.refused || this.asking) return;
    void this.ask().then(() => {
      if (this.own) then();
    });
  }

  check(peer: string, receipt: Receipt, then: (time: number | null) => void) {
    void this.room
      .then((room) => signedBy(this.key, receiptText(room, peer, receipt.t), receipt.s))
      .catch(() => false)
      .then((signed) => then(signed ? receipt.t : null));
  }
}
