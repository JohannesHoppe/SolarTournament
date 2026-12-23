import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { barge } from './barge';
import { cruiser } from './cruiser';
import { throwsShadows } from './shadows';

const casting = (root: THREE.Object3D) => {
  let count = 0;
  root.traverse((part) => (count += part instanceof THREE.Mesh && part.castShadow ? 1 : 0));
  return count;
};

describe('what throws a shadow', () => {
  it('is every solid part, however deep it hangs, but no glass and nothing that says it throws none', () => {
    const solid = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const glass = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true }));
    const pool = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    pool.userData.shadowless = true;
    throwsShadows(new THREE.Group().add(new THREE.Group().add(solid), glass, pool));
    expect([solid.castShadow, glass.castShadow, pool.castShadow]).toEqual([true, false, false]);
    expect([solid.receiveShadow, glass.receiveShadow, pool.receiveShadow]).toEqual([true, true, true]);
  });

  it('is a hull a job sets out', () => {
    for (const { root } of [barge(), cruiser()]) expect(casting(throwsShadows(root))).toBeGreaterThan(0);
  });
});
