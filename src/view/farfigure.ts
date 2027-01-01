import * as THREE from 'three';
import { linearOf } from '../srgb';

/**
 * A figure as it is seen from across a room: its points gathered in cells of a few centimeters,
 * every point of a cell become one, all its parts one shape that carries its pictures' colors on
 * its points. One draw call and a fraction of the faces, for whoever stands so far off that a
 * cell shows as about a pixel (see view/crowd). Looks only.
 */

/** A part of a figure: its shape in the figure's frame, and what it is painted with. */
export interface FigurePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** A picture's color at (u, v), in linear light, with how solid it is there (0 to 1), written into `out`. */
export type Reader = (u: number, v: number, out: THREE.Vector4) => void;

/** The edge (px) a part's picture is read at: a cell of a figure covers several of its texels. */
const READ_SIZE = 256;

/** The picture of `texture` as a reader (Node has no canvas to read one with: tests hand in their own). */
export function readerOf(texture: THREE.Texture): Reader {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = READ_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(texture.image as CanvasImageSource, 0, 0, READ_SIZE, READ_SIZE);
  const { data } = context.getImageData(0, 0, READ_SIZE, READ_SIZE);
  const texel = (at: number) => Math.min(READ_SIZE - 1, Math.floor((at - Math.floor(at)) * READ_SIZE));
  return (u, v, out) => {
    const at = (texel(texture.flipY ? 1 - v : v) * READ_SIZE + texel(u)) * 4;
    out.set(linearOf(data[at]), linearOf(data[at + 1]), linearOf(data[at + 2]), data[at + 3] / 255);
  };
}

/** Whether a part is glass: seen from across a room there is nothing of it to see. */
const seeThrough = (material: THREE.Material) => material.transparent && !material.alphaTest;
/** Whether a part is the clothes, which take each member's tint (see view/crowd). */
export const isCloth = (material: THREE.Material) => /_(cloth|garb)$/.test(material.name);

/** One cell: its points summed up (position, normal, idle shares, how many), and the outermost faces that meet in it (color, how much of it is cloth, how many). */
interface Cell {
  index: number;
  sum: Float64Array;
  paint: Float64Array;
  /** The bones its first point hangs on and their shares, in a rigged figure. */
  bones?: readonly [THREE.Vector4, THREE.Vector4];
  /** How far out along the cell's normal its farthest face lies that looks out as the cell does. */
  top: number;
}
const POINTS = 8;
const FACES = 4;
/** A face lies outermost in a cell if it looks out as the cell does (the cosine between the two at least), and no deeper under the farthest out of those than this share of the cell. */
const DEEP = 0.12;
const OUTWARD = 0.3;

/**
 * `parts` as one shape whose points stand no closer than cells of `cell` (in the figure's units):
 * its points' places, normals and idle shares (`idleArm`, `idleChest`) each cell's mean, their
 * colors (linear) and whether they are clothes (`cloth`) from the outermost faces in the cell
 * alone, so no mouth's inside shows on a cheek and no waistcoat through its jacket. A picture is
 * read in the middle of each face: at a face's corner, on the edge of its patch of the picture,
 * lies what is painted beside the patch. A face cut out of its picture (a lock of hair) is left out
 * where the picture is empty. A rigged figure's cell hangs on the bones of its first point.
 */
export function farFigure(parts: readonly FigurePart[], cell: number, read: (texture: THREE.Texture) => Reader = readerOf): THREE.BufferGeometry {
  const cells = new Map<string, Cell>();
  /** Every face that shows: the cells of its corners, its middle, its color, and whether it is cloth. */
  const shown: { met: readonly Cell[]; middle: THREE.Vector3; out: THREE.Vector3; color: THREE.Vector4; cloth: number }[] = [];
  const [p, q, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const { geometry, material } of parts) {
    if (seeThrough(material)) continue;
    const { map, color: paint, alphaTest } = material as THREE.MeshStandardMaterial;
    const reader = map?.image ? read(map) : null;
    const cloth = isCloth(material) ? 1 : 0;
    const { position, normal, uv, idleArm, idleChest, skinIndex, skinWeight } = geometry.attributes;
    const index = geometry.index;
    const own: Cell[] = [];
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const key = `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
      let at = cells.get(key);
      if (!at) cells.set(key, (at = { index: cells.size, sum: new Float64Array(POINTS + 1), paint: new Float64Array(FACES + 1), top: -Infinity }));
      if (skinIndex) at.bones ??= [new THREE.Vector4().fromBufferAttribute(skinIndex as THREE.BufferAttribute, i), new THREE.Vector4().fromBufferAttribute(skinWeight as THREE.BufferAttribute, i)];
      own.push(at);
      const values = [x, y, z, normal.getX(i), normal.getY(i), normal.getZ(i), idleArm?.getX(i) ?? 0, idleChest?.getX(i) ?? 0, 1];
      for (let k = 0; k < values.length; k++) at.sum[k] += values[k];
    }
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const color = new THREE.Vector4(1, 1, 1, 1);
      if (reader && uv) reader((uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3, color);
      if (alphaTest && color.w < alphaTest) continue;
      color.set(color.x * paint.r, color.y * paint.g, color.z * paint.b, 1);
      p.fromBufferAttribute(position, a);
      q.fromBufferAttribute(position, b);
      r.fromBufferAttribute(position, c);
      const middle = new THREE.Vector3().add(p).add(q).add(r).divideScalar(3);
      const out = new THREE.Vector3().crossVectors(q.sub(p), r.sub(p)).normalize();
      shown.push({ met: [own[a], own[b], own[c]], middle, out, color, cloth });
    }
  }

  // the outermost faces paint a cell; one that has none (a thread, a sheet's two sides) takes all of its
  const all = [...cells.values()];
  /** How far out a face lies in a cell, along the cell's normal; -Infinity for one that looks another way. */
  const height = ({ sum }: Cell, { middle, out }: (typeof shown)[number]) => {
    p.set(sum[3], sum[4], sum[5]).normalize();
    return out.dot(p) < OUTWARD ? -Infinity : middle.dot(p);
  };
  for (const face of shown) for (const at of face.met) at.top = Math.max(at.top, height(at, face));
  for (const face of shown) {
    const values = [face.color.x, face.color.y, face.color.z, face.cloth, 1];
    for (const at of face.met) {
      if (at.top > -Infinity && height(at, face) < at.top - DEEP * cell) continue;
      for (let k = 0; k < values.length; k++) at.paint[k] += values[k];
    }
  }

  // two faces over the same three cells (the two sides of a sleeve grown thin) are one
  const faces = new Map<string, number[]>();
  for (const { met } of shown) {
    const corners = met.map((at) => at.index);
    if (new Set(corners).size < 3) continue;
    const key = [...corners].sort((m, n) => m - n).join();
    if (!faces.has(key)) faces.set(key, corners);
  }
  const mean = (of: 'sum' | 'paint', from: number, size: number) => {
    const values = new Float32Array(all.length * size);
    for (const at of all) {
      const count = at[of][of === 'sum' ? POINTS : FACES] || 1;
      for (let k = 0; k < size; k++) values[at.index * size + k] = at[of][from + k] / count;
    }
    return new THREE.BufferAttribute(values, size);
  };
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', mean('sum', 0, 3));
  shape.setAttribute('normal', mean('sum', 3, 3));
  shape.normalizeNormals();
  shape.setAttribute('color', mean('paint', 0, 3));
  shape.setAttribute('idleArm', mean('sum', 6, 1));
  shape.setAttribute('idleChest', mean('sum', 7, 1));
  shape.setAttribute('cloth', mean('paint', 3, 1));
  if (all.every((at) => at.bones)) {
    shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(all.flatMap((at) => at.bones![0].toArray()), 4));
    shape.setAttribute('skinWeight', new THREE.Float32BufferAttribute(all.flatMap((at) => at.bones![1].toArray()), 4));
  }
  shape.setIndex([...faces.values()].flat());
  return shape;
}
