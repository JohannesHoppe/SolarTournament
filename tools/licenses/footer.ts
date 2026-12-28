/**
 * The foot of every page, written once here and filled by the build (`pageShell` in
 * vite.config.ts) into each page and into the static 404 page, so all of them carry the same links
 * in the same order: the site's pages, then what the licenses and the law ask for:
 * - the link to the source code points at the very commit the site is built from, as the AGPL's
 *   § 13 asks of a game played over the network (the Corresponding Source of the version a player
 *   meets, not whatever the repository holds later);
 * - the license's name links the license's text at that commit;
 * - beside it, the link to the credits on the about page, where the maps, the
 *   photograph, the stars, the font, the figures, the sounds and the voices are credited as their
 *   licenses and terms ask, and the third-party notices of the code are linked;
 * - the Impressum and the privacy policy, reachable from every page.
 */
import { execFileSync } from 'node:child_process';

export const REPOSITORY = 'https://github.com/JohannesHoppe/SolarTournament';

/** Where a page takes its foot; every page holds it exactly once. */
export const FOOT_MARK = '<!-- foot -->';

/** The site's own pages in the foot's order, each with its address and its words in English and, for the legal pages, which are German, in German. */
const SITE_LINKS: { page: string; href: string; en: string; de: string }[] = [
  { page: 'index', href: './', en: 'Play SolarTournament', de: 'SolarTournament spielen' },
  { page: 'about', href: 'about.html', en: 'About the game', de: 'Über das Spiel' },
  { page: 'handbook', href: 'handbook.html', en: "Pilot's Handbook", de: 'Pilotenhandbuch' },
  { page: 'radio', href: 'radio.html', en: 'Radio 2584', de: 'Radio 2584' },
];
const LEGAL_LINKS = [
  { page: 'impressum', href: 'impressum.html', en: 'Impressum', de: 'Impressum' },
  { page: 'datenschutz', href: 'datenschutz.html', en: 'Datenschutz', de: 'Datenschutz' },
];

const COMMIT = /^[0-9a-f]{40}$/;

/**
 * The commit the site is built from: Cloudflare Pages names it in `CF_PAGES_COMMIT_SHA`, every
 * other build (the workflow CI, a developer's) takes the checkout's HEAD. A build that knows
 * neither stops: a site without its source's commit would offer a source that may not be its own.
 */
export function deployedCommit(env: Record<string, string | undefined>, cwd = process.cwd()): string {
  const named = env.CF_PAGES_COMMIT_SHA?.trim();
  if (named) {
    if (!COMMIT.test(named)) throw new Error(`CF_PAGES_COMMIT_SHA is no commit: ${named}`);
    return named;
  }
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
  if (!COMMIT.test(head)) throw new Error(`git rev-parse HEAD gave no commit: ${head}`);
  return head;
}

/** The source code of a commit, as GitHub shows it. */
export const sourceAt = (commit: string) => `${REPOSITORY}/tree/${commit}`;

/**
 * The foot of `page`, its source link at `commit`. The page itself stands in it as plain text, so
 * the row reads the same everywhere (the game's page leaves out the way to itself). The game page
 * opens every link in a new tab, so a round is never left by accident; the 404 page, served at any
 * address, links by absolute paths. A text the pages translate is marked with data-i18n.
 */
function foot(page: string, commit: string): string {
  const german = page === 'impressum' || page === 'datenschutz';
  const tab = page === 'index' ? ' target="_blank"' : '';
  const address = (href: string) => (page === '404' ? `/${href.replace('./', '').replace('.html', '')}` : href);
  const mark = (text: string) => (german || page === '404' || ['Radio 2584', 'Impressum', 'Datenschutz'].includes(text) ? '' : ' data-i18n');
  const own = ({ page: target, href, en, de }: (typeof SITE_LINKS)[number]) => {
    const text = german ? de : en;
    if (target === page) return page === 'index' ? '' : `<span aria-current="page"${mark(text)}>${text}</span>`;
    return `<a href="${address(href)}"${tab}${mark(text)}>${text}</a>`;
  };
  const outside = ' target="_blank" rel="noopener noreferrer"';
  const source = german ? 'Quellcode' : 'Source code';
  const links = [
    ...SITE_LINKS.map(own),
    `<a href="${sourceAt(commit)}"${outside}${mark(source)}>${source}</a>`,
    `<a href="${REPOSITORY}/blob/${commit}/LICENSE"${outside}>AGPL-3.0</a>`,
    `<a href="${address('about.html#credits')}"${tab}${mark('Credits')}>Credits</a>`,
    ...LEGAL_LINKS.map(own),
  ];
  return `<footer class="foot">\n      ${links.filter(Boolean).join('\n      ')}\n    </footer>`;
}

/** A page with its foot where FOOT_MARK stands, which has to be there exactly once. */
export function licensedPage(html: string, page: string, commit: string): string {
  if (!COMMIT.test(commit)) throw new Error(`${page}: no commit to link the source at: ${commit}`);
  const parts = html.split(FOOT_MARK);
  if (parts.length !== 2) throw new Error(`${page}: expected "${FOOT_MARK}" once, found it ${parts.length - 1} times`);
  return parts.join(foot(page, commit));
}
