import * as THREE from 'three';
import { rotateZ } from '../detthree';
import { armorSurface, industrialSurface, logoSign, STATION_TILE, surfaced } from '../view/surfaces';
import { deadInterceptor } from '../ship/models';
import { BODYPRESS_AZURE, BODYPRESS_WHITE } from '../view/reclaim';
import type { HullBox } from './boxes';
import { box, FACING_X, laid, sleeveSign, tube } from './fittings';
import { brandFinish } from './yacht';

/**
 * BodyPress's print point over Miranda from outside (docs/campaign/STORY.md, "Automatic Renewal"):
 * a drum 14 m long and 8 m across in the company's white lacquer over fine plates, an azure band
 * round its waist with the brand's neon laid round it, domed at both ends, one round window lit,
 * two solar wings and radiators, and under it the clamp for a customer's ship; and that ship, a
 * worn interceptor nobody has flown for three years. Built in its own frame (its middle at the
 * origin, its length along x, the window at +z), solid as boxes; set out by its job (see
 * campaign/missions, automaticRenewal).
 */

/** The drum's radius and half its length without the domes (units). */
const RADIUS = 80;
const HALF = 110;
/** Where the ship is held under the drum, in its frame, and where a visitor comes alongside: the lock at the drum's end, before the window. */
export const CLAMP = new THREE.Vector3(0, -190, 0);
export const PRINT_LOCK = new THREE.Vector3(-HALF - 40, 0, 0);
const SEED = 1108;

let built: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/** The print point, built once: its meshes and the boxes it collides as. */
export function printStation(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const root = new THREE.Group();
  const { paint } = brandFinish(SEED);
  const along = (g: THREE.BufferGeometry) => rotateZ(g, Math.PI / 2);
  const white = [along(new THREE.CylinderGeometry(RADIUS, RADIUS, HALF * 2, 64, 1, true)).toNonIndexed()];
  for (const end of [-1, 1]) white.push(rotateZ(new THREE.SphereGeometry(RADIUS, 64, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1), (-end * Math.PI) / 2).translate(end * HALF, 0, 0).toNonIndexed());
  root.add(laid(white, paint(BODYPRESS_WHITE), STATION_TILE));
  root.add(laid([along(new THREE.CylinderGeometry(RADIUS + 1.5, RADIUS + 1.5, 46, 64, 1, true)).translate(30, 0, 0).toNonIndexed()], paint(BODYPRESS_AZURE), STATION_TILE));
  const neon = new THREE.MeshBasicMaterial({ map: logoSign('bodypress', { aspect: 4 }), transparent: true, toneMapped: false });
  for (const side of [0.5, Math.PI - 0.5]) {
    const sign = sleeveSign(140, 35, () => RADIUS + 2.4, side);
    // read from outside on the far side too
    if (side > 1) sign.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)).setIndex([...sign.index!.array].reverse());
    root.add(new THREE.Mesh(sign.translate(30, 0, 0), neon));
  }

  // the works in steel: the window's frame, the lock's collar, the wings' booms, the radiators' edges, the clamp's two arms with their pads
  const steel: THREE.BufferGeometry[] = [];
  steel.push(new THREE.TorusGeometry(15, 2.4, 12, 48).translate(-62, 0, RADIUS - 0.5).toNonIndexed());
  steel.push(along(new THREE.CylinderGeometry(26, 30, 26, 32)).translate(-HALF - 44, 0, 0).toNonIndexed(), new THREE.TorusGeometry(27, 2, 10, 40).applyMatrix4(FACING_X).translate(-HALF - 57, 0, 0).toNonIndexed());
  for (const s of [-1, 1]) {
    steel.push(tube(new THREE.Vector3(70, 20, s * (RADIUS - 4)), new THREE.Vector3(70, 20, s * 330), 3.2, 12));
    steel.push(tube(new THREE.Vector3(s * 62, -RADIUS + 6, 0), new THREE.Vector3(s * 62, -140, 0), 5, 14), box(20, 6, 40, s * 62, -141, 0));
    steel.push(box(50, 1.4, 110, 70, 20, s * 265));
  }
  root.add(laid(steel, new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(SEED), 0.8), color: 0x7d838a }), STATION_TILE / 2));
  // the wings' cells, dark blue glass over their frames
  const cells = armorSurface(SEED + 1);
  root.add(laid([-1, 1].flatMap((s) => [-2, -1, 0, 1, 2].map((k) => box(46, 1, 18, 70, 21, s * 265 + k * 21))), new THREE.MeshStandardMaterial({ map: cells.map, color: 0x1c2f5a, roughness: 0.25, metalness: 0.4 }), 40));
  // the window: somebody's light on behind it
  root.add(new THREE.Mesh(new THREE.CircleGeometry(14, 48).translate(-62, 0, RADIUS + 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.72, 0.82, 0.92).multiplyScalar(0.8), toneMapped: false })));
  const turn = new THREE.Quaternion();
  const boxes: HullBox[] = [
    { center: new THREE.Vector3(), half: new THREE.Vector3(HALF + 38, RADIUS * 0.94, RADIUS * 0.94), turn: turn.clone() },
    ...[-1, 1].map((s) => ({ center: new THREE.Vector3(70, 20, s * 205), half: new THREE.Vector3(26, 5, 125), turn: turn.clone() })),
  ];
  built = { root, boxes };
  return built;
}

let ship: THREE.Mesh | null = null;

/** The customer's ship as it comes out of its clamp: a worn interceptor, whole, its nose along -z. */
export function berthedShip(): THREE.Object3D {
  ship ??= laid([deadInterceptor('whole')], new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(SEED + 2), 1), vertexColors: true, color: 0xc4ccd4 }), STATION_TILE / 2);
  return ship.clone();
}
