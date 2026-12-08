/**
 * The site's `_headers`, the rules by which Cloudflare Pages adds headers to the static files it
 * serves (https://developers.cloudflare.com/pages/configuration/headers/), written by the build
 * (`pageShell` in vite.config.ts) into dist/. Pages Functions get none of them and send their own.
 */
import { createHash } from 'node:crypto';
import { defaultRelayUrls } from 'trystero';
import relayList from '../../src/net/relays.json' with { type: 'json' };

/** Cloudflare's name of the branch production is built from. */
export const PRODUCTION_BRANCH = 'stage_prod';

/** Sends visitors of the Cloudflare Pages addresses of production and test (the test stage's branch, and main, which Cloudflare built earlier and still serves) on to our own domains, keeping path and room code. */
export const HOME_SCRIPT =
  "{ const home = { 'solartournament.pages.dev': 'solartournament.games', 'stage-test.solartournament.pages.dev': 'test.solartournament.games', 'main.solartournament.pages.dev': 'test.solartournament.games' }[location.hostname]; if (home) location.replace('https://' + home + location.pathname + location.search + location.hash); }";

/**
 * The Nostr relays a page may connect to: the checked list in src/net/relays.json and Trystero's
 * built-in list, its fallback (see src/net/transport.ts).
 */
export const RELAY_SOURCES = [...new Set([...relayList.relays, ...(defaultRelayUrls as string[])])];

/**
 * What the pages may load and run, sent with every page: scripts and styles of the site itself
 * (the one inline script by its hash), connections to the site and to the Nostr relays of the
 * online tournament (WebRTC itself, STUN and TURN are not subject to it), no frames around the
 * game. It keeps what the privacy policy promises (nothing from third-party servers) even if a
 * bug slipped someone else's script into a page.
 */
export const SECURITY_HEADERS = [
  `Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-${createHash('sha256').update(HOME_SCRIPT).digest('base64')}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ${RELAY_SOURCES.join(' ')} data: blob:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`,
  'X-Content-Type-Options: nosniff',
  'Referrer-Policy: no-referrer',
];

/** Cloudflare Pages takes no line of `_headers` longer than this (characters, with the indent), and no more rules than this (Pages limits, "Headers"). */
export const HEADER_LINE_LIMIT = 2000;
export const HEADER_RULE_LIMIT = 100;

/** The raw Pages addresses: the project's own and every deployment's. */
const RAW_ADDRESSES = ['https://:project.pages.dev/*', 'https://:version.:project.pages.dev/*'];
const NOINDEX = 'X-Robots-Tag: noindex';

/**
 * The site's `_headers` for a build of `branch`: every page with the security headers, and out
 * of the search results the raw Pages addresses always and every page of a build from another
 * branch than production's, whose custom domain Cloudflare leaves open. A build that does not
 * know its branch stays open: a test stage found by a search costs little, a production site
 * hidden from it a lot.
 *
 * Each URL pattern stands in one rule only. Cloudflare says a request "which matches multiple
 * rules' URL patterns will inherit all rules' headers", and a header "applied twice" is sent
 * with its values joined by a comma; it says nothing of two rules of the same pattern, and a
 * second `/*` rule was seen taking the first one's place on the test stage, which then went
 * without its Content Security Policy. So a hidden stage names noindex in its one `/*` rule,
 * which covers its raw Pages addresses too, and no page gets the header twice.
 */
export function headersFile(branch: string | undefined, security: readonly string[] = SECURITY_HEADERS): string {
  const hidden = !!branch && branch !== PRODUCTION_BRANCH;
  const rules: [string, readonly string[]][] = hidden ? [['/*', [...security, NOINDEX]]] : [['/*', security], ...RAW_ADDRESSES.map((path): [string, string[]] => [path, [NOINDEX]])];
  if (rules.length > HEADER_RULE_LIMIT) throw new Error(`_headers: ${rules.length} rules, Cloudflare Pages takes ${HEADER_RULE_LIMIT} at most`);
  const lines = rules.flatMap(([, headers]) => headers.map((header) => `  ${header}`));
  const tooLong = lines.find((line) => line.length > HEADER_LINE_LIMIT);
  if (tooLong) throw new Error(`_headers: a line of ${tooLong.length} characters, Cloudflare Pages takes ${HEADER_LINE_LIMIT} at most: ${tooLong.slice(0, 60)}…`);
  return rules.map(([path, headers]) => `${path}\n${headers.map((header) => `  ${header}\n`).join('')}`).join('\n');
}
