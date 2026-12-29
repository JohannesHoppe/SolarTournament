import * as THREE from 'three';
import { exp } from '../detmath';
import { devlog, type BlastEvent } from '../devlog';
import { t } from '../i18n/i18n';
import { ANNOUNCER_FLEET, COMPUTER } from '../music/lines';
import { hash, textSeed } from '../music/songs';
import type { Online } from '../net/online';
import { JINK_MEMORY, SIEGE_DISTANCE, type Bot } from '../ship/bots';
import { LASER_RANGE, RADIATE, SUN_ABSORB, type Ship } from '../ship/ship';
import type { AsteroidField } from '../world/asteroids';
import { blastEnergy, blastTime } from './blasts';
import type { Comet } from './comet';
import { BATTERY_DAMAGE, BATTERY_RANGE, batteryChance, type Fleet, FLEET_HIT_POINTS, PLUME_BURN as FLEET_PLUME_BURN, PLUME_HEAT as FLEET_PLUME_HEAT, SINK_BLAST, SINK_POINTS, SINK_SECONDS, ZONE_NAMES, ZONE_POINTS, type FleetEvent, type FleetWeapon } from './fleet';
import type { Moment } from './moments';
import type { Cabin, Destroyed, Sparks } from './ports';
import { DECIDED_SECONDS } from './roundclock';

/** The beams of the President's batteries: red, the regime's neon. */
export const BATTERY_COLOR = new THREE.Color(1, 0.1, 0.15);
/** Bots keep this far clear of the plume of a battleship hunting with its stern (units, 100 m). */
export const PLUME_MARGIN = 2000;
/** A bot the sun burns (see FleetPlay.shade) heads for a rock's shadow once its heat passes SHADE_HOT (of 100), to a point SHADE_OFF (units, 75 m) beyond the rock's far side from the sun, and stays until it has cooled to SHADE_COOL. */
export const SHADE_HOT = 70;
export const SHADE_COOL = 25;
export const SHADE_OFF = 1500;
/** A bot besieging the battleship under a burning sun takes the shadow of a rock within SHADE_FIGHT (units, 1 km, its reach to fire) of the part it attacks before a nearer one, and fights on from there while it sees the part (see FleetPlay.shade). */
export const SHADE_FIGHT = 20000;
/** How far off the battleship along the sun a bot under a burning sun reckons its siege from (units, 50 km): its shadow side. */
export const SHADE_FAR = 1000000;
/** The sides a bot under a burning sun reckons its siege from: the battleship's shadow side, and the sun's side, where a rock beside its lane may shade it (see FleetPlay.siege). */
const SIEGE_SIDES = [-1, 1] as const;

const scratch = new THREE.Vector3();
const forward = new THREE.Vector3();
/** Where a battery's beam starts. */
const muzzle = new THREE.Vector3();
/** Where a bot under a burning sun comes at the battleship from, far on its shadow side, and a hold tried there (see siege). */
const siegeShade = new THREE.Vector3();
/** Scratch: a rock's shadow spot reckoned in FleetPlay.shade. */
const shadeSpot = new THREE.Vector3();
const siegeFrom = new THREE.Vector3();
const siegeProbe = new THREE.Vector3();
/** The part of the battleship the HUD marks, how far a battery's beam misses, and the point of the plume a bot flies away from. */
const fleetGoal = new THREE.Vector3();
const missBy = new THREE.Vector3();
/** A ship's change of motion across the line to the battleship, gravity's pull and that line (see trackJinks, fireBattery). */
const jinkStep = new THREE.Vector3();
const jinkPull = new THREE.Vector3();
const jinkLine = new THREE.Vector3();
const plumeAxis = new THREE.Vector3();

/** The round as the President's Fleet reads it each time: the round replaces its ships, own ship, field and battleship. */
export interface FleetWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  readonly drone: Ship | null;
  readonly roundOver: boolean;
  readonly roundId: number;
  readonly online: Pick<Online, 'isLead' | 'sendFleetHit'> | null;
  readonly field: AsteroidField;
  readonly fleet: Fleet | null;
  readonly comets: readonly Comet[];
  /** Where the camera is: the battleship's hangar deck is drawn in full only near it. */
  readonly eye: THREE.Vector3;
  /** Towards the sun (see world/space). */
  readonly sunDirection: THREE.Vector3;
  /** The point of its own a bot steers by, kept for it (a raider's swing, a racer's aim, a part of the battleship). */
  botPoint(bot: Bot): THREE.Vector3;
  /** A battery fires (see FleetPlay.fireBattery): reached through the game, which a browser test replaces. */
  fireBattery(fleet: Fleet, zone: number, shot: number): void;
  readonly destroyed: Destroyed;
}

/** What only the game does and shows of the President's Fleet: the rams sent, the beams and their hits, the plume's heat and alarm, the broadcast, the HUD's marks, the sinking's blast. */
export interface FleetCues {
  /** What the battleship's hull rammed aside, for the other browsers (see FieldLink.rams). */
  rams(fleet: Fleet): void;
  /** A battery's beam on screen and in the kill cam. */
  beam(origin: THREE.Vector3, end: THREE.Vector3, color: THREE.Color): void;
  /** A battery's beam hit a ship this browser runs (see Combat.applyLaserHit). */
  laserHit(ship: Ship, origin: THREE.Vector3, direction: THREE.Vector3, distance: number): void;
  /** Hot plasma on a hull: `heat` and `hull` per second at full `strength` (see Environment.burn in game/environment). */
  burn(ship: Ship, strength: number, heat: number, hull: number, dt: number, now: number): void;
  /** The own ship in the plume (see Environment.plumeAlarm in game/environment). */
  plumeAlarm(strength: number, text: string, drive: THREE.Vector3): void;
  /** The announcer calls a line, or one of several. */
  announce(lines: string | readonly string[]): void;
  /** Points at a point of the world (see Hud.popup). */
  popup(point: THREE.Vector3, text: string): void;
  /** The own pilot's hit marker. */
  hit(): void;
  /** The word of a hit where it landed (see Combat.landed). */
  landed(point: THREE.Vector3, word: string): void;
  /** An explosion's debris on the own hull (see Combat.hearDebris). */
  hearDebris(position: THREE.Vector3, size: number): void;
  /** Runs `run` this many seconds of round time from now. */
  cue(seconds: number, run: () => void): void;
  /** The shell of a blast (see RoundFx.shockwave in view/roundfx). */
  shockwave(position: THREE.Vector3): void;
  /** The rock a big blast breaks (see Arsenal.blastRock). */
  blastRock(position: THREE.Vector3, energy: number, at: number, cause: BlastEvent['cause']): void;
  /** The own pilot sees a big blast (see Arsenal.witnessBlast). */
  witnessBlast(position: THREE.Vector3, reach: number, rate: number, sound?: string): void;
  /** The own pilot's big moment (see Broadcast.moment). */
  moment(moment: Moment): void;
  /** A distance as the HUD writes it. */
  distance(units: number): string;
  /** The mode's plate on the HUD and the waypoint where to fly (null: none). */
  plate(step: string, text: string, goal: THREE.Vector3 | null, label?: string): void;
}

/**
 * The President's Fleet as a round plays it: the battleship flown or followed, its batteries'
 * fire, its plume, its hits, phases and sinking, what a bot does against it, and the mode's plate.
 */
export class FleetPlay {
  /** Whether the battleship's coming has been announced, and the phase it was in. */
  private called = false;
  /** Whether its straying out of the arena has been paid and called. */
  private strayed = false;
  private phase = 1;
  /** Every ship as the battleship's fire control tracks it: its velocity a step ago and how hard it jinks (see trackJinks). */
  private readonly jinks = new Map<Ship, { velocity: THREE.Vector3; jink: number }>();

  constructor(
    private readonly world: FleetWorld,
    private readonly sparks: Pick<Sparks, 'sparks' | 'explosion'>,
    private readonly cabin: Pick<Cabin, 'flash' | 'say' | 'beep'>,
    private readonly cues: FleetCues,
  ) {}

  /** A new battleship: its coming not called yet, in its first phase. */
  reset() {
    this.called = this.strayed = false;
    this.phase = 1;
  }

  /** A ship gone from the round: its track goes with it. */
  forget(ship: Ship) {
    this.jinks.delete(ship);
  }

  /** How hard the fire control sees `ship` jink (units/s², see trackJinks); 0 for one not tracked yet. */
  jinkOf(ship: Ship): number {
    return this.jinks.get(ship)?.jink ?? 0;
  }

  /**
   * The President's Fleet as it runs: the lead browser (or a solo round) flies the battleship,
   * the others glide after it; every browser fires its batteries, burns the ships it runs in
   * its plume, and calls what it does.
   */
  play(fleet: Fleet, dt: number, now: number) {
    const world = this.world;
    const clock = world.field.clock;
    for (const ship of world.ships) ship.team = 0;
    if (!world.online || world.online.isLead) fleet.lead(dt, clock, world.ships, world.comets);
    else fleet.glide(dt);
    // what its hull rammed aside, for the other browsers
    this.cues.rams(fleet);
    fleet.update(clock, now);
    this.settleBreaks(fleet);
    fleet.view(world.eye);
    const held = fleet.held;
    this.trackJinks(fleet, dt);
    for (const { zone, shot } of fleet.firing(clock)) world.fireBattery(fleet, zone, shot);
    if (devlog && fleet.held > held) devlog.add({ kind: 'fleet', t: Math.round(world.time), event: 'shot', ship: 'held', part: 'battery', zone: -1, weapon: null, count: fleet.held - held });
    // what the sun burnt into its parts and its rams broke of them (the lead's count, which the others take from its state)
    this.unshot(fleet, fleet.burns, 'sun');
    this.unshot(fleet, fleet.rammed, 'ram');
    for (const ship of world.ships) {
      if (ship.owner !== null || !ship.alive) continue;
      const plume = fleet.plumeAt(ship.flight.position, ship.radius);
      if (plume <= 0) continue;
      this.cues.burn(ship, plume, FLEET_PLUME_HEAT, FLEET_PLUME_BURN, dt, now);
      if (ship === world.me) this.cues.plumeAlarm(plume, t("BATTLESHIP'S PLUME · GET OUT"), fleet.root.position);
    }
    if (fleet.present(clock) && !this.called) {
      this.called = true;
      this.cues.announce(ANNOUNCER_FLEET.arrives);
      this.cabin.say(COMPUTER.battleship, 'urgent');
      this.cabin.flash(now, t('Battleship · take out its batteries'), 4);
    }
    if (fleet.strayed && this.called && !this.strayed) this.stray();
    // the battleship's phases, called once each, wherever the hits that changed it came from
    if (fleet.present(clock) && fleet.phase > this.phase) {
      this.phase = fleet.phase;
      this.cues.announce(fleet.phase === 2 ? ANNOUNCER_FLEET.plume : ANNOUNCER_FLEET.open);
      this.cabin.say(fleet.phase === 2 ? COMPUTER.fleetPlume : COMPUTER.reactorOpen, 'urgent');
    }
  }

  /**
   * The points for breaking a part (ZONE_POINTS), once its breaker is decided (see Fleet.settle):
   * the lead browser, or a solo round, by the order its hits came in, every other browser by
   * the lead's word; each browser pays the ships it runs.
   */
  private settleBreaks(fleet: Fleet) {
    const world = this.world;
    for (const { zone, by } of fleet.settle(!world.online || world.online.isLead)) {
      const ship = world.ships.find((s) => s.id === by);
      if (!ship || ship.owner !== null || world.roundOver) continue;
      const kind = fleet.zones[zone].kind;
      ship.score += ZONE_POINTS[kind];
      if (ship.isLocal) this.cues.popup(fleet.zoneAt(zone), `+${ZONE_POINTS[kind]}`);
    }
  }

  /** Hits on the battleship's parts without a shooter (pairs of part and hits: the sun's burns, its rams), counted and the list emptied. */
  private unshot(fleet: Fleet, hits: number[], weapon: 'sun' | 'ram') {
    for (let i = 0; i < hits.length; i += 2) {
      const zone = hits[i];
      devlog?.add({ kind: 'fleet', t: Math.round(this.world.time), event: 'hit', ship: null, part: fleet.zones[zone].kind, zone, weapon, count: hits[i + 1] });
      this.events(fleet.hit(zone, hits[i + 1]), null);
    }
    hits.length = 0;
  }

  /**
   * The batteries' fire control tracks every ship: how hard it changes its motion across the
   * line to the battleship (units/s², smoothed over JINK_MEMORY as a bot senses its target's,
   * see batteryChance), gravity's share taken out, which the fire control reckons with.
   */
  private trackJinks(fleet: Fleet, dt: number) {
    if (dt <= 0) return;
    for (const ship of this.world.ships) {
      const track = this.jinks.get(ship);
      if (!track) {
        this.jinks.set(ship, { velocity: ship.flight.velocity.clone(), jink: 0 });
        continue;
      }
      // the change of its velocity in the step, what gravity gave it taken out, across the line to the battleship
      jinkStep.subVectors(ship.flight.velocity, track.velocity);
      track.velocity.copy(ship.flight.velocity);
      if (!ship.alive) {
        track.jink = 0;
        continue;
      }
      jinkStep.addScaledVector(this.world.field.gravity(ship.flight.position, jinkPull), -dt);
      jinkLine.subVectors(ship.flight.position, fleet.position).normalize();
      jinkStep.addScaledVector(jinkLine, -jinkStep.dot(jinkLine));
      track.jink += (jinkStep.length() / dt - track.jink) * (1 - exp(-dt / JINK_MEMORY));
    }
  }

  /**
   * A battery fires at the nearest ship it sees in range. Whether it hits follows from the
   * shot's number and the target's jinking, the swing of its line of sight and its distance
   * (see batteryChance), much the same on every browser; the browser that runs the target takes
   * the damage.
   */
  fireBattery(fleet: Fleet, zone: number, shot: number) {
    const world = this.world;
    const origin = fleet.zoneAt(zone, muzzle);
    let target: Ship | null = null;
    let distance = BATTERY_RANGE;
    for (const ship of world.ships) {
      if (!ship.alive || world.time < ship.protectedUntil) continue;
      const d = ship.flight.position.distanceTo(origin);
      if (d < distance && fleet.sees(zone, ship.flight.position, world.field)) {
        target = ship;
        distance = d;
      }
    }
    if (!target) return;
    fleet.shotHeat(zone);
    devlog?.add({ kind: 'fleet', t: Math.round(world.time), event: 'shot', ship: fleet.sunlit[zone] ? 'sun' : 'shade', part: 'battery', zone, weapon: null, count: 1 });
    const roll = hash(textSeed(target.id), shot, zone) / 0x100000000;
    // the swing of its line of sight: its velocity against the battleship's, across the line, over the distance
    jinkLine.subVectors(target.flight.position, origin).divideScalar(Math.max(distance, 1));
    jinkStep.subVectors(target.flight.velocity, fleet.velocity);
    const crossing = jinkStep.addScaledVector(jinkLine, -jinkStep.dot(jinkLine)).length() / Math.max(distance, 1);
    const hit = roll < batteryChance(this.jinks.get(target)?.jink ?? 0, crossing, distance);
    const end = scratch.copy(target.flight.position);
    // a miss goes past the target, by a few of its radii
    if (!hit) end.add(missBy.set(hash(shot, zone, 1) / 0x100000000 - 0.5, hash(shot, zone, 2) / 0x100000000 - 0.5, hash(shot, zone, 3) / 0x100000000 - 0.5).setLength(target.radius * 4));
    this.cues.beam(origin, end, BATTERY_COLOR);
    if (!hit || target.owner !== null) return;
    this.cues.laserHit(target, origin, forward.subVectors(end, origin).normalize(), distance);
    if (target.alive && target.structural(BATTERY_DAMAGE, world.time) === 'destroyed') world.destroyed(target, null, 'battery');
  }

  /**
   * An own ship's laser (one hit), torpedo (TORPEDO_HITS) or nova core (by its distance, see
   * Fleet.novaHits) hit a part of the battleship: every browser counts it; the shooter scores
   * each hit the part counts (see Fleet.counted) and the part it breaks.
   */
  hit(fleet: Fleet, zone: number, shooter: Ship, point: THREE.Vector3, count = 1, weapon: FleetWeapon = 'laser') {
    const world = this.world;
    this.sparks.sparks(point, shooter.color, 60);
    if (world.roundOver) return;
    world.online?.sendFleetHit(zone, world.roundId, shooter, count, weapon === 'nova');
    shooter.score += FLEET_HIT_POINTS * fleet.counted(zone, count);
    devlog?.add({ kind: 'fleet', t: world.time, event: 'hit', ship: shooter.name, part: fleet.zones[zone].kind, zone, weapon, count });
    if (shooter.isLocal) {
      this.cues.hit();
      this.cabin.beep(1320, 0.06);
      this.cues.landed(point, t(ZONE_NAMES[fleet.zones[zone].kind]).toUpperCase());
    }
    this.events(fleet.hit(zone, count, shooter.id), shooter);
  }

  /** Another browser's ship hit a part of the battleship (see hit). */
  remoteHit(zone: number, round: number, shooter: Ship, count: number) {
    const world = this.world;
    // a hit of another round was on another battleship
    if (world.fleet && round === world.roundId && !world.roundOver) this.events(world.fleet.hit(zone, count, shooter.id), shooter);
  }

  /** What a bot of the President's Fleet flies away from: the battleship going up close by, or the plume of one hunting with its stern. */
  danger(ship: Ship, fleet: Fleet): THREE.Vector3 | null {
    if (fleet.dying(this.world.field.clock)) return ship.flight.position.distanceTo(fleet.position) < SINK_BLAST * 1.5 ? fleet.position : null;
    return fleet.plumeNear(ship.flight.position, ship.radius + PLUME_MARGIN, plumeAxis);
  }

  /** What the battleship's hits set off: a part breaking (its points settled by the lead's word, see settleBreaks), a new phase, the ship going down. */
  events(events: FleetEvent[], shooter: Ship | null) {
    const world = this.world;
    const fleet = world.fleet!;
    for (const event of events) {
      if (event.kind === 'broken') {
        const kind = fleet.zones[event.zone].kind;
        devlog?.add({ kind: 'fleet', t: Math.round(world.time), event: 'broken', ship: shooter?.name ?? null, part: kind, zone: event.zone, weapon: null, count: 0 });
        this.sparks.explosion(event.position, 1500, fleet.velocity);
        this.cues.hearDebris(event.position, 1500);
        this.cabin.flash(world.time, t('{part} destroyed', { part: t(ZONE_NAMES[kind]) }), 2);
      } else if (event.kind === 'sunk') {
        // the reactor goes critical; SINK_SECONDS later the battleship goes up
        const position = event.position.clone();
        const fallback = world.field.clock + SINK_SECONDS;
        // the sinking counts from here, so a round that ends before the blast still pays it
        if (!world.roundOver) for (const ship of world.ships) if (ship.owner === null && ship !== world.drone) ship.score += SINK_POINTS;
        devlog?.add({ kind: 'fleet', t: Math.round(world.time), event: 'sunk', ship: shooter?.name ?? null, part: 'reactor', zone: -1, weapon: null, count: 0 });
        this.cabin.say(COMPUTER.reactorCritical, 'urgent');
        this.cabin.flash(world.time, t('Reactor critical · get clear · {distance}', { distance: this.cues.distance(SINK_BLAST) }), SINK_SECONDS);
        // where and when the lead's battleship went down, as its state told it by then
        this.cues.cue(SINK_SECONDS, () => {
          const blast = world.fleet?.goesUp() ?? { position, at: fallback };
          this.sinkBlast(blast.position, blast.at);
        });
      }
    }
  }

  /**
   * The battleship goes up: every ship this browser runs within SINK_BLAST goes with it; the rock in it breaks at field time `at`.
   */
  private sinkBlast(position: THREE.Vector3, at: number) {
    const world = this.world;
    const now = world.time;
    this.sparks.explosion(position, 12000, scratch.set(0, 0, 0));
    this.cues.shockwave(position);
    this.cues.announce(ANNOUNCER_FLEET.sunk);
    this.cues.blastRock(position, blastEnergy(SINK_BLAST), blastTime(at), 'sink');
    for (const ship of [...world.ships]) {
      if (ship.owner !== null || ship === world.drone) continue;
      if (!ship.alive || ship.flight.position.distanceTo(position) > SINK_BLAST) continue;
      if (!world.field.lineOfSight(position, ship.flight.position, Infinity)) continue;
      ship.protectedUntil = Math.min(ship.protectedUntil, now);
      if (ship.structural(Infinity, now) === 'destroyed') world.destroyed(ship, null, 'blast');
    }
    this.cabin.flash(now, t('Battleship down · the round is yours · +{points}', { points: SINK_POINTS }), DECIDED_SECONDS);
    this.cues.witnessBlast(position, SINK_BLAST * 3, 0.85, 'nova');
    this.cues.moment('sunk');
  }

  /** The battleship drifted out of the arena without drives: it has lost, and every ship this browser runs is paid as for sinking it, once. A browser that came later saw no fight and pays nothing. */
  private stray() {
    const world = this.world;
    this.strayed = true;
    devlog?.add({ kind: 'fleet', t: Math.round(world.time), event: 'strayed', ship: null, part: 'drive', zone: -1, weapon: null, count: 0 });
    if (world.roundOver) return;
    for (const ship of world.ships) if (ship.owner === null && ship !== world.drone) ship.score += SINK_POINTS;
    this.cues.announce(ANNOUNCER_FLEET.strayed);
    this.cabin.flash(world.time, t('Battleship adrift · the round is yours · +{points}', { points: SINK_POINTS }), DECIDED_SECONDS);
  }

  /** The part of the battleship a bot attacks: the nearest it can hurt; none while the battleship is away. */
  siege(bot: Bot, fleet: Fleet): THREE.Vector3 | null {
    const world = this.world;
    const field = world.field;
    const sun = world.sunDirection;
    if (!fleet.present(field.clock)) return null;
    // under a sun that burns, the nearest part it can hold off in shade (the hull's own, coming at it
    // from its shadow side, or a rock's beside its lane, coming at it from the sun's side), out of
    // its drive plume and in sight of the part
    const burns = bot.ship.sunlight * SUN_ABSORB > RADIATE;
    // and once the reactor is open, it alone: only it sinks the ship, and time out in such a sun is
    // too dear to spend on the drives
    const core = burns && fleet.phase === 3 ? (part: number) => fleet.zones[part].kind === 'reactor' : undefined;
    let zone = -1;
    let from: THREE.Vector3 = bot.ship.flight.position;
    if (burns) {
      let nearest = Infinity;
      for (const side of SIEGE_SIDES) {
        const point = siegeShade.copy(fleet.position).addScaledVector(sun, side * SHADE_FAR);
        const shaded = (part: number) => (!core || core(part)) && field.blocked(fleet.siegeFrom(part, point, SIEGE_DISTANCE, siegeProbe), sun, LASER_RANGE, true) && fleet.plumeAt(siegeProbe, bot.ship.radius) === 0 && fleet.inSight(part, siegeProbe, field);
        const found = fleet.nearestZone(bot.ship.flight.position, shaded);
        if (found < 0) continue;
        const distance = fleet.siegeFrom(found, point, SIEGE_DISTANCE, siegeProbe).distanceTo(bot.ship.flight.position);
        if (distance < nearest) {
          nearest = distance;
          zone = found;
          from = siegeFrom.copy(point);
        }
      }
    }
    if (zone < 0) {
      zone = fleet.nearestZone(bot.ship.flight.position, core);
      from = bot.ship.flight.position;
    }
    if (zone < 0) return null;
    // where it shows itself, and whether it does from where the bot is, as a pilot sees it
    fleet.siegeFrom(zone, from, SIEGE_DISTANCE, bot.siegeHold);
    bot.siegeClear = fleet.inSight(zone, bot.ship.flight.position, field);
    return fleet.zoneAt(zone, world.botPoint(bot));
  }

  /**
   * Where a ship sunlight burns (its radiators cannot shed the sun's heat, the Corona's, see
   * Ship.sunExcess) finds shade: SHADE_OFF beyond the far side of the rock nearest it from the sun,
   * once its heat passes SHADE_HOT in the sun, and kept (`seeking`, the point it had) until it has
   * cooled to SHADE_COOL in the shadow; null otherwise. A bot besieging a part of the battleship
   * (`part`) takes the shadow of a rock within SHADE_FIGHT of it before a nearer one, and stays
   * in that shadow past cooling while it sees the part from there (`clear`): cover it fights from.
   */
  shade(ship: Ship, seeking: THREE.Vector3 | null, part: THREE.Vector3 | null = null, clear = false): THREE.Vector3 | null {
    if (ship.sunlight * SUN_ABSORB <= RADIATE) return null;
    const cover = !!seeking && !!part && clear && seeking.distanceTo(part) < SHADE_FIGHT;
    if (!cover && (seeking ? ship.heat < SHADE_COOL : ship.inShadow || ship.heat < SHADE_HOT)) return null;
    if (cover) return seeking;
    const sun = this.world.sunDirection;
    const into = seeking ?? new THREE.Vector3();
    let nearest: { radius: number; object: THREE.Object3D } | null = null;
    let best = Infinity;
    for (const rock of this.world.field.asteroids.values()) {
      if (rock.ground) continue;
      // a rock whose shadow reaches the part attacked counts as nearer than any other
      const spot = shadeSpot.copy(rock.object.position).addScaledVector(sun, -(rock.radius + SHADE_OFF));
      const distance = spot.distanceToSquared(ship.flight.position) - (part && spot.distanceTo(part) < SHADE_FIGHT ? SHADE_FAR * SHADE_FAR : 0);
      if (distance < best) {
        best = distance;
        nearest = rock;
      }
    }
    if (!nearest) return null;
    return into.copy(nearest.object.position).addScaledVector(sun, -(nearest.radius + SHADE_OFF));
  }

  /** The President's Fleet in the HUD: the battleship, what is left of it, and where to fly; returns that point for the crosshair. */
  show(fleet: Fleet, me: Ship): THREE.Vector3 | null {
    const clock = this.world.field.clock;
    const step = t("The President's Fleet");
    if (!fleet.present(clock)) {
      const text = fleet.strayed
        ? t('Battleship adrift · the Hosts win')
        : fleet.down
        ? fleet.sunk(clock)
          ? t('Battleship down · the Hosts win')
          : t('Reactor critical · get clear')
        : t('The battleship comes in {seconds} s', { seconds: Math.max(0, Math.ceil(fleet.arrivesAt - clock)) });
      this.cues.plate(step, text, null);
      return null;
    }
    const total = (kind: string) => fleet.zones.filter((zone) => zone.kind === kind).length;
    const parts = { batteries: fleet.batteries, allBatteries: total('battery'), drives: fleet.drives, allDrives: total('drive') };
    const text =
      fleet.lost
        ? t('Its drives are gone · it drifts off and loses · batteries {batteries}/{allBatteries}', parts)
        : fleet.phase === 3
        ? t('Sink it before the time runs out · batteries {batteries}/{allBatteries} · drives {drives}/{allDrives} · reactor open', parts)
        : t('Sink it before the time runs out · batteries {batteries}/{allBatteries} · drives {drives}/{allDrives} · reactor sealed', parts);
    const zone = fleet.nearestZone(me.flight.position);
    const goal = zone < 0 ? fleet.position : fleet.zoneAt(zone, fleetGoal);
    this.cues.plate(step, text, goal, zone < 0 ? t('Battleship') : t(ZONE_NAMES[fleet.zones[zone].kind]));
    return goal;
  }

  /** A part of the battleship as another browser names it, where it is now; null while the battleship is away. */
  zoneAt(zone: number): THREE.Vector3 | null {
    const fleet = this.world.fleet;
    return fleet?.present(this.world.field.clock) && zone < fleet.zones.length ? fleet.zoneAt(zone, new THREE.Vector3()) : null;
  }

  /** The hits another browser's nova core dealt a part of the battleship at `distance` (see Fleet.novaHit). */
  novaHit(zone: number, distance: number): number {
    const fleet = this.world.fleet;
    return fleet && zone < fleet.zones.length ? fleet.novaHit(zone, distance) : 0;
  }
}
