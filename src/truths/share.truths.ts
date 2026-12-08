import { mailLink, sheetFirst, shareTargets, type ShareLink } from '../share';
import { ALL, type Truth } from './truth';

/** A link with a space, an umlaut and a query, so every encoding shows. */
const SAMPLE: ShareLink = { title: 'SolarTournament', text: 'Join me für', url: 'https://solartournament.games/?a=1#t=x', room: true, private: false };
const TEXT = encodeURIComponent(SAMPLE.text);
const URL_ = encodeURIComponent(SAMPLE.url);
const BOTH = encodeURIComponent(`${SAMPLE.text} ${SAMPLE.url}`);

/** A network's share link with the sample's encoded parts named, so the table reads as the network documents it. */
function shareUrl(network: string): string {
  const target = shareTargets(SAMPLE).find((t) => t.name === network);
  if (!target) return 'missing';
  return target.href.replaceAll(BOTH, '<text url>').replaceAll(TEXT, '<text>').replaceAll(URL_, '<url>');
}

export const TRUTHS: Truth[] = [
  {
    id: 'SH-01',
    requirement: "each network's documented share link: host, path, parameter names, every value URL-encoded",
    source: 'see docs/truths/share.md, one source per network',
    expected: {
      X: 'https://x.com/intent/tweet?text=<text>&url=<url>',
      Bluesky: 'https://bsky.app/intent/compose?text=<text url>',
      WhatsApp: 'https://wa.me/?text=<text url>',
      Telegram: 'https://t.me/share/url?url=<url>&text=<text>',
      Reddit: 'https://www.reddit.com/submit?url=<url>&title=<text>',
      LinkedIn: 'https://www.linkedin.com/sharing/share-offsite/?url=<url>',
      Facebook: 'https://www.facebook.com/sharer/sharer.php?u=<url>',
      Threads: 'https://www.threads.com/intent/post?text=<text url>',
    },
    check: shareUrl,
  },
  {
    id: 'SH-02',
    requirement: 'mailto: with subject and body, every value percent-encoded, line breaks as CR LF',
    source: 'RFC 6068 §2 (hfvalue percent-encoded) and §5: "line breaks in the body of a message MUST be encoded with \'%0D%0A\'"',
    expected: { [ALL]: 'mailto:?subject=SolarTournament&body=<text>%0D%0A%0D%0A<url>' },
    check: () => mailLink(SAMPLE).replaceAll(TEXT, '<text>').replaceAll(URL_, '<url>'),
  },
  {
    id: 'SH-03',
    requirement: 'the device share sheet only where navigator.share exists and canShare takes the data, else the own menu',
    source: 'W3C Web Share API §2.1.2 canShare(): "returns false if share() would reject with TypeError"',
    expected: { 'touch, share and canShare true': 'sheet', 'touch, canShare false': 'menu', 'touch, no share': 'menu', 'mouse, share': 'menu' },
    check: (variant) => {
      const share = async () => {};
      const nav = {
        'touch, share and canShare true': { share, canShare: () => true },
        'touch, canShare false': { share, canShare: () => false },
        'touch, no share': {},
        'mouse, share': { share, canShare: () => true },
      }[variant] as Pick<Navigator, 'share' | 'canShare'>;
      return sheetFirst(nav, !variant.startsWith('mouse'), { url: SAMPLE.url }) ? 'sheet' : 'menu';
    },
  },
  {
    id: 'SH-04',
    requirement: 'a sheet with no target to share to falls back to the own menu',
    source: 'W3C Web Share API §2.1.1 share(): a dismissed sheet and a sheet with no targets both reject with AbortError',
    expected: { [ALL]: 'menu' },
    external: 'a browser that rejects an empty sheet with AbortError looks like a Host closing it; only a device shows which it does (UNBELEGT per browser)',
  },
];
