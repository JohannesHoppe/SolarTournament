/**
 * Runs every quality gate of the repository one after another and sums them up: types,
 * duplicates, the unit tests (the translations' completeness among them), and with `--full`
 * the campaign's jobs flown by a simulated Host, the browser tests and the balance runs. Every gate runs even when one before it failed, so
 * one run shows everything that is broken; the exit code is not zero when any gate failed.
 *
 * Run with `npm run check` (a few minutes at most) or `npm run check:full` (the campaign's
 * jobs, the browser tests and about fifty minutes of balance runs on top). DEV_PORT moves the dev server the
 * browser tests start, as for `npm run e2e`.
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

type Gate = { name: string; script: string; full?: boolean };

/** The gates in the order they run: the quick ones first, so a broken type shows within seconds. */
const GATES: Gate[] = [
  { name: 'Types', script: 'typecheck' },
  { name: 'Duplicates', script: 'dupes' },
  // the unit tests with their coverage, each folder held to its floor (vitest.config.ts)
  { name: 'Unit tests', script: 'coverage' },
  { name: 'Campaign jobs', script: 'jobs', full: true },
  // the story's jobs flown by a casual Host (src/test/jobsuite.ts, CASUAL)
  { name: 'Casual gate', script: 'jobs:casual', full: true },
  // the whole story on one campaign, scars and debt kept (src/test/story.ts)
  { name: 'Whole story', script: 'story', full: true },
  // the dev server the browser tests start renders the voices first; after changed lines that
  // takes longer than it waits, so they are rendered here beforehand
  { name: 'Voices', script: 'voice', full: true },
  // whoever speaks is understood: whisper.cpp hears every new line, where this machine has it
  { name: 'Listening', script: 'voice:listen', full: true },
  { name: 'Browser tests', script: 'e2e', full: true },
  { name: 'Balance runs', script: 'balance', full: true },
];

const full = process.argv.includes('--full');
const results: { name: string; ok: boolean; seconds: number }[] = [];
for (const gate of GATES.filter((gate) => full || !gate.full)) {
  console.log(`\n=== ${gate.name} (npm run ${gate.script})`);
  const start = Date.now();
  const run = spawnSync('npm', ['run', gate.script], { cwd: root, stdio: 'inherit' });
  results.push({ name: gate.name, ok: run.status === 0, seconds: (Date.now() - start) / 1000 });
}

console.log('\n=== Quality gates');
for (const { name, ok, seconds } of results) console.log(`${ok ? 'pass' : 'FAIL'}  ${name.padEnd(14)} ${seconds.toFixed(0).padStart(5)} s`);
if (!full) console.log('(campaign jobs, browser tests and balance runs: npm run check:full)');
process.exit(results.every((result) => result.ok) ? 0 : 1);
