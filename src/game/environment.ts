import * as THREE from 'three';
import { t } from '../i18n/i18n';
import type { Bot } from '../ship/bots';
import type { Ground } from '../ship/flight';
import { PLUME_BURN, PLUME_HEAT, plumeStrength } from '../ship/plume';
import { LASER_RANGE, MAX_HEAT, type Ship } from '../ship/ship';
import { airBurn, airStep, altitudeIn } from '../world/air';
import { ARENA_GRACE, outsideArena } from '../world/arena';
import type { ArenaProfile } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import { BELT_INNER } from '../world/belt';
import { copyGround, outside as outsideOn } from '../world/hover';
import type { Alarms } from './alarms';
import type { DeathCause } from './deaths';
import type { Cabin, Destroyed, Sparks } from './ports';

/**
 * Solar storms in the corona arena: every STORM_PERIOD seconds of field time a storm of
 * STORM_SECONDS blinds the sensors (no markers, no lock warnings, bots see only within
 * STORM_SIGHT, see ship/bots). The field time is shared, so a storm hits every browser at once.
 */
export const STORM_PERIOD = 50;
export const STORM_SECONDS = 8;
/** A plume this strong (0..1) on the own hull raises its alarm to a warning; weaker, a caution. */
export const PLUME_WARNING = 0.25;

/** The axis a drive's plume streams along, behind it. */
const plumeAxis = new THREE.Vector3();
/** Where the drive whose plume grills the own ship burns, for the alarm's arrow. */
const plumeFrom = new THREE.Vector3();

/**
 * What pulls and brakes a ship from outside over a step of `dt` (units/s²) into `target`: the
 * field's gravity, the hover field over a world's ground, and the drag of an arena's air (see
 * world/hover). Returns the ground copied into `under` while the ship rides it, else null.
 */
export function outside(field: AsteroidField, ship: Ship, dt: number, target: THREE.Vector3, under: Ground): Ground | null {
  const ground = outsideOn(field, ship.flight.position, ship.flight.velocity, ship.radius, dt, target, ship.flight);
  return ground ? copyGround(ground, under) : null;
}

/** Whether a point lies under the cloud deck of an arena's air. */
export function underDeck(field: AsteroidField, position: THREE.Vector3): boolean {
  return !!field.air && altitudeIn(field.air, position) < 0;
}

/**
 * Whether a ship at `position` is shaded from the sun standing `toward`: under a planet's cloud
 * deck the clouds hide it, as a rock does, or the battleship's hull (the field's obstacle) within
 * the laser's reach.
 */
export function shaded(field: AsteroidField, position: THREE.Vector3, toward: THREE.Vector3): boolean {
  return underDeck(field, position) || field.blocked(position, toward, LASER_RANGE, true);
}

/** The round as its surroundings read it each step: the round replaces its field, venue, school, ships and bots. */
export interface EnvironmentWorld {
  readonly me: Ship | null;
  readonly field: AsteroidField;
  readonly venue: ArenaProfile;
  /** The flight school's (or a job's) drills run: no plumes, and all the time it takes to find back into the arena. */
  readonly school: unknown;
  readonly ships: readonly Ship[];
  readonly bots: readonly Pick<Bot, 'blind'>[];
  readonly alarms: Pick<Alarms, 'raise'>;
  readonly destroyed: Destroyed;
}

/** What only the game shows of the surroundings: the link's glitch in a storm. */
export interface EnvironmentCues {
  /** The link to the clone crackles (see Glitch.trigger). */
  glitch(strength: number, seconds: number): void;
}

/**
 * What the surroundings do to the ships this browser runs: the sun's and an air's heat, a drive's
 * plume, a solar flare's plasma, the Ministry's charge beyond the arena's edge, the solar storms.
 */
export class Environment {
  /** A solar storm blinds the sensors (see STORM_PERIOD). */
  storming = false;

  constructor(
    private readonly world: EnvironmentWorld,
    private readonly sparks: Pick<Sparks, 'explosion'>,
    private readonly cabin: Pick<Cabin, 'flash' | 'linkHit'>,
    private readonly cues: EnvironmentCues,
    /** The dice of what is only shown and felt (the link's crackle, the glitch). */
    private readonly dice: () => number = Math.random,
  ) {}

  /**
   * Solar storms (see STORM_PERIOD): the sensors go blind, the link to the clone crackles.
   * The storm follows the shared field time, so it hits every Host at once.
   */
  weather(dt: number, now: number) {
    const world = this.world;
    const storm = world.venue.storms && world.field.clock % STORM_PERIOD > STORM_PERIOD - STORM_SECONDS;
    if (storm && !this.storming) {
      this.cabin.flash(now, t('SOLAR STORM · SENSORS BLIND'), STORM_SECONDS);
      this.cabin.linkHit(0.6, 1.2);
    }
    this.storming = storm;
    for (const bot of world.bots) bot.blind = storm;
    if (storm && this.dice() < dt * 2) this.cues.glitch(0.25 + this.dice() * 0.35, 0.1 + this.dice() * 0.3);
  }

  /**
   * The air of an arena heats a ship this browser runs by its speed and depth (see world/air):
   * the heat goes into its radiators as the laser's does (see world/air, airBurn), and what the full
   * radiators cannot shed burns the hull. Under the deck the clouds clog its radiators, and the
   * reactor's waste heat builds up in them (see world/air, clogging). A clone that burns up counts
   * as a knockout of whoever shoved it last (see KNOCKOUTS).
   */
  friction(ship: Ship, dt: number, now: number) {
    // sunlight its radiators cannot shed (the Corona's, out of a shadow) fills them and burns the hull as the air's heat does
    const sun = ship.alive ? ship.sunExcess * dt : 0;
    if (sun > 0 && ship.structural(airBurn(ship, sun, dt, MAX_HEAT), now) === 'destroyed') {
      this.world.destroyed(ship, null, 'sun');
      return;
    }
    const air = this.world.field.air;
    if (!air || !ship.alive) {
      ship.finSpin.set(0, 0, 0);
      return;
    }
    const burn = airStep(ship, air, dt, MAX_HEAT);
    if (burn > 0 && ship.structural(burn, now) === 'destroyed') this.world.destroyed(ship, null, 'air');
  }

  /**
   * A ship this browser runs inside another's drive plume (see ship/plume) gets grilled: its
   * radiators take the heat, its hull burns, and a clone that burns up counts as a kill of the
   * ship that burned. The flight school has no plumes: its drills chase drives on purpose.
   */
  scorch(ship: Ship, dt: number, now: number) {
    const world = this.world;
    if (world.school || !ship.alive) return;
    let hottest = 0;
    let burner: Ship | null = null;
    for (const other of world.ships) {
      if (other === ship || !other.alive) continue;
      // behind the other's drive, along its axis, inside the cone the plume spreads to (see ship/plume)
      const strength = plumeStrength(other.flight.position, other.flight.forward(plumeAxis).negate(), other.flight.throttle, ship.flight.position, ship.radius, other.perks.drive);
      if (strength > hottest) {
        hottest = strength;
        burner = other;
      }
    }
    if (!burner) return;
    this.burn(ship, hottest, PLUME_HEAT, PLUME_BURN, null, burner, 'plume', dt, now);
    if (ship === world.me) this.plumeAlarm(hottest, t('DRIVE PLUME · {name} · GET OUT', { name: burner.name }), burner.flight.position);
  }

  /** The own ship in a drive's plume (see view/plume, where it glows): a caution, a warning where it burns hard, its arrow towards the drive. */
  plumeAlarm(strength: number, text: string, drive: THREE.Vector3) {
    const me = this.world.me!;
    this.world.alarms.raise({ id: 'plume', level: strength >= PLUME_WARNING ? 'warning' : 'caution', text, direction: plumeFrom.subVectors(drive, me.flight.position) });
  }

  /**
   * Hot plasma on the hull (a drive plume, a solar flare): `heat` and `hull` per second at full
   * `strength`, a word for the own pilot (a text marked with msg(), the killer as {name}; none
   * where an alarm says it), and the killer and cause should the ship break up.
   */
  burn(ship: Ship, strength: number, heat: number, hull: number, message: string | null, killer: Ship | null, cause: DeathCause, dt: number, now: number) {
    if (!ship.alive) return;
    ship.heat = Math.min(MAX_HEAT, ship.heat + heat * strength * dt);
    if (ship.heat >= MAX_HEAT) ship.overheated = true;
    const status = ship.structural(hull * strength * dt, now);
    if (ship.isLocal) {
      if (message) this.cabin.flash(now, killer ? t(message, { name: killer.name }) : t(message), 0.2);
      if (this.dice() < dt * 6) this.cabin.linkHit(0.2 + 0.4 * strength, 0.15);
    }
    if (status === 'destroyed') this.world.destroyed(ship, killer, cause);
  }

  /**
   * Space has no walls, so the Games keep their own: every hull of the Games carries the
   * Ministry's charge, armed the moment it leaves the arena and set off once it has stayed out
   * ARENA_GRACE (s), or once it reaches the belt beyond; the flight school's trainers arm it only
   * there. It blows the ship apart, as a self-destruct does, and harms nothing around it.
   */
  keepInArena(ship: Ship, now: number) {
    if (!ship.alive) return;
    const world = this.world;
    // a place of the campaign has no edge: space goes on, empty, as far as a ship cares to fly
    if (world.venue.open || !outsideArena(ship.flight.position, world.venue.bounds)) {
      ship.outsideSince = null;
      return;
    }
    ship.outsideSince ??= now;
    // the belt beyond is scenery: a ship that reaches it before its time is up is blown there;
    // the flight school gives its pilot all the time it takes to find back
    if ((world.school || now - ship.outsideSince < ARENA_GRACE) && ship.flight.position.length() < BELT_INNER) return;
    ship.structural(Infinity, now);
    if (!ship.alive) {
      this.sparks.explosion(ship.flight.position, ship.radius * 4, ship.flight.velocity);
      world.destroyed(ship, null, 'ministry');
    }
  }
}
