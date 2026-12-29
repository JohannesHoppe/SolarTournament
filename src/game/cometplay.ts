import * as THREE from 'three';
import { t } from '../i18n/i18n';
import { ANNOUNCER_COMET, COMPUTER } from '../music/lines';
import type { Online } from '../net/online';
import type { Ring } from '../ship/bots';
import type { Ship } from '../ship/ship';
import type { Asteroid, AsteroidField, RayHit } from '../world/asteroids';
import { RACE_WORLDS, type ArenaProfile } from '../world/arenas';
import { ringReach } from '../world/gates';
import type { Wrecks } from '../world/wrecks';
import type { Alarms } from './alarms';
import { BLOCK_RADIUS, BLOCKS, COMET_SPEED, COMET_WARNING, cometAt, cometEnd, cometStart, courseAt, headAt, headEnd, HEAD_RADIUS, knotWeight, meetObstacle, meetSolids, PIECE_RADIUS, roundComets, routeNearest, runDown, Shower, SHOWER_LENGTH, SHOWER_PIECES, SHOWER_WIDE, type Comet } from './comet';
import { SCRAPE_COLOR, STILL } from './contacts';
import type { Fleet, FleetEvent } from './fleet';
import { CORE_REACH, type Flags } from './flags';
import type { Cabin, Destroyed, Sparks } from './ports';
import type { RoundSolids } from './roundsolids';
import type { FlightSchool } from './school';

/**
 * A comet's shower (see comet.ts) strikes a ship like a laser, armor or drive by where it comes
 * from, unless rock within SHOWER_COVER (units, 300 m) upstream of the ship stands in its way:
 * cover behind an asteroid is the best answer, the armored nose turned into it the next. Each
 * knot of grit weighs as many laser hits as its energy at the speed between it and the ship
 * (see comet.ts, knotWeight): about 3 for a ship at rest (6 hull on the armor, 0.6 of the thrust
 * in the drive), so two knots into the drive send its reactor critical.
 */
export const SHOWER_COVER = 6000;
/** The share of a shower's pieces bursting on armor, rock or anything else solid that throws sparks (the rest go to dust unseen, so a swarm's worth does not fill the screen). */
export const SHOWER_SPARKS = 0.25;
/** How far a well bends a comet's route off its course over the swarm's length, at most (units, 300 m: the black hole's pull, see Comets in the README): what may stand in its way is looked for this much wider. */
export const SHOWER_BEND = 6000;
/** A bot this close to a comet's route (units, 500 m beyond the swarm's width) as the head nears or the swarm passes flies away from it, sideways. */
export const COMET_DANGER = 10000;
/**
 * In a comet's tail (see CometPlay.tail), deepest on its axis at the head: bursts of dust
 * patter on the hull about TAIL_PATTER times a second, the link crackles about TAIL_STATIC
 * times a second, with a glitch of TAIL_GLITCH strength (a slight one: a hit is 0.4 and more).
 */
export const TAIL_PATTER = 25;
export const TAIL_STATIC = 1.5;
export const TAIL_GLITCH = 0.15;
/** A comet's head rumbles on the hull within RUMBLE_REACH of it (units, 1.5 km), up to RUMBLE_RATE times a second right at it; a shower's knot strikes as hard as can be heard at GRIT_LOUDEST laser hits' worth. */
export const RUMBLE_REACH = 30000;
export const RUMBLE_RATE = 6;
export const GRIT_LOUDEST = 6;

const cometHead = new THREE.Vector3();
const cometVelocity = new THREE.Vector3();
const cometOffset = new THREE.Vector3();
const cometPiece = new THREE.Vector3();
const cometCover = new THREE.Vector3();
const cometRelative = new THREE.Vector3();
const cometAway = new THREE.Vector3();
const cometCourse = new THREE.Vector3();
const showerOffset = new THREE.Vector3();
const showerWay = new THREE.Vector3();
const showerRay: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };
/** Where the comet's head lies from the own ship, for the alarm's arrow, and the way its shards fly. */
const towardsHead = new THREE.Vector3();
const shardWay = new THREE.Vector3();

/** The round as its comets read it each time: the round replaces its field, venue, school, flags and battleship. */
export interface CometWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly online: Pick<Online, 'isLead'> | null;
  /** The room's seed, or the solo round's. */
  readonly seed: number;
  readonly roundId: number;
  readonly venue: ArenaProfile;
  readonly school: Pick<FlightSchool, 'eachRing'> | null;
  /** The round is over a world fought over (see Spawner.overWorld): no comet comes. */
  readonly overWorld: boolean;
  readonly spectating: boolean;
  readonly field: AsteroidField;
  readonly rings: readonly Ring[];
  readonly wrecks: Pick<Wrecks, 'list'>;
  readonly flags: Pick<Flags, 'cores' | 'runDown'> | null;
  readonly solids: Pick<RoundSolids, 'showerBursts'>;
  readonly fleet: Fleet | null;
  readonly alarms: Pick<Alarms, 'raise'>;
  readonly destroyed: Destroyed;
}

/** What only the game does and shows of a comet: the announcer, the comet in the scene, the tail felt, the sounds on the hull, the link's glitch, the rock it bursts, the battleship it sinks, a shower's knot's hit. */
export interface CometCues {
  /** The announcer calls one of the lines. */
  announce(lines: readonly string[]): void;
  /** The comet as the scene shows it at field time `clock` (see CometView). */
  show(shower: Shower | null, clock: number): void;
  /** How deep `point` lies in a comet's tail (0: outside; see CometView.feel); null: nobody feels it. */
  feel(point: THREE.Vector3 | null): number;
  /** The head's coma drumming on the hull, its tail's dust pattering, a knot's grit cracking through the plates (see Sound). */
  drum(strength: number): void;
  patter(strength: number): void;
  grit(strength: number): void;
  /** The link to the clone crackles (see Glitch.trigger). */
  glitch(strength: number, seconds: number): void;
  /** A rock the head runs down bursts (see Arsenal.burstRock). */
  burstRock(rock: Asteroid): void;
  /** What the comet's ram sets off on the battleship (see FleetPlay.events). */
  fleetEvents(events: FleetEvent[]): void;
  /** An explosion's debris on the own hull (see Combat.hearDebris). */
  hearDebris(position: THREE.Vector3, size: number): void;
  /** The own pilot sees a big blast (see Arsenal.witnessBlast). */
  witnessBlast(position: THREE.Vector3, reach: number, rate: number): void;
  /** A knot of the shower strikes a ship this browser runs, `weight` laser hits from `from` along `direction` (see Combat.applyLaserHit). */
  laserHit(ship: Ship, from: THREE.Vector3, direction: THREE.Vector3, weight: number): void;
}

/**
 * The comets of a round as it plays them: which come, the warning, the shower and its head
 * running down rock and bursting on what is solid, meeting the battleship, the tail felt, what
 * strikes a ship, what a bot flees and the alarm.
 */
export class CometPlay {
  /** The comets of the round (see roundComets), and of which room, round, arena and venue they are. */
  private list: Comet[] = [];
  private key = '';
  /** The comet the flight computer has warned of while it comes. */
  private called: Comet | null = null;
  /** The comet whose tail the own clone has been told is harmless, and whether it is in a tail now. */
  private tailCalled: Comet | null = null;
  private inTail = false;
  /** The shower of the comet that flies now. */
  private flying: Shower | null = null;
  /** The pieces of the shower that already struck each ship: one strikes a ship once. */
  private readonly struck = new Map<Ship, Uint8Array>();
  /** The field's pieces near the comet's swarm this step (see meetSolids). */
  private readonly showerRocks: Asteroid[] = [];
  /** How far beyond the swarm a solid is looked for this step, and whether any ring, wreck or core lies near it (see meetSolids): else none is looked at. */
  private showerMargin = 0;
  private readonly showerNear: Record<'ring' | 'wreck' | 'core', boolean> = { ring: false, wreck: false, core: false };

  constructor(
    private readonly world: CometWorld,
    private readonly sparks: Sparks,
    private readonly cabin: Pick<Cabin, 'say' | 'flash' | 'beep' | 'linkHit'>,
    private readonly cues: CometCues,
    /** The dice of what is only shown and heard (sparks, the hull's sounds, the link's crackle). */
    private readonly dice: () => number = Math.random,
  ) {}

  /** The comets of the round. */
  get comets(): readonly Comet[] {
    return this.list;
  }

  /** The shower of the comet that flies now, or null. */
  get shower(): Shower | null {
    return this.flying;
  }

  /** The round ends: the comet called belongs to it, the next venue's field time starts over. */
  endRound() {
    this.called = null;
    this.tailCalled = null;
    this.flying = null;
    this.cues.show(null, 0);
  }

  /** A ship gone from the round: what of the shower struck it goes with it. */
  forget(ship: Ship) {
    this.struck.delete(ship);
  }

  /**
   * The comet of the round (see comet.ts): its route, the warning before it comes, its shower
   * shown at the field time and its head running down the rock in its way. The flight school and
   * a world fought over see none (see roundComets), so nothing there warns of one either.
   */
  play(dt: number, me: Ship) {
    const world = this.world;
    const clock = world.field.clock;
    const seed = world.seed;
    const key = `${seed}.${world.roundId}.${world.venue.id}.${!!world.school}`;
    if (key !== this.key) {
      this.key = key;
      this.list = roundComets(seed, world.roundId, world.field.well, !!world.school || world.overWorld || RACE_WORLDS.includes(world.venue));
    }
    const comet = cometAt(this.list, clock);
    // the alarm follows only the comet that comes now
    if (!comet) this.called = null;
    // the warning, once, as the head nears the arena's edge
    if (comet && comet !== this.called && clock >= comet.edge - COMET_WARNING && clock < comet.at) {
      this.called = comet;
      this.cabin.say(COMPUTER.comet, 'urgent');
      this.cues.announce(ANNOUNCER_COMET);
      this.cabin.flash(world.time, t('Comet inbound · take cover behind a rock, or turn your nose into its shower'), 5);
      this.cabin.beep(980, 0.3, 0.2);
    }
    const flying = comet && clock >= cometStart(comet) && clock <= cometEnd(comet) ? comet : null;
    if (this.flying?.comet !== flying) {
      this.flying = flying ? new Shower(flying) : null;
      this.struck.clear();
    }
    this.cues.show(this.flying, clock);
    this.tail(me, dt);
    if (!flying) return;
    const whole = flying.broken === Infinity;
    runDown(flying, world.field, clock, this.burstRock, this.shove);
    if (whole && flying.broken !== Infinity) this.headBroke(flying);
    // a core adrift in the head's way is lost to it (the lead browser decides, as for every core)
    if (world.flags && clock < headEnd(flying) && (!world.online || world.online.isLead)) world.flags.runDown(headAt(flying, clock, cometHead), HEAD_RADIUS);
    if (this.flying) this.meetSolids(flying, this.flying, clock, dt);
    const fleet = world.fleet;
    if (fleet) this.meetFleet(flying, fleet, clock, dt);
  }

  /** A rock the head runs down bursts (see runDown). */
  private readonly burstRock = (rock: Asteroid) => this.cues.burstRock(rock);

  /** Sparks where a piece of the shower bursts, on SHOWER_SPARKS of them. */
  private readonly burst = (point: THREE.Vector3) => {
    if (this.dice() < SHOWER_SPARKS) this.sparks.sparks(point, SCRAPE_COLOR, PIECE_RADIUS * 4);
  };

  /**
   * The shower bursts on what stands in its way (see meetSolids): the field's pieces near the
   * swarm (swept along each piece's way since the last step, so none slips through a thin piece
   * of junk), the rings, wreckage and the sponsor cores, sparks flying as on the battleship's
   * armor. Each browser sees it for the ships it runs; rock is cover from the swarm.
   */
  private meetSolids(comet: Comet, shower: Shower, clock: number, dt: number) {
    const world = this.world;
    const rocks = this.showerRocks;
    rocks.length = 0;
    headAt(comet, clock, cometHead);
    courseAt(comet, clock, cometCourse);
    // the swarm trails the head along its course; a well bends the route by a few hundred meters
    const margin = COMET_SPEED * dt * 2 + SHOWER_BEND;
    for (const rock of world.field.asteroids.values()) {
      showerOffset.subVectors(rock.object.position, cometHead);
      const along = showerOffset.dot(cometCourse);
      if (along > rock.radius + margin || along < -(SHOWER_LENGTH + rock.radius + margin)) continue;
      if (showerOffset.addScaledVector(cometCourse, -along).length() > SHOWER_WIDE + PIECE_RADIUS + rock.radius + margin) continue;
      rocks.push(rock);
    }
    // the solids a piece is held against besides the field's: only those near the swarm are looked at, for each of its 2,000 knots
    this.showerMargin = margin;
    const near = this.showerNear;
    near.ring = near.wreck = near.core = false;
    for (const ring of world.rings) if (this.nearShower(ring.center, ringReach(ring.radius))) near.ring = true;
    world.school?.eachRing(this.markRingNear);
    for (const wreck of world.wrecks.list) if (this.nearShower(wreck.mesh.position, wreck.radius + PIECE_RADIUS)) near.wreck = true;
    if (world.flags) for (const core of world.flags.cores) if (this.nearShower(core.position, CORE_REACH + PIECE_RADIUS)) near.core = true;
    meetSolids(shower, clock, dt, this.showerHit, this.burst);
    // the blocks of a head a nova broke burst on what they meet, as the head would
    if (!comet.burst) return;
    for (let i = 0; i < BLOCKS; i++) {
      if (!shower.blockAt(i, clock, cometPiece) || !shower.blockAt(i, clock - dt, cometCover)) continue;
      if (!this.showerHit(cometCover, cometPiece, cometOffset)) continue;
      shower.blockStop(i);
      this.sparks.explosion(cometOffset, BLOCK_RADIUS * 3, STILL);
      this.cues.hearDebris(cometOffset, BLOCK_RADIUS * 6);
    }
  }

  /** Whether something of `reach` around `center` may touch the swarm this step (the swarm as meetSolids lays it out). */
  private nearShower(center: THREE.Vector3, reach: number): boolean {
    showerOffset.subVectors(center, cometHead);
    const along = showerOffset.dot(cometCourse);
    if (along > reach + this.showerMargin || along < -(SHOWER_LENGTH + reach + this.showerMargin)) return false;
    return showerOffset.addScaledVector(cometCourse, -along).length() <= SHOWER_WIDE + PIECE_RADIUS + reach + this.showerMargin;
  }

  private readonly markRingNear = (center: THREE.Vector3, _facing: THREE.Vector3, radius: number) => {
    if (this.nearShower(center, ringReach(radius))) this.showerNear.ring = true;
  };

  /** Whether a piece of the shower meets something solid on its way from `from` to `to`, and where (into `at`). */
  private readonly showerHit = (from: THREE.Vector3, to: THREE.Vector3, at: THREE.Vector3): boolean => {
    const field = this.world.field;
    const way = from.distanceTo(to);
    showerWay.subVectors(to, from).divideScalar(Math.max(way, 1e-6));
    for (const rock of this.showerRocks) {
      // the point of its way nearest the rock's center, against the rock's reach
      const along = THREE.MathUtils.clamp(showerOffset.subVectors(rock.object.position, from).dot(showerWay), 0, way);
      if (showerOffset.addScaledVector(showerWay, -along).length() > rock.radius + PIECE_RADIUS) continue;
      const hit = way > 1 ? field.raycast(from, showerWay, way, false, showerRay) : null;
      if (hit) {
        at.copy(from).addScaledVector(showerWay, hit.distance);
        return true;
      }
      if (field.overlap(to, PIECE_RADIUS)) {
        at.copy(to);
        return true;
      }
      break;
    }
    return this.world.solids.showerBursts(to, PIECE_RADIUS, at, undefined, this.showerNear);
  };

  /**
   * A comet meets the President's battleship: its head breaks up on the hull (see Comet.broken)
   * where the lead browser's battleship meets it (a solo round's own), as the lead says, and the
   * battleship that did not get out of its way goes down (the lead browser decides); each piece
   * of its shower bursts where it meets the hull, so the hull is cover from it.
   */
  private meetFleet(comet: Comet, fleet: Fleet, clock: number, dt: number) {
    const world = this.world;
    const whole = comet.broken === Infinity;
    const told = fleet.rammedAt;
    if (told !== null && told >= cometStart(comet) && told <= cometEnd(comet)) comet.broken = told;
    // only the lead's battleship ends the head: each browser glides its own a little apart
    if (meetObstacle(comet, this.flying, fleet, clock, dt, this.burst, !world.online || world.online.isLead)) {
      fleet.rammedAt = clock;
      if (fleet.present(clock)) {
        this.cabin.flash(world.time, t('The comet rams the battleship'), 3);
        this.cues.fleetEvents(fleet.sink());
      }
    }
    if (whole && comet.broken !== Infinity) this.headBroke(comet);
  }

  /** A comet's head broke up on the battleship: a flash and its shards where it struck. */
  headBroke(comet: Comet) {
    const at = comet.broken;
    headAt(comet, at, cometHead);
    this.sparks.explosion(cometHead, HEAD_RADIUS * 3, STILL);
    this.sparks.debris(cometHead, shardWay.copy(courseAt(comet, at, cometCourse)).negate(), HEAD_RADIUS * 2);
    this.cues.hearDebris(cometHead, HEAD_RADIUS * 4);
    this.cues.witnessBlast(cometHead, HEAD_RADIUS * 30, 1);
  }

  /**
   * The own clone in a comet's tail (see CometView.feel): harmless dust and gas, felt all the
   * same. The dust patters on the hull, the link crackles now and then, the dust streaks past;
   * the first time in a comet's tail the flight computer says it is harmless, so the Host keeps
   * fearing the shower and not the tail.
   */
  private tail(me: Ship, dt: number) {
    const world = this.world;
    const depth = this.cues.feel(me.alive && !world.spectating ? me.flight.position : null);
    const inside = depth > 0;
    if (inside && !this.inTail) {
      this.cabin.linkHit(TAIL_GLITCH, 0.25);
      const comet = this.flying?.comet ?? null;
      if (comet !== this.tailCalled) {
        this.tailCalled = comet;
        this.cabin.flash(world.time, t('Comet tail · only dust and gas, harmless'), 3);
      }
    }
    this.inTail = inside;
    // the head passing close: its coma's dust drums on the hull
    const comet = this.flying?.comet;
    if (comet && me.alive && world.field.clock <= headEnd(comet)) {
      const near = 1 - headAt(comet, world.field.clock, cometHead).distanceTo(me.flight.position) / RUMBLE_REACH;
      if (near > 0 && this.dice() < dt * RUMBLE_RATE * near) this.cues.drum(near);
    }
    if (!inside) return;
    if (this.dice() < dt * TAIL_PATTER * depth) this.cues.patter(depth);
    if (this.dice() < dt * TAIL_STATIC * depth) this.cues.glitch(TAIL_GLITCH * (0.5 + this.dice() * 0.5), 0.05 + this.dice() * 0.1);
  }

  /** The comet's head strikes a piece of the wreck's hull and shoves it: a flash, sparks and debris where it struck, heard as far as debris is. */
  private readonly shove = (piece: Asteroid, point: THREE.Vector3) => {
    this.sparks.explosion(point, HEAD_RADIUS * 1.5, piece.velocity);
    this.sparks.sparks(point, SCRAPE_COLOR, HEAD_RADIUS);
    this.sparks.debris(point, shardWay.subVectors(point, piece.object.position).normalize(), HEAD_RADIUS);
    this.cues.hearDebris(point, HEAD_RADIUS * 2);
    this.cues.witnessBlast(point, HEAD_RADIUS * 20, 0.6);
  };

  /**
   * The comet meets a ship this browser runs: its head runs it down, whatever protects it, and
   * each piece of its shower that comes within reach strikes it once, as a laser would, from
   * where it comes; rock just upstream of the ship takes the piece instead.
   */
  strike(ship: Ship, now: number) {
    const world = this.world;
    const shower = this.flying;
    if (!shower || !ship.alive) return;
    const comet = shower.comet;
    const clock = world.field.clock;
    const position = ship.flight.position;
    if (clock < headEnd(comet) && position.distanceTo(headAt(comet, clock, cometHead)) < HEAD_RADIUS + ship.radius) {
      ship.protectedUntil = Math.min(ship.protectedUntil, now);
      if (ship.structural(Infinity, now) === 'destroyed') world.destroyed(ship, null, 'comet');
      return;
    }
    // the blocks of a head a nova broke run a ship down as the head would
    if (comet.burst) {
      for (let i = 0; i < BLOCKS; i++) {
        if (!shower.blockAt(i, clock, cometPiece) || cometPiece.distanceTo(position) >= BLOCK_RADIUS + ship.radius) continue;
        ship.protectedUntil = Math.min(ship.protectedUntil, now);
        if (ship.structural(Infinity, now) === 'destroyed') world.destroyed(ship, null, 'comet');
        return;
      }
    }
    // beside the swarm, ahead of it or behind it: nothing to strike
    const when = routeNearest(comet, position, clock - SHOWER_LENGTH / COMET_SPEED, clock, cometOffset);
    if (cometOffset.distanceTo(position) > SHOWER_WIDE + PIECE_RADIUS + ship.radius) return;
    let struck = this.struck.get(ship);
    if (!struck) this.struck.set(ship, (struck = new Uint8Array(SHOWER_PIECES)));
    // the pieces come along the route, as fast as the head flew there
    courseAt(comet, when, cometCourse);
    cometVelocity.subVectors(headAt(comet, when + 0.5, cometPiece), headAt(comet, when - 0.5, cometCover));
    const near = (ship.radius + PIECE_RADIUS) * (ship.radius + PIECE_RADIUS);
    for (let i = 0; i < SHOWER_PIECES; i++) {
      if (struck[i] || shower.gone(i, clock) || shower.pieceAt(i, clock, cometPiece).distanceToSquared(position) > near) continue;
      struck[i] = 1;
      // only rock gives cover, haze does not
      if (!world.field.lineOfSight(cometCover.copy(position).addScaledVector(cometCourse, -SHOWER_COVER), position, Infinity)) continue;
      cometRelative.subVectors(cometVelocity, ship.flight.velocity);
      const weight = knotWeight(cometRelative.length());
      cometRelative.normalize();
      // the grit sprays off the hull where it strikes
      this.sparks.sparks(cometCover.copy(cometPiece).lerp(position, 0.6), SCRAPE_COLOR, PIECE_RADIUS * 2);
      // and cracks through the plates, heard in the own cockpit
      if (ship === world.me) this.cues.grit(Math.min(1, weight / GRIT_LOUDEST));
      this.cues.laserHit(ship, cometPiece, cometRelative, weight);
      if (!ship.alive) return;
    }
  }

  /**
   * For a ship close to a comet's route as its head nears (`heed` seconds ahead at most) or its
   * shower passes: the point of the route nearest it, to fly away from; else null. A bot heeds
   * the head the more briefly the more daring it is (COMET_WARNING at daring 0, none at 1): a
   * daring one fights on until the swarm is upon it, and may be caught in it.
   */
  danger(ship: Ship, heed = COMET_WARNING): THREE.Vector3 | null {
    const comet = this.flying?.comet ?? null;
    if (!comet) return null;
    const clock = this.world.field.clock;
    routeNearest(comet, ship.flight.position, clock - (SHOWER_LENGTH + COMET_DANGER) / COMET_SPEED, clock + heed, cometAway);
    return cometAway.distanceTo(ship.flight.position) > SHOWER_WIDE + COMET_DANGER ? null : cometAway;
  }

  /** The comet as an alarm towards its head: WARNING from the flight computer's call until the head passes, counting down to the arena's edge; CRITICAL while the own pilot is in its way. */
  alarm(me: Ship) {
    const comet = this.called;
    const clock = this.world.field.clock;
    if (!comet || !me.alive || clock > cometEnd(comet)) return;
    const direction = towardsHead.subVectors(headAt(comet, Math.min(clock, headEnd(comet)), cometHead), me.flight.position);
    if (this.flying?.comet === comet && this.danger(me)) this.world.alarms.raise({ id: 'comet', level: 'critical', text: t('COMET SHOWER · NOSE INTO IT OR TAKE COVER'), direction });
    else if (clock < comet.at) this.world.alarms.raise({ id: 'comet', level: 'warning', text: t('COMET INBOUND'), direction, seconds: clock < comet.edge ? comet.edge - clock : null });
  }
}
