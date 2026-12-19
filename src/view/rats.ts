import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import { pixelTexture } from './textures';

/**
 * A dead rat at its true size (README, "Rats"): a brown rat's body some 22 cm long, its head and
 * snout, round ears, four thin legs stiff in the air and its bare tail as long as its body
 * (units, 20 a meter); in grey-brown fur drawn in code (strands over a mottled undercoat, the
 * belly paler), the ears, feet and tail bare and pink-grey. Low poly: it is seen from a cockpit
 * at best a few metres off, a handful of pixels.
 */
const S = 20;

/** The rat lying as it died, on its back, legs up, the tail trailing (its snout towards +x). */
export function ratGeometry(): THREE.BufferGeometry {
  const fur = (geometry: THREE.BufferGeometry) => geometry.toNonIndexed();
  const bare = (geometry: THREE.BufferGeometry) => {
    const flat = geometry.toNonIndexed();
    // bare skin reads the fur's palest corner (see furTexture): u, v near 1
    const uv = flat.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.92 + uv.getX(i) * 0.06, 0.92 + uv.getY(i) * 0.06);
    return flat;
  };
  const parts = [
    fur(new THREE.SphereGeometry(0.05 * S, 10, 8).scale(2.2, 0.9, 1)),
    fur(new THREE.SphereGeometry(0.03 * S, 8, 6).scale(1.6, 1, 1).translate(0.13 * S, 0.01 * S, 0)),
    bare(new THREE.SphereGeometry(0.012 * S, 6, 4).scale(0.4, 1, 1).translate(0.13 * S, 0.04 * S, 0.02 * S)),
    bare(new THREE.SphereGeometry(0.012 * S, 6, 4).scale(0.4, 1, 1).translate(0.13 * S, 0.04 * S, -0.02 * S)),
    bare(new THREE.CylinderGeometry(0.004 * S, 0.002 * S, 0.2 * S, 5).rotateZ(Math.PI / 2 - 0.2).translate(-0.2 * S, -0.02 * S, 0)),
  ];
  for (const [x, z] of [[0.06, 0.03], [0.06, -0.03], [-0.06, 0.03], [-0.06, -0.03]]) parts.push(bare(new THREE.CylinderGeometry(0.004 * S, 0.003 * S, 0.05 * S, 4).translate(x * S, 0.06 * S, z * S)));
  return mergeGeometries(parts);
}

let looks: THREE.MeshStandardMaterial | null = null;
/** The fur: grey-brown strands over a mottled undercoat, paler towards the belly; its last corner bare skin. */
export function ratMaterial(): THREE.MeshStandardMaterial {
  if (looks) return looks;
  const map =
    typeof document === 'undefined'
      ? null
      : (() => {
          const r = new Randomizer(4441);
          const strands = Array.from({ length: 64 * 64 }, () => r.range(-0.12, 0.12));
          return pixelTexture(64, (x, y, rgb) => {
            if (x > 58 && y < 5) {
              rgb[0] = 0.62;
              rgb[1] = rgb[2] = 0.5;
              return;
            }
            // the belly (towards v's top) paler, each strand a little lighter or darker than its neighbours along it
            const belly = y / 64;
            const strand = strands[(y >> 2) * 64 + x];
            const base = 0.36 + 0.14 * belly + strand;
            rgb[0] = base * 1.05;
            rgb[1] = base * 0.9;
            rgb[2] = base * 0.78;
          });
        })();
  return (looks = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x5a4d42, roughness: 0.95, metalness: 0 }));
}

/** `count` dead rats as one draw call, each where `place` puts it (its index, into a matrix). */
export function deadRats(count: number, place: (index: number, matrix: THREE.Matrix4) => void): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(ratGeometry(), ratMaterial(), count);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    place(i, matrix);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
