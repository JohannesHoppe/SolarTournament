import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../test/canvas';
import { DOMES, OCCATOR_BOXES, occatorPlacements } from './ceres';
import { StrayLOD } from './groundlod';
import { occatorGround } from './occator';

describe('Occator’s ground', () => {
  const [terrace, ...rest] = occatorPlacements(0);
  let ground: THREE.Group;
  const meshes: THREE.Mesh[] = [];
  beforeAll(() => {
    stubCanvas();
    ground = occatorGround(OCCATOR_BOXES[0]);
    ground.position.copy(terrace.position);
    ground.updateMatrixWorld(true);
    ground.traverse((object) => object instanceof THREE.Mesh && meshes.push(object));
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('draws the town’s domes in a few draws, each standing round the box a ship meets', () => {
    // each district's shells by paint, galleries, windows, lamps and beacons
    expect(meshes.length).toBeLessThan(80);
    const domes = rest.slice(-DOMES.length);
    const p = new THREE.Vector3();
    const near = domes.map(() => 0);
    for (const mesh of meshes) {
      if (mesh.userData.collider) continue;
      const at = mesh.geometry.getAttribute('position');
      for (let k = 0; k < at.count; k += 7) {
        p.fromBufferAttribute(at as THREE.BufferAttribute, k).applyMatrix4(mesh.matrixWorld);
        domes.forEach(({ position }, d) => {
          const { radius } = DOMES[d];
          const [x, y, z] = [p.x - position.x, p.y - (position.y - radius * 0.275), p.z - position.z];
          // on the half sphere, over its foot
          if (y > radius * 0.3 && Math.abs(Math.sqrt(x * x + y * y + z * z) - radius) < 1) near[d]++;
        });
      }
    }
    for (const count of near) expect(count).toBeGreaterThan(20);
  });

  it('draws the dust and light round the domes in ever fewer faces the farther they lie', () => {
    const feet = ground.children.filter((child): child is StrayLOD => child instanceof StrayLOD);
    expect(feet.length).toBeGreaterThan(3);
    for (const lod of feet) {
      const faces = lod.levels.map(({ object }) => object.children.reduce((sum, mesh) => sum + (mesh as THREE.Mesh).geometry.getIndex()!.count / 3, 0));
      expect(faces[2]).toBeLessThan(faces[1]);
      expect(faces[1]).toBeLessThan(faces[0]);
      expect(lod.errors).toHaveLength(3);
      expect(lod.errors[2]).toBeGreaterThanOrEqual(lod.errors[1]);
      expect(lod.box.isEmpty()).toBe(false);
    }
  });
});
