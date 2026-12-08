import { createServer, defineConfig, type Plugin } from 'vite';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { headersFile, HOME_SCRIPT } from './tools/cloudflare/headers.ts';
import { siteFiles, siteProblems } from './tools/cloudflare/limits.ts';
import { deployedCommit, licensedPage } from './tools/licenses/footer.ts';
import { LEGAL_COMMENTS, NOTICES_FILE, thirdPartyNotices } from './tools/licenses/notices.ts';
import { LANGUAGES, LEGAL_PAGE, localizePage, NOT_FOR_SEARCH, pageFile, PAGES, sitemap } from './tools/seo/pages.ts';

/** The redirect to our own domains, first in every page (see HOME_SCRIPT); the Content Security Policy allows it by its hash. */
const HOME_REDIRECT = `<script>${HOME_SCRIPT}</script>`;

/** The commit the pages' source links point at (see tools/licenses/footer.ts). */
const COMMIT = deployedCommit(process.env, import.meta.dirname);

/** The dev server and the browser tests run on this port (DEV_PORT moves both, so a second checkout can test beside the first). */
const DEV_PORT = Number(process.env.DEV_PORT ?? 5173);

/** Writes `added` into a page right after (or before) `marker`, which has to stand there exactly once. */
function insert(html: string, page: string, marker: string, added: string, before = false) {
  const parts = html.split(marker);
  if (parts.length !== 2) throw new Error(`${page}: expected "${marker}" once, found it ${parts.length - 1} times`);
  return parts[0] + (before ? added + marker : marker + added) + parts[1];
}

const redirect = (html: string, page: string) => insert(html, page, '<meta charset="utf-8">', `\n  ${HOME_REDIRECT}`);

/**
 * What the pages share, written once here and filled into each page before Vite processes it:
 * - first in the head, the redirect to our own domains (also into the static 404 page, which
 *   Vite only copies);
 * - at the end of the head, icon and stylesheet;
 * - in the foot, the source code at the commit built and the link to the credits
 *   (tools/licenses/footer.ts; into the 404 page too);
 * - on the pages of the station look (`<body class="page">`), the seal glowing behind the page;
 * - on the legal pages (`<main class="station legal">`), the seal leading home and the eyebrow,
 *   and the word to search engines to leave them out.
 */
let building = false;

/**
 * Writes every page a search can land on in every language, with sitemap, into the built site
 * (see tools/seo/pages.ts). The catalogs and the handbook's numbers come from the game's own code,
 * loaded through Vite as the unit tests load it.
 */
async function writeLanguages(dist: string) {
  const loader = await createServer({ configFile: false, root: import.meta.dirname, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null } });
  try {
    const { CATALOGS, writtenNumbers } = await loader.ssrLoadModule('/src/i18n/i18n.ts');
    const { HANDBOOK_NUMBERS } = await loader.ssrLoadModule('/src/handbook/numbers.ts');
    for (const page of PAGES) {
      const built = readFileSync(join(dist, `${page}.html`), 'utf8');
      for (const language of LANGUAGES) {
        const translate = (text: string) => (language === 'en' ? text : (CATALOGS[language][text] ?? text));
        const numbers = page === 'handbook' ? writtenNumbers(HANDBOOK_NUMBERS, language) : {};
        writeFileSync(join(dist, pageFile(page, language)), localizePage(built, page, language, translate, numbers));
      }
    }
  } finally {
    await loader.close();
  }
  writeFileSync(join(dist, 'sitemap.xml'), sitemap());
}

const pageShell: Plugin = {
  name: 'page-shell',
  configResolved(config) {
    building = config.command === 'build';
  },
  transformIndexHtml: {
    order: 'pre',
    handler(html, { filename }) {
      let page = licensedPage(redirect(html, filename), basename(filename, '.html'), COMMIT);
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
    },
  },
  async closeBundle() {
    if (!building) return;
    const notFound = resolve(import.meta.dirname, 'dist/404.html');
    writeFileSync(notFound, licensedPage(redirect(readFileSync(notFound, 'utf8'), '404.html'), '404', COMMIT));
    // the folders' READMEs explain the repository, not the site: Vite copies public/ whole, they stay behind
    const dist = resolve(import.meta.dirname, 'dist');
    writeFileSync(join(dist, NOTICES_FILE), thirdPartyNotices(import.meta.dirname));
    for (const file of readdirSync(dist, { recursive: true, encoding: 'utf8' })) if (basename(file) === 'README.md') rmSync(join(dist, file));
    writeFileSync(join(dist, '_headers'), headersFile(process.env.CF_PAGES_BRANCH));
    await writeLanguages(dist);
    // a site Cloudflare Pages would not take fails here, not at the deploy
    const problems = siteProblems(siteFiles(dist));
    if (problems.length) throw new Error(`dist/: ${problems.join('; ')}`);
  },
};

export default defineConfig({
  base: './',
  // the browser tests expect the dev server on its port: taken, it stops rather than moving on
  // to another port where the tests would meet some other checkout's server
  // the worktrees of parallel work live inside this checkout (.claude/worktrees): their edits must
  // not reload this checkout's pages, which would cut a browser test or a balance run short
  // (the checkout's own .claude/ only, so a dev server started inside a worktree still watches its files)
  server: { host: '127.0.0.1', port: DEV_PORT, strictPort: true, watch: { ignored: [join(resolve(import.meta.dirname), '.claude', '**')] } },
  plugins: [pageShell],
  // the notices of the code in the bundles (our own after fdlibm and musl, three.js's) stay in them
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: Object.fromEntries(['index', 'radio', 'handbook', 'about', 'impressum', 'datenschutz'].map((page) => [page, resolve(import.meta.dirname, `${page}.html`)])),
      output: { comments: LEGAL_COMMENTS },
    },
  },
  worker: { rolldownOptions: { output: { comments: LEGAL_COMMENTS } } },
});
