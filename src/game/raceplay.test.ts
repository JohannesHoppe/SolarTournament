import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { COMPUTER } from '../music/lines';
import type { Ship } from '../ship/ship';
import { recordingCabin, recordingSparks, shipFor, testField, type Call } from '../test/round';
import { raceWorld } from '../test/track';
import { longTest } from '../test/timeout';
import { ARENAS } from '../world/arenas';
import type { Asteroid } from '../world/asteroids';
import { LapTimer } from './laps';
import { BOOST_RADIUS, Course, GATE_POINTS, GATE_RADIUS, GATES, LAPS, PLACE_POINTS } from './race';
import { CLOSE_CALL_CLEAR, CLOSE_CALL_POINTS, CLOSE_CALL_REACH, CLOSE_CALL_SPEED, LAPS_KEY, ordinal, RacePlay, type RaceCues, type RaceWorld } from './raceplay';
import { CLONES } from './survival';

// this browser's storage, for the best laps kept
const kept = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } });

/** A rock of the field at `at` of `radius` (units), as a close call looks it up. */
const rockAt = (id: string, at: THREE.Vector3, radius: number) => ({ id, radius, object: { position: at.clone() } }) as unknown as Asteroid;

/** The race's rules over a round the test sets, the race's clock at `world.race`, the cues it gave in order. */
function racePlay(course: Course | null = null) {
  const me = shipFor('me', 'human', true);
  const rival = shipFor('rival');
  const rocks = new Map<string, Asteroid>();
  const world = {
    time: 0,
    race: 0,
    me: me as Ship | null,
    ships: [me, rival] as Ship[],
    drone: null as Ship | null,
    spectating: false as boolean,
    survival: false as boolean,
    school: null as object | null,
    roundOver: false as boolean,
    course,
    venue: { id: 'rings' },
    field: {
      asteroids: rocks,
      overlap: (center: THREE.Vector3, radius: number, ground = true) => {
        for (const rock of rocks.values()) if ((ground || !rock.relief) && rock.object.position.distanceTo(center) < rock.radius + radius) return rock;
        return null;
      },
    },
    laps: null as LapTimer | null,
    outAt: new Map<Ship, number>(),
    lastScrape: -Infinity,
  } satisfies RaceWorld & { race: number };
  const calls: Call[] = [];
  const cues: RaceCues = {
    fanfare: () => void calls.push(['fanfare']),
    boostKick: () => void calls.push(['boostKick']),
    split: (now, text, ahead, seconds) => void calls.push(['split', now, text, ahead, seconds]),
    popup: (point, text) => void calls.push(['popup', point.toArray(), text]),
  };
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const race = new RacePlay(world, { raceSeconds: () => world.race }, sparks, cabin, cues);
  return { world, race, calls, sparks, cabin, me, rival, rocks };
}

/** The calls of one kind, in order. */
const of = (calls: readonly Call[], kind: string) => calls.filter((call) => call[0] === kind);

const side = new THREE.Vector3();
/** A ship flies through gate `gate` of `course` on the way `ways` says, `off` (units) beside its center. */
function through(ship: Ship, course: Course, gate: number, off = 0, ways = ship.ways) {
  const point = course.gatePoint(gate, ways);
  const normal = course.gateNormal(gate, ways);
  side.set(0, 1, 0).cross(normal);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(normal);
  side.normalize();
  ship.previous.copy(point).addScaledVector(normal, -100).addScaledVector(side, off);
  ship.flight.position.copy(point).addScaledVector(normal, 100).addScaledVector(side, off);
  ship.flight.velocity.copy(normal).multiplyScalar(1000);
}

let loop: Course;
beforeAll(() => {
  const field = testField();
  field.generate(ARENAS[0].layout);
  loop = new Course(field, ARENAS[0].layout.seed);
}, longTest(60_000));

describe('the gates a racer passes', () => {
  it('pays GATE_POINTS for its next gate, and nothing for a gate flown past beside it', () => {
    const { race, rival } = racePlay(loop);
    through(rival, loop, 0, GATE_RADIUS * 1.5);
    race.passGates(rival, loop);
    expect(rival.gates).toBe(0);
    through(rival, loop, 0, GATE_RADIUS / 2);
    race.passGates(rival, loop);
    expect(rival.gates).toBe(1);
    expect(rival.score).toBe(GATE_POINTS);
  });

  it('sets the points of a place right once an earlier finish is heard of later', () => {
    const { race, world, me, rival } = racePlay(loop);
    world.race = 300;
    me.gates = loop.finishGates - 1;
    through(me, loop, me.gates % loop.count);
    race.passGates(me, loop);
    const first = me.score;
    rival.finish = me.finish - 0.05;
    world.time++;
    race.passGates(me, loop);
    race.passGates(me, loop);
    expect(me.score).toBe(first - PLACE_POINTS[0] + PLACE_POINTS[1]);
  });

  it('counts nothing for a ship dead or finished', () => {
    const { race, rival } = racePlay(loop);
    through(rival, loop, 0);
    rival.alive = false;
    race.passGates(rival, loop);
    rival.alive = true;
    rival.finish = 12;
    race.passGates(rival, loop);
    expect(rival.gates).toBe(0);
  });

  it('fires the coil only through its core (BOOST_RADIUS): a shove, the ring flashing, and for the own pilot sparks, the view and the coil heard', () => {
    const { race, rival, me, calls, sparks, cabin } = racePlay(loop);
    through(rival, loop, 0, BOOST_RADIUS * 1.2);
    race.passGates(rival, loop);
    expect(rival.flight.velocity.length()).toBeCloseTo(1000, 6);
    through(rival, loop, 1, BOOST_RADIUS * 0.5);
    race.passGates(rival, loop);
    expect(rival.flight.velocity.length()).toBeGreaterThan(1000);
    // another browser's racer gets the shove alone
    expect(calls).toEqual([]);
    expect(sparks.calls).toEqual([]);
    through(me, loop, 0);
    race.passGates(me, loop);
    expect(of(calls, 'boostKick')).toHaveLength(1);
    expect(of(sparks.calls, 'sparks')).toHaveLength(1);
    expect(of(cabin.calls, 'play')).toEqual([['play', 'boost', { volume: 1.3 }]]);
    expect(of(cabin.calls, 'flash').map((call) => call[2])).toContain('Coil boost');
  });

  it('lets a lap leave out one gate on a loop, without its points, once a lap', () => {
    const { race, rival } = racePlay(loop);
    rival.gates = 1;
    // through gate 3 with gate 2 next: gate 2 is skipped
    through(rival, loop, 2, GATE_RADIUS / 2);
    race.passGates(rival, loop);
    expect(rival.gates).toBe(3);
    expect(rival.score).toBe(GATE_POINTS);
    expect(rival.skipLap).toBe(1);
    // the skip of this lap is spent
    through(rival, loop, 4, GATE_RADIUS / 2);
    race.passGates(rival, loop);
    expect(rival.gates).toBe(3);
    // the next lap has its own
    rival.gates = GATES + 1;
    through(rival, loop, 2, GATE_RADIUS / 2);
    race.passGates(rival, loop);
    expect(rival.gates).toBe(GATES + 3);
    expect(rival.skipLap).toBe(2);
  });

  it('never skips the pink gate', () => {
    const { race, rival } = racePlay(loop);
    rival.gates = GATES;
    through(rival, loop, 1, GATE_RADIUS / 2);
    race.passGates(rival, loop);
    expect(rival.gates).toBe(GATES);
  });

  it('tells the own pilot of its skip and its laps, and Nicole calls the last one', () => {
    const { race, me, cabin } = racePlay(loop);
    me.gates = 1;
    through(me, loop, 2, GATE_RADIUS / 2);
    race.passGates(me, loop);
    expect(of(cabin.calls, 'flash').map((call) => call[2])).toContain('Gate 2 skipped · your one skip this lap');
    me.gates = GATES;
    through(me, loop, 0, GATE_RADIUS / 2);
    race.passGates(me, loop);
    expect(of(cabin.calls, 'flash').map((call) => call[2])).toContain(`Lap 2 of ${LAPS}`);
    expect(of(cabin.calls, 'say')).toEqual([]);
    me.gates = GATES * (LAPS - 1);
    through(me, loop, 0, GATE_RADIUS / 2);
    race.passGates(me, loop);
    expect(of(cabin.calls, 'flash').map((call) => call[2])).toContain('Last lap');
    expect(of(cabin.calls, 'say')).toEqual([['say', COMPUTER.finalLap, 'urgent']]);
    expect(of(cabin.calls, 'beep').length).toBeGreaterThanOrEqual(2);
  });

  it('finishes after the last gate at the race time, with the points of its place, the own racer to a fanfare', () => {
    const { race, world, rival, me, calls, cabin } = racePlay(loop);
    world.race = 301.234;
    rival.gates = loop.finishGates - 1;
    through(rival, loop, loop.nextGate(rival.gates), GATE_RADIUS / 2);
    race.passGates(rival, loop);
    expect(rival.finish).toBe(301.23);
    expect(rival.score).toBe(GATE_POINTS + PLACE_POINTS[0]);
    expect(calls).toEqual([]);
    // within the same frame the standings take the second finish in
    world.race = 302;
    me.gates = loop.finishGates - 1;
    through(me, loop, loop.nextGate(me.gates), GATE_RADIUS / 2);
    race.passGates(me, loop);
    expect(me.score).toBe(GATE_POINTS + PLACE_POINTS[1]);
    expect(of(calls, 'fanfare')).toHaveLength(1);
    expect(of(cabin.calls, 'flash').map((call) => call[2])).toContain(`Finished · 2nd · +${PLACE_POINTS[1]}`);
  });

  it('takes a track\'s branch on either way, and leaves one gate out once a track', () => {
    const { course: track } = raceWorld('crack');
    const { race, rival } = racePlay(track);
    let split = -1;
    for (let gate = 1; gate < track.count - 1 && split < 0; gate++) if (track.branchOf(gate) >= 0) split = gate;
    expect(split).toBeGreaterThan(0);
    rival.gates = split;
    through(rival, track, split, 0, 1 << track.branchOf(split));
    race.passGates(rival, track);
    expect(rival.gates).toBe(split + 1);
    expect(rival.ways).toBe(1 << track.branchOf(split));
    // the one skip of the track, its lap 1
    rival.gates = 1;
    rival.ways = 0;
    through(rival, track, 2, GATE_RADIUS / 2);
    race.passGates(rival, track);
    expect(rival.gates).toBe(3);
    expect(rival.skipLap).toBe(1);
    through(rival, track, 4, GATE_RADIUS / 2);
    race.passGates(rival, track);
    expect(rival.gates).toBe(3);
  });
});

describe('the own laps', () => {
  it('shows the splits and the laps against the best lap, keeping a new best in this browser', () => {
    const { race, world, me, calls } = racePlay(loop);
    kept.clear();
    world.laps = new LapTimer(null, loop.count);
    // the start, then a split with nothing to compare
    me.gates = 0;
    through(me, loop, 0, GATE_RADIUS / 2);
    race.passGates(me, loop);
    world.race = 10;
    through(me, loop, 1, GATE_RADIUS / 2);
    race.passGates(me, loop);
    expect(of(calls, 'split')).toEqual([['split', 0, 'Gate 2 · 0:10.00', null, undefined]]);
    // the lap: a new best, kept for the arena
    world.race = 70;
    me.gates = GATES;
    through(me, loop, 0, GATE_RADIUS / 2);
    race.passGates(me, loop);
    expect(of(calls, 'split')[1]).toEqual(['split', 0, 'Lap 1:10.00 · new best', true, 4]);
    expect(JSON.parse(kept.get(LAPS_KEY)!).rings.time).toBe(70);
    // a slower lap: behind, nothing kept
    world.race = 150;
    me.gates = GATES * 2;
    through(me, loop, 0, GATE_RADIUS / 2);
    race.passGates(me, loop);
    expect(of(calls, 'split')[2]).toEqual(['split', 0, 'Lap 1:20.00 · +10.00', false, 4]);
    expect(JSON.parse(kept.get(LAPS_KEY)!).rings.time).toBe(70);
    // a split ahead of the best lap's
    world.race = 155;
    through(me, loop, 1, GATE_RADIUS / 2);
    race.passGates(me, loop);
    expect(of(calls, 'split')[3]).toEqual(['split', 0, 'Gate 2 · 0:05.00 · −5.00', true, undefined]);
  });

  it('times a track\'s run', () => {
    const { course: track } = raceWorld('crack');
    const { race, world, me, calls } = racePlay(track);
    world.course = track;
    world.laps = new LapTimer(null, track.count, true);
    world.laps.pass(0, 0);
    world.race = 200;
    me.gates = track.count - 1;
    through(me, track, track.count - 1, GATE_RADIUS / 2);
    race.passGates(me, track);
    expect(of(calls, 'split')[0]).toEqual(['split', 0, 'Run 3:20.00 · new best', true, 4]);
  });
});

describe('the standings', () => {
  it('rank the finished by their time, then the gates, the clones lost, who held out, the score', () => {
    const { race, world, me, rival } = racePlay();
    const third = shipFor('third');
    world.ships.push(third);
    me.score = 10;
    rival.score = 20;
    third.score = 30;
    expect(race.standings()).toEqual([third, rival, me]);
    // the same frame: the same ranking, until it is asked for anew
    me.gates = 5;
    expect(race.standings()).toEqual([third, rival, me]);
    race.rerank();
    expect(race.standings()).toEqual([me, third, rival]);
    world.time = 1;
    rival.finish = 90;
    me.finish = 80;
    expect(race.standings()).toEqual([me, rival, third]);
  });

  it('rank Last Clone Standing by the clones left, and among those out who held out longest', () => {
    const { race, world, me, rival } = racePlay();
    world.survival = true;
    me.deaths = CLONES + 3;
    rival.deaths = CLONES;
    me.score = 100;
    world.outAt.set(me, 50).set(rival, 40);
    expect(race.standings()).toEqual([me, rival]);
    // one that was out before this browser came ranks below those it saw go out
    world.outAt.delete(me);
    world.time = 1;
    expect(race.standings()).toEqual([rival, me]);
    world.time = 2;
    rival.deaths = 1;
    expect(race.standings()).toEqual([rival, me]);
  });

  it('leave out the tow drone and a watching Host, and follow a list of ships replaced or grown', () => {
    const { race, world, me, rival } = racePlay();
    const drone = shipFor('drone');
    world.ships.push(drone);
    world.drone = drone;
    world.spectating = true;
    expect(race.standings()).toEqual([rival]);
    const late = shipFor('late');
    world.ships.push(late);
    expect(race.standings()).toHaveLength(2);
    world.ships = [me];
    world.spectating = false;
    expect(race.standings()).toEqual([me]);
  });

  it('leave out a Host whose browser fell silent, but keep what it finished', () => {
    const { race, world, me, rival } = racePlay();
    rival.absentAt = 10;
    world.time = 9;
    expect(race.standings()).toContain(rival);
    world.time = 10;
    expect(race.standings()).toEqual([me]);
    rival.finish = 80;
    race.rerank();
    expect(race.standings()).toEqual([rival, me]);
  });

  it('name the places in English', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  });
});

describe('a close call', () => {
  /** The own ship passing the rock at `speed` (units/s), `off` (units) beside its surface. */
  function pass(speed = CLOSE_CALL_SPEED * 1.5) {
    const round = racePlay();
    const rock = rockAt('rock', new THREE.Vector3(), 1000);
    round.rocks.set(rock.id, rock);
    const { me } = round;
    me.flight.velocity.set(speed, 0, 0);
    /** The ship at `x` along its way past the rock, `aside` (ship radii) beside its surface. */
    const at = (x: number, aside = CLOSE_CALL_REACH / 2, now = 0) => {
      me.flight.position.set(x, rock.radius + me.radius * aside, 0);
      round.race.closeCall(now);
    };
    return { ...round, rock, at };
  }

  it('pays nothing for a world\'s ground skimmed', () => {
    const { at, me, rock } = pass();
    (rock as { relief: unknown }).relief = {};
    at(0);
    at(10000, CLOSE_CALL_REACH * 2);
    expect(me.score).toBe(0);
  });

  it('pays CLOSE_CALL_POINTS once the pass is over, ahead of the nose', () => {
    const { at, me, calls, cabin } = pass();
    at(0);
    expect(me.score).toBe(0);
    at(10000, CLOSE_CALL_REACH * 2);
    expect(me.score).toBe(CLOSE_CALL_POINTS);
    expect(of(calls, 'popup').map((call) => call[2])).toEqual([`CLOSE CALL +${CLOSE_CALL_POINTS}`]);
    expect(of(cabin.calls, 'beep')).toHaveLength(2);
  });

  it('pays nothing for a pass too slow, a touch, a pass in the flight school or after the round', () => {
    const slow = pass(CLOSE_CALL_SPEED * 0.9);
    slow.at(0);
    slow.at(10000, CLOSE_CALL_REACH * 2);
    expect(slow.me.score).toBe(0);
    const touched = pass();
    touched.at(0, CLOSE_CALL_REACH / 2, 5);
    touched.world.lastScrape = 5.05;
    touched.at(100, CLOSE_CALL_REACH / 2, 5.1);
    touched.at(10000, CLOSE_CALL_REACH * 2, 6);
    expect(touched.me.score).toBe(0);
    const school = pass();
    school.world.school = {};
    school.at(0);
    school.at(10000, CLOSE_CALL_REACH * 2);
    expect(school.me.score).toBe(0);
    const over = pass();
    over.at(0);
    over.world.roundOver = true;
    over.at(10000, CLOSE_CALL_REACH * 2);
    expect(over.me.score).toBe(0);
  });

  it('pays the same rock again only once the ship has left it behind (CLOSE_CALL_CLEAR), and no two within half a second', () => {
    const { at, me, rock, race, world } = pass();
    at(0, CLOSE_CALL_REACH / 2, 0);
    at(0, CLOSE_CALL_REACH * 2, 1);
    expect(me.score).toBe(CLOSE_CALL_POINTS);
    // back within CLOSE_CALL_CLEAR: the rock still owes nothing
    at(0, CLOSE_CALL_REACH / 2, 2);
    at(0, CLOSE_CALL_REACH * 2, 3);
    expect(me.score).toBe(CLOSE_CALL_POINTS);
    // left behind, it pays again
    at(0, CLOSE_CALL_CLEAR * 2, 4);
    at(0, CLOSE_CALL_REACH / 2, 5);
    at(0, CLOSE_CALL_REACH * 2, 6);
    expect(me.score).toBe(CLOSE_CALL_POINTS * 2);
    // a rock gone owes nothing either, and a second rock within half a second of a pay pays nothing
    const other = rockAt('other', new THREE.Vector3(0, -rock.radius * 4, 0), 1000);
    world.field.asteroids.set(other.id, other);
    world.field.asteroids.delete(rock.id);
    me.flight.position.set(0, -rock.radius * 3 + me.radius * CLOSE_CALL_REACH * 0.5, 0);
    race.closeCall(6.1);
    me.flight.position.set(0, -rock.radius * 3 + me.radius * CLOSE_CALL_REACH * 2, 0);
    race.closeCall(6.2);
    expect(me.score).toBe(CLOSE_CALL_POINTS * 2);
    // that rock is owed nothing now: its pass came too soon after the last
    me.flight.position.set(0, -rock.radius * 3 + me.radius * CLOSE_CALL_REACH * 0.5, 0);
    race.closeCall(7);
    me.flight.position.set(0, -rock.radius * 3 + me.radius * CLOSE_CALL_REACH * 2, 0);
    race.closeCall(8);
    expect(me.score).toBe(CLOSE_CALL_POINTS * 2);
  });

  it('forgets a pass while the own clone is dead, and on a new round', () => {
    const { at, me, race } = pass();
    at(0);
    me.alive = false;
    race.closeCall(1);
    me.alive = true;
    at(10000, CLOSE_CALL_REACH * 2, 2);
    expect(me.score).toBe(0);
    at(0, CLOSE_CALL_REACH / 2, 3);
    race.reset();
    at(10000, CLOSE_CALL_REACH * 2, 4);
    expect(me.score).toBe(0);
  });
});
