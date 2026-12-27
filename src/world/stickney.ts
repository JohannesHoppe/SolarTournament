import * as THREE from 'three';
import { reliefGround } from './boneyard';
import type { TracePlan } from './traces';
import { moonBeyond } from './horizon';
import { Noise } from './noise';
import { GROUND_HALF, groundRelief, surfaceHeight } from './phobos';

/**
 * How Stickney on Phobos looks (where things are in world/phobos): the ground of the field as the
 * piece it collides as (its relief, see Relief), in the crater floor's photograph tinted to
 * Phobos's dark, reddish dust; and the moon beyond, curving away fast, drawn behind everything.
 */


/** Phobos's colors: dark grey dust, a little red (it reflects some 7 % of the light), in broad patches. */
const DUST = new THREE.Color(0.06, 0.05, 0.045);
const DARKER = new THREE.Color(0.045, 0.038, 0.034);
const tone = new Noise(4005);
const dustTone = (x: number, z: number, color: THREE.Color) => color.copy(DUST).lerp(DARKER, 0.5 + 0.5 * tone.fractal(x / 60000, 0.5, z / 60000, 3));

/** The ground's cells (units, 40 m): the field is half as wide again as most. */
const GROUND_CELL = 800;
/** The ground of the field in its box's frame (`half` its half extents), on the relief world/phobos gives, in the moon's tones (see reliefGround). */
export const phobosGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, dustTone, { cell: GROUND_CELL, traces: PHOBOS_TRACES });

/** Nobody stays in Stickney: only the old landing sites of those who came to look and their prints out over the bowl (see world/traces). */
const PHOBOS_TRACES: TracePlan = { seed: 4290, sites: [], wilds: 3, landings: 2 };

/** The moon beyond the field's ground, from 5 km out to its horizon some 20 km away, drawn behind everything. */
export function phobos(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 20 * 20000, surfaceHeight, dustTone);
}
