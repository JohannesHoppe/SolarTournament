import * as THREE from 'three';
import { reliefGround } from './boneyard';
import type { TracePlan } from './traces';
import { moonBeyond } from './horizon';
import { darkness, GROUND_HALF, groundRelief, surfaceHeight } from './iapetus';

/**
 * How Two Faces on Iapetus looks (where things are in world/iapetus): the ground of the field as
 * the piece it collides as (its relief, see Relief), the crater floor's photograph tinted to
 * Iapetus's two faces, a soot as dark as coal on the north side of the ridge, ice as bright as
 * snow on the south, the border wandering across the ridge in tongues; the moon beyond in the
 * same two faces, drawn behind everything.
 */

/** Iapetus lit faintly by Saturn's glow and the far sun. */
const IAPETUS_GLOW = 0x16140f;

/** The two faces (linear light): the bright terrain's ice, as bright as snow, the dark terrain's reddish soot, as dark as coal. */
const ICE = new THREE.Color(0.42, 0.42, 0.41);
const SOOT = new THREE.Color(0.008, 0.006, 0.005);
const faceTone = (x: number, z: number, color: THREE.Color) => color.copy(ICE).lerp(SOOT, darkness(x, z));

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/iapetus gives, each vertex in its face's tone (see reliefGround). */
export const iapetusGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, faceTone, IAPETUS_GLOW, { traces: IAPETUS_TRACES });

/** Nobody lives at Two Faces: an old landing site and a few lone lines of prints over the ridge (see world/traces). */
const IAPETUS_TRACES: TracePlan = { seed: 4292, sites: [], wilds: 3, landings: 1 };

/** The moon beyond the field's ground, from 3.4 km out to its horizon some 25 km away, drawn behind everything. */
export function iapetus(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 25 * 20000, surfaceHeight, faceTone, IAPETUS_GLOW);
}
