# tools/logos

Sets the lettering of the sponsors' logos: every brand's name in its own face, as paths, so the page loads no font for them. Run `npm run logos` after a change here and commit the new `src/view/brandletters.ts`.

- `render.ts`: lays each name out (faces, weights, sizes, spacing, the swash under Colateral Cola, the rules beside Solar Wall Bonds' small word) and writes its outlines, set with opentype.js, letter by letter with their kerning, by the tone they are drawn in. Solar Wall Bonds has a lettering for each language that names it otherwise (Spanish, French).
- `fonts/`: the twelve faces and their licenses (see its README).

The icons beside the names are drawn by hand in `src/view/brandicons.ts`; `src/view/logos.ts` puts both together, in neon, in paint or as SVG. `src/view/logos.test.ts` holds the committed file to what this tool writes.
