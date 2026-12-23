import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setFromAxisAngle } from '../detthree';
import { footing, footingOn, footings, footShade } from './footing';
import { gridFrom, gridHeight } from './groundlod';

describe('a building’s footing', () => {
  const print = [-500, -200, 500, 200] as const;
  it('is darkest at the wall, fades out from it and grows where two walls meet', () => {
    const shade = (x: number) => footShade([print], x, 0);
    expect(shade(501)).toBeGreaterThan(0.6);
    expect(shade(600)).toBeLessThan(shade(501));
    expect(shade(2000)).toBeLessThan(0.01);
    expect(footShade([print, [520, -200, 900, 200]], 510, 0)).toBeGreaterThan(shade(510));
  });

  it('lies on the ground as drawn wherever the building is turned, lit under its lamps, nothing left at its rim', () => {
    const grid = gridFrom({ x: 15000, z: 15000 }, (x, z) => x * 0.1 - z * 0.03);
    const pose = new THREE.Matrix4().makeRotationFromQuaternion(setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), 0.6)).setPosition(2000, 300, -1000);
    const mesh = footing([print], [{ at: new THREE.Vector3(800, 100, 0), light: new THREE.Color(10, 8, 6) }], grid, pose);
    const at = mesh.geometry.getAttribute('position');
    const color = mesh.geometry.getAttribute('color');
    const p = new THREE.Vector3();
    let brightest = 0;
    for (let k = 0; k < at.count; k++) {
      p.fromBufferAttribute(at, k).applyMatrix4(pose);
      expect(p.y - gridHeight(grid, p.x, p.z)).toBeCloseTo(6, 1);
      if (color.getX(k) > color.getX(brightest)) brightest = k;
    }
    expect(Math.abs(at.getX(brightest) - 800)).toBeLessThan(120);
    expect([color.getX(0), color.getW(0)]).toEqual([0, 0]);
  });

  it('lies in the ground’s own frame when the ground lays it, under the building standing on it', () => {
    const grid = gridFrom({ x: 15000, z: 15000 }, (x) => x * 0.1);
    const mesh = footingOn({ prints: [print], lamps: [], x: 3000, z: -2000, rise: 700, turn: setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), 0.4) }, grid);
    expect(mesh.position.toArray()).toEqual([3000, expect.closeTo(1000, 3), -2000]);
    mesh.updateMatrixWorld();
    const p = new THREE.Vector3();
    for (let k = 0; k < mesh.geometry.getAttribute('position').count; k += 37) {
      mesh.localToWorld(p.fromBufferAttribute(mesh.geometry.getAttribute('position'), k));
      expect(p.y - gridHeight(grid, p.x, p.z)).toBeCloseTo(6, 1);
    }
  });

  it('spreads evenly round a round foot, and lays several buildings’ sheets as one', () => {
    const round = [100, 0, 300] as const;
    expect(footShade([round], 100, 350)).toBeCloseTo(footShade([round], 450, 0), 9);
    expect(footShade([round], 100, 310)).toBeGreaterThan(footShade([round], 100, 600));
    const grid = gridFrom({ x: 15000, z: 15000 }, () => 0);
    const alone = [[print], [round]].map((prints) => footing(prints, [], grid, new THREE.Matrix4()).geometry.getAttribute('position').count);
    const both = footings([{ prints: [print], lamps: [], grid }, { prints: [round], lamps: [], grid }]);
    expect(both.geometry.getAttribute('position').count).toBe(alone[0] + alone[1]);
    // a round building's sheet leaves the ground under it alone, and its faces look up as a square one's do
    const { geometry } = footing([round], [], grid, new THREE.Matrix4());
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) expect(Math.sqrt((at.getX(i) - 100) * (at.getX(i) - 100) + at.getZ(i) * at.getZ(i))).toBeGreaterThan(299.9);
    geometry.computeVertexNormals();
    expect(geometry.getAttribute('normal').getY(100)).toBeCloseTo(1, 6);
  });
});
