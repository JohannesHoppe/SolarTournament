import * as THREE from 'three';
import { inSky } from './insky';
import { Randomizer } from '../random';
import { cos, hypot, sin } from '../detmath';
import type { Spot } from './asteroids';
import { Noise } from './noise';
import { reliefPiece } from './horizon';
import { cosineLow, curveLow, planeHigh, planeLow } from './ceiling';

/**
 * The Tug Yards over Ganymede (the campaign's chapter 8, see docs/campaign/): where the Loose hide
 * among the blocks of ice the tugs let fall when they were chased or broke down: Ganymede
 * pulls, and what nobody holds lies where it struck, driven deep into the ground. Where things are, for the field and its scenery (world/yards).
 *
 * The place's y is the true vertical. The ground lies LAND below the field's
 * middle, the yard's blocks of ice bedded in it (see world/asteroids,
 * FieldLayout.rest). Ganymede's ground is two kinds: bright terrain in bands of long parallel grooves, and dark terrain, old and smooth, between them.
 * Jupiter stands still in the sky: Ganymede keeps one face to it.
 */

/** 1 km in units. */
const KM = 20000;

/** Ganymede's pull at its surface (units/s²): 1.43 m/s², a seventh of a g, from its mass of 1.48 × 10²³ kg over its radius of 2,634 km. */
export const GANYMEDE_FALL = 28.6;
/** Ganymede's radius (units, 2,634 km): its ground falls away by some 19 m at 10 km. */
const GANYMEDE_RADIUS = 2634 * KM;

/** The ground under the field's middle (units, 200 m below it): the largest of the yard's blocks reach up to the lane from it. */
export const LAND = -4000;

/** The grooves of the bright terrain: troughs GROOVE_DEPTH deep (units, 80 m), GROOVE_SPACING apart (500 m), along GROOVE_TURN; the bright terrain where the band's noise is over BRIGHT. */
const GROOVE_DEPTH = 1600;
const GROOVE_SPACING = 10000;
const GROOVE_TURN = 0.6;
const BRIGHT = 0;
/** How far the grooves bow and pinch together (units, up to some 400 m either way), over BOW_SCALE (1.7 km): stretched ice, never ruled lines. */
const BOW = 11000;
const BOW_SCALE = 34000;
const bands = new Noise(8006);
/** Hummocks over all of it: a few meters, some 150 m across; swells of the dark terrain, 30 m over 2 km. */
const BUMPS = 80;
const BUMP_SCALE = 3000;
const SWELL = 600;
const bumps = new Noise(8007);
const bows = new Noise(8008);

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** How bright terrain (x, z) is: 1 in a band of grooves, 0 on the dark terrain, smooth between. */
export function brightness(x: number, z: number): number {
  return smooth((bands.fractal(x / 120000, 0.3, z / 120000, 2) - BRIGHT) / 0.15 + 0.5);
}

/** How far (x, z) lies across the grooves (units), their bows taken in. */
const acrossAt = (x: number, z: number) => x * cos(GROOVE_TURN) + z * sin(GROOVE_TURN) + BOW * bows.fractal(x / BOW_SCALE, 0.7, z / BOW_SCALE, 2);

/** Where (x, z) lies across the grooves and along them, in grooves (a trough at every whole number across) and in units; into `out` (across, along). */
export function grooveAt(x: number, z: number, out: { across: number; along: number }) {
  out.across = acrossAt(x, z) / GROOVE_SPACING;
  out.along = z * cos(GROOVE_TURN) - x * sin(GROOVE_TURN);
  return out;
}

/**
 * The yard's blocks of ice where they fell: LARGE of them from BLOCK_SCALE[0] to [1] (over the
 * ice's templates of about 1,000 units), each with SHARDS smaller ones broken off it lying round it,
 * all within YARD of the middle and out of the clearing in it.
 */
const LARGE = 17;
const BLOCK_SCALE = [1.3, 3.6] as const;
const SHARDS = [1, 3] as const;
const YARD = 58000;
const CLEARING = 7000;
/** How far from its middle a block meets the ground (units for a scale of 1). */
const FOOT = 1000;
function yard(): Spot[] {
  const r = new Randomizer(8021);
  const large: Spot[] = [];
  const shards: Spot[] = [];
  while (large.length < LARGE) {
    const scale = r.range(...BLOCK_SCALE);
    const [x, z] = [r.range(-YARD, YARD), r.range(-YARD, YARD)];
    const out = hypot(x, z);
    if (out > YARD || out < CLEARING + scale * FOOT || large.some((b) => hypot(b.x - x, b.z - z) < (b.scale + scale) * 2.6 * FOOT)) continue;
    large.push({ x, z, scale });
    for (let k = SHARDS[0] + (r.nextInt() % (SHARDS[1] - SHARDS[0] + 1)); k > 0; k--) {
      const turn = r.range(0, 2 * Math.PI);
      const away = scale * FOOT * r.range(1.5, 2.5);
      shards.push({ x: x + away * cos(turn), z: z + away * sin(turn), scale: scale * r.range(0.1, 0.24) });
    }
  }
  return [...large, ...shards];
}
export const BLOCKS: readonly Spot[] = yard();

/**
 * What a block threw up where it struck, out to CRATER_REACH times its foot: a trough close round
 * it, a broken rim highest at RIM_AT, RIM_HIGH of the foot high, running out over the ground.
 */
const CRATER_REACH = 2.4;
const RIM_AT = 1.25;
const RIM_HIGH = 0.2;
const TROUGH = 0.12;
const rims = new Noise(8022);
/** The large blocks alone: a shard lies on the ground without a crater of its own. */
const FALLEN = BLOCKS.slice(0, LARGE);

/** How high (units) the ground is thrown up at (x, z), below nothing in the troughs. */
function thrownUp(x: number, z: number): number {
  let height = 0;
  for (const block of FALLEN) {
    const foot = block.scale * FOOT;
    const [dx, dz] = [x - block.x, z - block.z];
    if (Math.abs(dx) >= foot * CRATER_REACH || Math.abs(dz) >= foot * CRATER_REACH) continue;
    const d = hypot(dx, dz) / foot;
    if (d >= CRATER_REACH) continue;
    // uneven all the way round, heaped here and let down there
    const heap = 0.55 + 0.45 * rims.fractal(dx / foot * 1.9 + block.x, 0.2, dz / foot * 1.9 + block.z, 3);
    const rise = d < RIM_AT ? smooth((d - 0.8) / (RIM_AT - 0.8)) : (1 - (d - RIM_AT) / (CRATER_REACH - RIM_AT)) * (1 - (d - RIM_AT) / (CRATER_REACH - RIM_AT));
    height += foot * (RIM_HIGH * heap * rise - (d < RIM_AT ? TROUGH * (1 - rise) : 0));
  }
  return height;
}

/** The most thrownUp gives over a rectangle: every rim it touches at its highest. */
function thrownCeiling(x0: number, z0: number, x1: number, z1: number): number {
  let height = 0;
  for (const { x, z, scale } of FALLEN) {
    const reach = scale * FOOT * CRATER_REACH;
    if (x + reach < x0 || x - reach > x1 || z + reach < z0 || z - reach > z1) continue;
    height += scale * FOOT * RIM_HIGH;
  }
  return height;
}

/** How freshly broken the ice lies at (x, z), 0..1: thrown out over the ground round every block, in rays. */
export function freshAt(x: number, z: number): number {
  let fresh = 0;
  for (const block of FALLEN) {
    const foot = block.scale * FOOT;
    const [dx, dz] = [x - block.x, z - block.z];
    const d = hypot(dx, dz) / foot;
    if (d >= 4 || d < 0.01) continue;
    const ray = 0.5 + 0.9 * rims.fractal((dx / d / foot) * 3.1, block.scale * 7, (dz / d / foot) * 3.1, 2);
    fresh = Math.max(fresh, Math.min(1, Math.max(0, ray)) * smooth((4 - d) / 2.6));
  }
  return fresh;
}

/** Ganymede's ground (units, its height) over (x, z) with what the yard's blocks threw up where they struck. */
export const surfaceHeight = (x: number, z: number) => untouched(x, z) + thrownUp(x, z);

/** Ganymede's ground as it was before anything fell on it: the grooves in the bright bands, the dark terrain's swells, hummocks over all of it, and the moon's curve. The blocks are bedded in it. */
export function untouched(x: number, z: number): number {
  const bright = brightness(x, z);
  const trough = 0.5 + 0.5 * cos((2 * Math.PI * acrossAt(x, z)) / GROOVE_SPACING);
  const grooves = -GROOVE_DEPTH * trough * trough * bright;
  const swell = SWELL * bumps.fractal(x / 40000, 0.9, z / 40000, 2) * (1 - bright);
  return LAND + grooves + swell + BUMPS * bumps.fractal(x / BUMP_SCALE, 0.4, z / BUMP_SCALE, 3) - (x * x + z * z) / (2 * GANYMEDE_RADIUS);
}

/** How far the ground's solid piece reaches from the field's middle (units, 4 km square), and how deep under its highest point. */
export const GROUND_HALF = new THREE.Vector3(4 * KM, 4000, 4 * KM);
/** Its box's top: over the highest the ground gets there, a swell and its hummocks, and two of the largest blocks' rims on it. */
const GROUND_TOP = LAND + SWELL + BUMPS + 2 * BLOCK_SCALE[1] * FOOT * RIM_HIGH;

/**
 * The most surfaceHeight gives over a rectangle (see world/ceiling): how bright rises with its
 * band's noise, so it lies within the brightness of that noise's range; the grooves sink least
 * where the trough is least deep and the terrain least bright, the swell rises most by the share
 * of dark terrain that leaves more; the noises by their lattices, the curve at its least.
 */
function surfaceCeiling(x0: number, z0: number, x1: number, z1: number): number {
  const band = bands.fractalRange(x0 / 120000, x1 / 120000, 0.3, 0.3, z0 / 120000, z1 / 120000, 2, span);
  const brightLo = smooth((band.lo - BRIGHT) / 0.15 + 0.5);
  const brightHi = smooth((band.hi - BRIGHT) / 0.15 + 0.5);
  const c = cos(GROOVE_TURN);
  const s = sin(GROOVE_TURN);
  const bow = bows.fractalRange(x0 / BOW_SCALE, x1 / BOW_SCALE, 0.7, 0.7, z0 / BOW_SCALE, z1 / BOW_SCALE, 2, span);
  const [bowLo, bowHi] = [BOW * bow.lo, BOW * bow.hi];
  const trough = 0.5 + 0.5 * cosineLow(planeLow(x0, z0, x1, z1, c, s) + bowLo, planeHigh(x0, z0, x1, z1, c, s) + bowHi, (2 * Math.PI) / GROOVE_SPACING);
  const swell = bumps.fractalRange(x0 / 40000, x1 / 40000, 0.9, 0.9, z0 / 40000, z1 / 40000, 2, span).hi;
  const height = LAND - GROOVE_DEPTH * trough * trough * brightLo + SWELL * swell * (swell > 0 ? 1 - brightLo : 1 - brightHi);
  return height + thrownCeiling(x0, z0, x1, z1) + BUMPS * bumps.fractalRange(x0 / BUMP_SCALE, x1 / BUMP_SCALE, 0.4, 0.4, z0 / BUMP_SCALE, z1 / BUMP_SCALE, 3, span).hi - curveLow(x0, z0, x1, z1, GANYMEDE_RADIUS);
}
const span = { lo: 0, hi: 0 };

/** The ground as the field's piece (see reliefPiece): its relief in its box's coordinates, and its placement as type `type` of the yards' set. */
const piece = reliefPiece(surfaceHeight, GROUND_HALF, GROUND_TOP, surfaceCeiling);
export const groundRelief = piece.relief;
export const groundPlacement = piece.placement;

/**
 * Jupiter over Ganymede: some 7.6° across (from 1.07 million km off, its radius 71,500 km), 23°
 * up, still in the sky; drawn as a sphere at JUPITER_DISTANCE (units, inside the sky's sphere of
 * stars), ahead of whoever arrives (see inSky).
 */
const JUPITER_DISTANCE = 250000;
const JUPITER_ANGLE = 0.0665;
const JUPITER_UP = 0.4;
export const JUPITER_AT = inSky(-2.83, JUPITER_UP, JUPITER_DISTANCE);
export const JUPITER_SIZE = JUPITER_DISTANCE * sin(JUPITER_ANGLE);
