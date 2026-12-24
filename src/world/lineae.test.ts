import * as THREE from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { iceBlock, SLAB_BAND } from './lineae';
import { BRIDGE_BLOCKS } from './crack';
import { stubCanvas } from '../test/canvas';

/**
 * The Crack's jammed blocks of ice (world/lineae, iceBlock) are seen where they collide: the drawn ice
 * never lies more than SLAB_BAND outside its collider box or inside it anywhere,
 * so a ship strikes ice about where it sees it.
 */

// stubbed before the slab is built while the tests are collected
stubCanvas();
afterAll(() => vi.unstubAllGlobals());

describe.each(BRIDGE_BLOCKS.map((half, kind) => ({ half, kind })))('the block $kind of the ice across the Crack', ({ half, kind }) => {
  const slab = iceBlock(half, kind);
  slab.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  slab.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData.collider) meshes.push(o);
  });

  it('draws nothing farther than SLAB_BAND outside its collider box', () => {
    expect(meshes.length).toBeGreaterThan(0);
    const box = new THREE.Box3();
    for (const mesh of meshes) box.expandByObject(mesh);
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(box.max[axis]).toBeLessThanOrEqual(half[axis] + SLAB_BAND + 0.01);
      expect(box.min[axis]).toBeGreaterThanOrEqual(-half[axis] - SLAB_BAND - 0.01);
    }
  });

  it('lies within SLAB_BAND of every face of its box, wherever a ray from outside meets it', () => {
    // rays straight in on a grid over each face, from just outside it, a little in from its edges
    const [columns, rows, outside] = [40, 12, SLAB_BAND + 20];
    const faces = [
      { axis: 'y', a: 'x', b: 'z' },
      { axis: 'z', a: 'x', b: 'y' },
      { axis: 'x', a: 'z', b: 'y' },
    ] as const;
    // each triangle held only against the rays that pass its bounds: every ray against every triangle takes a minute
    const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
    const ray = new THREE.Ray();
    const met = new THREE.Vector3();
    for (const { axis, a, b } of faces) {
      for (const sign of [1, -1]) {
        const depth = new Float64Array(columns * rows).fill(Infinity);
        ray.direction.set(0, 0, 0);
        ray.direction[axis] = -sign;
        for (const mesh of meshes) {
          const at = mesh.geometry.getAttribute('position');
          const index = mesh.geometry.getIndex();
          // what the material does not draw, a ray does not meet either
          const front = (mesh.material as THREE.Material).side === THREE.FrontSide;
          for (let k = 0; k < (index ?? at).count; k += 3) {
            corners.forEach((corner, n) => corner.fromBufferAttribute(at, index ? index.getX(k + n) : k + n).applyMatrix4(mesh.matrixWorld));
            const [p, q, r] = corners;
            const line = (value: number, along: 'x' | 'y' | 'z', lines: number) => ((value + half[along]) / (2 * half[along])) * lines;
            const first = (along: 'x' | 'y' | 'z', lines: number) => Math.max(1, Math.ceil(line(Math.min(p[along], q[along], r[along]), along, lines) - 1e-6));
            const last = (along: 'x' | 'y' | 'z', lines: number) => Math.min(lines - 1, Math.floor(line(Math.max(p[along], q[along], r[along]), along, lines) + 1e-6));
            for (let i = first(a, columns); i <= last(a, columns); i++) {
              for (let j = first(b, rows); j <= last(b, rows); j++) {
                ray.origin[a] = -half[a] + (2 * half[a] * i) / columns;
                ray.origin[b] = -half[b] + (2 * half[b] * j) / rows;
                ray.origin[axis] = sign * (half[axis] + outside);
                if (ray.intersectTriangle(p, q, r, front, met)) depth[i * rows + j] = Math.min(depth[i * rows + j], met.distanceTo(ray.origin) - outside);
              }
            }
          }
        }
        for (let i = 1; i < columns; i++) {
          // along the box's edges two faces are broken back at once
          for (let j = 1; j < rows; j++) if (Math.min(i / columns, 1 - i / columns) * 2 * half[a] > 2 * SLAB_BAND && Math.min(j / rows, 1 - j / rows) * 2 * half[b] > 2 * SLAB_BAND) expect(depth[i * rows + j], `${axis}${sign > 0 ? '+' : '-'} ray ${i}/${j}`).toBeLessThanOrEqual(SLAB_BAND + 0.5);
        }
      }
    }
  });
});
