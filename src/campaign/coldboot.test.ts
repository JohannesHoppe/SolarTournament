import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDLE, type Controls } from '../input/input';
import { atan2 } from '../detmath';
import { CAMPAIGN } from '../music/lines';
import { Randomizer } from '../random';
import { MAIN_THRUST, MAX_SPEED } from '../ship/flight';
import { Human, ORDINARY } from '../test/human';
import { flyJob, JOB_STEP, type Host, type JobWorld } from '../test/jobs';
import { host } from '../test/jobhost';
import { BELL_CAP, freshCampaign, hullOf, MISSIONS, SCRAP_DRIVE } from './campaign';
import { APPROACH_NEAR, BRAKE_CALL, brakeReach, MOUTH } from './missions';

/**
 * Cold Boot flown as a newcomer flies it, taking every word literally (see docs/campaign/STORY.md,
 * 0.1): it holds the drive from "open up the drive" on and lets go of it only for the brake, which
 * it holds a quarter second after Nicole says "Brake now", until the ship rests; told to fly into
 * the bay slowly, it holds the drive again all the same, and only after the second brake flies in
 * and docks as the job harness's Host does (see test/jobhost). It steers with the arrow keys, a
 * quarter second late, or with the mouse through the game's input (see test/human). Neither may
 * lose a clone, and the clamps must have the hull within a minute of the dock's line.
 */

/** A newcomer's reaction to a word it hears or a mark it sees (s). */
const REACTION = ORDINARY.reaction;
/** How long Nicole takes to reach "Brake now" in her line to brake (s, see JobWorld's pace of 0.38 s a word): its fourth word. */
const BRAKE_WORDS = 4 * 0.38;
/** The newcomer turns with the arrow keys while the mark lies more than this off the nose (rad, about 3°). */
const KEY_SLACK = 0.05;

const coldBoot = MISSIONS.find((mission) => mission.id === 'coldBoot')!;
const index = (line: string) => coldBoot.drills.findIndex((drill) => drill.line === line);
const APPROACH = index(CAMPAIGN.depotTurn);
const DOCK = index(CAMPAIGN.depotDock);

const local = new THREE.Vector3();
const none = new THREE.Vector3();

/** A newcomer's hands (see the file's comment): `steer` the arrow keys or the mouse. */
function newcomer(steer: 'keys' | 'mouse'): Host {
  const docker = host();
  let human: Human | null = null;
  let heard = 0;
  let phase: 'wait' | 'drive' | 'brake' | 'rest' | 'dock' = 'wait';
  let drives = 0;
  let brakeFrom = Infinity;
  /** What the newcomer saw of the mark on the nose, oldest first: it acts on what it saw REACTION ago. */
  const seen: { yaw: number; pitch: number }[] = [];
  return (world: JobWorld) => {
    const flight = world.me.flight;
    for (; heard < world.said.length; heard++) {
      const line = world.said[heard];
      if (line === CAMPAIGN.depotBrake) brakeFrom = world.now + BRAKE_WORDS + REACTION;
      if (line === CAMPAIGN.brakeNow) brakeFrom = world.now + REACTION;
    }
    // "open up the drive", and once more when told to fly in slowly
    if (phase === 'wait' && world.drillIndex === APPROACH && world.attempt?.live) phase = 'drive';
    if (phase === 'rest' && drives < 2 && world.drillIndex === DOCK && world.attempt?.live) phase = 'drive';
    if (phase === 'drive' && world.now >= brakeFrom) {
      phase = 'brake';
      drives++;
    }
    if (phase === 'brake' && flight.velocity.length() < 20) {
      phase = 'rest';
      brakeFrom = Infinity;
    }
    if (phase === 'rest' && drives >= 2) phase = 'dock';
    if (phase === 'dock' || phase === 'wait') return docker(world);
    const hands = { controls: { ...IDLE } as Controls, brake: phase === 'brake', hook: false, selfDestruct: false, torpedo: false };
    if (phase !== 'drive' || !world.waypoint) return hands;
    if (steer === 'mouse') {
      human ??= new Human(flight, JOB_STEP, 7, ORDINARY);
      Object.assign(hands.controls, human.fly(flight, world.waypoint, 'drive', none));
      return hands;
    }
    // the arrow keys, pressed while the mark it saw a reaction ago lay off the nose
    flight.toLocal(world.waypoint, local).normalize();
    seen.push({ yaw: atan2(local.x, -local.z), pitch: atan2(local.y, -local.z) });
    const late = seen.length > Math.round(REACTION / JOB_STEP) ? seen.shift()! : { yaw: 0, pitch: 0 };
    hands.controls.yaw = Math.abs(late.yaw) > KEY_SLACK ? Math.sign(late.yaw) : 0;
    hands.controls.pitch = Math.abs(late.pitch) > KEY_SLACK ? Math.sign(late.pitch) : 0;
    hands.controls.thrust = 1;
    return hands;
  };
}

describe('Cold Boot flown by a newcomer holding the drive', () => {
  let random = new Randomizer(1);
  beforeEach(() => {
    random = new Randomizer(7731);
    vi.spyOn(Math, 'random').mockImplementation(() => random.nextFloat());
  });
  afterEach(() => vi.restoreAllMocks());

  for (const steer of ['keys', 'mouse'] as const) {
    it(`steering with the ${steer === 'keys' ? 'arrow keys' : 'mouse'}: no clone lost, docked within a minute of the dock's line`, () => {
      let fastest = 0;
      let calls = 0;
      let heard = 0;
      const run = flyJob(coldBoot, freshCampaign(), newcomer(steer), 600, 4, (world) => {
        fastest = Math.max(fastest, world.me.flight.velocity.length());
        for (; heard < world.said.length; heard++) if (world.said[heard] === CAMPAIGN.brakeNow) calls++;
      });
      const dock = run.drills.find((drill) => drill.index === DOCK);
      const summary = `${run.done ? 'done' : 'not done'} in ${run.seconds.toFixed(0)} s, fastest ${(fastest * 0.05).toFixed(0)} m/s, "Brake now!" ${calls}×, deaths ${JSON.stringify(run.deaths.causes)}, dock ${dock?.seconds.toFixed(0)} s`;
      // the newcomer held the drive up to the cracked bell's cap, and was told to brake by the call
      expect(fastest, summary).toBeGreaterThan(BELL_CAP * 0.9);
      console.info(`Cold Boot, a newcomer steering with the ${steer}: ${summary}`);
      expect(run.done, summary).toBe(true);
      expect(run.deaths.total, summary).toBe(0);
      expect(dock!.seconds, summary).toBeLessThan(60);
    });
  }
});

describe("Cold Boot's approach and brake", () => {
  it('holds the cracked bell to 80 m/s until Pim welds the hull, the stock hull to the tournament limit', () => {
    expect(hullOf(freshCampaign()).cap).toBe(BELL_CAP);
    const welded = freshCampaign();
    welded.parts.push('patch');
    expect(hullOf(welded).cap).toBe(MAX_SPEED);
    expect(BELL_CAP * 0.05).toBe(80);
  });

  it('ends the approach at 1.2 km at the least, farther the faster the ship flies, with room to brake', () => {
    const ship = { flight: { velocity: new THREE.Vector3(), driveFactor: SCRAP_DRIVE } } as unknown as Parameters<typeof brakeReach>[0];
    expect(brakeReach(ship)).toBe(APPROACH_NEAR);
    ship.flight.velocity.set(BELL_CAP, 0, 0);
    expect(brakeReach(ship)).toBe(APPROACH_NEAR);
    ship.flight.velocity.set(MAX_SPEED, 0, 0);
    // at the tournament's limit the brake's own stopping distance and two seconds of flight
    const stop = (MAX_SPEED * MAX_SPEED) / (2 * MAIN_THRUST * SCRAP_DRIVE);
    expect(brakeReach(ship)).toBeCloseTo(stop + 2 * MAX_SPEED + 6000);
    expect(brakeReach(ship)).toBeGreaterThan(APPROACH_NEAR);
    // the drive dead: no brake to rely on, the approach ends at once
    ship.flight.driveFactor = 0;
    expect(brakeReach(ship)).toBe(Infinity);
  });

  it('calls the brake six seconds before the bay at the capped speed, well inside the approach', () => {
    expect(BRAKE_CALL * BELL_CAP).toBeLessThan(APPROACH_NEAR);
    expect(MOUTH.x).toBeGreaterThan(0);
  });
});
