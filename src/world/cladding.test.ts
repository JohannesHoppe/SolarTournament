import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cladUv, hewnFace, hewnPixels, type CladPixels, type Paint, sheetPixels, sheetSteel, wallPixels, WALL_RUN } from './cladding';
import { fit, Fixtures } from './fixtures';
import { lampshade, paintedSteel, type Wall } from './fittings';

/** A room's linings (world/cladding) and what is fixed to them (world/fixtures). */

const PAINT: Paint = { seed: 5, upper: [160, 150, 120], lower: [60, 80, 90], under: [110, 110, 100], line: 0.4, smoke: 0.8, damp: 0.3 };
/** The mean of a map's channel over a band of its rows (shares of its height). */
function mean({ width, height, color }: CladPixels, channel: number, from: number, to: number) {
  let [sum, count] = [0, 0];
  for (let y = Math.floor(from * height); y < Math.floor(to * height); y++) for (let x = 0; x < width; x++, count++) sum += color[(y * width + x) * 4 + channel];
  return sum / count;
}
/** How far neighbours across a map's edge differ, over how far neighbours inside it do. */
function seam({ width, height, color }: CladPixels, along: boolean) {
  const at = (x: number, y: number) => color[(y * width + x) * 4 + 1];
  const [n, last] = along ? [height, width - 1] : [width, height - 1];
  let [edge, inside] = [0, 0];
  for (let k = 0; k < n; k++) {
    edge += along ? Math.abs(at(last, k) - at(0, k)) : Math.abs(at(k, last) - at(k, 0));
    for (let j = 1; j < 9; j++) {
      const inner = Math.floor((j * last) / 9);
      inside += (along ? Math.abs(at(inner, k) - at(inner + 1, k)) : Math.abs(at(k, inner) - at(k, inner + 1))) / 8;
    }
  }
  return edge / inside;
}

describe('a room’s linings', () => {
  const wall = wallPixels(PAINT, 256, 128);

  it('are the same from a seed, and others from another', () => {
    expect(wallPixels(PAINT, 256, 128).color).toEqual(wall.color);
    expect(wallPixels({ ...PAINT, seed: 6 }, 256, 128).color).not.toEqual(wall.color);
    expect(hewnPixels(3, 64).color).toEqual(hewnPixels(3, 64).color);
  });

  it('paints a wall in its two colors, dirtiest at the floor, yellowed under the ceiling', () => {
    expect(mean(wall, 0, 0.45, 0.65)).toBeGreaterThan(mean(wall, 0, 0.2, 0.36) * 1.5);
    expect(mean(wall, 2, 0, 0.04)).toBeLessThan(mean(wall, 2, 0.2, 0.36) * 0.75);
    // smoke takes the blue out of the paint
    expect(mean(wall, 2, 0.9, 1) / mean(wall, 0, 0.9, 1)).toBeLessThan(mean(wall, 2, 0.45, 0.6) / mean(wall, 0, 0.45, 0.6));
  });

  it('takes the line between its colors as a share of the wall, never a height in units', () => {
    expect(() => wallPixels({ ...PAINT, line: 17 }, 16, 8)).toThrow(RangeError);
  });

  it('leaves a ceiling without a dirty foot', () => {
    const ceiling = wallPixels({ ...PAINT, line: 0, ceiling: true }, 256, 128);
    expect(mean(ceiling, 1, 0, 0.05)).toBeGreaterThan(mean(ceiling, 1, 0.3, 0.6) * 0.8);
  });

  it('closes along the wall, and rock every way', () => {
    expect(seam(wall, true)).toBeLessThan(2.5);
    const rock = hewnPixels(3, 128);
    expect(seam(rock, true)).toBeLessThan(2.5);
    expect(seam(rock, false)).toBeLessThan(2.5);
  });

  it('lays the picture once from the floor to the ceiling, along the wall by its run', () => {
    const uv = cladUv(new THREE.BoxGeometry(WALL_RUN, 50, 4).translate(0, 25, 0).toNonIndexed(), 50).attributes.uv;
    const all = Array.from({ length: uv.count }, (_, i) => [uv.getX(i), uv.getY(i)]);
    expect(Math.min(...all.map(([, v]) => v))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all.map(([, v]) => v))).toBeLessThanOrEqual(1);
    expect(Math.max(...all.map(([u]) => u)) - Math.min(...all.map(([u]) => u))).toBeGreaterThan(0.99);
  });

  it('hews rock behind its plane, never through what hangs on it', () => {
    const at = hewnFace(60, 40, 3, 9).attributes.position;
    const depths = Array.from({ length: at.count }, (_, i) => at.getZ(i));
    expect(Math.max(...depths)).toBeLessThanOrEqual(0);
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(-3);
    expect(Math.min(...depths)).toBeLessThan(-1.5);
  });
});

describe('a room’s fixtures', () => {
  it('stand out of the face they are fixed to into the room, one mesh a material', () => {
    const wall: Wall = { along: 'x', at: 10, inward: -1, from: 0, to: 120, height: 50 };
    const all = new Fixtures();
    all.door(wall, 20, 2, 14, 30, 1, 4);
    all.drawer(wall, 40, 4, 12, 6);
    all.kick(wall, 10, 50);
    all.edge(wall, 10, 50, 20, 1.5);
    all.duct(wall, 44, 8, 8);
    all.cabinet(wall, 80, 10, 18, 26);
    all.box(wall, 100, 30);
    all.run(wall, [[100, 46], [100, 30], [110, 30]]);
    all.valve(wall, 110, 20, 5);
    all.valve({ ...wall, along: 'z' }, 60, 20, 5);
    const root = new THREE.Group();
    fit(root, new THREE.MeshStandardMaterial(), [[all, new THREE.MeshStandardMaterial()], [new Fixtures(), new THREE.MeshStandardMaterial()]]);
    expect(root.children.length).toBe(3);
    for (const mesh of root.children) expect(new THREE.Box3().setFromObject(mesh).max.x).toBeLessThan(130);
    const onX = new Fixtures();
    onX.door(wall, 20, 2, 14, 30);
    for (const part of [...onX.sheet, ...onX.metal, ...onX.dark]) {
      part.computeBoundingBox();
      expect(part.boundingBox!.max.z).toBeLessThanOrEqual(10.01);
    }
  });
});

describe('sheet steel', () => {
  it('closes every way, holds no seam across it, and is one material however often it is asked for', () => {
    const sheet = sheetPixels(2, 128);
    expect(seam(sheet, true)).toBeLessThan(2.5);
    expect(seam(sheet, false)).toBeLessThan(2.5);
    const all = mean(sheet, 0, 0, 1);
    for (let k = 0; k < 16; k++) expect(Math.abs(mean(sheet, 0, k / 16, (k + 1) / 16) - all)).toBeLessThan(all * 0.25);
    expect(paintedSteel(1, 0x445566)).toBe(sheetSteel(4, 0x445566));
    expect(lampshade(9, 6).material).toMatchObject({ side: THREE.DoubleSide });
  });
});
