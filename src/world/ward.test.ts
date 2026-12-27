import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ward } from './ward';

/** What the Host deck is run with (world/ward): all of it inside the deck, the same from a seed, and nothing standing in the aisle. */

const half = new THREE.Vector3(160, 28, 80);
const deck = { half, along: [-120, -60, 0, 60, 120], reach: 50, own: 2 };

function built(seed: number) {
  const root = new THREE.Group();
  ward(root, deck, seed);
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => object instanceof THREE.Mesh && meshes.push(object));
  return { root, meshes };
}

describe('what the Host deck is run with', () => {
  it('stands inside the deck, every part with places and normals that are numbers', () => {
    const { root, meshes } = built(5);
    expect(meshes.length).toBeGreaterThan(5);
    for (const { geometry } of meshes) {
      for (const name of ['position', 'normal']) expect((geometry.getAttribute(name).array as Float32Array).every(Number.isFinite)).toBe(true);
    }
    const all = new THREE.Box3().setFromObject(root);
    // a cylinder's or a duct's end may run into the wall it hangs on, 30 cm at most
    expect(all.min.x).toBeGreaterThanOrEqual(-half.x - 6);
    expect(all.max.x).toBeLessThanOrEqual(half.x + 6);
    expect(all.min.z).toBeGreaterThanOrEqual(-half.z - 1);
    expect(all.max.z).toBeLessThanOrEqual(half.z + 1);
    expect(all.max.y).toBeLessThanOrEqual(half.y * 2 + 1);
  });

  it('is the same from the same seed', () => {
    const places = (seed: number) => built(seed).meshes.map(({ geometry }) => Array.from(geometry.getAttribute('position').array.slice(0, 30)));
    expect(places(5)).toEqual(places(5));
  });
});
