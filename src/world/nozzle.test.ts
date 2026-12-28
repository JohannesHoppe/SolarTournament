import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hypot } from '../detmath';
import { bore, type WallPoint } from './nozzle';

const WALL: readonly WallPoint[] = [[0, 30], [40, 60], [120, 90], [200, 100]];

describe("a drive's bell from inside", () => {
  const geometry = bore(WALL, 4, 7);
  const at = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex()!;

  it('shows its faces to whoever looks into it: wall, throat and injector wound the way their normals point', () => {
    const [a, b, c, n] = Array.from({ length: 4 }, () => new THREE.Vector3());
    let wrong = 0;
    for (let i = 0; i < index.count; i += 3) {
      const [p, q, r] = [0, 1, 2].map((k) => index.getX(i + k));
      a.fromBufferAttribute(at, p);
      b.fromBufferAttribute(at, q).sub(a);
      c.fromBufferAttribute(at, r).sub(a);
      b.cross(c);
      if (b.length() < 1e-6) continue;
      n.fromBufferAttribute(normal, p).add(c.fromBufferAttribute(normal, q)).add(c.fromBufferAttribute(normal, r));
      if (b.dot(n) <= 0) wrong++;
    }
    expect(wrong).toBe(0);
  });

  it('stays inside the wall and has an injector at the bottom of its chamber, never an empty bowl', () => {
    let deepest = 0;
    for (let i = 0; i < at.count; i++) {
      const [x, out] = [at.getX(i), hypot(at.getY(i), at.getZ(i))];
      deepest = Math.min(deepest, x);
      expect(x).toBeLessThanOrEqual(200.5);
      if (x < 0) continue;
      const k = WALL.findIndex(([along]) => along >= x);
      const [from, to] = [WALL[Math.max(0, k - 1)], WALL[k < 0 ? WALL.length - 1 : Math.max(k, 1)]];
      const wall = from[1] + ((to[1] - from[1]) * (x - from[0])) / (to[0] - from[0]);
      expect(out).toBeLessThan(wall + 0.5);
    }
    expect(deepest).toBeLessThan(-20);
  });
});
