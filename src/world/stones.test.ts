import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hypot } from '../detmath';
import { gridFrom, gridHeight } from './groundlod';
import { groundStones, setStones } from './stones';

const half = { x: 30000, z: 30000 };
const grid = gridFrom(half, (x, z) => x * 0.05 + z * 0.02);
const grey = (_x: number, _z: number, color: THREE.Color) => color.setScalar(0.4);

/** The stones among a chunk's meshes, without the sheet of their shadows. */
const solid = (level: THREE.Object3D) => (level.children as THREE.InstancedMesh[]).filter((mesh) => !(mesh.material as THREE.Material).transparent);

/** Every stone of a ground: its middle and its largest half extent. */
function each(group: THREE.Group): { at: THREE.Vector3; size: number }[] {
  const out: { at: THREE.Vector3; size: number }[] = [];
  const matrix = new THREE.Matrix4();
  for (const lod of group.children) {
    for (const mesh of solid(lod.children[0])) {
      for (let k = 0; k < mesh.count; k++) {
        mesh.getMatrixAt(k, matrix);
        out.push({ at: new THREE.Vector3().setFromMatrixPosition(matrix).add(lod.position), size: matrix.getMaxScaleOnAxis() });
      }
    }
  }
  return out;
}

describe('the stones on a ground', () => {
  const site = { x: 4000, z: -3000, size: 5000 };
  const stones = each(groundStones(grid, 7, grey, [site]));

  it('lie on the ground as it is drawn, half sunk, inside it', () => {
    expect(stones.length).toBeGreaterThan(5000);
    for (const { at, size } of stones) {
      expect(Math.abs(at.y - gridHeight(grid, at.x, at.z))).toBeLessThan(size * 0.3);
      expect(Math.max(Math.abs(at.x), Math.abs(at.z))).toBeLessThanOrEqual(30000);
    }
  });
  it('are smaller than anything a ship collides with (4 m from the middle), and none lies in a cleared site', () => {
    expect(Math.max(...stones.map(({ size }) => size))).toBeLessThanOrEqual(80);
    expect(stones.filter(({ at }) => hypot(at.x - site.x, at.z - site.z) < site.size - 1)).toEqual([]);
  });
  it('show from afar the very stones that lie there near, coarser, and none beyond their reach', () => {
    for (const lod of groundStones(grid, 7, grey, [site]).children as THREE.LOD[]) {
      const [near, far, none] = lod.levels.map((level) => solid(level.object));
      expect(far.map((mesh) => [mesh.count, mesh.instanceMatrix])).toEqual(near.map((mesh) => [mesh.count, mesh.instanceMatrix]));
      far.forEach((mesh, k) => expect(mesh.geometry.getAttribute('position').count).toBeLessThan(near[k].geometry.getAttribute('position').count));
      expect(none).toEqual([]);
      // near, each lays a shadow on its ground
      const laid = lod.levels[0].object.children.at(-1) as THREE.InstancedMesh;
      expect(laid.count).toBe(near.reduce((sum, mesh) => sum + mesh.count, 0));
    }
  });
  it('lie alike from the same seed, and go with the picture’s quality', () => {
    const group = groundStones(grid, 7, grey, [site]);
    expect(each(group)).toEqual(stones);
    const material = (group.children[0].children[0].children[0] as THREE.InstancedMesh).material as THREE.Material;
    setStones(false);
    expect([material.visible, group.visible, group.clone().visible]).toEqual([false, false, false]);
    setStones(true);
    expect([material.visible, group.visible, group.clone().visible]).toEqual([true, true, true]);
  });
});
