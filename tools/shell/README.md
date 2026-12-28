# tools/shell

What every page of the site shares, filled into each page before Vite processes it.

- `shell.ts`: `shellPage`, run by the plugin `pageShell` in `vite.config.ts` on every page (the dev server's too): first in the head the redirect to our own domains (`HOME_SCRIPT` of `tools/cloudflare/headers.ts`), at the end of the head icon and stylesheet, the foot, the same on every page, with the source code at the commit built and the link to the credits (`tools/licenses/footer.ts`), the seal behind the pages of the station look, and on the legal pages the seal leading home, the eyebrow and the word to search engines to leave them out (`NOT_FOR_SEARCH` of `tools/seo/pages.ts`); `shellNotFound`, the redirect and the foot of the static 404 page, which the build writes into `dist/`. `src/truths/seo.truths.ts` runs it for the pages kept out of the index (SEO-14).
