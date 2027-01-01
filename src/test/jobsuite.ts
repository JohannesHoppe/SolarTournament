import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { complete, freshCampaign, MISSIONS, outfitFor, type Campaign, type Mission } from '../campaign/campaign';
import { flyJob, JobWorld, type JobRun } from './jobs';
import { CASUAL, host, MIDDLING } from './jobhost';
import { behaviorsOf, BEHAVIORS } from './jobbehaviors';
import { chapterOf } from '../campaign/boardrows';
import { Randomizer, textSeed } from '../random';

/** How long the warm-up world may take to build (ms): seconds alone, far longer with six shards and other work on the machine. */
const WARM_UP = 300000;

/**
 * The campaign's jobs flown by a simulated Host of middling skill (see jobhost), drill by drill,
 * through the drills' own code (see jobs.ts): what a Host is asked to fly, a middling bot must
 * manage (CLAUDE.md, Plausibility). A drill that cannot be done (a start inside rock or outside
 * its own zone, a target out of reach, a clock too short, a fail that loops) fails here instead
 * of for a player. The jobs are spread over a few test files (src/campaign/jobs.*.test.ts) so
 * they fly side by side; `npm run jobs` runs them. Each job is flown on several seeds and won by a
 * majority of them (see SEEDS); each file prints what its jobs won. `JOB=<id>` flies that job (`JOB=<id>,<id>` those jobs)
 * alone, `SEEDS=<n>` on n seeds, `SEED=<n>` from its n-th seed on, and `TRACE=<s>` prints where
 * the clone is every that many seconds of it; `STRICT=1` holds the outmatched jobs (see
 * OUTMATCHED) to winning too, on every seed. `CASUAL=1` flies the story's jobs with a casual Host
 * instead (see jobhost, CASUAL, and casualWon): the story's gate for a Host who plays now and then.
 */

/** A drill is given this long (s of simulated time), and this many attempts. */
export const DRILL_LIMIT = 900;
export const ATTEMPTS = 8;
/** The clone may be lost to the place itself (rock, ground, a hull, a ring, the well, the air) this often in a job before the job counts as one a Host cannot fly; deaths in a fight are the fight's. */
export const CRASHES = 4;
const PLACE_DEATHS = ['rock', 'hull', 'gate', 'well', 'air', 'ministry'];
/** A job may take this long to fly on a busy machine (ms): its verdict is its assertions, never the wall clock. */
const JOB_TIMEOUT = 600_000;

/**
 * A job is flown on up to this many seeds (the bots' and the Host's dice), `SEEDS=<n>` to change it,
 * and judged won when the middling Host wins most of them, however close: one seed alone is a
 * coin thrown, so a change of no consequence (a thousandth of a heat point a second) flipped a
 * close job and the verdict with it. Flying stops once the verdict is certain (a majority won, or no longer
 * reachable), so a job won seed after seed costs three flights, a close one up to five.
 */
export const SEEDS = Math.max(1, Number(process.env.SEEDS ?? 5));
/**
 * A close job whose verdict flips between runs gets more seeds here (its id: how many), never an
 * exemption: those won by only 3 of 4 or 3 of 5 seeds when measured (firstDeath 2 of its first 5, 12 of 15; pilotEpisode 2 of its
 * first 5, 4 of 7), and won again on seven; bounty:io:2 lost 4 of its first 6 and won 6 of 10 on eleven (11 of 14 from seed 100).
 */
const SEEDS_OF: Readonly<Record<string, number>> = {
  ...Object.fromEntries(
    ['ambush:eris', 'ambush:lantern', 'firstDeath', 'pilotEpisode', 'bounty:callisto:1', 'bounty:enceladus:2', 'bounty:enceladus:3', 'bounty:ganymede:2', 'bounty:granary:3', 'bounty:iapetus:1', 'bounty:lantern:2', 'bounty:pluto:3', 'bounty:triton:3'].map((id) => [id, 7]),
  ),
  'bounty:io:2': 11,
  hollowJack: 11,
};

/**
 * The jobs a middling bot does not win as they are built, each with what the runs measured
 * (`STRICT=1 SEEDS=5`, flying stopped once the verdict was certain). They are flown all the same,
 * and checked for what any job must be (no clone printed in rock, no attempt failing before a
 * Host can act); their verdict is for the designer, not for a bot. Most are fights of one against
 * several: two raiders press it at once (see bots, pressOn), and a middling bot loses to two
 * pressing it, mostly to shots into its drive and reactor from the one behind it. A job won on
 * most seeds is judged like any other, however close (see SEEDS).
 */
export const OUTMATCHED: Readonly<Record<string, string>> = {};

/**
 * The casual gate (`CASUAL=1`, see jobhost, CASUAL): every job of the story (no side job, no bar,
 * no night in the Pit) flown by a casual Host; in the first hour, from Cold Boot through Occator's chapter (up to FIRST_HOUR), a
 * win needs every drill done within CASUAL_ATTEMPTS attempts and the clone lost to the place
 * itself at most CASUAL_CRASHES times in any drill; after it, a
 * job is won as the middling Host wins one (see won).
 */
export const CASUAL_RUN = !!process.env.CASUAL;
export const FIRST_HOUR = 3;
export const CASUAL_ATTEMPTS = 2;
export const CASUAL_CRASHES = 1;
const storyJob = (mission: Mission) => !mission.side && !mission.bar && !mission.pit && !mission.open;
const firstHour = (mission: Mission) => (chapterOf(mission) ?? Infinity) <= FIRST_HOUR;

/** Whether a casual Host's flight of a job won it (see CASUAL_RUN). */
function casualWon(mission: Mission, run: JobRun): boolean {
  if (!firstHour(mission)) return won(run);
  return run.done && run.drills.every((drill) => drill.attempts <= CASUAL_ATTEMPTS && drill.deaths.filter((cause) => PLACE_DEATHS.includes(cause)).length <= CASUAL_CRASHES);
}

/** The jobs known to fail some attempts at once (see OUTMATCHED for why). */
const QUICK_KNOWN: readonly string[] = [];

/**
 * The campaign as a Host has it when a job comes up at the earliest: every story job before it
 * done; a side job's chain (a bounty's tier before it, a side trip before its echo) followed down
 * to the story job that offers the first of it, every story job up to that one done and then the
 * chain's side jobs before this one, in order.
 */
export function campaignFor(mission: Mission): Campaign {
  const campaign = freshCampaign();
  const chain: Mission[] = [];
  let anchor = mission;
  while (anchor.side) {
    anchor = MISSIONS.find((m) => m.id === anchor.side)!;
    chain.unshift(anchor);
  }
  const until = mission.side ? MISSIONS.indexOf(anchor) + 1 : MISSIONS.indexOf(mission);
  for (const before of MISSIONS.slice(0, until)) if (!before.side) complete(campaign, before);
  for (const before of chain) if (before.side) complete(campaign, before);
  // and what the job fits as it begins (see Mission.outfit)
  outfitFor(campaign, mission);
  return campaign;
}

/** How a job went, drill by drill, for a failure's message. */
export function report(run: JobRun): string {
  const drills = run.drills.map((d) => {
    const fails = [...new Set(d.fails)].map((line) => `"${line.slice(0, 80)}" ×${d.fails.filter((f) => f === line).length}`);
    return `  drill ${d.index}${d.done ? '' : ' NOT DONE'}: ${d.seconds.toFixed(0)} s, ${d.attempts} attempt(s)${d.quick ? `, ${d.quick} failed at once` : ''}${fails.length ? `, started over: ${fails.join(', ')}` : ''}`;
  });
  return [`${run.seconds.toFixed(0)} s, deaths ${JSON.stringify(run.deaths.causes)}${run.buried ? `, printed in rock ${run.buried}×` : ''}`, ...drills].join('\n');
}

/**
 * How often a try at each drill was won over a job's flights, for the drills that were ever failed
 * ("drill 2 won 3 of 7 tries"): what tells a fight that is lost now and then from one nobody loses.
 */
export function tries(runs: readonly JobRun[]): string {
  const drills = new Map<number, { won: number; tries: number }>();
  for (const { index, done, attempts } of runs.flatMap((run) => run.drills)) {
    const drill = drills.get(index) ?? { won: 0, tries: 0 };
    drill.won += done ? 1 : 0;
    drill.tries += attempts;
    drills.set(index, drill);
  }
  return [...drills].filter(([, drill]) => drill.tries > drill.won).map(([index, drill]) => `; drill ${index} won ${drill.won} of ${drill.tries} tries`).join('');
}

/** The jobs are flown in this many test files side by side, each a share of MISSIONS in order. */
export const SHARDS = 6;

/** The share `k` (from 1) of the jobs (see SHARDS). */
export function flyShard(k: number) {
  flyJobs(Math.floor(((k - 1) * MISSIONS.length) / SHARDS), Math.floor((k * MISSIONS.length) / SHARDS));
}

/** Where the clone is and what the drill shows, every TRACE seconds (see the file's comment). */
function tracer(every: number): (world: JobWorld) => void {
  let last = -Infinity;
  const at = (v: { x: number; y: number; z: number }) => `${Math.round(v.x)},${Math.round(v.y)},${Math.round(v.z)}`;
  return (world) => {
    if (world.now - last < every) return;
    last = world.now;
    const f = world.me.flight;
    const others = world.ships.filter((s) => s !== world.me && s.alive).map((s) => `${s.name}@${Math.round(s.flight.position.distanceTo(f.position))}/${Math.round(s.hull)}`);
    console.log(`${world.now.toFixed(1)} drill ${world.drillIndex}${world.attempt?.live ? '' : ' (said)'} ${world.me.alive ? '' : 'DEAD '}at ${at(f.position)} ${Math.round(f.velocity.length())} u/s hull ${Math.round(world.me.hull)} | ${world.school.mark} | ${world.note} | ${others.join(' ')}`);
  };
}

/** Whether Math.random is called by three.js naming an object it builds (its generateUUID), told by the few frames above the call. */
function namingObject(): boolean {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 10;
  const stack = new Error().stack ?? '';
  Error.stackTraceLimit = limit;
  return stack.includes('generateUUID');
}

/**
 * The dice of the bots' and the Host's hands, which use Math.random: seeded, so a flight comes
 * out alike every time; set up for the tests of the describe block it is called in, `roll`
 * seeds them before a flight.
 */
export function seededDice(): { roll: (seed: number) => void } {
  let random = new Randomizer(1);
  // three.js names every object it builds by Math.random (generateUUID): those names come from a
  // stream of their own, so building an object (a ship's plume, a wreck, a world) never moves the
  // dice of the pilots and bots, whatever a change adds to what is built
  let naming = new Randomizer(2);
  // a world built once before any job fills what the game builds on first use (the rock shapes of
  // a detail, ...): three.js names every object it makes with Math.random, so a job flown first,
  // or alone (JOB), would otherwise draw other dice than the same job flown after others
  // (building it bakes the shapes' meshes: on a busy machine far longer than a hook's default 10 s, WARM_UP)
  beforeAll(() => {
    const first = MISSIONS[0];
    new JobWorld(first, campaignFor(first), host(BEHAVIORS[first.id]));
  }, WARM_UP);
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockImplementation(() => (namingObject() ? naming : random).nextFloat());
  });
  afterEach(() => vi.restoreAllMocks());
  return {
    roll(seed) {
      random = new Randomizer(seed);
      naming = new Randomizer(2);
    },
  };
}

/** The jobs of MISSIONS from `from` up to `to` (indices), each flown in a test of its own. */
export function flyJobs(from: number, to: number) {
  describe(CASUAL_RUN ? 'the story’s jobs, flown by a casual Host' : 'the campaign’s jobs, flown by a middling Host', () => {
    const dice = seededDice();

    const only = process.env.JOB?.split(',');
    const unknown = only?.filter((id) => !MISSIONS.some((m) => m.id === id)) ?? [];
    if (unknown.length) throw new Error(`no such job: ${unknown.join(', ')}`);
    const trace = Number(process.env.TRACE ?? 0);
    const jobs = MISSIONS.slice(from, to).filter((m) => (!only || only.includes(m.id)) && (!CASUAL_RUN || storyJob(m)));
    // a share with none of the job asked for (JOB) has nothing to fly
    if (!jobs.length) it.skip('none of these jobs is asked for', () => undefined);
    for (const mission of jobs) {
      // STRICT=1 holds every job to winning, the outmatched too (to see which of them a change has made winnable)
      const outmatched = process.env.STRICT ? undefined : OUTMATCHED[mission.id];
      // a trial's round is a whole round of the Games after its drills, flown by the balance runs
      // a night in the Pit is never done: it ends when the clone does (see CampaignRun.cloneLost)
      const endless = !!mission.pit;
      const name = `${mission.id}${mission.trial ? ' (its drills)' : ''}${endless ? ' (flown; never done: the night ends with the clone)' : outmatched ? ` (flown; not won by a middling bot: ${outmatched})` : ''}`;
      it(name, () => {
        // an outmatched job or a night in the Pit has no verdict to reach: one flight checks what every job must be
        const seeds = outmatched || endless ? 1 : Math.max(SEEDS, SEEDS_OF[mission.id] ?? 0);
        const need = Math.floor(seeds / 2) + 1;
        let wins = 0;
        let flown = 0;
        let lost: string | null = null;
        const runs: JobRun[] = [];
        for (let seed = 0; seed < seeds && wins < need && flown - wins <= seeds - need; seed++) {
          // SEED=<n> starts at other dice (the n-th of the job's seeds), to see how far its outcome is chance
          dice.roll(textSeed(mission.id) + Number(process.env.SEED ?? 0) + seed);
          const pilot = CASUAL_RUN ? host(behaviorsOf(mission.id, true), CASUAL) : host(BEHAVIORS[mission.id], MIDDLING);
          const run = flyJob(mission, campaignFor(mission), pilot, DRILL_LIMIT, CASUAL_RUN && firstHour(mission) ? CASUAL_ATTEMPTS : ATTEMPTS, trace > 0 ? tracer(trace) : undefined);
          runs.push(run);
          const text = report(run);
          flown++;
          if (only) console.log(`${mission.id}, seed ${seed}: ${run.done ? 'done' : 'not done'}\n${text}`);
          // what every job must be, on every seed: never a clone printed in rock, never an attempt that fails before a Host can act
          expect(run.buried, text).toBe(0);
          // (but where the drill is known to fail at once, see QUICK_KNOWN)
          if (!QUICK_KNOWN.includes(mission.id)) for (const drill of run.drills) expect(drill.quick, text).toBe(0);
          if (CASUAL_RUN ? casualWon(mission, run) : won(run)) {
            wins++;
          } else lost ??= `seed ${seed}: ${text}`;
        }
        shares.push(`${mission.id}: ${wins} of ${flown} won${outmatched ? ' (outmatched)' : endless ? ' (endless)' : ''}${tries(runs)}`);
        if (outmatched || endless) return;
        expect(wins, `won ${wins} of ${flown} seeds, ${need} needed; the first lost, ${lost}`).toBeGreaterThanOrEqual(need);
      }, JOB_TIMEOUT * Math.max(SEEDS, SEEDS_OF[mission.id] ?? 0));
    }
  });
}

/** What the jobs of this file won, seeds won of seeds flown, printed once they are flown (see SEEDS). */
const shares: string[] = [];
afterAll(() => {
  if (shares.length) process.stdout.write(`the jobs' seeds won:\n${shares.join('\n')}\n`);
});

/** Whether a job's flight won it: every drill done within its attempts, the clone lost to the place itself no more than CRASHES times. */
function won(run: JobRun): boolean {
  const crashes = PLACE_DEATHS.reduce((sum, cause) => sum + (run.deaths.causes[cause] ?? 0), 0);
  return run.done && run.drills.every((drill) => drill.attempts <= ATTEMPTS) && crashes <= CRASHES;
}
