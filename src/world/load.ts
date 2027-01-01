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
/** The moons' ice is dirty and has flown long under dust: its color against clean ice (linear RGB), so a block in full sun stays below white. */
const DIRTY_ICE = new THREE.Color(0.105, 0.118, 0.126);
/** How many faces a block of ice broke off along, and how deep they cut into its shape (shares of its reach there). */
const BREAKS = 7;
const BREAK_DEPTH: readonly [number, number] = [0.62, 0.82];
/** How far the old crust runs out into a fresh face, by how much of the shape (a share of its reach) broke off there. */
const BREAK_EDGE = 0.12;
/** How fresh a face still shows on a block that lay in the open since it was broken off: frosted, cracked and dusted over again, the relief map's ice half through, never bare glass. */
const STILL_FRESH = 0.45;
/** How much of the sun comes through a block of dirty ice against the Rings' clear ice: a trace of blue. */
const DIRTY_THROUGH = 0.15;

/** The shapes a load is made of: ore is rock with metal in it, ice comes in any. */
const shapesOf = (kind: LoadKind) => Array.from({ length: ROCK_COUNT }, (_, i) => i).filter((i) => kind === 'ice' || rockRecipe(i).composition.metalness > 0).slice(0, SHAPES);

/** A face a block broke off along: its normal and how far it lies from the block's middle. */
interface Break {
  normal: THREE.Vector3;
  reach: number;
}
/** How near an edge between two faces a corner is drawn onto it, in shares of its distance from the middle: half the mesh's spacing at the ice's detail. */
const TO_EDGE = 0.045;

/** Draws a corner on the face `own` onto the edge with whichever other face ends close by, so two faces meet in a straight line and not along the mesh's steps. */
function toEdge(point: THREE.Vector3, own: Break, planes: readonly Break[]) {
  let [nearest, to] = [TO_EDGE * point.length(), null as Break | null];
  for (const other of planes) {
    const along = own.normal.dot(other.normal);
    const lean = Math.sqrt(1 - along * along);
    if (other === own || lean < 0.2) continue;
    const off = Math.abs(other.reach - point.dot(other.normal)) / lean;
    if (off < nearest) [nearest, to] = [off, other];
  }
  if (!to) return;
  // within its own face, straight to the edge
  const along = own.normal.dot(to.normal);
  const share = (to.reach - point.dot(to.normal)) / (1 - along * along);
  point.addScaledVector(to.normal, share).addScaledVector(own.normal, -share * along);
}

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
    point.multiplyScalar(share);
    if (cut[i] >= 0) toEdge(point, planes[cut[i]], planes);
    position.setXYZ(i, point.x, point.y, point.z);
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
  }
  // a triangle wholly on the faces takes its own flat normal, whichever of two faces its corners were cut by
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const at = chunk.getAttribute('position');
  for (let i = 0; i < index.count; i += 3) {
    if ([0, 1, 2].some((k) => cut[index.getX(i + k)] < 0)) continue;
    [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(at, i + k));
    b.sub(a).cross(c.sub(a));
    if (b.lengthSq() < 1e-14) continue;
    b.normalize();
    for (let k = 0; k < 3; k++) normals.setXYZ(i + k, b.x, b.y, b.z);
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
  const block = broken(rockGeometry(index, DETAIL.ice, true), index + 1);
  const fresh = block.getAttribute('fracture');
  for (let i = 0; i < fresh.count; i++) fresh.setX(i, fresh.getX(i) * STILL_FRESH);
  return new THREE.Mesh(block, material);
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
