import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { litWindows } from './windows';

describe('a building’s windows', () => {
  it('stand upright in the wall they face out of, wound to be seen from outside, a dark room nearly unlit', () => {
    const facing = new THREE.Vector3(0, 0, -1);
    const mesh = litWindows([
      { at: new THREE.Vector3(10, 20, -5), half: [4, 3], facing, lit: true },
      { at: new THREE.Vector3(30, 20, -5), half: [4, 3], facing, lit: false },
    ]);
    const box = new THREE.Box3().setFromObject(mesh);
    expect(box.min.toArray()).toEqual([6, 17, -5]);
    expect(box.max.toArray()).toEqual([34, 23, -5]);
    mesh.geometry.computeVertexNormals();
    expect(new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('normal'), 0).dot(facing)).toBeCloseTo(1, 6);
    const room = mesh.geometry.getAttribute('room');
    expect([room.getW(0), room.getW(4)]).toEqual([1, expect.closeTo(0.03, 5)]);
  });

  it('lean with a round hull, flat on it, and take the building’s brightness and a room’s own light', () => {
    const facing = new THREE.Vector3(0, 0.6, 0.8);
    const { geometry } = litWindows([{ at: facing.clone().multiplyScalar(100), half: [4, 3], facing, lit: true, cold: true }, { at: facing.clone().multiplyScalar(100), half: [4, 3], facing, lit: true }], 2.5);
    const corner = new THREE.Vector3();
    for (let k = 0; k < 4; k++) {
      corner.fromBufferAttribute(geometry.getAttribute('position'), k);
      expect(corner.dot(facing)).toBeCloseTo(100, 4);
      expect(corner.distanceTo(facing.clone().multiplyScalar(100))).toBeCloseTo(5, 4);
    }
    expect(geometry.getAttribute('room').getW(0)).toBe(2.5);
    expect([geometry.getAttribute('cold').getX(0), geometry.getAttribute('cold').getX(4)]).toEqual([1, -1]);
  });

  it('tell a tunnel’s mouth from a room', () => {
    const { geometry } = litWindows([{ at: new THREE.Vector3(), half: [40, 20], facing: new THREE.Vector3(0, 0, 1), lit: true, tunnel: true }]);
    expect(geometry.getAttribute('cold').getX(0)).toBe(2);
  });
});
