import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sin } from '../detmath';
import { rotateX, rotateZ, setRotation } from '../detthree';
import { box, FURNITURE_TILE, laid, paintedSteel, sagging, tube, tubeRun } from './fittings';

/**
 * The lamp of the yard's rooms (Rask's office, the couch cellar under it): a workshop's trough of
 * two fluorescent tubes on two cords, one tube long dead, the other a cold, greenish white, never
 * quite at rest in the draft. Looks only.
 */

/** The tube's light. */
export const TUBE_LIGHT = 0xdcecd4;
/** Where a lamp hangs: its cords' tops (units, the room's frame), how far down the trough hangs and how long it is, the seed of its wear. */
export interface Hung {
  hooks: THREE.Vector3;
  cord: number;
  trough: number;
  seed: number;
}

/** How the lamp swings (rad): never far, and never at rest, since the air in a station never is: where the ventilation stops, whoever breathes there suffocates in their own breath. */
const SWING = 0.045;
/** A pendulum of the cords' length at Psyche's 0.013 g takes some 14 s to and fro (rad/s); the trough turns about its middle a little faster, and the stiff supply cable shivers in the draft. */
const SWING_RATE = 0.46;
const TWIST_RATE = 0.71;
const SHIVER_RATE = 2.9;
/** The tube blinks as an old one does: twice in quick succession, every so often (s). */
const BLINK_EVERY = 17;
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The lamp's swing `t` seconds on: how far it leans out of its hang along x and along z, and how far it is turned (rad). */
export function lampSway(t: number): { lean: number; along: number; turn: number } {
  return {
    lean: SWING * (sin(t * SWING_RATE) + 0.35 * sin(t * SWING_RATE * 1.63 + 1) + 0.08 * sin(t * SHIVER_RATE)),
    along: 0.3 * SWING * sin(t * SWING_RATE * 1.21 + 2),
    turn: 0.9 * SWING * sin(t * TWIST_RATE + 0.6),
  };
}

/** The lamp hung on its two cords, one a hand shorter where it was knotted, with its light `spot`, which swings along with it (`root.userData.animate`, see view/stage). */
export function tubeLamp(spot: THREE.SpotLight, root: THREE.Group, { hooks, cord, trough: long, seed }: Hung): THREE.Group {
  const lamp = new THREE.Group();
  lamp.position.copy(hooks);
  const steel = (parts: THREE.BufferGeometry[], color: number) => lamp.add(laid(parts, paintedSteel(seed + color, color), FURNITURE_TILE));
  // the trough, its sides folded out under the tubes, hanging a little crooked with its tubes
  const hung = new THREE.Group();
  hung.position.y = -cord;
  setRotation(hung, 0.035, 0, 0);
  const trough = [box(3.4, 1.4, long, 0, 0.7, 0), ...[-1, 1].map((s) => rotateZ(box(2.6, 0.2, long, 0, 0, 0), -s * 0.45).translate(s * 2.7, -0.4, 0)), ...[-1, 1].map((s) => box(4, 1.5, 0.5, 0, -0.7, s * (long / 2 - 0.25)))];
  // in dark enamel, so against a ceiling lit by its own tubes one sees what the cords hold
  hung.add(laid(trough, paintedSteel(seed, 0x2c332f), FURNITURE_TILE));
  const glass = (x: number) => rotateX(new THREE.CylinderGeometry(0.62, 0.62, long - 1.4, 14, 1, true), Math.PI / 2).translate(x, -0.9, 0);
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1.08, 0.94).multiplyScalar(1.7), toneMapped: false });
  hung.add(new THREE.Mesh(glass(-1), lit), new THREE.Mesh(glass(1), new THREE.MeshStandardMaterial({ color: 0x77776e, roughness: 0.35 })));
  // the ends of both tubes blackened by their years
  hung.add(new THREE.Mesh(mergeGeometries([-1, 1].flatMap((x) => [-1, 1].map((s) => rotateX(new THREE.CylinderGeometry(0.65, 0.65, 1.5, 14, 1, true), Math.PI / 2).translate(x, -0.9, s * (long / 2 - 1.4))))), new THREE.MeshStandardMaterial({ color: 0x1c1a17, roughness: 0.6 })));
  lamp.add(hung);
  // the cords, the knot in one of them, and the supply cable sagging from the ceiling to the trough
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const end = long / 2 - 3;
  steel([
    tube(v(0, 0, -end), v(0, -cord + 1.2, -end), 0.2, 6),
    tube(v(0, 0, end), v(0, -cord + 0.7, end), 0.2, 6),
    new THREE.SphereGeometry(0.5, 8, 6).translate(0, -cord * 0.45, -end).toNonIndexed(),
    ...tubeRun(sagging(v(0.4, 0, 1), v(0.4, -cord + 1.3, 5), 1.6), 0.2),
    // the roses they come out of the ceiling by
    ...[v(0, 0, -end), v(0, 0, end), v(0.4, 0, 1)].map(({ x, y, z }) => new THREE.CylinderGeometry(0.7, 1, 0.8, 18).translate(x, y - 0.4, z).toNonIndexed()),
  ], 0x3a3833);
  for (const part of [spot, spot.target]) lamp.add(part.translateX(-hooks.x).translateY(-hooks.y).translateZ(-hooks.z));
  // no contact shadow is baked of what swings
  lamp.userData.moving = true;
  const full = spot.intensity;
  let t = 0;
  root.userData.animate = (dt: number) => {
    if (still) return;
    t += dt;
    const { lean, along, turn } = lampSway(t);
    setRotation(lamp, along, turn, lean);
    const beat = t % BLINK_EVERY;
    const dark = (beat > 0.4 && beat < 0.46) || (beat > 0.58 && beat < 0.7);
    spot.intensity = dark ? full * 0.25 : full;
    lit.color.setRGB(1, 1.08, 0.94).multiplyScalar(dark ? 0.5 : 1.7);
  };
  return lamp;
}

