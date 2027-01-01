import { configDefaults, defineConfig } from 'vitest/config';
import { SLOWDOWN } from './src/test/timeout.ts';

/** Unit tests of the deterministic core: they run in Node, without a browser. */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // the campaign's jobs, flown by a simulated Host, take a few minutes: `npm run jobs` (JOBS set) flies them
    exclude: process.env.JOBS ? configDefaults.exclude : [...configDefaults.exclude, 'src/campaign/jobs.*.test.ts', 'src/campaign/story.*.test.ts'],
    environment: 'node',
    // two test files at a time on a developer's machine, which other work shares (TEST_WORKERS=<n> for more); every core in CI
    ...(process.env.CI ? {} : { maxWorkers: Number(process.env.TEST_WORKERS) || 2 }),
    // many tests fly whole rounds or courses, seconds of work on a busy machine and more on
    // the workflow CI's, which runs them before a commit goes live; a test's verdict is its
    // assertions, never the wall clock; under coverage every test runs slower, and so may take longer (src/test/timeout.ts)
    testTimeout: 60_000 * SLOWDOWN,
    // `npm run coverage`: what of src the unit tests run, by statements, branches, functions and
    // lines; each folder held to at least what it had (a ratchet, see CLAUDE.md "Test coverage")
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'functions/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/test/**',
        // the comet drawn with WebGL (meshes, shaders, sprites, buffers laid out for the GPU), which Node cannot run; its logic lives in game/comet, tested
        'src/game/cometview.ts',
        // a worker's entry: it only hands a Worker's messages to the job it runs (runJob, bakeSkyPart,
        // the relief and soil bakes), which the tests run themselves; Node has no worker scope to post from
        'src/world/eroded.worker.ts',
        'src/world/fracture.worker.ts',
        'src/world/milkyway.worker.ts',
        'src/world/relief.worker.ts',
        'src/world/soil.worker.ts',
        // the sponsor break's screen and the satire ad's card in the page's DOM, which Node has not;
        // what they show (the waits, the sponsors, their texts) is in game/sponsors and game/satire-ads, tested
        'src/game/sponsorbreak.ts',
        'src/game/satire-show.ts',
        // the round's HUD written to the page's DOM, its canvases and the WebGL scene, which Node has not;
        // what it marks (the ships in sight, the radar's marks, the crosshair, the references, the readouts, a race's plate) is in game/marks, tested
        'src/view/roundhud.ts',
        // the menu's screens written to the page's DOM, which Node has not: the ship on show and the hangar, the standings
        // and the scoreboard, the list of tournaments and its lobby; what they say and keep is in game/hangar and game/tournament, tested
        'src/view/hangarplate.ts',
        'src/view/scoreboard.ts',
        'src/view/tournaments.ts',
        // the menu, its plates (the solo round's, the flight school's, a new round's, the DJ's), the campaign's star map and the
        // Gullet's plate written to the page's DOM, which Node has not; what they keep and say is in game/ and campaign/, tested
        'src/view/menu.ts',
        'src/view/plates.ts',
        'src/view/board.ts',
        // the star map drawn on a canvas, with its buttons in the page's DOM, which Node has not; where everything stands on it is in view/maplayout, tested
        'src/view/starmap.ts',
        // the bar's answers, names and black night in the page's DOM, over the stage it moves; what is said and what a touch
        // does is in campaign/parlor, the bottles are world/loose's, the clone's steps view/stage's, all tested
        'src/view/parlor.ts',
        // the campaign's money on screen and its payday card in the page's DOM, which Node has not; their figures (who holds
        // the debt, the pay and the cut, before and after, the stars) are in campaign/debt, tested
        'src/view/money.ts',
        'src/view/payday.ts',
        'src/view/memories.ts',
        'src/view/cabin.ts',
        // the WebGL renderer, the composer's passes and the scene drawn once a frame, which Node cannot run; a frame's
        // steps are game/roundclock's steps, tested
        'src/view/render.ts',
        // the room's picture drawn into a cube and the shade in its corners, both on the GPU, which Node has not; they decide nothing of the round
        'src/view/mirror.ts',
        'src/view/occlusion.ts',
        'src/view/smoke.ts',
        // the round's looks and the air's sounds besides the HUD (novas, charges' lamps, the flare, exhaust, dust, patter,
        // a planet's air) in WebGL, Web Audio and the page's classes, which Node has not; they decide nothing of the round
        'src/view/roundfx.ts',
        // the wiring that builds the WebGL renderer, Web Audio and the page's DOM and hands every part what it needs; Node
        // cannot build it; each part is tested in its module
        'src/game/game.ts',
      ],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'test-results/coverage',
      // Each folder's floor (%), measured 2026-12-10 and set half a point under it: a bot decides
      // by Math.random, so two runs of the same tests take a branch more or less (seen: 0.08 in
      // src/ship). Raised as tests are added, never lowered; the goal is 100 (CLAUDE.md).
      // A part of the tests (COVERAGE_PART, CI's shards) reaches no floor by itself: only the parts merged are held to them.
      thresholds: process.env.COVERAGE_PART ? undefined : {
        'functions/**': { statements: 99.5, branches: 96.7, functions: 100, lines: 99.5 },
        'src/*.ts': { statements: 60.8, branches: 62.2, functions: 44.5, lines: 65 },
        'src/campaign/**': { statements: 93.6, branches: 83.6, functions: 94.1, lines: 94.6 },
        'src/game/**': { statements: 96.1, branches: 90.9, functions: 97.3, lines: 97.2 },
        'src/handbook/**': { statements: 100, branches: 100, functions: 100, lines: 100 },
        'src/i18n/**': { statements: 67.6, branches: 66.1, functions: 76.7, lines: 64.4 },
        'src/input/**': { statements: 48.1, branches: 58.7, functions: 49.0, lines: 47.2 },
        'src/music/**': { statements: 55.9, branches: 62.8, functions: 53.4, lines: 55.7 },
        'src/net/**': { statements: 98.3, branches: 96.2, functions: 98.2, lines: 99.0 },
        'src/ship/**': { statements: 93.8, branches: 91.6, functions: 94.4, lines: 94.8 },
        'src/sound/**': { statements: 6.1, branches: 12.7, functions: 10.6, lines: 5.1 },
        'src/truths/**': { statements: 97.5, branches: 74.9, functions: 96.3, lines: 99.1 },
        'src/view/**': { statements: 35.0, branches: 30.9, functions: 38.7, lines: 34.7 },
        'src/world/**': { statements: 95.4, branches: 88.0, functions: 92.7, lines: 96.1 },
      },
    },
  },
});
