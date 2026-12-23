import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { block, lattice, macroUv, noUv, patchedPlating, PLATING_TILE, reliefGround, withCollider } from './boneyard';
import { boxUv, industrialSurface, surfaced } from '../view/surfaces';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import { moonBeyond } from './horizon';
import { Noise } from './noise';
import { BURIED, GROUND_HALF, groundRelief, POST_AT, POST_HALF, POST_SITE, postPlacement, surfaceHeight } from './callisto';
import type { TracePlan } from './traces';
import type { Stand } from './footing';
import type { Placement } from './asteroids';
import { litWindows, type Pane } from '../view/windows';

/**
 * How Valhalla on Callisto looks (where things are in world/callisto): the ground of the field as
 * the piece it collides as (its relief, see Relief), in the crater floor's photograph tinted to
 * Callisto's dark, ice-flecked dust; and the moon beyond, the basin's ridges running on to the
 * horizon, drawn behind everything.
 */

/** Callisto's ground: dark grey-brown dust over ice (it reflects some 20 % of the light), lit faintly by Jupiter's cream glow. */
export const CALLISTO_TINT = 0xd8d2c8;
const CALLISTO_GLOW = 0x2c2923;

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/callisto gives (see reliefGround). */
export const callistoGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, CALLISTO_TINT, CALLISTO_GLOW, { traces: CALLISTO_TRACES, stands: [postStand(postPlacement(0), surfaceHeight, POST_PAINT.lit)] });

/** The Navy's old listening post the one site, worked for decades before it was left (see world/traces). */
const CALLISTO_TRACES: TracePlan = { seed: 4298, sites: [{ x: POST_AT.x, z: POST_AT.z, size: POST_SITE, busy: 0.5, pads: 2 }] };

/** The listening post's plating: the Navy's old olive, stencilled, patched where it was hit. */
export const POST_PAINT = { key: 'navy-post', seed: 5101, tint: 0x8c9480, texts: ['UEN LP-3', 'NAVY', 'NO ENTRY', 'RESTRICTED', 'CALLISTO'], lit: [] as readonly number[], even: 0.3 };
const POST_STEEL_SEED = 5102;
/** The bunker of the post's build in its box's frame, over its floor: its middle along x, half its length, its walls' height, half its width (units); the tower's middle along x and half its side. */
const BUNKER = { x: -100, half: 600, high: 360, across: 360 };
const TOWER = { x: 560, half: 80 };

/** How high the ground is banked up against the bunker's walls on average (units, 4.5 m), under its windows. */
const POST_BANK = 90;

/** The bunker's windows, seven along each flank under the roof's edge, over the ground it is dug into; `lit` names the ones somebody has light behind (0 to 6 on the flank at -z, 7 to 13 at +z), and one high in each gable, over ice that has buried the walls (14 at -x, 15 at +x). */
function postPanes(half: THREE.Vector3, lit: readonly number[]): Pane[] {
  const flanks = Array.from({ length: 14 }, (_, k): Pane => {
    const side = k < 7 ? -1 : 1;
    return { at: new THREE.Vector3(BUNKER.x + ((k % 7) - 3) * 160, -half.y + BUNKER.high - 52, side * (BUNKER.across + 6)), half: [44, 26] as const, facing: new THREE.Vector3(0, 0, side), lit: lit.includes(k) };
  });
  const gables = [-1, 1].map((end, k): Pane => ({ at: new THREE.Vector3(BUNKER.x + end * (BUNKER.half + 6), -half.y + BUNKER.high + 215, 0), half: [70, 40], facing: new THREE.Vector3(end, 0, 0), lit: lit.includes(14 + k) }));
  return [...flanks, ...gables];
}

/** What a building of the post's build at `placement` casts on the ground whose height is `surface`: its walls' shade, its lit windows' pools (see world/footing). */
export function postStand({ position, orientation }: Placement, surface: (x: number, z: number) => number, lit: readonly number[]): Stand {
  return {
    prints: [
      [BUNKER.x - BUNKER.half, -BUNKER.across, BUNKER.x + BUNKER.half, BUNKER.across],
      [TOWER.x - TOWER.half, -TOWER.half, TOWER.x + TOWER.half, TOWER.half],
    ],
    lamps: postPanes(POST_HALF, lit).filter((pane) => pane.lit).map(({ at, facing }) => ({ at: at.clone().addScaledVector(facing, 20), light: new THREE.Color(9, 7, 4.6) })),
    x: position.x,
    z: position.z,
    rise: position.y - surface(position.x, position.z),
    turn: orientation,
    bank: { high: POST_BANK },
  };
}

/**
 * The Navy's old listening post (where it stands in world/callisto), in its box's frame (`half`
 * its half extents): a bunker dug into the ground under a curved roof, its windows dark but the paint's `lit`; a lattice tower beside it
 * carrying a dish 40 m across, turned up at the sky; two aerial masts; an airlock's porch, tanks and vents, their number and side each post's own; a red beacon on the tower;
 * long dead, nobody has kept it up. The same build in another `paint` serves for other outposts
 * (the science station in Europa's Crack).
 */
export function listeningPost(half: THREE.Vector3, paint = POST_PAINT): THREE.Group {
  const group = new THREE.Group();
  const plating = patchedPlating(paint.key, paint);
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(POST_STEEL_SEED), 2), color: 0x7b7f78 });
  const floor = -half.y;
  // the bunker: 60 m by 18 m high by 36 m, its foot dug into the ground, its roof a half cylinder along x
  const bunker = block(BUNKER.half * 2, BUNKER.high, BUNKER.across * 2, BUNKER.x, floor + BUNKER.high / 2, 0);
  const roof = rotateZ(new THREE.CylinderGeometry(BUNKER.across, BUNKER.across, BUNKER.half * 2, 16, 1, false, 0, Math.PI), Math.PI / 2).translate(BUNKER.x, floor + BUNKER.high, 0).toNonIndexed();
  for (const geometry of [bunker, roof]) group.add(new THREE.Mesh(macroUv(boxUv(geometry, PLATING_TILE), 0.4), plating));
  group.add(litWindows(postPanes(half, paint.lit), 1.6));
  // what people need to live in it: an airlock's porch at the gable with its hatch, tanks of air and
  // water on their cradles beside it, pipes from them into the wall, vents on the roof between its
  // hoops; how many and on which side differs from post to post
  const r = new Randomizer(paint.seed + 7);
  const beside = r.nextFloat() < 0.5 ? -1 : 1;
  const level = floor + BURIED;
  const gable = BUNKER.x - BUNKER.half;
  const porch = rotateZ(new THREE.CylinderGeometry(105, 105, 200, 14, 1, false), Math.PI / 2).translate(gable - 80, level + 70, 0).toNonIndexed();
  const spots = Array.from({ length: 1 + (r.nextInt() % 2) }, (_, k) => beside * (185 + k * 120));
  const tanks = spots.map((z) => new THREE.CapsuleGeometry(50, 130, 6, 14).translate(gable - 75, level + 135, z).toNonIndexed());
  group.add(new THREE.Mesh(macroUv(boxUv(mergeGeometries([porch, ...tanks].map(noUv)), PLATING_TILE), 0.7), plating));
  const fittings: THREE.BufferGeometry[] = [];
  for (let x = -BUNKER.half; x <= BUNKER.half; x += 200) fittings.push(rotateY(new THREE.TorusGeometry(BUNKER.across + 3, 9, 5, 24, Math.PI), Math.PI / 2).translate(BUNKER.x + x, floor + BUNKER.high, 0).toNonIndexed());
  for (const z of spots) fittings.push(block(90, 16, 16, gable - 40, level + 240, z), block(110, 60, 110, gable - 75, level + 5, z));
  for (let k = 0; k < 3; k++) fittings.push(new THREE.CylinderGeometry(24, 24, 90, 8).translate(BUNKER.x + r.range(-480, 480), floor + BUNKER.high + BUNKER.across + 20, r.range(-60, 60)).toNonIndexed());
  fittings.push(block(10, 130, 90, gable - 183, level + 75, 0));
  group.add(new THREE.Mesh(boxUv(mergeGeometries(fittings.map(noUv)), 400), steel));
  // the tower at the bunker's end, 65 m, and the dish on it, tilted towards the sky
  const towerTop = half.y - 450;
  const towerHalf = new THREE.Vector3(TOWER.half, (towerTop - floor) / 2, TOWER.half);
  const struts = lattice(towerHalf, 160).map((part) => part.translate(TOWER.x, floor + towerHalf.y, 0));
  const masts = [-1, 1].flatMap((side) => lattice(new THREE.Vector3(20, half.y * 0.6, 20), 200).map((part) => part.translate(-675, floor + half.y * 0.6, side * 440)));
  group.add(new THREE.Mesh(boxUv(mergeGeometries([...struts, ...masts].map(noUv)), 400), steel));
  // a cap of a sphere, its hollow turned up and tilted half a radian off the zenith
  const dish = rotateZ(rotateX(new THREE.SphereGeometry(400, 24, 8, 0, Math.PI * 2, 0, 0.7), Math.PI).translate(0, 400, 0), -0.5).translate(560, towerTop, 0);
  group.add(new THREE.Mesh(dish, steel));
  group.add(new THREE.Mesh(block(40, 40, 40, 560, towerTop - 40, 140), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(3), toneMapped: false })));
  return withCollider(group, half);
}

/** Callisto's colors beyond the field: dark dust, flecked brighter where ice shows through. */
const DUST = new THREE.Color(0.075, 0.068, 0.058);
const ICE = new THREE.Color(0.2, 0.2, 0.2);
const tone = new Noise(5006);

/** The moon beyond a field's ground of `half` (units, half its width) at the heights `height` gives, out to its horizon some 30 km away, drawn behind everything. */
export function callistoBeyond(half: number, height: (x: number, z: number) => number): THREE.Group {
  return moonBeyond(half, 30 * 20000, height, (x, z, color) => color.copy(DUST).lerp(ICE, Math.max(0, tone.fractal(x / 40000, 0.5, z / 40000, 3) - 0.15)), CALLISTO_GLOW);
}

/** The moon beyond the place's field ground, from 7 km out, drawn behind everything. */
export const callisto = (): THREE.Group => callistoBeyond(GROUND_HALF.x, surfaceHeight);
