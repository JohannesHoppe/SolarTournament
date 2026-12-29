import * as THREE from 'three';
import { IDLE, type Controls } from '../input/input';
import { Bot, evenSkills, RACE_SPEED } from '../ship/bots';
import { MAIN_THRUST, RCS_THRUST, type Ground } from '../ship/flight';
import { outside } from '../game/environment';
import { firstHull, LASER_RANGE, type Ship } from '../ship/ship';
import { approachGate } from '../game/race';
import { BOT_DECOY_AT, DECOY_LURE } from '../game/decoys';
import { PIPE_BORE, PIPE_TUBE, RING_RADIUS } from '../game/school';
import { RacingLine } from '../game/racingline';
import { exp } from '../detmath';
import { altitudeIn, finHold, heatSpeed, REACTOR_WASTE } from '../world/air';
import type { RayHit } from '../world/asteroids';
import type { Hands, Host, JobWorld } from './jobs';

/**
 * The simulated Host of the campaign's jobs (see jobs.ts): a pilot of middling skill (0.5, as
 * CLAUDE.md's plausibility rule asks) whose hands go through the flight model, never into the
 * ship's position or the drill's state. It reads what the HUD shows: the drill's marker, the
 * rings set out in space, the ships about it; and does what the drill's keys ask: flies to the
 * marker and holds there, flies a course of rings as a racing bot does, fights what is hostile as
 * a bot of its skill does. A drill that asks for a maneuver of its own has a behavior here (see
 * BEHAVIORS), keyed by the job and the drill's place in it.
 */

/** The Host's skill: what a Host is asked to fly, a middling bot must manage. */
export const HOST_SKILL = 0.5;

/**
 * Who flies a job (see host): the middling Host of the plausibility rule, or a casual one (the
 * story's gate for a Host who plays now and then, see jobsuite's CASUAL): skill 0.3, hands slower
 * on the stick, flying by the drill's marker alone with no knack of its own for a drill (see
 * CASUAL_DROPS in jobbehaviors), and taking the easing a drill offers once it failed often enough
 * (see Drill.ease), where the middling Host never does.
 */
export interface Profile {
  skill: number;
  /** How long the hand takes to move the stick, drive and thrusters where it wants them (s). */
  hand: number;
  takesEasing: boolean;
}
/** How far a Host's hand is quicker or slower than its profile's from one flight to the next, as a share: a job without a fight throws no other dice, so without it every seed would be the same flight. */
const HAND_VARIES = 0.15;
export const MIDDLING: Profile = { skill: HOST_SKILL, hand: 0.2, takesEasing: false };
export const CASUAL: Profile = { skill: 0.3, hand: 0.3, takesEasing: true };
/** The speed it cruises at between points (units/s, 125 m/s), as a bot roams. */
const CRUISE = 2500;
/** It reckons with this share of the drive's push for stopping, and starts its stop this far early (units, 15 m), for the turn round. */
const STOP_SHARE = 0.45;
const STOP_PAD = 300;
const TURN_ROUND = 0.6;
/** A velocity off by more than this is burnt away with the drive, the nose turned into it; less, the thrusters trim it (units/s). */
const BURN_OFF = 400;
/** The drive burns once the nose points within this of where it should (rad). */
const BURN_CONE = 0.3;
/** It lays a fresh way round the rock to a point that moved more than this (units), or this often (s). */
const RELAY = 4000;
const RELAY_SECONDS = 2;
/** Near a point it flies straight at it (units). */
const NEAR = 3000;
/** In an air it keeps under this share of the speed that heats the hull faster than it cools (see world/air). */
const AIR_MARGIN = 0.8;
/** In the air it never crawls slower than this (units/s, 20 m/s), however hot: crawling, the clog's waste heat burns it all the same. */
const AIR_CRAWL = 400;
const AIR_AHEAD = 4;
/** It holds still before a line is said, or at rest, slower than this (units/s, 5 m/s): the brake takes the rest. */
const REST = 100;
/** It reads a moving goal's velocity off its marker over this long (s). */
const GOAL_SMOOTH = 0.2;
/** It fires at a drive while the laser is cooler than this, at armor while cooler than that (see Ship.heat, MAX_HEAT 100). */
const TRIGGER_DRIVE = 85;
/** Through a course of pipes it races at this (units/s, 110 m/s). */
const PIPE_SPEED = 2200;
/** A drill's hull it would strike within this (s) at the speed it flies, it brakes for. */
const HULL_WARNING = 1.5;
/** A marker in a drill's hull (felt for within ESCORT_PROBE of it) it escorts from ESCORT_ABOVE over it (units, 250 m). */
const ESCORT_PROBE = 1500;
const ESCORT_ABOVE = new THREE.Vector3(0, 5000, 0);
/** A torpedo homing on it within this (units, 1 km) it turns to shoot down. */
const INTERCEPT = 20000;
const TRIGGER_ARMOR = 45;
/** It drops another decoy no sooner than this after the last (s), at a torpedo still homing on it. */
const DECOY_AGAIN = 1;
/** It fires the overdrive once its nose points along the way out within this (rad, 15°). */
const RESCUE_CONE = 0.25;
/** It breaks off a fight (see Pilot.breakOff) worn below this hull, from a hostile within BREAK_RANGE (units, 1.5 km) whose nose is within BREAK_NOSE of it (rad); the turn given BREAK_TURN seconds, the run DISENGAGE, its line clear for BREAK_CLEAR (units, 2 km). */
const BREAK_HULL = 40;
const BREAK_RANGE = 30000;
const BREAK_NOSE = 0.1;
const BREAK_TURN = 2.5;
const DISENGAGE = 8;
const BREAK_CLEAR = 40000;

/** The way is clear where a sphere this much larger than the hull (units) meets nothing along it, looked at every CLEAR_STEP (units); the last NEAR of it to the goal is the goal's own business. */
const CLEAR_ROOM = 20;
const CLEAR_STEP = 400;
/** How far out it looks for a way round (units: 100 m to 2 km). */
const DETOURS = [2000, 4000, 8000, 14000, 24000, 40000];

const upward = new THREE.Vector3();
const side = new THREE.Vector3();
const probe = new THREE.Vector3();
const hullProbe = new THREE.Vector3();
const hullNormal = new THREE.Vector3();
const middle = new THREE.Vector3();
const escape = new THREE.Vector3();
/** Where it flies for breaking off or out of a well, and the way out of a well (see Pilot.rescue, breakOff): its own, since flyTo lays its way in the scratch above. */
const breakPoint = new THREE.Vector3();
const outOfWell = new THREE.Vector3();

/** Whether the way from `from` to `to` is clear of the field's pieces and the drill's hulls (see CLEAR_ROOM). */
function clearWay(world: JobWorld, from: THREE.Vector3, to: THREE.Vector3, room: number, tail = NEAR): boolean {
  const length = from.distanceTo(to);
  for (let s = room; s < length - tail; s += CLEAR_STEP) {
    probe.lerpVectors(from, to, s / length);
    if (world.field.overlap(probe, room) || world.school.touchesHull(hullProbe.copy(probe), room, hullNormal)) return false;
  }
  return true;
}

const toGoal = new THREE.Vector3();
const wayHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };
const want = new THREE.Vector3();
const error = new THREE.Vector3();
const accel = new THREE.Vector3();
const local = new THREE.Vector3();
const aim = new THREE.Vector3();
const gravity = new THREE.Vector3();
/** The ground the own ship rides, as the pull from outside hands it back (see outside). */
const under: Ground = { normal: new THREE.Vector3(), gap: 0 };

/** What a behavior asks of the Host's hands this step; anything left out is the default (see host). */
export interface Intent {
  /** Fly to this point (and hold there, unless `through`). */
  goto?: THREE.Vector3 | null;
  /** The point moves at this velocity (an escort's barge, the parade's slot). */
  moving?: THREE.Vector3;
  /** Fly through the point at speed instead of stopping at it. */
  through?: boolean;
  /** Cruise no faster than this (units/s). */
  cruise?: number;
  /** Fight the hostiles, this one first. */
  fight?: boolean;
  prey?: Ship | null;
  /** Turn the nose onto this point (and fire with `fire`). */
  look?: THREE.Vector3 | null;
  fire?: boolean;
  brake?: boolean;
  hook?: boolean;
  selfDestruct?: boolean;
  /** The mining charge's key held (see game/charges). */
  charge?: boolean;
  /** Extra stick and thrusters on top of the flight (a jink: strafe). */
  strafe?: THREE.Vector3;
  /** The slide keys held (a jink): the thrusters pushed along these axes of the ship (x right, y up, each -1 to 1), whatever the flight wants there. */
  slide?: THREE.Vector3;
  /** Hands off. */
  idle?: boolean;
  /** Silent: the thrusters alone, the drive cold (a patrol in sight sees a burning drive). */
  quiet?: boolean;
  /** Race through a course of rings or pipes (see Pilot.race). */
  race?: { points: readonly THREE.Vector3[]; normals: readonly THREE.Vector3[]; next: number; radius: number; closed: boolean };
}

/** A behavior for one drill: the Host's intent each step, from the world as the HUD shows it. */
export type Behavior = (world: JobWorld, pilot: Pilot) => Intent;

/**
 * The Host's hands: steering, drive and thrusters as a pilot gives them (eased in over its
 * profile's hand), a bot of its profile's skill for fights and races, and the way to a point laid
 * round the rock as the game's guide lays it (see RacingLine).
 */
export class Pilot {
  readonly bot: Bot;
  private readonly hand: Controls = { ...IDLE };
  private lineTo = new THREE.Vector3();
  private lineAt = -Infinity;
  private readonly lastGoal = new THREE.Vector3();
  private lastGoalAt = -Infinity;
  /** The moving goal's velocity as the Host reads it off its marker (smoothed). */
  readonly goalVelocity = new THREE.Vector3();
  private hookWas = false;
  /** Free for a behavior's own state, cleared when the drill or its attempt changes. */
  memo: Record<string, unknown> = {};

  constructor(
    readonly me: Ship,
    private readonly profile: Profile = MIDDLING,
  ) {
    this.bot = new Bot(me, evenSkills(profile.skill));
    // its commands are a Host's hands: the ship's flight computer takes them (see JobWorld.flightComputer)
    this.bot.ownComputer = false;
    this.bot.home = Infinity;
  }

  /** The hands for an intent. */
  hands(world: JobWorld, intent: Intent): Hands {
    // the key pressed anew where it wants the hook out and none is (a press while it recharged did nothing); out, a press lets go
    const hook = !!intent.hook && (!this.hookWas || !world.hookOut);
    this.hookWas = !!intent.hook;
    // it flies in free drift, as the bots do: the autopilot's key pressed off where a drill switched it on
    const hands: Hands = { controls: this.hand, brake: !!intent.brake, hook, selfDestruct: !!intent.selfDestruct, charge: !!intent.charge, torpedo: false, autopilot: false };
    if (intent.idle || intent.brake) return { ...hands, controls: this.ease({ ...IDLE }, world.dt) };
    // a hull of the drill's ahead on its way (Patience, the barge it escorts), soon to be struck: the brake
    const flight = this.me.flight;
    const speed = flight.velocity.length();
    if (speed > REST && world.school.hullRay(flight.position, local.copy(flight.velocity).divideScalar(speed), speed * HULL_WARNING + this.me.radius * 2) !== null) {
      return { ...hands, brake: true, controls: this.ease({ ...IDLE }, world.dt) };
    }
    // a torpedo homing on it close by: a decoy dropped, if it holds one, as a bot does (see game/weapons, Weapons.botDecoy)
    const inbound = world.homing;
    if (inbound && this.me.decoys > 0 && world.now >= this.decoyNext && inbound.distanceTo(flight.position) < DECOY_LURE * BOT_DECOY_AT) {
      hands.decoy = true;
      this.decoyNext = world.now + DECOY_AGAIN;
    }
    // the well's alarm calls for the overdrive: the nose straight away from the well, and the shove
    const rescue = this.rescue(world, hands);
    if (rescue) return rescue;
    let wanted: Controls | null = null;
    // a torpedo homing on it is shot down first, the nose on it and the trigger held while it is on it
    // (racing, only well away from the next ring)
    const homing = intent.fight || (intent.race && intent.race.points[intent.race.next % intent.race.points.length].distanceTo(this.me.flight.position) > INTERCEPT) ? world.homing : null;
    if (homing && homing.distanceTo(this.me.flight.position) < INTERCEPT) {
      const out = this.flyTo(world, this.held(), { look: homing });
      return { ...hands, controls: { ...this.ease(out, world.dt), fire: !this.me.overheated && this.me.flight.noseAngleTo(aim.subVectors(homing, this.me.flight.position)) < 0.03 } };
    }
    if (intent.race) return { ...hands, controls: this.race(world, intent.race) };
    if (intent.fight) {
      const off = this.breakOff(world, hands);
      if (off) return off;
      this.bot.prey = intent.prey ?? null;
      const thought = this.bot.think(world.now, world.ships.filter((ship) => ship === this.me || world.hostiles.includes(ship) || ship === intent.prey), world.field);
      // a bot with something to fight fights; with nothing in sight, it goes on to the marker
      if (this.bot.target) {
        hands.torpedo = this.me.torpedoes > 0 && Math.random() < world.dt * 0.08;
        return { ...hands, controls: { ...thought, fire: this.trigger(world, thought.fire, intent.prey ?? null) } };
      }
    }
    // to the point, or holding where it is; the nose on what it looks at, if anything; in a fight
    // with nothing in sight and no marker, to the nearest hostile the HUD's arrows show
    wanted = this.flyTo(world, intent.goto ?? (intent.fight ? nearestOf(world.hostiles, this.me) : null) ?? this.held(), intent);
    if (intent.strafe) {
      wanted.strafeX = THREE.MathUtils.clamp(wanted.strafeX + intent.strafe.x, -1, 1);
      wanted.strafeY = THREE.MathUtils.clamp(wanted.strafeY + intent.strafe.y, -1, 1);
    }
    // the slide keys held: those axes are the hand's alone, as the autopilot leaves them (see flight.ts, autopilot)
    if (intent.slide) {
      if (intent.slide.x) wanted.strafeX = intent.slide.x;
      if (intent.slide.y) wanted.strafeY = intent.slide.y;
    }
    const out = this.ease(wanted, world.dt);
    out.fire = !!intent.fire;
    return { ...hands, controls: out };
  }

  /**
   * Out of a well on the overdrive, as the alarm calls for it (OVERDRIVE · AWAY FROM IT, see
   * JobWorld.escape): the nose turned straight away from the well, the drive burning as it comes
   * round, and the overdrive pressed once the nose points away within RESCUE_CONE.
   */
  private rescue(world: JobWorld, hands: Hands): Hands | null {
    const me = this.me;
    const well = world.field.well;
    if (world.escape !== 'overdrive' || !well || !me.perks.overdrive || world.now < me.overdriveReadyAt) return null;
    const away = outOfWell.subVectors(me.flight.position, well.position).normalize();
    const out = breakPoint.copy(me.flight.position).addScaledVector(away, NEAR * 10);
    const controls = this.ease(this.flyTo(world, out, { goto: out, look: out, through: true }), world.dt);
    world.note = 'overdrive out of the well';
    return { ...hands, controls: { ...controls, fire: false }, overdrive: me.flight.noseAngleTo(away) < RESCUE_CONE };
  }

  /**
   * Breaking off a fight it is losing, as a Host of middling skill does: worn below BREAK_HULL,
   * with a hostile within BREAK_RANGE holding its nose on it (the lock warning), the overdrive
   * ready, it turns away from those pressing it onto a line clear of rock, ships and the drill's
   * hulls, fires the overdrive along it and runs silent for DISENGAGE seconds (the drive cold
   * after the shove, no shot, the thrusters alone: beyond a kilometre the sensors lose it, see
   * Ship.silent); then it turns back to the fight. A turn not done within BREAK_TURN is given up.
   */
  private breakOff(world: JobWorld, hands: Hands): Hands | null {
    const me = this.me;
    const flight = me.flight;
    const away = this.breakAway;
    if (away && world.now < away.until) {
      const point = breakPoint.copy(flight.position).addScaledVector(away.way, NEAR * 10);
      if (!away.shoved) {
        const controls = this.ease(this.flyTo(world, point, { goto: point, look: point, through: true }), world.dt);
        world.note = 'breaking off';
        if (flight.noseAngleTo(away.way) < RESCUE_CONE && this.clearLine(world, away.way) && !world.aimTarget()) {
          away.shoved = true;
          away.until = world.now + DISENGAGE;
          return { ...hands, controls: { ...controls, fire: false }, overdrive: true };
        }
        return { ...hands, controls: { ...controls, fire: false } };
      }
      world.note = 'running silent';
      return { ...hands, controls: { ...this.ease(this.flyTo(world, point, { goto: point, quiet: true, through: true }), world.dt), fire: false } };
    }
    this.breakAway = null;
    if (!me.perks.overdrive || world.now < me.overdriveReadyAt || me.hull >= BREAK_HULL) return null;
    middle.set(0, 0, 0);
    let pressing = 0;
    for (const ship of world.hostiles) {
      const line = local.subVectors(flight.position, ship.flight.position);
      if (line.length() > BREAK_RANGE || ship.flight.noseAngleTo(line) > BREAK_NOSE) continue;
      middle.add(ship.flight.position);
      pressing++;
    }
    if (!pressing) return null;
    middle.divideScalar(pressing);
    const straight = new THREE.Vector3().subVectors(flight.position, middle).normalize();
    world.field.gravity(flight.position, upward).negate();
    if (upward.lengthSq() < 1e-6) upward.set(0, 1, 0);
    side.crossVectors(straight, upward.normalize());
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    // straight away from them, else a little up, down or to a side, whichever line is clear
    for (const [lift, across] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.7], [0, -0.7]]) {
      const way = straight.clone().addScaledVector(upward, lift).addScaledVector(side, across).normalize();
      if (!this.clearLine(world, way)) continue;
      this.breakAway = { way, until: world.now + BREAK_TURN, shoved: false };
      return this.breakOff(world, hands);
    }
    return null;
  }

  /** Whether the line along `way` from the ship is clear of rock, ships and the drill's hulls for BREAK_CLEAR. */
  private clearLine(world: JobWorld, way: THREE.Vector3): boolean {
    const from = this.me.flight.position;
    if (world.field.raycast(from, way, BREAK_CLEAR, false, wayHit) || world.school.hullRay(from, way, BREAK_CLEAR) !== null) return false;
    return !firstHull(world.ships, this.me, from, way, BREAK_CLEAR);
  }

  private breakAway: { way: THREE.Vector3; until: number; shoved: boolean } | null = null;
  private decoyNext = 0;

  /**
   * A Host's trigger in a fight: as the bot would pull it, and whenever the crosshair lies on a
   * hostile hull within the laser's reach (the HUD shows it: the crosshair turns orange), while
   * the laser is cool enough, hotter for an open drive; never with a friend under it. The prey a
   * drill asks for (a hull drifting at Patience) counts as hostile.
   */
  private trigger(world: JobWorld, bot: boolean, prey: Ship | null): boolean {
    const me = this.me;
    const direction = me.flight.forward(local);
    const hull = firstHull(world.ships, me, me.nose(aim), direction, LASER_RANGE * me.perks.laserReach);
    // nothing under the crosshair within its reach (a cutter reaches 400 m): no shot
    if (!hull?.ship) return false;
    if (hull.ship !== prey && !world.hostiles.includes(hull.ship)) return false;
    return bot || (!me.overheated && me.heat < (hull.ship.tailToward(direction) ? TRIGGER_DRIVE : TRIGGER_ARMOR));
  }

  /** Where it holds still when it flies to nowhere: where it was when it began to hold. */
  private held(): THREE.Vector3 {
    const at = this.memo.held as THREE.Vector3 | undefined;
    if (at && at.distanceTo(this.me.flight.position) < NEAR) return at;
    return (this.memo.held = this.me.flight.position.clone());
  }

  /** Eases the hand towards what it wants (see Profile.hand); the trigger is instant. */
  private ease(wanted: Controls, dt: number): Controls {
    const k = 1 - exp(-dt / this.profile.hand);
    const hand = this.hand;
    for (const axis of ['yaw', 'pitch', 'roll', 'thrust', 'strafeX', 'strafeY', 'strafeZ'] as const) hand[axis] += (wanted[axis] - hand[axis]) * k;
    hand.fire = wanted.fire;
    return hand;
  }

  /**
   * Free drift to a point: the velocity it wants (towards the point along the way round the
   * rock, as fast as it can still stop there, or through it; plus the point's own motion), and
   * the difference burnt away nose first or trimmed with the thrusters, gravity held against.
   */
  private flyTo(world: JobWorld, goal: THREE.Vector3, intent: Intent): Controls {
    const flight = this.me.flight;
    const out: Controls = { ...IDLE };
    this.readGoal(world, goal, intent);
    toGoal.subVectors(goal, flight.position);
    const distance = toGoal.length();
    // a point on a piece's surface (a claim's buoy, a rig) is stopped at short of the surface
    const surface = distance > 1 ? world.field.raycast(flight.position, local.copy(toGoal).divideScalar(distance), distance, false, wayHit) : null;
    const room = surface ? Math.max(0, surface.distance - this.me.radius * 2) + STOP_PAD : distance;
    let cruise = intent.cruise ?? CRUISE;
    const air = world.field.air;
    // in an air, no faster than the hull sheds the heat of (the waste heat a clog holds in taken off what the radiators shed)
    // (where it is, and where it will be AIR_AHEAD seconds on: it slows before it dives into thicker air)
    if (air) {
      const shed = Math.max(0, this.me.cooling - REACTOR_WASTE * this.me.clog);
      const deeper = this.deeperIn(air);
      cruise = Math.min(cruise, Math.max(AIR_CRAWL, heatSpeed(air, deeper, shed) * AIR_MARGIN));
      // a hull short of a fin (the Magpie) holds its course in the clouds only slowly (see world/air, finSpin)
      cruise = Math.min(cruise, this.finSpeed(deeper));
    }
    const stopping = intent.quiet ? RCS_THRUST * Math.max(0.25, flight.thrusterFactor) * STOP_SHARE : MAIN_THRUST * Math.max(0.1, flight.driveFactor) * STOP_SHARE;
    // the stop reckons with the turn round before the burn: TURN_ROUND seconds at the speed flown
    const speed = intent.through ? cruise : Math.min(cruise, Math.sqrt(2 * stopping * Math.max(0, Math.min(distance, room) - STOP_PAD - local.subVectors(flight.velocity, this.goalVelocity).length() * TURN_ROUND)));
    // the way round the rock, as the game's guide lays it, unless the point is near
    if (distance > NEAR) this.wayTo(world, goal, aim);
    else aim.copy(goal);
    want.subVectors(aim, flight.position);
    if (want.lengthSq() > 1) want.setLength(speed);
    want.add(this.goalVelocity);
    error.subVectors(want, flight.velocity);
    // the pull from outside as the game's flight computer reckons it (see game/environment, outside):
    // gravity, the hover field over a world's ground, an air's drag
    outside(world.field, this.me, world.dt, gravity, under);
    // the push it wants: the difference taken out within a second or two, gravity held against
    accel.copy(error).multiplyScalar(0.8).sub(gravity);
    const big = error.length() > BURN_OFF || accel.length() > RCS_THRUST * flight.thrusterFactor * 0.8;
    if (intent.look) {
      // the nose held on what it looks at: the drive burns only as far as it points the right way
      flight.steer(local.subVectors(intent.look, flight.position), 3, out);
      out.thrust = flight.noseAngleTo(accel) < BURN_CONE ? THREE.MathUtils.clamp(accel.dot(flight.forward(local)) / (MAIN_THRUST * Math.max(0.1, flight.driveFactor)), 0, 1) : 0;
    } else if (big) {
      flight.steer(accel, 2.5, out);
      out.thrust = flight.noseAngleTo(accel) < BURN_CONE ? Math.min(1, accel.length() / (MAIN_THRUST * Math.max(0.1, flight.driveFactor))) : 0;
    } else {
      // the nose along the way (or on the point when it is near), the thrusters trimming
      flight.steer(distance > STOP_PAD * 2 ? want.lengthSq() > 1 ? want : toGoal : flight.forward(local), 2.5, out);
    }
    if (intent.quiet) out.thrust = 0;
    // what the drive does not give, the thrusters do
    if (out.thrust > 0) accel.addScaledVector(flight.forward(local), -out.thrust * MAIN_THRUST * flight.driveFactor);
    flight.toLocalDirection(accel, local).divideScalar(RCS_THRUST * Math.max(0.25, flight.thrusterFactor));
    out.strafeX = THREE.MathUtils.clamp(local.x, -1, 1);
    out.strafeY = THREE.MathUtils.clamp(local.y, -1, 1);
    out.strafeZ = THREE.MathUtils.clamp(-local.z, -1, 1);
    return out;
  }

  /** The fastest a hull short of a fin flies at an altitude in air and still holds its nose, as the flight computer's fin alarm reads it (see world/air, finHold); with both fins, no bound. */
  private finSpeed(altitude: number): number {
    return finHold(altitude, this.me.perks.fins, this.me.flight.thrusterFactor);
  }

  /** The deeper of where the ship is in an air and where it will be AIR_AHEAD seconds on: it slows before it dives into thicker air. */
  private deeperIn(air: NonNullable<JobWorld['field']['air']>): number {
    const flight = this.me.flight;
    return Math.min(altitudeIn(air, flight.position), altitudeIn(air, local.copy(flight.position).addScaledVector(flight.velocity, AIR_AHEAD)));
  }

  /** How the goal moves, read off where its marker was a moment ago (an escort's barge, the parade's slot); still for a fixed one. */
  private readGoal(world: JobWorld, goal: THREE.Vector3, intent: Intent) {
    if (intent.moving) {
      this.goalVelocity.copy(intent.moving);
      return;
    }
    const since = world.now - this.lastGoalAt;
    if (since > 0 && since < 0.5 && goal.distanceTo(this.lastGoal) < 400 * since + 2000) {
      toGoal.subVectors(goal, this.lastGoal).divideScalar(since);
      this.goalVelocity.lerp(toGoal, 1 - exp(-since / GOAL_SMOOTH));
    } else if (since !== 0) this.goalVelocity.set(0, 0, 0);
    this.lastGoal.copy(goal);
    this.lastGoalAt = world.now;
  }

  /**
   * Where to fly for on the way to `goal`: straight at it where the way is clear of the field's
   * pieces, else by a point beside or over what is in the way, the first of a few the Host's eye
   * finds clear both ways (higher, and to either side, further and further out); with none, up.
   * Looked at again every RELAY_SECONDS, or once the goal moved RELAY.
   */
  private wayTo(world: JobWorld, goal: THREE.Vector3, out: THREE.Vector3) {
    const flight = this.me.flight;
    if (this.lineTo.distanceTo(goal) > RELAY || world.now - this.lineAt > RELAY_SECONDS || flight.position.distanceTo(this.via) < NEAR / 2) {
      this.lineTo.copy(goal);
      this.lineAt = world.now;
      this.plan(world, goal);
    }
    out.copy(this.direct ? goal : this.via);
    world.note = this.direct ? 'direct' : `via ${this.via.toArray().map(Math.round)}`;
  }

  private readonly via = new THREE.Vector3();
  private direct = true;

  private plan(world: JobWorld, goal: THREE.Vector3) {
    const from = this.me.flight.position;
    const room = this.me.radius + CLEAR_ROOM;
    this.direct = clearWay(world, from, goal, room);
    if (this.direct) return;
    world.field.gravity(from, upward).negate();
    if (upward.lengthSq() < 1e-6) upward.set(0, 1, 0);
    upward.normalize();
    side.crossVectors(middle.subVectors(goal, from), upward);
    if (side.lengthSq() < 1) side.set(1, 0, 0);
    side.normalize();
    middle.addVectors(from, goal).multiplyScalar(0.5);
    for (const lift of DETOURS) {
      for (const [up, across] of [[1, 0], [0.5, 1], [0.5, -1], [0, 1.5], [0, -1.5]]) {
        this.via.copy(middle).addScaledVector(upward, lift * up).addScaledVector(side, lift * across);
        if (clearWay(world, from, this.via, room) && clearWay(world, this.via, goal, room)) return;
      }
    }
    // no way round in one turn (out of a hall, round a wall): first wherever it can fly to that
    // brings it nearest the goal (up, ahead, behind, to the sides), and from there it looks again
    let best = Infinity;
    const flight = this.me.flight;
    const ways = [upward, flight.forward(new THREE.Vector3()), flight.forward(new THREE.Vector3()).negate(), side, side.clone().negate(), middle.subVectors(goal, from).setY(0).normalize()];
    for (const lift of DETOURS.slice(1, 4)) {
      for (const way of ways) {
        escape.copy(from).addScaledVector(way, lift);
        const left = escape.distanceTo(goal);
        if (left < best && clearWay(world, from, escape, room, 0)) {
          best = left;
          this.via.copy(escape);
        }
      }
    }
    if (best === Infinity) this.via.copy(from).addScaledVector(upward, DETOURS[1]);
  }

  /** A racer through a course of rings (or pipes, of `radius`), as the game's rivals fly theirs (see BotBrief.raceRival, test/pilot flyRings). */
  private race(world: JobWorld, { points, normals, next, radius, closed }: NonNullable<Intent['race']>): Controls {
    const key = `${points.length}:${points[0].x}:${points[0].z}`;
    if (this.memo.course !== key) {
      this.memo.course = key;
      this.memo.line = new RacingLine(points.map((point) => point.clone()), closed, closed ? undefined : this.me.flight.position.clone());
    }
    const line = this.memo.line as RacingLine;
    const k = next % points.length;
    const flight = this.me.flight;
    const goal = line.target(flight.position, k, flight.velocity.length(), world.field, new THREE.Vector3());
    this.bot.waypoint = approachGate(points[k], normals[k], radius, flight.position, flight.velocity, this.me.radius, goal);
    this.bot.through = { center: points[k], facing: normals[k], radius, tube: radius < RING_RADIUS ? PIPE_TUBE : undefined };
    // the housings of the rings still standing, which a Host sees and steers clear of as a bot does (see Bot.rings)
    this.bot.rings = world.school.rings;
    // a pipe's bore is narrower than a ring's opening and long: it is flown slower, lined up with it
    this.bot.raceSpeed = radius < RING_RADIUS ? PIPE_SPEED : RACE_SPEED;
    // short of a fin, in air no faster than it holds its course (see finSpeed)
    const air = world.field.air;
    if (air) this.bot.raceSpeed = Math.min(this.bot.raceSpeed, this.finSpeed(this.deeperIn(air)));
    // it races as the rivals do: shooting whoever is ahead on its line, looking back at a chaser
    const thought = this.bot.think(world.now, [this.me, ...world.rivals], world.field);
    this.bot.waypoint = this.bot.through = null;
    this.bot.rings = [];
    return { ...thought };
  }

  /** Clears what the hands kept for the drill before. */
  reset() {
    this.memo = {};
    this.breakAway = null;
    this.lineAt = -Infinity;
    this.goalVelocity.set(0, 0, 0);
    this.lastGoalAt = -Infinity;
  }
}

/**
 * The Host for a job: each step, the drill's own behavior if it has one, else the default: hold
 * still while a line is said, fight what is hostile when the drill's keys hold the trigger, fly a
 * course of rings through, fly to the drill's marker and hold there; flown as `profile` has it
 * (the easing a drill offers taken by a casual Host, see Profile).
 */
export function host(behaviors: Record<number, Behavior> = {}, profile: Profile = MIDDLING): Host {
  const own = { ...profile, hand: profile.hand * (1 + HAND_VARIES * (2 * Math.random() - 1)) };
  let pilot: Pilot | null = null;
  let drill = -1;
  let attempt: JobWorld['attempt'] = null;
  return (world) => {
    if (!pilot || pilot.me !== world.me) pilot = new Pilot(world.me, own);
    // a new drill, or a new attempt or repetition of it: the hands start afresh
    if (world.drillIndex !== drill || world.attempt !== attempt) {
      drill = world.drillIndex;
      attempt = world.attempt;
      pilot.reset();
    }
    const behavior = behaviors[drill];
    const hands = pilot.hands(world, behavior ? behavior(world, pilot) : standard(world, pilot));
    return profile.takesEasing && world.school.offer ? { ...hands, ease: true } : hands;
  };
}

/** The default Host (see host). */
export const standard: Behavior = (world) => {
  const drill = world.mission.drills[world.drillIndex];
  const keys = drill?.keys ?? [];
  // a course of rings: a time trial's (it has a gold time) is flown once, a race's laps round its loop
  const course = world.course;
  if (course?.live) return { race: { points: course.points, normals: course.normals, next: course.next, radius: course.pipes ? PIPE_BORE : RING_RADIUS, closed: drill.gold === undefined } };
  // a marker on a hull of the drill's (the barge, the freighter, Patience) is escorted from above it, never flown into
  const goto = world.waypoint && world.school.touchesHull(hullProbe.copy(world.waypoint), ESCORT_PROBE, hullNormal) ? world.waypoint.clone().add(ESCORT_ABOVE) : world.waypoint;
  if (keys.includes('fire') && world.hostiles.length) return { fight: true, goto };
  if (goto) return { goto };
  // nothing to fly to: hold still where the clone is
  return world.me.flight.velocity.length() > REST ? { brake: true } : { goto: null };
};

/** The position of the nearest of `ships` to `me`, or null for none. */
function nearestOf(ships: readonly Ship[], me: Ship): THREE.Vector3 | null {
  let best: Ship | null = null;
  for (const ship of ships) if (!best || ship.flight.position.distanceToSquared(me.flight.position) < best.flight.position.distanceToSquared(me.flight.position)) best = ship;
  return best?.flight.position ?? null;
}
