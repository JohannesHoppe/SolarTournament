import * as THREE from 'three';
import { Noise } from './noise';

/**
 * A garment with nobody in it, hanging against a wall: a sheet of cloth in the outline of what it was
 * cut for, fallen flat, swelling a little where the two sides lie over each other, in folds that run
 * down from where it hangs and bunch where it is bent. One closed front, never limbs put together
 * out of tubes. Looks only.
 */

/** A stretch of the outline: from here to there (x, y; units) and how wide it is to each side at both ends. */
export type Stretch = readonly [x: number, y: number, tox: number, toy: number, wide: number, towide: number];
/** The grid's cells (units, 1.1 cm). */
const CELL = 0.22;
/** How far two stretches flow into each other (units). */
const FLOW = 0.7;

/** How far (x, y) lies outside the outline (units, below 0 inside), the stretches flowing into each other. */
export function outside(stretches: readonly Stretch[], x: number, y: number): number {
  let all = Infinity;
  for (const [ax, ay, bx, by, wide, towide] of stretches) {
    const [dx, dy] = [bx - ax, by - ay];
    const along = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const [ox, oy] = [x - ax - dx * along, y - ay - dy * along];
    const far = Math.sqrt(ox * ox + oy * oy) - (wide + (towide - wide) * along);
    const mixed = Math.max(0, FLOW - Math.abs(all - far)) / FLOW;
    all = all === Infinity ? far : Math.min(all, far) - mixed * mixed * FLOW * 0.25;
  }
  return all;
}

/** The sheet in the outline, its border on the wall (z 0) and its front towards +z, `thick` where it lies over itself, bunched at the heights `bent`. */
export function limpCloth(stretches: readonly Stretch[], thick: number, bent: readonly number[], seed: number): THREE.BufferGeometry {
  const noise = new Noise(seed);
  const xs = stretches.flatMap(([ax, , bx, , wide, towide]) => [ax - wide, ax + wide, bx - towide, bx + towide]);
  const ys = stretches.flatMap(([, ay, , by, wide, towide]) => [ay - wide, ay + wide, by - towide, by + towide]);
  const [left, low] = [Math.min(...xs) - CELL, Math.min(...ys) - CELL];
  const [across, up] = [Math.ceil((Math.max(...xs) - left) / CELL) + 1, Math.ceil((Math.max(...ys) - low) / CELL) + 1];
  const points: number[] = [];
  const far: number[] = [];
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      let [x, y] = [left + i * CELL, low + j * CELL];
      const d = outside(stretches, x, y);
      far.push(d);
      if (d > 0 && d < 2 * CELL) {
        // drawn in onto the outline
        const [gx, gy] = [outside(stretches, x + 0.02, y) - d, outside(stretches, x, y + 0.02) - d];
        const steep = Math.sqrt(gx * gx + gy * gy) || 1;
        x -= (gx / steep) * d;
        y -= (gy / steep) * d;
      }
      const deep = Math.min(1, Math.max(0, -d) / 1.1);
      const round = Math.sqrt(deep * (2 - deep));
      const bunch = bent.reduce((most, at) => Math.max(most, 1 - Math.abs(y - at) / 2.6), 0);
      // folds running down, sharper on one side; where it is bent, creases across
      const down = 1 - Math.abs(noise.sample(x * 0.85 + noise.sample(x * 0.2, y * 0.12, 3) * 1.6, y * 0.09, 7));
      const over = 1 - Math.abs(noise.sample(x * 0.28, y * 1.15 + x * 0.25, 19));
      const folds = down * down * 0.75 * (1 - bunch * 0.6) + over * over * 0.95 * bunch + 0.12 * noise.sample(x * 2.1, y * 1.7, 31);
      points.push(x, y, round * thick * (0.45 + 0.8 * folds));
    }
  }
  const faces: number[] = [];
  const row = across + 1;
  for (let j = 0; j < up; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * row + i;
      const corners = [a, a + 1, a + row + 1, a + row];
      if (!corners.some((k) => far[k] < 0)) continue;
      faces.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
    }
  }
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  sheet.setIndex(faces);
  sheet.computeVertexNormals();
  return sheet.toNonIndexed();
}
