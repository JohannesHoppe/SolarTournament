import * as THREE from 'three';
import { devlog } from '../devlog';
import { t } from '../i18n/i18n';
import { COMPUTER } from '../music/lines';
import type { Online } from '../net/online';
import { allyInLine, TORPEDO_CLEARANCE, type Bot } from '../ship/bots';
import { detectable, Ship } from '../ship/ship';
import type { AsteroidField } from '../world/asteroids';
import { botDrops, decoyLaunch, type Decoys } from './decoys';
import { TORPEDO_HITS, type Fleet, type FleetWeapon } from './fleet';
import type { Moment } from './moments';
import type { Cabin, Destroyed, Sparks } from './ports';
import { creditOf, LOCK_ANGLE, LOCK_DISTANCE, seesTarget, TORPEDO_GONE_SLACK, TORPEDO_LAUNCH, TORPEDO_LIFETIME, TORPEDO_RADIUS, torpedoDamage, Torpedoes, type Homing, type Torpedo } from './torpedoes';

/**
 * Torpedoes and decoys as a round fires, drops, sets off and takes them: a torpedo's lock and
 * launch, where an own one goes off and what its warhead does to a ship this browser runs, one
 * shot down by a beam, the flight school's drill torpedo, a decoy dropped, and what other browsers
 * tell of theirs. What only the game shows of it (the battleship's hits, the HUD's marks, the
 * broadcast's moments, debris heard) goes out through `WeaponCues`.
 */

/** Points for shooting down a torpedo. */
export const TORPEDO_DOWN_POINTS = 50;
/** How often a bot with a lock fires a torpedo (per second; see botTorpedo). */
export const BOT_TORPEDO_RATE = 0.08;
/** A decoy dropped jolts the camera by this much (see Cabin.jolt): the clamp letting go is felt, far less than a hit. */
export const DECOY_KICK = 0.4;
/** How far a torpedo's blast flashes and is heard from (units, 20 m: 100 kg of explosive going off in vacuum; looks and sound only). */
export const TORPEDO_FIREBALL = 400;
/** The sparks of a hit the plating takes: the plating probe's blue. */
export const PLATING_COLOR = new THREE.Color(0.3, 0.57, 1);

/** The round as its weapons read it each time: the round replaces its ships, field and battleship. */
export interface WeaponWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  readonly field: AsteroidField;
  readonly fleet: Fleet | null;
  readonly torpedoes: Torpedoes;
  readonly decoys: Pick<Decoys, 'drop'>;
  readonly online: Pick<Online, 'sendTorpedo' | 'sendDecoy' | 'sendTorpedoGone' | 'sendTorpedoHit'> | null;
  readonly roundOver: boolean;
  readonly destroyed: Destroyed;
}

/** What only the game does with a weapon's outcome: the battleship's hits, the HUD's marks, the broadcast's moments, Nicole's word on friendly fire and the attacker she names. */
export interface WeaponCues {
  /** An own ship's torpedo hit a part of the battleship (see FleetPlay.hit). */
  hitFleet(fleet: Fleet, zone: number, shooter: Ship, point: THREE.Vector3, count: number, weapon: FleetWeapon): void;
  /** In vacuum an explosion is only heard when its debris rattles against the own hull. */
  hearDebris(position: THREE.Vector3, size: number): void;
  /** The HUD's hit marker. */
  hit(): void;
  /** A word or points popping up on screen where something happened. */
  popup(point: THREE.Vector3, text: string, kind: 'hit' | 'points'): void;
  /** Feedback for a hit the own weapon landed: a word where it struck, and a jolt. */
  landed(point: THREE.Vector3, word: string): void;
  /** One of the own pilot's big moments for the broadcast (see game/moments). */
  moment(moment: Moment): void;
  /** Nicole warns of friendly fire. */
  warnFriend(line: string): void;
  /** A ship hit the own one (see game/laser, Attackers). */
  attacked(shooter: Ship): void;
}

const toAim = new THREE.Vector3();
const decoyAt = new THREE.Vector3();
const decoyVelocity = new THREE.Vector3();
/** A torpedo's velocity against the hull it hits (see applyTorpedoHit). */
const closingOf = new THREE.Vector3();

export class Weapons {
  /** Decoys dropped here, own and told of, for their ids. */
  private decoysDropped = 0;
  /** Torpedoes the own pilot has shot down, for the flight school's drill. */
  torpedoesDown = 0;
  /** Torpedoes of the own pilot that hit a ship, for the flight school's drill. */
  torpedoesHit = 0;

  constructor(
    private readonly world: WeaponWorld,
    private readonly effects: Pick<Sparks, 'sparks' | 'explosion'>,
    private readonly cabin: Pick<Cabin, 'flash' | 'damaged' | 'linkHit' | 'play' | 'beep' | 'jolt'>,
    private readonly cues: WeaponCues,
  ) {}

  /** G, D-pad up: a torpedo, at the ship closest to the nose when one is locked (see game/torpedoes). */
  fireTorpedo(ship: Ship) {
    if (!ship.alive || ship.torpedoes <= 0) return;
    ship.torpedoes--;
    // firing ends the own spawn protection, as the laser does
    ship.protectedUntil = Math.min(ship.protectedUntil, this.world.time);
    const target = this.torpedoTarget(ship);
    const id = `${ship.id}.${ship.torpedoesFired++}`;
    const position = ship.nose(new THREE.Vector3());
    const velocity = Torpedoes.launchVelocity(ship);
    this.world.torpedoes.launch(id, ship, target, position, velocity, this.world.time, true);
    this.world.online?.sendTorpedo(id, ship, target, position, velocity);
    if (ship.isLocal) {
      this.cabin.play('launch', { volume: 1 });
      if (target) this.cabin.play('lock', { volume: 0.7 });
      this.cabin.flash(this.world.time, target ? t('Torpedo away · {name}', { name: target.name }) : t('Torpedo away · no lock'), 1.5);
    }
  }

  /**
   * A bot with its target locked, or a part of the battleship it attacks, sends a torpedo (the
   * caller throws the dice, BOT_TORPEDO_RATE): only at the ship it hunts, when the lock holds it,
   * and never with one of its own side in the way. Whether it fired.
   */
  botTorpedo(bot: Bot): boolean {
    const ship = bot.ship;
    // against the battleship every ship is on one side: whatever it locks on is a part
    const lock = this.torpedoTarget(ship);
    const line = lock ? toAim.subVectors(lock.flight.position, ship.flight.position) : null;
    const reach = line ? line.length() : 0;
    if (!(lock && line && (!bot.target || lock === bot.target) && !allyInLine(ship, this.world.ships, this.world.field, ship.flight.position, line.divideScalar(Math.max(reach, 1)), reach, TORPEDO_CLEARANCE))) return false;
    this.fireTorpedo(ship);
    return true;
  }

  /**
   * Z (the D-pad right, DECOY on touch): a ship this browser runs drops one of its decoys (see
   * game/decoys); the torpedoes homing on it close by turn to it, and every browser is told.
   */
  dropDecoy(ship: Ship) {
    if (!ship.alive || ship.decoys <= 0) return;
    ship.decoys--;
    // a flare of heat: the ship shows on the sensors again (see Ship.silent)
    ship.loudAt = this.world.time;
    decoyLaunch(ship, decoyAt, decoyVelocity);
    const id = `${ship.id}:d${++this.decoysDropped}`;
    this.world.decoys.drop(id, ship, decoyAt, decoyVelocity, this.world.time, this.world.torpedoes.list);
    this.world.online?.sendDecoy(ship, decoyAt, decoyVelocity);
    if (ship.isLocal) {
      this.cabin.flash(this.world.time, t('Decoy away'), 1.2);
      // the clamp lets go: a clonk through the hull and a jolt the pilot feels
      this.cabin.play('clonk', { volume: 1.2 });
      this.cabin.beep(660, 0.08, 0.12, 0.12);
      this.cabin.jolt(DECOY_KICK);
    }
  }

  /**
   * A bot with a decoy drops it when a torpedo homing on it comes close (see
   * game/decoys, botDrops), as a Host who hears TORPEDO INBOUND does, a moment late.
   */
  botDecoy(ship: Ship, dt: number) {
    if (botDrops(ship, this.world.torpedoes.list, dt)) this.dropDecoy(ship);
  }

  /** Another browser's ship dropped a decoy: here too the torpedoes homing on it close by turn to it. */
  remoteDecoy(ship: Ship, position: THREE.Vector3, velocity: THREE.Vector3) {
    ship.loudAt = this.world.time;
    this.world.decoys.drop(`${ship.id}:r${++this.decoysDropped}`, ship, position, velocity, this.world.time, this.world.torpedoes.list);
  }

  /** What a torpedo of `ship` would lock on: the ship or part of the battleship in sight closest to its nose (see LOCK_ANGLE). */
  torpedoTarget(ship: Ship): Homing | null {
    let best: Homing | null = null;
    let angle = LOCK_ANGLE;
    const consider = (other: Homing) => {
      const line = toAim.subVectors(other.flight.position, ship.flight.position);
      if (line.length() > LOCK_DISTANCE) return;
      // a ship running silent is found only up close (see Ship.silent)
      if (other instanceof Ship && !detectable(other, ship.flight.position, this.world.time)) return;
      const off = ship.flight.noseAngleTo(line);
      if (off < angle && seesTarget(other, ship.flight.position, this.world.field)) {
        best = other;
        angle = off;
      }
    };
    // the flight school's target drone too: its torpedo drill is about the lock
    for (const other of this.world.ships) if (other !== ship && other.alive && !other.allyOf(ship)) consider(other);
    for (const beacon of this.world.fleet?.beacons ?? []) if (beacon.alive) consider(beacon);
    return best;
  }

  /** An own torpedo went off: on a ship (whose browser takes the damage), on the battleship, on a rock, or burnt out; the callback Torpedoes.update calls. */
  readonly detonate = (torpedo: Torpedo, hit: Ship | null) => {
    const world = this.world;
    this.blowUp(torpedo);
    // one taken on a hook is its holder's to tell of (see Torpedoes.FLING_CREDIT), and its kill
    const holder = torpedo.holder ?? torpedo.flinger;
    world.online?.sendTorpedoGone(torpedo.id, torpedo.position, null, holder);
    const credit = creditOf(torpedo, world.time);
    // every part of the battleship close to where it went off takes it
    const parts = world.fleet ? world.fleet.blast(torpedo.position) : [];
    for (const zone of parts) this.cues.hitFleet(world.fleet!, zone, credit, torpedo.position, TORPEDO_HITS, 'torpedo');
    if (devlog) {
      const outcome = hit ? 'on a ship' : parts.length ? 'on a part' : world.time - torpedo.bornAt >= TORPEDO_LIFETIME ? 'burnt out' : world.fleet?.touches(torpedo.position, TORPEDO_RADIUS) ? 'on the hull' : 'on rock';
      devlog.add({ kind: 'act', t: world.time, ship: torpedo.shooter.name, act: 'torpedo gone', detail: `${outcome}${torpedo.target ? '' : ', lock lost'}${torpedo.shooter.alive ? '' : ', shooter dead'}` });
    }
    if (!hit) return;
    if (hit.owner === null) this.applyTorpedoHit(hit, credit, torpedo);
    else world.online?.sendTorpedoHit(hit, credit, torpedo.id);
    if (credit.isLocal) {
      this.cues.hit();
      this.cues.landed(hit.flight.position, t('TORPEDO'));
    }
    if (credit === world.me && hit.allyOf(credit)) this.cues.warnFriend(COMPUTER.friendHit);
  };

  /** A beam went through a torpedo: it goes off where it is, on every browser. */
  shootDown(torpedo: Torpedo, shooter: Ship) {
    this.blowUp(torpedo);
    if (shooter.owner !== null) return;
    this.world.online?.sendTorpedoGone(torpedo.id, torpedo.position, shooter);
    if (this.world.roundOver) return;
    // the own torpedo shot down earns nothing, only a jeer
    const own = torpedo.shooter === shooter;
    if (!own) shooter.score += TORPEDO_DOWN_POINTS;
    if (!shooter.isLocal) return;
    if (own) {
      this.cues.popup(torpedo.position, t('OWN GOAL'), 'hit');
      return;
    }
    this.torpedoesDown++;
    this.cues.popup(torpedo.position, t('TORPEDO DOWN +{points}', { points: TORPEDO_DOWN_POINTS }), 'points');
    this.cues.moment('interception');
  }

  /** A flight school drill's torpedo: from a ship (the drone), homing on the own pilot, launched straight at it as from a tube. */
  drillTorpedo(from: Ship) {
    const me = this.world.me!;
    const position = from.flight.position.clone();
    const velocity = toAim.subVectors(me.flight.position, position).setLength(TORPEDO_LAUNCH).clone();
    this.world.torpedoes.launch(`${from.id}.${from.torpedoesFired++}`, from, me, position, velocity, this.world.time, true);
  }

  /** A torpedo goes off where it is: its fireball, its debris heard, and it is gone. */
  /** An own torpedo caught in a nova or a self-destruct goes off, every browser told. */
  caught(torpedo: Torpedo) {
    this.blowUp(torpedo);
    this.world.online?.sendTorpedoGone(torpedo.id, torpedo.position, null, torpedo.holder ?? torpedo.flinger);
  }

  blowUp(torpedo: Torpedo) {
    this.effects.explosion(torpedo.position, TORPEDO_FIREBALL, torpedo.velocity);
    this.cues.hearDebris(torpedo.position, TORPEDO_FIREBALL);
    this.world.torpedoes.remove(torpedo);
  }

  /**
   * A torpedo went off on a ship this browser runs, whichever side the shooter is on (friendly
   * fire): its warhead and the energy of the speed the two closed at (see torpedoDamage), as the
   * torpedo flew here.
   */
  applyTorpedoHit(ship: Ship, shooter: Ship | null, torpedo: Torpedo) {
    const now = this.world.time;
    let damage = torpedoDamage(closingOf.subVectors(torpedo.velocity, ship.flight.velocity).length(), ship.body.mass);
    // plating (an item) burns away first as far as it takes the blast (see PLATES)
    if (ship.plating > 0 && now >= ship.protectedUntil) {
      damage = ship.absorb(damage);
      this.effects.sparks(ship.flight.position, PLATING_COLOR, 160);
      if (ship.isLocal) this.cabin.flash(now, ship.plating ? t('Plating holds') : t('Plating gone'), 1.5);
    }
    const status = ship.structural(damage, now);
    if (status === 'protected') return;
    if (shooter?.isLocal) this.torpedoesHit++;
    // the blast shakes the thrusters too
    ship.thrusters = Math.max(0, ship.thrusters - 0.3);
    if (ship.isLocal) {
      if (shooter && shooter !== ship) this.cues.attacked(shooter);
      this.cabin.damaged();
      this.cabin.flash(now, t('Torpedo hit'), 1.5);
      this.cabin.play('hitHard', { volume: 1.4 });
      this.cabin.linkHit(0.9, 0.6);
    }
    if (status === 'destroyed') {
      this.world.destroyed(ship, shooter, null, 'torpedo');
      // a streak's banner outranks the torpedo's
      if (shooter && shooter === this.world.me && !ship.allyOf(shooter)) this.cues.moment('torpedo');
    }
  }

  /** Another browser's torpedo was launched: it flies here too. */
  remoteTorpedo(id: string, shooter: Ship, target: Homing | null, position: THREE.Vector3, velocity: THREE.Vector3) {
    this.world.torpedoes.launch(id, shooter, target, position, velocity, this.world.time, false);
  }

  /** Another browser's torpedo went off: here it goes off where that browser says. */
  remoteTorpedoGone(id: string, position: THREE.Vector3) {
    const torpedo = this.world.torpedoes.find(id);
    // it flies here too: a report from far off its course is no shot that downed it
    if (!torpedo || torpedo.position.distanceTo(position) > TORPEDO_GONE_SLACK) return;
    torpedo.position.copy(position);
    this.blowUp(torpedo);
  }
}
