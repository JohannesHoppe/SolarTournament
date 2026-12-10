# src/i18n

The game in English, German, Spanish and French.

- `i18n.ts`: `t('…')` translates a text where it is used, `msg('…')` marks one kept in a table and shown later through `t()`, `translatePage()` translates the pages' fixed texts (`data-i18n`, `data-i18n-attr`), filling in placeholders where a page hands it their values (the handbook's numbers); the language a page speaks (`pageLocale`: the one of its address, the English address English; on the dev server `?lang=` or the browser's), nothing of it kept.
- `links.ts`: the addresses of the site's pages in every language (`/handbook`, `/handbook-de`, …), shared by the build (`tools/seo/pages.ts`) and the pages' own script: `pointLinks` turns a text's links to the pages into their addresses in a language, `pageHref` the link to one page. On the built site `translatePage` puts every text back with its links so (`pageText`); on the dev server, which serves only the English sources, they stay the source files.
- `de.ts`, `es.ts`, `fr.ts`: the catalogs, keyed by the exact English text, each with its glossary and the voices' tone at the top.
- `i18n.test.ts`: fails on a text without translation, a translation without text, or broken placeholders.

`npm run i18n -- de` lists what a catalog still lacks. A new or changed text gets all three translations in the same commit; spoken lines are rendered again in every language (see `tools/voice/`).
