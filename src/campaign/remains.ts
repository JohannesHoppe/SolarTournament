import * as THREE from 'three';
import { msg, t } from '../i18n/i18n';
import { CAMPAIGN, RASK } from '../music/lines';
import { setFromAxisAngle } from '../detthree';
import { Randomizer, textSeed } from '../random';
import type { Reference } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import type { Cabin } from '../game/ports';
import { addDebt } from './bill';
import type { Campaign } from './campaign';
import { bodyAfter, KIT_NAMES, strip, survivors, type Kit } from './kit';
import { collectCard } from './prints';
import { coinText, rowsText } from './texts';

/**
 * The own clone's body after it died in a job of the campaign (docs/campaign/STORY.md, "The
 * reclamation drone"): nothing lies about in the system for long. The canopy bursts as the clone
 * dies (the hull itself goes home on a tug), and the body drifts on where it died, at the hull's
 * velocity and a push of BODY_THROW out of the cockpit, in the place's gravity, bouncing softly off
 * rock (BODY_BOUNCE). The HUD marks it ("Your last clone"). A while later BodyPress's reclamation
 * drone comes for it from the nearest printer (the place's printer, where the job's clones are
 * printed), latches on and tows it back to be rendered down into biomass.
 *
 * The Host wants only what the body still wears (see campaign/kit, survivors): flown within
 * LOOT_REACH of it, the velocities matched within LOOT_MATCH, LOOT_HOLD seconds strip it. The
 * stripped body stays for the drone. Most of the time the drone is launched DRONE_DELAY seconds
 * after the death, one time in DRONE_LATE_CHANCE DRONE_LATE seconds (the reclamation route busy),
 * all from the death's seed, so the race is one a Host who hurries wins; twice in the campaign it
 * is scripted to win whatever the Host does (see snatchDue): the first body that dies in its boots,
 * and the first after the Host has stripped SNATCH_AFTER bodies and grown sure of it. Then the drone
 * waits nearby and darts in once the Host comes within SNATCH_RANGE.
 *
 * The drone is taboo: a beam at it or a ram at it (it dodges: it is quick, and built like a safe,
 * because everyone shoots at them) costs DRONE_FINE on the debt (from the wallet once nobody takes
 * a cut), once a visit, and Rask is furious. It cannot be destroyed. Bots never loot, and the drone
 * ignores them: only the Host's own clone leaves a body here.
 */

/** A body's radius (units, 1 m), and the push it leaves the bursting cockpit with (units/s, 3 m/s). */
export const BODY_RADIUS = 20;
export const BODY_THROW = 60;
/** A body meeting rock keeps this share of the speed it met it at: it is soft and does not bounce much. */
export const BODY_BOUNCE = 0.1;
/** Stripping a body: within LOOT_REACH (units, 50 m), the velocities within LOOT_MATCH (units/s, 10 m/s), for LOOT_HOLD seconds. */
export const LOOT_REACH = 1000;
export const LOOT_MATCH = 200;
export const LOOT_HOLD = 2;
/** When the drone is launched after the death (s): from the seed, within DRONE_DELAY, one time in DRONE_LATE_CHANCE within DRONE_LATE. */
export const DRONE_DELAY: readonly [number, number] = [30, 50];
export const DRONE_LATE: readonly [number, number] = [100, 160];
export const DRONE_LATE_CHANCE = 0.25;
/** The drone flies at DRONE_SPEED (units/s, 250 m/s), braking at DRONE_DECEL (units/s², 10 g) to the body; within LATCH_REACH (units, 3 m) it latches on for LATCH_SECONDS. */
export const DRONE_SPEED = 5000;
export const DRONE_DECEL = 2000;
export const LATCH_REACH = 60;
export const LATCH_SECONDS = 1.5;
/** It tows the body home at up to TOW_SPEED (units/s, 150 m/s), gathering speed at TOW_ACCEL (units/s², 2 g), on TOW_LINE (units, 15 m) of cable; it is gone once home or TOW_SECONDS on. */
export const TOW_SPEED = 3000;
export const TOW_ACCEL = 400;
export const TOW_LINE = 300;
export const TOW_SECONDS = 40;
/** A scripted snatch: the drone waits SNATCH_FROM (units, 600 m) off the body, away from the Host, and darts in once the Host comes within SNATCH_RANGE (units, 400 m); the second comes once SNATCH_AFTER bodies were stripped. */
export const SNATCH_FROM = 12000;
export const SNATCH_RANGE = 8000;
export const SNATCH_AFTER = 3;
/** A beam passing within DRONE_HIT (units, 4 m) of the drone, or the hull flying at it within RAM_REACH (units, 20 m) and closing on it, both faster than RAM_SPEED (units/s, 10 m/s), costs DRONE_FINE (☉). */
export const DRONE_HIT = 80;
export const RAM_REACH = 400;
export const RAM_SPEED = 200;
export const DRONE_FINE = 1500;
/** The drone's ETA shows on the body's mark once it is launched; a body is never marked beyond MARK_RANGE (units, 8 km). */
export const MARK_RANGE = 160000;

/** The bottle left adrift bursts on rock it meets faster than this (units/s, 5 m/s): thick glass, but glass. */
export const BOTTLE_BREAKS = 100;

export type DronePhase = 'waiting' | 'coming' | 'latching' | 'towing' | 'gone';

/** The body and the drone that comes for it, as the screen draws them (see view/reclaim). */
export interface Body {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  /** What it still wears (see campaign/kit): stripped, nothing. */
  kit: Kit[];
  /** It died whole, so its printed suit or pressure suit is unbroken (see campaign/kit, bodyAfter). */
  readonly whole: boolean;
  /** It wears the pressure suit (else the printed one). */
  readonly suited: boolean;
  /** How it tumbles: its axis and rate (rad/s). */
  readonly spin: THREE.Vector3;
  readonly turn: THREE.Quaternion;
}
/** The bottle adrift once the drone has towed its body off: BodyPress wants biomass, not spirits. */
export type Bottle = Pick<Body, 'position' | 'velocity' | 'spin' | 'turn'>;
export interface Drone {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  phase: DronePhase;
}

/** The round as the body reads it: the clock, the field, the campaign and how it is kept, and where the place prints its clones. */
export interface RemainsWorld {
  readonly time: number;
  readonly field: AsteroidField;
  readonly campaign: Campaign;
  keepCampaign(change: (campaign: Campaign) => void): void;
}

const scratch = new THREE.Vector3();
const toward = new THREE.Vector3();
const normal = new THREE.Vector3();
const surface = new THREE.Vector3();
const pull = new THREE.Vector3();
const spinStep = new THREE.Quaternion();
const ACROSS = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

/** Whether the death now is one the drone is scripted to win (see the file's head): the first body left in its boots, then the first once SNATCH_AFTER bodies were stripped; never more than two. */
export function snatchDue(campaign: Pick<Campaign, 'snatches' | 'stripped'>, kit: readonly Kit[]): boolean {
  return (campaign.snatches === 0 && kit.includes('boots')) || (campaign.snatches === 1 && campaign.stripped >= SNATCH_AFTER);
}

/** When the drone is launched after a death (s), from the death's seed. */
export function droneDelay(r: Randomizer): number {
  const [from, to] = r.nextFloat() < DRONE_LATE_CHANCE ? DRONE_LATE : DRONE_DELAY;
  return r.range(from, to);
}

/** The shortest distance from `point` to the segment from `a` to `b`. */
export function segmentDistance(point: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  toward.subVectors(b, a);
  const length = toward.lengthSq();
  const along = length > 0 ? Math.max(0, Math.min(1, scratch.subVectors(point, a).dot(toward) / length)) : 0;
  return scratch.copy(a).addScaledVector(toward, along).distanceTo(point);
}

/** A stiff fine for touching a drone: on the debt while a holder takes a cut, else from the wallet. */
export function fineDrone(campaign: Campaign): number {
  if (campaign.bond > 0 && !campaign.held) {
    addDebt(campaign, DRONE_FINE);
    return DRONE_FINE;
  }
  const paid = Math.min(campaign.coins, DRONE_FINE);
  campaign.coins -= paid;
  return paid;
}

/** The HUD's labels, marked for translation. */
const LABELS = { body: msg('Your last clone'), bottle: msg('Your bottle'), drone: msg('BodyPress drone') } as const;
/** What the drone says on its holo sign, chirping: BodyPress's cheer, its biomass and its fine. */
export const CHIRPS = {
  latched: msg('BodyPress: Biomass secured. Thank you for dying with BodyPress!'),
  warning: msg('BodyPress: Obstructing a reclamation unit voids your printing contract. Fine booked: {coins} ☉.'),
} as const;

/** Whether the Host's hull holds beside a thing adrift: within reach, the velocities matched. */
const beside = (me: { position: THREE.Vector3; velocity: THREE.Vector3 }, thing: Bottle) => me.position.distanceTo(thing.position) < LOOT_REACH && toward.subVectors(me.velocity, thing.velocity).length() < LOOT_MATCH;

/** A thing adrift tumbles on by `dt` (s). */
const tumble = (thing: Bottle, dt: number) => thing.turn.premultiply(setFromAxisAngle(spinStep, scratch.copy(thing.spin).normalize(), thing.spin.length() * dt));

export class Remains {
  /** The body lying about, or null. */
  body: Body | null = null;
  /** The bottle it carried, left adrift by the drone, or null. */
  bottle: Bottle | null = null;
  /** The drone that comes for it. */
  readonly drone: Drone = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), phase: 'gone' };
  /** The HUD's marks of the body and the drone, as this frame left them. */
  readonly references: Reference[] = [];
  /** How far the stripping has come (s of LOOT_HOLD). */
  looting = 0;

  private launchAt = Infinity;
  private latchedAt = 0;
  private towedAt = 0;
  private snatch = false;
  private fined = false;
  private home = new THREE.Vector3();
  private readonly via = new THREE.Vector3();
  private detour = false;
  private readonly bodyMark: Reference = { glyph: 'find', label: '', position: new THREE.Vector3(), distance: true };
  private readonly bottleMark: Reference = { glyph: 'find', label: '', position: new THREE.Vector3(), distance: true };
  private readonly droneMark: Reference = { glyph: 'hull', label: t(LABELS.drone), position: new THREE.Vector3(), distance: true };

  constructor(
    private readonly world: RemainsWorld,
    private readonly cabin: Pick<Cabin, 'say' | 'flash' | 'beep'>,
    /** The own hull fitted anew once the clone wears what it stripped (a pressure suit's gel, see campaign/kit). */
    private readonly refit: () => void = () => undefined,
  ) {}

  /**
   * The own clone lost at `at` flying `velocity`, wearing `kit`, killed by `cause` (see
   * campaign/kit, bodyAfter); `printer` is where the place prints its clones, the drone's home;
   * `seed` the death's (see campaign/run). A body already lying about is the drone's now: gone.
   */
  drop(at: THREE.Vector3, velocity: THREE.Vector3, kit: readonly Kit[], cause: string | null, printer: THREE.Vector3, seed: string) {
    // a bottle adrift from the body before is nobody's biomass: it stays
    this.bodyGone();
    const kind = bodyAfter(cause);
    // a self-destruct or a nova leaves no body at all, and a well swallows it
    if (kind === 'none' || this.world.field.insideWell(at, BODY_RADIUS)) return;
    const r = new Randomizer(textSeed(seed));
    const left = survivors(kit, kind, r);
    const throw_ = new THREE.Vector3(r.range(-1, 1), r.range(0.5, 1), r.range(-1, 1)).normalize().multiplyScalar(BODY_THROW);
    this.body = {
      position: at.clone(),
      velocity: velocity.clone().add(throw_),
      kit: left,
      whole: kind === 'whole',
      suited: kind === 'whole' && kit.includes('suit'),
      spin: new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize().multiplyScalar(r.range(0.2, 0.8)),
      turn: new THREE.Quaternion(),
    };
    this.home.copy(printer);
    this.snatch = snatchDue(this.world.campaign, left);
    // a snatch darts in the moment the Host comes close; a Host who never does loses the body all the same
    this.launchAt = this.world.time + droneDelay(r);
    this.drone.phase = 'waiting';
    this.fined = false;
    this.looting = 0;
  }

  /** The body, the drone and the bottle gone (a job left, a new round). */
  clear() {
    this.bodyGone();
    this.bottle = null;
  }

  private bodyGone() {
    this.body = null;
    this.drone.phase = 'gone';
    this.references.length = 0;
    this.looting = 0;
  }

  /** Seconds until the drone reaches the body, once launched (null before and after). */
  eta(): number | null {
    const body = this.body;
    if (!body || this.drone.phase !== 'coming') return null;
    return this.drone.position.distanceTo(body.position) / DRONE_SPEED;
  }

  /**
   * One step (`dt`, s) with the own clone `me` (its position and velocity, null while none
   * lives): the body drifts, the drone comes, latches and tows, the Host strips the body, rams the
   * drone, and the HUD's marks are laid.
   */
  step(dt: number, me: { position: THREE.Vector3; velocity: THREE.Vector3 } | null) {
    this.references.length = 0;
    this.stepBottle(dt, me);
    const body = this.body;
    if (!body) return;
    const now = this.world.time;
    // the body drifts in the place's gravity, tumbling; it bounces softly off what it meets
    if (this.drone.phase !== 'towing') {
      this.drift(body, dt);
      // a well swallows it, drone or no drone
      if (this.world.field.insideWell(body.position, BODY_RADIUS)) {
        this.bodyGone();
        return;
      }
    }
    tumble(body, dt);
    this.fly(dt, now, me);
    if (!this.body) return;
    if (me) this.strip(dt, me);
    if (me) this.rammed(me);
    this.mark(me);
  }

  /** A thing adrift falls in the place's gravity and bounces softly off what it meets; how fast it met it (units/s). */
  private drift(thing: Bottle, dt: number): number {
    const field = this.world.field;
    thing.velocity.addScaledVector(field.gravity(thing.position, pull), dt);
    thing.position.addScaledVector(thing.velocity, dt);
    const rock = field.overlap(thing.position, BODY_RADIUS);
    if (!rock || !field.resolve(rock, thing.position, BODY_RADIUS, normal)) return 0;
    field.surfaceVelocity(rock, scratch.copy(thing.position).addScaledVector(normal, -BODY_RADIUS), surface);
    const into = toward.subVectors(thing.velocity, surface).dot(normal);
    if (into >= 0) return 0;
    thing.velocity.addScaledVector(normal, -(1 + BODY_BOUNCE) * into);
    return -into;
  }

  /** The bottle adrift: it drifts, bursts on a hard knock, is gone in a well, and goes to the Host who holds beside it as beside a body. */
  private stepBottle(dt: number, me: { position: THREE.Vector3; velocity: THREE.Vector3 } | null) {
    const bottle = this.bottle;
    if (!bottle) return;
    if (this.drift(bottle, dt) > BOTTLE_BREAKS) {
      this.bottle = null;
      this.cabin.say(CAMPAIGN.bottleBurst, 'chatter');
      return;
    }
    if (this.world.field.insideWell(bottle.position, BODY_RADIUS)) {
      this.bottle = null;
      return;
    }
    tumble(bottle, dt);
    if (!me || me.position.distanceTo(bottle.position) > MARK_RANGE) return;
    // a body that can still be stripped goes first: one thing held at a time
    if (!this.strippable()) {
      this.looting = beside(me, bottle) ? this.looting + dt : 0;
      if (this.looting >= LOOT_HOLD) {
        this.looting = 0;
        this.bottle = null;
        this.take(['bottle']);
        return;
      }
    }
    this.bottleMark.position.copy(bottle.position);
    this.bottleMark.label = t(LABELS.bottle);
    this.references.push(this.bottleMark);
  }

  /** The drone's flight: waiting, launched from home (or from its hiding place for a snatch), braking onto the body, latching, towing it home. */
  private fly(dt: number, now: number, me: { position: THREE.Vector3 } | null) {
    const body = this.body!;
    const drone = this.drone;
    if (drone.phase === 'waiting') {
      if (this.snatch && me && me.position.distanceTo(body.position) < SNATCH_RANGE) {
        // it was waiting just out of sight, on the body's far side from the Host
        drone.position.copy(body.position).add(toward.subVectors(body.position, me.position).normalize().multiplyScalar(SNATCH_FROM));
        this.launch(now);
        this.cabin.say(CAMPAIGN.droneSnatch, 'urgent');
      } else if (now >= this.launchAt) {
        drone.position.copy(this.home);
        this.launch(now);
        this.cabin.say(CAMPAIGN.droneComing, 'chatter');
      }
      return;
    }
    if (drone.phase === 'coming') {
      // round a piece between it and the body, over its top
      const target = this.detour ? this.via : body.position;
      const distance = toward.subVectors(target, drone.position).length();
      if (this.detour && distance < 400) this.detour = false;
      const speed = this.detour ? DRONE_SPEED : Math.min(DRONE_SPEED, Math.sqrt(2 * DRONE_DECEL * distance));
      drone.velocity.copy(toward.normalize()).multiplyScalar(speed).add(this.detour ? surface.set(0, 0, 0) : body.velocity);
      drone.position.addScaledVector(drone.velocity, dt);
      if (!this.detour && drone.position.distanceTo(body.position) < LATCH_REACH + BODY_RADIUS) {
        drone.phase = 'latching';
        this.latchedAt = now;
        this.chirp(CHIRPS.latched);
      }
      return;
    }
    if (drone.phase === 'latching') {
      drone.position.copy(body.position);
      drone.velocity.copy(body.velocity);
      if (now - this.latchedAt >= LATCH_SECONDS) {
        drone.phase = 'towing';
        this.towedAt = now;
        this.leaveBottle(body);
      }
      return;
    }
    if (drone.phase === 'towing') {
      toward.subVectors(this.home, drone.position);
      const away = toward.length();
      const speed = Math.min(TOW_SPEED, drone.velocity.length() + TOW_ACCEL * dt);
      drone.velocity.copy(toward.normalize()).multiplyScalar(speed);
      drone.position.addScaledVector(drone.velocity, dt);
      // the body hangs on its cable behind it
      body.velocity.copy(drone.velocity);
      body.position.copy(drone.position).addScaledVector(toward, -TOW_LINE);
      if (away < 2000 || now - this.towedAt > TOW_SECONDS) this.towedOff();
    }
  }

  /** The drone wants biomass alone: a bottle on the body is cut loose and drifts on where it was. */
  private leaveBottle(body: Body) {
    if (!body.kit.includes('bottle')) return;
    body.kit = body.kit.filter((piece) => piece !== 'bottle');
    this.bottle = { position: body.position.clone(), velocity: body.velocity.clone(), spin: body.spin.clone(), turn: body.turn.clone() };
    this.cabin.say(CAMPAIGN.droneLeftBottle, 'chatter');
  }

  /** The drone launched now from where it is: straight at the body, or over a piece that lies across its way. */
  private launch(now: number) {
    const body = this.body!;
    this.drone.phase = 'coming';
    this.launchAt = now;
    this.drone.velocity.set(0, 0, 0);
    toward.subVectors(body.position, this.drone.position);
    const length = toward.length();
    const hit = length > 0 ? this.world.field.raycast(this.drone.position, toward.normalize(), length) : null;
    this.detour = !!hit?.asteroid && hit.distance < length - BODY_RADIUS * 4;
    if (this.detour) {
      const piece = hit!.asteroid!;
      // up over the piece, as far beyond its middle as it reaches and some
      this.via.copy(piece.object.position).addScaledVector(this.world.field.gravity(piece.object.position, pull).lengthSq() > 0 ? pull.normalize().negate() : surface.set(0, 1, 0), piece.radius + 2000);
    }
  }

  /** The body gone home in tow: whatever it still wore goes with it, and a body in its boots snatched in front of the Host is Spare's to find. */
  private towedOff() {
    const body = this.body!;
    if (this.snatch) {
      this.world.keepCampaign((campaign) => campaign.snatches++);
      this.cabin.say(RASK.snatched, 'lesson');
    } else if (body.kit.length) this.cabin.say(CAMPAIGN.droneTookKit, 'chatter');
    this.bodyGone();
  }

  /** Whether the body's kit can be taken: some on it, no snatch under way, and the drone not at it yet. */
  private strippable(): boolean {
    return !!this.body?.kit.length && !this.snatch && (this.drone.phase === 'waiting' || this.drone.phase === 'coming');
  }

  /** The Host at the body: held within reach and matched for LOOT_HOLD seconds, it strips it (never during a snatch, nor once the drone has it). */
  private strip(dt: number, me: { position: THREE.Vector3; velocity: THREE.Vector3 }) {
    const body = this.body!;
    const open = this.strippable();
    // nothing to take off it: what is held beside may be the bottle (see stepBottle)
    if (!open && this.bottle) return;
    this.looting = open && beside(me, body) ? this.looting + dt : 0;
    if (this.looting < LOOT_HOLD) return;
    this.looting = 0;
    const loot = body.kit;
    body.kit = [];
    this.world.keepCampaign((campaign) => campaign.stripped++);
    this.take(loot);
  }

  /** What the Host took off its last body, or its bottle: worn again, the spares sold. */
  private take(loot: readonly Kit[]) {
    let taken: ReturnType<typeof strip> = { worn: [], sold: 0 };
    this.world.keepCampaign((campaign) => (taken = strip(campaign, loot)));
    this.cabin.beep(990, 0.12, 0.15);
    this.refit();
    const worn = taken.worn.map((kit) => t(KIT_NAMES[kit])).join(', ');
    const text = [worn ? t('Stripped off your last clone: {kit}.', { kit: worn }) : '', taken.sold ? t('Rask buys the spares: {coins} ☉.', { coins: coinText(taken.sold) }) : ''].filter(Boolean).join(' ');
    this.cabin.flash(this.world.time, text, 4);
    this.cabin.say(taken.worn.includes('boots') ? CAMPAIGN.ownShoes : RASK.wasteNot, 'chatter');
  }

  /** The hull closing on the drone fast: it dodges, and the fine is booked (see fine). */
  private rammed(me: { position: THREE.Vector3; velocity: THREE.Vector3 }) {
    const drone = this.drone;
    if (drone.phase === 'waiting' || drone.phase === 'gone') return;
    const gap = toward.subVectors(drone.position, me.position);
    const distance = gap.length();
    if (distance > RAM_REACH || distance === 0) return;
    const closing = scratch.subVectors(me.velocity, drone.velocity).dot(gap) / distance;
    // a hull that holds still beside its body rams nobody, however fast the drone comes in
    if (Math.min(closing, me.velocity.dot(gap) / distance) < RAM_SPEED) return;
    // it is quicker than any hull: a sidestep out of the way, square to the hull's flight (or to any side of a hull coming straight at it)
    if (scratch.crossVectors(gap, me.velocity).lengthSq() < 1) scratch.crossVectors(gap, ACROSS);
    if (scratch.lengthSq() < 1) scratch.crossVectors(gap, UP);
    drone.position.addScaledVector(scratch.normalize(), RAM_REACH);
    this.fine();
  }

  /** The own beam from `origin` to `end`: on the drone, it is fined (the beam only scorches it). Whether it struck it. */
  beam(origin: THREE.Vector3, end: THREE.Vector3): boolean {
    const drone = this.drone;
    if (!this.body || drone.phase === 'waiting' || drone.phase === 'gone') return false;
    if (segmentDistance(drone.position, origin, end) > DRONE_HIT) return false;
    this.fine();
    return true;
  }

  /** A drone touched: fined once a visit, Rask furious, BodyPress's warning; and its card in the death album. */
  private fine() {
    if (this.fined) return;
    this.fined = true;
    let paid = 0;
    let rows = 0;
    this.world.keepCampaign((campaign) => {
      paid = fineDrone(campaign);
      rows = collectCard(campaign, 'drone');
    });
    this.cabin.say(RASK.droneFury, 'urgent');
    this.chirp(CHIRPS.warning, { coins: coinText(paid) });
    if (rows) this.cabin.flash(this.world.time, rowsText(rows), 3);
  }

  /** The drone's word, on its holo sign and in its chirp: it has no voice to speak with. */
  private chirp(text: string, values?: Record<string, string>) {
    for (let i = 0; i < 3; i++) this.cabin.beep(1800 + i * 300, 0.05, 0.12, i * 0.07);
    this.cabin.flash(this.world.time, t(text, values), 4);
  }

  /** The HUD's marks: the body with its distance (and the drone's ETA, or how far the stripping has come), the drone while it flies. */
  private mark(me: { position: THREE.Vector3 } | null) {
    const body = this.body!;
    if (me && me.position.distanceTo(body.position) > MARK_RANGE) return;
    this.bodyMark.position.copy(body.position);
    const eta = this.eta();
    const label = t(LABELS.body);
    this.bodyMark.label =
      this.looting > 0 && this.strippable()
        ? t('{label} · stripping {percent} %', { label, percent: Math.round((this.looting / LOOT_HOLD) * 100) })
        : eta !== null
          ? t('{label} · drone in {seconds} s', { label, seconds: Math.ceil(eta) })
          : label;
    this.references.push(this.bodyMark);
    if (this.drone.phase === 'coming' || this.drone.phase === 'towing') {
      this.droneMark.position.copy(this.drone.position);
      this.references.push(this.droneMark);
    }
  }
}
