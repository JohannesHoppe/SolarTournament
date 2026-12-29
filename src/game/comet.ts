import * as THREE from 'three';
import { cos, pow, sin } from '../detmath';
import { Randomizer } from '../random';
import { hash } from '../music/songs';
import { ARENA_LIMIT } from '../world/arena';
import { anchored, blowSpin, MAX_GENERATION, type Asteroid, type AsteroidField, type Obstacle, type Well, wellPull as pullAt } from '../world/asteroids';
import { share } from '../world/bodies';
import { SUN_DIRECTION } from '../world/space';
import { blastEnergy } from './blasts';
import { NOVA_RADIUS } from './items';

/**
 * Comets: now and then a comet crosses the arena, its glowing head first, a wide swarm of grit
 * (its shower) after it, its two harmless tails of gas and dust streaming away from the sun.
 * The head keeps its route, bent only by the arena's massive body: it runs down ships and what
 * is lighter than itself, and bursts on the first rock or hull heavier than itself, which takes
 * its momentum (a rock breaking under the blow). The shower is the real danger, a storm of
 * grit that strikes a ship like lasers, as hard as its energy: the armor takes it, the drive
 * does not. A nova core close by breaks the head into blocks. A black hole or Jupiter's depths
 * swallow a comet, its shower after it.
 *
 * Everything about a comet follows from the room's seed, the round and the field time, which
 * every browser shares: when it comes, from where, how gravity bends it, where each piece of
 * its shower flies. So every browser sees the same comet without a word sent.
 */

/** A round sees a comet in each of these windows of field time (s) with its chance: a first one after the opening minute, a second one late. */
export const COMET_WINDOWS: readonly { from: number; to: number; chance: number }[] = [
  { from: 75, to: 135, chance: 0.75 },
  { from: 175, to: 235, chance: 0.4 },
];
/**
 * The head is sent off this fast (units/s, 600 m/s), and flies on so where no well pulls; a
 * well's gravity speeds it up on its way in (see fly). It crosses the arena (6.75 km) in about 11 s: far slower
 * than a real comet (5 to 25 km/s past a planet, through the arena in under a second), slow
 * enough to be watched coming and dodged, fast enough not to keep the Host waiting.
 */
export const COMET_SPEED = 12000;
/**
 * The head starts this far before the point of its route nearest the field's center (units,
 * 10.8 km), 7.4 km beyond the arena's edge, and flies as far beyond it: at COMET_SPEED it shows
 * 12 s before it reaches the edge, as the warning sounds (see COMET_WARNING), and is in view
 * about 28 s until its shower has left the arena (12 s coming, 11 s across, 5 s of shower).
 */
export const COMET_REACH = 216000;
/** The route passes the field's center within this much (units, 800 m), so it crosses the thick of the field. */
const COMET_MISS = 16000;
/** The route lies within this angle (rad, 35°) of the arena's horizon plane, where the field is. */
const COMET_TILT = 0.6;
/** A massive body in the field's middle (the black hole) is aimed at: the route passes it within this many of its radii, close enough to be caught: at COMET_SPEED the hole's pull bends a route aimed 1.27 radii off into its body. */
const CAPTURE = 1.05;
/** Towards a massive body outside the field (Jupiter) the route dives at an angle of this range (rad, 26° to 43°) as it crosses the center: steep enough that it comes from above its cloud deck, so the body's pull bends it down through it into its depths. */
const DIVE: readonly [number, number] = [0.45, 0.75];
/** Radius of the solid head (units, 70 m). */
export const HEAD_RADIUS = 1400;
/**
 * The flight computer warns this many seconds before the head reaches the arena's edge (s): at
 * COMET_SPEED the head is 7.2 km beyond the edge then, and it crosses from the edge to the
 * center in another 5.6 s: time enough to see where it comes from and get out of its way.
 */
export const COMET_WARNING = 12;
/**
 * The shower: SHOWER_PIECES knots of grit from SHOWER_GAP (units, 60 m) behind the head back to
 * SHOWER_LENGTH (3 km, 5 s at COMET_SPEED) behind it, the swarm widening from SHOWER_NARROW
 * (200 m) to SHOWER_WIDE (700 m) around the route, denser near the head: a band 1.4 km across
 * through the arena's middle, wide enough that the ships fighting there are caught in it unless
 * they get out of its way. Each knot follows the head's route a little later, so the swarm bends
 * with it.
 */
export const SHOWER_PIECES = 2000;
const SHOWER_GAP = 1200;
export const SHOWER_LENGTH = 60000;
const SHOWER_NARROW = 4000;
export const SHOWER_WIDE = 14000;
/**
 * A knot of the shower is grit, grains of ice and rock of a few centimeters (a comet sheds
 * nothing larger in a swarm), KNOT_MASS (kg) of it spread over a cloud PIECE_RADIUS (units, 12 m)
 * across its middle: a ship within its own radius plus this is struck by the knot. At the head's
 * 600 m/s each kilogram brings 180 kJ, so a knot strikes by its energy in the ship's frame (see
 * knotWeight): grit that strips armor and punches through a drive bell, the way a laser does.
 */
export const PIECE_RADIUS = 240;
/** The mass of grit in a knot (kg): at 600 m/s some 4.5 MJ, a solid blow (see knotWeight). */
export const KNOT_MASS = 25;
/** Meters per world unit. */
const METERS = 0.05;
/**
 * How many laser hits a knot of grit weighs, by its kinetic energy at `closing` (units/s, the
 * speed between knot and ship): a laser hit for every KNOT_JOULES (J), the same 0.75 MJ a hull
 * point takes from a sheet of junk torn out at speed (see ship/impact, sheetDamage), two hull
 * points a laser hit. Head-on at 600 m/s about 3 laser hits (6 hull on the armor, 0.6 of the
 * thrust in a drive struck from behind); flying with the swarm, far less.
 */
export const KNOT_JOULES = 1.5e6;
export function knotWeight(closing: number): number {
  const v = closing * METERS;
  return (0.5 * KNOT_MASS * v * v) / KNOT_JOULES;
}
/** The route is kept as the head's position every PATH_STEP seconds of field time, flown in SUBSTEPS steps each. */
const PATH_STEP = 0.1;
const SUBSTEPS = 10;
/** Rounds of raising the aim against the pull of a well outside the field (see makeComet). */
const AIMING = 5;
/** Over the last SQUEEZE seconds before a piece reaches the well, the swarm draws together onto the head's route. */
const SQUEEZE = 3;
/** Over the last STRETCH seconds before the well swallows it, the head is drawn out along its course; FLASH seconds of light mark where it went. */
const STRETCH = 2;
const FLASH = 1.5;
/**
 * The head's mass (kg): a ball of HEAD_RADIUS of dust and ice as loosely packed as real comets'
 * nuclei (500 kg/m³), some 0.7 million tonnes. A solid piece it breaks up on takes its momentum
 * (see strikeWall) and turns at up to SHOVE_SPIN (rad/s) more.
 */
export const HEAD_MASS = (4 / 3) * Math.PI * pow(HEAD_RADIUS / 20, 3) * 500;
const SHOVE_SPIN = 0.12;

/**
 * The tails, pure looks that harm nothing: gas and dust the sun boils off the head, blown
 * straight away from the sun whichever way the comet flies, as real comets' are. The ion tail
 * (ionized gas, cold blue) runs straight down the sun's line, ION_TAIL long (units, 25 km), its
 * half width from ION_WIDTH[0] (200 m) at the head to ION_WIDTH[1] (1.2 km); the dust tail
 * (white-yellow, sunlight on dust) is broader, DUST_WIDTH from 400 m to 4 km, DUST_TAIL long
 * (22 km), and its far end lags DUST_LAG of its length back along the route, curved, since the
 * heavier dust is pushed away more slowly than the gas. Both open out from the head (the half
 * width grows with the way along to the power TAIL_OPENING), brighten over the first TAIL_RISE
 * of their length out of the coma and fade out towards their end. Drawn in by a well, they
 * shrink in width with their length.
 */
const ION_TAIL = 500000;
const ION_WIDTH: readonly [number, number] = [4000, 24000];
const DUST_TAIL = 440000;
const DUST_WIDTH: readonly [number, number] = [8000, 80000];
const DUST_LAG = 0.3;
const TAIL_OPENING = 0.7;
const TAIL_RISE = 0.04;
/** Segments of each tail's ribbon, closer together near the head (the k-th of them at (k / TAIL_SEGMENTS) ** TAIL_SPACING of the length), where the tail opens out: enough for the curve and the rise to look smooth. */
export const TAIL_SEGMENTS = 32;
const TAIL_SPACING = 1.8;
/** The tails fade in over this many seconds as the comet comes into view (s), so they do not pop up. */
const TAIL_FADE_IN = 2;
/** The dust and gas stream away from the sun this fast besides the head's motion (units/s, 50 m/s). */
export const OUTFLOW = 1000;
/**
 * The jets (drawn by game/cometview): from each vent the sun shines into (see world/nucleus, nucleusVents) a narrow
 * stream of gas and dust, up to JET_LENGTH long (units, 1 km; each vent's own share of it, from
 * JET_REACH to 1), its half width from JET_WIDTH[0] (3 m) at the vent to JET_WIDTH[1] (70 m),
 * fanning out; it leaves the vent along the ground's normal
 * turned JET_SUNWARD towards the sun, and the sun's light pushes it back by JET_BEND of its length
 * (growing with the square of the way out), so it rises towards the sun, turns and streams back
 * into the coma. A vent wakes as the sun climbs over it (JET_WAKE, the sine of the sun's height
 * there) and each breathes slowly (JET_BREATH rad/s); the jets are pure looks.
 */
const JET_LENGTH = 20000;
const JET_REACH = 0.45;
const JET_WIDTH: readonly [number, number] = [60, 1400];
const JET_SUNWARD = 0.6;
const JET_BEND = 0.9;
const JET_WAKE: readonly [number, number] = [0, 0.45];
const JET_BREATH = 0.6;
/** How bright a jet is at its vent. */
const JET_BRIGHT = 0.3;

/** One comet of a round: when and where it passes nearest the field's center, its route as gravity bends it, and the seed of its shower. */
export interface Comet {
  /** Field time at which the head passes the point of its route nearest the field's center. */
  readonly at: number;
  /** The direction it flies there (unit length). */
  readonly direction: THREE.Vector3;
  /** The point of its route nearest the field's center. */
  readonly nearest: THREE.Vector3;
  readonly seed: number;
  /** The head's position (x, y, z) every PATH_STEP seconds of field time from `from` on. */
  readonly path: Float64Array;
  readonly from: number;
  /** Field time at which the head starts out, COMET_REACH from the field's center. */
  readonly start: number;
  /** Field time at which the head reaches the arena's edge. */
  readonly edge: number;
  /** Field time at which a well swallows the head; Infinity when it meets none. */
  readonly swallowed: number;
  /**
   * Field time at which the head broke up, Infinity while it has not: on the President's
   * battleship (a body of ice and dust some 140 m across meeting a hull of over a million tonnes
   * at 600 m/s bursts: each kilogram of it brings 180 kJ, far more than holds a loose body
   * together; its shards spray off the armor and are gone in the flash, and the battleship goes
   * down, see CometPlay.play), on a piece of the field heavier than itself (see runDown), or in a
   * nova core's blast (see breakHead). Its shower flies on, each piece stopped by what it meets.
   */
  broken: number;
  /** The last step of the grid of BREAK_STEP this browser looked for pieces in its way (see runDown): the steps between two looks are looked at too. */
  looked: number;
  /** Where and when a nova core broke the head into its blocks (see breakHead, Shower.blockAt); null while no nova did. */
  burst: { readonly at: number; readonly point: THREE.Vector3 } | null;
}

/**
 * A nova core going off near the head breaks it apart. The game's reckoning, as plausible as a
 * game needs: a nova kills a fighter at 800 m (see items, NOVA_RADIUS), which takes some
 * KILL_FLUENCE (J/m², see game/blasts) on its hull, so it sets free about KILL_FLUENCE · 4π (800 m)² ≈ 8e13 J
 * (some 19 kt of TNT). The head, 70 m in radius, catches R² / (4 d²) of it at a distance d, and
 * NOVA_COUPLING of what it catches goes into tearing it apart (the rest flashes its surface off);
 * a loose body of dust and ice that size comes apart at HEAD_STRENGTH (J/kg). So it breaks
 * within NOVA_BREAK of the core's center: about 475 m.
 */
const NOVA_COUPLING = 0.1;
const HEAD_STRENGTH = 60;
/** The nova's energy by the one rule of blasts (game/blasts: KILL_FLUENCE over its kill radius). */
const NOVA_ENERGY = blastEnergy(NOVA_RADIUS);
/** Within this distance of a nova core (units, about 475 m) the head breaks apart (see above). */
export const NOVA_BREAK = Math.sqrt((NOVA_ENERGY * NOVA_COUPLING * pow(HEAD_RADIUS / 20, 2)) / (4 * HEAD_STRENGTH * HEAD_MASS)) * 20;

/**
 * A nova core goes off at `point` at field time `at`: when the head is still whole then and
 * within NOVA_BREAK of it, it breaks into its blocks there (see Shower.blockAt), which fly on
 * along its course at its speed; true then. Every browser hears of the nova with its field time
 * and place, so every browser breaks it alike.
 */
export function breakHead(comet: Comet, at: number, point: THREE.Vector3): boolean {
  if (at >= headEnd(comet) || at < comet.start || headAt(comet, at, head).distanceTo(point) > NOVA_BREAK) return false;
  comet.broken = at;
  comet.burst = { at, point: point.clone() };
  return true;
}

/** Field time at which a comet's head is gone: swallowed by a well or broken up on the battleship. */
export const headEnd = (comet: Comet) => Math.min(comet.swallowed, comet.broken);

/** Field time at which a comet's head starts out. */
export const cometStart = (comet: Comet) => comet.start;
/** Field time at which the last of its shower has flown COMET_REACH past its nearest point, or has followed the head into the well. */
export const cometEnd = (comet: Comet) => Math.min(comet.at + (COMET_REACH + SHOWER_LENGTH) / COMET_SPEED, comet.swallowed + SHOWER_LENGTH / COMET_SPEED + FLASH);

const pull = new THREE.Vector3();
const position = new THREE.Vector3();
const velocity = new THREE.Vector3();

/** A well's pull at a point (units/s²), as the field's gravity has it. */
function wellPull(well: Well | null, point: THREE.Vector3, target: THREE.Vector3) {
  if (!well) return target.set(0, 0, 0);
  target.subVectors(well.position, point);
  const distance = Math.max(target.length(), well.radius);
  return target.setLength(pullAt(well, distance));
}

/**
 * Flies the head through the samples of `path`, from `position` at COMET_SPEED along
 * `direction`, in the well's gravity (leapfrog); returns the index of the first sample inside
 * the well, or -1.
 */
function fly(path: Float64Array, direction: THREE.Vector3, well: Well | null): number {
  const h = PATH_STEP / SUBSTEPS;
  velocity.copy(direction).multiplyScalar(COMET_SPEED);
  position.toArray(path, 0);
  for (let i = 1; i < path.length / 3; i++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      velocity.addScaledVector(wellPull(well, position, pull), h / 2);
      position.addScaledVector(velocity, h);
      velocity.addScaledVector(wellPull(well, position, pull), h / 2);
    }
    position.toArray(path, i * 3);
    if (well && position.distanceTo(well.position) < well.radius) return i;
  }
  return -1;
}

/** The sample of `path` nearest `point`, up to sample `end` (all of them when it is -1). */
function nearestSample(path: Float64Array, point: THREE.Vector3, end: number): number {
  let best = 0;
  let distance = Infinity;
  for (let i = 0; i <= (end < 0 ? path.length / 3 - 1 : end); i++) {
    const d = position.fromArray(path, i * 3).distanceToSquared(point);
    if (d < distance) {
      distance = d;
      best = i;
    }
  }
  return best;
}

/**
 * A comet passing `nearest` about field time `at` in `direction` at COMET_SPEED, seeded
 * `seed`, with its route through the well's gravity, flown from far off: aimed straight at it,
 * a well in the field draws it in; for a well outside the field, it is sent off from twice as
 * far, its aim raised against the pull (AIMING rounds, each by what the last one missed
 * `nearest` by), and its route timed so that it passes `nearest` at `at`, however much the pull
 * sped it up on the way. A well swallows the head where it reaches its body; the route stands
 * still there.
 */
export function makeComet(at: number, direction: THREE.Vector3, nearest: THREE.Vector3, seed: number, well: Well | null = null): Comet {
  const outside = !!well && well.position.length() >= ARENA_LIMIT;
  const launch = (COMET_REACH + SHOWER_LENGTH) * (outside ? 2 : 1);
  let from = at - launch / COMET_SPEED;
  const count = Math.ceil((launch + COMET_REACH) / COMET_SPEED / PATH_STEP) + 2;
  const path = new Float64Array(count * 3);
  const aim = nearest.clone();
  let inside = -1;
  for (let round = outside ? AIMING : 1; round > 0; round--) {
    position.copy(aim).addScaledVector(direction, -launch);
    inside = fly(path, direction, well);
    if (!outside) break;
    const passed = nearestSample(path, nearest, inside);
    if (round > 1) aim.add(nearest).sub(position.fromArray(path, passed * 3));
    else from = at - passed * PATH_STEP;
  }
  if (inside >= 0) for (let i = inside + 1; i < count; i++) path.copyWithin(i * 3, inside * 3, inside * 3 + 3);
  // it starts out the last time it is COMET_REACH from the center before its nearest point
  let start = Math.round((at - from) / PATH_STEP);
  while (start > 0 && position.fromArray(path, start * 3).length() < COMET_REACH) start--;
  let edge = start;
  while (edge < count - 1 && position.fromArray(path, edge * 3).length() > ARENA_LIMIT) edge++;
  return {
    at,
    direction,
    nearest,
    seed,
    path,
    from,
    start: Math.max(from + start * PATH_STEP, from + SHOWER_LENGTH / COMET_SPEED),
    edge: from + edge * PATH_STEP,
    swallowed: inside >= 0 ? from + inside * PATH_STEP : Infinity,
    broken: Infinity,
    looked: -Infinity,
    burst: null,
  };
}

/**
 * The comets of round `round` of a room (or solo round) of `seed`: in each window, with its
 * chance, one; it arrives at the arena's edge about a time of the window, from a direction
 * close to the horizon plane, passing the center within COMET_MISS. A massive body in the
 * field draws it in; one beneath the field it dives towards.
 */
export function cometsOf(seed: number, round: number, well: Well | null = null): Comet[] {
  const comets: Comet[] = [];
  COMET_WINDOWS.forEach((window, n) => {
    const r = new Randomizer((hash(seed, round, 4049, n) % 2147483000) + 1);
    if (r.nextFloat() >= window.chance) return;
    const edge = r.range(window.from, window.to);
    const heading = r.range(0, Math.PI * 2);
    const tilt = r.range(-COMET_TILT, COMET_TILT);
    const direction = new THREE.Vector3(cos(heading) * cos(tilt), sin(tilt), sin(heading) * cos(tilt));
    const dive = r.range(DIVE[0], DIVE[1]);
    // a miss square to the course: around the course by an angle, out by a distance
    const across = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, across);
    const turn = r.range(0, Math.PI * 2);
    const miss = r.range(0, 1);
    const nearest = new THREE.Vector3();
    if (well && well.position.length() < ARENA_LIMIT) {
      // a body in the field: aimed close by it, where its pull catches the head
      nearest.copy(across).multiplyScalar(cos(turn)).addScaledVector(up, sin(turn)).multiplyScalar(miss * well.radius * CAPTURE).add(well.position);
    } else {
      nearest.copy(across).multiplyScalar(cos(turn) * miss * COMET_MISS).addScaledVector(up, sin(turn) * miss * COMET_MISS);
      if (well) {
        // a body beneath the field: the course turned down towards it by the dive
        const down = pull.subVectors(well.position, nearest).normalize();
        direction.addScaledVector(down, -direction.dot(down)).normalize().multiplyScalar(cos(dive)).addScaledVector(down, sin(dive));
      }
    }
    // the head reaches the arena's edge (as far before the nearest point as the field's edge) about `edge`
    comets.push(makeComet(edge + ARENA_LIMIT / COMET_SPEED, direction, nearest, r.nextInt(), well));
  });
  return comets;
}

/**
 * The comets a venue brings: in a round (`round` 0 or more) those of cometsOf; none where it is
 * `calm` (the flight school, and a world raced or fought over, whose ground a head's route would plough
 * through) and none outside a round, so nothing there ever warns of one.
 */
export function roundComets(seed: number, round: number, well: Well | null, calm: boolean): Comet[] {
  return calm || round < 0 ? [] : cometsOf(seed, round, well);
}

/** The comet a browser follows at field time `clock`: the last of `comets` from COMET_WARNING before it starts out to its shower's end; null between them. */
export function cometAt(comets: readonly Comet[], clock: number): Comet | null {
  let comet: Comet | null = null;
  for (const next of comets) if (clock >= cometStart(next) - COMET_WARNING && clock <= cometEnd(next)) comet = next;
  return comet;
}

const sample = new THREE.Vector3();
/** Scratch of headAt alone: its target may be any other. */
const routeEnd = new THREE.Vector3();

/** Where a comet's head is at a field time: on its route, beyond its ends straight on. */
export function headAt(comet: Comet, time: number, target: THREE.Vector3): THREE.Vector3 {
  const last = comet.path.length / 3 - 1;
  const s = (time - comet.from) / PATH_STEP;
  const i = Math.min(Math.max(Math.floor(s), 0), last - 1);
  target.fromArray(comet.path, i * 3);
  return target.lerp(routeEnd.fromArray(comet.path, i * 3 + 3), s - i);
}

/** The head's velocity is taken from where it is this much field time before and after (s): its route bends slowly, even near a well. */
const HEAD_PACE = PATH_STEP / 2;
const before = new THREE.Vector3();

/** How fast a comet's head flies at a field time (units/s, into `target`): from its route, as fast as the well's gravity made it. */
export function headVelocity(comet: Comet, time: number, target: THREE.Vector3): THREE.Vector3 {
  return target.subVectors(headAt(comet, time + HEAD_PACE, target), headAt(comet, time - HEAD_PACE, before)).divideScalar(2 * HEAD_PACE);
}

/** The direction a comet's head flies at a field time (unit length), up to the moment a well swallows it. */
export function courseAt(comet: Comet, time: number, target: THREE.Vector3): THREE.Vector3 {
  const s = Math.min(time, comet.swallowed - PATH_STEP);
  headAt(comet, s, target);
  target.subVectors(headAt(comet, s + PATH_STEP, sample), target);
  return target.lengthSq() > 1e-6 ? target.normalize() : target.copy(comet.direction);
}

const start = new THREE.Vector3();
const segment = new THREE.Vector3();
const toPoint = new THREE.Vector3();

/**
 * The point of a comet's route between field times `from` and `to` (and before the well
 * swallows it) nearest `point`, into `target`; returns the field time the head is there.
 */
export function routeNearest(comet: Comet, point: THREE.Vector3, from: number, to: number, target: THREE.Vector3): number {
  to = Math.min(to, comet.swallowed);
  let best = Infinity;
  let when = from;
  headAt(comet, from, start);
  target.copy(start);
  for (let time = from; time < to; ) {
    const next = Math.min(to, time + PATH_STEP * 5);
    segment.subVectors(headAt(comet, next, sample), start);
    const length = segment.lengthSq();
    const f = length > 0 ? Math.min(1, Math.max(0, toPoint.subVectors(point, start).dot(segment) / length)) : 0;
    toPoint.copy(start).addScaledVector(segment, f);
    const distance = toPoint.distanceToSquared(point);
    if (distance < best) {
      best = distance;
      when = time + (next - time) * f;
      target.copy(toPoint);
    }
    start.copy(sample);
    time = next;
  }
  return when;
}

/**
 * The pieces of a comet's shower, laid out once from its seed: each a distance behind the head
 * and an offset square to the route, which it keeps (the swarm flies with the head, along its
 * route) until the swarm draws together into a well.
 */
export class Shower {
  /** Distance behind the head (units) and offset square to the route (x, y in the route's frame) of each piece. */
  readonly behind = new Float32Array(SHOWER_PIECES);
  readonly offsets = new Float32Array(SHOWER_PIECES * 2);
  readonly across = new THREE.Vector3();
  readonly up = new THREE.Vector3();

  constructor(readonly comet: Comet) {
    const r = new Randomizer((comet.seed % 2147483000) + 1);
    this.across.set(0, 1, 0).cross(comet.direction).normalize();
    this.up.crossVectors(comet.direction, this.across);
    for (let i = 0; i < SHOWER_PIECES; i++) {
      // denser near the head, thinning out towards the end of the tail
      const along = pow(r.nextFloat(), 1.6);
      const width = SHOWER_NARROW + (SHOWER_WIDE - SHOWER_NARROW) * along;
      const angle = r.range(0, Math.PI * 2);
      const out = Math.sqrt(r.nextFloat()) * width;
      this.behind[i] = SHOWER_GAP + along * (SHOWER_LENGTH - SHOWER_GAP);
      this.offsets[i * 2] = cos(angle) * out;
      this.offsets[i * 2 + 1] = sin(angle) * out;
    }
    this.layBlocks();
  }

  /** Where piece `i` is at a field time: where the head was as long ago as it trails it, off to its side. */
  pieceAt(i: number, time: number, target: THREE.Vector3): THREE.Vector3 {
    const lag = time - this.behind[i] / COMET_SPEED;
    const squeeze = Math.min(1, Math.max(0, (this.comet.swallowed - lag) / SQUEEZE));
    return headAt(this.comet, lag, target)
      .addScaledVector(this.across, this.offsets[i * 2] * squeeze)
      .addScaledVector(this.up, this.offsets[i * 2 + 1] * squeeze);
  }

  /** Piece `i` has followed the head into the well, or burst on the battleship's hull (see stop). */
  gone(i: number, time: number): boolean {
    return this.stopped[i] === 1 || time - this.behind[i] / COMET_SPEED >= this.comet.swallowed;
  }

  /** The pieces that burst on the battleship's hull, as this browser saw it (see CometPlay.play): a piece of rock and ice at 600 m/s goes to dust on armor. */
  readonly stopped = new Uint8Array(SHOWER_PIECES);

  /** Piece `i` burst on the battleship's hull. */
  stop(i: number) {
    this.stopped[i] = 1;
  }

  /**
   * The blocks a nova core broke the head into (see breakHead): each flies on with the head's
   * course and speed (the blast's push on the whole of it is a few centimeters a second, nothing
   * to see), spread out from where the head was by up to BLOCK_SPREAD (units/s, 25 m/s) in a
   * direction of its own, laid out from the comet's seed. Each a block of BLOCK_RADIUS: a ship in
   * the way of one is run down as by the head.
   */
  readonly spread = new Float32Array(BLOCKS * 3);
  readonly blockStopped = new Uint8Array(BLOCKS);

  private layBlocks() {
    const r = new Randomizer(((this.comet.seed + 7) % 2147483000) + 1);
    for (let i = 0; i < BLOCKS; i++) {
      const z = r.range(-1, 1);
      const angle = r.range(0, Math.PI * 2);
      const ring = Math.sqrt(1 - z * z);
      const speed = BLOCK_SPREAD * r.range(0.3, 1);
      this.spread[i * 3] = cos(angle) * ring * speed;
      this.spread[i * 3 + 1] = z * speed;
      this.spread[i * 3 + 2] = sin(angle) * ring * speed;
    }
  }

  /** Where block `i` is at a field time, or null while the head is whole, before it broke or once the block burst (see blockStop). */
  blockAt(i: number, time: number, target: THREE.Vector3): THREE.Vector3 | null {
    const burst = this.comet.burst;
    if (!burst || time < burst.at || this.blockStopped[i] === 1 || time >= this.comet.swallowed) return null;
    const since = time - burst.at;
    return headAt(this.comet, time, target).add(blockOffset.set(this.spread[i * 3], this.spread[i * 3 + 1], this.spread[i * 3 + 2]).multiplyScalar(since));
  }

  /** Block `i` burst on what it met. */
  blockStop(i: number) {
    this.blockStopped[i] = 1;
  }
}

/** The blocks of a head a nova broke (see Shower.blockAt), their radius (units, 12 m) and how fast the blast spread them (units/s, 25 m/s at most). */
export const BLOCKS = 36;
export const BLOCK_RADIUS = 240;
const BLOCK_SPREAD = 500;
const blockOffset = new THREE.Vector3();

const head = new THREE.Vector3();
const piece = new THREE.Vector3();
const stone = new THREE.Vector3();
const course = new THREE.Vector3();
const kick = new THREE.Vector3();
const axis = new THREE.Vector3();

/** The grid of field time a comet strikes rock and hull on (s), and how far back it looks for the first touch (s). */
export const BREAK_STEP = 0.1;
const LOOK_BACK = 3;

/**
 * The head runs down what stands in its way: a piece it touches is struck at the first moment of
 * a grid of BREAK_STEP (s) of field time at which it touched it (looked for up to LOOK_BACK
 * back), so every browser strikes it at the same field time, however its frames fell. A piece
 * lighter than the head is run down: a whole rock breaks (its fragments, deterministic from the
 * rock and that time, fly alike everywhere), a piece of one (a fragment, broken junk) goes to
 * dust without pieces, and so do the fragments born in the head's way; `broke` hears of each. On
 * the first piece heavier than it (most of the field's rock and ice: a rock of 110 m outweighs
 * it fifteen times) or solid (a hull section, the junkyard's hub) that its own shape meets, the
 * head breaks up, as on the battleship's hull: each kilogram of it brings 180 kJ, far more than
 * holds a loose body together, and the piece takes its momentum (see strikeWall), unless it
 * stands for good (a world's ground, see world/contacts anchored); what lies beyond it is never
 * reached. Once the well swallowed the head, or it broke up, it strikes nothing.
 */
export function runDown(comet: Comet, field: AsteroidField, time: number, broke: (rock: Asteroid) => void, shoved: (piece: Asteroid, point: THREE.Vector3) => void = () => {}) {
  if (time >= headEnd(comet)) return;
  // a piece it shoved already (a browser that took the field from a snapshot after the head
  // broke up on it): the head broke up when that piece took its motion, and never strikes it twice
  for (const rock of field.asteroids.values()) if (rock.shovedBy === comet.seed && rock.born < comet.broken) comet.broken = rock.born;
  if (time >= headEnd(comet)) return;
  headAt(comet, time, head);
  // the solid piece the head meets first, if it meets one: there it breaks up
  let wall: Asteroid | null = null;
  let wallAt = Infinity;
  for (const rock of field.asteroids.values()) {
    if (!stops(field, rock) || rock.object.position.distanceTo(head) > HEAD_RADIUS + rock.radius + COMET_SPEED * LOOK_BACK) continue;
    const at = firstTouch(comet, field, rock, time, meets);
    if (at !== null && (at < wallAt || (at === wallAt && wall !== null && rock.id < wall.id))) {
      wall = rock;
      wallAt = at;
    }
  }
  for (const rock of field.asteroids.values()) {
    if (stops(field, rock) || rock.object.position.distanceTo(head) > HEAD_RADIUS + rock.radius + COMET_SPEED * LOOK_BACK) continue;
    const at = firstTouch(comet, field, rock, time, touches);
    // what lies beyond where it broke up, it never reaches
    if (at === null || at >= wallAt) continue;
    // a whole rock breaks into its fragments, a piece of one goes to dust
    const broken = rock.generation === 0 ? field.shatter(rock.id, at) : field.pulverize(rock.id, at);
    if (broken) broke(broken);
  }
  comet.looked = Math.floor(time / BREAK_STEP);
  if (wall) strikeWall(comet, field, wall, wallAt, broke, shoved);
}

/** Whether the head breaks up on a piece (see runDown): a solid one, or one heavier than the head. */
function stops(field: AsteroidField, rock: Asteroid): boolean {
  return rock.solid || field.bodyMass(rock) > HEAD_MASS;
}

/** The first moment of the grid of BREAK_STEP the head touched a piece (`touching` says how), looked for up to LOOK_BACK back from `time`: from now back while it touches now, else on the steps since the last look (Comet.looked), which a clock set ahead skipped; null when it did not. */
function firstTouch(comet: Comet, field: AsteroidField, rock: Asteroid, time: number, touching: typeof touches): number | null {
  let step = Math.floor(time / BREAK_STEP);
  const first = Math.max(rock.born - 1e-6, time - LOOK_BACK);
  if (!touching(comet, field, rock, step * BREAK_STEP)) {
    for (let k = Math.max(comet.looked + 1, Math.ceil(first / BREAK_STEP)); k < step; k++) if (touching(comet, field, rock, k * BREAK_STEP)) return k * BREAK_STEP;
    return null;
  }
  while ((step - 1) * BREAK_STEP >= first && touching(comet, field, rock, (step - 1) * BREAK_STEP)) step--;
  return step * BREAK_STEP;
}

/**
 * The head breaks up on a piece at field time `at` (see Comet.broken): its rubble stays with the
 * piece, so the piece takes the head's momentum, the two moving on together at the speed that
 * keeps it (see world/bodies, share: HEAD_MASS against the piece's, or its whole structure's when
 * welded), and the off-center blow sets it tumbling about its center (2/5 m r², as a ball), at
 * most SHOVE_SPIN more. A rock or ice piece that can still break (not solid, not of the last
 * generation) breaks under the blow: some 11 kJ for each kilogram of a 110 m rock, far beyond
 * what holds it together; `broke` hears of it, and each of its fragments takes the same added
 * speed, so the momentum stays. `shoved` hears of what moved with the point struck.
 */
function strikeWall(comet: Comet, field: AsteroidField, wall: Asteroid, at: number, broke: (rock: Asteroid) => void, shoved: (piece: Asteroid, point: THREE.Vector3) => void) {
  comet.broken = at;
  field.positionOf(wall, at, stone);
  // where it struck: the head moved out onto the hull, then its radius back in
  meets(comet, field, wall, at);
  piece.copy(struck).addScaledVector(struckNormal, -HEAD_RADIUS);
  // a world's ground and what stands on it for good take no motion: the head breaks up on them
  if (anchored(wall)) {
    shoved(wall, piece);
    return;
  }
  // the head's momentum as fast as it flies there, the well's pull taken in
  headVelocity(comet, at, kick).multiplyScalar(share(field.bodyMass(wall), HEAD_MASS));
  // a rock that breaks under the blow: its fragments fly on with the head's momentum shared among them
  if (!wall.solid && wall.generation < MAX_GENERATION) {
    const prefix = `${wall.id}.`;
    const broken = field.shatter(wall.id, at);
    if (broken) {
      broke(broken);
      for (const fragment of [...field.asteroids.values()]) {
        if (!fragment.id.startsWith(prefix) || fragment.generation !== wall.generation + 1) continue;
        field.shove(fragment.id, at, kick, fragment.spinAxis, fragment.spinRate, comet.seed);
      }
      shoved(wall, piece);
      return;
    }
  }
  blowSpin(wall, stone.subVectors(piece, stone), kick, SHOVE_SPIN, axis);
  const rate = axis.length();
  if (rate > 1e-9) axis.divideScalar(rate);
  else axis.copy(wall.spinAxis);
  field.shove(wall.id, at, kick, axis, rate, comet.seed);
  field.posed(wall);
  shoved(wall, piece);
}

const struck = new THREE.Vector3();
const struckNormal = new THREE.Vector3();
const burstAt = new THREE.Vector3();

/**
 * The shower meets what stands in the field besides the battleship (rock, ice, junk, hull,
 * wreckage, the rings, the sponsor cores) at field time `time`, `since` seconds after it last
 * did: each piece that met something on its way since bursts there, as on the battleship's armor
 * (see meetObstacle). `hit` says whether the way from `from` to `to` meets something, writing
 * where into `at`; `burst` hears of each piece with where it burst.
 */
export function meetSolids(shower: Shower, time: number, since: number, hit: (from: THREE.Vector3, to: THREE.Vector3, at: THREE.Vector3) => boolean, burst: (point: THREE.Vector3) => void) {
  for (let i = 0; i < SHOWER_PIECES; i++) {
    if (shower.gone(i, time)) continue;
    shower.pieceAt(i, time, piece);
    shower.pieceAt(i, time - since, stone);
    if (!hit(stone, piece, burstAt)) continue;
    shower.stop(i);
    burst(burstAt);
  }
}

/** Whether the head touches a solid piece's own shape (its box, its measured surface) at a field time; where it touched in `struck` (the head moved out onto it) and `struckNormal`. */
function meets(comet: Comet, field: AsteroidField, rock: Asteroid, time: number): boolean {
  if (field.positionOf(rock, time, stone).distanceTo(headAt(comet, time, struck)) >= HEAD_RADIUS + rock.radius) return false;
  field.pose(rock, time);
  const touching = field.resolve(rock, struck, HEAD_RADIUS, struckNormal) !== null;
  field.posed(rock);
  return touching;
}

/**
 * The comet meets what else stands in the field (the President's battleship, see Comet.broken)
 * at field time `time`, `since` seconds after it last did: its head breaks up where it touches it
 * (true then, the head's end set to `time`), and each piece of its `shower` that touches it, or
 * met it on its way since (a piece flies 10 m in a frame at 60 frames a second, as far as a
 * battery's barrels are thick), bursts there (`burst` hears of each, with where), so the hull is
 * cover from the swarm. Only the browser that `decides` (the lead browser, or a solo round) ends
 * the head on its own view of the obstacle; the others take its word (see Fleet.rammedAt).
 */
export function meetObstacle(comet: Comet, shower: Shower | null, obstacle: Obstacle, time: number, since: number, burst: (point: THREE.Vector3) => void = () => {}, decides = true): boolean {
  const broke = decides && time < headEnd(comet) && obstacle.touches(headAt(comet, time, head), HEAD_RADIUS);
  if (broke) comet.broken = time;
  // the swarm trails the head by up to its length, as wide as it spreads
  if (!shower || headAt(comet, time, head).distanceTo(obstacle.position) > SHOWER_LENGTH + SHOWER_WIDE + OBSTACLE_REACH) return broke;
  for (let i = 0; i < SHOWER_PIECES; i++) {
    if (shower.gone(i, time)) continue;
    shower.pieceAt(i, time, piece);
    if (piece.distanceTo(obstacle.position) > OBSTACLE_REACH + COMET_SPEED * since * 2) continue;
    if (!obstacle.touches(piece, PIECE_RADIUS)) {
      // its way since: from where it was, as far as it came
      const way = shower.pieceAt(i, time - since, stone).distanceTo(piece);
      if (way < 1) continue;
      const hit = obstacle.ray(stone, course.subVectors(piece, stone).divideScalar(way), way);
      if (hit === null) continue;
      piece.copy(stone).addScaledVector(course, hit);
    }
    shower.stop(i);
    burst(piece);
  }
  return broke;
}

/** Nothing standing in the field reaches farther from its center than this (units, 1 km): the battleship's 640 m with room. */
const OBSTACLE_REACH = 20000;

function touches(comet: Comet, field: AsteroidField, rock: Asteroid, time: number): boolean {
  return field.positionOf(rock, time, stone).distanceTo(headAt(comet, time, piece)) < HEAD_RADIUS + rock.radius;
}

/** The two tails: how long, how wide at the head and at the end, how far their end lags back along the route, how bright at the head, and their color. */
export const TAILS: readonly { length: number; width: readonly [number, number]; lag: number; bright: number; tint: THREE.Color }[] = [
  { length: ION_TAIL, width: ION_WIDTH, lag: 0, bright: 0.9, tint: new THREE.Color(0.35, 0.62, 1) },
  { length: DUST_TAIL, width: DUST_WIDTH, lag: DUST_LAG, bright: 0.32, tint: new THREE.Color(1, 0.9, 0.7) },
];
/** Away from the sun: where the tails stream. */
export const AWAY = SUN_DIRECTION.clone().negate();
const behind = new THREE.Vector3();
const lane = new THREE.Vector3();
const next = new THREE.Vector3();
const flow = new THREE.Vector3();
const along = new THREE.Vector3();

/** The way the dust tail lags for a head flying along `course`: back along it, square to the sun's line (unit length; zero when the comet flies along the sun's line). */
export function lagOf(course: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
  target.copy(course).addScaledVector(AWAY, -course.dot(AWAY)).negate();
  return target.lengthSq() > 1e-6 ? target.normalize() : target.set(0, 0, 0);
}

/** How far along its tail (0 at the head, 1 at the end) the k-th point of its ribbon lies. */
export const shareOf = (k: number) => pow(k / TAIL_SEGMENTS, TAIL_SPACING);

/** A tail's half width (units) at share `s` of its length, `scale` of it drawn (see TAILS). */
export const halfWidth = (t: number, s: number, scale: number) => (TAILS[t].width[0] + (TAILS[t].width[1] - TAILS[t].width[0]) * pow(s, TAIL_OPENING)) * scale;

/** The point of tail `t` at share `s` of its length, `scale` of it drawn, for a head at `head` whose dust lags along `lag` (see lagOf). */
export function tailAt(t: number, s: number, head: THREE.Vector3, lag: THREE.Vector3, scale: number, target: THREE.Vector3): THREE.Vector3 {
  const length = TAILS[t].length * scale;
  return target.copy(head).addScaledVector(AWAY, s * length).addScaledVector(lag, TAILS[t].lag * s * s * length);
}

/** The way tail `t` runs at share `s` of its length (unit length), its dust lagging along `lag`: along the sun's line, curving back along the route (tailAt's slope). */
export function tailAxis(t: number, s: number, lag: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
  return target.copy(AWAY).addScaledVector(lag, 2 * TAILS[t].lag * s).normalize();
}

/** How bright tail `t` is at share `s` of its length, the tails showing at `strength` (see cometPhase): rising out of the coma over TAIL_RISE of its length, fading out towards its end. */
export function tailLight(t: number, s: number, strength: number): number {
  return TAILS[t].bright * strength * Math.min(1, s / TAIL_RISE) * pow(1 - s, 1.5);
}

/** How a comet shows at a field time (see cometPhase). */
export interface CometPhase {
  /** The head flies on: no well swallowed it, it has not broken up. */
  flying: boolean;
  /** How far a well draws the head out along its course (0 to 1, over its last STRETCH seconds). */
  stretch: number;
  /** The flash where the head went shows, and how far it has faded (0 to 1, over FLASH seconds). */
  flashing: boolean;
  flash: number;
  /** How much of the tails is left after the head went (1 while it flies, down to 0 as the shower follows it in). */
  drawnIn: number;
  /** How strongly the tails show (0 to 1): faded in over TAIL_FADE_IN as the comet comes, drawn in after the head went. */
  strength: number;
  /** The share of the tails' length drawn, never quite nothing. */
  scale: number;
}

/** How `comet` shows at field time `time`, written into `target`. */
export function cometPhase(comet: Comet, time: number, target: CometPhase): CometPhase {
  const left = headEnd(comet) - time;
  target.flying = left > 0;
  target.stretch = Math.max(0, 1 - (comet.swallowed - time) / STRETCH);
  target.flashing = !target.flying && -left < FLASH;
  target.flash = target.flashing ? -left / FLASH : 0;
  target.drawnIn = target.flying ? 1 : Math.max(0, 1 + (left * COMET_SPEED) / SHOWER_LENGTH);
  target.strength = Math.min(1, Math.max(0, (time - comet.start) / TAIL_FADE_IN)) * target.drawnIn;
  target.scale = Math.max(target.drawnIn, 0.01);
  return target;
}

const ahead = new THREE.Vector3();
const astern = new THREE.Vector3();
/** The velocity of the dust in a comet's tails at field time `time` (units/s): the head's over the second around it, and OUTFLOW away from the sun. */
export function dustVelocity(comet: Comet, time: number, target: THREE.Vector3): THREE.Vector3 {
  return target.subVectors(headAt(comet, time + 0.5, ahead), headAt(comet, time - 0.5, astern)).addScaledVector(AWAY, OUTFLOW);
}

/** How strongly the jet of vent `j` streams at field time `time`, the vent's ground facing along `normal` (unit length, in the world): dormant while the sun stands below its JET_WAKE, breathing slowly. */
export function jetStrength(normal: THREE.Vector3, time: number, j: number): number {
  const wake = THREE.MathUtils.smoothstep(normal.dot(SUN_DIRECTION), JET_WAKE[0], JET_WAKE[1]);
  return wake * (0.75 + 0.25 * sin(time * JET_BREATH + j * 2.1));
}

/** The way a jet leaves a vent whose ground faces along `normal`: turned JET_SUNWARD towards the sun (unit length; `target` may be `normal`). */
export function jetFlow(normal: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
  return target.copy(normal).addScaledVector(SUN_DIRECTION, JET_SUNWARD).normalize();
}

/** The length of vent `j`'s jet (units): its own share of JET_LENGTH, from JET_REACH to all of it, spread evenly by the golden ratio. */
export const jetLength = (j: number) => JET_LENGTH * (JET_REACH + (1 - JET_REACH) * ((j * 0.618034) % 1));

/** The point of a jet at share `s` of its `length`, leaving `start` along `flow` and bent back by the sun's light (JET_BEND), into `point`, and the way it runs there into `axis` (unit length). */
export function jetAt(start: THREE.Vector3, flow: THREE.Vector3, length: number, s: number, point: THREE.Vector3, axis: THREE.Vector3) {
  point.copy(start).addScaledVector(flow, length * s).addScaledVector(AWAY, length * JET_BEND * s * s);
  axis.copy(flow).addScaledVector(AWAY, 2 * JET_BEND * s).normalize();
}

/** A jet's half width at share `s` of its length (units), fanning out from the vent. */
export const jetHalf = (s: number) => JET_WIDTH[0] + (JET_WIDTH[1] - JET_WIDTH[0]) * pow(s, 0.7);

/** A jet's light at share `s` of its length, streaming at `strength` (see jetStrength): rising just out of the vent, fading out towards its end. */
export const jetLight = (strength: number, s: number) => JET_BRIGHT * strength * Math.min(1, s * 12) * (1 - s) * (1 - s);

/**
 * How deep `point` lies in the deeper of a comet's two tails, its head at `head` flying along
 * `course` and `scale` of their length drawn: 0 outside, 1 on the axis at the head, falling off
 * to the edge and towards the end. Pure looks and feel: nothing in a tail harms a ship.
 */
export function tailDepth(head: THREE.Vector3, course: THREE.Vector3, scale: number, point: THREE.Vector3): number {
  lagOf(course, behind);
  let deepest = 0;
  for (let t = 0; t < TAILS.length; t++) {
    tailAt(t, 0, head, behind, scale, lane);
    for (let k = 0; k < TAIL_SEGMENTS; k++) {
      const s0 = shareOf(k);
      const s1 = shareOf(k + 1);
      tailAt(t, s1, head, behind, scale, next);
      along.subVectors(next, lane);
      const span = along.lengthSq();
      const f = span > 0 ? Math.min(1, Math.max(0, flow.subVectors(point, lane).dot(along) / span)) : 0;
      const s = s0 + (s1 - s0) * f;
      const half = halfWidth(t, s, scale);
      const off = flow.copy(lane).addScaledVector(along, f).distanceTo(point);
      if (off < half) deepest = Math.max(deepest, (1 - off / half) * (1 - s));
      lane.copy(next);
    }
  }
  return deepest;
}
