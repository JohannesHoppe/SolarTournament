import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../test/canvas';
import { away, type Stand } from './footing';
import { gridFrom, gridHeight, type StrayLOD } from './groundlod';
import { groundLitter, litterPlan } from './litter';
import { puddleField, puddles } from './puddles';
import { StrewnChunk } from './strewn';

/**
 * The rubbish round the places people live at (world/litter) and what ran out of it
 * (world/puddles): laid alike from a seed, on the ground, clear of walls and off steep slopes,
 * none round the rich; a puddle's film level enough and just over the ground it lies on.
 */
const height = (x: number, z: number) => 0.05 * x + (z > 4000 ? (z - 4000) * 0.8 : 0);
const grid = gridFrom({ x: 12000, z: 12000 }, height, 200);
const house: Stand = { prints: [[0, 0, 900]], lamps: [], x: 500, z: 0, rise: 0, turn: new THREE.Quaternion() };
const site = { x: 0, z: 0, size: 2500, busy: 1, town: true };

describe('the litter', () => {
  beforeAll(() => {
    stubCanvas();
    return () => vi.unstubAllGlobals();
  });

  it('lies alike from a seed, on the ground, clear of the walls, off steep slopes', () => {
    const one = litterPlan(7, [site, { ...site, z: 4500 }], [house], grid);
    expect(litterPlan(7, [site, { ...site, z: 4500 }], [house], grid)).toEqual(one);
    const all = one.pieces.flat();
    expect(all.length).toBeGreaterThan(40);
    const at = new THREE.Vector3();
    for (const { matrix, size } of all) {
      at.setFromMatrixPosition(matrix);
      expect(Math.abs(at.y - gridHeight(grid, at.x, at.z))).toBeLessThan(5);
      expect(at.z).toBeLessThan(4100);
      expect(away(house.prints[0], at.x - house.x, at.z - house.z)).toBeGreaterThan(size / 2);
    }
    expect(one.oil.length).toBeGreaterThan(3);
  });

  it('spares the rich', () => {
    expect(litterPlan(7, [{ ...site, litter: 0 }], [house], grid).pieces.flat()).toEqual([]);
  });

  it('lets a puddle lie on its ground, no corner of it lost', () => {
    const film = puddles([{ x: 1000, z: 300, radius: 150 }], 'oil', height, 4);
    let corners = 0;
    film.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const at = object.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++, corners++) {
        expect(at.getY(i) - height(at.getX(i), at.getZ(i))).toBeGreaterThan(0);
        expect(at.getY(i) - height(at.getX(i), at.getZ(i))).toBeLessThan(20);
      }
    });
    expect(corners).toBeGreaterThan(30);
  });
});

describe('what lies far off', () => {
  const seen = (distance: number) => {
    const camera = new THREE.PerspectiveCamera(60, 2, 1, 1e6);
    camera.position.set(1000, distance, 300);
    camera.lookAt(1000, 0, 300);
    camera.updateMatrixWorld();
    return camera;
  };

  it('is drawn with fewer faces, and a puddle not at all once none of it would show', () => {
    const field = puddleField([{ x: 1000, z: 300, radius: 150 }], 'oil', height, 4, 12000, 5);
    const lod = field.children[0] as StrayLOD;
    const level = (distance: number) => (lod.update(seen(distance)), lod.getCurrentLevel());
    expect([level(300), level(30000), level(1e6)]).toEqual([0, 1, 2]);
    const faces = lod.levels.map(({ object }) => object.children.reduce((sum, mesh) => sum + (mesh as THREE.Mesh).geometry.getIndex()!.count / 3, 0));
    expect(faces[1]).toBeLessThan(faces[0] / 4);
    expect(faces[2]).toBe(0);
  });

  it('lays the same rubbish in a coarser shape', () => {
    const group = groundLitter(7, [site], [house], grid);
    const chunks: StrewnChunk[] = [];
    group.traverse((object) => object instanceof StrewnChunk && chunks.push(object));
    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) {
      const [near, far] = chunk.children as THREE.InstancedMesh[];
      expect(far.geometry.getAttribute('position').count).toBeLessThan(near.geometry.getAttribute('position').count);
      const [a, b] = [near, far].map(({ geometry }) => (geometry.computeBoundingBox(), geometry.boundingBox!));
      expect(a.min.distanceTo(b.min)).toBeLessThan(20);
      expect(a.max.distanceTo(b.max)).toBeLessThan(20);
      chunk.update(seen(200));
      expect([near.visible, far.visible]).toEqual([true, false]);
      chunk.update(seen(20000));
      expect([near.visible, far.visible]).toEqual([false, true]);
    }
  });
});
