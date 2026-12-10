import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pow } from '../detmath';
import { macroUv, patchedPlating, PLATING_TILE, reliefGround } from './boneyard';
import { boxUv, hazardSurface, surfaced } from '../view/surfaces';
import type { TracePlan } from './traces';
import { behindAll, moonBeyond } from './horizon';
import { Noise } from './noise';
import { GROUND_HALF, groundRelief, MOUTH, offFace, surfaceHeight, URANUS_AT, URANUS_SIZE } from './miranda';

/**
 * How Verona on Miranda looks (where things are in world/miranda): the ground of the field as the
 * piece it collides as (its relief on a grid of GROUND_CELL, fine enough for the face), the crater
 * floor's photograph tinted to Miranda's grey ice; the hideout's mouth in the face, a dark hangar
 * door in a frame of the Loose's lamps; the moon beyond, its patchwork of bright and dark
 * terrains; and Uranus in the sky, a pale cyan ball lying on its side, its dark rings seen almost
 * from their edge.
 */

/** Miranda's ice lit faintly by Uranus's glow. */
const MIRANDA_GLOW = 0x1a1d20;
/** The ground's grid (units, 25 m): fine enough that the face stands as steep as it collides. */
const GROUND_CELL = 500;

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/miranda gives, in the moon's tones (see reliefGround). */
export const mirandaGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, iceTone, MIRANDA_GLOW, { cell: GROUND_CELL, traces: MIRANDA_TRACES });

/** The Loose's hideout the one site, at the foot under its mouth in the face; its traffic flies, so little of it walks or drives (see world/traces). */
const MIRANDA_TRACES: TracePlan = { seed: 4293, sites: [{ x: MOUTH.x, z: MOUTH.z, size: 1500, busy: 0.3, pads: 1 }] };

/** The hideout's mouth: a dark door MOUTH_WIDE by MOUTH_HIGH (units, 90 by 35 m) in the face, its frame of lamps (LAMP_SIZE, 2 m) in the Loose's amber. */
const MOUTH_WIDE = 1800;
const MOUTH_HIGH = 700;
const LAMP_SIZE = 40;
const LAMP = new THREE.Color(1, 0.62, 0.2).multiplyScalar(2.5);
/** How far the door stands out of the face (units, 15 m): over its boulders. */
const MOUTH_OUT = 300;
/** The collar of plating round the door (units, 8 m thick), reaching from 5 m before it 30 m back into the ice, so the face leaning back never shows a gap behind it. */
const COLLAR = 160;
const COLLAR_FRONT = 100;
const COLLAR_BACK = 600;

/** The Loose's plating: salvage in a dozen greys, welded together, their marks sprayed over it. */
const LOOSE_PAINT = { key: 'loose-hideout', seed: 13101, tint: 0x77726a, texts: ['KEEP OUT', 'NO NAVY', 'BAY 1', 'STRAYS ONLY', 'VERONA'] };

/**
 * The hideout's mouth in the face, facing south out of it: the dark of the hangar, the rings of
 * work lamps along its tunnel drawn smaller and smaller towards its end, a collar of patched
 * plating set into the ice round it with a sill in hazard paint, lamps along its frame, a few out.
 */
export function hideout(): THREE.Group {
  const group = new THREE.Group();
  const door = new THREE.Mesh(new THREE.PlaneGeometry(MOUTH_WIDE, MOUTH_HIGH), new THREE.MeshBasicMaterial({ color: 0x050607 }));
  group.add(door);
  const wide = MOUTH_WIDE / 2;
  const high = MOUTH_HIGH / 2;
  // the tunnel's lamps, ring after ring towards its end, the floor's line leading in
  const rings: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const s = 0.86 * pow(0.74, k);
    const y = -high + high * s;
    const d = Math.max(6, 18 * s);
    rings.push(new THREE.BoxGeometry(wide * 2 * s, d, d).translate(0, y + high * s, 4), new THREE.BoxGeometry(d, high * 2 * s, d).translate(-wide * s, y, 4), new THREE.BoxGeometry(d, high * 2 * s, d).translate(wide * s, y, 4));
  }
  rings.push(new THREE.BoxGeometry(10, 10, 10).translate(0, -high + 20, 4));
  const tunnel = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.7, 0.35).multiplyScalar(1.3), toneMapped: false });
  group.add(new THREE.Mesh(mergeGeometries(rings.map((g) => g.toNonIndexed())), tunnel));
  // the collar round the door, reaching back into the ice
  const depth = COLLAR_FRONT + COLLAR_BACK;
  const middle = (COLLAR_FRONT - COLLAR_BACK) / 2;
  const collar = [
    new THREE.BoxGeometry(MOUTH_WIDE + COLLAR * 2, COLLAR, depth).translate(0, high + COLLAR / 2, middle),
    new THREE.BoxGeometry(MOUTH_WIDE + COLLAR * 2, COLLAR, depth).translate(0, -high - COLLAR / 2, middle),
    ...[-1, 1].map((side) => new THREE.BoxGeometry(COLLAR, MOUTH_HIGH, depth).translate(side * (wide + COLLAR / 2), 0, middle)),
  ];
  group.add(new THREE.Mesh(macroUv(boxUv(mergeGeometries(collar.map((g) => g.toNonIndexed())), PLATING_TILE), 0.3), patchedPlating(LOOSE_PAINT.key, LOOSE_PAINT)));
  const sill = new THREE.BoxGeometry(MOUTH_WIDE + COLLAR * 2, 50, 120).translate(0, -high + 25, COLLAR_FRONT - 60);
  group.add(new THREE.Mesh(boxUv(sill, 200), new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1), emissive: 0x3a3000, emissiveIntensity: 0.6 })));
  // lamps along the frame's front, a few out
  const lamp = new THREE.MeshBasicMaterial({ color: LAMP, toneMapped: false });
  const lamps: THREE.BufferGeometry[] = [];
  const bulb = new THREE.SphereGeometry(LAMP_SIZE, 6, 4).toNonIndexed();
  const front = COLLAR_FRONT + LAMP_SIZE;
  for (let i = 0; i <= 12; i++) {
    if (i % 5 === 3) continue;
    const x = -wide + (i / 12) * MOUTH_WIDE;
    for (const y of [-high - COLLAR / 2, high + COLLAR / 2]) lamps.push(bulb.clone().translate(x, y, front));
  }
  for (let i = 0; i <= 4; i++) for (const x of [-wide - COLLAR / 2, wide + COLLAR / 2]) lamps.push(bulb.clone().translate(x, -high + (i / 4) * MOUTH_HIGH, front));
  group.add(new THREE.Mesh(mergeGeometries(lamps), lamp));
  // set into the face: a little out of it, facing south
  group.position.set(MOUTH.x, MOUTH.y, MOUTH.z + MOUTH_OUT);
  return group;
}

/** Miranda's patchwork: grey ice in bright and dark terrains blending into each other, the cliff's face a shade darker where it drops. */
const BRIGHT = new THREE.Color(0.34, 0.35, 0.36);
const DARK = new THREE.Color(0.12, 0.12, 0.13);
const patches = new Noise(13008);
function iceTone(x: number, z: number, color: THREE.Color) {
  color.copy(DARK).lerp(BRIGHT, THREE.MathUtils.smoothstep(patches.fractal(x / 30000, 0.3, z / 30000, 4), -0.35, 0.35));
  color.multiplyScalar(0.7 + 0.3 * THREE.MathUtils.smoothstep(Math.abs(offFace(x, z)), 2500, 6000));
}

/** Uranus: its pale cyan, darker towards its limb, and its rings, faint and dark, nearly edge on (Miranda orbits close to their plane). */
const URANUS_COLOR = 0x9fd7df;
const RING_TILT = 0.075;
const RING_INNER = 1.6;
const RING_OUTER = 2.0;

/** Uranus in Miranda's sky: the ball and its faint rings, drawn behind everything that flies. */
function uranus(): THREE.Group {
  const planet = new THREE.Mesh(new THREE.SphereGeometry(URANUS_SIZE, 64, 32), behindAll(new THREE.MeshStandardMaterial({ color: URANUS_COLOR, roughness: 1, metalness: 0, emissive: 0x0b1416 })));
  planet.position.copy(URANUS_AT);
  planet.userData.shadowless = true;
  // flat: either face, never both, so one pass
  const ring = new THREE.Mesh(new THREE.RingGeometry(URANUS_SIZE * RING_INNER, URANUS_SIZE * RING_OUTER, 128, 1), behindAll(new THREE.MeshBasicMaterial({ color: 0x2a2c30, transparent: true, opacity: 0.35, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false })));
  // the rings' plane holds the line of sight but for a tilt (Miranda orbits close to it), and stands upright: Uranus lies on its side
  const sight = URANUS_AT.clone().normalize();
  const normal = new THREE.Vector3(0, 1, 0).cross(sight).normalize().addScaledVector(sight, RING_TILT).normalize();
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  ring.position.copy(URANUS_AT);
  ring.userData.shadowless = true;
  return new THREE.Group().add(planet, ring);
}

/** The moon beyond the field's ground, from 3.4 km out to its horizon some 20 km away, drawn behind everything; the hideout's mouth; Uranus in the sky. */
export function miranda(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 20 * 20000, surfaceHeight, iceTone, MIRANDA_GLOW).add(hideout(), uranus());
}
