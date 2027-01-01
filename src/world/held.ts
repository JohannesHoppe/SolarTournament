import * as THREE from 'three';
import type { HeldThing } from '../view/habits';
import { atan2, sin } from '../detmath';
import { formScreenTexture } from '../view/paper';
import { cans, Clutter, glasses, mugs, pouredGlass } from './clutter';
import { rotateX } from '../detthree';
import { pad, paintedSteel, roomSteel, upholstery } from './fittings';

/**
 * What the people in a scene in person hold in their hands (see view/habits): each thing out of the
 * rooms' clutter at its true size, its foot at the origin, its front towards +z. Looks only.
 */
const BUILDS: Record<HeldThing, (clutter: Clutter) => void> = {
  mug: (clutter) => mugs(clutter, [[0, 0, 0]]),
  can: (clutter) => cans(clutter, [[0, 0, 0, false]]),
  // wiped from the inside, so it is open
  glass: (clutter) => {
    glasses(clutter, [[0, 0, 0, false]], false);
    // a corner of the cloth hanging out over the rim
    clutter.add(upholstery(9320, 0x6d685a), [crumpled(), rotateX(pad(1.15, 2.1, 0.2, 0.09), -0.12).translate(0.25, 1.75, 0.95).toNonIndexed()], 3);
  },
  // the good bottle's, a finger of it (Hedda's evening)
  drink: (clutter) => pouredGlass(clutter, 0, 0, 0),
  // a flat screen of 22 by 30 cm in a clean white frame (the Ministry's), its forms towards whoever carries it
  tablet: (clutter) => {
    // plain and smooth, the one clean thing in most rooms it is carried into
    const frame = new THREE.MeshStandardMaterial({ color: 0x9c9d9a, roughness: 0.38, metalness: 0 });
    clutter.add(frame, [new THREE.BoxGeometry(4.4, 6, 0.24).translate(0, 3, 0)], 3);
    clutter.add(new THREE.MeshBasicMaterial({ map: formScreenTexture(), toneMapped: false, color: 0x8c8c8c }), [new THREE.PlaneGeometry(4, 5.5).applyMatrix4(TURNED).translate(0, 3, -0.14)], 0);
  },
  // a cleaner's cloth, wrung out and folded in the hand
  rag: (clutter) => clutter.add(upholstery(9324, 0x8f9a9c), [crumpled().scale(1.5, 0.75, 0.8).translate(0, -1.6, 0)], 3),
  // a flat file, 25 cm of blade out of a wooden handle
  file: (clutter) => {
    clutter.add(roomSteel(9322, 0x6f7376), [new THREE.BoxGeometry(0.75, 5, 0.18).translate(0, 4.6, 0), new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8).translate(0, 1.9, 0)], 4);
    clutter.add(paintedSteel(9323, 0x7a4a24), [new THREE.CylinderGeometry(0.2, 0.3, 1.9, 12).translate(0, 0.95, 0)], 6);
  },
};
/** A cloth stuffed into a glass, its folds and a corner standing out over the rim. */
function crumpled(): THREE.BufferGeometry {
  const cloth = new THREE.SphereGeometry(1, 18, 12);
  const at = cloth.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const fold = 0.88 + 0.12 * sin(3 * atan2(z, x) + 1.6 * y);
    const wide = y > 0 ? 1.15 : 0.66;
    at.setXYZ(i, x * fold * wide + (y > 0 ? 0.35 * y : 0), 2.3 + y * (y > 0 ? 0.62 * fold : 1.5), z * fold * wide);
  }
  cloth.computeVertexNormals();
  return cloth;
}
/** Half a turn about y: a screen's face towards -z. */
const TURNED = new THREE.Matrix4().makeScale(-1, 1, -1);

export function heldThing(what: HeldThing): THREE.Group {
  const root = new THREE.Group();
  root.name = `held:${what}`;
  const clutter = new Clutter();
  BUILDS[what](clutter);
  clutter.build(root);
  return root;
}
