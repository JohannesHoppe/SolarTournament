import * as THREE from 'three';
import { IDLE, MOUSE_DEADZONE, MOUSE_FULL_DEFLECTION, pointerAxis, STICK_CURVE, STICK_DEADZONE, stickTurn, type Controls } from '../input/input';
import { cornerSpeed, flyByNose, MAX_SPEED, MAX_TURN_RATE, type FlightModel } from '../ship/flight';
import { AIM_ASSIST_RANGE, assistAim, Brake, gateAssist, keepUpright, type Opening } from '../ship/computer';
import { CAMERA_FOLLOW, CAMERA_FOV, CAMERA_TURN, CHASE_DISTANCE, CHASE_HEIGHT } from '../view/chase';
import { Randomizer } from '../random';
import { bendRadius } from '../game/racingline';
import type { AsteroidField } from '../world/asteroids';
import { flyCourse, flyRings, marksOf, SHIP_RADIUS, startFlight, STEP, type Driver, type Flight, type Rings } from './pilot';
import { BOOST_RADIUS, Course, GATE_RADIUS } from '../game/race';
import { RACE_SPEED } from '../ship/bots';
import type { ArenaProfile } from '../world/arenas';
import { exp, pow, tan } from '../detmath';
import { feltLoad } from '../ship/ship';
import { extremeAfter, StrainHand } from '../ship/strainhand';
import { angleTo, slerp, updateProjection } from '../detthree';

/** The screen the simulated Host looks at (pixels): the game at 1280×720, the pointer's full deflection at its share of the shorter side. */
const WIDTH = 1280;
const HEIGHT = 720;
const FULL = Math.min(WIDTH, HEIGHT) * MOUSE_FULL_DEFLECTION;
/** A Host's hand: how late it reacts (s), how long an eased stroke of the pointer takes (s), and how precisely it aims (px, one standard deviation, wandering every WOBBLE seconds). */
export interface Hands {
  reaction: number;
  stroke: number;
  noise: number;
  /**
   * A thumb on a gamepad's stick steers, no mouse: how far off where it means to it holds the stick
   * (a share of the stick's travel, one standard deviation, wandering as its aim does). The stick
   * springs back, has the game's dead zone for sticks and a round rim.
   */
  thumb?: number;
}
/** An ordinary Host's hand. */
export const ORDINARY: Hands = { reaction: 0.25, stroke: 0.15, noise: 3 };
const WOBBLE = 0.3;
/** A Host turns the nose no faster than this share of the inverse of its lag (its reaction and its stroke): faster, every correction would swing past. */
const CALM = 0.8;
/** Pixels per radian near the screen's middle. */
const PIXELS_PER_RADIAN = HEIGHT / 2 / tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
/** The pointer's spring is integrated in steps no longer than this (s). */
const SPRING_STEP = 1 / 240;
/** A Host looks this far ahead along the ribbon (s of flight, at least LOOK_MIN units, 200 m), through the rings as the ribbon runs on. */
const LOOK = 1.6;
const LOOK_MIN = 4000;
/** What a Host reads of the racing line ahead (units, 1.28 km, as far as the ribbon reaches), in steps of RIBBON_STEP, its bends measured over 60 m to either side as the ribbon measures them. */
const RIBBON_REACH = 25600;
const RIBBON_STEP = 1600;
const BEND_SPAN = 1200;
/**
 * The ribbon glows orange where the speed passes GLOW of what its bend allows: a Host drives no
 * faster. It brakes for a bend within BRAKE_SECONDS (s) of flight that is too tight for its speed
 * beyond HARD of what it allows, and holds the brake until the speed is down to GLOW of that.
 */
const GLOW = 0.95;
const HARD = 1.1;
const SLOW = 0.7;
const BRAKE_SECONDS = 4;
/** Past a ring it missed, a Host slows to this speed to turn back (units/s, 80 m/s). */
const RETURN_SPEED = 1600;
/** A Host holds the drive only while its nose points within ON_LINE of where it looks (rad, about 30°). */
const ON_LINE = 0.5;
/** A Host rereads the ribbon every this many steps (a glance, not a computation every frame). */
const GLANCE = 4;

/** What a Host does with drive and brake. */
export type Pedal = 'drive' | 'coast' | 'brake';

const projected = new THREE.Vector3();
const seen = { x: 0, y: 0 };
const sight = { x: 0, y: 0 };
const course = { x: 0, y: 0 };
/** How much the Host steers by the prograde marker rather than the crosshair (0..1), once the ship flies faster than EYE_FROM (units/s, 20 m/s). */
const COURSE_EYE = 0.5;
/** In free drift a racing Host lets a difference between the flight it has and the flight it wants under this be (units/s, 5 m/s; see racer). */
const DRIFT_AIM = 100;
const EYE_FROM = 400;
const reticle = new THREE.Vector3();
const aim = new THREE.Vector3();
/** An offset seen (px) as a Host's hand holds the pointer (or the stick, its rim at FULL) for it: scaled by `reach`, past the dead zone `dead` (px). */
const past = (offset: number, reach: number, dead: number) => (Math.abs(offset) < 1 ? 0 : Math.sign(offset) * (dead + Math.abs(offset) * reach));

/**
 * A simulated Host at keyboard and mouse, flying through the game's own input pipeline: it steers
 * the crosshair (the nose) onto what it wants to fly to, as the screen shows it, pushing the
 * pointer from the screen's middle the way the crosshair has to go, and the pointer's offset
 * becomes turn input through the game's dead zone (pointerAxis); W and S are held or not; the
 * game's flight computer turns that into commands (the autopilot, the brake, the upright hold),
 * never a bot's shortcut. The chase camera follows the nose as the game's does. The Host sees a
 * quarter second late, moves the pointer in eased strokes, and aims a few pixels off.
 */
export class Human {
  readonly brake = new Brake();
  readonly out: Controls = { ...IDLE };
  /** The chase camera; its projection places what the Host sees, so it is computed on the deterministic functions. */
  readonly camera = updateProjection(new THREE.PerspectiveCamera(CAMERA_FOV, WIDTH / HEIGHT, 10, 1e7));
  /** The pointer's offset from the screen's middle (px, x right, y up), and how fast it moves. */
  readonly pointer = { x: 0, y: 0 };
  private readonly speed = { x: 0, y: 0 };
  autopilot = true;
  private readonly random: Randomizer;
  private readonly goal = new THREE.Vector3();
  private readonly wobble = { x: 0, y: 0, toX: 0, toY: 0, left: 0 };
  /** The thumb's own imprecision on a stick (px of FULL, see Hands.thumb). */
  private readonly tremor = { x: 0, y: 0, toX: 0, toY: 0, left: 0 };
  /** The bite of extreme g (0..1, see ship/strainhand) from what the flight's engines push, and the clone's hands under it, as the game's own clone has them. */
  private extreme = 0;
  private readonly hand = new StrainHand();
  private readonly held: Controls = { ...IDLE };
  /** What the Host saw, oldest first: it acts on what it saw its reaction time ago. */
  private readonly seen: { x: number; y: number }[] = [];

  constructor(
    flight: FlightModel,
    private readonly step = STEP,
    seed = 1,
    private readonly hands: Hands = ORDINARY,
  ) {
    this.random = new Randomizer(seed);
    this.follow(flight, 1);
  }

  /**
   * One step: the Host looks at `mark` (a point in the world) and steers the crosshair onto it,
   * with `pedal` on drive, brake or neither; the flight computer flies, with the game's aim assist
   * for `ship` (a ship the Host aims at) and its gate assist for the `rings` standing and `gate`
   * (the ring the Host flies for next). Returns the commands for the flight model.
   */
  fly(flight: FlightModel, mark: THREE.Vector3, pedal: Pedal, gravity: THREE.Vector3, ship?: THREE.Vector3, rings: readonly Opening[] = [], gate: Opening | null = null): Controls {
    this.follow(flight, 1 - exp(-CAMERA_FOLLOW * this.step), 1 - exp(-CAMERA_TURN * this.step));
    // the crosshair is the nose, at the mark's distance: the Host sees how far the mark is off it
    // and pushes the pointer from the middle that way
    this.pixel(mark, seen);
    const distance = mark.distanceTo(flight.position);
    flight.forward(reticle).multiplyScalar(distance).add(flight.position);
    this.pixel(reticle, sight);
    // with the autopilot the Host also watches the prograde marker: it wants the flight on the
    // mark, not only the nose, so it steers by a point between the two
    const speed = flight.velocity.length();
    if (this.autopilot && speed > EYE_FROM) {
      reticle.copy(flight.velocity).multiplyScalar(distance / speed).add(flight.position);
      this.pixel(reticle, course);
      sight.x += (course.x - sight.x) * COURSE_EYE;
      sight.y += (course.y - sight.y) * COURSE_EYE;
    }
    seen.x -= sight.x;
    seen.y -= sight.y;
    this.wander(this.wobble, this.hands.noise);
    const thumb = this.hands.thumb;
    if (thumb !== undefined) this.wander(this.tremor, thumb * FULL);
    // a Host learns how hard the nose answers the pointer, and holds it no farther out than its
    // own lag lets it steer without swinging: the nose turns at `rate` for a full deflection
    const answer = (MAX_TURN_RATE * (0.3 + 0.7 * flight.thrusterFactor)) / (FULL / PIXELS_PER_RADIAN);
    const reach = Math.min(1, CALM / ((this.hands.reaction + this.hands.stroke) * answer));
    // and it knows the dead zone around the middle: it pushes past it for anything it sees off
    const push = { x: seen.x + this.wobble.x, y: seen.y + this.wobble.y };
    if (thumb === undefined) {
      push.x = past(push.x, reach, MOUSE_DEADZONE * FULL);
      push.y = past(push.y, reach, MOUSE_DEADZONE * FULL);
    } else {
      // on a stick it has learned how far out the turn it wants lies (stickTurn the other way round)
      const want = Math.sqrt(push.x * push.x + push.y * push.y) * reach;
      const far = want < 1 ? 0 : (FULL * (STICK_DEADZONE + (1 - STICK_DEADZONE) * pow(Math.min(1, want / FULL), 1 / STICK_CURVE)) * reach) / want;
      push.x *= far;
      push.y *= far;
    }
    this.seen.push(push);
    const late = this.seen.length > Math.round(this.hands.reaction / this.step) ? this.seen.shift()! : { x: 0, y: 0 };
    // the hand's eased stroke towards it, a critically damped spring, never off the screen
    const omega = 4.7 / this.hands.stroke;
    const steps = Math.ceil(this.step / SPRING_STEP);
    for (const axis of ['x', 'y'] as const) {
      const half = (axis === 'x' ? WIDTH : HEIGHT) / 2;
      for (let i = 0; i < steps; i++) {
        this.speed[axis] += (omega * omega * (late[axis] - this.pointer[axis]) - 2 * omega * this.speed[axis]) * (this.step / steps);
        this.pointer[axis] = THREE.MathUtils.clamp(this.pointer[axis] + this.speed[axis] * (this.step / steps), -half, half);
      }
    }
    // a stick stops at its round rim
    const out = thumb === undefined ? 1 : FULL / Math.max(FULL, Math.sqrt(this.pointer.x * this.pointer.x + this.pointer.y * this.pointer.y));
    this.pointer.x *= out;
    this.pointer.y *= out;
    const turn =
      thumb === undefined
        ? { x: pointerAxis(this.pointer.x / FULL), y: pointerAxis(this.pointer.y / FULL) }
        : stickTurn({ x: (this.pointer.x + this.tremor.x) / FULL, y: (this.pointer.y + this.tremor.y) / FULL });
    const stick = { ...IDLE, yaw: THREE.MathUtils.clamp(turn.x, -1, 1), pitch: THREE.MathUtils.clamp(turn.y, -1, 1), thrust: pedal === 'drive' ? 1 : 0 };
    // the clone's hands under the g it felt, late and unsteady as the game's are
    this.extreme = extremeAfter(this.extreme, feltLoad(flight.felt), this.step);
    const controls = this.hand.step(stick, this.extreme, this.step, () => this.random.nextFloat(), this.held);
    // the brake flips and burns to rest
    if (pedal === 'brake') return this.brake.fly(flight, controls, flight.driveFactor, this.out);
    this.brake.release();
    if (this.autopilot) flyByNose(flight, controls, gravity, this.out);
    else Object.assign(this.out, controls);
    keepUpright(flight, this.out);
    // the game's gate assist, off the rings' housings and into the one it flies for
    gateAssist(flight, rings, gate, SHIP_RADIUS, this.out);
    // the game's aim assist, for a ship close to the nose
    if (ship && aim.subVectors(ship, flight.position).length() < AIM_ASSIST_RANGE) assistAim(flight, aim, this.out);
    return this.out;
  }

  /** The chase camera, as the game's follows the ship: `move` and `turn` of the way there this step (0..1). */
  private follow(flight: FlightModel, move: number, turn = move) {
    flight.toWorld(this.goal.set(0, SHIP_RADIUS * CHASE_HEIGHT, SHIP_RADIUS * CHASE_DISTANCE), this.goal);
    this.camera.position.lerp(this.goal, move);
    slerp(this.camera.quaternion, flight.orientation, turn);
    this.camera.updateMatrixWorld();
  }

  /** Where a world point lies on screen from its middle (px, x right, y up); a point behind the camera sits at the edge, as the HUD holds its markers there. */
  private pixel(point: THREE.Vector3, out: { x: number; y: number }) {
    projected.copy(point).applyMatrix4(this.camera.matrixWorldInverse);
    if (projected.z < -1) {
      projected.applyMatrix4(this.camera.projectionMatrix);
      out.x = (projected.x * WIDTH) / 2;
      out.y = (projected.y * HEIGHT) / 2;
    } else {
      // beside or behind the camera: at the screen's edge, the way it lies
      const edge = 1 / Math.max(Math.abs(projected.x) / WIDTH, Math.abs(projected.y) / HEIGHT, 1e-9);
      out.x = (projected.x * edge) / 2;
      out.y = (projected.y * edge) / 2;
    }
  }

  /** A hand's imprecision: where it aims wanders by a few pixels (`off`, one standard deviation), to a new offset every WOBBLE seconds (roughly normal). */
  private wander(w: Human['wobble'], off: number) {
    if ((w.left -= this.step) <= 0) {
      w.left = WOBBLE;
      w.toX = this.noise(off);
      w.toY = this.noise(off);
    }
    w.x += (w.toX - w.x) * Math.min(1, this.step / WOBBLE);
    w.y += (w.toY - w.y) * Math.min(1, this.step / WOBBLE);
  }

  private noise(off: number) {
    const r = this.random;
    return (r.nextFloat() + r.nextFloat() + r.nextFloat() - 1.5) * 2 * off;
  }
}

/**
 * A Host racing a course of rings as the screen shows it (see flyCourse): it steers the
 * crosshair onto the ribbon about LOOK seconds ahead, through the rings as the ribbon runs on,
 * and past a ring it missed onto the way back the game's line shows, slowed down to turn. With
 * the autopilot the ship turns hardest with the drive held (and at the speed limit, where its push
 * along the flight is free), so the Host holds the drive while the nose points about where it
 * looks, up to `cruise`. The brake flips the ship and takes the nose off the line for seconds, so
 * a racing Host brakes only to turn back for a ring it missed, or, with `brakes` (a drill that
 * asks for it), for a bend ahead far too fast for it, holding the brake until it is slow enough.
 * `drive` false never touches the drive (a drill that starts drifting). In free drift (without
 * `autopilot`) nothing takes out the drift but the Host's own drive, so it flies as a pilot does
 * by the Course marker: it sees how far the flight it has (the Course marker) is from the flight it
 * wants (towards the point it looks at, as fast as the bends ahead allow), turns its nose into that
 * difference and burns until the difference is gone, the nose back on the point; slowing for a
 * bend is the same, nose against the flight and burn. A difference under DRIFT_AIM it lets be.
 */
export function racer(field: AsteroidField, rings: Rings, flight: FlightModel, cruise = MAX_SPEED, drive = true, seed = 1, hands = ORDINARY, brakes = false, autopilot = true): Driver {
  const human = new Human(flight, STEP, seed, hands);
  human.autopilot = autopilot;
  const look = new THREE.Vector3();
  const mark = new THREE.Vector3();
  const miss = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let pedal: Pedal = 'coast';
  let glance = 0;
  let wanted = cruise;
  // the marks, as the game's flight computer knows them: the rings standing and the one it flies for (a pipe only as that one, see Helm.gateAssist in game/helm)
  const openings: Opening[] = marksOf(rings);
  const standing = rings.pipes ? [] : openings;
  return (flight, next, _seconds, gravity) => {
    const line = rings.line;
    const gate = next % line.gateCount;
    const speed = flight.velocity.length();
    // the ribbon ahead; past a ring missed, the way back to it, as the game's racers come back,
    // slowed down to turn
    const missed = line.beyond(flight.position, gate);
    if (missed) line.target(flight.position, gate, speed, field, look);
    else line.clear(line.progress(flight.position, gate, 0) + Math.max(LOOK_MIN, speed * LOOK), field, look);
    mark.copy(look);
    // in free drift: the flight it wants less the flight it has, and the nose into the difference
    // (with no limit of its own, the speed limit, or what a coil threw it to)
    miss.subVectors(look, flight.position).setLength(Number.isFinite(wanted) ? wanted : Math.max(MAX_SPEED, speed)).sub(flight.velocity);
    if (!autopilot && miss.length() > DRIFT_AIM) mark.copy(miss).setLength(look.distanceTo(flight.position)).add(flight.position);
    if (glance++ % GLANCE === 0) {
      // the ribbon ahead within BRAKE_SECONDS: the speed its bends allow (where it glows orange)
      const from = line.progress(flight.position, gate, 0);
      let slowest = missed ? RETURN_SPEED : Infinity;
      for (let s = from; s < from + Math.min(RIBBON_REACH, speed * BRAKE_SECONDS); s += RIBBON_STEP) {
        slowest = Math.min(slowest, cornerSpeed(bendRadius(line.clear(s - BEND_SPAN, field, a), line.clear(s, field, b), line.clear(s + BEND_SPAN, field, c)), flight, autopilot));
      }
      wanted = Math.min(cruise, slowest * GLOW);
      if (!autopilot) {
        // in free drift it burns while its nose is in the difference, until the difference is gone
        pedal = drive && miss.length() > DRIFT_AIM && angleTo(flight.forward(b), miss) < ON_LINE ? 'drive' : 'coast';
      } else {
        const braking = (missed || brakes) && speed > slowest * (pedal === 'brake' ? SLOW : HARD);
        // and it holds the drive while the nose points about where it looks, or nearer to it than
        // the flight goes: the drive pushes along the nose
        a.subVectors(mark, flight.position);
        const off = angleTo(flight.forward(b), a);
        const onLine = off < ON_LINE || (speed > 1 && off < angleTo(flight.velocity, a));
        pedal = braking ? 'brake' : drive && onLine && speed < wanted ? 'drive' : 'coast';
      }
    }
    return human.fly(flight, mark, pedal, gravity, undefined, rings.loop ? standing : standing.slice(next), openings[next] ?? null);
  };
}

/** Hands from quick to slow, as the race tests fly them: reaction 0.2 to 0.35 s, strokes 0.12 to 0.2 s, aim 2 to 5 px off. */
export const SPREAD: Hands[] = [{ reaction: 0.2, stroke: 0.12, noise: 2 }, ORDINARY, { reaction: 0.3, stroke: 0.18, noise: 4 }, { reaction: 0.35, stroke: 0.2, noise: 5 }];
/** The seeds of each hand's imprecision the race tests fly. */
export const SEEDS = [1, 2];
/** A lap is given this long (s). */
export const LAP_LIMIT = 160;

/** An arena's race course as the game lays it out in `field` as it starts: where the grid's first slot is, which way it faces, and a lap of rings (the pink gate again at its end). */
export function lapOf(field: AsteroidField, arena: ArenaProfile) {
  field.generate(arena.layout);
  const course = new Course(field, arena.layout.seed);
  const rings: Rings = { ...course.lap(), radius: GATE_RADIUS, core: BOOST_RADIUS, line: course.line, loop: true };
  return { start: course.startOf(0, 0, new THREE.Vector3()), facing: course.startHeading(0, new THREE.Vector3()), rings };
}

/** A lap of an arena's race by every hand of SPREAD with every seed of SEEDS, and by a racing bot of `skill`, each in the field as it starts. */
export function raceLaps(field: AsteroidField, arena: ArenaProfile, skill: number, autopilot = false, spread: readonly Hands[] = SPREAD) {
  const laps: { hands: Hands; seed: number; flight: Flight }[] = [];
  for (const hands of spread) {
    for (const seed of SEEDS) {
      const { start, facing, rings } = lapOf(field, arena);
      const flight = startFlight(start, facing);
      laps.push({ hands, seed, flight: flyCourse(field, rings, flight, racer(field, rings, flight, undefined, true, seed, hands, false, autopilot), LAP_LIMIT) });
    }
  }
  const { start, facing, rings } = lapOf(field, arena);
  return { laps, gates: rings.points.length, bot: flyRings(field, rings, start, facing, skill, RACE_SPEED, LAP_LIMIT) };
}
