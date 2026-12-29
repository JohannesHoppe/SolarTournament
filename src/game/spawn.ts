import * as THREE from 'three';
import { randomDirection } from '../detthree';
import type { Session } from '../net/session';
import { HOVER_HEIGHT } from '../ship/flight';
import { LOCK_RANGE, type Ship } from '../ship/ship';
import { ARENA_LIMIT } from '../world/arena';
import { FIGHT_WORLDS, type ArenaProfile } from '../world/arenas';
import { FIELD_RADIUS, type AsteroidField } from '../world/asteroids';
import { SUN_DIRECTION } from '../world/space';
import { inGrip, WELL_CAUTION } from './alarms';
import { BASE_RADIUS, type Flags } from './flags';
import { TRACK_RESPAWN_SPEED, type Course } from './race';
import { byJoining } from './roster';
import { FLARE_KEEP, flareClearance, flarePocket } from './survival';

/** Random places on the edge of the field a respawn chooses from. */
export const SPAWN_CANDIDATES = 12;
/** Where a clone is printed when no place in the field is clear: this share of the field's layout radius out, beyond its rocks, and never beyond 95 % of the arena's edge. */
export const SPAWN_BEYOND = 1.1;
/** Where a world fought over finds no clear ground for a clone, it is printed at least this high over the ground (units, 100 m), at most four times as high, clear of its ridges. */
export const SPAWN_OVER_GROUND = 2000;
/** Over a world fought over a clone is printed on the ground: level ground has its normal at least LEVEL up (about 14° of slope at most); and no clone is printed within PAD_CLEAR (units, 80 m) of another ship. */
export const LEVEL = 0.97;
export const PAD_CLEAR = 1600;

/** The race's grid has as many slots as a tournament has places. */
const GRID_SLOTS = 8;

const UP = new THREE.Vector3(0, 1, 0);
const facing = new THREE.Matrix4();
/** The middle of a new clone's places. */
const spawnMiddle = new THREE.Vector3();
const groundUp = new THREE.Vector3();
/** A spot on the ground a clone may be printed on (see groundSpawn). */
const groundSpot = new THREE.Vector3();
/** The heading of a track at the gate a racer is printed at. */
const heading = new THREE.Vector3();

/** The turn of a ship at `eye` that looks at `target`, `up` as up; a fresh quaternion for a new clone. */
export const lookingAt = (eye: THREE.Vector3, target: THREE.Vector3, up: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(facing.lookAt(eye, target, up));

/** The round as a new clone's place reads it each time: the round replaces its ships, course, battleship, flags and arena. */
export interface SpawnWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  /** The tournament this browser takes part in, whose Hosts' join times order the grid alike on every browser. */
  readonly online: { readonly session: Pick<Session, 'joinedTime'> } | null;
  readonly course: Course | null;
  readonly field: Pick<AsteroidField, 'overlap' | 'insideWell' | 'well' | 'clock' | 'layout' | 'groundBelow' | 'lineOfSight'>;
  readonly venue: ArenaProfile;
  /** The campaign's job flown, whose start prints the own clone before its place's. */
  readonly mission: { readonly start?: { at: readonly [number, number, number]; toward: readonly [number, number, number] } } | null;
  /** The running round is Last Clone Standing. */
  readonly survival: boolean;
  readonly flags: Pick<Flags, 'bases'> | null;
}

/**
 * Where a new clone is printed: a racer on the grid or where its last clone died, the own clone
 * where a place's story starts, any other on the field's edge clear of rock, wells and a flare,
 * far from enemies and hidden from them, over a world fought over on the ground. `chance` is the
 * chance of the places tried (Math.random in the game: where a clone is printed is no shared state).
 */
export class Spawner {
  constructor(
    private readonly world: SpawnWorld,
    private readonly chance: () => number = Math.random,
  ) {}

  /** Whether the round is fought over a world (see FIGHT_WORLDS): its ground below, the arena's edge around it. */
  get overWorld() {
    return FIGHT_WORLDS.includes(this.world.venue);
  }

  /** Spawns a ship on the edge of the field, facing the center, away from asteroids. */
  place(ship: Ship) {
    const world = this.world;
    const position = new THREE.Vector3();
    const candidate = new THREE.Vector3();
    let best = -Infinity;
    const course = world.course;
    if (course) {
      // a racer starts on the grid before the first gate, and a new clone takes up the race
      // where the last one died, facing the next gate; where the last one passed its last gate
      // when that spot lies in rock, in a well or its grip, or out of the arena; on a track over a
      // world always at the last gate passed, on the way it passed it on, along the track (see
      // TRACK_RESPAWN_SPEED)
      const spot = ship.flight.position;
      const slot = this.slot(ship) % GRID_SLOTS;
      if (!course.track && ship.gates > 0 && ship.outsideSince === null && !world.field.overlap(spot, ship.radius * 4) && !world.field.insideWell(spot, ship.radius * 40) && !inGrip(world.field.well, spot, WELL_CAUTION)) position.copy(spot);
      else course.startOf(ship.gates, slot, position, ship.ways);
      if (course.track) candidate.copy(position).add(course.startHeading(ship.gates, heading, ship.ways));
      else candidate.copy(course.points[course.nextGate(ship.gates)]);
      best = 0;
    }
    // a place of the campaign prints the own clone where its story starts, facing on (see ArenaProfile.start)
    const start = ship === world.me && !course ? (world.mission?.start ?? world.venue.start) : undefined;
    if (start) {
      position.set(...start.at);
      candidate.set(...start.toward);
      best = 0;
    }
    // of a dozen random places on the edge of the field (in Last Clone Standing around the middle
    // of a solar flare's safe pocket and clear of its plasma; in Capture the Flag around the own
    // side's base), clear of rock and of a massive body's grip (no alarm at the start), the one farthest from the nearest enemy, preferably hidden
    // from every enemy behind the asteroids
    const clock = world.field.clock;
    const edge = world.survival ? Math.min(FIELD_RADIUS, flarePocket(clock, spawnMiddle) * FLARE_KEEP) : FIELD_RADIUS;
    if (!world.survival) spawnMiddle.set(0, 0, 0);
    const scorched = (point: THREE.Vector3) => world.survival && flareClearance(point, clock) < ship.radius * 10;
    const base = world.flags && ship.team >= 0 ? world.flags.bases[ship.team] : null;
    // over a world fought over, on the ground: on one of its pads, or on level ground at the field's edge (see groundSpawn)
    const grounded = !course && !start && this.overWorld && this.groundSpawn(ship, position, edge);
    if (grounded) best = 0;
    for (let attempt = 0; attempt < SPAWN_CANDIDATES && !course && !start && !grounded; attempt++) {
      if (base) randomDirection(candidate, this.chance).multiplyScalar(BASE_RADIUS * (2 + this.chance() * 2)).add(base);
      else this.edgePoint(candidate, edge);
      if (world.field.overlap(candidate, ship.radius * 10) || world.field.insideWell(candidate, ship.radius * 40) || inGrip(world.field.well, candidate, WELL_CAUTION) || scorched(candidate)) continue;
      const score = this.spawnScore(ship, candidate);
      if (score > best) {
        best = score;
        position.copy(candidate);
      }
    }
    // none clear (a dense field, a base among rocks): the first of more tries that is clear of
    // rock, well, grip and every other ship at all, and as a last resort the open space just beyond the field's rocks
    for (let attempt = 0; attempt < SPAWN_CANDIDATES * 4 && best === -Infinity; attempt++) {
      this.edgePoint(candidate, edge);
      if (world.field.overlap(candidate, ship.radius * 2) || world.field.insideWell(candidate, ship.radius * 40) || inGrip(world.field.well, candidate, WELL_CAUTION) || scorched(candidate) || this.spawnScore(ship, candidate) === -Infinity) continue;
      best = 0;
      position.copy(candidate);
    }
    // (in Last Clone Standing the open space behind the field, away from the sun, which no flare reaches)
    if (best === -Infinity && world.survival) position.copy(SUN_DIRECTION).multiplyScalar(-ARENA_LIMIT * 0.85);
    else if (best === -Infinity) randomDirection(position, this.chance).multiplyScalar(Math.min(ARENA_LIMIT * 0.95, (world.field.layout?.radius ?? FIELD_RADIUS) * SPAWN_BEYOND));
    // over a world, facing the arena's middle at the clone's own height, level over the ground
    if (!course && !start && this.overWorld) candidate.set(0, position.y, 0);
    ship.spawn(position, lookingAt(position, course || start || this.overWorld ? candidate : spawnMiddle, UP), world.time);
    // back in the race on a track: already flying along it at race speed
    if (course?.track && ship.gates > 0) ship.flight.velocity.subVectors(candidate, position).setLength(TRACK_RESPAWN_SPEED);
  }

  /** The ship's place in an order every browser shares, so no two browsers print on one spot. */
  private slot(ship: Ship): number {
    return Math.max(0, byJoining(this.world.ships, this.world.online?.session).indexOf(ship));
  }

  /** How good a place `at` is for a new clone of `ship`: the farther from the nearest enemy the better (up to three field radii), and far worse where an enemy within lock range sees it; -Infinity where any other ship is within PAD_CLEAR (on top of a rival). */
  spawnScore(ship: Ship, at: THREE.Vector3): number {
    let nearest = Infinity;
    let seen = false;
    for (const other of this.world.ships) {
      if (other === ship || !other.alive) continue;
      const distance = other.flight.position.distanceTo(at);
      if (distance < PAD_CLEAR) return -Infinity;
      if (other.allyOf(ship)) continue;
      nearest = Math.min(nearest, distance);
      seen ||= distance < LOCK_RANGE && this.world.field.lineOfSight(other.flight.position, at);
    }
    return Math.min(nearest, FIELD_RADIUS * 3) - (seen ? FIELD_RADIUS * 3 : 0);
  }

  /**
   * Over a world fought over, a clone is printed on the ground (into `position`): of the arena's
   * pads (see ArenaProfile.pads), or of SPAWN_CANDIDATES spots of level ground on the field's edge
   * `edge` out (see levelGround), the best by spawnScore, its hull at the hover field's ride
   * height over it, clear of anything solid. Returns false where none is.
   */
  private groundSpawn(ship: Ship, position: THREE.Vector3, edge: number): boolean {
    const pads = this.world.venue.pads;
    let best = -Infinity;
    // online each browser prints its own ships at once as a round starts, seeing the others where
    // they flew before: a round's first clones go to the pads by the order they all share
    const own = pads && this.world.online && ship.deaths === 0 ? this.slot(ship) % pads.length : -1;
    for (let i = 0; i < (pads?.length ?? SPAWN_CANDIDATES); i++) {
      if (pads) groundSpot.copy(pads[i]);
      else if (!this.levelGround(groundSpot, edge)) continue;
      groundSpot.y += ship.radius + HOVER_HEIGHT;
      if (this.world.field.overlap(groundSpot, ship.radius)) continue;
      // ties (no enemy alive yet, as a round starts) go to a pad by chance
      const score = this.spawnScore(ship, groundSpot) + this.chance() + (i === own ? FIELD_RADIUS * 10 : 0);
      if (score > best) {
        best = score;
        position.copy(groundSpot);
      }
    }
    return best > -Infinity;
  }

  /** A spot of level ground (its normal at least LEVEL up) on the field's edge `edge` out (see edgePoint), into `out`; false where the ground there is steeper. */
  private levelGround(out: THREE.Vector3, edge: number): boolean {
    this.edgePoint(out, edge);
    const height = this.world.field.groundBelow(out, groundUp);
    if (height === null || groundUp.y < LEVEL) return false;
    // straight down onto the ground at this very spot, where its normal was measured: the height is
    // taken along the normal (the vertical drop times its upward share), and stepping along a tilted
    // normal from high up would land tens of meters aside, off a chaos raft's edge into the air
    // beside it or into the raft itself
    out.y -= height / groundUp.y;
    return true;
  }

  /**
   * A place for a new clone on the field's edge `edge` away from spawnMiddle (units): anywhere
   * round it in free space; over a world fought over on a ring around the arena's middle, low
   * over the ground beneath (SPAWN_OVER_GROUND to four times that), never in it.
   */
  private edgePoint(point: THREE.Vector3, edge: number): THREE.Vector3 {
    randomDirection(point, this.chance);
    if (!this.overWorld) return point.multiplyScalar(edge * (0.9 + this.chance() * 0.2)).add(spawnMiddle);
    point.y = 0;
    if (point.lengthSq() < 1e-6) point.set(1, 0, 0);
    point.normalize().multiplyScalar(edge * (0.9 + this.chance() * 0.2));
    const height = this.world.field.groundBelow(point, groundUp);
    if (height !== null) point.y -= height - SPAWN_OVER_GROUND * (1 + this.chance() * 3);
    return point;
  }
}
