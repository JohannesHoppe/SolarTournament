import { afterAll, describe, expect, it } from 'vitest';
import { BOND_MAX } from '../campaign/bill';
import { complete, freshCampaign, hullOf, nextMission, outfitFor, printClone, rankOf, type Campaign, type Mission } from '../campaign/campaign';
import { scar, scarOf } from '../campaign/scars';
import { empty, openWants, satisfy, SOME } from '../campaign/wants';
import { chapterOf } from '../campaign/boardrows';
import { textSeed } from '../random';
import { behaviorsOf, BEHAVIORS } from './jobbehaviors';
import { CASUAL, host, MIDDLING } from './jobhost';
import { flyJob, type JobRun, type JobWorld } from './jobs';
import { ATTEMPTS, DRILL_LIMIT, seededDice } from './jobsuite';

/**
 * The whole story in one sitting (`npm run story`): a simulated Host flies Lot 7731 from its first
 * job to its last on one campaign, as the browser keeps it. Where the jobs' suite (see jobsuite)
 * flies each job on a campaign as good as it can be, here every clone lost stays: its scar on the
 * hull, its print paid from the wallet or put on the debt, for every job after it. A trial's round
 * of the Games is flown by the balance runs; here its drills are flown and it counts as passed.
 *
 * It prints what a play test would say: each job with its flying time, its attempts and its clones
 * lost, the wallet, the debt and the rank after it, and the drills it snagged at. `SEED=<n>` flies
 * it with other dice.
 */

/** A job given up is taken up again from the star map, at most this many flights in all; a Host who needs more is stuck. */
export const GOES = 3;
/** A drill started over this often is a snag: named in the report. */
export const SNAG = 3;
/** The story may take this long to fly on a busy machine (ms). */
const STORY_TIMEOUT = 3 * 60 * 60_000;

/** A job of the story as it went. */
interface Page {
  mission: Mission;
  goes: number;
  seconds: number;
  attempts: number;
  drills: number;
  deaths: Record<string, number>;
  snags: string[];
  coins: number;
  bond: number;
  ratings: number;
}

/** What a clone's death leaves on the campaign the moment it happens (as CampaignRun.cloneLost): the scar, the print, the hull outfitted with both. */
function loseClones(campaign: Campaign): (world: JobWorld) => void {
  let counted = 0;
  return (world) => {
    for (; counted < world.deaths.list.length; counted++) {
      const struck = world.deaths.list[counted];
      scar(campaign.scars, scarOf(struck, undefined) ?? scarOf(null, struck));
      campaign.kit = [];
      printClone(campaign);
      world.me.outfit(hullOf(campaign));
    }
  };
}

/** The drills of a flight started over SNAG times or more, or never done, with why. */
function snagsOf(run: JobRun): string[] {
  return run.drills
    .filter((drill) => !drill.done || drill.fails.length >= SNAG)
    .map((drill) => {
      const why = [...new Set(drill.fails)].map((line) => `${line === 'clone lost' ? `clone lost (${[...new Set(drill.deaths)].join(', ')})` : `"${line.slice(0, 70)}"`} ×${drill.fails.filter((f) => f === line).length}`);
      return `drill ${drill.index}${drill.done ? '' : ' NOT DONE'}, ${drill.attempts} attempts, ${drill.seconds.toFixed(0)} s: ${why.join('; ')}`;
    });
}

/** The Host seen to between two jobs, as the board's buttons say: whatever ran empty met by its first way, which costs nothing (see campaign/wants, whose test walks them). */
function tend(campaign: Campaign) {
  for (const want of openWants(campaign)) if (empty(campaign.wants, want)) satisfy(campaign.wants, want, SOME);
}

/** Flies the story to its end, or to the job the Host is stuck in; one page a job. */
function flyStory(casual: boolean, roll: (seed: number) => void): { campaign: Campaign; pages: Page[]; stuck: Mission | null } {
  const campaign = freshCampaign();
  const pages: Page[] = [];
  for (let mission = nextMission(campaign); mission; mission = nextMission(campaign)) {
    outfitFor(campaign, mission);
    const page: Page = { mission, goes: 0, seconds: 0, attempts: 0, drills: 0, deaths: {}, snags: [], coins: 0, bond: 0, ratings: 0 };
    pages.push(page);
    let done = false;
    while (!done && page.goes < GOES) {
      roll(textSeed(mission.id) + 1000 * page.goes + Number(process.env.SEED ?? 0));
      const run = flyJob(mission, campaign, host(casual ? behaviorsOf(mission.id, true) : BEHAVIORS[mission.id], casual ? CASUAL : MIDDLING), DRILL_LIMIT, ATTEMPTS, loseClones(campaign));
      done = run.done;
      page.goes++;
      page.seconds += run.seconds;
      page.drills = Math.max(page.drills, run.drills.length);
      for (const drill of run.drills) page.attempts += drill.attempts;
      for (const [cause, n] of Object.entries(run.deaths.causes)) page.deaths[cause] = (page.deaths[cause] ?? 0) + n;
      page.snags.push(...snagsOf(run));
    }
    if (done) {
      complete(campaign, mission);
      tend(campaign);
    }
    Object.assign(page, { coins: campaign.coins, bond: campaign.bond, ratings: campaign.ratings });
    if (!done) return { campaign, pages, stuck: mission };
  }
  return { campaign, pages, stuck: null };
}

/** The story as a table, and under it where it snagged. */
function table(pages: Page[]): string {
  const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;
  const rows = [['ch', 'job', 'time', 'goes', 'drills', 'attempts', 'lost', 'wallet', 'debt', 'rank', 'by']];
  for (const p of pages) {
    const lost = Object.values(p.deaths).reduce((sum, n) => sum + n, 0);
    rows.push([String(chapterOf(p.mission) ?? ''), p.mission.id, minutes(p.seconds), String(p.goes), String(p.drills), String(p.attempts), String(lost), String(p.coins), String(p.bond), rankOf(p.ratings), Object.entries(p.deaths).map(([cause, n]) => `${cause} ${n}`).join(', ')]);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
  const seconds = pages.reduce((sum, p) => sum + p.seconds, 0);
  return [...rows.map((row) => row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd()), `${pages.length} jobs, ${minutes(seconds)} (m:ss) of flying`, 'snags:', ...pages.flatMap((p) => p.snags.map((snag) => `  ${p.mission.id}, ${snag}`))].join('\n');
}

/** Flies the story with a middling or a casual Host, in a test of its own. */
export function tellStory(casual: boolean) {
  const who = casual ? 'a casual Host' : 'a middling Host';
  let told = '';
  describe('the story of Lot 7731 in one sitting', () => {
    const dice = seededDice();
    it(`is flown to its end by ${who}, its scars, prints and debts kept from job to job`, () => {
      const { campaign, pages, stuck } = flyStory(casual, dice.roll);
      told = table(pages);
      expect(stuck?.id ?? null, told).toBeNull();
      expect(campaign.coins).toBeGreaterThanOrEqual(0);
      expect(campaign.bond).toBeLessThanOrEqual(BOND_MAX);
    }, STORY_TIMEOUT);
  });
  afterAll(() => {
    process.stdout.write(`the story, flown by ${who}:\n${told}\n`);
  });
}
