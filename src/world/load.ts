import * as THREE from 'three';
import { randomDirection, setFromAxisAngle, setFromEuler } from '../detthree';
import { Randomizer } from '../random';
import { instancedOf } from '../view/instanced';
import { iceMaterial } from './ice';
import { createRock, ROCK_COUNT, rockGeometry, rockRecipe } from './rocks';

/**
 * What an open hold carries: ore as rocks of the Belt's iron-bearing and metallic kinds, ice as
 * blocks like the Rings' chunks, broken off along flat faces, in the very shapes, relief maps and materials the field's pieces have
 * (see world/rocks, world/ice), so a load looks like what it was mined from. Looks only: a hull
 * collides as its boxes.
 */
export type LoadKind = 'ore' | 'ice';

/** A place in a hold: its middle in the hull's frame and half the room a chunk has there (units). */
export interface LoadSpot {
  at: THREE.Vector3;
  half: THREE.Vector3;
}

/** How finely a chunk's mesh is cut (see rockGeometry): ice stands free in its straps, its outline seen; ore lies heaped behind bars. */
const DETAIL: Record<LoadKind, number> = { ice: 11, ore: 4 };
/** How many shapes a load draws on, a draw call each. */
const SHAPES = 3;
const X_AXIS = new THREE.Vector3(1, 0, 0);
/** The moons' ice is dirty and has flown long under dust: its color against the Rings' clean ice (linear RGB), so a block in full sun stays below white. */
const DIRTY_ICE = new THREE.Color(0.2, 0.235, 0.26);
/** How many faces a block of ice broke off along, and how deep they cut into its shape (shares of its reach there). */
const BREAKS = 7;
const BREAK_DEPTH: readonly [number, number] = [0.62, 0.82];
/** How far the old crust runs out into a fresh face, by how much of the shape (a share of its reach) broke off there. */
const BREAK_EDGE = 0.12;
/** How much of the sun comes through a block of dirty ice against the Rings' clear ice: a trace of blue. */
const DIRTY_THROUGH = 0.15;

/** The shapes a load is made of: ore is rock with metal in it, ice comes in any. */
const shapesOf = (kind: LoadKind) => Array.from({ length: ROCK_COUNT }, (_, i) => i).filter((i) => kind === 'ice' || rockRecipe(i).composition.metalness > 0).slice(0, SHAPES);

/**
 * A rock shape with flat faces where it broke off: whatever stands out over one of the planes is
 * drawn in along its own direction, so nothing folds and the relief map still fits what is left
 * of the old surface. The faces are marked `fracture`, which the pieces' material shows as fresh,
 * glassy breaks (see world/rocks, patchRelief).
 */
export function broken(geometry: THREE.BufferGeometry, seed: number): THREE.BufferGeometry {
  const r = new Randomizer(seed);
  const position = geometry.getAttribute('position');
  const half = geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const planes = Array.from({ length: BREAKS }, () => {
    const normal = randomDirection(new THREE.Vector3(), () => r.nextFloat());
    // the reach of the shape's ellipsoid towards the face
    return { normal, reach: normal.clone().multiply(half).length() * r.range(...BREAK_DEPTH) };
  });
  const cut = new Int8Array(position.count).fill(-1);
  // how fresh each corner shows: by how far the old surface stood out over the face, so the break's edge runs smoothly between the corners
  const freshness = new Float32Array(position.count);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    let share = 1;
    planes.forEach(({ normal, reach }, k) => {
      const out = point.dot(normal);
      freshness[i] = Math.max(freshness[i], Math.min(1, Math.max(0, 0.5 + (out / reach - 1) / BREAK_EDGE)));
      if (out * share > reach) [share, cut[i]] = [reach / out, k];
    });
    position.setXYZ(i, point.x * share, point.y * share, point.z * share);
  }
  geometry.computeVertexNormals();
  // every triangle with corners of its own, so a face keeps its flat normal up to its edge
  const index = geometry.index!;
  const chunk = geometry.toNonIndexed();
  const normals = chunk.getAttribute('normal');
  const fresh = new Float32Array(index.count);
  for (let i = 0; i < index.count; i++) {
    const corner = index.getX(i);
    fresh[i] = freshness[corner];
    if (cut[corner] < 0) continue;
    const { normal } = planes[cut[corner]];
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  chunk.setAttribute('fracture', new THREE.BufferAttribute(fresh, 1));
  chunk.computeBoundingBox();
  chunk.computeBoundingSphere();
  return chunk;
}

/** A block of dirty ice (see DIRTY_ICE, broken). */
function iceBlock(index: number): THREE.Mesh {
  const material = iceMaterial(index, true, true, DIRTY_THROUGH);
  material.color.multiply(DIRTY_ICE);
  return new THREE.Mesh(broken(rockGeometry(index, DETAIL.ice, true), index + 1), material);
}

const templates = new Map<LoadKind, THREE.Mesh[]>();

/** The meshes a load's chunks are instances of, made at the first load of its kind. */
function templatesOf(kind: LoadKind): THREE.Mesh[] {
  let made = templates.get(kind);
  if (!made) {
    made = shapesOf(kind).map((i) => (kind === 'ice' ? iceBlock(i) : createRock(i, DETAIL.ore, true)));
    templates.set(kind, made);
  }
  return made;
}

/**
 * A chunk in every spot, as large as its room takes it: ice rolled about its long side, which
 * lies along the hold, ore tumbled in any way. Chunks keep their shape's proportions, since a
 * relief map read on a stretched one would light it wrongly.
 */
export function load(kind: LoadKind, spots: readonly LoadSpot[], r: Randomizer): THREE.InstancedMesh[] {
  const shapes = templatesOf(kind);
  const placed: THREE.Matrix4[][] = shapes.map(() => []);
  const turn = new THREE.Quaternion();
  const bounds = new THREE.Box3();
  const size = new THREE.Vector3();
  const middle = new THREE.Vector3();
  for (const [k, { at, half }] of spots.entries()) {
    const shape = shapes[k % shapes.length];
    if (kind === 'ice') setFromAxisAngle(turn, X_AXIS, r.range(0, 2 * Math.PI));
    else setFromEuler(turn, r.range(0, 2 * Math.PI), r.range(0, 2 * Math.PI), r.range(0, 2 * Math.PI));
    const matrix = new THREE.Matrix4().makeRotationFromQuaternion(turn);
    // measured as it lies, then grown into its room about its own middle
    bounds.setFromBufferAttribute(shape.geometry.getAttribute('position').clone().applyMatrix4(matrix) as THREE.BufferAttribute);
    bounds.getSize(size);
    const scale = 2 * Math.min(half.x / size.x, half.y / size.y, half.z / size.z);
    bounds.getCenter(middle).multiplyScalar(-scale).add(at);
    placed[k % shapes.length].push(matrix.compose(middle, turn, size.setScalar(scale)));
  }
  return shapes.flatMap((shape, i) => (placed[i].length ? [instancedOf(shape, placed[i])] : []));
}
