import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BLACK_SHAKE } from '../campaign/campaign';
import { IDLE, type Controls } from '../input/input';
import type { Ring } from '../ship/bots';
import { AIM_ASSIST_RANGE, BRAKE_EASE, BRAKE_REST, type Opening } from '../ship/computer';
import { BOOST_RECHARGE, BURNOUT_DAMAGE } from '../ship/driveheat';
import { MAIN_THRUST, OVERDRIVE_RECHARGE } from '../ship/flight';
import { MAX_HULL, type Ship } from '../ship/ship';
import { destroyedLog, emptyField, recordingCabin, recordingSparks, shipFor } from '../test/round';
import { DEFAULT_ARENA } from '../world/arenas';
import { angleTo, setFromAxisAngle } from '../detthree';
import { BOOST_CAP } from './botbrief';
import { DRIVE_STEP, LEVELS, STOCK } from './hangar';
import { BRAKE_AIM, BRAKE_HOME, BRAKE_STEER, BRAKE_TAKEOVER, DODGE_DRIFT, DODGE_RECHARGE, Helm, type HelmCues, type HelmWorld } from './helm';
import type { Course } from './race';
import { TORPEDO_ARMING, type Torpedo } from './torpedoes';

const STEP = 1 / 60;
const UP = new THREE.Vector3(0, 1, 0);
const field = emptyField(DEFAULT_ARENA);

/** The own cockpit of a round the test sets: the own Host's ship flying ahead (-z) at `speed` (units/s), a rival far off, and what the flight computer was asked to show. */
function helm(speed = 0) {
  const me = shipFor('me', 'human', true);
  me.flight.velocity.set(0, 0, -speed);
  const rival = shipFor('rival');
  rival.flight.position.set(1e6, 0, 0);
  const torpedoes: Torpedo[] = [];
  const { destroyed, deaths } = destroyedLog();
  const world = {
    me: me as Ship | null,
    ships: [me, rival] as Ship[],
    field,
    torpedoes: { list: torpedoes },
    time: 10,
    roundMode: 'deathmatch' as HelmWorld['roundMode'],
    course: null as Course | null,
    rings: [] as Ring[],
    school: null as HelmWorld['school'],
    wrecks: { raycast: (_o: THREE.Vector3, _d: THREE.Vector3, _m: number) => null as { wreck: { velocity: THREE.Vector3 }; distance: number } | null },
    fleet: null as HelmWorld['fleet'],
    solids: { ray: (_o: THREE.Vector3, _d: THREE.Vector3, _m: number) => null as number | null },
    destroyed,
  };
  const hooks = { flungUntil: 0, tethers: new Map() };
  const shown: string[] = [];
  const aims: THREE.Vector3[] = [];
  const cues = {
    playing: true as boolean,
    brakeKey: false as boolean,
    flipKey: false as boolean,
    keepDrift: false as boolean,
    cruise: 0 as number,
    flashCourse: () => void shown.push('course'),
    trail: (ship: Ship) => void shown.push(`trail ${ship.id}`),
    aimed: (line: THREE.Vector3) => void aims.push(line.clone()),
  } satisfies HelmCues;
  const cabin = recordingCabin();
  const sparks = recordingSparks();
  let dice = 0.5;
  const computer = new Helm(world as HelmWorld, hooks as never, sparks, cabin, cues, () => dice);
  /** One step of the round: the flight computer flies the Host's controls, the ship moves. */
  const step = (controls: Partial<Controls> = {}) => {
    const out = computer.fly({ ...IDLE, ...controls });
    me.flight.update(STEP, out, new THREE.Vector3());
    world.time += STEP;
    return out;
  };
  return { computer, world, me, rival, torpedoes, hooks, cues, cabin, sparks, shown, aims, deaths, step, setDice: (value: number) => (dice = value) };
}

const beeps = (calls: readonly (readonly unknown[])[]) => calls.filter((call) => call[0] === 'beep').map((call) => call[1]);

describe('the brake as a switch', () => {
  it.each([
    ['a stock drive', STOCK.drive],
    ['a drive upgraded to its last step', 1 + DRIVE_STEP * LEVELS],
  ])('eases the burn with %s as the drive pushes, and comes to rest without reversing', (_name, power) => {
    const c = helm(3000);
    c.me.outfit({ ...STOCK, drive: power });
    // the drive the ship flies with, as Ship.update sets it (its health times the hangar's step)
    c.me.flight.power = power;
    c.me.flight.driveFactor = c.me.drive * power;
    const ahead = new THREE.Vector3(0, 0, -1);
    c.cues.brakeKey = true;
    c.step();
    c.cues.brakeKey = false;
    // while the burn eases (the throttle below full), the drive takes out the flight's speed
    // over BRAKE_EASE seconds: its deceleration times BRAKE_EASE is the speed itself
    const eased: number[] = [];
    let least = Infinity;
    for (let i = 0; i < 60 * 20 && !c.computer.brake.rested; i++) {
      const speed = c.me.flight.velocity.length();
      const out = c.step();
      least = Math.min(least, c.me.flight.velocity.dot(ahead));
      if (out.thrust > 0.05 && out.thrust < 0.95) eased.push((out.thrust * MAIN_THRUST * c.me.flight.driveFactor * BRAKE_EASE) / speed);
    }
    expect(c.computer.brake.rested).toBe(true);
    expect(eased.length).toBeGreaterThan(5);
    for (const share of eased) expect(share).toBeCloseTo(1, 1);
    // never pushed back against where it flew
    expect(least).toBeGreaterThan(-BRAKE_REST);
  });

  it('brakes on a press, turns back to the attitude it began in at rest, and is off then', () => {
    const c = helm(3000);
    const start = c.me.flight.orientation.clone();
    c.cues.brakeKey = true;
    c.step();
    expect(c.computer.brakePhase).toBe('brake');
    expect(c.computer.flightMode).toBe('brake');
    expect(c.computer.brakeHome.equals(start)).toBe(true);
    // the key held on is no new press
    c.step();
    expect(c.computer.brakePhase).toBe('brake');
    c.cues.brakeKey = false;
    const phases = new Set<string>();
    for (let i = 0; i < 60 * 40 && !(phases.has('return') && c.computer.brakePhase === 'off'); i++) {
      c.step();
      phases.add(c.computer.brakePhase);
    }
    expect([...phases]).toEqual(expect.arrayContaining(['brake', 'return', 'off']));
    // a beep at rest, a higher one back on target
    expect(beeps(c.cabin.calls)).toEqual([660, 880]);
    expect(c.me.flight.velocity.length()).toBeLessThan(100);
    // the nose back where it looked, and the ship upright as it was
    expect(angleTo(c.me.flight.forward(), new THREE.Vector3(0, 0, -1).applyQuaternion(start))).toBeLessThan(BRAKE_HOME * 2);
    expect(angleTo(c.me.flight.up(new THREE.Vector3()), UP.clone().applyQuaternion(start))).toBeLessThan(BRAKE_HOME * 2);
  });

  it('is pressed again into the turn back, and the drive or the stick past BRAKE_TAKEOVER breaks it off', () => {
    const c = helm(3000);
    c.cues.brakeKey = true;
    c.step();
    c.cues.brakeKey = false;
    c.step();
    c.cues.brakeKey = true;
    c.step();
    expect(c.computer.brakePhase).toBe('return');
    expect(c.computer.flightMode).toBe('brake');
    c.step({ yaw: BRAKE_TAKEOVER + 0.05 });
    expect(c.computer.brakePhase).toBe('off');
    c.cues.brakeKey = false;
    c.step();
    c.cues.brakeKey = true;
    c.step();
    expect(c.computer.brakePhase).toBe('brake');
    c.step({ thrust: 1 });
    expect(c.computer.brakePhase).toBe('off');
  });

  it('gives the Host the nose past BRAKE_STEER, burning only within BRAKE_AIM of against the flight', () => {
    const c = helm(3000);
    c.cues.brakeKey = true;
    // the nose ahead along the flight, more than BRAKE_AIM off against it: no burn
    const steered = c.step({ yaw: BRAKE_STEER + 0.1, pitch: 0.05 });
    expect(steered.yaw).toBe(BRAKE_STEER + 0.1);
    expect(steered.pitch).toBe(0.05);
    expect(steered.thrust).toBe(0);
    // turned against the flight, the drive burns
    setFromAxisAngle(c.me.flight.orientation, UP, Math.PI - BRAKE_AIM / 10);
    expect(c.step({ yaw: BRAKE_STEER + 0.1 }).thrust).toBeGreaterThan(0);
  });

  it('is off while the round is not played or the clone dead', () => {
    const c = helm(3000);
    c.cues.brakeKey = true;
    c.step();
    c.cues.playing = false;
    c.step();
    expect(c.computer.brakePhase).toBe('off');
    c.cues.playing = true;
    c.me.alive = false;
    c.step();
    expect(c.computer.brakePhase).toBe('off');
    expect(c.computer.flightMode).toBe('dead');
  });
});

describe('the flip', () => {
  it('turns the nose against the flight, the drive held until it points there, with a beep', () => {
    const c = helm(2000);
    c.cues.flipKey = true;
    expect(c.step({ thrust: 1 }).thrust).toBe(0);
    expect(c.computer.flightMode).toBe('flip');
    expect(c.computer.flipping).toBe(true);
    let burned = false;
    for (let i = 0; i < 60 * 5 && !burned; i++) burned = c.step({ thrust: 1 }).thrust === 1;
    expect(burned).toBe(true);
    expect(c.computer.flipAligned).toBe(true);
    expect(beeps(c.cabin.calls)).toEqual([660]);
    c.cues.flipKey = false;
    c.step();
    expect(c.computer.flipping).toBe(false);
  });

  it('turns about from rest along the nose', () => {
    const c = helm(0);
    c.cues.flipKey = true;
    for (let i = 0; i < 60 * 3; i++) c.step();
    expect(c.me.flight.forward().z).toBeGreaterThan(0.95);
  });
});

describe('the autopilot and free drift', () => {
  it('flies by the nose with the autopilot, passes the stick in free drift', () => {
    const c = helm(1000);
    c.step({ yaw: 0.3 });
    expect(c.computer.flightMode).toBe('free');
    c.computer.toggleAutopilot();
    expect(c.computer.autopilot).toBe(true);
    c.step({ yaw: 0.3 });
    expect(c.computer.flightMode).toBe('autopilot');
    // switched off, the Course marker flashes: nose and flight part
    c.computer.toggleAutopilot();
    expect(c.shown).toEqual(['course']);
    expect(beeps(c.cabin.calls)).toEqual([880, 440]);
  });

  it('lets the drift be after a dodge for DODGE_DRIFT, on the hook and in a drill that asks for it', () => {
    const c = helm(1000);
    c.computer.autopilot = true;
    c.computer.dodge({ x: 1, y: 0 });
    c.step();
    expect(c.computer.flightMode).toBe('swing');
    c.world.time += DODGE_DRIFT;
    c.step();
    expect(c.computer.flightMode).toBe('autopilot');
    c.hooks.tethers.set(c.me, {});
    c.step();
    expect(c.computer.flightMode).toBe('swing');
    c.hooks.tethers.clear();
    c.cues.keepDrift = true;
    c.step();
    // only a drill keeps the drift
    expect(c.computer.flightMode).toBe('autopilot');
    c.world.school = { rings: [], nextOpening: null };
    c.step();
    expect(c.computer.flightMode).toBe('swing');
  });

  it('turns the nose onto the swing when flung off the hook, unless the Host steers', () => {
    const c = helm(1000);
    c.computer.autopilot = true;
    c.me.flight.velocity.set(1000, 0, 0);
    c.hooks.flungUntil = c.world.time + 1;
    const out = c.step();
    expect(c.computer.flightMode).toBe('swing');
    expect(Math.abs(out.yaw)).toBeGreaterThan(0);
  });

  it('flies a course through the gate it aims at, and a drill through its next opening', () => {
    const c = helm(1000);
    const ring = { center: new THREE.Vector3(0, 0, -5000), facing: new THREE.Vector3(0, 0, 1), radius: 2000 } as Opening as Ring;
    c.world.rings = [ring];
    c.world.course = { nextGate: () => 0, canSkip: () => false, count: 1, ringIndex: () => 0 } as unknown as Course;
    expect(c.step().thrust).toBe(0);
    c.world.course = null;
    c.world.school = { rings: [], nextOpening: ring };
    expect(c.step().thrust).toBe(0);
  });

  it('is reset for a new round', () => {
    const c = helm(1000);
    c.computer.autopilot = true;
    c.computer.brakePhase = 'brake';
    c.computer.flipping = true;
    c.computer.dodge({ x: 1, y: 0 });
    c.computer.reset();
    expect([c.computer.autopilot, c.computer.brakePhase, c.computer.flipping]).toEqual([false, 'off', false]);
    // the dodge is ready again
    c.computer.dodge({ x: 1, y: 0 });
    expect(c.computer.dodges).toBe(2);
  });
});

describe('the aim assist and the crosshair', () => {
  it('holds a rival close to the nose, marks the hull under it and never pulls onto the own side', () => {
    const c = helm();
    c.rival.flight.position.set(30, 0, -10000);
    expect(c.computer.aimTarget()).toBe(c.rival);
    // seen from behind its drive faces the nose
    expect(c.computer.onTarget).toBe('drive');
    setFromAxisAngle(c.rival.flight.orientation, UP, Math.PI);
    c.computer.aimTarget();
    expect(c.computer.onTarget).toBe('armor');
    c.step();
    expect(c.aims.length).toBeGreaterThan(0);
    c.rival.team = c.me.team = 1;
    expect(c.computer.aimTarget()).toBeNull();
    expect(c.computer.onTarget).toBe('friend');
    // beyond the laser's reach or behind, nothing
    c.rival.flight.position.set(0, 0, 1e6);
    expect(c.computer.aimTarget()).toBeNull();
    expect(c.computer.onTarget).toBeNull();
    c.rival.alive = false;
    expect(c.computer.aimTarget()).toBeNull();
  });

  it('takes a rival torpedo like a ship, and leaves the own one leaving the tube', () => {
    const c = helm();
    const torpedo = { shooter: c.rival, bornAt: 0, position: new THREE.Vector3(0, 0, -4000), velocity: new THREE.Vector3(0, 0, 50) } as Torpedo;
    c.torpedoes.push(torpedo);
    expect(c.computer.aimTarget()).toBe(torpedo);
    expect(c.computer.aimLock).toBe(torpedo);
    expect(c.computer.shotLock).toBe(torpedo);
    expect(c.computer.onTarget).toBe('torpedo');
    expect(c.computer.crosshairMark().velocity.z).toBe(50);
    // the own torpedo once armed is marked as the own side's, never held
    torpedo.shooter = c.me;
    expect(c.computer.aimTarget()).toBeNull();
    expect(c.computer.onTarget).toBe('friend-torpedo');
    torpedo.bornAt = c.world.time - TORPEDO_ARMING / 2;
    c.computer.aimTarget();
    expect(c.computer.onTarget).toBeNull();
    torpedo.position.set(0, 0, 1e6);
    torpedo.shooter = c.rival;
    expect(c.computer.aimTarget()).toBeNull();
  });

  it('marks what stops the nose\'s line: wreckage, the battleship, a solid, else empty space ahead', () => {
    const c = helm();
    expect(-c.computer.crosshairMark().position.z).toBeGreaterThanOrEqual(AIM_ASSIST_RANGE);
    // each stop found only within the reach the nearer ones left
    c.world.solids.ray = (_o, _d, reach) => (reach >= 3000 ? 3000 : null);
    expect(c.computer.crosshairMark().position.z).toBeCloseTo(c.me.nose(new THREE.Vector3()).z - 3000);
    c.world.fleet = { raycast: (_o: THREE.Vector3, _d: THREE.Vector3, reach: number) => (reach >= 2000 ? { distance: 2000, zone: 0 } : null), velocity: new THREE.Vector3(0, 7, 0) } as unknown as HelmWorld['fleet'];
    expect(c.computer.crosshairMark().velocity.y).toBe(7);
    c.world.wrecks.raycast = () => ({ wreck: { velocity: new THREE.Vector3(5, 0, 0) }, distance: 1000 });
    expect(c.computer.crosshairMark().velocity.x).toBe(5);
    // a rival on the line comes first
    c.rival.flight.position.set(0, 0, -800);
    c.rival.flight.velocity.set(0, 0, -9);
    expect(c.computer.crosshairMark().velocity.z).toBe(-9);
  });

  it('knows nothing while the clone is dead', () => {
    const c = helm();
    c.rival.flight.position.set(0, 0, -5000);
    c.me.alive = false;
    expect(c.computer.aimTarget()).toBeNull();
  });
});

describe('the overdrive, the boost and the dodge', () => {
  it('shoves the own ship at the crosshair once its recharge is up, the drive cold after', () => {
    const c = helm(1000);
    c.computer.overdrive();
    expect(c.me.overdriveReadyAt).toBe(c.world.time + OVERDRIVE_RECHARGE);
    expect(c.me.overdriveCap).toBe(Infinity);
    expect(c.me.driveOffline(c.world.time)).toBe(true);
    expect(c.shown).toEqual(['trail me']);
    expect(c.cabin.calls).toEqual([
      ['jolt', 2],
      ['play', 'explosion', { volume: 1.4, rate: 0.7 }],
      ['flash', c.world.time, 'Overdrive', 1.2],
    ]);
    // not again before its recharge
    c.computer.overdrive();
    expect(c.shown.length).toBe(1);
  });

  it('is a race\'s boost: its recharge, capped at BOOST_CAP, heating the drive until it burns out', () => {
    const c = helm(1000);
    c.world.roundMode = 'race';
    c.computer.shove(c.me, null);
    expect(c.me.overdriveReadyAt).toBe(c.world.time + BOOST_RECHARGE);
    expect(c.me.overdriveCap).toBe(BOOST_CAP);
    expect(c.me.driveOffline(c.world.time)).toBe(false);
    let shoves = 1;
    while (!c.cabin.calls.some((call) => call[2] === 'Drive burned out') && shoves < 10) {
      c.computer.shove(c.me, null);
      shoves++;
    }
    expect(c.sparks.calls.length).toBe(1);
    expect(c.me.hull).toBe(MAX_HULL - BURNOUT_DAMAGE);
    expect(beeps(c.cabin.calls)).toEqual([220]);
    // a bot's burnout is no business of the cabin's, and a hull spent goes up
    c.rival.hull = BURNOUT_DAMAGE;
    for (let i = 0; i < 10 && c.deaths.length === 0; i++) c.computer.shove(c.rival, null);
    expect(c.deaths).toEqual([{ victim: c.rival, killer: null, cause: 'burnout', what: undefined, impact: undefined, note: undefined }]);
    expect(beeps(c.cabin.calls)).toEqual([220]);
  });

  it('dodges only once DODGE_RECHARGE is up, and kicks the thrusters', () => {
    const c = helm();
    c.computer.dodge({ x: 1, y: 0 });
    c.computer.dodge({ x: 1, y: 0 });
    expect(c.computer.dodges).toBe(1);
    expect(c.cabin.calls.filter((call) => call[0] === 'jolt')).toEqual([['jolt', 0.8]]);
    c.world.time += DODGE_RECHARGE;
    c.computer.dodge({ x: 0, y: 1 });
    expect(c.computer.dodges).toBe(2);
    c.world.time += DODGE_RECHARGE;
    c.me.perks = { ...c.me.perks, dodge: false };
    c.computer.dodge({ x: 1, y: 0 });
    expect(c.computer.dodges).toBe(2);
  });

  it('feels the first moment of a burn once', () => {
    const c = helm();
    c.computer.ignite({ ...IDLE, thrust: 1 });
    c.computer.ignite({ ...IDLE, thrust: 1 });
    expect(c.cabin.calls).toEqual([
      ['jolt', 0.35],
      ['play', 'explosion', { volume: 0.45, rate: 0.45 }],
    ]);
    c.computer.ignite(IDLE);
    c.computer.ignite({ ...IDLE, thrust: 1 });
    expect(c.cabin.calls.length).toBe(4);
  });
});

describe('a back-room clone\'s hands', () => {
  it('shake the stick by up to BLACK_SHAKE, never past full deflection', () => {
    const c = helm();
    c.setDice(1);
    const hand = c.computer.tremble({ ...IDLE, yaw: 0.1, pitch: 1 });
    expect(hand.yaw).toBeCloseTo(Math.min(1, 0.1 + BLACK_SHAKE));
    expect(hand.pitch).toBe(1);
    c.setDice(0);
    expect(c.computer.tremble({ ...IDLE, yaw: 0.1, pitch: -1 }).pitch).toBe(-1);
  });
});
