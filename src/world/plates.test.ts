import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Randomizer } from '../random';
import { evenRows, type Face, plate, platedStretch, quads, rect, sides, skin, storeyCorners, strake } from './plates';

const wall = { at: new THREE.Vector3(0, 0, 700), along: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) };
const cut = { short: 90, long: 260, gap: 6, lift: 10, bevel: 5 };

describe('a storey', () => {
  it('has eight corners against the clock, drawn in all round, that a skin closes with its faces outwards', () => {
    const storey = { y: 100, wide: 300, fore: -500, aft: 400, nose: 120, heel: 80 };
    const corners = storeyCorners(storey);
    expect(corners.map((c) => c.toArray())).toEqual([[300, 100, 320], [300, 100, -380], [180, 100, -500], [-180, 100, -500], [-300, 100, -380], [-300, 100, 320], [-220, 100, 400], [220, 100, 400]]);
    const inner = new THREE.Box3().setFromPoints(storeyCorners(storey, 20));
    expect([inner.min.toArray(), inner.max.toArray()]).toEqual([[-280, 100, -480], [280, 100, 380]]);
    const normal = quads(sides(corners, storeyCorners({ ...storey, y: 200 }))).getAttribute('normal');
    // the face after corner 0 is the flank at +x, 2 the front, 4 the flank at -x, 6 the stern
    const facing = [0, 2, 4, 6].map((face) => [Math.round(normal.getX(face * 6)) + 0, Math.round(normal.getZ(face * 6)) + 0]);
    expect(facing).toEqual([[1, 0], [0, -1], [-1, 0], [0, 1]]);
  });
});

describe('armor of plates', () => {
  it('stands a plate out of its patch, its face outwards and its bevels to all four sides', () => {
    const geometry = plate(wall, rect(0, 0, 100, 50), { lift: 10, bevel: 5, tone: 0.9, shift: [0, 0] }, 400);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.toArray()).toEqual([0, 0, 700]);
    expect(geometry.boundingBox!.max.toArray()).toEqual([100, 50, 710]);
    const normal = geometry.getAttribute('normal');
    expect(normal.getZ(0)).toBeCloseTo(1, 6);
    const sides = [1, 2, 3, 4].map((k) => [Math.sign(Math.round(normal.getX(k * 6) * 10)) + 0, Math.sign(Math.round(normal.getY(k * 6) * 10)) + 0]);
    expect(sides).toEqual([[0, -1], [1, 0], [0, 1], [-1, 0]]);
    for (let i = 0; i < normal.count; i++) expect(normal.getZ(i)).toBeGreaterThan(0);
  });

  it('covers a strake to its ends, alike from a seed, and leaves its openings free', () => {
    const lay = () => strake(new Randomizer(7), wall, [-1000, 0, 1000, 80], [[-200, 300]], cut, 400);
    const spans = lay().map((geometry) => {
      geometry.computeBoundingBox();
      return [geometry.boundingBox!.min.x, geometry.boundingBox!.max.x];
    });
    expect(spans[0][0]).toBe(-997);
    expect(spans[spans.length - 1][1]).toBe(997);
    for (const [from, to] of spans) {
      expect(to <= -200 || from >= 300).toBe(true);
      expect(to - from).toBeGreaterThan(20);
    }
    expect(lay().map((g) => [...g.getAttribute('position').array])).toEqual(lay().map((g) => [...g.getAttribute('position').array]));
  });

  // a sloped, tapering face, as a hull's flank is
  const slope: Face = [new THREE.Vector3(0, 0, 100), new THREE.Vector3(1000, 0, 200), new THREE.Vector3(1000, 300, 120), new THREE.Vector3(0, 200, 40)];

  it('plates a sloped, tapering face from end to end, every plate’s outside in the face and turned out', () => {
    const plates = skin(new Randomizer(3), slope, evenRows(2), [[0.4, 0.5]], cut, 400);
    expect(plates.length).toBeGreaterThan(8);
    const box = new THREE.Box3();
    for (const geometry of plates) {
      geometry.computeBoundingBox();
      box.union(geometry.boundingBox!);
      const { min, max } = geometry.boundingBox!;
      expect(max.x < 410 || min.x > 490, `${min.x} to ${max.x}`).toBe(true);
      expect(geometry.getAttribute('normal').getZ(0)).toBeGreaterThan(0.5);
    }
    expect(box.min.x).toBeLessThan(12);
    expect(box.max.x).toBeGreaterThan(988);
    expect(platedStretch(slope, [0, 0, 1, 0.01], cut, 1, [0, 0], 400)).toBeNull();
  });

  it('closes a block all round, its walls and its structure facing out', () => {
    const ring = (half: number, y: number) => [[-half, half], [half, half], [half, -half], [-half, -half]].map(([x, z]) => new THREE.Vector3(x, y, z));
    const walls = sides(ring(100, 0), ring(60, 80));
    expect(walls).toHaveLength(4);
    const geometry = quads(walls);
    const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
    for (let i = 0; i < position.count; i++) expect(position.getX(i) * normal.getX(i) + position.getZ(i) * normal.getZ(i)).toBeGreaterThan(0);
  });
});
