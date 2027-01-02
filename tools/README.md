# tools

Programs that run on a developer's machine or in a build, never in the player's browser. Each writes something the game uses, or checks the repository.

| Folder | What it makes or checks | Run it with |
|---|---|---|
| [`voice/`](voice/) | The rendered voices (radio, announcer, Nicole) into `public/assets/voice/`; Nicole's clone | `npm run voice` (also part of `npm run dev` and `npm run build`); `npm run voice:listen` checks that every line is understood |
| [`sounds/`](sounds/) | The mixes of the big moments (a round's start, a fight, a nova) from bought recordings kept outside this repository, into `public/assets/sounds/epic/` | `npm run sounds` (also part of `npm run dev` and `npm run build`) |
| [`crest/`](crest/) | The seal of the Ministry of War, `public/crest.svg` | `npm run crest` |
| [`logos/`](logos/) | The lettering of the sponsors' logos as paths, `src/view/brandletters.ts`, from the fonts kept there | `npm run logos` |
| [`sky/`](sky/) | The real sky's stars, `public/assets/sky/stars.bin`, from Wikidata | `npm run sky` (`npm run sky:fetch` asks Wikidata again) |
| [`i18n/`](i18n/) | Lists the texts a language's catalog still lacks | `npm run i18n -- de` |
| [`dupes/`](dupes/) | Finds style rules declared twice | `npm run dupes` (with jscpd) |
| [`seo/`](seo/) | What search engines and link previews read: every findable page in every language, its head, the sitemap | part of `npm run build` |
| [`cloudflare/`](cloudflare/) | The site's `_headers` (security headers, who may index what) and the check of `dist/` against what Cloudflare Pages takes | part of `npm run build` |
| [`shell/`](shell/) | What every page shares: the redirect to our domains, icon and stylesheet, the foot, the legal pages' head | part of `npm run dev` and `npm run build` |
| [`licenses/`](licenses/) | What the site owes the licenses: the source code at the commit built and the credits in every page's foot, the third-party notices | part of `npm run build` |
| [`relays/`](relays/) | Checks public Nostr relays and keeps the healthy ones in `src/net/relays.json` | `npm run relays` (weekly by the workflow Relays) |
| [`limits/`](limits/) | Checks from outside that Cloudflare's rate limit guards `/turn` on both domains | `npm run verify:limits` (by Johannes alone, by hand) |
| [`people/`](people/) | The campaign's people and the Derelict's frozen dead, `public/assets/people/`: busts, figures and motions from Microsoft Rocketbox's avatars and MakeHuman's figures, suits from Quaternius's (in Blender with MPFB) | Blender, by hand when a person changes (see its README) |
| [`derelict/`](derelict/) | The Derelict's free dead: start states whose loops about the wreck last a year, `src/world/wreckorbits.ts` | `npm run orbits`, when the wreck's layout or the game's stepping changes |
| [`check/`](check/) | Runs every quality gate and sums them up | `npm run check`, `npm run check:full` |

`pinned.ts` is what the tools that fetch a source share: the folder they cache in (`toolCache`, inside npm's cache), a download checked against a pinned SHA-256 (`fetchPinned`) and a file written whole or not at all (`writeWhole`). `opentype.d.ts` holds the types of opentype.js that `crest/` and `logos/` use.

They are TypeScript run directly by Node (type stripping), except the clone and the people, which are Python (the people's in Blender), and the Derelict's search, which Vitest runs, since it steps the game's own sources.
