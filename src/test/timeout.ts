/**
 * How long a test may run (ms). Under `npm run coverage` (COVERAGE set) every test runs some four
 * times slower, measured on the workflow CI's runner, so every limit grows with it: the global one
 * in vitest.config.ts and the longer ones a test names itself (`longTest`). A test's verdict is its
 * assertions, never the wall clock.
 */
export const SLOWDOWN = process.env.COVERAGE ? 5 : 1;

/** A test's own limit, longer than the global one, grown under coverage like it. */
export const longTest = (ms: number) => ms * SLOWDOWN;
