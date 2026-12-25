import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Randomizer } from '../random';
import { broken, load, type LoadKind, type LoadSpot } from './load';
import { rockGeometry } from './rocks';

const spots: LoadSpot[] = Array.from({ length: 5 }, (_, i) => ({ at: new THREE.Vector3(i * 1000, 40 * i, -30 * i), half: new THREE.Vector3(200, 150, 155) }));

/** Every chunk's box in the hull's frame, by its middle's place along the hold. */
function chunks(kind: LoadKind) {
  const matrix = new THREE.Matrix4();
  return load(kind, spots, new Randomizer(7)).flatMap((mesh) => Array.from({ length: mesh.count }, (_, k) => {
    mesh.getMatrixAt(k, matrix);
    return new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position').clone().applyMatrix4(matrix) as THREE.BufferAttribute);
  })).sort((a, b) => a.min.x - b.min.x);
}

describe('what an open hold carries', () => {
  it.each(['ice', 'ore'] as const)('lays a chunk of %s into every spot, inside its room and filling it one way', (kind) => {
    const boxes = chunks(kind);
    expect(boxes).toHaveLength(spots.length);
    boxes.forEach((box, i) => {
      const size = box.getSize(new THREE.Vector3());
      const fill = [size.x / 400, size.y / 300, size.z / 310];
      expect(Math.max(...fill)).toBeCloseTo(1, 3);
      expect(box.getCenter(new THREE.Vector3()).distanceTo(spots[i].at)).toBeLessThan(0.5);
    });
  });

  it('keeps every chunk in its shape’s proportions, so its relief map lights it rightly', () => {
    const matrix = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    for (const mesh of load('ore', spots, new Randomizer(3))) {
      mesh.getMatrixAt(0, matrix);
      matrix.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
      expect(scale.x).toBeCloseTo(scale.y, 6);
      expect(scale.x).toBeCloseTo(scale.z, 6);
    }
  });

  it('breaks a block of ice off along flat faces, each marked fresh and facing outwards, and never swells the shape', () => {
    const whole = rockGeometry(0, 7, true);
    const reach = whole.boundingSphere!.radius;
    const block = broken(whole, 5);
    const [position, normal, fresh] = ['position', 'normal', 'fracture'].map((name) => block.getAttribute(name));
    const share = Array.from(fresh.array).reduce((sum, v) => sum + v, 0) / fresh.count;
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.95);
    const point = new THREE.Vector3();
    const facing = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 3) {
      // the triangles wholly on one face; one across an edge has its corners on two
      facing.fromBufferAttribute(normal, i);
      if ([0, 1, 2].some((k) => fresh.getX(i + k) < 0.5 || point.fromBufferAttribute(normal, i + k).distanceTo(facing) > 1e-6)) continue;
      const out = point.fromBufferAttribute(position, i).dot(facing);
      expect(out).toBeGreaterThan(0);
      for (const k of [1, 2]) expect(Math.abs(point.fromBufferAttribute(position, i + k).dot(facing) - out)).toBeLessThan(0.01);
    }
    expect(block.boundingSphere!.radius).toBeLessThanOrEqual(reach * 1.001);
  });
});
