import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { laid, lampshade, tube } from './fittings';
import { stainless } from './clinic';
import { sheetSteel } from './cladding';

/**
 * What a room's light comes out of, for every lamp (world/lamps) no set builds a body for itself:
 *
 * - `cage`: a workshop's lamp on the ceiling, a dome of glass behind a wire guard;
 * - `spot`: a can in a yoke on the ceiling, turned to what it lights, a lens in its mouth;
 * - `trim`: a downlight of the rich and the Ministry, a polished ring flush with the ceiling;
 * - `stand`: a work lamp under its shade on a pole from the floor.
 *
 * Whoever looks up finds the lamp, alight in the color it throws.
 */
export interface Housing {
  look: 'cage' | 'spot' | 'trim' | 'stand';
  /** How far over the bulb the ceiling is, or for a `stand` how far under it the floor (units). */
  off: number;
  /** The ring's metal where the room's own is no steel: brass in a golden room. */
  tint?: number;
}

const DOWN = new THREE.Vector3(0, -1, 0);
/** How bright a lamp's glass is, in shares of its color: over white, so it blooms a little. */
const ALIGHT = 1.7;

/** A lamp's body and its glass at `at`, turned to `aim`, alight in `color`. */
export function luminaire({ look, off, tint }: Housing, at: THREE.Vector3, aim: THREE.Vector3, color: number): THREE.Group {
  const root = new THREE.Group();
  const metal = tint !== undefined ? sheetSteel(1, tint) : look === 'trim' ? stainless(4) : sheetSteel(1, 0x4c4f48);
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(ALIGHT), toneMapped: false });
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const add = (parent: THREE.Object3D, body: THREE.BufferGeometry[], glass: THREE.BufferGeometry) => parent.add(laid(body, metal, 12), new THREE.Mesh(glass, lit));
  // a dome of glass hanging half out of what holds it, seen from the side too
  const dome = (radius: number, deep: number) => new THREE.SphereGeometry(radius, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, deep / radius, 1);
  if (look === 'cage') {
    const ring = (radius: number, y: number) => new THREE.CylinderGeometry(radius, radius, 0.16, 24, 1, true).translate(0, y, 0);
    const bars = Array.from({ length: 6 }, (_, k) => {
      const turn = new THREE.Matrix4().set(...bearing(k / 6), 0, 0, 0, 1);
      return [tube(v(2.3, 0, 0), v(2.1, -1.5, 0), 0.09, 5), tube(v(2.1, -1.5, 0), v(0, -2.3, 0), 0.09, 5)].map((bar) => bar.applyMatrix4(turn));
    }).flat();
    const stem = off > 1.6 ? [tube(v(0, 1, 0), v(0, off, 0), 0.5)] : [];
    add(root, [new THREE.CylinderGeometry(2.5, 2.7, 1.2, 24).translate(0, 0.6, 0), ring(2.3, -0.5), ring(2.15, -1.4), ...bars, ...stem], dome(1.9, 1.8));
  } else if (look === 'trim') {
    add(root, [new THREE.CylinderGeometry(2.9, 2.9, Math.max(0.4, off), 32).translate(0, off / 2, 0), new THREE.TorusGeometry(2.7, 0.35, 10, 40).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1))], dome(2.4, 0.7));
  } else {
    const head = new THREE.Group();
    head.quaternion.setFromUnitVectors(DOWN, aim.clone().sub(at).normalize());
    if (look === 'spot') {
      add(head, [new THREE.CylinderGeometry(1.5, 1.7, 3.6, 20, 1, true).translate(0, 1.4, 0), new THREE.CylinderGeometry(1.62, 1.44, 3.5, 20, 1, true).scale(-1, 1, 1).translate(0, 1.4, 0), new THREE.TorusGeometry(1.66, 0.09, 6, 28).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1)).translate(0, -0.4, 0), new THREE.CylinderGeometry(1.5, 1.5, 0.3, 20).translate(0, 3.2, 0)], dome(1.42, 0.5).translate(0, 1, 0));
      // the yoke: a pin on either side of the can, an arm up from each, a bar across them under the ceiling's plate
      const pin = v(0, 1.4, 0).applyQuaternion(head.quaternion);
      const across = v(aim.z - at.z, 0, at.x - aim.x);
      if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
      across.setLength(2.1);
      const bar = Math.max(pin.y + 1, Math.min(off - 0.5, pin.y + 3));
      const arms = [-1, 1].map((s) => pin.clone().addScaledVector(across, s));
      const tops = arms.map((arm) => arm.clone().setY(bar));
      root.add(laid([...arms.flatMap((arm, k) => [tube(arm, tops[k], 0.28), tube(pin.clone().lerp(arm, 0.7), arm.clone().lerp(pin, -0.25), 0.45)]), tube(tops[0], tops[1], 0.28), tube(v(pin.x, bar, pin.z), v(pin.x, Math.max(bar + 0.1, off), pin.z), 0.35), new THREE.CylinderGeometry(1.5, 1.5, 0.4, 20).translate(pin.x, off - 0.2, pin.z)], metal, 12));
    } else {
      head.add(lampshade(2.4, 3, color).translateY(0.7), new THREE.Mesh(new THREE.SphereGeometry(0.7, 14, 10), lit));
      // the shade held at its back by a joint, the pole standing behind it, never across its light
      const joint = v(0, 3.6, 0).applyQuaternion(head.quaternion);
      const pole = joint.clone().multiplyScalar(1.5);
      root.add(laid([tube(joint, pole, 0.45), new THREE.SphereGeometry(0.8, 14, 10).translate(joint.x, joint.y, joint.z).toNonIndexed(), tube(v(pole.x, pole.y + 0.6, pole.z), v(pole.x, -off, pole.z), 0.4), new THREE.CylinderGeometry(3.4, 3.8, 0.6, 20).translate(pole.x, 0.3 - off, pole.z)], metal, 12));
    }
    root.add(head);
  }
  root.position.copy(at);
  return root;
}

/** A turn about y by `share` of a full one, as the first three rows of a matrix. */
function bearing(share: number): [number, number, number, number, number, number, number, number, number, number, number, number] {
  const a = share * Math.PI * 2;
  const [c, s] = [cos(a), sin(a)];
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
}
