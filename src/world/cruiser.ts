import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rotateX, rotateY, rotateZ } from '../detthree';
import type { HullBox } from './boxes';
import { brandFinish } from './yacht';
import { ARMOR_TILE, GOLD_TILE, signTexture, tiledUv } from '../view/surfaces';

/**
 * The Ministry of War's cruiser at the Ninth (The Deal, chapter 18): Quill's ship, fresh from the
 * dock as what the state owns is, in the Navy's steel blue lacquered over polished plates with no
 * rivet or scratch on them, the Ministry's gold along its flanks and round its drive bells, its
 * name in the Ministry's gold neon. A long hull of flat flanks (CRUISER_HALF long on each side of
 * its middle, 300 m in all), a wedge of a bow, a bridge tower aft, three drive bells; on each
 * flank a cradle of two clamp arms reaching out, lit azure along their inner faces, that catch a
 * fighter between them (CLAMP_AT, mirrored to the other flank). Built along x, the bow at -x, as
 * the working hulls of world/barge are; solid as the boxes it is built of.
 */

/** The hull's half length (units, 150 m), its half beam (25 m) and half height (16 m). */
export const CRUISER_HALF = 3000;
const BEAM = 500;
const HEIGHT = 320;
/** The clamp cradle on the +z flank: where a fighter sits between its arms (units, in the cruiser's frame), 35 m off the flank; the other flank's mirrors it. */
export const CLAMP_AT = new THREE.Vector3(200, 0, BEAM + 700);
/** The arms' spread along the hull (units, 80 m apart: a fighter of 31 m across fits between them with room) and how far they reach out (units, 70 m). */
const ARM_SPREAD = 800;
const ARM_REACH = 1400;
/** The Navy's steel blue, the Ministry's gold neon (its sign, Quill's color), the clamps' azure (the HUD's: a lane to fly into). */
const STEEL = 0x5a6c84;
const NEON = '#ffd34d';
const AZURE = new THREE.Color(0, 0.38, 1).multiplyScalar(2.4);
/** The plates' seed (see armorSurface). */
const PLATES = 81001;

let built: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/** The cruiser's model and its boxes, built at its first use (a drill takes the model and poses it). */
export function cruiser(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const root = new THREE.Group();
  const { paint, gold } = brandFinish(PLATES);
  const steel = paint(STEEL);
  const glow = (color: THREE.Color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const plated = (geometry: THREE.BufferGeometry, w: number, h: number) => tiledUv(geometry.toNonIndexed(), w, h, ARMOR_TILE);
  const gilded = (geometry: THREE.BufferGeometry, w: number, h: number) => tiledUv(geometry.toNonIndexed(), w, h, GOLD_TILE);

  // the hull, a spine along its back and a keel under it; the bow a four-sided wedge drawn to a point at -x
  root.add(
    new THREE.Mesh(
      mergeGeometries([
        plated(new THREE.BoxGeometry(CRUISER_HALF * 2, HEIGHT * 2, BEAM * 2), CRUISER_HALF * 2, HEIGHT * 2),
        plated(new THREE.BoxGeometry(CRUISER_HALF * 1.6, 80, BEAM * 0.8).translate(200, HEIGHT + 40, 0), CRUISER_HALF * 1.6, BEAM),
        plated(new THREE.BoxGeometry(CRUISER_HALF * 1.4, 70, BEAM * 0.6).translate(400, -HEIGHT - 35, 0), CRUISER_HALF * 1.4, BEAM),
        plated(rotateX(rotateZ(new THREE.ConeGeometry(1, 1600, 4, 1), Math.PI / 2), Math.PI / 4).scale(1, HEIGHT * 1.41, BEAM * 1.41).translate(-CRUISER_HALF - 800, 0, 0), 1600, BEAM * 2),
      ]),
      steel,
    ),
  );
  // the bridge tower aft, its windows warm along the front
  root.add(new THREE.Mesh(plated(new THREE.BoxGeometry(700, 400, 300).translate(1500, HEIGHT + 200, 0), 700, 400), steel));
  root.add(new THREE.Mesh(new THREE.BoxGeometry(6, 40, 260).translate(1146, HEIGHT + 300, 0), glow(new THREE.Color(1, 0.85, 0.6).multiplyScalar(2))));
  // the Ministry's gold: a band the length of each flank, a ring round the bow's root, the bells
  const trim: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) trim.push(gilded(new THREE.BoxGeometry(CRUISER_HALF * 2, 24, 8).translate(0, HEIGHT * 0.55, side * (BEAM + 4)), CRUISER_HALF * 2, 24));
  trim.push(gilded(new THREE.BoxGeometry(40, HEIGHT * 2 + 20, BEAM * 2 + 20).translate(-CRUISER_HALF, 0, 0), BEAM * 2, HEIGHT * 2));
  for (const [y, z] of [[0, 0], [-150, -260], [-150, 260]]) trim.push(gilded(rotateZ(new THREE.CylinderGeometry(110, 170, 300, 18, 1, true), Math.PI / 2).translate(CRUISER_HALF + 150, y, z), Math.PI * 280, 300));
  root.add(new THREE.Mesh(mergeGeometries(trim), gold));
  // the bells' throats, glowing low: the drive idles while the cruiser holds station
  for (const [y, z] of [[0, 0], [-150, -260], [-150, 260]]) root.add(new THREE.Mesh(rotateY(new THREE.CircleGeometry(150, 18), Math.PI / 2).translate(CRUISER_HALF + 290, y, z), glow(new THREE.Color(1, 0.55, 0.25).multiplyScalar(1.4))));

  // the clamp cradles, one on each flank: a padded back plate on the hull, two arms reaching out,
  // their jaws at the tips, the azure lights along the arms' inner faces
  const arms: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    arms.push(plated(new THREE.BoxGeometry(ARM_SPREAD * 2 + 200, HEIGHT * 1.2, 60).translate(CLAMP_AT.x, 0, side * (BEAM + 30)), ARM_SPREAD * 2, HEIGHT));
    for (const along of [-1, 1]) {
      const x = CLAMP_AT.x + along * ARM_SPREAD;
      arms.push(plated(new THREE.BoxGeometry(120, 160, ARM_REACH).translate(x, 0, side * (BEAM + ARM_REACH / 2)), ARM_REACH, 160));
      arms.push(plated(new THREE.BoxGeometry(200, 220, 100).translate(x - along * 40, 0, side * (BEAM + ARM_REACH)), 200, 220));
      lights.push(new THREE.BoxGeometry(4, 10, ARM_REACH - 120).translate(x - along * 62, 50, side * (BEAM + ARM_REACH / 2)));
      lights.push(new THREE.BoxGeometry(4, 10, ARM_REACH - 120).translate(x - along * 62, -50, side * (BEAM + ARM_REACH / 2)));
    }
  }
  root.add(new THREE.Mesh(mergeGeometries(arms), steel));
  root.add(new THREE.Mesh(mergeGeometries(lights), glow(AZURE)));

  // its name in the Ministry's gold neon on both flanks, forward of the cradles
  const sign = new THREE.MeshBasicMaterial({ map: signTexture('MINISTRY OF WAR · CLEMENCY', NEON), transparent: true, toneMapped: false });
  // the sign reads from outside: its face turned out of the flank, the right way round on each side
  for (const side of [-1, 1]) root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(2200, 220), side > 0 ? 0 : Math.PI).translate(-1500, 40, side * (BEAM + 2)), sign));

  // what collides: the hull and its bow, the tower, the cradles' back plates and arms, the bells
  const boxes: HullBox[] = [];
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => boxes.push({ center: new THREE.Vector3(x, y, z), half: new THREE.Vector3(hx, hy, hz), turn: new THREE.Quaternion() });
  box(0, 0, 0, CRUISER_HALF, HEIGHT + 60, BEAM);
  box(-CRUISER_HALF - 500, 0, 0, 500, HEIGHT * 0.6, BEAM * 0.6);
  box(1500, HEIGHT + 200, 0, 350, 200, 150);
  box(CRUISER_HALF + 150, -60, 0, 150, 300, 450);
  for (const side of [-1, 1]) {
    box(CLAMP_AT.x, 0, side * (BEAM + 30), ARM_SPREAD + 100, HEIGHT * 0.6, 30);
    for (const along of [-1, 1]) box(CLAMP_AT.x + along * ARM_SPREAD, 0, side * (BEAM + ARM_REACH / 2), 100, 110, ARM_REACH / 2 + 50);
  }
  built = { root, boxes };
  return built;
}
