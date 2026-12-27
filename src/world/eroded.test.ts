import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { erodedBody, erodedBoxes, erodedLevels, erodedSolid, type ErodedForm } from './eroded';
import { setPictureHeight, TOLERANCE } from './groundlod';
import { ICE_CELL, ICE_FORMS } from './crack';
import { EROSIONS } from './throat';

/** Rock washed out of a bank is struck where it is seen: its boxes and its body come from one solid. */
describe.each([...EROSIONS.map(({ form }) => [form.seed, form, 9] as const), ...ICE_FORMS.map((form) => [form.seed, form, ICE_CELL] as const)])('the rock or ice %i', (_seed, form, cell) => {
  const solid = erodedSolid(form);
  const boxes = erodedBoxes(form, cell);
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
      if (off > (2 / 3) * cell) far++;
    }
    expect(far / all).toBeLessThan(0.02);
    // and no box's corner over the water stands out of the body farther than a cell's own does (half its diagonal and the body's cell)
    let worst = 0;
    const limit = 0.866 * cell + 4.3;
    const points = body.array;
    for (const { center, half } of boxes) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      p.set(center.x + x * half.x, center.y + y * half.y, center.z + z * half.z);
      // a wall's end deep in its cliff is left open where nothing ever sees or meets it
      if (p.y < 0 || solid(p.x, p.y, p.z) <= 0 || (form.walls ?? []).some(({ from }) => Math.abs(p.x - from) < 20)) continue;
      let near = Infinity;
      // near enough is enough: the search ends there
      for (let i = 0; i < points.length && near > limit * limit; i += 3) {
        const [dx, dy, dz] = [points[i] - p.x, points[i + 1] - p.y, points[i + 2] - p.z];
        near = Math.min(near, dx * dx + dy * dy + dz * dz);
      }
      worst = Math.max(worst, Math.sqrt(near));
    }
    expect(worst).toBeLessThan(limit);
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

describe('a body in levels of detail', () => {
  const form: ErodedForm = { seed: 5, plates: [{ x: 0, y: 0, z: 0, wide: 40, thick: 14, high: 70, lean: [0.3, 0.1] }] };
  const lod = erodedLevels(form, (body) => new THREE.Mesh(body.scale(20, 20, 20), new THREE.MeshBasicMaterial()));
  const faces = lod.levels.map(({ object }) => (object as THREE.Mesh).geometry.getAttribute('position').count / 3);
  const camera = new THREE.PerspectiveCamera(60, 2, 1, 1e6);
  const drawnAt = (distance: number) => {
    camera.position.set(0, 0, lod.box.max.z + distance);
    camera.updateMatrixWorld();
    lod.update(camera);
    expect(lod.levels.filter(({ object }) => object.visible)).toHaveLength(1);
    return lod.getCurrentLevel();
  };

  it('draws a quarter of the faces from level to level, all in one material', () => {
    expect(faces).toHaveLength(3);
    for (let i = 1; i < 3; i++) expect(faces[i]).toBeLessThan(0.4 * faces[i - 1]);
    expect(new Set(lod.levels.map(({ object }) => (object as THREE.Mesh).material)).size).toBe(1);
  });

  it('draws a coarser level only once a cell of it shows within a pixel', () => {
    expect(lod.errors.map((error) => error / TOLERANCE)).toEqual([0, 6 * 20, 12 * 20]);
  });

  it('whole up close, coarser the farther away, and nearer by on a picture of fewer lines', () => {
    expect(drawnAt(0)).toBe(0);
    expect(drawnAt(400_000)).toBe(2);
    const reach = lod.errors[1] * 720 * camera.projectionMatrix.elements[5] / 2;
    expect(drawnAt(reach * 0.5)).toBe(0);
    setPictureHeight(309);
    try {
      expect(drawnAt(reach * 0.5)).toBeGreaterThan(0);
    } finally {
      setPictureHeight(1440);
    }
  });
});
