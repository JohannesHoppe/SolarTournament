/**
 * How the relay check (check.ts) reads Nostr: the relay URLs it takes, what a relay's message
 * means for a probe (NIP-01), and which relays the monitors' reports name (NIP-66). Kept apart
 * from the check, which talks to the network as it loads, so the unit tests read the same rules.
 */

/** Requirements (NIP-11 limitations, NIP-66 `R` tags) the game cannot meet; NIP-66 writes a requirement that does not hold with a `!` before it. */
export const UNMET_REQUIREMENTS = ['auth', 'payment', 'pow', 'writes'];
/** A relay a single monitor reports is not taken: monitors can be wrong or malicious (NIP-66: "Clients SHOULD NOT trust a single source"). */
export const MIN_MONITORS = 2;

/** A relay URL as Trystero takes it, `wss://host[:port]`, or null for anything else (a path, Tor, plain ws). */
export function normalize(url: string): string | null {
  try {
    const parsed = new URL(url.trim().toLowerCase());
    if (parsed.protocol !== 'wss:' || (parsed.pathname !== '/' && parsed.pathname !== '') || parsed.search || parsed.hash) return null;
    if (parsed.hostname.endsWith('.onion') || parsed.hostname.endsWith('.i2p') || parsed.username) return null;
    return `wss://${parsed.host}`;
  } catch {
    return null;
  }
}

/** A subscription's id: NIP-01 takes "an arbitrary, non-empty string of max length 64 chars"; 32 hexadecimal digits. */
export const subscriptionId = () => crypto.randomUUID().replaceAll('-', '');

/**
 * What a relay's message means for a probe: `refused` for CLOSED, which NIP-01 sends when a relay
 * refuses a subscription; `aside` for NOTICE and AUTH, which answer nothing the probe asked
 * ("This NIP defines no rules for how NOTICE messages should be sent or treated"); `answer` for
 * everything else, which the probe judges itself (EOSE, OK, EVENT).
 */
export function relayMessage(message: readonly unknown[]): 'refused' | 'aside' | 'answer' {
  if (message[0] === 'CLOSED') return 'refused';
  if (message[0] === 'NOTICE' || message[0] === 'AUTH') return 'aside';
  return 'answer';
}

export type Report = { tags: string[][]; pubkey: string };

/** A monitor's report as the directory hands it on, or null for anything malformed: public events are anyone's, so nothing in them is trusted to have its shape. */
export function report(message: unknown): Report | null {
  if (!Array.isArray(message) || message[0] !== 'EVENT') return null;
  const event = message[2] as { tags?: unknown; pubkey?: unknown } | null;
  if (typeof event !== 'object' || event === null || typeof event.pubkey !== 'string' || !Array.isArray(event.tags)) return null;
  const tags = event.tags.filter((tag): tag is string[] => Array.isArray(tag) && tag.every((part) => typeof part === 'string'));
  return { tags, pubkey: event.pubkey };
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * The relays the monitors' reports name healthy and open to everyone, seen by the most monitors
 * first, then the quickest: a relay by its `d` tag (NIP-66: "The only required tag is the d tag,
 * which MUST be set to the relay's normalized URL"), with an open round trip (`rtt-open`), no
 * requirement the game cannot meet (`R`), and reported by MIN_MONITORS monitors at least.
 */
export function reportedRelays(reports: readonly Report[]): string[] {
  const seen = new Map<string, { monitors: Set<string>; rtt: number[]; unmet: boolean }>();
  for (const { tags, pubkey } of reports) {
    const url = normalize(tags.find((tag) => tag[0] === 'd')?.[1] ?? '');
    if (!url) continue;
    const relay = seen.get(url) ?? { monitors: new Set(), rtt: [], unmet: false };
    relay.monitors.add(pubkey);
    const rtt = Number(tags.find((tag) => tag[0] === 'rtt-open')?.[1]);
    if (rtt > 0) relay.rtt.push(rtt);
    if (tags.some((tag) => tag[0] === 'R' && UNMET_REQUIREMENTS.includes(tag[1]))) relay.unmet = true;
    seen.set(url, relay);
  }
  return [...seen]
    .filter(([, relay]) => relay.monitors.size >= MIN_MONITORS && relay.rtt.length && !relay.unmet)
    .sort(([, a], [, b]) => b.monitors.size - a.monitors.size || median(a.rtt) - median(b.rtt))
    .map(([url]) => url);
}
