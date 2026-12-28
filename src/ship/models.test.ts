import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mirror } from './lofts';
import { deadInterceptor } from './models';

/** Two triangles whose vertices carry a color each, as the models' parts do. */
function painted(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 1, 0), new THREE.Vector3(2, 0, 1),
    new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 0, 1), new THREE.Vector3(1, 1, 1),
  ]);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5]), 3));
  return g;
}

describe('mirror', () => {
  it('keeps every vertex color with its vertex when it swaps corners to keep the faces outwards', () => {
    const source = painted();
    const m = mirror(source);
    const sp = source.attributes.position;
    const mp = m.attributes.position;
    const sc = source.attributes.color;
    const mc = m.attributes.color;
    // each mirrored vertex is a source vertex with x flipped, carrying that source vertex's color
    for (let i = 0; i < mp.count; i++) {
      let found = false;
      for (let k = 0; k < sp.count; k++) {
        if (Math.abs(sp.getX(k) + mp.getX(i)) < 1e-6 && sp.getY(k) === mp.getY(i) && sp.getZ(k) === mp.getZ(i) && sc.getX(k) === mc.getX(i)) found = true;
      }
      expect(found).toBe(true);
    }
    // the second and third corner of a triangle trade places
    expect(mc.getX(1)).toBe(sc.getX(2));
    expect(mc.getX(2)).toBe(sc.getX(1));
    expect(mp.getX(1)).toBe(-sp.getX(2));
  });
});

describe("the fighters' fins", () => {
  it('stand on arms without a gap from the fuselage out into the fin, along the whole of the arm', () => {
    const hull = new THREE.Mesh(deadInterceptor('whole'), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const ray = new THREE.Raycaster();
    for (const side of [-1, 1]) {
      for (let z = 20; z <= 165; z += 5) {
        for (let x = 60; x <= 262; x += 4) {
          ray.set(new THREE.Vector3(side * x, 200, z), new THREE.Vector3(0, -1, 0));
          const hit = ray.intersectObject(hull)[0];
          expect(hit, `a gap at ${side * x}, ${z}`).toBeDefined();
          expect(hit.point.y).toBeGreaterThan(15);
        }
      }
    }
  });
});

describe('deadInterceptor', () => {
  it('builds each dead hull the racks hold within a cradle of a rack (30 m long, 27 m across its fins), every vertex painted, a stripped hull unlike a whole one', () => {
    const counts: Record<string, number> = {};
    for (const stripped of ['whole', 'flank', 'gutted'] as const) {
      const hull = deadInterceptor(stripped);
      hull.computeBoundingBox();
      const box = hull.boundingBox!;
      // nose to bells within the rack's 35 m depth, the fins within its 40 m slot
      expect(box.min.z).toBeGreaterThan(-300);
      expect(box.max.z).toBeLessThan(300);
      expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(280);
      expect(hull.attributes.color.count).toBe(hull.attributes.position.count);
      counts[stripped] = hull.attributes.position.count;
    }
    expect(counts.flank).not.toBe(counts.whole);
    expect(counts.gutted).not.toBe(counts.whole);
  });
});
