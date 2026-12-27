import * as THREE from 'three';
import { reliefGround } from './boneyard';
import { moonBeyond } from './horizon';
import { cos, sin } from '../detmath';
import { Noise } from './noise';
import { brightness, freshAt, grooveAt, GROUND_HALF, groundRelief, surfaceHeight } from './ganymede';

/**
 * How the Tug Yards over Ganymede look (where things are in world/ganymede): the ground of the
 * field as the piece it collides as (its relief, see Relief), Ganymede's grey ice, bare
 * and glittering in its bright grooves, under dust between them; the moon beyond, its bright
 * grooved bands and its dark old terrain, drawn behind everything. The yard's blocks of ice are the field's ice.
 */


/** Ganymede's colors: the bright terrain's pale grey ice, the dark terrain's brown-grey. */
const BRIGHT_ICE = new THREE.Color(0.5, 0.51, 0.53);
const FRESH_ICE = new THREE.Color(0.52, 0.55, 0.58);
const DARK = new THREE.Color(0.09, 0.08, 0.07);
/**
 * How much a groove's ice differs from its neighbours' (a share of its tone either way), changing
 * along it every STREAK_LENGTH (units, 3 km); and how strongly a second, older set of grooves
 * turned CROSS_TURN off the first shows through in patches, every CROSS_SPACING grooves.
 */
const STREAK = 0.55;
const STREAK_LENGTH = 60000;
const CROSS = 0.18;
const CROSS_TURN = 0.55;
const CROSS_SPACING = 0.7;
const streaks = new Noise(8010);
const groove = { across: 0, along: 0 };

/**
 * Ganymede's tones at (x, z): the bright terrain's grooves each of its own ice, brighter or
 * darker, changing slowly along it, an older set of grooves crossing them faintly in patches; the
 * dark terrain plain. Paint only: the grooves' shape is the relief's (world/ganymede).
 */
function iceTone(x: number, z: number, color: THREE.Color) {
  const bright = brightness(x, z);
  grooveAt(x, z, groove);
  const own = streaks.fractal(Math.round(groove.across) * 1.37, 0.3, groove.along / STREAK_LENGTH, 2);
  const turned = (x * cos(CROSS_TURN) - z * sin(CROSS_TURN)) / 10000;
  const older = streaks.fractal(turned / CROSS_SPACING, 7.1, (x + z) / 90000, 2) * Math.max(0, streaks.fractal(x / 50000, 3.3, z / 50000, 2));
  color.copy(DARK).lerp(BRIGHT_ICE, bright).multiplyScalar(1 + bright * (STREAK * own + CROSS * older));
  // clean ice from under the dust, thrown out where a block struck
  color.lerp(FRESH_ICE, 0.7 * freshAt(x, z));
}

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/ganymede gives, in the moon's tones (see reliefGround). */
export const ganymedeGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, iceTone, { soil: 'ice', dusty: true });

/** The moon beyond the field's ground, from 3.4 km out to its horizon some 30 km away, drawn behind everything. */
export function ganymede(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 30 * 20000, surfaceHeight, iceTone, 'ice');
}
