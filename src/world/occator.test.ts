import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../test/canvas';
import { DOMES, OCCATOR_BOXES, occatorPlacements } from './ceres';
import { occatorGround } from './occator';

describe('Occator’s ground', () => {
  const [terrain, ...rest] = occatorPlacements(0);
  let ground: THREE.Group;
  const meshes: THREE.Mesh[] = [];
  beforeAll(() => {
    stubCanvas();
    ground = occatorGround(OCCATOR_BOXES[0]);
    ground.position.copy(terrain.position);
    ground.updateMatrixWorld(true);
    ground.traverse((object) => object instanceof THREE.Mesh && meshes.push(object));
  }, 120_000);
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('draws each dome round the box a ship meets', () => {
    const domes = rest.slice(0, DOMES.length);
    const p = new THREE.Vector3();
    const near = domes.map(() => 0);
    for (const mesh of meshes) {
      if (mesh.userData.collider || mesh instanceof THREE.InstancedMesh) continue;
      const at = mesh.geometry.getAttribute('position');
      if (!at || at.count > 200_000) continue;
      for (let k = 0; k < at.count; k += 7) {
        p.fromBufferAttribute(at as THREE.BufferAttribute, k).applyMatrix4(mesh.matrixWorld);
        domes.forEach(({ position }, d) => {
          const { radius } = DOMES[d];
          const [x, y, z] = [p.x - position.x, p.y - (position.y - radius * 0.575), p.z - position.z];
          if (y > radius * 0.35 && Math.abs(Math.sqrt(x * x + y * y + z * z) - radius) < 1) near[d]++;
        });
      }
    }
    for (const count of near) expect(count).toBeGreaterThan(20);
  });

  it('has no corner that is not a number', () => {
    for (const { geometry } of meshes) {
      const at = geometry.getAttribute('position');
      if (!at) continue;
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.min.x + geometry.boundingBox!.max.y, geometry.type).not.toBeNaN();
    }
  });
});
