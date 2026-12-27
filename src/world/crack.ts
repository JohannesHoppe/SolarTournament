import * as THREE from 'three';
import { atan2, cos, sin } from '../detmath';
import { setFromAxisAngle } from '../detthree';
import { Noise } from './noise';
import { reliefPiece } from './horizon';
import type { Placement } from './asteroids';
import { EUROPA_POLE, JUPITER_ORBIT, type Ground } from './starmap';
import { type ErodedForm, erodedPiece } from './eroded';
import { bump, bumpHigh, chaosAt, chaosCeiling, chaosDrawn, chaosRafts, CHAOS_TOP, EUROPA_RADIUS, LAND, type Raft, smooth } from './europa';
import { absHigh, absLow, blendHigh, curveLow, planeHigh, planeLow, sineHigh, sineLow, type Span } from './ceiling';

/**
 * Europa's Crack as a race world (a tournament's arena, see RACE_WORLDS in world/arenas): a rift
 * in Europa's ice shell somewhere off the campaign's Lineae, on the edge of the face Europa keeps
 * turned to Jupiter, so Jupiter hangs low over its horizon; and the track a race runs on it, from
 * one place to another. Where things are; the scenery is world/lineae's.
 *
 * The rift runs along z, in segments that end in valley heads where its floor rises to the plain:
 * a valley RIFT_DEPTH deep (300 m) whose floor is some 500 m wide, its walls rising from a foot of scree (FOOT_RUN), then climbing in
 * WALL_STEPS terraces to the rim, so the sky opens wider the higher the eye looks. The track starts
 * on the floor of the first segment, rides up its head onto the plain, crosses a field of chaos
 * terrain between the two segments in a lane among its rafts, drops into the second, runs its
 * 8 km down to the narrows (the floor 190 m wide), up its head again, swings round over the plain
 * and runs back over the double ridges to the finish, some 26 km in all. Its long straight down
 * the second segment heads straight at Jupiter. Plates of ice have broken off its
 * walls and lean where they fell (ICE_FALLS), to be flown under. It splits twice into two ways that join again
 * (see Branch): in the second segment the rift swings out to the east in a wide bow, the track's
 * own way, while a gorge, the shorter and riskier way, cuts straight through a hill of ice pushed up
 * between them, 220 m wide and 600 m deep; at the bend the track's own way swings wide over the
 * plain, while the other turns tight and low, shorter and riskier.
 */

/** 1 km in units. */
const KM = 20000;

/** The rift's depth under the plain (units, 300 m). */
export const RIFT_DEPTH = 6000;
/** Its floor's half width (units, 260 m), swaying by FLOOR_SWAY (40 m) along it. */
export const FLOOR_HALF = 5200;
const FLOOR_SWAY = 800;
/** Its walls: WALL_STEPS terraces each WALL_STEP wide (70 m), its riser falling over RISER (25 m), the rest a bench; jagged by WALL_JAG (25 m). */
const WALL_STEPS = 3;
const WALL_STEP = 1400;
const RISER = 500;
const WALL_JAG = 500;
/** Its middle line sways by RIFT_SWAY (150 m) over RIFT_WAVE (9 km) along z. */
const RIFT_SWAY = 3000;
const RIFT_WAVE = 9 * KM;
/**
 * Its segments along z: the first comes in from beyond the ground's end and rises out in its head
 * from HEAD_A (8.2 km) to HEAD_A - HEAD_RUN (6.6 km); the second sinks in from HEAD_B (3.6 km) over
 * HEAD_RUN and rises out from HEAD_C + HEAD_RUN to HEAD_C (-7.6 km). A head's floor climbs 300 m
 * over 1.6 km, gently enough that a racing line along it bends no tighter than some 1.4 km.
 */
const HEAD_A = 8.2 * KM;
const HEAD_B = 3.6 * KM;
const HEAD_C = -7.6 * KM;
const HEAD_RUN = 1.6 * KM;
/** The narrows: from NARROW_FROM to NARROW_TO along z (-4.8 km to -5.8 km) the floor is NARROW_HALF across (95 m), easing in over NARROW_EASE (300 m). */
const NARROW_FROM = -4.8 * KM;
const NARROW_TO = -5.8 * KM;
const NARROW_HALF = 1900;
const NARROW_EASE = 6000;

/**
 * The branch in the second segment: from BRANCH_FROM to BRANCH_TO along z (1.6 km to -4.6 km)
 * the rift swings BOW to the east (1.2 km), over BOW_RUN either way (2.6 km: a racing line along it
 * bends no tighter than some 900 m); the gorge runs straight on, GORGE_HALF wide (110 m) with sheer
 * walls, through ice raised up to MASSIF over the plain (400 m) and MASSIF_HALF wide either
 * side of the gorge (350 m, easing out over MASSIF_EASE, 150 m) at the most, where the bow is far
 * enough off: a hill the ice was pushed up into, highest at the gorge's rims and falling to the
 * plain over MASSIF_RUN (390 m), its crest and flanks broken up by CRAG (a share of its height).
 */
const BRANCH_FROM = 1.6 * KM;
const BRANCH_TO = -4.6 * KM;
const BOW = 24000;
const BOW_RUN = 2.6 * KM;
const GORGE_HALF = 2200;
export const MASSIF = 8000;
const MASSIF_HALF = 7000;
const MASSIF_EASE = 3000;
const MASSIF_RUN = 7800;
const CRAG = 0.3;
const CRAG_SCALE = 7000;

/** The chaos field between the two segments: from CHAOS_SOUTH to CHAOS_NORTH along z (3.4 km to 6.8 km), out to CHAOS_REACH either side of the rift's line (1.6 km), a lane LANE_HALF either side of it kept open (150 m). */
const CHAOS_SOUTH = 3.4 * KM;
const CHAOS_NORTH = 6.8 * KM;
const CHAOS_REACH = 1.6 * KM;
const LANE_HALF = 3000;
const CHAOS_SEED = 6511;

/** Double ridges across the plain: each a pair of crests RIDGE high (10 m), RIDGE_SPAN apart (400 m), RIDGE_HALF wide either side (200 m), gentle enough to ride over in hops of a few seconds. */
const RIDGE = 200;
const RIDGE_SPAN = 8000;
const RIDGE_HALF = 4000;
const RIDGES = [
  { through: [-36000, -120000], angle: 1.45 },
  { through: [-36000, -90000], angle: 1.7 },
  { through: [-30000, -70000], angle: 1.35 },
  { through: [20000, 170000], angle: 0.6 },
  { through: [-40000, 30000], angle: 2.3 },
].map(({ through, angle }) => ({ through, c: cos(angle), s: sin(angle) }));

/** Hummocks of the ice over all of it: a few meters, some 150 m across. */
const BUMPS = 80;
const BUMP_SCALE = 3000;
/** Rubble on the floor: blocks up to RUBBLE (15 m) all over it, and scree up to EDGE_RUBBLE (12 m) in broad mounds some 120 m across along the foot of its walls, never steep enough to strike. */
const RUBBLE = 300;
const EDGE_RUBBLE = 250;
const bumps = new Noise(6501);
const rubble = new Noise(6502);
const jag = new Noise(6503);
const crags = new Noise(6504);

/** How far the rift has swung out to the east at z (0 to 1): the branch's bow. */
const bowAt = (z: number) => smooth((BRANCH_FROM - z) / BOW_RUN) * smooth((z - BRANCH_TO) / BOW_RUN);
/** The rift's middle line without its bow at z: the gorge's line, and the rift's outside the branch. */
export const gorgeMiddle = (z: number) => RIFT_SWAY * sin((Math.PI * 2 * z) / RIFT_WAVE);
/** The rift's middle line at z. */
export const riftMiddle = (z: number) => gorgeMiddle(z) + BOW * bowAt(z);
/** The rift's depth under the plain at z: full in its segments, rising to nothing in their heads, nothing between them. */
export const riftDepth = (z: number) => RIFT_DEPTH * Math.max(smooth((z - (HEAD_A - HEAD_RUN)) / HEAD_RUN), smooth((HEAD_B - z) / HEAD_RUN) * smooth((z - HEAD_C) / HEAD_RUN));
/** The floor's half width at z. */
function floorHalf(z: number): number {
  let half = FLOOR_HALF + FLOOR_SWAY * sin((Math.PI * 2 * z) / (3.7 * KM));
  half += (NARROW_HALF - half) * smooth((NARROW_FROM - z) / NARROW_EASE) * smooth((z - NARROW_TO) / NARROW_EASE);
  return half;
}
/**
 * The walls' foot: a ramp of scree FOOT_RUN wide (300 m) rising FOOT_SHARE of the rift's depth
 * (120 m: about 22°, past the 45 m a racer flies over the floor) before the terraces, so a ship swinging wide out of a bend at the speed limit
 * meets the wall at a shallow angle, under the hover field's cushion, and is lifted up it.
 */
const FOOT_RUN = 6000;
const FOOT_SHARE = 0.4;
/** How far up its wall a point lies `beyond` the floor's edge (units): 0 on the floor to 1 at the rim, up its foot, then its terraces. */
function wallRise(beyond: number): number {
  if (beyond <= 0) return 0;
  if (beyond < FOOT_RUN) return (FOOT_SHARE * beyond) / FOOT_RUN;
  return FOOT_SHARE + (1 - FOOT_SHARE) * terraceRise(beyond - FOOT_RUN);
}
/** How far up its terraces a point lies `beyond` the foot (0 to 1). */
function terraceRise(beyond: number): number {
  const t = beyond / WALL_STEP;
  const step = Math.floor(t);
  if (step >= WALL_STEPS) return 1;
  return (step + smooth(((t - step) * WALL_STEP) / RISER)) / WALL_STEPS;
}
/** The gorge's reach along z: between the branch's ends. */
const inGorge = (z: number) => z < BRANCH_FROM && z > BRANCH_TO;

/** How much of its full height the gorge's hill has at (x, z) (0 to 1), never more than the ceiling takes it for: a block MASSIF_HALF wide with its ease. */
function massifShare(x: number, z: number): number {
  const slope = smooth((MASSIF_HALF + MASSIF_EASE - Math.abs(x - gorgeMiddle(z))) / MASSIF_RUN);
  return slope * (1 - CRAG * (0.5 + 0.5 * crags.fractal(x / CRAG_SCALE, 5.3, z / CRAG_SCALE, 4, true)));
}

/** The plain at (x, z) before the rift: Europa's curve, hummocks, the double ridges, the chaos field and the block the gorge cuts. */
function plainHeight(x: number, z: number): number {
  let height = LAND + BUMPS * bumps.fractal(x / BUMP_SCALE, 0.7, z / BUMP_SCALE, 3) - (x * x + z * z) / (2 * EUROPA_RADIUS);
  for (const { through, c, s } of RIDGES) {
    const across = (x - through[0]) * c + (z - through[1]) * s;
    height += RIDGE * (bump(across - RIDGE_SPAN / 2, RIDGE_HALF) + bump(across + RIDGE_SPAN / 2, RIDGE_HALF));
  }
  const line = Math.abs(x - riftMiddle(z));
  const field = smooth((z - CHAOS_SOUTH) / 8000) * smooth((CHAOS_NORTH - z) / 8000) * smooth((CHAOS_REACH - line) / 6000);
  if (field > 0) height += chaosAt(x, z, CHAOS_SEED) * field * smooth((line - LANE_HALF) / 2400);
  if (inGorge(z)) height += MASSIF * bowAt(z) * bowAt(z) * massifShare(x, z);
  return height;
}

/** The race world's ground (units, its height) over (x, z): the plain, the rift cut into it in its terraces with the rubble on its floor, and the gorge. */
export function riftHeight(x: number, z: number): number {
  let height = plainHeight(x, z);
  const depth = riftDepth(z);
  if (depth > 0) {
    const side = x > riftMiddle(z) ? 1 : -1;
    const beyond = Math.abs(x - riftMiddle(z)) - floorHalf(z) + WALL_JAG * jag.fractal(z / 2000, side * 3.1, x / 6000, 3);
    const rise = wallRise(beyond);
    if (rise < 1) {
      // the walls climb to the plain beside them, whatever stands on it
      const floor = LAND - depth;
      const loose = (1 - rise) * (RUBBLE * Math.max(0, rubble.fractal(x / 1500, 0.2, z / 1500, 2)) + EDGE_RUBBLE * Math.max(0, rubble.fractal(x / 2400, 1.7, z / 2400, 2)) * smooth((beyond + 1200) / 600));
      height = Math.min(height, floor + (height - floor) * rise + loose);
    }
  }
  if (inGorge(z)) {
    // its walls stand sheer: 20 to 1
    const beyond = Math.abs(x - gorgeMiddle(z)) - GORGE_HALF + WALL_JAG * 0.6 * jag.fractal(z / 1500, 9.7, x / 5000, 3);
    height = Math.min(height, LAND - RIFT_DEPTH + Math.max(0, beyond) * 20 + RUBBLE * Math.max(0, rubble.fractal(x / 1200, 3.3, z / 1200, 2)));
  }
  return height;
}

/** Rates of the sines along z: the rift's sway, its floor's width. */
const SWAY_RATE = (Math.PI * 2) / RIFT_WAVE;
const FLOOR_RATE = (Math.PI * 2) / (3.7 * KM);
/** Below this depth (units, 5 cm) a head of the rift is taken as not cut at all by its ceiling: there the plain stands. */
const CUT = 1;
const span: Span = { lo: 0, hi: 0 };
/** The least and the most of the bow's share over [z0, z1]: a falling smoothstep times a rising one, neither below zero. */
const bowLow = (z0: number, z1: number) => smooth((BRANCH_FROM - z1) / BOW_RUN) * smooth((z0 - BRANCH_TO) / BOW_RUN);
const bowHigh = (z0: number, z1: number) => smooth((BRANCH_FROM - z0) / BOW_RUN) * smooth((z1 - BRANCH_TO) / BOW_RUN);
/** The least and the most of a blend of a width in [lo, hi] towards `to` by a share in [s0, s1] (a blend is linear in both, so its extremes lie on the corners). */
const blendLow = (lo: number, hi: number, to: number, s0: number, s1: number) => Math.min(lo + (to - lo) * s0, lo + (to - lo) * s1, hi + (to - hi) * s0, hi + (to - hi) * s1);
const blendHighest = (lo: number, hi: number, to: number, s0: number, s1: number) => Math.max(lo + (to - lo) * s0, lo + (to - lo) * s1, hi + (to - hi) * s0, hi + (to - hi) * s1);

/** The least and the most of floorHalf over [z0, z1], into `out`: its sway by its sine's slope, then each narrowing as a blend by its share's range. */
function floorRange(z0: number, z1: number, out: Span): Span {
  let lo = FLOOR_HALF + sineLow(z0, z1, FLOOR_SWAY, FLOOR_RATE);
  let hi = FLOOR_HALF + sineHigh(z0, z1, FLOOR_SWAY, FLOOR_RATE);
  const narrowLo = smooth((NARROW_FROM - z1) / NARROW_EASE) * smooth((z0 - NARROW_TO) / NARROW_EASE);
  const narrowHi = smooth((NARROW_FROM - z0) / NARROW_EASE) * smooth((z1 - NARROW_TO) / NARROW_EASE);
  [lo, hi] = [blendLow(lo, hi, NARROW_HALF, narrowLo, narrowHi), blendHighest(lo, hi, NARROW_HALF, narrowLo, narrowHi)];
  out.lo = lo;
  out.hi = hi;
  return out;
}

/** The most plainHeight gives over the rectangle (see world/ceiling), term by term. */
function plainCeiling(x0: number, z0: number, x1: number, z1: number): number {
  let height = LAND + BUMPS * bumps.fractalRange(x0 / BUMP_SCALE, x1 / BUMP_SCALE, 0.7, 0.7, z0 / BUMP_SCALE, z1 / BUMP_SCALE, 3, span).hi - curveLow(x0, z0, x1, z1, EUROPA_RADIUS);
  for (const { through, c, s } of RIDGES) {
    const lo = planeLow(x0 - through[0], z0 - through[1], x1 - through[0], z1 - through[1], c, s);
    const hi = planeHigh(x0 - through[0], z0 - through[1], x1 - through[0], z1 - through[1], c, s);
    height += RIDGE * (bumpHigh(lo - RIDGE_SPAN / 2, hi - RIDGE_SPAN / 2, RIDGE_HALF) + bumpHigh(lo + RIDGE_SPAN / 2, hi + RIDGE_SPAN / 2, RIDGE_HALF));
  }
  const gorgeLo = sineLow(z0, z1, RIFT_SWAY, SWAY_RATE);
  const gorgeHi = sineHigh(z0, z1, RIFT_SWAY, SWAY_RATE);
  const middleLo = gorgeLo + BOW * bowLow(z0, z1);
  const middleHi = gorgeHi + BOW * bowHigh(z0, z1);
  const lineLo = absLow(x0 - middleHi, x1 - middleLo);
  const lineHi = absHigh(x0 - middleHi, x1 - middleLo);
  const field = smooth((z1 - CHAOS_SOUTH) / 8000) * smooth((CHAOS_NORTH - z0) / 8000) * smooth((CHAOS_REACH - lineLo) / 6000);
  if (field > 0) {
    // a chaos under the plain lowers it: then nothing is added
    const chaos = chaosCeiling(x0, z0, x1, z1, CHAOS_SEED);
    if (chaos > 0) height += chaos * field * smooth((lineHi - LANE_HALF) / 2400);
  }
  if (z0 < BRANCH_FROM && z1 > BRANCH_TO) {
    const bow = bowHigh(z0, z1);
    height += MASSIF * bow * bow * smooth((MASSIF_HALF + MASSIF_EASE - absLow(x0 - gorgeHi, x1 - gorgeLo)) / MASSIF_EASE);
  }
  return height;
}

/**
 * The most riftHeight gives over the rectangle [x0, x1] × [z0, z1] (see world/ceiling). The
 * plain's ceiling bounds it everywhere. Where the rift is cut deeper than CUT all over the
 * rectangle, the ground is the plain blended towards the rift's floor by how far up its wall a
 * point lies, plus the loose rubble: how far up rises with the distance beyond the floor's edge,
 * so it lies between the rises at that distance's least and most (the distance from the rift's
 * middle by its sine's slope and its bow's range, less the floor's widest or narrowest, the jag
 * by its noise's lattice on either side), and the blend is largest at one of those ends. Where
 * the gorge runs all over the rectangle, its walls bound it as well.
 */
function riftCeiling(x0: number, z0: number, x1: number, z1: number): number {
  const plain = plainCeiling(x0, z0, x1, z1);
  let height = plain;
  const depthLo = RIFT_DEPTH * Math.max(smooth((z0 - (HEAD_A - HEAD_RUN)) / HEAD_RUN), smooth((HEAD_B - z1) / HEAD_RUN) * smooth((z0 - HEAD_C) / HEAD_RUN));
  if (depthLo > CUT) {
    const middleLo = sineLow(z0, z1, RIFT_SWAY, SWAY_RATE) + BOW * bowLow(z0, z1);
    const middleHi = sineHigh(z0, z1, RIFT_SWAY, SWAY_RATE) + BOW * bowHigh(z0, z1);
    const floor = floorRange(z0, z1, span);
    const floorLo = floor.lo;
    const floorHi = floor.hi;
    // the jag on either side of the middle (its noise's y is the side's)
    const east = jag.fractalRange(z0 / 2000, z1 / 2000, 3.1, 3.1, x0 / 6000, x1 / 6000, 3, span);
    let jagLo = east.lo;
    let jagHi = east.hi;
    const west = jag.fractalRange(z0 / 2000, z1 / 2000, -3.1, -3.1, x0 / 6000, x1 / 6000, 3, span);
    jagLo = Math.min(jagLo, west.lo);
    jagHi = Math.max(jagHi, west.hi);
    const beyondLo = absLow(x0 - middleHi, x1 - middleLo) - floorHi + WALL_JAG * jagLo;
    const beyondHi = absHigh(x0 - middleHi, x1 - middleLo) - floorLo + WALL_JAG * jagHi;
    const riseLo = wallRise(beyondLo);
    const riseHi = wallRise(beyondHi);
    if (riseLo < 1) {
      const floorTop = LAND - depthLo;
      const loose =
        (1 - riseLo) *
        (RUBBLE * Math.max(0, rubble.fractalRange(x0 / 1500, x1 / 1500, 0.2, 0.2, z0 / 1500, z1 / 1500, 2, span).hi) +
          EDGE_RUBBLE * Math.max(0, rubble.fractalRange(x0 / 2400, x1 / 2400, 1.7, 1.7, z0 / 2400, z1 / 2400, 2, span).hi) * smooth((beyondHi + 1200) / 600));
      height = Math.min(plain, blendHigh(floorTop, plain, riseLo, Math.min(1, riseHi)) + loose);
    }
  }
  if (z0 > BRANCH_TO && z1 < BRANCH_FROM) {
    const gorgeLo = sineLow(z0, z1, RIFT_SWAY, SWAY_RATE);
    const gorgeHi = sineHigh(z0, z1, RIFT_SWAY, SWAY_RATE);
    const beyond = absHigh(x0 - gorgeHi, x1 - gorgeLo) - GORGE_HALF + WALL_JAG * 0.6 * jag.fractalRange(z0 / 1500, z1 / 1500, 9.7, 9.7, x0 / 5000, x1 / 5000, 3, span).hi;
    height = Math.min(height, LAND - RIFT_DEPTH + Math.max(0, beyond) * 20 + RUBBLE * Math.max(0, rubble.fractalRange(x0 / 1200, x1 / 1200, 3.3, 3.3, z0 / 1200, z1 / 1200, 2, span).hi));
  }
  return height;
}

/** How far the race world's ground reaches from the field's middle (units): 6 km across the rift, 23 km along it, as deep under its top as the gorge needs. */
export const CRACK_GROUND_HALF = new THREE.Vector3(3 * KM, 12000, 11.5 * KM);
/** How much of a raft's height the chaos field lets stand at (x, z): none in the lane, the whole well inside it. */
const chaosShare = (x: number, z: number) => {
  const line = Math.abs(x - riftMiddle(z));
  return smooth((z - CHAOS_SOUTH) / 8000) * smooth((CHAOS_NORTH - z) / 8000) * smooth((CHAOS_REACH - line) / 6000) * smooth((line - LANE_HALF) / 2400);
};
/** The chaos field's rafts and the ground they stand on, in the frame of the ground's box (see world/rafts); none where the rift is cut. */
export const crackRafts = () => ({
  rafts: chaosRafts(-CRACK_GROUND_HALF.x, CHAOS_SOUTH, CRACK_GROUND_HALF.x, CHAOS_NORTH, CHAOS_SEED).filter(({ x, z }) => riftHeight(x, z) === plainHeight(x, z)),
  ground: { plain: (x: number, z: number) => plainHeight(x, z) - chaosAt(x, z, CHAOS_SEED) * chaosShare(x, z) - crackGroundPlacement(0).position.y, share: chaosShare, chaos: (x: number, z: number, standing: ReadonlySet<Raft>) => chaosDrawn(x, z, CHAOS_SEED, standing) },
});
/** Its box's top: over the highest the ground gets there, a raft of the chaos on a ridge, the gorge's block. */
const GROUND_TOP = LAND + Math.max(MASSIF, CHAOS_TOP + 2 * RIDGE) + 2 * BUMPS;
/** The ground as the field's piece (see reliefPiece): its relief in its box's coordinates, and its placement as type `type` of the yards' set. */
const piece = reliefPiece(riftHeight, CRACK_GROUND_HALF, GROUND_TOP, riftCeiling);
export const crackRelief = piece.relief;
export const crackGroundPlacement = piece.placement;

/**
 * Where plates of ice have broken off the rift's walls. Europa's shell is pulled and pressed anew
 * with every turn about Jupiter, some three and a half days, and its walls split along upright
 * cracks: a plate leans out, its foot slides, and it falls against the other wall, against the
 * plate that fell before it, or stands in its own rubble. Under an eighth of a g one of 300 m
 * carries its own weight standing. In the gorge (`gorge`) a form's x runs from its middle to its
 * east wall, elsewhere from the edge of the rift's floor up into the wall on `side`; y 0 is the
 * floor, z along the rift (all m).
 */
export interface IceFall { z: number; gorge?: boolean; side?: 1 | -1; form: number }
export const ICE_FORMS: readonly ErodedForm[] = [
  // two across the gorge, the second fallen the other way, a slab of the first's still standing at its wall
  { seed: 6701, plates: [{ x: -112, y: 0, z: 0, wide: 58, thick: 13, high: 430, lean: [0.55, 0.03], turn: 0.08 }, { x: 78, y: 0, z: -150, wide: 38, thick: 9, high: 210, lean: [0.17, -0.05], turn: -0.12 }], blocks: [[-84, 4, 58, 13], [-62, 2, 84, 7], [-98, 6, -52, 16], [-74, 1, -78, 6], [92, 3, -96, 11], [64, 1, -112, 5]] },
  // one wedged between the walls before it reached the floor, a steep one behind it
  { seed: 6702, plates: [{ x: -118, y: 118, z: 0, wide: 46, thick: 12, high: 330, lean: [1.05, -0.12], turn: -0.2 }, { x: 110, y: 0, z: 170, wide: 64, thick: 14, high: 450, lean: [-0.46, 0.04], turn: 0.08 }], blocks: [[86, 5, 236, 15], [70, 2, 96, 8], [98, 3, 82, 12], [-92, 3, 24, 10], [-78, 1, -20, 6]] },
  // a heap of three against the east wall, and one broken across, its top lying in the rubble
  { seed: 6703, plates: [{ x: 66, y: 0, z: 40, wide: 44, thick: 9, high: 190, lean: [0.27, 0.12], turn: 0.2 }, { x: 84, y: 0, z: -46, wide: 36, thick: 8, high: 255, lean: [0.13, -0.1], turn: -0.16 }, { x: -86, y: 0, z: -10, wide: 52, thick: 13, high: 84, lean: [-0.22, 0.04], turn: 0.12 }], blocks: [[-70, 6, 66, 17], [-92, 4, 96, 12], [-60, 2, -76, 8], [-84, 5, -92, 15], [58, 2, 98, 8], [80, 4, -108, 12]] },
  // out in the rift: a plate that slid out onto the floor and fell back on the next, which stands in the scree before a third
  { seed: 6704, plates: [{ x: -78, y: 0, z: 0, wide: 72, thick: 13, high: 285, lean: [0.8, 0.07], turn: 0.14 }, { x: 78, y: 16, z: -24, wide: 98, thick: 17, high: 270, lean: [0.3, -0.04], turn: -0.1 }, { x: 214, y: 58, z: 40, wide: 84, thick: 14, high: 230, lean: [0.55, 0.05], turn: 0.18 }], blocks: [[-96, 5, 66, 16], [-118, 2, 28, 8], [-88, 3, -84, 12], [-130, 1, -46, 6], [-60, 6, 108, 19], [10, 6, 128, 14], [30, 14, -148, 18]] },
  // a row toppling along the wall like books on a shelf
  { seed: 6705, plates: [{ x: 40, y: 4, z: -190, wide: 66, thick: 12, high: 205, lean: [0.34, 0.42], turn: 0.7 }, { x: 62, y: 8, z: -70, wide: 82, thick: 14, high: 262, lean: [0.3, 0.34], turn: 0.55 }, { x: 96, y: 18, z: 70, wide: 74, thick: 16, high: 236, lean: [0.36, 0.16], turn: 0.3 }], blocks: [[-34, 5, -214, 15], [-52, 2, -150, 8], [-22, 4, -20, 12], [-46, 2, 24, 7], [6, 6, 142, 16], [-28, 2, 168, 7]] },
];
/** Where each form lies: from the start's segment to the narrows, the gorge's one after the other. */
export const ICE_FALLS: readonly IceFall[] = [
  { z: 9.1 * KM, side: 1, form: 3 },
  { z: 8.75 * KM, side: -1, form: 4 },
  { z: 0.95 * KM, side: -1, form: 4 },
  { z: -1.5 * KM, side: 1, form: 3 },
  { z: -3 * KM, side: 1, form: 4 },
  { z: -0.55 * KM, gorge: true, form: 0 },
  { z: -1.35 * KM, gorge: true, form: 1 },
  { z: -2.1 * KM, gorge: true, form: 2 },
  { z: -2.75 * KM, gorge: true, side: -1, form: 0 },
];
/** How fine a plate's boxes are (m): coarser than worn rock's, a leaning plate is a stair of them. */
export const ICE_CELL = 12;
/** Each form as a piece of the field (see erodedPiece). */
export const ICE_BOXES = ICE_FORMS.map((form) => erodedPiece(form, ICE_CELL));
/** The fallen plates as pieces of the field, the type of each form from `types`: the way leads under and between them, its line never bows round them. */
export const icePlacements = (types: readonly number[]): Placement[] =>
  ICE_FALLS.map(({ z, gorge, side = 1, form }) => {
    const middle = gorge ? gorgeMiddle : riftMiddle;
    const heading = atan2(middle(z + 200) - middle(z - 200), 400) + (side < 0 ? Math.PI : 0);
    const orientation = setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), heading);
    const position = ICE_BOXES[form].middle.clone();
    if (!gorge) position.x += floorHalf(z);
    position.applyQuaternion(orientation).add(new THREE.Vector3(middle(z), LAND - RIFT_DEPTH, z));
    return { kind: 'rack', type: types[form], scale: 1, position, orientation, solid: true, spanned: true };
  });

/**
 * The science station on the second segment's floor, east of the track's line, STATION_Z along
 * it; and the outposts on the eastern rim (Rockborn scaffolds with their masts and dishes), built
 * as it is: on the side away from the run back over the plain, so the racing line keeps clear of
 * them without bowing.
 */
const STATION_Z = 2.0 * KM;
const STATION_OFF = 3600;
const OUTPOSTS: readonly [number, number][] = [
  [8.8 * KM, 1],
  [0.4 * KM, 1],
  [-3.2 * KM, 1],
  [-6.4 * KM, 1],
];
/** How far in from the rim's edge an outpost stands (units, 170 m): on the level plain, clear of the walls' jag. */
const OUTPOST_IN = 3400;
/** Where the station (first) and the outposts stand, in x and z (units). */
export const STATION_SPOTS: readonly THREE.Vector3[] = [new THREE.Vector3(riftMiddle(STATION_Z) + STATION_OFF, 0, STATION_Z), ...OUTPOSTS.map(([z, side]) => new THREE.Vector3(riftMiddle(z) + side * (floorHalf(z) + FOOT_RUN + WALL_STEPS * WALL_STEP + OUTPOST_IN), 0, z))];

/** The station and the outposts as pieces of the field (type `type`, half extents `half`), standing on the lowest ground under their corners, sunk in by a little. */
export function stationPlacements(type: number, half: THREE.Vector3): Placement[] {
  return STATION_SPOTS.map((spot, k) => {
    const at = spot.clone();
    const [x, z] = k ? [half.z, half.x] : [half.x, half.z];
    at.y = Math.min(...[-1, 0, 1].flatMap((u) => [-1, 0, 1].map((w) => riftHeight(at.x + u * x, at.z + w * z)))) + half.y - 100;
    return { kind: 'rack', type, scale: 1, position: at, orientation: setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), k ? Math.PI / 2 : 0), solid: true };
  });
}

/**
 * Jupiter over the rift: some 12° across, 12° up, still in the sky, straight ahead of the second
 * segment's long straight (along -z): a site near the edge of the face Europa keeps turned to it.
 * The sun stands low behind a racer on that straight (15° up), so Jupiter shows its lit face and the
 * rift's floor lies in the light along its length, the walls' long shadows thrown down it.
 */
const JUPITER_DISTANCE = 250000;
const JUPITER_UP = 0.21;
export const CRACK_JUPITER = new THREE.Vector3(0.08, sin(JUPITER_UP), -cos(JUPITER_UP)).normalize().multiplyScalar(JUPITER_DISTANCE);
export const CRACK_SUN = new THREE.Vector3(0.35, 0.27, 0.9).normalize();

/**
 * The ground the Crack's real sky is turned to (see world/starmap's skyTurn). The Crack is made
 * up; it lies where a real stretch of Europa's lineae runs: Androgeos Linea, its center at 11.7°
 * north, 279.3° west (USGS Gazetteer of Planetary Nomenclature, feature 264), some 81° from the
 * point under Jupiter, on the edge of the face Europa keeps turned to it. Under Europa's pole, the
 * sun on Jupiter's orbital plane at the ecliptic longitude 134.6° (a date of the story's own),
 * risen in the east: the morning sun.
 */
export const CRACK_GROUND: Ground = { pole: EUROPA_POLE, latitude: 11.7, orbit: JUPITER_ORBIT, longitude: 134.6, morning: true };

/**
 * Every point of the track lies this high over the ground beneath it (units, 45 m): over the
 * highest of the ground around it, its rubble and ridges counted. A gate's ring stands on the
 * ground with its lower housing sunk into it, so a ship riding its hover field low over the ground
 * flies through the opening, and through the coil's core when it keeps to the gate's middle.
 */
export const TRACK_LIFT = 900;
/** The track's points lie this far apart along z (units, 100 m). */
const TRACK_STEP = 2000;
/** It starts here along the rift (units, z: 10.6 km) and leaves it, past the last head, at Z_END (-8 km). */
const Z_START = 10.6 * KM;
const Z_END = -8 * KM;
/** Out of the rift it swings round over the plain in a bend of TURN_RADIUS (units, 900 m) and runs back PLAIN_RUN to the finish (3.5 km). */
const TURN_RADIUS = 18000;
const PLAIN_RUN = 3.5 * KM;
/** Its height follows the highest ground within this many points either way, smoothed as far (100 m each: over a ridge or a raft in a gentle arc). */
const REACH = 4;
/** The first gate (the start) lies this far along the track (units, 700 m), the others every GATE_SPACING (1.3 km), none within STATION_ROOM (700 m) of the station along it; the last one is the finish at the track's end. */
const GATE_FIRST = 0.7 * KM;
const GATE_SPACING = 1.3 * KM;
const STATION_ROOM = 0.7 * KM;
/** In the branch a gate stands only where the rift's bow lies this far from the gorge (units, 400 m), so the gate of either way stands clear of the other's. */
const BOW_APART = 8000;
/**
 * The bend's branch: where the track's own way bends round in TURN_RADIUS over the plain, the
 * other turns BEND_EARLY sooner (units, 500 m, still in the last head) in BEND_INNER (500 m) low
 * over it, then runs out to the track's own way over BEND_RUN (2.6 km) of the plain: over a
 * kilometer shorter, and tighter than a ship in free drift turns at the speed limit (see turnRadius
 * in ship/flight).
 */
const BEND_EARLY = 0.5 * KM;
const BEND_INNER = 10000;
const BEND_RUN = 2.6 * KM;

/**
 * Where a track splits into two ways that join again: its own way through its points from
 * `split` to `join`, and the other way's `points` between those two. Each gate of the track
 * between them stands on the other way too (`gates`: the gate, its index among the track's gates,
 * and where it stands, an index into `points`), and either of the two counts. `risky`: the other
 * way is the shorter and riskier one (else the track's own way is).
 */
export interface Branch {
  readonly split: number;
  readonly join: number;
  readonly points: readonly THREE.Vector3[];
  readonly gates: readonly { readonly gate: number; readonly at: number }[];
  readonly risky: boolean;
}

/** The race's track on the Crack: its points every TRACK_STEP along it, the indices among them where its gates stand, the first the start and the last the finish, and where it splits into two ways (see Branch). */
export interface Track {
  readonly points: readonly THREE.Vector3[];
  readonly gates: readonly number[];
  readonly branches: readonly Branch[];
}

function layTrack(): Track {
  const points: THREE.Vector3[] = [];
  // along the rift's line: down the first segment, over the chaos field, down the second
  for (let z = Z_START; z >= Z_END; z -= TRACK_STEP) points.push(new THREE.Vector3(riftMiddle(z), 0, z));
  const rift = points.length;
  // the bend round over the plain, away from the rift, until it heads back along it
  const bend = bendFrom(points[rift - 1], points[rift - 2], TURN_RADIUS);
  const from = bend[bend.length - 1];
  for (let along = TRACK_STEP; along <= PLAIN_RUN; along += TRACK_STEP) bend.push(new THREE.Vector3(from.x, 0, from.z + along));
  points.push(...bend);
  liftOver(points);
  // the gates along it by the distance flown, the station kept clear
  const arcs = [0];
  for (let i = 1; i < points.length; i++) arcs.push(arcs[i - 1] + points[i].distanceTo(points[i - 1]));
  const nearest = (s: number) => arcs.reduce((best, arc, i) => (Math.abs(arc - s) < Math.abs(arcs[best] - s) ? i : best), 0);
  const station = arcs[points.reduce((best, point, i) => (Math.abs(point.z - STATION_Z) < Math.abs(points[best].z - STATION_Z) && i < rift ? i : best), 0)];
  const length = arcs[arcs.length - 1];
  const gates: number[] = [];
  // where the rift's bow and the gorge still lie close, a gate would stand on both ways at once: none there
  const together = (i: number) => inGorge(points[i].z) && BOW * bowAt(points[i].z) < BOW_APART;
  for (let s = GATE_FIRST; s < length - GATE_SPACING * 0.75; s += GATE_SPACING) {
    if (Math.abs(s - station) < STATION_ROOM) s = station + STATION_ROOM;
    while (together(nearest(s))) s += TRACK_STEP;
    gates.push(nearest(s));
  }
  gates.push(points.length - 1);
  const index = (z: number) => Math.round((Z_START - z) / TRACK_STEP);
  const turn = rift + (bend.length - PLAIN_RUN / TRACK_STEP);
  const branches = [
    branchOf(points, arcs, gates, index(BRANCH_FROM), index(BRANCH_TO), true, gorgeWay),
    branchOf(points, arcs, gates, rift - 1 - BEND_EARLY / TRACK_STEP, turn + BEND_RUN / TRACK_STEP - 1, true, (all, at, to) => bendWay(all, at, to, turn)),
  ];
  return { points, gates, branches };
}

/** A bend of `radius` from `last` on (heading on from `before`), turning till it heads back the other way, every TRACK_STEP along it; its heights are laid later (see liftOver). */
function bendFrom(last: THREE.Vector3, before: THREE.Vector3, radius: number): THREE.Vector3[] {
  let heading = atan2(last.z - before.z, last.x - before.x);
  const center = new THREE.Vector3(last.x - radius * cos(heading + Math.PI / 2), 0, last.z - radius * sin(heading + Math.PI / 2));
  const bend: THREE.Vector3[] = [];
  const end = heading - Math.PI;
  while (heading > end) {
    heading = Math.max(end, heading - TRACK_STEP / radius);
    bend.push(new THREE.Vector3(center.x + radius * cos(heading + Math.PI / 2), 0, center.z + radius * sin(heading + Math.PI / 2)));
  }
  return bend;
}

/** Lays the heights of `points` (their x and z set): the highest ground around each, smoothed, and the lift over it. */
function liftOver(points: THREE.Vector3[]) {
  const highest = points.map((_, i) => {
    let top = -Infinity;
    for (let k = Math.max(0, i - REACH); k <= Math.min(points.length - 1, i + REACH); k++) top = Math.max(top, riftHeight(points[k].x, points[k].z));
    return top;
  });
  points.forEach((point, i) => {
    let sum = 0;
    let count = 0;
    for (let k = Math.max(0, i - REACH); k <= Math.min(points.length - 1, i + REACH); k++, count++) sum += highest[k];
    point.y = sum / count + TRACK_LIFT;
  });
}

/** The gorge's way (see BRANCH_FROM) between the track's points `from` and `to`: straight on along the rift's line without its bow, through the block of ice. */
function gorgeWay(points: readonly THREE.Vector3[], from: number, to: number): THREE.Vector3[] {
  const way: THREE.Vector3[] = [];
  for (let i = from - REACH; i <= to + REACH; i++) way.push(new THREE.Vector3(gorgeMiddle(points[i].z), 0, points[i].z));
  liftOver(way);
  // the ends eased onto the track's own heights by the split and the join
  return way.slice(REACH + 1, way.length - REACH - 1);
}

/**
 * The bend's other way (see BEND_INNER) between the track's points `from` (BEND_EARLY before the
 * rift's end) and `to` (on the run back, BEND_RUN past the run's start, the track's point
 * `runStart`): the tight bend, then out to the track's own way along the run, its heights laid as
 * the track's own, eased onto them by the join.
 */
function bendWay(points: readonly THREE.Vector3[], from: number, to: number, runStart: number): THREE.Vector3[] {
  const bend = bendFrom(points[from], points[from - 1], BEND_INNER);
  // the bend's last step is what is left of its turn: a point that close to the end is left out
  if (bend.length > 2 && bend[bend.length - 1].distanceTo(bend[bend.length - 2]) < TRACK_STEP / 2) bend.splice(bend.length - 2, 1);
  const out = bend[bend.length - 1];
  const join = points[to];
  const run: THREE.Vector3[] = [];
  for (let along = TRACK_STEP; along < BEND_RUN; along += TRACK_STEP) {
    const t = along / BEND_RUN;
    run.push(new THREE.Vector3(out.x + (join.x - out.x) * smooth(t), 0, out.z + (join.z - out.z) * t));
  }
  const way = [points[from - 1], points[from], ...bend, ...run, join].map((point) => point.clone());
  liftOver(way);
  const inner = way.slice(2, way.length - 1);
  inner.forEach((point, k) => {
    // eased from the height it starts at and onto the track's own by the join
    point.y += (points[from].y - point.y) * (1 - smooth((k + 1) / 4));
    if (k >= bend.length) point.y += (points[runStart + k - bend.length].y - point.y) * smooth((k - bend.length + 1) / run.length);
  });
  return inner;
}

/**
 * A branch of the track (see Branch) between its points `split` and `join`, its other way laid by
 * `lay`: each gate between them stands on the other way at the same share of its length.
 */
function branchOf(points: readonly THREE.Vector3[], arcs: readonly number[], gates: readonly number[], split: number, join: number, risky: boolean, lay: (points: readonly THREE.Vector3[], from: number, to: number) => THREE.Vector3[]): Branch {
  const way = lay(points, split, join);
  const through = [points[split], ...way, points[join]];
  const along = [0];
  for (let i = 1; i < through.length; i++) along.push(along[i - 1] + through[i].distanceTo(through[i - 1]));
  const length = along[along.length - 1];
  const stands: { gate: number; at: number }[] = [];
  gates.forEach((index, gate) => {
    if (index <= split || index >= join) return;
    const want = ((arcs[index] - arcs[split]) / (arcs[join] - arcs[split])) * length;
    let at = 1;
    for (let i = 1; i < through.length - 1; i++) if (Math.abs(along[i] - want) < Math.abs(along[at] - want)) at = i;
    stands.push({ gate, at: at - 1 });
  });
  return { split, join, points: way, gates: stands, risky };
}

/** The track, laid once. */
export const CRACK_TRACK: Track = layTrack();

/** Where the HUD marks the finish: its gate. */
export const FINISH_MARK = CRACK_TRACK.points[CRACK_TRACK.points.length - 1].clone();

/**
 * How the ice looks at (x, z), for its scenery (world/lineae): `stain` how much of the reddish
 * brown it carries (the double ridges' crests, the frozen matrix between the chaos's rafts), `fresh`
 * how deep in the rift or the gorge it lies (broken open late, the cleanest and bluest ice).
 */
export function crackTones(x: number, z: number, out: { stain: number; fresh: number }) {
  let ridge = 0;
  for (const { through, c, s } of RIDGES) {
    const across = (x - through[0]) * c + (z - through[1]) * s;
    ridge = Math.max(ridge, bump(across - RIDGE_SPAN / 2, RIDGE_HALF * 0.7), bump(across + RIDGE_SPAN / 2, RIDGE_HALF * 0.7));
  }
  const line = Math.abs(x - riftMiddle(z));
  const field = smooth((z - CHAOS_SOUTH) / 8000) * smooth((CHAOS_NORTH - z) / 8000) * smooth((CHAOS_REACH - line) / 6000);
  const matrix = field > 0 && chaosAt(x, z, CHAOS_SEED) < 0 ? field : 0;
  out.stain = Math.max(ridge * 0.9, matrix * 0.6);
  out.fresh = Math.min(1, Math.max(0, (plainHeight(x, z) - riftHeight(x, z)) / RIFT_DEPTH));
  return out;
}
