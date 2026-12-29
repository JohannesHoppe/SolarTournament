import * as THREE from 'three';
import { cos } from '../detmath';
import { devlog } from '../devlog';
import type { Controls } from '../input/input';
import { BOOST_BEND, BOOST_KEEP, BOOST_LOOK, BOOST_NOSE, HOME_RADIUS, novaWorth, raceSpeedOf, RISKY_DARING, wantsBoost, type Bot, type Ring } from '../ship/bots';
import type { Opening } from '../ship/computer';
import { MAX_SPEED, OVERDRIVE_PUSH } from '../ship/flight';
import { LASER_RANGE, type Ship } from '../ship/ship';
import { ARENA_LIMIT } from '../world/arena';
import type { ArenaProfile } from '../world/arenas';
import type { AsteroidField, RayHit } from '../world/asteroids';
import type { Arsenal } from './arsenal';
import { COMET_WARNING } from './comet';
import type { CometPlay } from './cometplay';
import type { Flags } from './flags';
import { FLAG_RAID_SPEED, type FlagPlay } from './flagplay';
import type { Fleet } from './fleet';
import type { FleetPlay } from './fleetplay';
import type { Helm } from './helm';
import type { HookPlay } from './hooks';
import { NOVA_RADIUS, type Probes } from './items';
import { approachGate, GATE_RADIUS, type Course, type RoundMode } from './race';
import { bendRadius, type RacingLine } from './racingline';
import { markOpening } from './school';
import { FLARE_KEEP } from './survival';
import type { SurvivalPlay } from './survivalplay';
import { BOT_TORPEDO_RATE, type Weapons } from './weapons';

/** Against the President's battleships bots range out this far (units), to its orbit beyond the rocks. */
export const FLEET_HOME = ARENA_LIMIT * 0.95;
/** Bots flee a nova holder within this many of its blast's radii (see NOVA_RADIUS). */
export const NOVA_FLEE = 1.5;
/** An idle bot goes for a probe within this distance (units, 1.5 km). */
export const PROBE_LURE = 30000;
/** Under an arena's edge of its own (see Bounds) a bot keeps within this share of its radius. */
export const BOUNDS_HOME = 0.85;
/**
 * A claim-jumper (see Raiders) takes its rig for in sight when its rock is the first thing within
 * SAW_REACH (units, 10 m) past the rig's middle; it heeds a ship only within JUMPER_NOTICE of it
 * (units, 800 m) and saws on until one comes that close.
 */
export const SAW_REACH = 200;
export const JUMPER_NOTICE = 16000;
/**
 * A raider with a harpoon wants the hull he came for: farther than this from it (units, 1 km) he
 * heeds no ship and goes after it, so a clone that drifts beside him never holds him while the
 * barge flies off.
 */
export const PREY_LEASH = 20000;
/**
 * The overdrive (E): the drive's reactor dumps everything into one shove (OVERDRIVE_PUSH,
 * 200 m/s), past the tournament's limit, that puts the ship onto the crosshair's line: a ram
 * course at whatever lies there (see crosshairMark, overdriveShove). It reaches the hull over
 * OVERDRIVE_SECONDS, about 25 g that press the clone hard into its seat (see Ship.felt), and
 * leaves the main drive glowing: no thrust for
 * OVERDRIVE_DRIVE_COOLDOWN seconds, while the thrusters still turn the ship and the laser
 * still fires. It needs OVERDRIVE_RECHARGE seconds before it fires again. In a race it is a boost
 * with a risk instead (see ship/driveheat): it recharges in BOOST_RECHARGE, the drive burns on,
 * every shove heats it, and past its limit it burns out; and it never takes a ship faster than
 * BOOST_CAP (units/s, the limit plus one shove, 450 m/s), as a coil's throw never does. Bots use
 * it as Hosts do (see BotBrief.boost).
 */
export const BOOST_CAP = MAX_SPEED + OVERDRIVE_PUSH;
/** A racing bot's line ahead is measured for its boost over this much to either side of each point (units, 60 m), as the racing line measures its bends (see BotBrief.boost). */
const BEND_SPAN = 1200;
const BOOST_NOSE_COS = cos(BOOST_NOSE);
/** A racing bot never boosts with a ship this close ahead on its nose's line (units, 400 m: two seconds of the shove's gain), within twice their hit radii of it. */
export const BOOST_CLEAR = 8000;
const boostHere = new THREE.Vector3();
const boostAhead = new THREE.Vector3();
const boostBeyond = new THREE.Vector3();
const forward = new THREE.Vector3();
/** Scratch of a racer past its gate's plane (see missedGate). */
const gateOffset = new THREE.Vector3();
/** Scratch of a claim-jumper's sight of its rig (see BotBrief.sawPoint). */
const sawHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };
const sawWay = new THREE.Vector3();
const rivalOffset = new THREE.Vector3();

/**
 * A mission's raiders at a target (claim-jumpers at a rig, an ambush's, see campaign/drillhost, DrillActors.spawnJumpers):
 * their bots, the rock their rig stands on (null: a hull of the drill's), the target, how far off
 * it they hold, the hits they landed, whether they guard it instead, whether they hook, and
 * whether they spare clones or fire blanks.
 */
export interface Raiders {
  bots: Bot[];
  rock: string | null;
  rig: THREE.Vector3;
  hold: number;
  hits: number;
  guard: boolean;
  hooks: boolean;
  spares: boolean;
  blanks: boolean;
}

/**
 * A mission's rivals in their race (see campaign/drillhost, DrillActors.spawnRacers): their bots, the rings and their
 * normals, the rings' radius, the racing line through them, the laps, each rival's rings passed,
 * the side of its next ring it was on last step, its opening, and how many have finished.
 */
export interface Rivals {
  bots: Bot[];
  rings: THREE.Vector3[];
  normals: THREE.Vector3[];
  radius: number;
  line: RacingLine;
  laps: number;
  passed: number[];
  sides: number[];
  openings: Opening[];
  finished: number;
  /** They never finish a clone (see SchoolContext.spareClones). */
  spares: boolean;
}

/** Whether a racer is past its next gate's plane without having gone through it, and still moving away from it. */
export function missedGate(ship: Ship, course: Course): boolean {
  const next = course.nextGate(ship.gates);
  const normal = course.gateNormal(next, ship.ways);
  return gateOffset.subVectors(ship.flight.position, course.gatePoint(next, ship.ways)).dot(normal) > GATE_RADIUS && ship.flight.velocity.dot(normal) > 0;
}

/** The gate a racer flies for: its next, or, past that one with the lap's skip still to spend (see canSkip), the one after it. */
export function aimGate(ship: Ship, course: Course): number {
  const next = course.nextGate(ship.gates);
  return course.canSkip(ship.gates, ship.skipLap) && missedGate(ship, course) ? (next + 1) % course.count : next;
}

/** Where a racer flies for near the gate it aims at, clear of the coil's housings (see approachGate). */
export function approach(course: Course, ship: Ship, waypoint: THREE.Vector3): THREE.Vector3 {
  const next = aimGate(ship, course);
  return approachGate(course.gatePoint(next, ship.ways), course.gateNormal(next, ship.ways), GATE_RADIUS, ship.flight.position, ship.flight.velocity, ship.radius, waypoint);
}

/** Whether a ship lies on `ship`'s nose's line close ahead (see BOOST_CLEAR), where a shove along the nose would ram it. */
export function shipAhead(ship: Ship, ships: readonly Ship[]): boolean {
  const flight = ship.flight;
  const nose = flight.forward(forward);
  for (const other of ships) {
    if (other === ship || !other.alive) continue;
    const ahead = boostHere.copy(other.flight.position).sub(flight.position).dot(nose);
    if (ahead > 0 && ahead < BOOST_CLEAR && boostHere.addScaledVector(nose, -ahead).length() < (ship.radius + other.radius) * 2) return true;
  }
  return false;
}

/** The round as a bot's briefing reads it each step: the round replaces its field, ships, course, rings, modes and a mission's bots. */
export interface BriefWorld {
  readonly ships: Ship[];
  readonly field: AsteroidField;
  readonly course: Course | null;
  /** A race's gates or the bases of Capture the Flag (empty in the flight school and a job). */
  readonly rings: readonly Ring[];
  /** The flight school's (or a job's) drills: the rings a mission's race still has standing, the hulls a drill set out (see Bot.hulls). */
  readonly school: ({ readonly rings: readonly Ring[] } & NonNullable<Bot['hulls']>) | null;
  readonly probes: Pick<Probes, 'nearest'>;
  readonly fleet: Fleet | null;
  readonly survival: boolean;
  readonly flags: Flags | null;
  readonly venue: ArenaProfile;
  /** The round is fought over a world (see Spawner.overWorld): a bot glides over its ground. */
  readonly overWorld: boolean;
  readonly sunDirection: THREE.Vector3;
  /** An online round: the bots go easy on nobody. */
  readonly online: object | null;
  readonly roundMode: RoundMode;
  readonly jumpers: Raiders | null;
  readonly racers: Rivals | null;
  /** The flight school's sparring bot, and whether it may fire. */
  readonly sparring: Bot | null;
  readonly sparringArmed: boolean;
  /** How easy the bots go on a Host who keeps dying (see game/kills, Ease). */
  readonly ease: number;
}

/** The round's other plays a bot's briefing asks, and what a bot does to its ship besides flying it. */
export interface BriefParts {
  readonly arsenal: Pick<Arsenal, 'novaNear'>;
  readonly fleetPlay: Pick<FleetPlay, 'danger' | 'shade' | 'siege'>;
  readonly lastStanding: Pick<SurvivalPlay, 'flee' | 'pocketRadius' | 'pocket'>;
  readonly cometPlay: Pick<CometPlay, 'danger'>;
  readonly flagPlay: Pick<FlagPlay, 'role'>;
  readonly weapons: Pick<Weapons, 'botTorpedo' | 'botDecoy'>;
  readonly hooks: Pick<HookPlay, 'botHook'>;
  /** A ship kicks its thrusters, sideways or up or down in its own frame, and its overdrive fires along its nose (see game/helm). */
  readonly helm: Pick<Helm, 'thrusterKick' | 'shove'>;
}

/**
 * What a bot this browser runs is told and does each step as a Host's sensors and controls allow
 * (see ship/bots): on its turn alone what it looks at (its course's gate and line, a probe in
 * sight, a danger to flee, shade, its home, a siege, a raider's saw), every step a mission's
 * rival's ring, its thought, and its acts besides flying (a torpedo, the hook, a race's boost, a
 * decoy, a shove's kick).
 */
export class BotBrief {
  /** A point of its own each bot steers by: where a raider swings out before it dives through a core (see FlagPlay.raidPoint), the part of a battleship it attacks. */
  private readonly points = new Map<Bot, THREE.Vector3>();
  /** The ships a claim-jumper heeds, one list for every raider's thought, filled anew each time: a bot keeps none of it. */
  private readonly noticedShips: Ship[] = [];

  constructor(
    private readonly world: BriefWorld,
    private readonly parts: BriefParts,
    /** The dice of a bot's decisions (when it sends a torpedo). */
    private readonly chance: () => number = Math.random,
  ) {}

  /** The point of its own a bot steers by (see points). */
  point(bot: Bot) {
    return this.points.get(bot) ?? this.points.set(bot, new THREE.Vector3()).get(bot)!;
  }

  /** A new round: no bot keeps its point. */
  clear() {
    this.points.clear();
  }

  /**
   * A bot's thought this step (see Bot.think): eased as the round eases, its way at a track's
   * branch, briefed on its turn (`turn`, see Turns), a mission's rival's ring counted, the
   * sparring bot unarmed, a nova core saved for a crowd.
   */
  think(bot: Bot, turn: boolean, now: number): Controls {
    const world = this.world;
    const ship = bot.ship;
    bot.ease = world.online ? 0 : world.ease;
    // at a branch of a track, the way its daring takes (see RISKY_DARING)
    if (world.course?.branches) ship.ways = world.course.choose(ship.ways, ship.gates, bot.skills.daring >= RISKY_DARING);
    // what a bot looks at and is told of, on its turn alone: it decides on nothing else
    if (turn) this.brief(bot, ship);
    // a mission's rival races its rings, counting them every step
    if (world.racers?.bots.includes(bot)) this.raceRival(bot, world.racers);
    // a claim-jumper keeps sawing until a ship comes within JUMPER_NOTICE of it; then it fights
    const thought = bot.think(now, world.jumpers?.bots.includes(bot) && !world.jumpers.guard ? this.noticed(ship, world.jumpers) : world.ships, world.field, turn);
    // the flight school's unarmed sparring bot only flies
    if (bot === world.sparring && !world.sparringArmed) thought.fire = false;
    // a bot with a nova core saves it for a crowd of rivals or the battleship's parts, with
    // none of its own side near, and sets it off on less the longer it holds it
    bot.novaSince = ship.nova ? Math.min(bot.novaSince, now) : Infinity;
    if (thought.fire && ship.nova) {
      const siege = world.fleet?.present(world.field.clock) ? world.fleet.novaDamage(ship.flight.position) : 0;
      if (!novaWorth(ship, world.ships, NOVA_RADIUS, now - bot.novaSince, siege)) thought.fire = false;
    }
    return thought;
  }

  /** What a bot is told on its turn: what it flies through and for, a probe in sight, what it flees, its shade, its home, its siege and its pace. */
  private brief(bot: Bot, ship: Ship) {
    const world = this.world;
    const parts = this.parts;
    // a racing bot flies the course until it has finished, then it only fights
    // along the ideal line, bowed around the rock as it lies now
    // a race's gates, the bases of Capture the Flag, or the rings of a mission's race still standing
    bot.rings = world.rings.length || !world.school ? world.rings : world.school.rings;
    bot.hulls = world.school;
    const aim = world.course && ship.finish < 0 ? aimGate(ship, world.course) : -1;
    bot.through = world.course && aim >= 0 ? world.rings[world.course.ringIndex(aim, ship.ways)] : null;
    bot.waypoint = world.course && aim >= 0 ? approach(world.course, ship, world.course.lineOf(ship.ways).target(ship.flight.position, aim, ship.flight.velocity.length(), world.field, this.point(bot))) : null;
    // a probe it sees, as a Host's eyes would, not one behind rock
    bot.lure = world.probes.nearest(ship.flight.position, PROBE_LURE, world.field)?.position ?? null;
    // a nova core close by, a battleship whose reactor went critical, the plume of one
    // hunting with its stern, a solar flare's front or a comet's route: away from it, out of
    // the plume to the side, away from the sun
    const nova = parts.arsenal.novaNear(ship, NOVA_RADIUS * NOVA_FLEE)?.flight.position ?? null;
    const danger = nova ?? (world.fleet ? parts.fleetPlay.danger(ship, world.fleet) : parts.lastStanding.flee(ship));
    bot.flee = danger ?? parts.cometPlay.danger(ship, COMET_WARNING * (1 - bot.skills.daring));
    // besieging the battleship from its hull's shade, the bot cools at its hold; else, hot in a burning sun, it makes for a rock's shadow
    const holdShaded = !!world.fleet && !!bot.siege && world.field.blocked(bot.siegeHold, world.sunDirection, LASER_RANGE, true);
    bot.shade = holdShaded ? null : parts.fleetPlay.shade(ship, bot.shade, bot.siege, bot.siegeClear);
    if (devlog) bot.fleeFrom = nova ? 'nova' : danger ? (world.fleet ? 'battleship' : 'flare') : bot.flee ? 'comet' : '';
    // a bot goes out to the President's battleship on its orbit beyond the rocks, and keeps
    // to a solar flare's safe pocket; a racer follows the course out as far as it reaches (see Course.home)
    // under an edge of its own over a world, the bot keeps inside it across the ground and under its ceiling
    const bounds = world.venue.bounds;
    bot.home = bounds ? bounds.radius * BOUNDS_HOME : world.fleet ? FLEET_HOME : world.survival ? Math.min(HOME_RADIUS, parts.lastStanding.pocketRadius * FLARE_KEEP) : world.course ? world.course.home : HOME_RADIUS;
    bot.homeAt = world.survival ? parts.lastStanding.pocket : null;
    bot.flat = !!bounds;
    bot.roof = bounds?.ceiling ?? Infinity;
    bot.glide = world.overWorld;
    // a mission's raiders keep to the place they raid (it has no edge, see keepInArena)
    if (world.jumpers?.bots.includes(bot)) bot.homeAt = world.jumpers.rig;
    bot.prey = null;
    bot.siege = world.fleet ? parts.fleetPlay.siege(bot, world.fleet) : world.jumpers?.bots.includes(bot) && !world.jumpers.guard ? this.sawPoint(bot, world.jumpers) : null;
    // a race at the bot's own pace, by how good it is; a raid in Capture the Flag at the raiders'
    bot.raceSpeed = world.flags ? FLAG_RAID_SPEED : raceSpeedOf(bot.skills);
    if (world.flags) parts.flagPlay.role(bot, world.flags);
  }

  /**
   * What a bot does besides flying, unless the round's opening holds it in its clamps: a
   * torpedo now and then at its target locked, or a part of the battleship it attacks (never
   * the flight school's sparring bot's), unless one of its own side is in the way; its hook; a
   * race's boost; a decoy at a torpedo; the thrusters' kick of a shove.
   */
  act(bot: Bot, clamped: boolean, dt: number, now: number) {
    const world = this.world;
    const ship = bot.ship;
    if (!clamped && bot !== world.sparring && (bot.target || bot.siege) && ship.torpedoes > 0 && this.chance() < dt * BOT_TORPEDO_RATE) {
      if (this.parts.weapons.botTorpedo(bot)) devlog?.add({ kind: 'act', t: now, ship: ship.name, act: 'torpedo', detail: bot.target?.name ?? 'battleship' });
    }
    if (!clamped) this.parts.hooks.botHook(bot, dt, now);
    if (!clamped && world.course && !world.school && world.roundMode === 'race') this.boost(bot, world.course, now);
    if (!clamped && ship.decoys > 0) this.parts.weapons.botDecoy(ship, dt);
    if (bot.shove && !clamped) this.parts.helm.thrusterKick(ship, bot.shove);
  }

  /**
   * A racing bot's boost (see wantsBoost): ready, its nose on its flight and on its line ahead,
   * the line straight for BOOST_LOOK seconds at the boost's top speed (its bends measured over
   * BEND_SPAN either way, as the racing line's are), the drive's heat to spare; it shoves along
   * its nose, as a Host does, and keeps the speed a while.
   */
  boost(bot: Bot, course: Course, now: number) {
    const ship = bot.ship;
    const flight = ship.flight;
    const field = this.world.field;
    const speed = flight.velocity.length();
    if (!ship.alive || ship.finish >= 0 || !ship.perks.overdrive || now < ship.overdriveReadyAt || speed < 1) return;
    const line = course.lineOf(ship.ways);
    const s = line.progress(flight.position, course.nextGate(ship.gates), 0);
    const nose = flight.forward(forward);
    const along = line.clear(s + BEND_SPAN, field, boostAhead).sub(line.clear(s, field, boostHere)).normalize();
    const aligned = nose.dot(flight.velocity) > BOOST_NOSE_COS * speed && nose.dot(along) > BOOST_NOSE_COS;
    if (!aligned || !wantsBoost(bot.skills.daring, true, true, speed, ship.driveHeat.read(now))) return;
    // never into a ship on the nose's line close ahead (the grid's row in front at the start): the shove would ram it
    if (shipAhead(ship, this.world.ships)) return;
    let straight = true;
    for (let at = s + BEND_SPAN; at < s + BOOST_LOOK * BOOST_CAP && straight; at += BEND_SPAN) {
      straight = bendRadius(line.clear(at - BEND_SPAN, field, boostHere), line.clear(at, field, boostAhead), line.clear(at + BEND_SPAN, field, boostBeyond)) >= BOOST_BEND;
    }
    if (!straight) return;
    this.parts.helm.shove(ship, null);
    bot.boostUntil = now + BOOST_KEEP;
  }

  /**
   * Where a claim-jumper saws at its rig (see Raiders): it holds its distance off the rig on its
   * own side, and has it in sight when the first thing its beam would meet is the rig's rock.
   */
  private sawPoint(bot: Bot, jumpers: Raiders): THREE.Vector3 {
    const from = bot.ship.flight.position;
    bot.siegeHold.subVectors(from, jumpers.rig).normalize().multiplyScalar(jumpers.hold).add(jumpers.rig);
    sawWay.subVectors(jumpers.rig, from);
    const distance = sawWay.length();
    const first = this.world.field.raycast(from, sawWay.divideScalar(Math.max(distance, 1)), distance + SAW_REACH, false, sawHit);
    // a rig: its rock is the first thing in the way; a hull of the drill's: no rock before it
    bot.siegeClear = jumpers.rock !== null ? first?.asteroid?.id === jumpers.rock : !first;
    return jumpers.rig;
  }

  /** The ships a claim-jumper heeds: itself, and the others within JUMPER_NOTICE of it, none while a harpooner's prey gets away from him (see PREY_LEASH). */
  private noticed(jumper: Ship, raiders: Raiders): Ship[] {
    const near = this.noticedShips;
    near.length = 0;
    const chasing = raiders.hooks && jumper.flight.position.distanceTo(raiders.rig) > PREY_LEASH;
    for (const ship of this.world.ships) if (ship === jumper || (!chasing && ship.flight.position.distanceTo(jumper.flight.position) < JUMPER_NOTICE)) near.push(ship);
    return near;
  }

  /**
   * A mission's rival in its race (see Rivals): it flies the racing line to its next ring and
   * through it, counts a ring when it crosses the ring's plane inside it, and once it has flown
   * every lap it is done and loiters.
   */
  private raceRival(bot: Bot, racers: Rivals) {
    const i = racers.bots.indexOf(bot);
    const total = racers.rings.length * racers.laps;
    if (racers.passed[i] >= total) {
      bot.through = bot.waypoint = null;
      return;
    }
    const k = racers.passed[i] % racers.rings.length;
    const flight = bot.ship.flight;
    const side = rivalOffset.subVectors(flight.position, racers.rings[k]).dot(racers.normals[k]);
    const before = racers.sides[i];
    racers.sides[i] = side;
    if (Number.isFinite(before) && before < 0 !== side < 0 && rivalOffset.addScaledVector(racers.normals[k], -side).length() < racers.radius) {
      racers.passed[i]++;
      racers.sides[i] = NaN;
      if (racers.passed[i] >= total) racers.finished++;
      return;
    }
    bot.through = markOpening(racers.rings[k], racers.normals[k], racers.radius, racers.openings[i]);
    const ahead = racers.line.target(flight.position, k, flight.velocity.length(), this.world.field, this.point(bot));
    bot.waypoint = approachGate(racers.rings[k], racers.normals[k], racers.radius, flight.position, flight.velocity, bot.ship.radius, ahead);
    bot.raceSpeed = raceSpeedOf(bot.skills);
  }
}
