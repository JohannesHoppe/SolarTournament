import * as THREE from 'three';
import { angleTo } from '../detthree';
import { devlog } from '../devlog';
import { t } from '../i18n/i18n';
import { COMPUTER } from '../music/lines';
import type { Online } from '../net/online';
import { shoveSpin } from '../ship/blow';
import { METERS_PER_UNIT } from '../ship/flight';
import { bounceOff, bump, feltBlow, impactDamage, meetPairs, ram, ramImpulse, RAM_SAFE, SAFE_IMPACT, strikeJunk } from '../ship/impact';
import type { Ship } from '../ship/ship';
import { blowSpin, blowState, KNOCKED, type Asteroid, type RayHit } from '../world/asteroids';
import { glide, groundBlow } from '../world/hover';
import { onCore } from '../world/junk';
import type { ScrapeMarks } from '../world/traces';
import { WRECK_CRUMPLE, type Wrecks } from '../world/wrecks';
import { SHOVE_SPEED } from './deaths';
import type { Fleet } from './fleet';
import type { Cabin, Destroyed, Sparks } from './ports';
import type { RoundSolids, SolidsWorld } from './roundsolids';

/**
 * Where a round's ships meet what they cannot pass through, read each time: the round replaces its
 * field's pieces, its battleship, school, course, rings and ship list, so nothing is kept.
 */
export interface ContactWorld extends Pick<SolidsWorld, 'field' | 'school' | 'rings' | 'course'> {
  readonly wrecks: Pick<Wrecks, 'overlap' | 'remove'>;
  readonly fleet: Fleet | null;
  /** The own ship: its scrapes and glides are what the HUD and the hull's sound feel (see lastScrape). */
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  readonly scrapes: Pick<ScrapeMarks, 'add'>;
  /** The rings' housings (see RoundSolids.touchesRing) and the race's gate struck last. */
  readonly solids: Pick<RoundSolids, 'touchesRing' | 'gateStruck'>;
  readonly online: Pick<Online, 'sendStrike' | 'sendWreck'> | null;
  readonly roundId: number;
  readonly destroyed: Destroyed;
}

/** A hull gliding over a world's ground faster than this (units/s, 20 m/s) throws sparks, about GLIDE_SPARK_RATE bursts a second (see glideOver). */
export const GLIDE_SPARKS = 400;
const GLIDE_SPARK_RATE = 6;
/** The sparks of a hull scraping on rock, ground, junk, another hull or wreckage. */
export const SCRAPE_COLOR = new THREE.Color(1, 0.7, 0.3);
/** The velocity of what does not move: a ring of the tournament holds its place. */
export const STILL = new THREE.Vector3();
/** A ship another browser runs is seen touching the ground within this much (units, 50 cm) more than its radius: its place comes eased in from the network, never pushed out of the ground as the ships run here are (see scrapeRemote). */
const REMOTE_TOUCH = 10;
/** Two ships that met have parted once this far (units, 2 m) stands between their hulls; and a blow has reached every browser after this long (s), so what still presses then is a new one. */
const PARTED = 40;
const BLOW_SETTLES = 0.5;
/** The most a ship's strike sets a piece of junk tumbling (rad/s on top of its spin): a slow, visible turn, as a comet's shower or the battleship's ram leaves it. */
const JUNK_TUMBLE = 0.6;

const scratch = new THREE.Vector3();
/** The outward normal of the surface a ship touches this frame. */
const normal = new THREE.Vector3();
const relative = new THREE.Vector3();
const surface = new THREE.Vector3();
const sweep = new THREE.Vector3();
const sweepHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };
/** Where a ship's path this frame first met a piece (see collide). */
const sweepAt = new THREE.Vector3();
/** The ground's normal under a ship another browser runs (see scrapeRemote). */
const remoteGround = new THREE.Vector3();
/** A ship striking a piece of junk (see meetJunk): where it stands out of it, the point struck (in the world and in the piece's frame), the piece's velocity there before, the closing velocity, the piece as a body, its center's velocity after, the arm of the blow and the spin it leaves. */
const junkAt = new THREE.Vector3();
const junkPoint = new THREE.Vector3();
const junkLocal = new THREE.Vector3();
const junkBefore = new THREE.Vector3();
const junkRelative = new THREE.Vector3();
const junkBody = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), mass: 1 };
const junkCenter = new THREE.Vector3();
const junkArm = new THREE.Vector3();
const junkSpin = new THREE.Vector3();
/** Two ships in contact: the way from the first to the second, and where they touch. */
const ramApart = new THREE.Vector3();
const ramPoint = new THREE.Vector3();
/** A piece of wreckage as a body for a bump with a ship (see hitWreckage). */
const wreckBody = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), mass: 1 };

/**
 * The ships this browser runs against what they cannot pass through: the well, rock and ice,
 * junk, a world's ground, the battleship's hull, the rings' housings, a moored hull, wreckage and
 * each other. What the pilot sees and feels of it goes out through the ports (see game/ports).
 */
export class ShipContacts {
  /** When the own ship last touched rock, junk, the ground, a hull or a ring (game time, s; see CameraRig.feltNear). */
  lastScrape = -Infinity;
  /** When the own hull last glided on a world's ground (see glideOver, CameraRig.feltNear). */
  lastGlide = -Infinity;

  /** The piece of junk each ship is punching through now (see meetJunk): its plug is torn out once as the hull enters, not again every frame inside. */
  private readonly piercing = new Map<Ship, Asteroid>();

  constructor(
    private readonly world: ContactWorld,
    private readonly sparks: Sparks,
    private readonly cabin: Cabin,
    /** The dice of what is only shown (a glide's sparks): a world nobody watches passes its own, so the seeded dice of its pilots' hands go untouched. */
    private readonly looks: () => number = Math.random,
  ) {}

  /** What the contacts keep of a ship goes with it. */
  forget(ship: Ship) {
    this.piercing.delete(ship);
  }

  /** Where a ship struck the gate it touched last, for the log: the gate, how far off its axis and its plane (m), and the angle of its flight to the axis (°). */
  private gateNote(ship: Ship): string {
    const course = this.world.course;
    if (!course || this.world.solids.gateStruck < 0) return '';
    // a ring of the course on any way (see Course.allRings)
    const i = this.world.solids.gateStruck;
    const ring = this.world.rings[i];
    const offset = scratch.subVectors(ship.flight.position, ring.center);
    const along = offset.dot(ring.facing);
    const out = Math.sqrt(Math.max(0, offset.lengthSq() - along * along));
    const angle = THREE.MathUtils.radToDeg(angleTo(ship.flight.velocity, ring.facing));
    return `gate ${i} out ${Math.round(out * METERS_PER_UNIT)} m along ${Math.round(along * METERS_PER_UNIT)} m at ${Math.round(angle)}° next ${ship.gates % course.points.length}`;
  }

  /** Ship vs asteroid: the ship bounces off; fast impacts wreck the hull. */
  collide(ship: Ship, dt: number, now: number) {
    const flight = ship.flight;
    // the depths of a planet's air crush a ship, a black hole swallows it; no protection holds
    if (this.world.field.insideWell(flight.position, ship.radius)) {
      ship.protectedUntil = Math.min(ship.protectedUntil, now);
      if (ship.structural(Infinity, now) === 'destroyed') this.world.destroyed(ship, null, 'well');
      return;
    }
    // a ship that moved farther than its radius this frame may have passed through a thin
    // rock: the path is checked, and the ship stops where it first touched
    const moved = flight.position.distanceTo(ship.previous);
    if (moved > ship.radius) {
      sweep.subVectors(flight.position, ship.previous).divideScalar(moved);
      const hit = this.world.field.raycast(ship.previous, sweep, moved, false, sweepHit);
      const at = hit && sweepAt.copy(ship.previous).addScaledVector(sweep, hit.distance);
      // a sheet of junk the hull punches through stops nothing: it tears the plug out where it passed (see meetJunk)
      if (hit && hit.asteroid?.junk && !this.junkCore(hit.asteroid, at!)) this.meetJunk(ship, hit.asteroid, now, at);
      else if (hit) flight.position.copy(ship.previous).addScaledVector(sweep, Math.max(0, hit.distance - 1));
    }
    const asteroid = this.world.field.overlap(flight.position, ship.radius);
    if (asteroid !== this.piercing.get(ship)) this.piercing.delete(ship);
    if (asteroid?.junk) this.meetJunk(ship, asteroid, now);
    else if (asteroid && this.world.field.resolve(asteroid, flight.position, ship.radius, normal)) {
      // a world's ground: the hover field cushions the hull, which glides over it (see world/hover)
      if (asteroid.ground) return this.glideOver(ship, dt, now);
      // the rock's surface moves with its drift and its spin; the tip of a long rock sweeps fast
      this.world.field.surfaceVelocity(asteroid, scratch.copy(flight.position).addScaledVector(normal, -ship.radius), surface);
      this.bounce(ship, surface, now, 'rock');
    } else if (this.world.fleet?.resolve(flight.position, ship.radius, this.world.field.clock, normal)) this.bounce(ship, this.world.fleet.velocity, now, 'hull');
    else if (this.world.solids.touchesRing(flight.position, ship.radius, normal)) this.bounce(ship, STILL, now, 'gate');
    // a hull a drill moored (Patience in the campaign): a hull as the battleship's is
    else if (this.world.school?.touchesHull(flight.position, ship.radius, normal)) this.bounce(ship, STILL, now, 'hull');
  }

  /** Whether a point on a piece of junk (in the world) lies on its core, which a hull strikes, rather than a sheet it punches through (see world/junk). */
  private junkCore(piece: Asteroid, at: THREE.Vector3): boolean {
    return onCore(piece.junk!.build, junkLocal.copy(at).applyMatrix4(piece.inverse));
  }

  /**
   * A ship meets a piece of the Satellite Junkyard's junk (README, "The Satellite Junkyard"),
   * this browser deciding for the ships it runs and telling the others the piece's motion since
   * (message `fj`). On a sheet (a wing's panels, a fairing's shell, a stage's tank) the hull
   * punches through: the plug it tears out takes the hull's speed, the ship losing its share and
   * flying on, the piece taking the plug's momentum and a tumble from where it was struck, once
   * as the hull enters. On a core (a satellite's bus, a stage's thrust frame, a stack) the two
   * bump as bodies of their masses: the ship bounces and takes the blow its own share of the
   * closing speed deals (a light satellite knocked away hurts little, a stack as rock does), and
   * the piece flies off with its share.
   */
  private meetJunk(ship: Ship, piece: Asteroid, now: number, swept: THREE.Vector3 | null = null) {
    const flight = ship.flight;
    // where its path this frame crossed a sheet (`swept`: a ship faster than its radius a frame
    // may pass a sheet between two frames), else where the hull touches the piece now
    if (swept) junkPoint.copy(swept);
    else {
      junkAt.copy(flight.position);
      if (!this.world.field.resolve(piece, junkAt, ship.radius, normal)) return;
      junkPoint.copy(junkAt).addScaledVector(normal, -ship.radius);
    }
    const before = this.world.field.surfaceVelocity(piece, junkPoint, junkBefore);
    junkBody.position.copy(junkPoint);
    junkBody.velocity.copy(before);
    junkBody.mass = this.world.field.bodyMass(piece);
    const closing = junkRelative.subVectors(flight.velocity, before).length();
    const core = this.junkCore(piece, junkPoint) && !swept;
    if (core) flight.position.copy(junkAt);
    const struck = strikeJunk(piece.junk!.build, junkLocal, ship.body, junkBody, normal, this.piercing.get(ship) === piece);
    if (!struck) return;
    if (!core) {
      // through a sheet, once as the hull enters: torn panels flying, a crunch through the hull
      this.piercing.set(ship, piece);
      this.sparks.sparks(junkPoint, SCRAPE_COLOR, 30 + closing * 0.03);
      if (ship.isLocal) this.cabin.play('explosion', { volume: Math.min(0.8, closing / 4000), rate: 2.6 });
    }
    const felt = struck.felt;
    // the piece's motion since: its center taking the change, a tumble from where it was struck
    const change = junkBefore.subVectors(junkBody.velocity, before);
    const center = piece.object.position;
    this.world.field.surfaceVelocity(piece, center, junkCenter).add(change);
    blowSpin(piece, junkArm.subVectors(junkPoint, center), change, JUNK_TUMBLE, junkSpin);
    const state = blowState(piece, this.world.field.clock, center, junkCenter, junkSpin, KNOCKED);
    this.world.field.move(state);
    this.world.online?.sendStrike(state, this.world.roundId, ship);
    ship.syncTransform();
    if (ship === this.world.me) this.lastScrape = now;
    if (core) this.bounceHurts(ship, felt, now, 'junk', normal);
    else if (struck.dent > 0) this.sheetDent(ship, struck.dent, closing, now);
  }

  /** A plug torn out of a sheet of junk dents the armor of the nose (see sheetDamage): a scrape at a wing, a solid hit at a tank's walls. */
  private sheetDent(ship: Ship, dent: number, closing: number, now: number) {
    const status = ship.structural(dent, now);
    if (ship.isLocal && status !== 'protected') {
      this.cabin.damaged();
      this.cabin.flash(now, t('Impact at {speed} m/s', { speed: Math.round(closing * METERS_PER_UNIT) }), 1.5);
      this.cabin.linkHit(Math.min(1, 0.2 + dent / 60), 0.4);
    }
    if (status === 'destroyed') this.world.destroyed(ship, null, 'rock', 'junk', closing);
  }

  /**
   * A ship touched a world's ground (the outward `normal` of this frame): it glides over it, never
   * bounced (see world/hover, glide); what the hover field left of its speed into the ground hurts
   * as an impact on rock does, so a graze glides unharmed and a dive at speed crashes; fast along
   * it, the hull's underside throws sparks and grinds through the hull.
   */
  private glideOver(ship: Ship, dt: number, now: number) {
    const into = groundBlow(glide(ship.flight.velocity, normal, dt), this.world.field.fall);
    if (ship === this.world.me) this.lastScrape = this.lastGlide = now;
    this.world.scrapes.add(ship, scratch.copy(ship.flight.position).addScaledVector(normal, -ship.radius), normal, now, this.world.field.drawnGround(scratch));
    if (into >= SAFE_IMPACT * 0.4) {
      ship.syncTransform();
      this.bounceHurts(ship, into, now, 'ground', normal);
      if (!ship.alive) return;
    }
    ship.syncTransform();
    const speed = ship.flight.velocity.length();
    if (speed < GLIDE_SPARKS || this.looks() > dt * GLIDE_SPARK_RATE) return;
    this.sparks.sparks(scratch.copy(ship.flight.position).addScaledVector(normal, -ship.radius), SCRAPE_COLOR, 10 + speed * 0.01);
    if (ship.isLocal) this.cabin.play('explosion', { volume: Math.min(0.5, speed / 4000), rate: 2.2 });
  }

  /** A ship another browser runs leaves its scrape marks here too, from where it is seen: wherever its hull touches a world's ground (looks only, nothing is sent for them). */
  scrapeRemote(ship: Ship, now: number) {
    const height = this.world.field.groundBelow(ship.flight.position, remoteGround);
    if (height === null || height > ship.radius + REMOTE_TOUCH) return;
    this.world.scrapes.add(ship, scratch.copy(ship.flight.position).addScaledVector(remoteGround, -height), remoteGround, now, this.world.field.drawnGround(scratch));
  }

  /** A ship touched a surface (`what`: a rock, a battleship's hull, a gate) moving at `moving`, with the outward `normal` of this frame: it bounces off, scrapes, and an impact hurts. */
  private bounce(ship: Ship, moving: THREE.Vector3, now: number, what: 'rock' | 'hull' | 'gate') {
    const approach = bounceOff(ship.flight.velocity, moving, normal);
    if (approach <= 0) return;
    if (ship === this.world.me) this.lastScrape = now;
    ship.syncTransform();
    this.bounceHurts(ship, approach, now, what, normal);
  }

  /** What a blow `approach` hard (units/s; against a body that gives way, the ship's own share of it) does to a ship struck on `what`, with the outward `normal` of the surface struck: sparks, a crash through the hull, and the impact's damage. */
  bounceHurts(ship: Ship, approach: number, now: number, what: 'rock' | 'hull' | 'gate' | 'junk' | 'core' | 'ground', normal: THREE.Vector3) {
    if (approach < SAFE_IMPACT * 0.4) return;
    this.sparks.sparks(scratch.copy(ship.flight.position).addScaledVector(normal, -ship.radius), SCRAPE_COLOR, 40 + approach * 0.05);
    if (ship.isLocal) this.cabin.play('explosion', { volume: Math.min(1.4, approach / 800), rate: 1.9 });
    if (approach < SAFE_IMPACT) return;
    const status = ship.structural(impactDamage(approach), now);
    if (ship.isLocal && status !== 'protected') {
      this.cabin.damaged();
      this.cabin.flash(now, t('Impact at {speed} m/s', { speed: Math.round(approach * METERS_PER_UNIT) }), 1.5);
      this.cabin.say(COMPUTER.impact, 'urgent');
      this.cabin.linkHit(Math.min(1, 0.4 + (approach - SAFE_IMPACT) / 1000), 0.6);
    }
    if (status === 'destroyed') this.world.destroyed(ship, null, 'rock', what, approach, devlog && what === 'gate' ? this.gateNote(ship) : undefined);
  }

  /**
   * Ship vs ship: no hull passes through another. Two ships in contact (their hit spheres
   * overlapping) are pushed apart and bounce off each other as two bodies of equal mass; a
   * bump slower than RAM_SAFE only clunks, a faster one is a ram, and each ship takes damage
   * where it was struck (see Ship.rammed): the armored nose little, the drive from behind a
   * lot. Each browser decides for the ships it runs, from the closing speed both see alike, so
   * neither ship is hurt twice; a ship a ram destroys counts as killed by the other.
   */
  collideShips(now: number) {
    this.ramNow = now;
    this.partPairs(now);
    meetPairs(this.world.ships, this.meetShips);
  }

  /**
   * The meetings with ships of other browsers whose blow was dealt here, until they part: their
   * picture flies on as before until their own browser's word of the blow arrives, so the hulls
   * would close, and strike, again every frame.
   */
  private readonly struck: { a: Ship; b: Ship; at: number }[] = [];

  /** Whether the pair's blow was dealt already (see struck). */
  private dealt(a: Ship, b: Ship): boolean {
    for (const pair of this.struck) if (pair.a === a && pair.b === b) return true;
    return false;
  }

  /** Lets go of the pairs that parted, or whose blow has long arrived everywhere. */
  private partPairs(now: number) {
    for (let i = this.struck.length - 1; i >= 0; i--) {
      const { a, b, at } = this.struck[i];
      if (now - at > BLOW_SETTLES || now < at || a.flight.position.distanceTo(b.flight.position) > a.radius + b.radius + PARTED) this.struck.splice(i, 1);
    }
  }

  /** The field time of collideShips' pass, for meetShips (a method kept bound, no closure a frame). */
  private ramNow = 0;

  /** Two ships of collideShips' pass (see meetPairs) that may touch. */
  private readonly meetShips = (a: Ship, b: Ship) => {
    const now = this.ramNow;
    ramApart.subVectors(b.flight.position, a.flight.position);
    const distance = ramApart.length();
    const reach = a.radius + b.radius;
    if (distance >= reach) return;
    if (distance > 1e-6) ramApart.divideScalar(distance);
    else ramApart.set(0, 1, 0);
    const ownA = a.owner === null;
    const ownB = b.owner === null;
    // out of each other, each owner its own half
    const overlap = (reach - distance) / 2;
    if (ownA) a.flight.position.addScaledVector(ramApart, -overlap);
    if (ownB) b.flight.position.addScaledVector(ramApart, overlap);
    const apart = ownA && ownB;
    if (!apart && this.dealt(a, b)) return;
    const closing = ram(a.body, b.body, ramApart, ownA, ownB);
    if (closing <= 0) return;
    if (!apart) this.struck.push({ a, b, at: now });
    if (ownA) a.syncTransform();
    if (ownB) b.syncTransform();
    ramPoint.copy(a.flight.position).addScaledVector(ramApart, a.radius);
    if (a.isLocal || b.isLocal) this.cabin.play('explosion', { volume: Math.min(1.4, closing / 800), rate: closing < RAM_SAFE ? 2.4 : 1.6 });
    const hullA = a.hull;
    const hullB = b.hull;
    if (closing >= SHOVE_SPEED) {
      if (closing >= RAM_SAFE) this.sparks.sparks(ramPoint, SCRAPE_COLOR, 60 + closing * 0.08);
      // each struck from the other's side: b along the way from a, a along the way back
      if (ownB) this.shoved(b, a, ramApart, closing, now);
      if (ownA) this.shoved(a, b, ramApart.negate(), closing, now);
    }
    const outcome = closing < SHOVE_SPEED ? 'bump' : closing < RAM_SAFE ? 'shove' : 'ram';
    devlog?.add({ kind: 'contact', t: now, a: a.name, b: b.name, closing: closing * METERS_PER_UNIT, impulse: ramImpulse(closing) * METERS_PER_UNIT, outcome, hullA: hullA - a.hull, hullB: hullB - b.hull });
  };

  /**
   * A ship this browser runs was struck by `by`, shoved along `direction` at `closing` (units/s):
   * it remembers who (see KNOCKOUT_SECONDS), its hull spins away from the blow, and above
   * RAM_SAFE the blow hurts it where it landed.
   */
  private shoved(ship: Ship, by: Ship, direction: THREE.Vector3, closing: number, now: number) {
    ship.shovedBy = by;
    ship.shovedAt = now;
    devlog?.add({ kind: 'shove', t: now, by: by.name, ship: ship.name, closing: closing * METERS_PER_UNIT });
    // the blow turns the hull by where along it it lands (see ship/blow)
    shoveSpin(ship.flight.toLocalDirection(direction, relative), closing, ship.flight.angularVelocity);
    if (ship.isLocal) this.cabin.jolt(closing / 600);
    if (closing < RAM_SAFE) return;
    const { status } = ship.rammed(direction, closing, now);
    if (ship.isLocal && status !== 'protected') {
      this.cabin.damaged();
      this.cabin.flash(now, t('Rammed by {name} at {speed} m/s', { name: by.name, speed: Math.round(closing * METERS_PER_UNIT) }), 1.5);
      this.cabin.say(COMPUTER.impact, 'urgent');
      this.cabin.linkHit(Math.min(1, 0.4 + (closing - RAM_SAFE) / 1500), 0.6);
    }
    if (status === 'destroyed') this.world.destroyed(ship, by, 'ram');
  }

  /**
   * Ship vs debris: the two bump as bodies of their masses (see world/bodies), the hull takes the
   * blow its own share of the closing speed deals (see feltBlow: a plate of a few tonnes barely
   * scratches a 60 t hull, the 24 t hulk at speed wrecks it), and a plate struck at WRECK_CRUMPLE
   * or faster crumples and is gone on every browser.
   */
  hitWreckage(ship: Ship, now: number) {
    if (!ship.alive) return;
    const reach = ship.radius * 0.8;
    const wreck = this.world.wrecks.overlap(ship.flight.position, reach);
    if (!wreck) return;
    normal.subVectors(ship.flight.position, wreck.mesh.position);
    const distance = normal.length();
    if (distance > 1e-6) normal.divideScalar(distance);
    else normal.set(0, 1, 0);
    // out of the piece, the ship moved: the piece weighs a share of its mass at most
    ship.flight.position.addScaledVector(normal, Math.max(0, reach + wreck.radius - distance));
    wreckBody.position.copy(wreck.mesh.position);
    wreckBody.velocity.copy(wreck.velocity);
    wreckBody.mass = wreck.mass;
    const impact = bump(ship.body, wreckBody, normal);
    if (impact <= 0) return;
    wreck.velocity.copy(wreckBody.velocity);
    ship.syncTransform();
    this.sparks.sparks(scratch.copy(ship.flight.position).addScaledVector(normal, -ship.radius), SCRAPE_COLOR, 30 + impact * 0.05);
    if (!wreck.hulk && impact >= WRECK_CRUMPLE) {
      this.world.online?.sendWreck(wreck.id);
      this.world.wrecks.remove(wreck);
    }
    const felt = feltBlow(impact, ship.body.mass, wreck.mass);
    if (felt < SAFE_IMPACT) {
      if (ship.isLocal) this.cabin.play('explosion', { volume: Math.min(0.8, 0.2 + impact / 2000), rate: 2.4 });
      return;
    }
    const status = ship.structural(impactDamage(felt), now);
    if (ship.isLocal && status !== 'protected') {
      this.cabin.play('explosion', { volume: Math.min(1.4, 0.3 + impact / 1000), rate: 2.1 });
      this.cabin.damaged();
      this.cabin.flash(now, t('Debris impact'), 1.2);
      this.cabin.say(COMPUTER.debris);
      this.cabin.linkHit(0.5, 0.35);
    }
    if (status === 'destroyed') this.world.destroyed(ship, null, 'wreck', 'wreck', impact);
  }
}
