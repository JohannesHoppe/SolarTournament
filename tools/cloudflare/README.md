# tools/cloudflare

What the build (`pageShell` in `vite.config.ts`) writes and checks for Cloudflare Pages, which serves the site. The rules they follow are mapped in `docs/truths/cloudflare.md`.

- `headers.ts`: the site's `_headers`. Every page of every stage gets the Content Security Policy (the site's own scripts and styles, its one inline script by its hash, connections to the site and to the Nostr relays of `src/net/relays.json` and Trystero's built-in list, no frames), `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. Production's build adds `X-Robots-Tag: noindex` for the raw Pages addresses; a build from any other branch (the test stage) adds it to its one `/*` rule, so its pages keep the same security headers and send noindex once. Each URL pattern stands in one rule: of two rules with the same pattern, Cloudflare was seen to keep only the later one. The build fails on a line longer than the 2,000 characters Pages takes, or more than its 100 rules. `HOME_SCRIPT` is the inline script that sends visitors of the raw Pages addresses on to the game's domains.
- `limits.ts`: what Pages takes of a site on the free plan, 20,000 files of at most 25 MiB each; the build fails on a `dist/` beyond it (the voice sprites grow with every spoken line), so a site that could not be deployed never reaches Cloudflare.

`src/seo.test.ts` and the contract test of `src/truths/` check both.
