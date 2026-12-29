import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atan2, cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import type { HullBox } from './boxes';
import { macroUv, patchedPlating, PLATING_TILE } from './boneyard';
import { onPlace, planHeight } from './ceres';
import { boxUv, hazardSurface, industrialSurface, signTexture, surfaced } from '../view/surfaces';

/**
 * The warren (docs/campaign/STORY.md, "Pest control"): an old storage gallery of the Rockborn's,
 * a habitat module 40 m long, 12 m wide and 8 m high, a drum domed at both ends and ribbed by its
 * hoops, lying in its saddles on Occator's terrace some 1.6 km along the wall from the market,
 * sealed and forgotten until the rats took it. Patched Rockborn plating, plates of another batch
 * welded over its holes, its hatches welded shut, a few dirty portholes lit from inside by a lamp nobody switched off, and on
 * its roof the VALVES vent valves (see campaign/vent): each a squat housing round a pipe 36 cm
 * across, its hand wheel and the lock that holds it shut in worn hazard paint. Built in its own
 * frame (its middle at the origin, its length along x, y up), solid as one box (see world/boxes),
 * set out by the pest control job as a hull of the convoy (see Markers.iceTugAt).
 */

/** The module's half extents (units: 20 m, 4 m, 6 m). */
export const WARREN_HALF = new THREE.Vector3(400, 80, 120);
/** Where it lies on the terrace (on the place's axes: 1.6 km along it), resting on its feet 1 m over the ground, turned square to the wall. */
export const WARREN_AT = onPlace(3000, planHeight(3000, -32000) + WARREN_HALF.y + 20, -32000);
/** The vent valves' locks on its roof, in its frame: three along its spine. */
export const VALVE_LOCKS: readonly THREE.Vector3[] = [-280, 0, 280].map((x) => new THREE.Vector3(x, WARREN_HALF.y + 18, 0));

const PAINT = { key: 'warren', seed: 3091, tint: 0x9a8d74, texts: ['GALLERY 9', 'ROCKBORN', 'SEALED', 'NO ENTRY', 'STORES'] } as const;

let built: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/** The warren, built once: its meshes and the box it collides as. */
export function warren(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const r = new Randomizer(PAINT.seed);
  const root = new THREE.Group();
  const { x, y, z } = WARREN_HALF;
  // the module, and each valve's housing with its lock, which a beam ends on (see campaign/missions, the warren)
  const boxes: HullBox[] = [{ center: new THREE.Vector3(), half: WARREN_HALF.clone(), turn: new THREE.Quaternion() }, ...VALVE_LOCKS.map((lock) => ({ center: new THREE.Vector3(lock.x, y + 10, lock.z), half: new THREE.Vector3(12, 10, 16), turn: new THREE.Quaternion() }))];
  // the module: a habitat's drum lying along x, its section an ellipse filling its box (y by z), domed
  // at both ends, ribbed by a hoop every 8 m, resting in saddles on four feet
  const drum = (geometry: THREE.BufferGeometry) => geometry.scale(1, y / 100, z / 100);
  const hull = [boxUv(drum(rotateZ(new THREE.CylinderGeometry(100, 100, x * 2 - 60, 32, 1, true), Math.PI / 2)).toNonIndexed(), PLATING_TILE)];
  for (const end of [-1, 1]) hull.push(boxUv(drum(rotateZ(new THREE.SphereGeometry(100, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2), (-end * Math.PI) / 2).scale(0.3, 1, 1)).translate(end * (x - 30), 0, 0).toNonIndexed(), PLATING_TILE));
  for (let rib = -x + 70; rib < x - 40; rib += 160) hull.push(boxUv(drum(rotateY(new THREE.TorusGeometry(101, 4, 6, 32), Math.PI / 2)).translate(rib, 0, 0).toNonIndexed(), PLATING_TILE));
  for (const foot of [-x + 90, x - 90]) for (const side of [-1, 1]) hull.push(boxUv(new THREE.BoxGeometry(24, 30, 30).translate(foot, -y + 5, side * z * 0.55).toNonIndexed(), PLATING_TILE));
  root.add(new THREE.Mesh(macroUv(mergeGeometries(hull), r.range(0, 1)), patchedPlating(PAINT.key, PAINT)));
  // plates welded over where it was holed, in another batch's paint, each lying on the drum, a
  // hatch welded shut at either end and cables run along its flank
  const patches: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) {
    const angle = r.range(-1.3, 1.6);
    const [w, h] = [r.range(30, 90), r.range(16, 40)];
    // flat on the drum's ellipse where it lies, on one flank or the other
    const flank = k % 2 ? 1 : -1;
    const lean = atan2(sin(angle) / y, cos(angle) / z);
    patches.push(boxUv(rotateX(new THREE.BoxGeometry(w, 2, h), flank * (Math.PI / 2 - lean)).translate(r.range(-x + 70, x - 70), sin(angle) * (y + 1), cos(angle) * (z + 1) * flank).toNonIndexed(), PLATING_TILE));
  }
  for (const end of [-1, 1]) patches.push(boxUv(new THREE.BoxGeometry(10, 60, 44).translate(end * (x - 2), -10, 0).toNonIndexed(), PLATING_TILE));
  root.add(new THREE.Mesh(macroUv(mergeGeometries(patches), r.range(0, 1)), patchedPlating(`${PAINT.key}-patch`, { ...PAINT, seed: PAINT.seed + 1, tint: 0x7a6a52 })));
  // the valves: a housing round each pipe, its hand wheel, and the lock in hazard paint
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(3092), 0.6), color: 0x6d6a64 });
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1) });
  const housings: THREE.BufferGeometry[] = [];
  const locks: THREE.BufferGeometry[] = [];
  for (const lock of VALVE_LOCKS) {
    housings.push(boxUv(new THREE.CylinderGeometry(9, 11, 16, 10).translate(lock.x, y + 8, lock.z).toNonIndexed(), 20));
    housings.push(boxUv(rotateX(new THREE.TorusGeometry(10, 1.2, 6, 16), Math.PI / 2).translate(lock.x, y + 18, lock.z).toNonIndexed(), 20));
    locks.push(boxUv(new THREE.BoxGeometry(8, 6, 8).translate(lock.x, lock.y, lock.z + 12).toNonIndexed(), 20));
  }
  // dirty portholes in their collars along both flanks, a lamp still burning inside behind some of them
  const glass: THREE.BufferGeometry[] = [];
  for (let k = -3; k <= 3; k++) for (const side of [-1, 1]) if (r.nextFloat() < 0.6) {
    glass.push(rotateY(new THREE.CircleGeometry(9, 16), side > 0 ? 0 : Math.PI).translate(k * 100, 0, side * (z + 2)));
    housings.push(boxUv(rotateX(new THREE.CylinderGeometry(12, 13, 8, 16, 1, true), Math.PI / 2).translate(k * 100, 0, side * z).toNonIndexed(), 20), boxUv(new THREE.TorusGeometry(11, 2, 6, 16).translate(k * 100, 0, side * (z + 4)).toNonIndexed(), 20));
  }
  root.add(new THREE.Mesh(mergeGeometries(glass), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.42).multiplyScalar(0.9), toneMapped: false })));
  root.add(new THREE.Mesh(mergeGeometries(housings), steel), new THREE.Mesh(mergeGeometries(locks), hazard));
  // the old gallery's number in faded Rockborn green, laid on the drum's upper flank (tilted to lie on it, never a board before it)
  const tilt = atan2(0.5 / y, 0.866 / z);
  const sign = new THREE.Mesh(rotateX(new THREE.PlaneGeometry(90, 22), -tilt).translate(-x + 110, y * 0.5, z * 0.866 + 0.8), new THREE.MeshBasicMaterial({ map: signTexture('GALLERY 9', '#4dff6a', [2, 5]), transparent: true, toneMapped: false }));
  root.add(sign);
  built = { root, boxes };
  return built;
}
