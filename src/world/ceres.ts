import * as THREE from 'three';
import { hypot } from '../detmath';
import { absHigh, absLow, curveLow, distanceHigh } from './ceiling';
import { reliefPiece } from './horizon';
import { Noise } from './noise';
import { Randomizer } from '../random';
import type { Placement } from './asteroids';

/**
 * Occator on Ceres (the campaign's chapter 3, see docs/campaign/): the Rockborn's capital built
 * into the inner wall of the crater Occator. Where things are, for the field and its scenery
 * (world/occator).
 *
 * The place's y is the true vertical. The field flies over the market terrace, a shelf of the
 * crater's wall. Behind it the wall climbs to the rim's crest as such walls do: it has slumped in
 * slices, each a cliff over a slope of its own scree with a bench behind it (see FACES). The
 * cliffs wander, so the benches are wide here and pinched out there, and spurs and gullies run
 * down them. Before the terrace its edge drops to the crater floor, which runs out some 40 km to
 * the bright salt of Cerealia Facula round the dome in the crater's middle. The Rockborn live
 * where the wall gives shelter: in villages at the foot of its cliffs (see VILLAGES), the rest of
 * it bare rock.
 *
 * The place is laid out along its own axes: `u` across the wall, from the crater towards the
 * rim, and `w` along it. The crater lies towards the sun, so the low sun of the place lights the
 * wall's faces: world x is -w, world z is u (see onPlace).
 */

/** 1 km in units. */
const KM = 20000;

/** A point of the place's own axes (u across the wall towards the rim, w along it) in the world. */
export const onPlace = (u: number, y: number, w: number) => new THREE.Vector3(-w, y, u);

/** Towards the sun over Occator (in the world): low and along the wall, so its spurs and gullies throw their shadows across it and every bed stands out. */
export const OCCATOR_SUN = onPlace(-0.62, 0.3, -0.85).normalize();

/** The market terrace under the field's center (units, 60 m below it). */
export const TERRACE = -1200;
/** Ceres's pull on its surface (units/s²): 0.28 m/s², about a 35th of a g, from its mass of 9.4 × 10²⁰ kg over its mean radius of 470 km. */
export const CERES_FALL = 5.6;
/** Ceres's mean radius (units, 470 km). */
const CERES_RADIUS = 470 * KM;

/** The terrace's edge over the crater floor along u (units), wandering by EDGE_WANDER (450 m) once every few kilometers. */
export const TERRACE_EDGE = -2 * KM;
const EDGE_WANDER = 9000;
const EDGE_SCALE = 50000;
/** The foot of the wall's first cliff at the market (units, u). */
export const CLIFF_X = 0.8 * KM;
/** The wall above the terrace: FACES cliffs, each some STEP_RISE high (units, 300 m, a third more or less along it) and STEP_DEPTH (1.2 km) behind the last, up to the rim's crest. */
export const FACES = 4;
const STEP_RISE = 6000;
const STEP_DEPTH = 1.2 * KM;
const RISE_SWAY = 0.35;
const RISE_SCALE = 70000;
/** How far a cliff's line wanders (units, 550 m), once every few kilometers, and its spurs and gullies (260 m, every 700 m or so, smaller ones in them); the first cliff stands calm round the market (within CALM_FROM along w, all of it back at CALM_TO). */
const WANDER = 11000;
const WANDER_SCALE = 42000;
const SPUR = 5200;
const SPUR_SCALE = 15000;
const CALM_FROM = 2400;
const CALM_TO = 8000;
/**
 * A cliff's outline: how far behind its line (units, negative before it) it stands at what share
 * of its rise. Before the line the scree, up to SCREE of the rise at the angle loose rock comes to
 * rest at, thicker here and thinner there; from it on the rock: a sheer face, a ledge halfway,
 * another face, the lip crumbled round.
 */
const SCREE = 0.3;
const SCREE_LINE = [[-4200, 0], [-2300, 0.32], [0, 1]] as const;
const ROCK_LINE = [[0, 0], [650, 0.42], [1500, 0.5], [2250, 0.92], [3800, 1]] as const;
/** The rim's crest, behind the last cliff's bench. */
const CREST_X = CLIFF_X + FACES * STEP_DEPTH;
/** Low swells over the benches and the terrace (units, 6 m, some 300 m across), gentle enough to build on. */
const SWELL = 120;
const SWELL_SCALE = 6000;
const lineNoise = new Noise(3021);
const spurNoise = new Noise(3022);
const riseNoise = new Noise(3023);
const screeNoise = new Noise(3024);
const swells = new Noise(3025);

/** The crater floor under the terrace's edge (units, 1.5 km below the terrace). */
const FLOOR = TERRACE - 1.5 * KM;
/** Occator's radius (units, 46 km), its middle along -u from the rim's crest above the field. */
const OCCATOR_RADIUS = 46 * KM;
const CENTER_X = CREST_X - OCCATOR_RADIUS;
/** Cerealia Tholus, the dome in the crater's middle: 3 km across, 400 m high, in a pit 9 km across and 300 m deep. */
const DOME_RADIUS = 1.5 * KM;
const DOME_HEIGHT = 0.4 * KM;
const PIT_RADIUS = 4.5 * KM;
const PIT_DEPTH = 0.3 * KM;
/** Hills and slumps over the floor, a few hundred meters, some 6 km across; none on the field's ground. */
const HILLS = 0.25 * KM;
const HILL_SCALE = 6 * KM;
/** Where the hills begin (units, 8 km out), beyond the field's ground. */
const HILLS_FROM = 8 * KM;
const hillNoise = new Noise(3003);

/** How far the scenery reaches from the field (units, 160 km): across the crater and past its far rim. */
export const SURFACE_REACH = 160 * KM;

/** The middle of Occator, on its floor: where Cerealia Facula lies (along the place's axes, u and w). */
const CEREALIA_U = CENTER_X;
const CEREALIA_W = 0;
/** Vinalia Faculae, the thinner bright spots east of the middle: their middle (u, w). */
const VINALIA_U = CENTER_X + 16 * KM;
const VINALIA_W = 12 * KM;
/** Cerealia Facula in the world (units). */
export const CEREALIA = onPlace(CEREALIA_U, FLOOR, CEREALIA_W);

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
/** The share a line of points (see ROCK_LINE) reaches at `d`: level before its first and after its last. */
function along(line: readonly (readonly [number, number])[], d: number): number {
  if (d <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    if (d < x1) return y0 + ((y1 - y0) * (d - x0)) / (x1 - x0);
  }
  return line[line.length - 1][1];
}
/** How much of its wander the first cliff has at w: none before the market, all of it farther along. */
const calm = (k: number, off: number) => (k > 1 ? 1 : smooth((off - CALM_FROM) / (CALM_TO - CALM_FROM)));
/** Where cliff k would run without its wander (units, u). */
const faceLine = (k: number) => CLIFF_X + (k - 1) * STEP_DEPTH;
/** How far cliff k's line runs behind faceLine at w. */
const wander = (k: number, w: number) => calm(k, Math.abs(w)) * (WANDER * lineNoise.fractal(w / WANDER_SCALE, k * 7.3, 0.5, 2) + SPUR * spurNoise.fractal(w / SPUR_SCALE, k * 5.1, 0.5, 3));
/** How high cliff k is at w (units), and how thick its scree lies (0 to 1). */
const riseOf = (k: number, w: number) => STEP_RISE * (1 + calm(k, Math.abs(w)) * RISE_SWAY * riseNoise.fractal(w / RISE_SCALE, k * 3.7, 0.5, 2));
const clampShare = (value: number) => Math.min(1, Math.max(0, value));
const screeOf = (k: number, w: number) => calm(k, Math.abs(w)) * clampShare(0.65 + 1.1 * screeNoise.fractal(w / 9000, k * 9.7, 0.5, 2));
/** The share of its rise a cliff has `d` behind its line, its scree `scree` thick; it never falls with either. */
const cliffShare = (d: number, scree: number) => (d < 0 ? SCREE * scree * along(SCREE_LINE, d) : SCREE * scree + (1 - SCREE * scree) * along(ROCK_LINE, d));
/** How far before and behind faceLine a cliff can still be rising: beyond, its noise need not be asked. */
const FACE_REACH = WANDER + SPUR + 4200;

/**
 * Ceres's surface (units, its height) over the world's (x, z): the crater floor out from the
 * terrace's edge, the pit and Cerealia's dome in the middle, the far wall climbing to the rim,
 * the cliffs and benches of the near wall to its crest, Ceres's curve beyond the rim.
 */
export function surfaceHeight(x: number, z: number): number {
  return planHeight(z, -x);
}

/** surfaceHeight along the place's axes (u, w). */
export function planHeight(u: number, w: number): number {
  const out = hypot(u - CENTER_X, w);
  // how far towards the rim, along the crater's radius: u itself before the field's middle
  const s = out - OCCATOR_RADIUS + CREST_X;
  let height = TERRACE;
  for (let k = 1; k <= FACES; k++) {
    const d = s - faceLine(k);
    if (d > -FACE_REACH) height += riseOf(k, w) * (d > FACE_REACH ? 1 : cliffShare(d - wander(k, w), screeOf(k, w)));
  }
  // over the terrace's edge, down to the floor within a kilometer, then the floor out to the middle
  if (s < TERRACE_EDGE + EDGE_WANDER) height += (FLOOR - TERRACE) * smooth((TERRACE_EDGE + EDGE_WANDER * lineNoise.fractal(w / EDGE_SCALE, 0.7, 0.5, 3) - s) / KM);
  if (out < PIT_RADIUS) height -= PIT_DEPTH * (1 - smooth(out / PIT_RADIUS));
  if (out < DOME_RADIUS) height += DOME_HEIGHT * (1 - (out * out) / (DOME_RADIUS * DOME_RADIUS));
  // the rim's outer flank falling away
  height -= 1.2 * KM * smooth((s - CREST_X) / (15 * KM));
  height += SWELL * swells.fractal(u / SWELL_SCALE, 0.4, w / SWELL_SCALE, 2);
  // hills over all of it but near the field, and Ceres's own curve
  const near = Math.min(1, Math.max(0, (hypot(u, w) - HILLS_FROM) / (8 * KM)));
  if (near) height += HILLS * hillNoise.fractal(u / HILL_SCALE, 0.5, w / HILL_SCALE, 4) * near;
  return height - (u * u + w * w) / (2 * CERES_RADIUS);
}

const span = { lo: 0, hi: 0 };
/**
 * The most surfaceHeight gives over a rectangle of the field's ground (see world/ceiling), where
 * no hills stand and the crater's middle lies far off: every cliff and the terrace's edge only
 * rise towards the rim, so the ground is highest at the rectangle's farthest reach towards it,
 * each cliff's line at its nearest, its rise and its scree at their most, each by its noise's
 * lattice; the swells by theirs, the curve at its least.
 */
function surfaceCeiling(x0: number, z0: number, x1: number, z1: number): number {
  const [w0, w1] = [-x1, -x0];
  const s = distanceHigh(z0, w0, z1, w1, CENTER_X, 0) - OCCATOR_RADIUS + CREST_X;
  const [off0, off1] = [absLow(w0, w1), absHigh(w0, w1)];
  const range = (noise: Noise, scale: number, y: number, octaves: number) => noise.fractalRange(w0 / scale, w1 / scale, y, y, 0.5, 0.5, octaves, span);
  let height = TERRACE;
  for (let k = 1; k <= FACES; k++) {
    if (s - faceLine(k) <= -FACE_REACH) continue;
    const [least, most] = [calm(k, off0), calm(k, off1)];
    const line = WANDER * range(lineNoise, WANDER_SCALE, k * 7.3, 2).lo + SPUR * range(spurNoise, SPUR_SCALE, k * 5.1, 3).lo;
    const rise = range(riseNoise, RISE_SCALE, k * 3.7, 2).hi;
    const scree = most * clampShare(0.65 + 1.1 * range(screeNoise, 9000, k * 9.7, 2).hi);
    height += STEP_RISE * (1 + RISE_SWAY * rise * (rise > 0 ? most : least)) * cliffShare(s - faceLine(k) - line * (line < 0 ? most : least), scree);
  }
  height += (FLOOR - TERRACE) * smooth((TERRACE_EDGE + EDGE_WANDER * range(lineNoise, EDGE_SCALE, 0.7, 3).lo - s) / KM);
  height += SWELL * swells.fractalRange(z0 / SWELL_SCALE, z1 / SWELL_SCALE, 0.4, 0.4, w0 / SWELL_SCALE, w1 / SWELL_SCALE, 2, span).hi;
  return height - curveLow(x0, z0, x1, z1, CERES_RADIUS);
}

/** How far the ground's solid piece reaches from the field's middle (units, 5 km square: past the foot of the last cliff), and how deep under its highest point (under the crater's floor). */
export const GROUND_HALF = new THREE.Vector3(5 * KM, 36000, 5 * KM);
const GROUND_TOP = TERRACE + FACES * STEP_RISE * (1 + RISE_SWAY) + SWELL;
/** The ground as the field's piece (see reliefPiece): its relief in its box's coordinates, and its placement as a type of the yards' set. */
const piece = reliefPiece(surfaceHeight, GROUND_HALF, GROUND_TOP, surfaceCeiling);
export const groundRelief = piece.relief;

/** Where cliff k stands (u) at w at `share` of its rise (0 its line, 1 its lip): what is built onto it sits there. */
export function onFace(k: number, w: number, share: number): THREE.Vector3 {
  const scree = SCREE * screeOf(k, w);
  const target = (share - scree) / (1 - scree);
  let d = 0;
  for (let i = 1; i < ROCK_LINE.length; i++) {
    const [x0, y0] = ROCK_LINE[i - 1];
    const [x1, y1] = ROCK_LINE[i];
    if (target > y0) d = x0 + (x1 - x0) * Math.min(1, (target - y0) / (y1 - y0));
  }
  const s = faceLine(k) + wander(k, w) + d;
  const from = s + OCCATOR_RADIUS - CREST_X;
  const u = CENTER_X + Math.sqrt(from * from - w * w);
  return new THREE.Vector3(u, planHeight(u, w), w);
}

/**
 * How bright the salt lies at the world's (x, z): 1 over Cerealia Facula, the pit and its dome
 * covered whole (9 km across) and thinning out within 3 km round it, less over Vinalia's thinner
 * spots, 0 on the dark floor.
 */
export function saltAt(x: number, z: number): number {
  const u = z;
  const w = -x;
  const cerealia = 1 - smooth((hypot(u - CEREALIA_U, w - CEREALIA_W) - PIT_RADIUS) / (3 * KM));
  const vinalia = 0.55 * (1 - smooth((hypot(u - VINALIA_U, w - VINALIA_W) - 2 * KM) / (3 * KM)));
  return Math.max(cerealia, vinalia);
}

/**
 * The villages of the capital: each in the shelter of a cliff, on the bench at its foot (`k` the
 * cliff behind it) round `w`, `size` how much of it there is (1 a town's quarter): domes sunk
 * into the bench and joined by tunnels, and dwellings cut into the cliff over them (see
 * world/occator). Between them the wall is empty.
 */
export interface Village {
  k: number;
  w: number;
  size: number;
}
export const VILLAGES: readonly Village[] = [
  { k: 1, w: -9500, size: 0.9 },
  { k: 1, w: 13500, size: 0.6 },
  { k: 1, w: 47000, size: 0.4 },
  { k: 2, w: -7000, size: 1 },
  { k: 2, w: 27000, size: 0.6 },
  { k: 2, w: -48000, size: 0.45 },
  { k: 3, w: 9000, size: 0.8 },
  { k: 3, w: -26000, size: 0.5 },
  { k: 4, w: -9000, size: 0.5 },
];

/** A habitat dome: where the middle of its sphere lies along the place's axes (u, y, w), SUNK of its radius under the ground, its radius (units), and its village. */
export interface HabitatDome {
  at: THREE.Vector3;
  radius: number;
  village: number;
}
/** How deep a dome's middle lies under the ground, as a share of its radius: dug in against radiation and cold, so its flanks meet the ground at a slant. */
export const SUNK = 0.3;
/** The least and the most between two domes of a village (units, 12 m and 60 m): near enough for a tunnel. */
const DOME_GAP = [240, 1200] as const;
/** The steepest ground a dome is dug into: how much the ground may differ round its foot, as a share of its radius. */
const DOME_LEVEL = 0.22;
/** The strip at a cliff's foot that is left free (units, 190 m from its line). */
const MAINS_ROOM = 3800;
export const DOMES: readonly HabitatDome[] = (() => {
  const r = new Randomizer(3003);
  const domes: HabitatDome[] = [];
  VILLAGES.forEach(({ k, w, size }, village) => {
    const own: HabitatDome[] = [];
    const wanted = Math.round(3 + 6 * size);
    for (let tries = 0; tries < 400 && own.length < wanted; tries++) {
      // the first the largest, the others round it, a few large and more small
      const radius = own.length === 0 ? r.range(1500, 1900) * (0.7 + 0.4 * size) : 520 + 1000 * r.nextFloat() * r.nextFloat();
      const beside = own.length ? own[Math.floor(r.nextFloat() * own.length)] : null;
      const at = beside ? new THREE.Vector3(beside.at.x + r.range(-1, 1) * (beside.radius + radius + DOME_GAP[1]), 0, beside.at.z + r.range(-1, 1) * (beside.radius + radius + DOME_GAP[1])) : new THREE.Vector3(onFace(k, w, 0).x - r.range(4000, 6500) - radius, 0, w + r.range(-1500, 1500));
      const y = planHeight(at.x, at.z);
      at.y = y - SUNK * radius;
      let [low, high] = [y, y];
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
        const h = planHeight(at.x + a * radius, at.z + b * radius);
        low = Math.min(low, h);
        high = Math.max(high, h);
      }
      const apart = (dome: HabitatDome) => hypot(dome.at.x - at.x, dome.at.z - at.z) - dome.radius - radius;
      // off the lane to the market and off steep ground, the ground behind it at the scree's foot left to the mains (see world/works)
      if (at.x + radius > onFace(k, at.z, 0).x - MAINS_ROOM) continue;
      if (high - low > DOME_LEVEL * radius || (k === 1 && Math.abs(at.z) < 3600 + radius)) continue;
      if (own.some((dome) => apart(dome) < DOME_GAP[0]) || (beside && apart(beside) > DOME_GAP[1])) continue;
      own.push({ at, radius, village });
    }
    domes.push(...own);
  });
  return domes;
})();

/** The market's gallery: its mouth in the face of the wall's first cliff, over the terrace, facing the field (u, y, w; units). */
export const MARKET_PLAN = new THREE.Vector3(CLIFF_X, TERRACE + 2400, 0);
/** The market's mouth in the world. */
export const MARKET = onPlace(MARKET_PLAN.x, MARKET_PLAN.y, MARKET_PLAN.z);
/** Where a ship holds to be taken in by the market's dock: 80 m before its mouth, in the world. */
export const MARKET_DOCK = onPlace(CLIFF_X - 1600, MARKET_PLAN.y, MARKET_PLAN.z);
/** The mouth's half width and half height (units, 60 m by 40 m). */
export const MARKET_HALF = new THREE.Vector2(1200, 800);

/** The market's gatehouse (units: 142 m wide, 180 m high, 110 m deep): built onto the foot of the cliff before the market's gallery, standing on the terrace, the mouth in its front. */
export const GATE_HALF = new THREE.Vector3(1420, 1800, 1100);
/** Its front stands this far before the cliff's line (units, 10 m). */
const GATE_OUT = 200;
export const GATE_PLAN = new THREE.Vector3(CLIFF_X - GATE_OUT + GATE_HALF.z, TERRACE + GATE_HALF.y - 100, 0);
export const GATE_FRONT = CLIFF_X - GATE_OUT;

/**
 * The Works: what the whole capital lives on, in one place on the terrace beside the lane, since a
 * town of this size is no row of outposts each with its own plant: the reactor, the water drawn
 * from Ceres's ice and split for its oxygen, the sewage settled and cleaned; and from there the
 * mains to every village (see world/works). Its middle on the ground, along the place's axes.
 */
export const WORKS_PLAN = (() => {
  const [u, w] = [3000, 27000];
  return new THREE.Vector3(u, planHeight(u, w), w);
})();
/** The reactor's containment there (see world/works): its middle beside the Works', its radius, its height over the ground (units: 30 m, 75 m), solid. */
export const REACTOR = { u: 900, w: -900, radius: 600, height: 1500 } as const;
const REACTOR_HALF = new THREE.Vector3(REACTOR.radius * 0.8, REACTOR.height / 2, REACTOR.radius * 0.8);

/** The box inside a dome's shell over the ground: its half extents, and how high over the dome's middle it stands. */
const domeHalf = ({ radius }: HabitatDome) => new THREE.Vector3(radius * 0.58, radius * 0.275, radius * 0.58);
const DOME_BOX_UP = 0.3;

/**
 * Occator's pieces of the field, of kind 'rack' (`first` the first of their types in the yards'
 * set, see world/yard): the ground, a box whose top is its relief, then one type per dome, each
 * the box inside its shell, the market's gatehouse and the Works' reactor (OCCATOR_BOXES).
 */
export function occatorPlacements(first: number): Placement[] {
  const level = new THREE.Quaternion();
  return [
    piece.placement(first),
    ...DOMES.map((dome, i): Placement => ({ kind: 'rack', type: first + 1 + i, scale: 1, position: onPlace(dome.at.x, dome.at.y + dome.radius * (DOME_BOX_UP + 0.275), dome.at.z), orientation: level, solid: true })),
    { kind: 'rack', type: first + 1 + DOMES.length, scale: 1, position: onPlace(GATE_PLAN.x, GATE_PLAN.y, GATE_PLAN.z), orientation: level, solid: true },
    { kind: 'rack', type: first + 2 + DOMES.length, scale: 1, position: onPlace(WORKS_PLAN.x + REACTOR.u, planHeight(WORKS_PLAN.x + REACTOR.u, WORKS_PLAN.z + REACTOR.w) + REACTOR_HALF.y, WORKS_PLAN.z + REACTOR.w), orientation: level, solid: true },
  ];
}

/** The half extents of the place's templates in occatorPlacements' order: the ground, the box inside each dome, the market's gatehouse, the Works' reactor. */
export const OCCATOR_BOXES: readonly THREE.Vector3[] = [GROUND_HALF, ...DOMES.map(domeHalf), GATE_HALF, REACTOR_HALF];
