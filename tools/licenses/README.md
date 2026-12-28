# tools/licenses

What the build writes into the site for the licenses of what it ships (see `docs/truths/licenses.md` for what each license asks, and the README's section "License").

- `footer.ts`: the foot of every page, the same links in the same order, written where a page holds `<!-- foot -->`, through `pageShell` in `vite.config.ts` (the 404 page too): the site's pages (the page itself as plain text), the link to the source code pointed at the commit the site is built from (`CF_PAGES_COMMIT_SHA` on Cloudflare Pages, else the checkout's HEAD), and the link to the credits on the about page after the license's name, the Impressum and the privacy policy.
- `notices.ts`: `dist/third-party-notices.txt`, written by the build: every npm package the site may bundle (the runtime dependencies, every package the code reachable from the pages' module scripts and the server's functions imports, followed through its imports, dynamic ones and workers', so a development dependency imported is counted too, and their dependencies, as installed) with its version, license and license text read from `node_modules`, and the legal comments of our own code (`/*!`, the notices of fdlibm and musl in `src/detmath.ts`), and the voice files' license (`voiceNotice`: the GPL 3.0 or later, with its text from eSpeak NG's package, since eSpeak NG plays recorded sounds of its own into them, and where their source is); and the comments the bundler keeps (`LEGAL_COMMENTS`).
- [`texts/`](texts/): the license texts of packages whose npm package lacks the file.

Both run in the build only; `src/truths/licenses.truths.ts` and `src/licenses.test.ts` check them.
