import * as THREE from 'three';
import { reliefGround } from './boneyard';
import type { TracePlan } from './traces';
import { behindAll, moonBeyond } from './horizon';
import { Noise } from './noise';
import { CHARON_AT, CHARON_SIZE, GROUND_HALF, groundRelief, LAND, surfaceHeight } from './pluto';

/**
 * How Last Light on Pluto looks (where things are in world/pluto): the ground of the field as the
 * piece it collides as (its relief, see Relief), the crater floor's photograph tinted to the
 * heart's pale nitrogen ice, the mountains' water ice greyer, each vertex in its own tone; the
 * heart beyond, its cells and the reddish tholin plains past its edge, drawn behind everything;
 * Charon in the sky, grey.
 */

/** The heart lit faintly by Charon's glow under a sun some 2,400 times dimmer than at Earth. */
const PLUTO_GLOW = 0x3a3634;

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/pluto gives, in the heart's tones, the mountains in their own (see reliefGround). */
export const plutoGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, heartTone, PLUTO_GLOW, { soil: 'ice', traces: PLUTO_TRACES });

/** Nobody stays at Last Light: an old landing site on the plain and a few lone lines of prints (see world/traces). Pluto's thin nitrogen air frosts its plain over and its winds raise dunes of methane ice: centuries soften an old trace by half. */
const PLUTO_TRACES: TracePlan = { seed: 4294, sites: [], wilds: 2, landings: 1, weathering: 0.5 };

/**
 * Pluto's land: the heart's plain of nitrogen ice, very pale and a little warm, the mountains'
 * water ice grey-brown where they rise, and, past the heart's edge (it wanders some 10 km out to
 * the south and east) and on the high land, the dark reddish tholins.
 */
const HEART = new THREE.Color(0.52, 0.5, 0.48);
const WATER_ICE = new THREE.Color(0.28, 0.25, 0.23);
const THOLIN = new THREE.Color(0.16, 0.08, 0.05);
const edge = new Noise(15009);
function heartTone(x: number, z: number, color: THREE.Color) {
  const past = THREE.MathUtils.smoothstep(Math.sqrt((x - 80000) * (x - 80000) + (z - 80000) * (z - 80000)) + 40000 * edge.fractal(x / 200000, 0.3, z / 200000, 2), 260000, 330000);
  const height = surfaceHeight(x, z) - LAND;
  color.copy(HEART).lerp(WATER_ICE, THREE.MathUtils.smoothstep(height, 400, 4000)).lerp(THOLIN, past);
  color.lerp(THOLIN, THREE.MathUtils.smoothstep(height, 2000, 16000) * 0.5);
}

/** Charon: grey water ice. */
const CHARON_COLOR = 0x8c8884;

/** The plain beyond the field's ground, from 3.4 km out to its horizon some 25 km away, and Charon, drawn behind everything. */
export function pluto(): THREE.Group {
  const charon = new THREE.Mesh(new THREE.SphereGeometry(CHARON_SIZE, 48, 24), behindAll(new THREE.MeshStandardMaterial({ color: CHARON_COLOR, roughness: 1, metalness: 0 })));
  charon.position.copy(CHARON_AT);
  charon.userData.shadowless = true;
  return moonBeyond(GROUND_HALF.x, 25 * 20000, surfaceHeight, heartTone, PLUTO_GLOW, 'ice').add(charon);
}
