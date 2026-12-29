import * as THREE from 'three';
import { devlog, type BlastEvent } from '../devlog';
import { t, decimals } from '../i18n/i18n';
import { COMPUTER } from '../music/lines';
import type { Online } from '../net/online';
import { PLATE_POINTS, PLATES, type Ship } from '../ship/ship';
import type { Asteroid, AsteroidField } from '../world/asteroids';
import type { ArenaProfile } from '../world/arenas';
import type { Wreck, Wrecks } from '../world/wrecks';
import type { Alarms } from './alarms';
import { blastBreaks, blastClock, blastEnergy, blastTime } from './blasts';
import { blastOn, CHARGE_BLAST, CHARGE_FUSE, type Charges } from './charges';
import { breakHead, HEAD_RADIUS, headAt, type Shower } from './comet';
import { SCRAPE_COLOR } from './contacts';
import { DECOYS_HELD, DECOYS_PER_PROBE } from './decoys';
import type { Fleet } from './fleet';
import { SELF_DESTRUCT_HOLD, SELF_DESTRUCT_RADIUS } from './hangar';
import { HOOK_RANGE } from './hook';
import { contents, ITEM_HINTS, ITEM_NAMES, NOVA_RADIUS, placeBucket, PROBE_RADIUS, type ItemKind, type Probe, type ProbeState, type Probes } from './items';
import type { Cabin, Destroyed, Sparks } from './ports';
import type { Course } from './race';
import type { RoundSolids } from './roundsolids';
import { DRILL_TORPEDOES, TORPEDOES_PER_PROBE, type Torpedo, type Torpedoes } from './torpedoes';
import type { WeaponCues } from './weapons';

/**
 * What a round's ships carry and set off besides the laser, the torpedoes and the decoys: the
 * sponsor probes they take and what each item does, a nova core going off, a self-destruct, a
 * reactor gone critical, the big blasts' rock, and the campaign's mining charges (`Charging`).
 * What only the game shows of it (the nova's shell, its white flash, the respawn, the cables let
 * go, the battleship's hits, wreckage and torpedoes going up) goes out through `ArsenalCues`.
 */

/** A reactor gone critical (see Arsenal.reactorBlast): how far it reaches (units, 60 m, as far as a self-destruct kills), its shove (units/s, 15 m/s) and the hull points it takes, at the hull. */
export const REACTOR_BLAST = 1200;
export const REACTOR_SHOVE = 300;
export const REACTOR_HURT = 10;
/** A probe another browser's ship took may lie this far beyond its reach here (units, 500 m, and half a second of the ship's flight): the taker is seen a moment late. */
export const PROBE_LAG = 10000;

/** The round as its arsenal reads it each time: the round replaces its ships, field, battleship, course and school. */
export interface ArsenalWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  readonly field: AsteroidField;
  readonly fleet: Fleet | null;
  readonly shower: Pick<Shower, 'comet'> | null;
  readonly torpedoes: Pick<Torpedoes, 'list'>;
  readonly wrecks: Pick<Wrecks, 'list'>;
  readonly probes: Probes;
  readonly solids: Pick<RoundSolids, 'probeSolids' | 'slotSolids'>;
  readonly online: Pick<Online, 'sendProbe' | 'sendSelfDestruct'> | null;
  /** The flight school or a job of the campaign, when one runs. */
  readonly school: object | null;
  readonly course: Course | null;
  readonly roundId: number;
  readonly venue: ArenaProfile;
  /** The flight school's target drone, which takes no probe. */
  readonly drone: Ship | null;
  /** Whether the own Host only watches, its ship taking nothing. */
  readonly spectating: boolean;
  /** The seed of the room (or the solo round) the probes show up by. */
  readonly seed: number;
  /** Seconds into the round (see Game.roundSeconds). */
  readonly roundSeconds: number;
  /** Where the camera is, for a blast seen. */
  readonly eye: THREE.Vector3;
  readonly destroyed: Destroyed;
}

/** What only the game does with a blast or an item: the nova's shell and flash, the clone printed again, the cables let go, a ship's standings, wreckage and torpedoes going up. */
export interface ArsenalCues extends Pick<WeaponCues, 'hitFleet' | 'hearDebris' | 'moment'> {
  /** The shell of a nova or a big blast running out (see RoundFx.shockwave in view/roundfx). */
  shockwave(position: THREE.Vector3): void;
  /** The white flash of a nova seen close. */
  novaFlash(): void;
  /** The holder's next clone at once (see Game.respawn). */
  respawn(ship: Ship): void;
  /** Every cable on the ship let go (see HookPlay.dropCables in game/hooks). */
  dropCables(ship: Ship): void;
  /** A piece of wreckage bursts (see Game.shatterWreck). */
  shatterWreck(wreck: Wreck): void;
  /** A torpedo this browser decides over goes off where it is, every browser told (see Weapons.caught). */
  blowUp(torpedo: Torpedo): void;
  /** The round's ships in their order (see RacePlay.standings). */
  standings(): readonly Ship[];
}

const away = new THREE.Vector3();
const cometHead = new THREE.Vector3();
const cometVelocity = new THREE.Vector3();
const cometPiece = new THREE.Vector3();
const cometCover = new THREE.Vector3();

export class Arsenal {
  /** Since when the self-destruct's button is held (game time, s), or null (see holdSelfDestruct). */
  private selfDestructSince: number | null = null;

  constructor(
    private readonly world: ArsenalWorld,
    private readonly effects: Pick<Sparks, 'sparks' | 'explosion'>,
    private readonly cabin: Pick<Cabin, 'flash' | 'say' | 'linkHit' | 'play' | 'beep' | 'jolt'>,
    private readonly cues: ArsenalCues,
  ) {}

  /**
   * The round's probes: the arena's show up on the round clock (the same on every browser),
   * all of them drift, and a ship this browser runs that flies through one takes it.
   */
  updateProbes(dt: number, now: number) {
    const world = this.world;
    // the flight school shows only the probes its drills put out
    if (!world.school && world.roundId >= 0) world.probes.schedule(world.seed, world.roundId, world.roundSeconds, now, world.field, world.course?.points, world.venue.probeAt, world.course?.track);
    const shared = world.solids.slotSolids();
    // a probe a ship is about to fly through matches its velocity, so the ship docks it without a blow
    world.probes.dock(world.ships, dt);
    world.probes.update(dt, now, world.field, world.solids.probeSolids(), shared);
    for (const ship of world.ships) {
      if (ship.owner !== null || !ship.alive || ship === world.drone || (world.spectating && ship === world.me)) continue;
      const probe = world.probes.touching(ship.flight.position, ship.radius);
      if (probe) this.takeProbe(ship, probe);
    }
  }

  private takeProbe(ship: Ship, probe: Probe) {
    const bucket = this.bucketOf(ship);
    this.world.probes.take(probe);
    this.world.online?.sendProbe(probe.id, ship, bucket);
    this.useItem(ship, contents(probe, bucket));
  }

  /** The third of the race a ship lies in (see placeBucket); outside a race the middle. */
  private bucketOf(ship: Ship): number {
    if (!this.world.course) return 1;
    const standings = this.cues.standings();
    return placeBucket(standings.indexOf(ship), standings.length);
  }

  /** Torpedoes a probe carries here: the tournament's load (a trial of the campaign is a round of the Games), or a drill's lean one. */
  private probeTorpedoes() {
    return this.world.school ? DRILL_TORPEDOES : TORPEDOES_PER_PROBE;
  }

  /** An item's name as the HUD shows it, with the torpedoes a probe carries here. */
  itemName(kind: ItemKind) {
    return t(ITEM_NAMES[kind], { n: this.probeTorpedoes() });
  }

  /** What an item does to the ship that took it. */
  useItem(ship: Ship, kind: ItemKind) {
    switch (kind) {
      case 'twin':
        ship.twin = true;
        break;
      case 'plating':
        ship.plating = PLATES;
        ship.plateLeft = PLATE_POINTS;
        break;
      case 'torpedoes':
        ship.torpedoes += this.probeTorpedoes();
        break;
      case 'overdrive':
        ship.overdriveReadyAt = 0;
        break;
      case 'decoys':
        ship.decoys = Math.min(DECOYS_HELD, ship.decoys + DECOYS_PER_PROBE);
        break;
      case 'repair':
        ship.repair();
        break;
      case 'nova':
        ship.nova = true;
        // the core goes off on the next press of fire, not on fire held since before
        ship.holdTrigger();
        break;
    }
    if (ship.isLocal) {
      this.cabin.flash(this.world.time, `${this.itemName(kind)} · ${t(ITEM_HINTS[kind])}`, kind === 'nova' ? 4 : 2.5);
      if (kind === 'nova') {
        this.cabin.say(COMPUTER.nova, 'urgent');
        this.cabin.play('novaCharge', { volume: 0.9 });
      }
      this.cabin.beep(988, 0.07, 0.15);
      this.cabin.beep(1319, 0.07, 0.15, 0.07);
      this.cabin.beep(1976, 0.12, 0.15, 0.14);
    }
  }

  /**
   * Another browser's ship took a probe; an id no probe could have is ignored. A sealed probe
   * holds what the taker's place made of it: the third the taker's browser names, unless it
   * lies two thirds from where this browser sees the taker (standings differ by a little lag,
   * not from first to last), then the third seen here.
   */
  remoteProbe(id: string, ship: Ship | null, bucket: number, take = true): ItemKind | null | undefined {
    const deathsOf = (s: string) => this.world.ships.find((other) => other.id === s)?.deaths ?? null;
    const when = this.world.probes.plausible(id, this.world.roundId, deathsOf);
    if (!when) return undefined;
    const probe = take ? this.world.probes.takeId(id, this.world.time, when === 'soon') : this.world.probes.find(id);
    if (!probe) return null;
    const seen = ship ? this.bucketOf(ship) : 1;
    return contents(probe, Math.abs(bucket - seen) <= 1 ? bucket : seen);
  }

  probeWithin(id: string, ship: Ship): boolean {
    const probe = this.world.probes.find(id);
    // the taker flew through it on its own screen: here it may be a moment behind, at full
    // speed, and the probe may still lie where a hook took it from (a cable this browser has
    // not heard of yet), up to the hook's reach away
    return !probe || probe.position.distanceTo(ship.flight.position) < HOOK_RANGE + PROBE_RADIUS + ship.radius + PROBE_LAG + ship.flight.velocity.length() * 0.5;
  }

  probesTaken() {
    return this.world.probes.takenIds();
  }

  restoreProbes(taken: string[], probes: ProbeState[]) {
    for (const id of taken) this.world.probes.takeId(id);
    this.world.probes.restore(probes, this.world.time);
  }

  probeSnapshot() {
    return this.world.probes.snapshot(this.world.time);
  }

  /**
   * A nova core goes off: a shockwave runs out to NOVA_RADIUS, and every ship this browser
   * runs inside it is gone, whatever protects it and whichever side it is on (each browser
   * destroys its own and says so, as with every death), together with torpedoes and wreckage
   * there. The holder's clone burns up too and is printed again at once. A comet's head within
   * its reach at the nova's field time `at` breaks into its blocks (see comet.ts, breakHead).
   */
  novaBlast(holder: Ship, position: THREE.Vector3, at: number) {
    const world = this.world;
    const now = world.time;
    this.effects.explosion(position, holder.radius * 12, holder.flight.velocity);
    this.cues.shockwave(position);
    const comet = world.shower?.comet;
    if (comet && breakHead(comet, at, position)) {
      cometVelocity.subVectors(headAt(comet, at + 0.5, cometPiece), headAt(comet, at - 0.5, cometCover));
      headAt(comet, at, cometHead);
      this.effects.explosion(cometHead, HEAD_RADIUS * 2, cometVelocity);
      this.cues.hearDebris(cometHead, HEAD_RADIUS * 3);
      if (holder === world.me) this.cues.moment('shattered');
    }
    // the wreckage lying in it shatters, what its kills leave behind stays
    const wreckage = world.wrecks.list.filter((wreck) => wreck.mesh.position.distanceTo(position) < NOVA_RADIUS);
    this.blastRock(position, blastEnergy(NOVA_RADIUS), blastTime(at), 'nova');
    for (const ship of [...world.ships]) {
      if (ship === holder || ship.owner !== null || !ship.alive || ship.flight.position.distanceTo(position) > NOVA_RADIUS) continue;
      // rock between the core and a hull shields it, from the radiation as from the debris
      if (!world.field.lineOfSight(position, ship.flight.position, Infinity)) continue;
      ship.protectedUntil = Math.min(ship.protectedUntil, now);
      if (ship.structural(Infinity, now) === 'destroyed') world.destroyed(ship, holder, 'nova');
    }
    if (world.fleet?.present(world.field.clock)) this.novaOnFleet(world.fleet, holder, position);
    // the holder's clone burns up in its own core, leaving nothing behind; no one is blamed for
    // it, and the sponsors are so thrilled by the show that the next clone comes without an ad.
    // Every browser hears of the nova and lets go of the cables on it, the hooks it runs
    // telling the others
    this.cues.dropCables(holder);
    // what homed on it lost it: the next clone is another hot body elsewhere
    for (const torpedo of world.torpedoes.list) if (torpedo.target === holder) torpedo.target = null;
    if (holder.owner === null && holder.alive) {
      this.cues.respawn(holder);
      if (holder === world.me) {
        this.cabin.say(COMPUTER.novaReprint, 'urgent');
        this.cabin.flash(now, t('Sponsors thrilled · no ad · next clone ready'), 3);
      }
    }
    for (const torpedo of [...world.torpedoes.list]) if (torpedo.own && torpedo.position.distanceTo(position) < NOVA_RADIUS) this.cues.blowUp(torpedo);
    for (const wreck of wreckage) this.cues.shatterWreck(wreck);
    // whoever sees it is blinded for a moment, and hears its debris from far
    if (this.witnessBlast(position, NOVA_RADIUS * 3, 1, 'nova')) this.cues.novaFlash();
    if (holder !== world.me) this.cabin.flash(now, t('NOVA · {name}', { name: holder.name }), 2.5);
  }

  /**
   * A nova core went off near the battleship: every part it reaches burns, the closer the
   * fiercer, on every browser; the holder's browser counts the hits (see Fleet.novaHits) and
   * tells every browser, as with a torpedo's.
   */
  private novaOnFleet(fleet: Fleet, holder: Ship, position: THREE.Vector3) {
    for (const { zone, count } of fleet.novaHits(position)) {
      const at = fleet.zoneAt(zone, new THREE.Vector3());
      const share = count / fleet.hitsOf(zone);
      this.effects.explosion(at, 400 + 800 * share, fleet.velocity);
      this.effects.sparks(at, SCRAPE_COLOR, 60 + 120 * share);
      if (holder.owner === null) this.cues.hitFleet(fleet, zone, holder, at, count, 'nova');
    }
  }

  /** The nearest other ship of the round within `range` that holds a nova core, if any (see novaNear). */
  novaNear(ship: Ship, range: number): Ship | null {
    return novaNear(this.world.ships, ship, range);
  }

  /**
   * B (the D-pad left, SELF-DESTRUCT on touch) held (`holding`, where the own ship may blow
   * itself up) for SELF_DESTRUCT_HOLD seconds: the own ship blows itself up (see selfDestruct),
   * every browser told.
   */
  holdSelfDestruct(me: Ship, now: number, holding: boolean) {
    if (!holding) {
      this.selfDestructSince = null;
      return;
    }
    this.selfDestructSince ??= now;
    const left = SELF_DESTRUCT_HOLD - (now - this.selfDestructSince);
    if (left > 0) {
      this.cabin.flash(now, t('Self-destruct in {s} s', { s: decimals(left, 1) }), 0.2);
      return;
    }
    this.selfDestructSince = null;
    const at = blastClock(this.world.field.clock);
    this.world.online?.sendSelfDestruct(me, me.flight.position, at);
    this.selfDestruct(me, me.flight.position, at);
  }

  /**
   * A self-destruct goes off where `holder` is: a small blast that destroys every ship this
   * browser runs within SELF_DESTRUCT_RADIUS (a kill of the holder's) and the holder itself, a
   * death of its own as a crash is, its sponsor break and all; the torpedoes and wreckage in it
   * go too. Every browser hears of it and does the same for the ships it runs; the rock in it
   * breaks at the sender's field time `at` (see game/blasts).
   */
  selfDestruct(holder: Ship, position: THREE.Vector3, at: number) {
    const world = this.world;
    const now = world.time;
    this.effects.explosion(position, holder.radius * 6, holder.flight.velocity);
    this.cues.shockwave(position);
    // the wreckage lying in it shatters, what its kills leave behind stays
    const wreckage = world.wrecks.list.filter((wreck) => wreck.mesh.position.distanceTo(position) < SELF_DESTRUCT_RADIUS);
    this.blastRock(position, blastEnergy(SELF_DESTRUCT_RADIUS), blastTime(at), 'self');
    for (const ship of [...world.ships]) {
      if (ship === holder || ship.owner !== null || !ship.alive || ship.flight.position.distanceTo(position) > SELF_DESTRUCT_RADIUS) continue;
      if (!world.field.lineOfSight(position, ship.flight.position, Infinity)) continue;
      ship.protectedUntil = Math.min(ship.protectedUntil, now);
      if (ship.structural(Infinity, now) === 'destroyed') world.destroyed(ship, holder, 'self');
    }
    this.cues.dropCables(holder);
    if (holder.owner === null && holder.alive) {
      holder.protectedUntil = Math.min(holder.protectedUntil, now);
      if (holder.structural(Infinity, now) === 'destroyed') world.destroyed(holder, null, 'self');
    }
    for (const torpedo of [...world.torpedoes.list]) if (torpedo.own && torpedo.position.distanceTo(position) < SELF_DESTRUCT_RADIUS) this.cues.blowUp(torpedo);
    for (const wreck of wreckage) this.cues.shatterWreck(wreck);
    if (holder !== world.me) this.cabin.flash(now, t('SELF-DESTRUCT · {name}', { name: holder.name }), 2.5);
  }

  /** A ship whose reactor went critical goes up in a small blast of its own (see reactorBlast). */
  reactorBlast(victim: Ship) {
    reactorBlast(this.world, this.cabin, victim);
  }

  /**
   * The rock and ice a big blast of `energy` (J) at `position` breaks at field time `at` (see
   * game/blasts), each bursting where it stood; the dev log names them.
   */
  blastRock(position: THREE.Vector3, energy: number, at: number, cause: BlastEvent['cause']) {
    const broken = blastBreaks(this.world.field, position, energy, at);
    for (const rock of broken) this.burstRock(rock);
    if (broken.length) devlog?.add({ kind: 'blast', t: Math.round(this.world.time * 10) / 10, cause, at, broken: broken.map((rock) => rock.id) });
  }

  /** A rock breaks apart, and the own pilot hears its debris. */
  burstRock(rock: Asteroid) {
    this.effects.explosion(rock.object.position, rock.meanRadius * 0.6, rock.velocity);
    this.cues.hearDebris(rock.object.position, rock.meanRadius);
  }

  /** A blast the camera sees within `reach` blinds the link for a moment and is heard from far (`sound`), deeper the bigger it is (`rate`); returns whether it was seen. */
  witnessBlast(position: THREE.Vector3, reach: number, rate: number, sound = 'explosion'): boolean {
    const seen = this.world.eye.distanceTo(position);
    if (seen >= reach) return false;
    this.cabin.linkHit(Math.max(0.4, 1 - seen / reach), 1);
    // the camera's kick never exceeds 2, so this sets it to its cap
    this.cabin.jolt(2);
    this.cabin.play(sound, { volume: 2, rate });
    return true;
  }
}

/** The nearest other ship of `ships` within `range` that holds a nova core, if any: what a bot flees and the own alarm warns of. */
export function novaNear(ships: readonly Ship[], ship: Ship, range: number): Ship | null {
  let best: Ship | null = null;
  let distance = range;
  for (const other of ships) {
    if (other === ship || !other.alive || !other.nova) continue;
    const d = other.flight.position.distanceTo(ship.flight.position);
    if (d < distance) {
      best = other;
      distance = d;
    }
  }
  return best;
}

/**
 * A ship whose reactor went critical (its drive shot to nothing) goes up in a small blast of its
 * own: every ship this browser runs within REACTOR_BLAST is shoved away by up to REACTOR_SHOVE and
 * loses up to REACTOR_HURT hull points, both falling off with the distance; a kill is the blown
 * ship's. Shared by the game (Arsenal.reactorBlast) and the job harness.
 */
export function reactorBlast(world: Pick<ArsenalWorld, 'time' | 'me' | 'ships' | 'destroyed'>, cabin: Pick<Cabin, 'jolt'>, victim: Ship) {
  const now = world.time;
  for (const ship of world.ships) {
    if (ship === victim || ship.owner !== null || !ship.alive) continue;
    const distance = ship.flight.position.distanceTo(victim.flight.position) - ship.radius;
    if (distance >= REACTOR_BLAST) continue;
    const near = 1 - Math.max(0, distance) / REACTOR_BLAST;
    ship.flight.velocity.addScaledVector(away.subVectors(ship.flight.position, victim.flight.position).normalize(), REACTOR_SHOVE * near);
    if (ship === world.me) cabin.jolt(near);
    if (ship.structural(REACTOR_HURT * near, now) === 'destroyed') world.destroyed(ship, victim, 'reactor');
  }
}

/** Where the campaign's mining charges are read: the field, the ships a blast reaches, the charges themselves and the alarm a fuse near the own clone sounds. */
export interface ChargeWorld {
  readonly ships: readonly Ship[];
  readonly field: AsteroidField;
  readonly charges: Charges;
  readonly alarms: Pick<Alarms, 'raise'>;
  readonly destroyed: Destroyed;
}

/** What only the round does with a charge's blast: the rock it broke counted for the job, the rock's debris heard. */
export interface ChargeCues extends Pick<WeaponCues, 'hearDebris'> {
  /** A charge broke `rock` (see SchoolContext.rocksBroken, brokenAt). */
  broke(rock: Asteroid): void;
}

/** The HUD's word that the hull has to close in on a rock to set a charge, at most this often (s). */
const CLOSER_EVERY = 0.4;
const chargeAt = new THREE.Vector3();
const chargeFirst = new THREE.Vector3();
const chargeAway = new THREE.Vector3();

/**
 * The own clone's mining charges (see game/charges), carried only in the campaign's mining
 * jobs: the charge's key held close to a rock sets one, its fuse runs out and it goes off,
 * breaking the rock or wearing a big one down, and hurting and shoving every hull too close.
 * The campaign is flown alone, so nothing of it goes to another browser.
 */
export class Charging {
  /** When the HUD last said how much closer a charge needs the hull (s). */
  private closerAt = -Infinity;

  constructor(
    private readonly world: ChargeWorld,
    private readonly effects: Pick<Sparks, 'explosion'>,
    private readonly cabin: Pick<Cabin, 'flash' | 'damaged' | 'say' | 'linkHit' | 'play'>,
    private readonly cues: ChargeCues,
  ) {}

  /** A step of the own clone `me`'s charges, the charge's key held (`holding`) or not. */
  update(me: Ship, now: number, dt: number, holding: boolean) {
    const world = this.world;
    const { placed, blasts } = world.charges.update(now, dt, holding, me.flight.position, me.radius, world.field);
    if (placed) {
      this.cabin.play('clonk', { volume: 0.9, rate: 0.7 });
      this.cabin.flash(now, t('Charge set · {s} s · get clear', { s: CHARGE_FUSE }), 2.5);
    } else if (holding && world.charges.carried > 0 && now - this.closerAt >= CLOSER_EVERY) {
      // the button held out of reach of every rock: how much closer (see CHARGE_REACH)
      const closer = world.charges.closer(world.field, me.flight.position, me.radius);
      if (closer) {
        this.closerAt = now;
        this.cabin.flash(now, t('CLOSER · {m} m', { m: Math.ceil(closer * 0.05) }), CLOSER_EVERY * 2);
      }
    }
    for (const blast of blasts) this.blast(blast.position, me, now, blast.broken);
    // a charge ticking with the clone inside its blast: get clear of the one going off first
    // (kept in a scratch of its own, as the next charge's position overwrites chargeAt)
    let first: THREE.Vector3 | null = null;
    let left = Infinity;
    for (const charge of world.charges.set) {
      const where = world.charges.positionOf(charge, world.field, chargeAt);
      if (where && where.distanceTo(me.flight.position) < CHARGE_BLAST + me.radius && charge.at - now < left) {
        left = charge.at - now;
        first = chargeFirst.copy(where);
      }
    }
    if (first && me.alive) world.alarms.raise({ id: 'charge', level: 'warning', text: t('CHARGE · GET CLEAR'), direction: chargeAway.subVectors(me.flight.position, first), seconds: left });
  }

  /** A charge's gel goes off at `at`, on a rock or in a borehole (see SchoolContext.blast): seen, heard, the rock it `broken`, and what it does to every hull too close. */
  blast(at: THREE.Vector3, me: Ship | null, now: number, broken: Asteroid | null = null) {
    this.effects.explosion(at, CHARGE_BLAST * 0.2, away.set(0, 0, 0));
    this.cues.hearDebris(at, CHARGE_BLAST * 0.2);
    if (broken) {
      this.cues.broke(broken);
      this.cabin.say(COMPUTER.asteroid);
    }
    for (const ship of [...this.world.ships]) {
      if (!ship.alive || ship.owner !== null) continue;
      const { hurt, shove } = blastOn(ship.flight.position.distanceTo(at) - ship.radius);
      if (!hurt) continue;
      ship.flight.velocity.addScaledVector(away.subVectors(ship.flight.position, at).normalize(), shove);
      if (ship === me) {
        this.cabin.damaged();
        this.cabin.linkHit(Math.min(1, hurt / 60), 0.5);
      }
      if (ship.structural(hurt, now) === 'destroyed') this.world.destroyed(ship, null, 'charge');
    }
  }
}
