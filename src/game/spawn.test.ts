import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { angleTo } from '../detthree';
import { Randomizer } from '../random';
import { HOVER_HEIGHT } from '../ship/flight';
import { LOCK_RANGE, type Ship } from '../ship/ship';
import { longTest } from '../test/timeout';
import { shipFor, testField } from '../test/round';
import { ARENA_LIMIT } from '../world/arena';
import { arenaById, DEFAULT_ARENA, FIGHT_WORLDS, type ArenaProfile } from '../world/arenas';
import { FIELD_RADIUS, type Asteroid } from '../world/asteroids';
import { DETAIL } from '../world/rocks';
import { SUN_DIRECTION } from '../world/space';
import { inGrip, WELL_CAUTION } from './alarms';
import { BASE_RADIUS } from './flags';
import { TRACK_RESPAWN_SPEED, type Course } from './race';
import { LEVEL, lookingAt, PAD_CLEAR, SPAWN_BEYOND, SPAWN_OVER_GROUND, Spawner, type SpawnWorld } from './spawn';
import { FLARE_END, FLARE_KEEP, flareClearance, flarePocket } from './survival';

type World = { -readonly [K in keyof SpawnWorld]: SpawnWorld[K] };

/** A field with nothing in it: no rock, no well, no ground, every ship in sight of every other. */
const open = (): World['field'] => ({ overlap: () => null, insideWell: () => false, well: null, clock: 0, layout: null, groundBelow: () => null, lineOfSight: () => true });
/** Something solid wherever a field is asked. */
const rock = {} as Asteroid;

/** A round of the Host's clone and a rival's over `field` in `venue`, its places chosen by a seeded chance. */
function round(field: World['field'] = open(), venue: ArenaProfile = DEFAULT_ARENA, seed = 7) {
  const me = shipFor('me', 'human', true);
  const rival = shipFor('rival');
  const world: World = { time: 3, me, ships: [me, rival], online: null, course: null, field, venue, mission: null, survival: false, flags: null };
  const chance = new Randomizer(seed);
  const spawner = new Spawner(world, () => chance.nextFloat());
  return { world, spawner, me, rival };
}

const forward = new THREE.Vector3();
/** How far the ship's nose turns from looking at `target` (rad). */
const offTarget = (ship: Ship, target: THREE.Vector3) => angleTo(ship.flight.forward(forward), target.clone().sub(ship.flight.position).normalize());

describe('a new clone in free space', () => {
  it('is printed on the field’s edge, facing the middle, at the round’s time', () => {
    const { spawner, rival } = round();
    rival.alive = false;
    spawner.place(rival);
    expect(rival.alive).toBe(true);
    const out = rival.flight.position.length();
    expect(out).toBeGreaterThanOrEqual(FIELD_RADIUS * 0.9);
    expect(out).toBeLessThanOrEqual(FIELD_RADIUS * 1.1);
    expect(offTarget(rival, new THREE.Vector3())).toBeLessThan(1e-6);
    expect(spawner.overWorld).toBe(false);
  });

  it('scores a place by the nearest enemy, far worse where one within lock range sees it, never on top of another ship', () => {
    const field = open();
    let seen = true;
    field.lineOfSight = () => seen;
    const { spawner, me, rival } = round(field);
    rival.flight.position.set(0, 0, 0);
    const at = (distance: number) => new THREE.Vector3(distance, 0, 0);
    expect(spawner.spawnScore(me, at(PAD_CLEAR * 0.9))).toBe(-Infinity);
    expect(spawner.spawnScore(me, at(LOCK_RANGE * 0.5))).toBe(LOCK_RANGE * 0.5 - FIELD_RADIUS * 3);
    expect(spawner.spawnScore(me, at(LOCK_RANGE * 1.5))).toBe(LOCK_RANGE * 1.5);
    expect(spawner.spawnScore(me, at(FIELD_RADIUS * 5))).toBe(FIELD_RADIUS * 3);
    seen = false;
    expect(spawner.spawnScore(me, at(LOCK_RANGE * 0.5))).toBe(LOCK_RANGE * 0.5);
    // a ship of the own side is no enemy (no enemy at all: the best a place gets), but no clone lands on it either; a dead one is nowhere
    me.team = rival.team = 0;
    expect(spawner.spawnScore(me, at(LOCK_RANGE * 0.5))).toBe(FIELD_RADIUS * 3);
    expect(spawner.spawnScore(me, at(PAD_CLEAR * 0.9))).toBe(-Infinity);
    rival.alive = false;
    expect(spawner.spawnScore(me, at(PAD_CLEAR * 0.9))).toBe(FIELD_RADIUS * 3);
  });

  it('takes the place farthest from the enemy of those tried', () => {
    const { spawner, me, rival } = round();
    rival.flight.position.set(FIELD_RADIUS, 0, 0);
    spawner.place(me);
    // a dozen places round the edge: the best of them lies on the enemy's far side
    expect(me.flight.position.distanceTo(rival.flight.position)).toBeGreaterThan(FIELD_RADIUS * 1.5);
  });

  it(
    'never prints a clone in rock, in a well or in its grip',
    () => {
      for (const id of ['belt', 'hole', 'derelict'] as const) {
        const venue = arenaById(id)!;
        const field = testField();
        field.generate(venue.layout);
        for (let seed = 1; seed <= 30; seed++) {
          const { spawner, rival } = round(field, venue, seed);
          spawner.place(rival);
          const at = rival.flight.position;
          expect(field.overlap(at, rival.radius * 2), `${id} seed ${seed}`).toBeNull();
          expect(field.insideWell(at, rival.radius * 40), `${id} seed ${seed}`).toBe(false);
          expect(inGrip(field.well, at, WELL_CAUTION), `${id} seed ${seed}`).toBe(false);
        }
      }
    },
    longTest(60_000),
  );

  it('takes any clear place when none is clear by a wide margin, and the open space beyond the field’s rocks when none is clear at all', () => {
    const field = open();
    const { world, spawner, rival } = round(field);
    // rock wherever a clone of ten radii's room is asked for, none within two
    field.overlap = (_at, radius) => (radius > rival.radius * 5 ? rock : null);
    spawner.place(rival);
    expect(rival.flight.position.length()).toBeGreaterThanOrEqual(FIELD_RADIUS * 0.9);
    expect(rival.flight.position.length()).toBeLessThanOrEqual(FIELD_RADIUS * 1.1);
    // nor there on top of another ship
    const score = spawner.spawnScore;
    spawner.spawnScore = () => -Infinity;
    spawner.place(rival);
    expect(rival.flight.position.length()).toBeCloseTo(FIELD_RADIUS * SPAWN_BEYOND, 6);
    spawner.spawnScore = score;
    field.overlap = () => rock;
    spawner.place(rival);
    expect(rival.flight.position.length()).toBeCloseTo(FIELD_RADIUS * SPAWN_BEYOND, 6);
    field.layout = { ...DEFAULT_ARENA.layout, radius: 30000 };
    spawner.place(rival);
    expect(rival.flight.position.length()).toBeCloseTo(30000 * SPAWN_BEYOND, 6);
    field.layout = { ...DEFAULT_ARENA.layout, radius: ARENA_LIMIT };
    spawner.place(rival);
    expect(rival.flight.position.length()).toBeCloseTo(ARENA_LIMIT * 0.95, 6);
    // in Last Clone Standing behind the field, away from the sun
    world.survival = true;
    spawner.place(rival);
    expect(rival.flight.position.distanceTo(SUN_DIRECTION.clone().multiplyScalar(-ARENA_LIMIT * 0.85))).toBeLessThan(1e-9);
  });
});

describe('a new clone in a round of a mode', () => {
  it('in Last Clone Standing is printed in the flare’s safe pocket, clear of its plasma', () => {
    const field = open();
    field.clock = FLARE_END - 20;
    const { world, spawner, rival } = round(field);
    world.survival = true;
    const middle = new THREE.Vector3();
    const edge = Math.min(FIELD_RADIUS, flarePocket(field.clock, middle) * FLARE_KEEP);
    for (let i = 0; i < 20; i++) {
      spawner.place(rival);
      expect(flareClearance(rival.flight.position, field.clock)).toBeGreaterThanOrEqual(rival.radius * 10);
      expect(rival.flight.position.distanceTo(middle)).toBeLessThanOrEqual(edge * 1.1 + 1e-6);
      expect(offTarget(rival, middle)).toBeLessThan(1e-6);
    }
  });

  it('in Capture the Flag is printed round its own side’s base', () => {
    const { world, spawner, rival } = round();
    const bases = [new THREE.Vector3(-30000, 0, 0), new THREE.Vector3(30000, 0, 0)];
    world.flags = { bases };
    rival.team = 1;
    for (let i = 0; i < 20; i++) {
      spawner.place(rival);
      const off = rival.flight.position.distanceTo(bases[1]);
      expect(off).toBeGreaterThanOrEqual(BASE_RADIUS * 2);
      expect(off).toBeLessThanOrEqual(BASE_RADIUS * 4);
    }
  });

  it('in a race takes up the race on the grid, where the last clone died, or along a track at race speed', () => {
    const { world, spawner, me, rival } = round();
    const gates = [new THREE.Vector3(0, 0, 10000), new THREE.Vector3(10000, 0, 0)];
    const course = {
      track: false,
      points: gates,
      startOf: (_passed: number, slot: number, out: THREE.Vector3) => out.set(slot * 1000, 0, -5000),
      startHeading: (_passed: number, out: THREE.Vector3) => out.set(0, 0, 1),
      nextGate: (passed: number) => passed % gates.length,
    };
    world.course = course as unknown as Course;
    // the grid's slot by the ship's place in the round, facing the first gate
    spawner.place(rival);
    expect(rival.flight.position.toArray()).toEqual([1000, 0, -5000]);
    expect(offTarget(rival, gates[0])).toBeLessThan(1e-6);
    expect(rival.flight.velocity.length()).toBe(0);
    // online by when the Hosts joined, whatever the order this browser lists the ships in
    const joined: Record<string, number> = { late: 9, early: 4 };
    const [late, early, bot] = ['p:late', 'p:early', 'b:early:0'].map((id) => shipFor(id));
    world.online = { session: { joinedTime: (peer) => joined[peer ?? ''] ?? Infinity } };
    world.ships = [bot, late, early];
    for (const ship of [early, late, bot]) spawner.place(ship);
    expect([early, late, bot].map((ship) => ship.flight.position.x)).toEqual([0, 1000, 2000]);
    world.ships = [me, rival];
    world.online = null;
    // a gate passed: where the last clone was, facing the next gate, unless that spot is out of the arena
    rival.gates = 1;
    rival.flight.position.set(2000, 0, 3000);
    spawner.place(rival);
    expect(rival.flight.position.toArray()).toEqual([2000, 0, 3000]);
    expect(offTarget(rival, gates[1])).toBeLessThan(1e-6);
    rival.outsideSince = 1;
    spawner.place(rival);
    expect(rival.flight.position.toArray()).toEqual([1000, 0, -5000]);
    // the own clone too: a race has no start of a place's story
    world.venue = { ...DEFAULT_ARENA, start: { at: [1, 2, 3], toward: [4, 5, 6] } };
    spawner.place(me);
    expect(me.flight.position.toArray()).toEqual([0, 0, -5000]);
    // on a track at the last gate passed, flying along it
    course.track = true;
    spawner.place(rival);
    expect(rival.flight.position.toArray()).toEqual([1000, 0, -5000]);
    expect(rival.flight.velocity.toArray()).toEqual([0, 0, TRACK_RESPAWN_SPEED]);
  });

  it('prints the own clone where the story of its job or place starts, facing on', () => {
    const { world, spawner, me, rival } = round();
    world.venue = { ...DEFAULT_ARENA, start: { at: [1000, 0, 0], toward: [1000, 0, 5000] } };
    spawner.place(me);
    expect(me.flight.position.toArray()).toEqual([1000, 0, 0]);
    expect(offTarget(me, new THREE.Vector3(1000, 0, 5000))).toBeLessThan(1e-6);
    world.mission = { start: { at: [0, 2000, 0], toward: [0, 2000, -100] } };
    spawner.place(me);
    expect(me.flight.position.toArray()).toEqual([0, 2000, 0]);
    expect(offTarget(me, new THREE.Vector3(0, 2000, -100))).toBeLessThan(1e-6);
    // any other ship on the field's edge
    spawner.place(rival);
    expect(rival.flight.position.length()).toBeGreaterThanOrEqual(FIELD_RADIUS * 0.9);
  });
});

describe('a new clone over a world fought over', () => {
  const ground = new THREE.Vector3();

  it(
    'is printed on one of Valhalla’s pads, at the ride height, never on another ship',
    () => {
      const valhalla = FIGHT_WORLDS.find((arena) => arena.id === 'valhalla')!;
      const field = testField(DETAIL);
      field.generate(valhalla.layout);
      const { world, spawner, me, rival } = round(field, valhalla);
      expect(spawner.overWorld).toBe(true);
      const pads = valhalla.pads!;
      const padOf = (ship: Ship) => pads.findIndex((pad) => pad.x === ship.flight.position.x && pad.z === ship.flight.position.z);
      spawner.place(rival);
      const taken = padOf(rival);
      expect(taken).toBeGreaterThanOrEqual(0);
      expect(rival.flight.position.y).toBe(pads[taken].y + rival.radius + HOVER_HEIGHT);
      expect(offTarget(rival, new THREE.Vector3(0, rival.flight.position.y, 0))).toBeLessThan(1e-6);
      // online a round's first clones go to pads of their own by the order every browser shares
      const hosts = ['p:a', 'p:b', 'p:c'].map((id) => shipFor(id));
      for (const own of hosts) {
        const there = round(field, valhalla, 11 + hosts.indexOf(own));
        there.world.ships = [own, ...hosts.filter((ship) => ship !== own)];
        there.world.online = { session: { joinedTime: (peer) => 'abc'.indexOf(peer!) } };
        there.spawner.place(own);
      }
      expect(hosts.map(padOf)).toEqual([0, 1, 2]);
      for (let i = 0; i < 20; i++) {
        spawner.place(me);
        expect(padOf(me)).toBeGreaterThanOrEqual(0);
        expect(padOf(me)).not.toBe(taken);
      }
      // every pad taken by another ship: low over the ground at the edge
      const others = pads.map((_pad, i) => shipFor(`pad ${i}`));
      others.forEach((other, i) => other.flight.position.copy(pads[i]).setY(pads[i].y + other.radius + HOVER_HEIGHT));
      world.ships = [me, ...others];
      spawner.place(me);
      expect(padOf(me)).toBe(-1);
      expect(field.overlap(me.flight.position, me.radius)).toBeNull();
    },
    longTest(60_000),
  );

  it(
    'is printed on level ground at the Lineae’s edge, at the ride height',
    () => {
      const lineae = FIGHT_WORLDS.find((arena) => arena.id === 'lineae')!;
      expect(lineae.pads).toBeUndefined();
      const field = testField(DETAIL);
      field.generate(lineae.layout);
      for (let seed = 1; seed <= 10; seed++) {
        const { spawner, rival } = round(field, lineae, seed);
        spawner.place(rival);
        const height = field.groundBelow(rival.flight.position, ground)!;
        expect(ground.y, `seed ${seed}`).toBeGreaterThanOrEqual(LEVEL);
        expect(height - rival.radius, `seed ${seed}`).toBeCloseTo(HOVER_HEIGHT, -1);
        expect(field.overlap(rival.flight.position, rival.radius), `seed ${seed}`).toBeNull();
      }
    },
    longTest(60_000),
  );

  it('is printed high over ground too steep to stand on, level, facing the arena’s middle', () => {
    const lineae = FIGHT_WORLDS.find((arena) => arena.id === 'lineae')!;
    const field: World['field'] = { ...open(), groundBelow: (_at: THREE.Vector3, normal: THREE.Vector3) => (normal.set(0.6, 0.8, 0), 500) };
    const { spawner, rival } = round(field, lineae);
    for (let i = 0; i < 10; i++) {
      spawner.place(rival);
      const at = rival.flight.position;
      expect(at.y).toBeGreaterThanOrEqual(-500 + SPAWN_OVER_GROUND);
      expect(at.y).toBeLessThanOrEqual(-500 + SPAWN_OVER_GROUND * 4);
      expect(Math.sqrt(at.x * at.x + at.z * at.z)).toBeGreaterThanOrEqual(FIELD_RADIUS * 0.9 - 1e-6);
      expect(rival.flight.forward(forward).y).toBeCloseTo(0, 9);
      expect(offTarget(rival, new THREE.Vector3(0, at.y, 0))).toBeLessThan(1e-6);
    }
  });
});

it('turns a ship to look at its target, up as up, in a fresh turn each time', () => {
  const eye = new THREE.Vector3(5, 0, 0);
  const turn = lookingAt(eye, new THREE.Vector3(5, 0, 10), new THREE.Vector3(0, 1, 0));
  // a ship's nose is its -z (see Flight.forward)
  expect(new THREE.Vector3(0, 0, -1).applyQuaternion(turn).toArray().map((v) => +v.toFixed(9) + 0)).toEqual([0, 0, 1]);
  expect(new THREE.Vector3(0, 1, 0).applyQuaternion(turn).toArray().map((v) => +v.toFixed(9) + 0)).toEqual([0, 1, 0]);
  expect(lookingAt(eye, new THREE.Vector3(5, 0, 10), new THREE.Vector3(0, 1, 0))).not.toBe(turn);
});
