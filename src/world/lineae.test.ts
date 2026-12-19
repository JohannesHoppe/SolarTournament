import * as THREE from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { iceSlab, SLAB_BAND } from './lineae';
import { BRIDGE_HALF } from './crack';
import { stubCanvas } from '../test/canvas';

/**
 * The Crack's slabs of ice (world/lineae, iceSlab) are seen where they collide: the drawn ice
 * never stands out of its collider box, and never lies more than SLAB_BAND inside it anywhere,
 * so a ship never strikes ice it cannot see.
 */

// stubbed before the slab is built while the tests are collected
stubCanvas();
afterAll(() => vi.unstubAllGlobals());

describe('the slab of ice across the Crack', () => {
  const half = BRIDGE_HALF;
  const slab = iceSlab(half);
  slab.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  slab.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData.collider) meshes.push(o);
  });

  it('draws nothing outside its collider box', () => {
    expect(meshes.length).toBeGreaterThan(0);
    const box = new THREE.Box3();
    for (const mesh of meshes) box.expandByObject(mesh);
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(box.max[axis]).toBeLessThanOrEqual(half[axis] + 0.01);
      expect(box.min[axis]).toBeGreaterThanOrEqual(-half[axis] - 0.01);
    }
  });

  it('lies within SLAB_BAND of every face of its box, wherever a ray from outside meets it', () => {
    const ray = new THREE.Raycaster();
    const start = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const deepest: number[] = [];
    // rays straight in on a grid over each face, from just outside it, a little in from its edges
    const faces = [
      { axis: 'y', a: 'x', b: 'z' },
      { axis: 'z', a: 'x', b: 'y' },
      { axis: 'x', a: 'z', b: 'y' },
    ] as const;
    for (const { axis, a, b } of faces) {
      for (const sign of [1, -1]) {
        let worst = 0;
        for (let i = 1; i < 40; i++) {
          for (let j = 1; j < 12; j++) {
            start.set(0, 0, 0);
            start[a] = -half[a] + (2 * half[a] * i) / 40;
            start[b] = -half[b] + (2 * half[b] * j) / 12;
            start[axis] = sign * (half[axis] + 10);
            direction.set(0, 0, 0);
            direction[axis] = -sign;
            ray.set(start, direction);
            const hit = ray.intersectObjects(meshes, false)[0];
            expect(hit, `${axis}${sign > 0 ? '+' : '-'} ${start.toArray().map(Math.round)}`).toBeDefined();
            worst = Math.max(worst, hit.distance - 10);
          }
        }
        deepest.push(worst);
      }
    }
    for (const depth of deepest) expect(depth).toBeLessThanOrEqual(SLAB_BAND + 0.5);
  });
});
