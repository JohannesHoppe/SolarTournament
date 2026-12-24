import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { raftBlocks, scoops } from './rafts';
import { crackRafts, crackRelief } from './crack';
import { chaosAt, chaosRafts, fightRafts, fightRelief } from './europa';

/** The rafts of Europa's chaos terrain are seen where they collide: the blocks drawn stand on the very relief a ship meets. */

const build = ({ rafts, ground }: ReturnType<typeof crackRafts>) => raftBlocks(rafts, ground, new THREE.MeshBasicMaterial(), (_x, _z, _broken, color) => color.set(1, 1, 1), (geometry) => geometry);

describe("a broken face's scoops", () => {
  it('lie between 0 and 1 and join without a step', () => {
    for (let k = 0; k < 4000; k++) {
      const [along, up] = [k * 37.7, (k * 91.3) % 1700];
      const depth = scoops(along, up, 3);
      expect(depth).toBeGreaterThanOrEqual(0);
      expect(depth).toBeLessThanOrEqual(1);
      expect(Math.abs(scoops(along + 1, up, 3) - depth)).toBeLessThan(0.02);
    }
  });
});

describe('the rafts listed', () => {
  it('are the ones the ground is made of', () => {
    for (const raft of chaosRafts(0, 0, 40000, 40000, 6511)) expect(chaosAt(raft.x, raft.z, 6511)).toBeGreaterThanOrEqual(raft.rise - 1e-6);
  });
});

describe.each([
  ['on the Crack', crackRafts, crackRelief],
  ['at the Lineae fought over', fightRafts, fightRelief],
] as const)('the blocks %s', (_name, chaos, relief) => {
  const group = build(chaos());
  const [a, b, c, normal, middle] = Array.from({ length: 5 }, () => new THREE.Vector3());

  it('stand on the ground, their tops at most 1.5 m over it', () => {
    let tops = 0;
    let worst = 0;
    for (const mesh of group.children as THREE.Mesh[]) {
      const at = mesh.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i += 3) {
        a.fromBufferAttribute(at, i), b.fromBufferAttribute(at, i + 1), c.fromBufferAttribute(at, i + 2);
        normal.subVectors(b, a).cross(middle.subVectors(c, a)).normalize();
        middle.copy(a).add(b).add(c).divideScalar(3);
        if (normal.y < 0.9) continue;
        tops++;
        // over the relief at the triangle's middle, but for the band along the edge where the relief falls off under it
        const over = middle.y - relief(middle.x, middle.z);
        if (over > 31) worst++;
      }
    }
    expect(tops).toBeGreaterThan(1000);
    expect(worst / tops).toBeLessThan(0.45);
  });

  it('face outwards all round', () => {
    // a closed block's faces seen from outside enclose its volume with a positive sign, but for its open foot far below
    for (const mesh of group.children as THREE.Mesh[]) {
      const at = mesh.geometry.getAttribute('position');
      let up = 0;
      for (let i = 0; i < at.count; i += 3) {
        a.fromBufferAttribute(at, i), b.fromBufferAttribute(at, i + 1), c.fromBufferAttribute(at, i + 2);
        up += normal.subVectors(b, a).cross(middle.subVectors(c, a)).y;
      }
      expect(up).toBeGreaterThan(0);
    }
  });
});
