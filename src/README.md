# src

The game itself: everything the browser runs. Vite serves it in development (`npm run dev`) and bundles it into `dist/` (`npm run build`). The pages in the repository's root (`index.html`, `radio.html`, the legal pages) load it.

The code is grouped by area, each folder with a README of its own:

| Folder | What it holds |
|---|---|
| [`game/`](game/) | The round: its flow, the modes, scoring, weapons and items, the flight school, Nicole's coaching |
| [`world/`](world/) | The arena: space, the asteroid field and everything that collides in it |
| [`ship/`](ship/) | The ships, how they fly and crash, and the bots that fly them |
| [`view/`](view/) | What the screen shows on top of the 3D scene: HUD, radar, effects, kill cam |
| [`input/`](input/) | Keyboard, mouse, gamepad and touch, merged into one set of controls |
| [`sound/`](sound/) | What the pilot hears besides the radio, and Nicole's voice |
| [`music/`](music/) | Radio 2584: the generated techno and everything the voices say |
| [`net/`](net/) | The online tournament: peer-to-peer messages, the lead browser, cheat checks |
| [`i18n/`](i18n/) | The four languages and their catalogs |
| [`truths/`](truths/) | The foreign truths in code: the binding tables of `docs/truths/` and their contract test against the production code |
| [`campaign/`](campaign/) | Lot 7731, the solo campaign: its missions, economy, story state and scenes |
| [`handbook/`](handbook/) | The numbers of the Pilot's Handbook, kept in step with the game and the README |
| [`test/`](test/) | Helpers shared by the unit tests |

The files at this level:

- `main.ts`: starts the game page (WebGL check, assets and how far they are on the loading screen, the `Game`), and the benchmark or the frame meter when the address asks for them.
- `bench.ts`: the benchmark (`?bench`, `?bench=<seconds>`, `&only=<sections>`): plays a fixed scene and measures what each feature, each rung of the quality ladder, each arena, each mode and each part of a world costs per frame, with a table on screen, in the console and as JSON; the frame meter (`?fps`) with the frame rate and the rung the governor is on. See the README's section "Performance".
- `radio-page.ts`: starts the radio page (tune in a title, play it, download it as WAV, save the last pressing again).
- `handbook-page.ts`: starts the Pilot's Handbook (`handbook.html`): translates it into the Host's language, fills in the game's numbers and names its keys as the Host's keyboard prints them.
- `about-page.ts`: starts the page that says what the game is (`about.html`): translates it into the Host's language.
- `seo.test.ts`: the pages as the build writes them for search engines (see `tools/seo/`), in every language.
- `licenses.test.ts`: what the build writes for the licenses (see `tools/licenses/`): the third-party notices from a project of its own on disk, the pages' foot with the source at the commit and the credits.
- `assets.ts`: loads the ship models, drive sprites and the planets' maps (the sharp ones only when the picture's quality asks for them), collects what is generated in code.
- `srgb.ts`: linear light as an sRGB byte and an sRGB byte as linear light, shared by the pictures baked in code and the tone of a ground's patches of dust.
- `random.ts`: the seeded random generator every browser shares, so all see the same world.
- `detmath.ts`: the mathematical functions of the game (sin, cos, tan, asin, acos, atan, atan2, exp, expm1, log, log1p, log2, log10, pow, sinh, cosh, tanh, cbrt, hypot), bit for bit the same on every processor and system, within 1 ulp of the true value and with `Math`'s special values; `Math`'s own differ in the last bits between x64 and ARM and between macOS and Linux, and every browser of a tournament has to compute the same world. Built from `+ - * /` and `Math.sqrt` only (fdlibm's algorithms). Every function beyond those comes from here; `detmath.test.ts` measures them against a reference in integers (`test/bigfloat.ts`) and pins their bits.
- `detthree.ts`: three.js's rotations on those functions (a quaternion from an axis and angle or Euler angles, slerp, turning towards, the angle between two vectors or rotations, a vector turned about an axis, rotation matrices, turning a geometry or an object, an object's rotation, a direction drawn at random) and the centripetal Catmull-Rom curve, for the shared world, whose code never uses three.js's own (they call `Math`'s); and what of three.js's own the logic reads besides: a camera's projection (the simulated Host's screen), a cylinder a collider is measured from and `mergeVertices` for the rocks' collision shape, the last two three.js's own code run while `Math`'s functions are detmath's (`deterministic`). What is only drawn may use three.js's own math. `detthree.test.ts` checks each against three.js's. `detmath.guard.test.ts` fails on any `Math` function, `**` or (in `world/`, `game/`, `net/`, `ship/`, `test/`) three.js trigonometry left in the code, and on three.js's `mergeVertices` and a camera's own projection in the folders where only logic uses them; `determinism.test.ts` plays a minute and a half of every arena's field (breaks, comets, contacts), its course and racing line, its probes and a flown ship, and pins their bits, which the workflow CI checks on x64 and ARM Linux.
- `glsl.test.ts`: every shader the game builds compiles as GLSL ES 3.00, which WebGL 2 takes: nothing in them named by one of its keywords or reserved words (`out`, `sample`, `filter`, …), which drops the whole program without an error in the game's own code.
- `storage.ts`: the browser's localStorage, safe where it is unavailable.
- `recorder.ts`: the input recorder, a ring buffer of the own ship's last minute step by step (the Host's controls, the mouse pointer, the commands flown, the ship before the step, its spin included), read in the console as `game.recorder` and saved with `game.recorder.download()`; replayed in tests by `src/test/cockpit.ts`; only in development, null and free in production.
- `share.ts`: the share button on every screen of the game (at the end of the radio box) and on the radio page and the handbook (alone in the corner): the link and text by where the Host is, the device's share sheet on touch, else a small menu to copy the link, e-mail it or post it through a network's plain share link. `share.test.ts` checks the links and texts.
- `devlog.ts`: the development log, a ring buffer of the round's deaths, ship contacts, shoves, bot decisions, where torpedoes went off, the hits on the President's battleship and its batteries' shots from sun and shade, the cheat checks other browsers' ships failed and what the lead's sync of the field set right, read in the console as `game.log`; only in development, null and free in production.
- `style.css`: the styles of all pages.

Unit tests sit next to the code they test (`*.test.ts`) and run with `npm test`; those of the voice tool sit here, since the tests run from `src/` only: `hearing.test.ts` (what a listener made of a line), `clonestore.test.ts` (the build cache's clone stores), `clipcache.test.ts` (the build cache's clips: made once and handed out as made, keyed by their recipe and what makes them, a damaged one made again, those none of the last renders used removed) and `prebuilt.test.ts` (the sprites the workflow CI rendered, taken by the site's build only whole and as their pointer names them; a download from a release tried again after a server error).
