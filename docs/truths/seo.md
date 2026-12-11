# Search engines and link previews

The build writes each page a search can land on (`index`, `about`, `handbook`, `radio`) in English, German, Spanish and French at an address of its own, with its canonical address, its siblings (`hreflang`), the link preview's tags and, on the home page, the structured data, and the sitemap (`tools/seo/pages.ts`); a page's own script puts its texts back with their links at the same addresses (`pageText` in `src/i18n/i18n.ts`, `src/i18n/links.ts`). Which stage is found is `_headers`' (`tools/cloudflare/headers.ts`, see `cloudflare.md`). Binding table (see `README.md`); the code table is `src/truths/seo.truths.ts`.

Sources, read on 2026-12-08: Google Search Central: localized versions (https://developers.google.com/search/docs/specialty/international/localized-versions), managing multi-regional sites (https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites), canonical URLs (https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls), robots meta tag (https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag), Software App structured data (https://developers.google.com/search/docs/appearance/structured-data/software-app), site names (https://developers.google.com/search/docs/appearance/site-names); the sitemaps protocol (https://www.sitemaps.org/protocol.html); the Open Graph protocol (https://ogp.me); X's Cards markup only in an archived copy (https://web.archive.org/web/20231229075931/https://developer.twitter.com/en/docs/twitter-for-websites/cards/overview/markup), its live page answering 404, so what it says may be outdated.

| ID | Variant | Requirement | Source | Expected | Code |
|---|---|---|---|---|---|
| SEO-01 | en | every language version lists itself and every other one, with x-default | localized versions, "Guidelines for all methods": "Each language version must list itself as well as all other language versions." | `en, de, es, fr, x-default on every page` | `headTags` |
| SEO-01 | de | the same | the same | `en, de, es, fr, x-default on every page` | `headTags` |
| SEO-01 | es | the same | the same | `en, de, es, fr, x-default on every page` | `headTags` |
| SEO-01 | fr | the same | the same | `en, de, es, fr, x-default on every page` | `headTags` |
| SEO-02 | all | return links | localized versions, "Common Mistakes": "Missing return links: If page X links to page Y, page Y must link back to page X." | `every sibling names the same set` | `headTags` |
| SEO-03 | all | alternate and canonical URLs fully qualified, on production | localized versions: "Alternate URLs must be fully-qualified, including the transport method (http/https)"; canonical: "Use absolute paths rather than relative paths with the rel="canonical" link element" (a relative one "can cause problems ... if you unintentionally allow your testing site to be crawled") | `every one absolute, on https://solartournament.games/` | `pageUrl`, `SITE` |
| SEO-04 | all | ISO 639-1 language codes | localized versions, "Supported language and region codes": "Only language codes listed in ISO 639-1 and region codes listed in ISO 3166-1 Alpha 2 are supported" | `en, de, es, fr` | `LANGUAGES` |
| SEO-05 | all | x-default for unmatched languages | localized versions, "Use the x-default value for unmatched languages": "This value is recommended for specifying the fallback page for users whose language settings don't match any of your site's localized versions." | `x-default: the English page` | `headTags` |
| SEO-06 | all | the link tags inside a well-formed head | localized versions, "HTML tags": "The <link> tags must be inside a well-formed <head> section of the HTML."; canonical: "The rel="canonical" link element is only accepted if it appears in the <head>" | `inside <head>` | `localizePage` |
| SEO-07 | all | one method of hreflang; the sitemap method needs xhtml:link for every variant | localized versions: "The three methods are equivalent from Google's perspective"; "Sitemap": "Each <url> element must have a child element <xhtml:link ...> that lists every alternate version of the page, including itself." | `hreflang in the HTML; the sitemap without xhtml:link` | `sitemap` |
| SEO-08 | all | sitemap protocol | sitemaps.org: "The file itself must be UTF-8 encoded."; "This URL must begin with the protocol"; "all URLs listed in the Sitemap must ... reside on the same host as the Sitemap"; "All data values in a Sitemap must be entity-escaped"; "no more than 50,000 URLs" | `UTF-8; urlset 0.9; 16 URLs, absolute, on solartournament.games, escaped` | `sitemap` |
| SEO-09 | all | the sitemap names the canonicals, the methods agree | canonical: "Pick a canonical URL for each of your pages and submit them in a sitemap."; "Don't specify different URLs as canonical for the same page using different canonicalization techniques" | `the sitemap is the set of canonicals` | `sitemap`, `headTags` |
| SEO-10 | all | robots.txt names the sitemap | sitemaps.org, "Specifying the Sitemap location in your robots.txt file": "simply add the following line including the full URL to the sitemap: Sitemap: http://www.example.com/sitemap.xml" | `Sitemap: https://solartournament.games/sitemap.xml` | `public/robots.txt` |
| SEO-11 | en | one canonical, in the page's own language | canonical: "If you're using hreflang elements, make sure to specify a canonical page in the same language" | `one canonical, its own language` | `headTags` |
| SEO-11 | de | the same | the same | `one canonical, its own language` | `headTags` |
| SEO-11 | es | the same | the same | `one canonical, its own language` | `headTags` |
| SEO-11 | fr | the same | the same | `one canonical, its own language` | `headTags` |
| SEO-12 | en | links within the site to the canonical URL (static HTML) | canonical: "When linking within your site, link to the canonical URL rather than a duplicate URL." | `own language, final addresses` | `pointLinks` |
| SEO-12 | de | the same | the same | `own language, final addresses` | `pointLinks` |
| SEO-12 | es | the same | the same | `own language, final addresses` | `pointLinks` |
| SEO-12 | fr | the same | the same | `own language, final addresses` | `pointLinks` |
| SEO-13 | en | the same, as the page's script puts its texts back (rendered DOM) | the same | `own language, final addresses` | `pageText`, `translatePage` |
| SEO-13 | de | the same | the same | `own language, final addresses` | `pageText`, `translatePage` |
| SEO-13 | es | the same | the same | `own language, final addresses` | `pageText`, `translatePage` |
| SEO-13 | fr | the same | the same | `own language, final addresses` | `pageText`, `translatePage` |
| SEO-13 | now playing: en | the radio's title links to the radio page in the Host's language | the same | `radio` | `pageHref`, `Game.announceSong` |
| SEO-13 | now playing: de | the same | the same | `radio-de` | `pageHref`, `Game.announceSong` |
| SEO-14 | all | a page kept out carries noindex; robots.txt blocks nothing | robots meta tag: "Any rule that can be used in a robots meta tag can also be specified as an X-Robots-Tag"; canonical: "Don't use the robots.txt file for canonicalization purposes. Google may still index URLs that are disallowed in robots.txt" | `legal pages and 404 noindex, not in the sitemap; robots.txt disallows nothing` | `shellPage`, `shellNotFound`, `NOT_FOR_SEARCH` (`tools/shell/shell.ts`, run by `pageShell` in `vite.config.ts`), `public/404.html`, `public/robots.txt` |
| SEO-15 | production: solartournament.games | production indexable | robots meta tag: `X-Robots-Tag: noindex` keeps a page out; the game's rule (tools/seo/README.md): only production is found | `indexable` | `headersFile` |
| SEO-15 | test stage: test.solartournament.games | every stage but production out of the index | the same | `noindex` | `headersFile` |
| SEO-15 | production: solartournament.pages.dev | the raw Pages address out of the index | the same | `noindex` | `headersFile` |
| SEO-16 | en | og:title, og:type, og:image, og:url, og:url the canonical | ogp.me, "Basic Metadata": "The four required properties for every page are: og:title ... og:type ... og:image ... og:url - The canonical URL of your object" | `og:title = title, og:type, og:image absolute, og:url = canonical` | `headTags` |
| SEO-16 | de | the same | the same | `og:title = title, og:type, og:image absolute, og:url = canonical` | `headTags` |
| SEO-16 | es | the same | the same | `og:title = title, og:type, og:image absolute, og:url = canonical` | `headTags` |
| SEO-16 | fr | the same | the same | `og:title = title, og:type, og:image absolute, og:url = canonical` | `headTags` |
| SEO-17 | en | og:locale language_TERRITORY, the others as og:locale:alternate | ogp.me, "Optional Metadata": "og:locale - The locale these tags are marked up in. Of the format language_TERRITORY."; "og:locale:alternate - An array of other locales this page is available in." | `en_US; de_DE, es_ES, fr_FR` | `OG_LOCALE` |
| SEO-17 | de | the same | the same | `de_DE; en_US, es_ES, fr_FR` | `OG_LOCALE` |
| SEO-17 | es | the same | the same | `es_ES; en_US, de_DE, fr_FR` | `OG_LOCALE` |
| SEO-17 | fr | the same | the same | `fr_FR; en_US, de_DE, es_ES` | `OG_LOCALE` |
| SEO-18 | all | og:image:width and height in pixels, as the picture is | ogp.me, "Structured Properties": "og:image:width - The number of pixels wide. og:image:height - The number of pixels high." | `1200 × 630, as the file` | `PREVIEW`, `public/preview.jpg` |
| SEO-19 | en | og:image:alt with every og:image, in the page's language | ogp.me, "Structured Properties": "og:image:alt - A description of what is in the image (not a caption). If the page specifies an og:image it should specify og:image:alt." | `in English on every page` | `PREVIEW_ALT`, `headTags` |
| SEO-19 | de | the same | the same | `in German on every page` | `PREVIEW_ALT`, `src/i18n/de.ts` |
| SEO-19 | es | the same | the same | `in Spanish on every page` | `PREVIEW_ALT`, `src/i18n/es.ts` |
| SEO-19 | fr | the same | the same | `in French on every page` | `PREVIEW_ALT`, `src/i18n/fr.ts` |
| SEO-20 | all | a card type; title, description, image and alt from the Open Graph tags | X Cards markup (archived): "The table in this section explains the OpenGraph fallback behavior for each Twitter tag" (twitter:title → og:title, twitter:description → og:description, twitter:image → og:image, twitter:image:alt → og:image:alt) | `summary_large_image; the rest from og:` | `headTags` |
| SEO-21 | all | twitter:site, the website's account | X Cards markup (archived): "twitter:site @username of website. Either twitter:site or twitter:site:id is required." | `@JohannesHoppe` | `X_ACCOUNT` in `tools/seo/pages.ts`, `headTags` |
| SEO-22 | en | a card title of at most 70 characters | X Cards markup (archived): "twitter:title Title of content (max 70 characters)" | `every title within 70 characters` | the pages' `<title>` |
| SEO-22 | de | the same | the same | `every title within 70 characters` | `src/i18n/de.ts` |
| SEO-22 | es | the same | the same | `every title within 70 characters` | `src/i18n/es.ts` |
| SEO-22 | fr | the same | the same | `every title within 70 characters` | `src/i18n/fr.ts` |
| SEO-23 | en | a card description of at most 200 characters | X Cards markup (archived): "twitter:description Description of content (maximum 200 characters)" | `every description within 200 characters` | the pages' `description` |
| SEO-23 | de | the same | the same | `every description within 200 characters` | `src/i18n/de.ts` |
| SEO-23 | es | the same | the same | `every description within 200 characters` | `src/i18n/es.ts` |
| SEO-23 | fr | the same | the same | `every description within 200 characters` | `src/i18n/fr.ts` |
| SEO-24 | all | a card picture under 5 MB, JPG, PNG, WEBP or GIF | X Cards markup (archived): "Images must be less than 5MB in size. JPG, PNG, WEBP and GIF formats are supported" | `JPEG under 5 MB` | `public/preview.jpg` |
| SEO-25 | en | a software app's name, and offers.price 0 when free | Software App, "Required properties": name; offers.price "If the app is available without payment, set offers.price to 0" | `name SolarTournament; price 0` | `structuredData` |
| SEO-25 | de | the same | the same | `name SolarTournament; price 0` | `structuredData` |
| SEO-25 | es | the same | the same | `name SolarTournament; price 0` | `structuredData` |
| SEO-25 | fr | the same | the same | `name SolarTournament; price 0` | `structuredData` |
| SEO-26 | all | a rich result needs a rating or a review; the game claims none it has not got | Software App, "Rating or review": "You must include one of the following properties: aggregateRating ... review"; the game's rule (tools/seo/README.md): "Nothing here claims a rating: Google shows a rich result for an app only with real ones." | `no rating claimed, no rich result` | `structuredData` |
| SEO-27 | all | applicationCategory from the supported list, operatingSystem | Software App, "Recommended properties": applicationCategory "The value must be a supported app type" (GameApplication among them); operatingSystem | `GameApplication; Any (web browser)` | `structuredData` |
| SEO-28 | all | VideoGame co-typed with another app type | Software App, "Extended properties for app subtypes": "Google doesn't show a rich result for Software Apps that only have the VideoGame type ... co-type the VideoGame type with another type." | `VideoGame, WebApplication` | `structuredData` |
| SEO-29 | home: en | WebSite only on the home page at the root, its url the canonical home page | site names, "Technical guidelines": "The WebSite structured data must be on the home page of the site. By home page, we mean the domain or subdomain level root URI"; url: "Set this to the canonical home page" | `WebSite at https://solartournament.games/, VideoGame` | `structuredData` |
| SEO-29 | home: de | the same | the same: "https://example.com/de/index.html isn't the home page" | `VideoGame` | `structuredData` |
| SEO-29 | home: es | the same | the same | `VideoGame` | `structuredData` |
| SEO-29 | home: fr | the same | the same | `VideoGame` | `structuredData` |
| SEO-29 | about, handbook, radio | the same | the same | `none` | `headTags` |
| SEO-30 | all | the JSON-LD stays one parseable script | UNBELEGT: Google's general structured data guidelines were not read; a script's text ends at the first </script>, so the build writes < escaped | `parses on every home page` | `structuredData` |
| SEO-31 | all | the site name alike in WebSite, og:site_name and the home page's title | site names: "Make sure whatever you use as the site name in structured data is consistent with how you refer to your site in other sources on your home page" (it names og:site_name and <title>) | `SolarTournament in all three` | `structuredData`, `headTags`, `index.html` |
| SEO-32 | a page in its language (/de), browser in French | each address speaks its one language, whatever the browser | managing multi-regional sites: "Google recommends using different URLs for each language version of a page rather than using cookies or browser settings to adjust the content language on the page." | `de` | `data-locale`, `pageLocale` |
| SEO-32 | English address, English browser | each address speaks its one language | the same | `en` | `pageLocale` |
| SEO-32 | English address, browser in German | each address speaks its one language, whatever the browser | the same | `en` | `pageLocale` |
| SEO-32 | English address after a visit to /de | each address speaks its one language, whatever the Host read before; nothing of it is kept | the same | `en` | `pageLocale`, `initLocale` |
| SEO-32 | dev server source, ?lang=fr | the dev server's sources have no address per language and take it from the query | not for search engines: the dev server is never indexed | `fr` | `pageLocale` |
| SEO-33 | all | no automatic redirect to another language version | managing multi-regional sites: "Avoid automatically redirecting users from one language version of a site to a different language version of a site." | external: what a page does at load shows only in a browser; the game moves to another language address only when the Host picks a language (chooseLocale in src/i18n/i18n.ts), never by itself | `chooseLocale` |
| SEO-34 | all | JavaScript never changes the canonical link | canonical: "specify the canonical URL in the HTML source code and make sure that JavaScript doesn't change the canonical link element" | external: what the scripts do to a head shows only in a browser; the canonical is written by the build (tools/seo/pages.ts) and no script of the game writes a link element (chooseLocale only reads the hreflang links) | `headTags`, `chooseLocale` |
| SEO-35 | all | duplicate addresses redirect to the canonical one | canonical: "Redirects: A strong signal that the target of the redirect should become canonical."; "use redirects to send traffic from the other URLs to your preferred URL" | external: Cloudflare Pages answers /index.html, /de.html, /about.html and /de/ with 308 to the clean address (observed 2026-12-08); no code of the game does it | Cloudflare Pages |
| SEO-36 | de | title and description in the page's language | UNBELEGT as an external rule: the game's own (CLAUDE.md, "Search engines"): a page found in a language speaks it | `translated` | `placeTexts`, `src/i18n/de.ts` |
| SEO-36 | es | the same | the same | `translated` | `placeTexts`, `src/i18n/es.ts` |
| SEO-36 | fr | the same | the same | `translated` | `placeTexts`, `src/i18n/fr.ts` |
