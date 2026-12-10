/**
 * What every page's foot carries for the licenses, written by the build (`pageShell` in
 * vite.config.ts) into each page and into the static 404 page:
 * - the link to the source code points at the very commit the site is built from, as the AGPL's
 *   § 13 asks of a game played over the network (the Corresponding Source of the version a player
 *   meets, not whatever the repository holds later);
 * - the license's name links the license's text at that commit;
 * - beside it, the link to the credits on the about page, where the maps, the
 *   photograph, the stars, the font, the figures, the sounds and the voices are credited as their
 *   licenses and terms ask, and the third-party notices of the code are linked.
 */
import { execFileSync } from 'node:child_process';

export const REPOSITORY = 'https://github.com/JohannesHoppe/SolarTournament';

/** What stands in every page's foot after the link to the source code; the credits follow it. */
export const LICENSE_MARK = ' · AGPL-3.0';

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
 * A page with the license's links in its foot: every link to the repository pointed at `commit`,
 * and the credits linked after the license's name, which has to stand there exactly once. The game
 * page opens it in a new tab, as its other links do, so a round is never left by accident; the 404
 * page, served at any address, links by absolute paths.
 */
export function licensedPage(html: string, page: string, commit: string): string {
  if (!COMMIT.test(commit)) throw new Error(`${page}: no commit to link the source at: ${commit}`);
  const parts = html.split(LICENSE_MARK);
  if (parts.length !== 2) throw new Error(`${page}: expected "${LICENSE_MARK.trim()}" once in its foot, found it ${parts.length - 1} times`);
  const href = page === '404' ? '/about#credits' : 'about.html#credits';
  const target = page === 'index' ? ' target="_blank"' : '';
  // the license's name links its text, the version the source code carries at that commit
  const license = ` · <a href="${REPOSITORY}/blob/${commit}/LICENSE" target="_blank" rel="noopener noreferrer">AGPL-3.0</a>`;
  const credits = `${license} · <a href="${href}"${target} data-i18n>Credits</a>`;
  return parts.join(credits).replaceAll(`href="${REPOSITORY}"`, `href="${sourceAt(commit)}"`);
}
