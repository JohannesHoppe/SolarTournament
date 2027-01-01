import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { macroUv, patchedPlating, PLATING_TILE, reliefGround } from './boneyard';
import { boxUv, hazardSurface, surfaced } from '../view/surfaces';
import { litWindows } from '../view/windows';
import { deckPlate, laid } from './fittings';
import type { TracePlan } from './traces';
import { beyondAll, moonBeyond } from './horizon';
import { uranusFace, skyBody } from './face';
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

/** The ground's grid (units, 25 m): fine enough that the face stands as steep as it collides. */
const GROUND_CELL = 500;

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/miranda gives, in the moon's tones (see reliefGround). */
export const mirandaGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, iceTone, { cell: GROUND_CELL, traces: MIRANDA_TRACES });

/** The Loose's hideout the one site, at the foot under its mouth in the face; its traffic flies, so little of it walks or drives (see world/traces). */
const MIRANDA_TRACES: TracePlan = { seed: 4293, sites: [{ x: MOUTH.x, z: MOUTH.z, size: 1500, busy: 0.3, pads: 1 }] };

/** The hideout's mouth: a door MOUTH_WIDE by MOUTH_HIGH (units, 90 by 35 m) in the face, its frame of lamps (LAMP_SIZE, 2 m) in the Loose's amber. */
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
/** The sill of plating along the door's foot, its lip in hazard paint (units, 2.5 m high and 6 m deep), and where its top and its back lie from MOUTH. */
const SILL = 50;
const SILL_DEEP = 120;
/** The deck of tread plate on the sill, inside the lip's strip of paint (units: how thick, how wide the strip). */
const DECK = 0.5;
const STRIP = 7;
/** How far the lip's paint reaches down the sill's front, and how wide its stripes repeat (units). */
const LIP = 5;
const LIP_TILE = 46;
export const SILL_HIGH = SILL + DECK - MOUTH_HIGH / 2;
export const SILL_OUT = MOUTH_OUT + COLLAR_FRONT - SILL_DEEP;

/** The Loose's plating: salvage in a dozen greys, welded together, their marks sprayed over it. */
const LOOSE_PAINT = { key: 'loose-hideout', seed: 13101, tint: 0x77726a, texts: ['KEEP OUT', 'NO NAVY', 'BAY 1', 'STRAYS ONLY', 'VERONA'] };

/**
 * The hideout's mouth in the face, facing south out of it: the hangar's tunnel running back
 * into the ice between rings of work lamps (see view/windows), a collar of patched
 * plating set into the ice round it with a sill with a lip in hazard paint, lamps along its frame, a few out.
 */
export function hideout(): THREE.Group {
  const group = new THREE.Group();
  const wide = MOUTH_WIDE / 2;
  const high = MOUTH_HIGH / 2;
  group.add(litWindows([{ at: new THREE.Vector3(), half: [wide, high], facing: new THREE.Vector3(0, 0, 1), lit: true, tunnel: true }]));
  // the collar round the door, reaching back into the ice
  const depth = COLLAR_FRONT + COLLAR_BACK;
  const middle = (COLLAR_FRONT - COLLAR_BACK) / 2;
  const collar = [
    new THREE.BoxGeometry(MOUTH_WIDE + COLLAR * 2, COLLAR, depth).translate(0, high + COLLAR / 2, middle),
    new THREE.BoxGeometry(MOUTH_WIDE + COLLAR * 2, COLLAR, depth).translate(0, -high - COLLAR / 2, middle),
    ...[-1, 1].map((side) => new THREE.BoxGeometry(COLLAR, MOUTH_HIGH, depth).translate(side * (wide + COLLAR / 2), 0, middle)),
  ];
  group.add(new THREE.Mesh(macroUv(boxUv(mergeGeometries(collar.map((g) => g.toNonIndexed())), PLATING_TILE), 0.3), patchedPlating(LOOSE_PAINT.key, LOOSE_PAINT)));
  const sill = new THREE.BoxGeometry(MOUTH_WIDE + COLLAR * 2, SILL - LIP, SILL_DEEP - 0.4).translate(0, -high + (SILL - LIP) / 2, COLLAR_FRONT - SILL_DEEP / 2 - 0.2);
  group.add(new THREE.Mesh(boxUv(sill, 160), patchedPlating(LOOSE_PAINT.key, LOOSE_PAINT)));
  const lip = new THREE.BoxGeometry(MOUTH_WIDE + COLLAR * 2, LIP, SILL_DEEP).translate(0, -high + SILL - LIP / 2, COLLAR_FRONT - SILL_DEEP / 2);
  group.add(new THREE.Mesh(boxUv(lip, LIP_TILE), new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1), color: 0xb8b2a6 })));
  group.add(laid([new THREE.BoxGeometry(MOUTH_WIDE + COLLAR * 2, DECK, SILL_DEEP - STRIP).translate(0, -high + SILL + DECK / 2, COLLAR_FRONT - STRIP - (SILL_DEEP - STRIP) / 2)], deckPlate(LOOSE_PAINT.seed, 0x6c675e), 60));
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

/** Uranus's rings, faint and dark, nearly edge on (Miranda orbits close to their plane). */
const RING_TILT = 0.075;
const RING_INNER = 1.6;
const RING_OUTER = 2.0;

/** Uranus in Miranda's sky: the ball and its faint rings, drawn behind everything that flies. */
function uranus(): THREE.Group {
  // the rings' plane holds the line of sight but for a tilt (Miranda orbits close to it), and stands upright: Uranus lies on its side
  const sight = URANUS_AT.clone().normalize();
  const normal = new THREE.Vector3(0, 1, 0).cross(sight).normalize().addScaledVector(sight, RING_TILT).normalize();
  const [near, far] = [URANUS_AT.length() - URANUS_SIZE * RING_OUTER, URANUS_AT.length() + URANUS_SIZE * RING_OUTER];
  const planet = skyBody(URANUS_AT, URANUS_SIZE, uranusFace(), (material) => beyondAll(material, near, far));
  // its axis is the rings': its bands stand upright as they do
  planet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  // flat: either face, never both, so one pass; before the land, which writes no depth (see horizonMesh)
  const ring = new THREE.Mesh(new THREE.RingGeometry(URANUS_SIZE * RING_INNER, URANUS_SIZE * RING_OUTER, 128, 1), beyondAll(new THREE.MeshBasicMaterial({ color: 0x2a2c30, transparent: true, opacity: 0.16, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }), near, far, { at: URANUS_AT, radius: URANUS_SIZE }));
  ring.renderOrder = -3;
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  ring.position.copy(URANUS_AT);
  ring.userData.shadowless = true;
  return new THREE.Group().add(planet, ring);
}

/** The moon beyond the field's ground, from 3.4 km out to its horizon some 20 km away, drawn behind everything; the hideout's mouth; Uranus in the sky. */
export function miranda(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 20 * 20000, surfaceHeight, iceTone).add(hideout(), uranus());
}
