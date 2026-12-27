import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setFromAxisAngle } from '../detthree';
import { banks, bankStray, FOOT_DETAILS, footing, footingOn, footings, footShade, type Stand } from './footing';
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

  it('banks the ground up against its walls: over it at the wall, under it where it ends, facing up, let down at a door', () => {
    const grid = gridFrom({ x: 15000, z: 15000 }, (x, z) => x * 0.05 + z * 0.02);
    // a wreck lying on its side: its walls meet the ground beside the feet of an upright one
    const stand: Stand = { prints: [print, [1800, 0, 150]], lamps: [], x: 1000, z: 500, rise: 300, turn: setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(1, 0, 0), 0.15), bank: { high: 100, doors: [[400, -300, 600, 300]] } };
    expect(banks([{ ...stand, bank: undefined }], grid)).toBeNull();
    const geometry = banks([stand], grid)!;
    const [at, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
    const over = Array.from({ length: at.count }, (_, k) => at.getY(k) - gridHeight(grid, at.getX(k), at.getZ(k)));
    // the first sheet's rings: its spokes at the wall first, those where it ends last
    const spokes = over.findIndex((h) => Math.abs(h + 8) < 0.01);
    expect(Math.max(...over)).toBeGreaterThan(80);
    expect(Math.max(...over)).toBeLessThan(300);
    expect(Math.min(...over)).toBeGreaterThan(-20);
    expect(spokes).toBeGreaterThan(0);
    for (let k = 0; k < normal.count; k++) expect(normal.getY(k)).toBeGreaterThan(0);
    // at the door (the wall at x = 500) the bank lies no higher than its lumps
    const door = over.filter((_, k) => Math.abs(at.getX(k) - 1500) < 60 && Math.abs(at.getZ(k) - 540) < 80);
    expect(door.length).toBeGreaterThan(5);
    expect(Math.max(...door)).toBeLessThan(5);
  });

  it('lays the shade and the light on the bank as on the ground, over it all the way', () => {
    const grid = gridFrom({ x: 15000, z: 15000 }, () => 0);
    const stand: Stand = { prints: [print], lamps: [], x: 0, z: 0, rise: 0, turn: new THREE.Quaternion(), bank: { high: 60 } };
    const bank = banks([stand], grid)!.getAttribute('position');
    const sheet = footingOn(stand, grid).geometry.getAttribute('position');
    const from = sheet.count - bank.count;
    for (let k = 0; k < bank.count; k++) expect([sheet.getX(from + k), sheet.getY(from + k), sheet.getZ(from + k)]).toEqual([expect.closeTo(bank.getX(k), 2), expect.closeTo(bank.getY(k) + 6, 2), expect.closeTo(bank.getZ(k), 2)]);
  });

  it('comes in less detail for a building seen from afar: fewer corners, the same rim, no farther off than it says', () => {
    const grid = gridFrom({ x: 15000, z: 15000 }, () => 0);
    const round = [0, 0, 2400] as const;
    const stand: Stand = { prints: [round], lamps: [], x: 0, z: 0, rise: 0, turn: new THREE.Quaternion(), bank: { high: 60 } };
    const levels = FOOT_DETAILS.map((_, detail) => banks([stand], grid, detail)!);
    const faces = levels.map((level) => level.getIndex()!.count / 3);
    expect(faces[1]).toBeLessThan(faces[0] / 5);
    expect(faces[2]).toBeLessThan(faces[0] / 25);
    expect(bankStray(round, stand.bank!, 0)).toBeCloseTo(0, 6);
    const strays = [1, 2].map((detail) => bankStray(round, stand.bank!, detail));
    expect(strays[0]).toBeGreaterThan(0);
    expect(strays[1]).toBeLessThan(100);
    // the very corners of the finest, so nothing lies higher than its highest heap, and the ring closes
    const top = (geometry: THREE.BufferGeometry) => Math.max(...Array.from({ length: geometry.getAttribute('position').count }, (_, k) => geometry.getAttribute('position').getY(k)));
    expect(top(levels[2])).toBeLessThanOrEqual(top(levels[0]));
    const at = levels[2].getAttribute('position');
    const along = Math.round(at.count / 3) - 1;
    expect(Math.abs(at.getX(0) - at.getX(along))).toBeLessThan(0.01);
    // the sheet of shade and light over it in the same detail lies on it
    const feet = footings([{ prints: [round], lamps: [], grid, bank: stand.bank }], 2).geometry.getAttribute('position');
    expect(feet.count).toBeLessThan(footings([{ prints: [round], lamps: [], grid, bank: stand.bank }]).geometry.getAttribute('position').count / 20);
    for (let k = 0; k < at.count; k++) expect(feet.getY(feet.count - at.count + k) - at.getY(k)).toBeCloseTo(6, 3);
  });
});
