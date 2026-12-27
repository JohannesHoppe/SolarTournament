import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { updateProjection } from '../detthree';
import { setPictureHeight } from './groundlod';
import { StrewnChunk, strewnChunks } from './strewn';

describe('things strewn over a wide ground', () => {
  const things = Array.from({ length: 400 }, (_, k) => {
    const size = 10 + (k % 40) * 5;
    return { matrix: new THREE.Matrix4().makeScale(size / 2, size / 2, size / 2).setPosition(((k * 37) % 200) * 100 - 10000, 0, ((k * 53) % 200) * 100 - 10000), size };
  });
  const field = strewnChunks(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), things, 10000, 3);
  const camera = new THREE.PerspectiveCamera(60, 2, 1, 1e6);
  updateProjection(camera);
  const chunks = (root: THREE.Object3D) => root.children as StrewnChunk[];
  const drawn = (root: THREE.Object3D, at: THREE.Vector3) => {
    camera.position.copy(at);
    camera.updateMatrixWorld();
    root.updateMatrixWorld();
    return chunks(root).map((chunk) => {
      chunk.update(camera);
      const mesh = chunk.children[0] as THREE.InstancedMesh;
      return mesh.visible ? mesh.count : 0;
    });
  };
  const sum = (counts: number[]) => counts.reduce((a, b) => a + b, 0);

  it('keeps every one, in the chunk it lies in, and draws them all from close by on a fine screen', () => {
    setPictureHeight(1440);
    expect(chunks(field)).toHaveLength(9);
    expect(sum(chunks(field).map((chunk) => chunk.sizes.length))).toBe(400);
    expect(sum(drawn(field, new THREE.Vector3(0, 100, 0)))).toBe(400);
  });

  it('leaves out those smaller than a pixel, the fewer drawn the farther and the coarser the picture, none from very far', () => {
    setPictureHeight(309);
    const counts = [0, 20000, 60000, 1e6].map((y) => sum(drawn(field, new THREE.Vector3(0, y, 0))));
    expect(counts[1]).toBeLessThan(counts[0]);
    expect(counts[2]).toBeLessThan(counts[1]);
    expect(counts[3]).toBe(0);
    // what is drawn is at least a pixel, what is not is less, at the chunk's nearest point
    const at = new THREE.Vector3(0, 20000, 0);
    drawn(field, at);
    for (const chunk of chunks(field)) {
      const { count } = chunk.children[0] as THREE.InstancedMesh;
      const pixels = (size: number) => (size * (309 / 2) * camera.projectionMatrix.elements[5]) / chunk.box.distanceToPoint(at);
      if (count > 0) expect(pixels(chunk.sizes[count - 1])).toBeGreaterThanOrEqual(1);
      if (count < chunk.sizes.length) expect(pixels(chunk.sizes[count])).toBeLessThan(1);
    }
    setPictureHeight(1440);
  });

  it('is copied with what it needs to choose', () => {
    const at = new THREE.Vector3(0, 15000, 0);
    setPictureHeight(309);
    expect(drawn(field.clone(), at)).toEqual(drawn(field, at));
    setPictureHeight(1440);
  });
});
