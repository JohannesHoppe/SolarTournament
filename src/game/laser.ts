import * as THREE from 'three';
import { ATTACKED } from '../music/lines';
import { ARMOR_DAMAGE, firstHull, LASER_RANGE, type Ship, type Zone } from '../ship/ship';
import { reachIn, SIGHT_DEPTH } from '../world/air';
import type { AsteroidField, RayHit } from '../world/asteroids';
import type { Wreck, Wrecks } from '../world/wrecks';
import type { Fleet } from './fleet';
import type { Cabin } from './ports';
import type { RoundSolids } from './roundsolids';
import type { Torpedo, Torpedoes } from './torpedoes';

/**
 * The laser's rules: where a beam ends (`traceBeam`), what it does to the ship it ends on
 * (`laserStrike`), the raiders of a mission who spare a clone or a drive or only fire blanks, and
 * who is shooting at the Host (`Attackers`). Combat.fireLaser and Combat.applyLaserHit (game/combat) show and send
 * what these decide, in their order.
 */

/** Where a beam is looked for, read each shot: the round replaces its field, battleship and ship list. */
export interface BeamWorld {
  readonly field: Pick<AsteroidField, 'air' | 'raycast' | 'clock'>;
  readonly wrecks: Pick<Wrecks, 'raycast'>;
  readonly ships: readonly Ship[];
  readonly fleet: Pick<Fleet, 'raycast'> | null;
  readonly solids: Pick<RoundSolids, 'ray'>;
  readonly torpedoes: Pick<Torpedoes, 'raycast'>;
  readonly time: number;
}

/** Where a beam ended and on what: at most one of these is set, `length` (units) from the muzzle's origin; reused shot after shot. */
export interface Beam {
  length: number;
  asteroidHit: RayHit | null;
  wreckHit: { wreck: Wreck; distance: number } | null;
  struck: Ship | null;
  fleetHit: { distance: number; zone: number } | null;
  blocked: number | null;
  torpedoHit: { torpedo: Torpedo; distance: number } | null;
}

const beam: Beam = { length: 0, asteroidHit: null, wreckHit: null, struck: null, fleetHit: null, blocked: null, torpedoHit: null };
const laserHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };

/**
 * Hitscan laser along the nose. The beam ends at the first thing in its path: a ship (of
 * either side), a torpedo, the battleship, a wreck or an asteroid, which takes one hit, or
 * whatever else is solid (see RoundSolids.ray); each is looked for only before the nearest found so far.
 */
export function traceBeam(world: BeamWorld, shooter: Ship, origin: THREE.Vector3, direction: THREE.Vector3): Beam {
  // in an arena's haze the beam scatters: it reaches as far as the eye sees (see world/air)
  // a cutter reaches short (see Perks.laserReach)
  const range = LASER_RANGE * shooter.perks.laserReach;
  const reach = world.field.air ? reachIn(world.field.air, origin, direction, SIGHT_DEPTH, range) : range;
  let asteroidHit = world.field.raycast(origin, direction, reach, false, laserHit);
  let wreckHit = world.wrecks.raycast(origin, direction, asteroidHit?.distance ?? reach);
  if (wreckHit) asteroidHit = null;
  let beamLength = wreckHit?.distance ?? asteroidHit?.distance ?? reach;
  // the first hull in the way takes the beam, whichever side its ship is on (friendly fire)
  const hull = firstHull(world.ships, shooter, origin, direction, beamLength);
  let struck = hull?.ship ?? null;
  if (hull) {
    asteroidHit = wreckHit = null;
    beamLength = hull.distance;
  }
  // the President's battleship stops it: on its armor, or on a part it breaks
  let fleetHit = world.fleet?.raycast(origin, direction, beamLength, world.field.clock) ?? null;
  if (fleetHit) {
    asteroidHit = wreckHit = struck = null;
    beamLength = fleetHit.distance;
  }
  // and so does whatever else is solid: a ring's housing, a core, a probe, the comet's head
  let blocked = world.solids.ray(origin, direction, beamLength);
  if (blocked !== null) {
    asteroidHit = wreckHit = struck = fleetHit = null;
    beamLength = blocked;
  }
  // a torpedo before all of it takes the beam and goes off
  const torpedoHit = world.torpedoes.raycast(origin, direction, beamLength, shooter, world.time);
  if (torpedoHit) {
    asteroidHit = wreckHit = struck = fleetHit = blocked = null;
    beamLength = torpedoHit.distance;
  }
  beam.length = beamLength;
  beam.asteroidHit = asteroidHit;
  beam.wreckHit = wreckHit;
  beam.struck = struck;
  beam.fleetHit = fleetHit;
  beam.blocked = blocked;
  beam.torpedoHit = torpedoHit;
  return beam;
}

/**
 * A mission's raiders as the laser sees them (see campaign/drillhost, DrillActors.jumpers): their bots; whether they spare
 * clones (The Quiet Man), harpoon a convoy and spare drives (the Loose), or fire blanks for the cameras.
 */
export interface Raid {
  readonly bots: readonly { readonly ship: Ship }[];
  readonly spares: boolean;
  readonly hooks: boolean;
  readonly blanks: boolean;
}

/** A hull worn down to this (of 100), or a drive to this share of its thrust, by one who spares clones takes no more from him: he never finishes a clone (The Quiet Man, the kids of the Peak Run). Five hits into a drive are its reactor's end, so it is spared after the third. */
export const SPARED_HULL = 30;
export const SPARED_DRIVE = 0.5;
/** An actor's blank shot (see SchoolContext.blanks) flies BLANK_MISS (rad, some 4°) over the nose's line: wide of whatever it is aimed at. */
export const BLANK_MISS = 0.07;
const blankUp = new THREE.Vector3();
const forward = new THREE.Vector3();
const muzzle = new THREE.Vector3();

/** Those of a mission who may spare clones: its raiders, or the rivals of its race (see campaign/drillhost, DrillActors.racers). */
export type Sparing = Pick<Raid, 'bots' | 'spares'>;

/** Whether a ship is one who spares clones (see jumpers and racers, SchoolContext.spareClones). */
export function sparesClones(raid: Sparing | null, ship: Ship): boolean {
  return !!raid?.spares && raid.bots.some((bot) => bot.ship === ship);
}

/** Whether a ship is one of the Loose harpooning a convoy (see jumpers, hooks): they spare the Magpie's drive, the drive of one of their own. */
export function sparesDrives(raid: Raid | null, ship: Ship): boolean {
  return !!raid?.hooks && raid.bots.some((bot) => bot.ship === ship);
}

/** Whether the first hull on a ship's nose within the laser's reach shows it its drive. */
export function onDrive(ships: readonly Ship[], shooter: Ship): boolean {
  const direction = shooter.flight.forward(forward);
  const hull = firstHull(ships, shooter, shooter.nose(muzzle), direction, LASER_RANGE * shooter.perks.laserReach);
  return !!hull?.ship && hull.ship.tailToward(direction);
}

/** Whether a shot is an actor's for the cameras (see SchoolContext.blanks): then its direction is turned wide of its mark, and it hurts nothing. */
export function blankShot(raid: Raid | null, shooter: Ship, direction: THREE.Vector3): boolean {
  if (!(raid?.blanks && raid.bots.some((bot) => bot.ship === shooter))) return false;
  direction.addScaledVector(shooter.flight.up(blankUp), BLANK_MISS).normalize();
  return true;
}

/**
 * What a beam did to the ship it struck (see laserStrike): its plating burnt instead (`plating`),
 * only scorched by a raider who spares clones (`spared`), or a hit with the hull's status, the
 * zone broken and whether it hurt (`hit`); reused hit after hit.
 */
export interface LaserStrike {
  kind: 'plating' | 'spared' | 'hit';
  status: ReturnType<Ship['laserHit']>['status'];
  zone: Zone;
  serious: boolean;
}

const strike: LaserStrike = { kind: 'hit', status: 'hit', zone: 'armor', serious: false };

/**
 * A laser beam struck a ship this browser simulates, `weight` hits' worth: plating (an item) takes
 * a hit into the drive, a raider or a race's rival who spares clones only scorches a hull or a
 * drive worn down, and any other beam hits the hull where it lands (see Ship.laserHit).
 */
export function laserStrike(ship: Ship, origin: THREE.Vector3, direction: THREE.Vector3, shooter: Ship | null, now: number, weight: number, raid: Raid | null, race: Sparing | null = null): LaserStrike {
  // plating (an item) takes a hit into the drive: a plate burns away what the armor would lose (see PLATES)
  if (ship.plating > 0 && ship.tailToward(direction) && ship.alive && now >= ship.protectedUntil) {
    ship.absorb(ARMOR_DAMAGE * weight);
    strike.kind = 'plating';
    return strike;
  }
  // one who spares clones only scorches a hull or a drive worn down
  if (shooter && (ship.hull <= SPARED_HULL || ship.drive <= SPARED_DRIVE) && (sparesClones(raid, shooter) || sparesClones(race, shooter))) {
    strike.kind = 'spared';
    return strike;
  }
  const { status, zone } = ship.laserHit(origin, direction, now, weight);
  strike.kind = 'hit';
  strike.status = status;
  strike.zone = zone;
  // a hit into the drive hurts; the armor only scorches
  strike.serious = zone === 'drive' || zone === 'reactor';
  return strike;
}

/**
 * Who is shooting at the Host: marked on the HUD for ATTACK_MEMORY seconds after its hit; named
 * by Nicole when it is more than ATTACK_UNSEEN (rad, about 35°) off the nose, the same ship at
 * most every ATTACK_REPEAT seconds, any at most every ATTACK_GAP.
 */
export const ATTACK_MEMORY = 5;
export const ATTACK_UNSEEN = 0.6;
export const ATTACK_REPEAT = 10;
export const ATTACK_GAP = 3;

/** The round as the attackers' memory reads it each time: its clock (game time, s), the own ship and the ships in the order the round lists them. */
export interface AttackWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
}

const scratch = new THREE.Vector3();

/** The ships that hit the own one and when (game time, s), the last of them, and the one Nicole last named and when. */
export class Attackers {
  private readonly attackers = new Map<Ship, number>();
  private lastAttacker: Ship | null = null;
  private namedAttacker: Ship | null = null;
  private namedAt = -Infinity;

  constructor(
    private readonly world: AttackWorld,
    private readonly cabin: Pick<Cabin, 'say'>,
  ) {}

  /**
   * A ship hit the own one (a beam, a torpedo): it is marked as an attacker on the HUD for
   * ATTACK_MEMORY seconds (see attackerOf). Nicole names it ("Vega is shooting at you!", another
   * Host by its number) when it is out of sight ahead (more than ATTACK_UNSEEN off the nose) or
   * a new one, but the same ship at most every ATTACK_REPEAT seconds and any at most every
   * ATTACK_GAP seconds. Whether she named it.
   */
  attacked(shooter: Ship): boolean {
    const now = this.world.time;
    const me = this.world.me!;
    this.attackers.set(shooter, now);
    this.lastAttacker = shooter;
    const seen = me.flight.noseAngleTo(scratch.subVectors(shooter.flight.position, me.flight.position)) < ATTACK_UNSEEN;
    const fresh = shooter !== this.namedAttacker || now - this.namedAt > ATTACK_REPEAT;
    if (seen || !fresh || now - this.namedAt < ATTACK_GAP) return false;
    const line = shooter.kind === 'bot' ? ATTACKED.bot[shooter.name] : ATTACKED.host[this.hostNumber(shooter) - 1];
    if (!line || !this.cabin.say(line, 'urgent')) return false;
    this.namedAttacker = shooter;
    this.namedAt = now;
    return true;
  }

  /** Another Host's number in the round: its place among the Hosts besides the own one, in the order the round lists them. */
  hostNumber(ship: Ship): number {
    let n = 0;
    for (const other of this.world.ships) {
      if (other === this.world.me || other.kind !== 'host') continue;
      n++;
      if (other === ship) return n;
    }
    return n;
  }

  /** How the HUD marks a ship that hit the own one (see attacked): the latest attacker, another within ATTACK_MEMORY seconds, or none. */
  readonly attackerOf = (ship: Ship): 'latest' | 'recent' | null => {
    const at = this.attackers.get(ship);
    if (at === undefined || this.world.time - at > ATTACK_MEMORY) return null;
    return ship === this.lastAttacker ? 'latest' : 'recent';
  };

  /** A ship gone from the round is no attacker. */
  forget(ship: Ship) {
    this.attackers.delete(ship);
  }

  /** A fresh round: no attacker, none named. */
  clear() {
    this.attackers.clear();
    this.lastAttacker = this.namedAttacker = null;
    this.namedAt = -Infinity;
  }
}
