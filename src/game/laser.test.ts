import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { atan } from '../detmath';
import { angleTo } from '../detthree';
import { ATTACKED } from '../music/lines';
import { ARMOR_DAMAGE, LASER_RANGE, MAX_HULL, type Ship } from '../ship/ship';
import { reachIn, SIGHT_DEPTH } from '../world/air';
import type { Asteroid, RayHit } from '../world/asteroids';
import { TITAN_AIR } from '../world/titan';
import type { Wreck } from '../world/wrecks';
import { recordingCabin, shipFor } from '../test/round';
import type { Torpedo } from './torpedoes';
import { ATTACK_GAP, ATTACK_MEMORY, ATTACK_REPEAT, Attackers, BLANK_MISS, blankShot, laserStrike, onDrive, SPARED_HULL, sparesClones, sparesDrives, traceBeam, type BeamWorld, type Raid } from './laser';

/** Distances (units) along the beam at which each kind of thing lies; absent, none lies on it. */
interface Layout {
  rock?: number;
  wreck?: number;
  fleet?: number;
  solid?: number;
  torpedo?: number;
}

const rock = { id: 'rock' } as unknown as Asteroid;
const wreck = { id: 1 } as unknown as Wreck;
const torpedo = { id: 't' } as unknown as Torpedo;

/** A shooter at the origin and the line along its nose. */
function shooting(id = 'shooter') {
  const shooter = shipFor(id);
  const origin = shooter.flight.position.clone();
  const direction = shooter.flight.forward(new THREE.Vector3());
  return { shooter, origin, direction };
}

/**
 * A round whose field, wreckage, battleship, solids and torpedoes lie on the beam where `layout`
 * puts them, each answering only within the distance it is asked for; `asked` keeps that distance.
 */
function beamWorld(layout: Layout, ships: Ship[] = [], air = false) {
  const asked: Record<string, number> = {};
  const within = (name: keyof Layout, max: number) => {
    asked[name] = max;
    const at = layout[name];
    return at !== undefined && at <= max ? at : null;
  };
  const world: BeamWorld = {
    field: {
      air: air ? TITAN_AIR : null,
      clock: 7,
      raycast: (_o, _d, max, _obstacles, into) => {
        const at = within('rock', max);
        if (at === null) return null;
        Object.assign(into as RayHit, { asteroid: rock, distance: at });
        return into ?? null;
      },
    },
    wrecks: { raycast: (_o, _d, max) => ((at) => (at === null ? null : { wreck, distance: at }))(within('wreck', max)) },
    ships,
    fleet: { raycast: (_o, _d, max) => ((at) => (at === null ? null : { distance: at, zone: 2 }))(within('fleet', max)) },
    solids: { ray: (_o, _d, max) => within('solid', max) },
    torpedoes: { raycast: (_o, _d, max) => ((at) => (at === null ? null : { torpedo, distance: at }))(within('torpedo', max)) },
    time: 3,
  };
  return { world, asked };
}

/** A ship `distance` (units) ahead on the line, flying the shooter's way: its tail towards the shooter. */
function ahead(id: string, origin: THREE.Vector3, direction: THREE.Vector3, distance: number) {
  const ship = shipFor(id);
  ship.flight.position.copy(origin).addScaledVector(direction, distance);
  return ship;
}

/** What a beam ended on: the one kind it holds. */
function ended(world: BeamWorld, shooter: Ship, origin: THREE.Vector3, direction: THREE.Vector3) {
  const beam = traceBeam(world, shooter, origin, direction);
  const on = [beam.asteroidHit && 'rock', beam.wreckHit && 'wreck', beam.struck && 'hull', beam.fleetHit && 'fleet', beam.blocked !== null && 'solid', beam.torpedoHit && 'torpedo'].filter(Boolean);
  return { on, length: beam.length, beam };
}

describe('where a beam ends', () => {
  it('reaches the laser range on nothing', () => {
    const { shooter, origin, direction } = shooting();
    expect(ended(beamWorld({}).world, shooter, origin, direction)).toMatchObject({ on: [], length: LASER_RANGE });
  });

  it('ends on the nearest: a torpedo before a solid, the battleship, a hull, a wreck or rock', () => {
    const { shooter, origin, direction } = shooting();
    const far = { rock: 9000, wreck: 8000, fleet: 6000, solid: 5000, torpedo: 4000 };
    const hull = ahead('target', origin, direction, 7000);
    expect(ended(beamWorld(far, [shooter, hull]).world, shooter, origin, direction)).toMatchObject({ on: ['torpedo'], length: 4000 });
    expect(ended(beamWorld({ ...far, torpedo: undefined }, [shooter, hull]).world, shooter, origin, direction)).toMatchObject({ on: ['solid'], length: 5000 });
    expect(ended(beamWorld({ ...far, torpedo: undefined, solid: undefined }, [shooter, hull]).world, shooter, origin, direction)).toMatchObject({ on: ['fleet'], length: 6000 });
    const hit = ended(beamWorld({ rock: 9000, wreck: 8000 }, [shooter, hull]).world, shooter, origin, direction);
    expect(hit.on).toEqual(['hull']);
    expect(hit.beam.struck).toBe(hull);
    expect(hit.length).toBeLessThan(7000);
    expect(ended(beamWorld({ rock: 9000, wreck: 8000 }).world, shooter, origin, direction)).toMatchObject({ on: ['wreck'], length: 8000 });
    const onRock = ended(beamWorld({ rock: 9000 }).world, shooter, origin, direction);
    expect(onRock).toMatchObject({ on: ['rock'], length: 9000 });
    expect(onRock.beam.asteroidHit?.asteroid).toBe(rock);
  });

  it('looks for each kind only before the nearest found so far', () => {
    const { shooter, origin, direction } = shooting();
    const { world, asked } = beamWorld({ rock: 9000, wreck: 8000, fleet: 6000, solid: 5000 });
    traceBeam(world, shooter, origin, direction);
    expect(asked).toEqual({ rock: LASER_RANGE, wreck: 9000, fleet: 8000, solid: 6000, torpedo: 5000 });
  });

  it('passes the shooter itself and a dead hull, and takes a ship of either side', () => {
    const { shooter, origin, direction } = shooting();
    const dead = ahead('dead', origin, direction, 3000);
    dead.alive = false;
    const ally = ahead('ally', origin, direction, 5000);
    ally.team = shooter.team = 1;
    expect(ended(beamWorld({}, [shooter, dead, ally]).world, shooter, origin, direction).beam.struck).toBe(ally);
  });

  it('reaches short for a cutter and only as far as the eye sees in an air', () => {
    const { shooter, origin, direction } = shooting();
    shooter.perks = { ...shooter.perks, laserReach: 0.5 };
    expect(ended(beamWorld({}).world, shooter, origin, direction).length).toBe(LASER_RANGE / 2);
    const deep = shooting();
    deep.origin.set(0, -4000, 0);
    const reach = reachIn(TITAN_AIR, deep.origin, deep.direction, SIGHT_DEPTH, LASER_RANGE);
    expect(reach).toBeLessThan(LASER_RANGE);
    expect(ended(beamWorld({}, [], true).world, deep.shooter, deep.origin, deep.direction).length).toBe(reach);
  });
});

/** A raid of `bots` ships with what they spare. */
const raid = (ships: Ship[], over: Partial<Raid> = {}): Raid => ({ bots: ships.map((ship) => ({ ship })), spares: false, hooks: false, blanks: false, ...over });

describe('the raiders', () => {
  it('spare clones, spare drives or fire blanks only when the raid says so, and only its own ships', () => {
    const raider = shipFor('raider');
    const other = shipFor('other');
    expect(sparesClones(null, raider)).toBe(false);
    expect(sparesClones(raid([raider]), raider)).toBe(false);
    expect(sparesClones(raid([raider], { spares: true }), raider)).toBe(true);
    expect(sparesClones(raid([raider], { spares: true }), other)).toBe(false);
    expect(sparesDrives(raid([raider], { spares: true }), raider)).toBe(false);
    expect(sparesDrives(raid([raider], { hooks: true }), raider)).toBe(true);
    expect(sparesDrives(raid([raider], { hooks: true }), other)).toBe(false);
  });

  it('see whether the first hull on the nose shows its drive', () => {
    const { shooter, origin, direction } = shooting();
    const away = ahead('away', origin, direction, 4000);
    expect(onDrive([shooter, away], shooter)).toBe(true);
    away.flight.orientation.set(0, 1, 0, 0);
    expect(onDrive([shooter, away], shooter)).toBe(false);
    expect(onDrive([shooter], shooter)).toBe(false);
  });

  it('turn an actor\'s blank BLANK_MISS over the nose, and leave every other shot alone', () => {
    const { shooter, direction } = shooting('actor');
    const nose = direction.clone();
    expect(blankShot(raid([shooter]), shooter, direction)).toBe(false);
    expect(blankShot(null, shooter, direction)).toBe(false);
    expect(blankShot(raid([], { blanks: true }), shooter, direction)).toBe(false);
    expect(direction).toEqual(nose);
    expect(blankShot(raid([shooter], { blanks: true }), shooter, direction)).toBe(true);
    expect(direction.length()).toBeCloseTo(1, 12);
    expect(angleTo(direction, nose)).toBeCloseTo(atan(BLANK_MISS), 12);
    expect(direction.dot(shooter.flight.up(new THREE.Vector3()))).toBeGreaterThan(0);
  });
});

describe('a beam on a ship', () => {
  /** A target ahead of the shooter, its tail towards it (`fromBehind`) or its nose. */
  function target(fromBehind: boolean) {
    const { shooter, origin, direction } = shooting();
    const ship = ahead('target', origin, direction, 2000);
    if (!fromBehind) ship.flight.orientation.set(0, 1, 0, 0);
    return { shooter, ship, origin, direction };
  }

  it('burns a plate instead from behind, and leaves the plating alone from ahead', () => {
    const back = target(true);
    back.ship.plating = 2;
    const strike = laserStrike(back.ship, back.origin, back.direction, back.shooter, 0, 1, null);
    expect(strike.kind).toBe('plating');
    expect(back.ship.hull).toBe(MAX_HULL);
    expect(back.ship.drive).toBe(1);
    const front = target(false);
    front.ship.plating = 2;
    expect(laserStrike(front.ship, front.origin, front.direction, front.shooter, 0, 1, null)).toMatchObject({ kind: 'hit', zone: 'armor', serious: false });
    expect(front.ship.plating).toBe(2);
    expect(front.ship.hull).toBe(MAX_HULL - ARMOR_DAMAGE);
  });

  it('plating burns only on a live ship out of its spawn protection', () => {
    const shielded = target(true);
    shielded.ship.plating = 1;
    shielded.ship.protectedUntil = 5;
    expect(laserStrike(shielded.ship, shielded.origin, shielded.direction, shielded.shooter, 1, 1, null)).toMatchObject({ kind: 'hit', status: 'protected' });
  });

  it('hits the drive from behind, seriously, and the armor from ahead', () => {
    const back = target(true);
    expect(laserStrike(back.ship, back.origin, back.direction, back.shooter, 0, 1, null)).toMatchObject({ kind: 'hit', status: 'hit', zone: 'drive', serious: true });
    expect(back.ship.drive).toBeLessThan(1);
  });

  it('only scorches a hull worn down to SPARED_HULL by a raider who spares clones', () => {
    const worn = target(false);
    worn.ship.hull = SPARED_HULL;
    const spares = raid([worn.shooter], { spares: true });
    expect(laserStrike(worn.ship, worn.origin, worn.direction, worn.shooter, 0, 1, spares).kind).toBe('spared');
    expect(worn.ship.hull).toBe(SPARED_HULL);
    expect(laserStrike(worn.ship, worn.origin, worn.direction, null, 0, 1, spares).kind).toBe('hit');
    const fresh = target(false);
    fresh.ship.hull = SPARED_HULL + 1;
    expect(laserStrike(fresh.ship, fresh.origin, fresh.direction, fresh.shooter, 0, 1, spares).kind).toBe('hit');
  });
});

describe('who is shooting at the Host', () => {
  /** The own ship facing along its nose, a bot `Vega` and two other Hosts behind it. */
  function round() {
    const me = shipFor('me', 'human', true);
    const vega = shipFor('bot1');
    vega.name = 'Vega';
    const first = shipFor('h1');
    const second = shipFor('h2');
    const behind = me.flight.forward(new THREE.Vector3()).multiplyScalar(-5000);
    for (const ship of [vega, first, second]) ship.flight.position.copy(behind);
    const world = { time: 0, me, ships: [first, me, vega, second] as Ship[] };
    const cabin = recordingCabin();
    return { me, vega, first, second, world, cabin, attackers: new Attackers(world, cabin) };
  }

  it('names a bot out of sight by its name, another Host by its number', () => {
    const { vega, second, first, world, cabin, attackers } = round();
    expect(attackers.attacked(vega)).toBe(true);
    world.time = ATTACK_GAP;
    expect(attackers.attacked(second)).toBe(true);
    expect(attackers.hostNumber(first)).toBe(1);
    expect(attackers.hostNumber(second)).toBe(2);
    expect(cabin.calls).toEqual([
      ['say', ATTACKED.bot.Vega, 'urgent'],
      ['say', ATTACKED.host[1], 'urgent'],
    ]);
  });

  it('keeps quiet about a ship ahead, the same ship within ATTACK_REPEAT and any within ATTACK_GAP', () => {
    const { me, vega, first, world, cabin, attackers } = round();
    first.flight.position.copy(me.flight.forward(new THREE.Vector3()).multiplyScalar(5000));
    expect(attackers.attacked(first)).toBe(false);
    expect(attackers.attacked(vega)).toBe(true);
    world.time = ATTACK_GAP - 0.1;
    first.flight.position.set(0, 0, 0).addScaledVector(me.flight.forward(new THREE.Vector3()), -5000);
    expect(attackers.attacked(first)).toBe(false);
    world.time = ATTACK_REPEAT;
    expect(attackers.attacked(vega)).toBe(false);
    world.time = ATTACK_REPEAT + 0.1;
    expect(attackers.attacked(vega)).toBe(true);
    expect(cabin.calls).toHaveLength(2);
  });

  it('is not named when Nicole does not say it, nor a ship without a line', () => {
    const { vega, world, attackers } = round();
    const quiet = new Attackers(world, recordingCabin(false));
    expect(quiet.attacked(vega)).toBe(false);
    vega.name = 'Nobody';
    expect(attackers.attacked(vega)).toBe(false);
  });

  it('marks the latest attacker and the others within ATTACK_MEMORY, forgets a ship gone and all of them for a fresh round', () => {
    const { vega, first, second, world, attackers } = round();
    attackers.attacked(vega);
    world.time = 1;
    attackers.attacked(first);
    expect(attackers.attackerOf(first)).toBe('latest');
    expect(attackers.attackerOf(vega)).toBe('recent');
    expect(attackers.attackerOf(second)).toBe(null);
    world.time = ATTACK_MEMORY + 0.5;
    expect(attackers.attackerOf(vega)).toBe(null);
    expect(attackers.attackerOf(first)).toBe('latest');
    attackers.forget(first);
    expect(attackers.attackerOf(first)).toBe(null);
    attackers.attacked(second);
    attackers.clear();
    expect(attackers.attackerOf(second)).toBe(null);
  });
});
