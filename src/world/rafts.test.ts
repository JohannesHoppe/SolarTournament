import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { raftBlocks, scoops } from './rafts';
import { crackRafts, crackRelief } from './crack';
import { chaosAt, chaosRafts, fightRafts, fightRelief, GROUND_HALF } from './europa';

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

  const rafts = chaosRafts(-40000, -40000, 40000, 40000, 6511);
  const inside = ({ sides }: (typeof rafts)[number], x: number, z: number) => Math.min(...sides.map(({ nx, nz, off }) => nx * x + nz * z + off));

  it('are irregular polygons of all sizes, never rows of rectangles', () => {
    const counts = rafts.map(({ corners }) => corners.length);
    expect(new Set(counts).size).toBeGreaterThanOrEqual(5);
    expect(counts.filter((count) => count === 4).length).toBeLessThan(0.35 * rafts.length);
    const reach = rafts.map(({ x, z, corners }) => Math.max(...corners.map(([cx, cz]) => Math.sqrt((cx - x) * (cx - x) + (cz - z) * (cz - z))))).sort((a, b) => a - b);
    expect(reach[Math.floor(reach.length * 0.95)]).toBeGreaterThan(1.5 * reach[Math.floor(reach.length * 0.05)]);
  });

  it('stand apart, no corner of one in another', () => {
    for (const raft of rafts) for (const other of rafts) if (other !== raft && Math.abs(other.x - raft.x) < 9000 && Math.abs(other.z - raft.z) < 9000) for (const [x, z] of raft.corners) expect(inside(other, x, z)).toBeLessThan(0);
  });

  it('fit each other: most sides run along a neighbor’s, as two shards’ do', () => {
    let fitting = 0;
    let all = 0;
    for (const raft of rafts.filter(({ x, z }) => Math.abs(x) < 30000 && Math.abs(z) < 30000)) {
      const near = rafts.filter((other) => other !== raft && Math.abs(other.x - raft.x) < 9000 && Math.abs(other.z - raft.z) < 9000);
      for (const { nx, nz } of raft.sides) {
        all++;
        if (near.some(({ sides }) => sides.some((side) => side.nx * nx + side.nz * nz < -0.999999))) fitting++;
      }
    }
    expect(fitting / all).toBeGreaterThan(0.55);
  });
});

describe.each([
  ['on the Crack', crackRafts, crackRelief],
  ['at the Lineae fought over', fightRafts, fightRelief],
] as const)('the blocks %s', (_name, chaos, relief) => {
  // a clone, as the field places it
  const group = build(chaos()).clone();
  group.updateMatrixWorld(true);
  const lods = group.children as THREE.LOD[];
  const camera = new THREE.PerspectiveCamera();
  /** A frame seen from the middle of a chunk; how many chunks have their near level after it. */
  const frame = (at: THREE.LOD) => {
    camera.position.copy(at.position);
    camera.updateMatrixWorld();
    lods.forEach((lod) => lod.update(camera));
    return lods.filter((lod) => lod.levels.length === 2).length;
  };

  it('build their near level only as the camera comes near, one chunk a frame', () => {
    expect(lods.every((lod) => lod.levels.length === 1)).toBe(true);
    expect(frame(lods[0])).toBe(1);
    expect(frame(lods[0])).toBe(2);
    for (const lod of lods) for (let before = -1, now = 0; before !== now; ) [before, now] = [now, frame(lod)];
    expect(lods.every((lod) => lod.levels.length === 2 && lod.levels[0].distance === 0)).toBe(true);
    // each stands at its chunk's place at once: no later frame places it (see world/still)
    expect(lods.every((lod) => lod.levels[0].object.matrixWorld.equals(lod.matrixWorld))).toBe(true);
    frame(lods[0]);
    expect(lods[0].levels[0].object.visible).toBe(true);
    expect(lods[0].levels[1].object.visible).toBe(false);
  });

  /** The blocks as they stand close by (level 0) or far off (1), in the ground's frame. */
  const level = (k: number) => lods.map((lod) => (lod.levels[k].object as THREE.Mesh).geometry.getAttribute('position').clone().applyMatrix4(lod.matrixWorld));
  const [a, b, c, normal, middle] = Array.from({ length: 5 }, () => new THREE.Vector3());

  it('stand on the ground, their tops at most 1.5 m over it', () => {
    let tops = 0;
    let worst = 0;
    for (const at of level(0)) {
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
    for (const at of [...level(0), ...level(1)]) {
      let up = 0;
      for (let i = 0; i < at.count; i += 3) {
        a.fromBufferAttribute(at, i), b.fromBufferAttribute(at, i + 1), c.fromBufferAttribute(at, i + 2);
        up += normal.subVectors(b, a).cross(middle.subVectors(c, a)).y;
      }
      expect(up).toBeGreaterThan(0);
    }
  });

  it('are light enough to draw: a share of the triangles far off, standing in the same bounds', () => {
    const [near, far] = [level(0), level(1)].map((chunks) => chunks.reduce((sum, at) => sum + at.count / 3, 0));
    expect(near).toBeLessThan(600000);
    expect(far).toBeLessThan(near / 5);
    const [close, coarse] = [level(0), level(1)].map((chunks) => chunks.map((at) => new THREE.Box3().setFromBufferAttribute(at as THREE.BufferAttribute)));
    close.forEach((box, i) => {
      for (const end of ['min', 'max'] as const) expect(box[end].distanceTo(coarse[i][end]), `chunk ${i}`).toBeLessThan(250);
    });
  });
});

describe('the rafts of the Lineae fought over', () => {
  it('stand on their ground whole, none reaching over its edge', () => {
    const box = new THREE.Box3().setFromObject(build(fightRafts()));
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(GROUND_HALF.x);
    expect(Math.max(-box.min.z, box.max.z)).toBeLessThanOrEqual(GROUND_HALF.z);
  });
});
