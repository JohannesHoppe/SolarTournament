/**
 * What the pages share, written once here and filled into each page before Vite processes it
 * (`pageShell` in vite.config.ts runs it):
 * - first in the head, the redirect to our own domains (also into the static 404 page, which
 *   Vite only copies);
 * - at the end of the head, icon and stylesheet;
 * - the foot, the same on every page, with the source code at the commit built and the credits
 *   (tools/licenses/footer.ts; into the 404 page too);
 * - on the pages of the station look (`<body class="page">`), the seal glowing behind the page;
 * - on the legal pages (`<main class="station legal">`), the seal leading home and the eyebrow,
 *   and the word to search engines to leave them out.
 */
import { basename } from 'node:path';
import { HOME_SCRIPT } from '../cloudflare/headers.ts';
import { licensedPage } from '../licenses/footer.ts';
import { LEGAL_PAGE, NOT_FOR_SEARCH } from '../seo/pages.ts';

/** The redirect to our own domains, first in every page (see HOME_SCRIPT); the Content Security Policy allows it by its hash. */
const HOME_REDIRECT = `<script>${HOME_SCRIPT}</script>`;

/** Writes `added` into a page right after (or before) `marker`, which has to stand there exactly once. */
function insert(html: string, page: string, marker: string, added: string, before = false) {
  const parts = html.split(marker);
  if (parts.length !== 2) throw new Error(`${page}: expected "${marker}" once, found it ${parts.length - 1} times`);
  return parts[0] + (before ? added + marker : marker + added) + parts[1];
}

const redirect = (html: string, page: string) => insert(html, page, '<meta charset="utf-8">', `\n  ${HOME_REDIRECT}`);

/** A page of the site (`filename` its path, `index.html` …) with what the pages share, its foot's source link at `commit`. */
export function shellPage(html: string, filename: string, commit: string): string {
  let page = licensedPage(redirect(html, filename), basename(filename, '.html'), commit);
  page = insert(page, filename, '</head>', '  <link rel="icon" href="crest.svg" type="image/svg+xml">\n  <link rel="stylesheet" href="/src/style.css">\n', true);
  if (page.includes('<body class="page">')) page = insert(page, filename, '<body class="page">', '\n  <div class="crest" aria-hidden="true"></div>');
  if (page.includes(LEGAL_PAGE)) {
    page = insert(page, filename, '</head>', `  ${NOT_FOR_SEARCH}\n`, true);
    page = insert(
      page,
      filename,
      LEGAL_PAGE,
      '\n    <a href="./" class="legal-home"><img class="logo" src="crest.svg" alt="SolarTournament" width="88" height="88"></a>\n    <p class="legal-eyebrow">Rechtliches</p>',
    );
  }
  return page;
}

/** The static 404 page, which Vite only copies, with the redirect and the foot. */
export const shellNotFound = (html: string, commit: string) => licensedPage(redirect(html, '404.html'), '404', commit);
