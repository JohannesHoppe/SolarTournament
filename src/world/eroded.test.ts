import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { erodedBody, erodedBoxes, erodedSolid } from './eroded';
import { EROSIONS } from './throat';

/** Rock washed out of a bank is struck where it is seen: its boxes and its body come from one solid. */
describe.each(EROSIONS.map(({ form }) => [form.seed, form] as const))('the eroded rock %i', (_seed, form) => {
  const solid = erodedSolid(form);
  const boxes = erodedBoxes(form);
  const body = erodedBody(form, 4).getAttribute('position');

  it('collides as few boxes that never lie in each other, the largest first', () => {
    expect(boxes.length).toBeGreaterThan(8);
    expect(boxes.length).toBeLessThan(400);
    const size = boxes.map(({ half }) => half.x * half.y * half.z);
    for (let i = 1; i < size.length; i++) expect(size[i]).toBeLessThanOrEqual(size[i - 1]);
  });

  it('is drawn where it collides, to within the size of a cell', () => {
    const p = new THREE.Vector3();
    let far = 0;
    let all = 0;
    for (let i = 0; i < body.count; i += 37) {
      p.fromBufferAttribute(body, i);
      if (p.y < 0) continue;
      all++;
      const off = Math.min(...boxes.map(({ center, half }) => new THREE.Box3(center.clone().sub(half), center.clone().add(half)).distanceToPoint(p)));
      if (off > 6) far++;
    }
    expect(far / all).toBeLessThan(0.02);
    // and no box's corner over the water stands out of the body farther than a cell's own does (half its diagonal, 7.8 m, and the body's cell)
    let worst = 0;
    for (const { center, half } of boxes) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      p.set(center.x + x * half.x, center.y + y * half.y, center.z + z * half.z);
      // a wall's end deep in its cliff is left open where nothing ever sees or meets it
      if (p.y < 0 || solid(p.x, p.y, p.z) <= 0 || (form.walls ?? []).some(({ from }) => Math.abs(p.x - from) < 20)) continue;
      let near = Infinity;
      for (let i = 0; i < body.count; i += 3) near = Math.min(near, (body.getX(i) - p.x) * (body.getX(i) - p.x) + (body.getY(i) - p.y) * (body.getY(i) - p.y) + (body.getZ(i) - p.z) * (body.getZ(i) - p.z));
      worst = Math.max(worst, Math.sqrt(near));
    }
    expect(worst).toBeLessThan(12);
  });

  it('faces outwards', () => {
    const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let out = 0;
    let all = 0;
    for (let i = 0; i < body.count; i += 3 * 41) {
      a.fromBufferAttribute(body, i); b.fromBufferAttribute(body, i + 1); c.fromBufferAttribute(body, i + 2);
      n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
      if (!n.lengthSq()) continue;
      a.add(b).add(c).divideScalar(3);
      all++;
      if (solid(a.x + n.x * 2, a.y + n.y * 2, a.z + n.z * 2) > solid(a.x - n.x * 2, a.y - n.y * 2, a.z - n.z * 2)) out++;
    }
    expect(out / all).toBeGreaterThan(0.95);
  });
});
