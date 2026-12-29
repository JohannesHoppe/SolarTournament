# src/truths

The foreign truths in code: for every binding table in `docs/truths/<area>.md`, the same rows as `<area>.truths.ts`, each with the result its source demands per variant and a check that runs the production code for that variant.

- `truth.ts`: the row (`Truth`), the reader of a doc's table (`docRows`) and the rows a code table stands for (`codeRows`).
- `truths.test.ts`: the contract test. It fails when a doc has no code table or a code table no doc, when a doc and its code table differ in any row, variant or expected line, when a row has neither a check nor the reason none can be, and when a check's result differs from the table. Part of `npm test`.
- `cloudflare.truths.ts`, `input.truths.ts`, `licenses.truths.ts`, `privacy.truths.ts`, `seo.truths.ts`, `share.truths.ts`, `sky.truths.ts`, `webpush.truths.ts`: one area's table each (see `docs/truths/README.md` for the areas).
- `pagesheaders.ts`: how Cloudflare Pages applies a `_headers` file to a request, as its documentation says and the stages showed it: the foreign side the checks of `cloudflare.truths.ts` and `seo.truths.ts` hold the site's `_headers` against.

A new row goes into the doc and the code table in the same commit, and only with Johannes' yes (CLAUDE.md, "Foreign truths").
