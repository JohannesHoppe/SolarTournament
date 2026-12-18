import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IDLE } from '../input/input';
import { Randomizer } from '../random';
import { JobWorld, QUICK_FAIL, type Host } from './jobs';
import { campaignFor } from './jobsuite';
import { longTest } from './timeout';
import { MISSIONS, type Campaign, type Mission } from '../campaign/campaign';

/** A Host whose hands rest: whatever happens to the clone while it does nothing, no Host could have helped. */
const idle: Host = () => ({ controls: { ...IDLE }, brake: false, hook: false, selfDestruct: false, torpedo: false });

/** A drill's instruction is said within this long (s, simulated); a drill that never goes live fails here. */
const SAY_LIMIT = 120;

/**
 * How a drill begins when entered on its own, as a Host resuming a course or a job there finds
 * it: null when it went live and a resting Host neither lost the clone nor saw the attempt fail
 * within QUICK_FAIL of counting; else what went wrong (never live, the clone printed in rock or
 * lost, the attempt failed with its line). A drill passed over (by the Host's device, the
 * campaign) is named in `over`.
 */
export function drillStart(mission: Pick<Mission, 'name' | 'drills'> & Partial<Mission>, campaign: Campaign, index: number, over: string[]): string | null {
  const world = new JobWorld(mission as Mission, campaign, idle, index);
  const name = `${mission.id ?? mission.name} drill ${index}`;
  let steps = 0;
  while (!world.attempt?.live && !world.school.finished && world.drillIndex === index && steps++ < SAY_LIMIT / world.dt) world.step();
  if (world.drillIndex !== index || world.school.finished) {
    // a drill of words alone goes live and ends in the step its voice falls silent: begun, its line heard; else passed over
    const drill = mission.drills[index];
    if (!drill.talk || !world.school.heard.includes(drill.line)) over.push(name);
    return null;
  }
  const attempt = world.attempt;
  if (!attempt?.live) return `${name}: never went live`;
  const deaths = world.deaths.total;
  const said = world.said.length;
  // the attempt counts; a fail's line takes its time to say before the next attempt begins
  for (let k = 0; k < SAY_LIMIT / world.dt && world.attempt === attempt && attempt.seconds < QUICK_FAIL; k++) world.step();
  if (world.buried) return `${name}: the clone printed in rock`;
  if (world.deaths.total > deaths && attempt.seconds < QUICK_FAIL) return `${name}: the clone lost after ${attempt.seconds.toFixed(2)} s (${JSON.stringify(world.deaths.causes)})`;
  const again = world.attempt !== attempt && world.drillIndex === index && world.attempt?.rep === attempt.rep;
  if (again && attempt.seconds < QUICK_FAIL) return `${name}: failed after ${attempt.seconds.toFixed(2)} s: ${world.said.slice(said).join(' / ')}`;
  return null;
}

/** The bots' hands use Math.random: seeded for the tests of a file, so a run comes out alike every time. */
export function seededHands() {
  beforeEach(() => {
    const random = new Randomizer(1);
    vi.spyOn(Math, 'random').mockImplementation(() => random.nextFloat());
  });
  afterEach(() => vi.restoreAllMocks());
}

/** The campaign's jobs are checked in this many test files side by side, each every SHARES-th job of MISSIONS. */
const SHARES = 2;

/**
 * The test of the share `k` (from 1) of the campaign's jobs: every drill of each begins fairly
 * (see drillStart), and only a drill that may be passed over (Drill.skip) is.
 */
export function jobsBeginFairly(k: number) {
  const jobs = MISSIONS.filter((_, i) => i % SHARES === k - 1);
  it(`each drill of every ${SHARES}nd job from ${jobs[0].id} on, entered where a Host left off, goes live and neither fails nor kills a resting Host before it could act`, () => {
    const unfair: string[] = [];
    for (const mission of jobs) {
      const campaign = campaignFor(mission);
      mission.drills.forEach((drill, index) => {
        const over: string[] = [];
        const verdict = drillStart(mission, campaign, index, over);
        if (verdict) unfair.push(verdict);
        if (over.length && !drill.skip) unfair.push(`${over[0]}: passed over, though it never is`);
      });
    }
    expect(unfair).toEqual([]);
  }, longTest(300_000));
}
