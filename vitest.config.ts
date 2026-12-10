import { configDefaults, defineConfig } from 'vitest/config';
import { SLOWDOWN } from './src/test/timeout';

/** Unit tests of the deterministic core: they run in Node, without a browser. */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // the campaign's jobs, flown by a simulated Host, take a few minutes: `npm run jobs` (JOBS set) flies them
    exclude: process.env.JOBS ? configDefaults.exclude : [...configDefaults.exclude, 'src/campaign/jobs.*.test.ts'],
    environment: 'node',
    // many tests fly whole rounds or courses, seconds of work on a busy machine and more on the
    // site's build machine, which runs them before every build; a test's verdict is its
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
        // the relief bakes), which the tests run themselves; Node has no worker scope to post from
        'src/world/fracture.worker.ts',
        'src/world/milkyway.worker.ts',
        'src/world/relief.worker.ts',
        // the sponsor break's screen and the satire ad's card in the page's DOM, which Node has not;
        // what they show (the waits, the sponsors, their texts) is in game/sponsors and game/satire-ads, tested
        'src/game/sponsorbreak.ts',
        'src/game/satire-show.ts',
      ],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'test-results/coverage',
      // Each folder's floor (%), measured 2026-12-08 and set half a point under it: a bot decides
      // by Math.random, so two runs of the same tests take a branch more or less (seen: 0.08 in
      // src/ship). Raised as tests are added, never lowered; the goal is 100 (CLAUDE.md).
      thresholds: {
        'functions/**': { statements: 92.3, branches: 83.0, functions: 94.7, lines: 96.2 },
        'src/*.ts': { statements: 60.8, branches: 61.8, functions: 43.9, lines: 62.2 },
        'src/campaign/**': { statements: 57.2, branches: 39.5, functions: 41.2, lines: 56.9 },
        'src/game/**': { statements: 38.0, branches: 25.5, functions: 36.0, lines: 38.3 },
        'src/handbook/**': { statements: 100, branches: 100, functions: 100, lines: 100 },
        'src/i18n/**': { statements: 62.9, branches: 57.5, functions: 66.1, lines: 60.4 },
        'src/input/**': { statements: 45.7, branches: 55.5, functions: 46.1, lines: 44.9 },
        'src/music/**': { statements: 55.7, branches: 62.6, functions: 53.0, lines: 55.6 },
        'src/net/**': { statements: 60.6, branches: 53.7, functions: 51.9, lines: 64.2 },
        'src/ship/**': { statements: 74.4, branches: 72.2, functions: 69.8, lines: 75.3 },
        'src/sound/**': { statements: 6.1, branches: 12.7, functions: 10.6, lines: 5.1 },
        'src/view/**': { statements: 24.3, branches: 22.2, functions: 30.4, lines: 23.7 },
        'src/world/**': { statements: 70.4, branches: 71.4, functions: 66.7, lines: 71.0 },
      },
    },
  },
});
