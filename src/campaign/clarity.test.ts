import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { carriedKeys, drillKeys, type Attempt, type Markers, type SchoolContext } from '../game/school';
import { STOCK } from '../game/hangar';
import { CAMPAIGN, PIM, RASK } from '../music/lines';
import { FlightModel } from '../ship/flight';
import { LASER_RANGE } from '../ship/ship';
import { CONTENDER, freshCampaign, goalsOf, MISSIONS, RANKS, rankProgress } from './campaign';
import { CRATE_PRICE, CRATE_WAIT, crateWhenOut, CUTTER_PRICE, inReach, SCOUT_AT } from './missions';
import { CUTTER_REACH } from './campaign';
import { rankText } from './texts';

/** A context for what the drills here read and do: the own ship, a drone, charges, the voice and the debt. */
function bench(charges = 0) {
  const flight = new FlightModel();
  const ctx = {
    me: { flight, radius: 300, perks: { ...STOCK, laserReach: CUTTER_REACH } },
    drone: null as { alive: boolean; radius: number; flight: { position: THREE.Vector3 } } | null,
    chargesLeft: charges,
    armed: [] as number[],
    owed: 0,
    said: [] as string[],
    dt: 0.1,
    field: { asteroids: new Map<string, { id: string; object: { position: THREE.Vector3 } }>() },
    mining(count: number) {
      ctx.chargesLeft = count;
      ctx.armed.push(count);
    },
    owe(coins: number) {
      ctx.owed += coins;
    },
    say(lines: string[]) {
      ctx.said.push(...lines);
      return true;
    },
    spawnDrone() {},
  };
  return { ctx, run: ctx as unknown as SchoolContext };
}
const attempt = () => ({ seconds: 0, litAt: NaN, held: 0, lastShot: 0, told: false, points: [] as THREE.Vector3[], next: 0, count: 0 }) as unknown as Attempt;

describe('what the campaign tells a Host who needs a number', () => {
  it('sends a crate of charges once the clone ran out short of what the job needs, its price on the debt and Rask saying so', () => {
    const { ctx, run } = bench(0);
    const a = attempt();
    // out, but the last charge's fuse may still break the rock: nothing yet
    crateWhenOut(run, a, true, 8);
    a.seconds = CRATE_WAIT - 0.1;
    crateWhenOut(run, a, true, 8);
    expect(ctx.armed).toEqual([]);
    a.seconds = CRATE_WAIT;
    crateWhenOut(run, a, true, 8);
    expect(ctx.armed).toEqual([8]);
    expect(ctx.owed).toBe(CRATE_PRICE);
    expect(ctx.said).toEqual([RASK.crate]);
    // carrying charges, or with enough out there, no crate
    const enough = bench(0);
    const b = attempt();
    b.seconds = 100;
    crateWhenOut(enough.run, b, false, 8);
    crateWhenOut(enough.run, b, false, 8);
    expect(enough.ctx.armed).toEqual([]);
    const carrying = bench(2);
    crateWhenOut(carrying.run, b, true, 8);
    expect(carrying.ctx.armed).toEqual([]);
    // the crate costs less than a print run of the job it saves, and less than the cutter
    expect(CRATE_PRICE).toBeLessThan(CUTTER_PRICE);
  });

  it('says whether the drone drifting in is within the cutter’s four hundred meters', () => {
    const { ctx, run } = bench();
    expect(inReach(run)).toBe(false);
    const reach = LASER_RANGE * CUTTER_REACH;
    expect(reach * 0.05).toBe(400);
    ctx.drone = { alive: true, radius: 300, flight: { position: new THREE.Vector3(0, 0, -(reach + 200)) } };
    expect(inReach(run)).toBe(true);
    ctx.drone.flight.position.z = -(reach + 400);
    expect(inReach(run)).toBe(false);
    const lane = MISSIONS.find((mission) => mission.id === 'dockingLane')!.drills[0];
    expect(lane.mark!(run, { count: 0, jinks: 0 } as Attempt)).toContain('close in');
    expect(lane.warn!(run, attempt())).toBe(true);
    ctx.drone.flight.position.z = -reach;
    expect(lane.mark!(run, { count: 0, jinks: 0 } as Attempt)).toContain('in reach');
    expect(lane.warn!(run, attempt())).toBe(false);
  });

  it('names the reach of a charge and of the cutter in the lines that brief them', () => {
    expect(CAMPAIGN.firstCut).toContain('sixty meters');
    expect(CAMPAIGN.cutterFitted).toContain('four hundred meters');
    expect(CAMPAIGN.hook).toContain('Press the key');
    expect(CAMPAIGN.hook).toContain('Press again to let go');
    expect(CAMPAIGN.lastOrbit).toContain('Burn until I say stable, then let go.');
  });

  it('shows in a job’s panel the autopilot’s key where a drill switches it off, and beside the trigger what the hull carries', () => {
    expect(drillKeys({ keys: ['turn', 'drive'], autopilot: false }, true, [])).toEqual(['turn', 'drive', 'autopilot']);
    expect(drillKeys({ keys: ['turn', 'autopilot'], autopilot: false }, true, [])).toEqual(['turn', 'autopilot']);
    expect(drillKeys({ keys: ['turn', 'fire'], autopilot: true }, true, ['torpedo', 'hook'])).toEqual(['turn', 'fire', 'torpedo', 'hook']);
    // a drill without the trigger names nothing of the hull's arms; the flight school's courses keep their own keys
    expect(drillKeys({ keys: ['turn', 'drive'] }, true, ['torpedo'])).toEqual(['turn', 'drive']);
    expect(drillKeys({ keys: ['turn', 'fire'], autopilot: false }, false, ['torpedo'])).toEqual(['turn', 'fire']);
    expect(carriedKeys({ torpedoes: 1, decoys: 0, perks: { ...STOCK, hook: false, overdrive: false } })).toEqual(['torpedo']);
    expect(carriedKeys({ torpedoes: 0, decoys: 2, perks: { ...STOCK, hook: true, overdrive: true } })).toEqual(['decoy', 'hook', 'overdrive']);
    // the claim survey drifts freely, and Nicole says so in flight
    const survey = MISSIONS.find((mission) => mission.id === 'claimSurvey')!.drills[0];
    expect(survey.autopilot).toBe(false);
    expect(survey.asides!.map((aside) => aside.line)).toContain(CAMPAIGN.freeDrift);
  });

  it('counts the ratings to the next rank, and names what gets the Host out once the debt is held', () => {
    expect(rankProgress(0)).toEqual({ rank: 'Unrated', from: 0, next: { name: 'Background', from: 50 } });
    expect(rankProgress(790)).toEqual({ rank: 'Local Feed', from: 250, next: { name: 'Regional Feed', from: 1200 } });
    expect(rankProgress(CONTENDER).next).toBeNull();
    expect(rankText(790)).toBe('Local Feed (790/1,200)');
    expect(rankText(CONTENDER + 5)).toBe(RANKS[RANKS.length - 1].name);
    const campaign = freshCampaign();
    expect(goalsOf(campaign)).toEqual([]);
    campaign.done.push('stickneyGrand');
    expect(goalsOf(campaign).map((goal) => goal.met)).toEqual([false, false, false]);
    campaign.done.push('swingShift', 'veronaDrop');
    campaign.ratings = CONTENDER;
    expect(goalsOf(campaign).map((goal) => goal.met)).toEqual([true, true, true]);
    // Nicole names them in the first race the Games watch, and Pim the way out after the first shift
    expect(MISSIONS.find((mission) => mission.id === 'lamplighter')!.drills.map((drill) => drill.line)).toContain(PIM.games);
    expect(MISSIONS.find((mission) => mission.id === 'stickneyGrand')!.drills.flatMap((drill) => drill.asides ?? []).map((aside) => aside.line)).toContain(CAMPAIGN.goals);
  });

  it('scans a body of ice held under the crosshair as long as Scout One, calls it ice, counts it, and narrows the search after a while', () => {
    const drain = MISSIONS.find((mission) => mission.id === 'theDrain')!.drills[1];
    const { ctx, run } = bench();
    // the nose looks down -z; a body of ice straight ahead, Scout One well off the nose
    ctx.field.asteroids.set('ice', { id: 'ice', object: { position: new THREE.Vector3(0, 0, -4000) } });
    ctx.drone = { alive: true, radius: 300, name: 'Scout One', flight: { position: SCOUT_AT.clone(), velocity: new THREE.Vector3() } } as never;
    const a = attempt();
    drain.enter!(run, a, null as unknown as Markers);
    for (let i = 0; i < 25; i++) {
      a.seconds += 0.1;
      drain.done(run, a, null as unknown as Markers);
    }
    expect(ctx.said).toEqual([CAMPAIGN.drainIce]);
    expect(drain.mark!(run, a)).toContain('scanned 1');
    // the same body once only
    a.seconds += 5;
    drain.done(run, a, null as unknown as Markers);
    expect(ctx.said).toEqual([CAMPAIGN.drainIce]);
    a.seconds = 46;
    drain.done(run, a, null as unknown as Markers);
    expect(ctx.said).toEqual([CAMPAIGN.drainIce, CAMPAIGN.drainHint]);
  });
});
