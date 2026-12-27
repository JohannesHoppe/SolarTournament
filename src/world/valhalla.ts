import * as THREE from 'three';
import { reliefGround } from './boneyard';
import { LISTENING_POST, outpostStand } from './outposts';
import { moonBeyond } from './horizon';
import { Noise } from './noise';
import { GROUND_HALF, groundRelief, POST_AT, POST_SITE, postPlacement, surfaceHeight } from './callisto';
import type { TracePlan } from './traces';

/**
 * How Valhalla on Callisto looks (where things are in world/callisto): the ground of the field as
 * the piece it collides as (its relief, see Relief), in the crater floor's photograph tinted to
 * Callisto's dark, ice-flecked dust; and the moon beyond, the basin's ridges running on to the
 * horizon, drawn behind everything.
 */

/** Callisto's ground: dark grey-brown dust over ice (it reflects some 20 % of the light). */
export const CALLISTO_TINT = 0xd8d2c8;

/** The ground's cells (units, 50 m): the field is twice as wide as most, and its craters are wide. */
const GROUND_CELL = 1000;
/** The ground of the field in its box's frame (`half` its half extents), on the relief world/callisto gives (see reliefGround). */
export const callistoGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, CALLISTO_TINT, { cell: GROUND_CELL, traces: CALLISTO_TRACES, stands: [outpostStand(postPlacement(0), surfaceHeight, LISTENING_POST)] });

/** The Navy's old listening post the one site, worked for decades before it was left (see world/traces). */
const CALLISTO_TRACES: TracePlan = { seed: 4298, sites: [{ x: POST_AT.x, z: POST_AT.z, size: POST_SITE, busy: 0.5, pads: 2 }] };

/** Callisto's colors beyond the field: dark dust, flecked brighter where ice shows through. */
const DUST = new THREE.Color(0.075, 0.068, 0.058);
const ICE = new THREE.Color(0.2, 0.2, 0.2);
const tone = new Noise(5006);

/** The moon beyond a field's ground of `half` (units, half its width) at the heights `height` gives, out to its horizon some 30 km away, drawn behind everything. */
export function callistoBeyond(half: number, height: (x: number, z: number) => number): THREE.Group {
  return moonBeyond(half, 30 * 20000, height, (x, z, color) => color.copy(DUST).lerp(ICE, Math.max(0, tone.fractal(x / 40000, 0.5, z / 40000, 3) - 0.15)));
}

/** The moon beyond the place's field ground, from 7 km out, drawn behind everything. */
export const callisto = (): THREE.Group => callistoBeyond(GROUND_HALF.x, surfaceHeight);
