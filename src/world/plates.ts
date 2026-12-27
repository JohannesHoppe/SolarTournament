import * as THREE from 'three';
import type { Randomizer } from '../random';

/**
 * Armor built of plates: every plate a solid of its own standing out of the hull with a beveled
 * edge all round and a gap to the next, so a wall of a ship catches the light along its edges
 * and shows by its plates how large it is, however new and clean it is. Each plate takes a tone
 * a little lighter or darker than its neighbors (its vertex color), and its own piece of the
 * paint's texture. Looks only: a ship's boxes are what collides.
 */

/** Where plates are laid: a flat patch of hull as a frame (its origin, the ways along and up it, unit vectors) facing `along` × `up`. */
export interface Patch {
  at: THREE.Vector3;
  along: THREE.Vector3;
  up: THREE.Vector3;
}

/** A plate's outline on its patch (units): four corners against the clock seen from outside, from the lower left. */
export type Outline = readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
export const rect = (x0: number, y0: number, x1: number, y1: number): Outline => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** How a plate stands: how far out (units), how wide its bevel, its tone (1 the paint's own), and where on the paint's texture it lies (a shift in tiles). */
export interface PlateLook {
  lift: number;
  bevel: number;
  tone: number;
  shift: readonly [number, number];
}

/** One plate of `outline` on `patch`: its face and its four bevels, the paint's texture `tile` units a tile. */
export function plate(patch: Patch, outline: Outline, { lift, bevel, tone, shift }: PlateLook, tile: number): THREE.BufferGeometry {
  const out = new THREE.Vector3().crossVectors(patch.along, patch.up);
  const middle = [0, 1].map((k) => outline.reduce((sum, corner) => sum + corner[k], 0) / 4);
  // the face's corners, drawn in from the outline's by the bevel along both ways
  const face = outline.map(([x, y]) => [x + Math.sign(middle[0] - x) * bevel, y + Math.sign(middle[1] - y) * bevel] as const);
  const positions: number[] = [];
  const uvs: number[] = [];
  const corner = ([x, y]: readonly [number, number], z: number) => {
    const p = patch.at.clone().addScaledVector(patch.along, x).addScaledVector(patch.up, y).addScaledVector(out, z);
    positions.push(p.x, p.y, p.z);
    uvs.push(x / tile + shift[0], y / tile + shift[1]);
  };
  const quad = (a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], d: readonly [number, number], low: number, high: number) => {
    for (const [p, z] of [[a, low], [b, low], [c, high], [a, low], [c, high], [d, high]] as const) corner(p, z);
  };
  quad(face[0], face[1], face[2], face[3], lift, lift);
  for (let k = 0; k < 4; k++) quad(outline[k], outline[(k + 1) % 4], face[(k + 1) % 4], face[k], 0, lift);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(positions.length).fill(tone), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** How a wall's plates are cut: the shortest and longest (units), the gap between two, how far they stand out, their bevel. */
export interface Cut {
  short: number;
  long: number;
  gap: number;
  lift: number;
  bevel: number;
}

/** What is left of the stretch `from` to `to` between the stretches of `free`. */
function open([from, to]: readonly [number, number], free: readonly (readonly [number, number])[]): [number, number][] {
  const left: [number, number][] = [];
  let at = from;
  for (const [a, b] of [...free].sort((p, q) => p[0] - q[0])) {
    if (b <= at || a >= to) continue;
    if (a > at) left.push([at, a]);
    at = b;
  }
  if (at < to) left.push([at, to]);
  return left;
}

/**
 * A strake of plates on `patch` between heights y0 and y1 from x0 to x1, their lengths from `r`,
 * none over a stretch of `free` (from, to: an opening, a sign, a rib), the plates ending at its edges.
 */
export function strake(r: Randomizer, patch: Patch, [x0, y0, x1, y1]: readonly [number, number, number, number], free: readonly (readonly [number, number])[], cut: Cut, tile: number): THREE.BufferGeometry[] {
  const plates: THREE.BufferGeometry[] = [];
  for (const [start, end] of open([x0, x1], free)) {
    let x = start;
    while (end - x > cut.short * 0.3) {
      const long = r.range(cut.short, cut.long);
      // the last plate takes what is left, never a sliver after it
      const to = end - x - long < cut.short ? end : x + long;
      const look = { lift: cut.lift * (r.nextFloat() < 0.15 ? 0.55 : 1), bevel: cut.bevel, tone: r.range(0.82, 1.12), shift: [r.nextFloat(), r.nextFloat()] as const };
      plates.push(plate(patch, rect(x + cut.gap / 2, y0 + cut.gap / 2, to - cut.gap / 2, y1 - cut.gap / 2), look, tile));
      x = to;
    }
  }
  return plates;
}

/** Four corners of a face of a hull (or of a block on it) in space, against the clock seen from outside; the face between them may be slightly wound. */
export type Face = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
/** The point of `face` at `u` along its first edge and `v` up from it (both 0 to 1). */
export function onFace([a, b, c, d]: Face, u: number, v: number): THREE.Vector3 {
  return a.clone().lerp(b, u).lerp(d.clone().lerp(c, u), v);
}

/** The plate over the stretch of `face` from (u0, v0) to (u1, v1), its outside lying in the face, its foot `cut.lift` under it; null where the face is too narrow there for one. */
export function platedStretch(face: Face, [u0, v0, u1, v1]: readonly [number, number, number, number], cut: Cut, tone: number, shift: readonly [number, number], tile: number): THREE.BufferGeometry | null {
  const corners = [onFace(face, u0, v0), onFace(face, u1, v0), onFace(face, u1, v1), onFace(face, u0, v1)] as const;
  const along = corners[1].clone().sub(corners[0]).add(corners[2]).sub(corners[3]).normalize();
  const out = along.clone().cross(corners[3].clone().sub(corners[0]).add(corners[2]).sub(corners[1])).normalize();
  const up = out.clone().cross(along);
  const at = corners.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(0.25).addScaledVector(out, -cut.lift);
  const inset = (value: number) => value - Math.sign(value) * (cut.gap / 2);
  const flat = corners.map((p) => p.clone().sub(at)).map((p) => [inset(p.dot(along)), inset(p.dot(up))] as const);
  const least = cut.bevel * 2 + 2;
  if (Math.min(flat[1][0] - flat[0][0], flat[2][0] - flat[3][0], flat[3][1] - flat[0][1], flat[2][1] - flat[1][1]) < least) return null;
  return plate({ at, along, up }, [flat[0], flat[1], flat[2], flat[3]], { lift: cut.lift, bevel: cut.bevel, tone, shift }, tile);
}

/**
 * Armor over a whole face: strakes between the heights of `rows` (shares of its height, lower and
 * upper edge), cut into plates of lengths from `r`, none over the stretches of `free` (shares of its length).
 */
export function skin(r: Randomizer, face: Face, rows: readonly (readonly [number, number])[], free: readonly (readonly [number, number])[], cut: Cut, tile: number): THREE.BufferGeometry[] {
  const plates: THREE.BufferGeometry[] = [];
  const long = (face[0].distanceTo(face[1]) + face[3].distanceTo(face[2])) / 2;
  for (const [v0, v1] of rows) {
    for (const [start, end] of open([0, 1], free)) {
      let u = start;
      while ((end - u) * long > cut.short * 0.3) {
        const step = r.range(cut.short, cut.long) / long;
        const to = (end - u - step) * long < cut.short ? end : u + step;
        const made = platedStretch(face, [u, v0, to, v1], cut, r.range(0.82, 1.12), [r.nextFloat(), r.nextFloat()], tile);
        if (made) plates.push(made);
        u = to;
      }
    }
  }
  return plates;
}

/** `count` strakes of the same height over a face. */
export const evenRows = (count: number) => Array.from({ length: count }, (_, k) => [k / count, (k + 1) / count] as const);

/** The faces of a block between two outlines of the same number of corners, `foot` and `top`, both against the clock seen from above: its sides, each from the foot up. */
export function sides(foot: readonly THREE.Vector3[], top: readonly THREE.Vector3[]): Face[] {
  return foot.map((a, k) => [a, foot[(k + 1) % foot.length], top[(k + 1) % foot.length], top[k]] as const);
}

/** An outline of a hull's block at the height `y`: `wide` to each side, from `fore` (towards -z) to `aft`, its two fore corners cut off by `nose` and its two aft ones by `heel` (units), so a block between two of them stands faceted, never as a crate. */
export interface Storey {
  y: number;
  wide: number;
  fore: number;
  aft: number;
  nose: number;
  heel: number;
}
/** The eight corners of a storey drawn in by `under`, against the clock seen from above: the face after corner 0 is the flank at +x, then the cut corner, the front (2), the cut corner, the flank at -x (4), the cut corner, the stern (6), the cut corner. */
export function storeyCorners({ y, wide, fore, aft, nose, heel }: Storey, under = 0): THREE.Vector3[] {
  const [w, f, a] = [wide - under, fore + under, aft - under];
  return [[w, a - heel], [w, f + nose], [w - nose, f], [nose - w, f], [-w, f + nose], [-w, a - heel], [heel - w, a], [w - heel, a]].map(([x, z]) => new THREE.Vector3(x, y, z));
}

/** Faces as plain quads, for the structure under the armor. */
export function quads(faces: readonly Face[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry().setFromPoints(faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(faces.length * 12).fill(0), 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** A mesh's geometry from its corners' places, their normals and its faces' corners. */
export function indexed(positions: Float32Array, normals: Float32Array, index: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}
