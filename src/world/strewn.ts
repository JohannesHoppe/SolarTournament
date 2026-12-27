import * as THREE from 'three';
import { strayPixels } from './groundlod';

/**
 * Thousands of small things strewn over a wide ground (the Boneyard's boulders) or adrift in a hull (the bridge tower's rats), drawn as
 * instances in chunks: a chunk out of view is not drawn, and of the others only what is at least
 * a pixel of the picture as it is drawn, at the nearest it can lie. A phone's picture shows few
 * of them beyond some hundred meters. Looks only.
 */

/** One strewn thing: where it lies, and how large it is across at most (units). */
export interface Strewn {
  matrix: THREE.Matrix4;
  size: number;
}

/** How large (px) a thing has to show to be drawn. */
const SHOWS = 1;

/** A chunk of strewn things, the largest first, of which it draws those large enough to show. */
export class StrewnChunk extends THREE.LOD {
  /** The box round all of them, in its own frame. */
  readonly box = new THREE.Box3();
  /** Their sizes, falling (units). */
  sizes: readonly number[] = [];

  private static readonly eye = new THREE.Vector3();
  private static readonly inverse = new THREE.Matrix4();

  override copy(source: this, recursive?: boolean): this {
    // as any other object, its child with it (a LOD copies only its levels, which a chunk has none of)
    THREE.Object3D.prototype.copy.call(this, source, recursive);
    this.box.copy(source.box);
    this.sizes = source.sizes;
    return this;
  }

  override update(camera: THREE.Camera) {
    const mesh = this.children[0] as THREE.InstancedMesh;
    const { eye, inverse } = StrewnChunk;
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(this.matrixWorld).invert());
    const distance = this.box.distanceToPoint(eye);
    const projectionY = camera.projectionMatrix.elements[5];
    let [low, high] = [0, this.sizes.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (strayPixels(this.sizes[middle], distance, projectionY) >= SHOWS) low = middle + 1;
      else high = middle;
    }
    mesh.count = low;
    mesh.visible = low > 0;
  }
}

/** `things` as instances of `shape` in `material`, in `chunks` by `chunks` chunks over a square of half width `reach` (units). */
export function strewnChunks(shape: THREE.BufferGeometry, material: THREE.Material, things: readonly Strewn[], reach: number, chunks: number): THREE.Group {
  const cells = new Map<number, Strewn[]>();
  const cell = (at: number) => Math.min(chunks - 1, Math.max(0, Math.floor(((at + reach) / (2 * reach)) * chunks)));
  for (const thing of things) {
    const key = cell(thing.matrix.elements[12]) * chunks + cell(thing.matrix.elements[14]);
    const list = cells.get(key);
    if (list) list.push(thing);
    else cells.set(key, [thing]);
  }
  const group = new THREE.Group();
  for (const list of cells.values()) {
    list.sort((a, b) => b.size - a.size);
    const chunk = new StrewnChunk();
    const mesh = new THREE.InstancedMesh(shape, material, list.length);
    list.forEach(({ matrix }, k) => mesh.setMatrixAt(k, matrix));
    mesh.receiveShadow = true;
    // measured with all of them, before any is left out
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    chunk.box.copy(mesh.boundingBox!);
    chunk.sizes = list.map(({ size }) => size);
    group.add(chunk.add(mesh));
  }
  return group;
}
