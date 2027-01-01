import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hypot } from '../detmath';
import { figureFile, GRID, heights, STEP } from '../../tools/people/heights';
import { BODY_GRID, BODY_SHAPES, BODY_STEP } from './bodyshape';
import { blanketOver, bodyTop, clothOver, ownBody, reclined } from './bedding';

describe('a blanket over a body', () => {
  it('lies on the figures as they are: the table is what tools/people/heights.ts measures on them', () => {
    expect({ ...BODY_GRID }).toEqual({ ...GRID });
    expect(BODY_STEP).toBe(STEP);
    for (const figure of ['host', 'hostess'] as const) expect(BODY_SHAPES[figure], figure).toEqual(heights(figureFile(figure)));
  });
  const lie = clothOver((x, z) => bodyTop('host', x, z), 7.2, -20, 3.6, 1);
  it('lies on both legs and the toes, sags between them and falls to the pad beside them', () => {
    for (const z of [-4, -8, -12]) {
      const [left, gap, right, beside] = [2.75, 0, -2.75, 6.8].map((x) => lie(x, z));
      expect(left - bodyTop('host', 2.75, z), `${z}`).toBeLessThan(0.7);
      expect(gap).toBeLessThan(Math.min(left, right) + 0.3);
      expect(beside).toBeLessThan(0.5);
    }
    expect(lie(2.75, -17.5)).toBeGreaterThan(lie(2.75, -13) + 1);
  });
  it('never floats: down on the pad along both its edges and a hand’s breadth from the legs', () => {
    for (let z = -19.5; z <= 3; z += 0.5) {
      for (const x of [-7.2, 7.2]) expect(lie(x, z), `${x}, ${z}`).toBeLessThan(z > -16 ? 0.2 : 0.3);
      // beside a foot turned out it needs that breadth to come down
      if (z > -16) for (const x of [-6.5, 6.5]) expect(lie(x, z), `${x}, ${z}`).toBeLessThan(0.8);
    }
  });
  it('is never deeper in the body than its own thickness', () => {
    for (let x = -7; x <= 7; x += 0.5) for (let z = -19.5; z <= 3; z += 0.5) expect(lie(x, z), `${x}, ${z}`).toBeGreaterThan(bodyTop('host', x, z) - 0.01);
  });
  it('lies over the Host’s arms, falling from its trunk to them without a hole', () => {
    const own = clothOver((x, z) => bodyTop('host', x, z), 7.2, -20, 8.4, 1);
    for (const z of [0, 4, 8]) {
      expect(own(0, z)).toBeGreaterThan(5);
      for (const x of [-4.2, 4.2]) expect(own(x, z), `${x}, ${z}`).toBeGreaterThan(1.4);
    }
  });
});

describe('a blanket nobody straightens', () => {
  const heightsOf = (rumpled: boolean) => blanketOver('host', 14.4, -20, 3.6, 4, 0.6, rumpled).attributes.position;
  it('stands in creases, its hem crooked, and is never deeper in the body', () => {
    const cloth = heightsOf(true);
    const hem: number[] = [];
    let creased = 0;
    for (let i = 0; i < cloth.count; i++) {
      const [x, y, z] = [cloth.getX(i), cloth.getY(i), cloth.getZ(i)];
      expect(y, `${x}, ${z}`).toBeGreaterThan(bodyTop('host', x, z) - 0.3);
      if (i < Math.round(14.4 / 0.6) + 1 || i >= cloth.count - Math.round(14.4 / 0.6) - 1) if (z > -5) hem.push(z);
      if (y - heightsOfFlat.getY(i) > 0.3) creased++;
    }
    expect(Math.max(...hem) - Math.min(...hem)).toBeGreaterThan(1);
    expect(creased / cloth.count).toBeGreaterThan(0.1);
  });
  const heightsOfFlat = heightsOf(false);
});

describe('the Host’s own body', () => {
  it('bends up at the hips, its legs flat, its lengths along the pad kept', () => {
    expect(reclined(new THREE.Vector3(1, 2, -8)).toArray()).toEqual([1, 2, -8]);
    let length = 0;
    for (let z = -4; z < 14; z += 0.05) length += reclined(new THREE.Vector3(0, 0, z)).distanceTo(reclined(new THREE.Vector3(0, 0, z + 0.05)));
    expect(length).toBeCloseTo(18, 1);
    const [low, high] = [6, 14].map((z) => reclined(new THREE.Vector3(0, 0, z)));
    expect((high.y - low.y) / hypot(high.y - low.y, high.z - low.z)).toBeCloseTo(0.497, 2);
  });
  it('is a sleeper’s closed over at the neck, the sleeper left as it was', () => {
    const sleeper = new THREE.Group();
    const part = (name: string, z: number) => new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4).translate(0, 0.15, z), new THREE.MeshStandardMaterial({ name }));
    sleeper.add(part('host_body', 0.4), part('host_body', -0.35), part('host_head', -0.65));
    const own = ownBody(sleeper);
    expect(sleeper.children).toHaveLength(3);
    expect(own.children).toHaveLength(3);
    const box = (k: number) => new THREE.Box3().setFromObject(own.children[k]);
    expect(box(0).min.y).toBeCloseTo(0);
    expect(box(0).max.z).toBeCloseTo(0.6);
    expect(box(1).max.y).toBeGreaterThan(0.45);
    // it ends in a round at the neck's base, 11.7 units from the hips; the eyes are 14.5 from them
    const end = reclined(new THREE.Vector3(0, 0, 11.7)).z / 20;
    const head = (own.children[2] as THREE.Mesh).geometry;
    for (const i of head.index!.array) expect(-head.attributes.position.getZ(i)).toBeLessThanOrEqual(end + 1e-6);
  });
});
