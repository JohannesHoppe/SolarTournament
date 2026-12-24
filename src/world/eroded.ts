import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Noise } from './noise';

/**
 * Rock as weather leaves it: walls of rock running out of a cliff, holed by the waves into arches,
 * arches whose crown has fallen, the stacks they leave standing, stumps, and the blocks that lie
 * where they fell. Every one is a field of distances to its surface, in meters (negative inside),
 * its beds standing out or worn back alike all the way through, and from that one field come both
 * the body drawn (`erodedBody`) and the boxes a ship meets (`erodedBoxes`), so it is struck where
 * it is seen. Integer hashing, polynomials and square roots only: alike on every browser.
 */
export type Solid = (x: number, y: number, z: number) => number;

/** The larger of two distances, their edge rounded over `k` (m): what lies in both. */
const both = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};
/** The smaller of two distances, their corner filled over `k` (m): what lies in either. */
const either = (a: number, b: number, k: number) => -both(-a, -b, k);
const step = (value: number, from: number, to: number) => THREE.MathUtils.smoothstep(value, from, to);

/** An opening the waves broke through a wall: its middle along the wall and its half width at the water, how high it stands, how far its crown lies to one side (all m). */
export interface Vault { x: number; wide: number; high: number; lean?: number }
/** A wall of rock from inside its cliff (`from`, x) out into the water (`to`), its half thickness, its top at its cliff and at its end, where its cliff's face stands, its openings (all m). */
export interface Wall { from: number; to: number; face: number; thick: number; top: readonly [number, number]; vaults?: readonly Vault[] }
/** A stack: its foot, its half width, its height, how far its top leans in x and z (all m). */
export interface Stack { x: number; z: number; wide: number; high: number; lean?: readonly [number, number] }
/** A fallen block: its middle and its half size (m), sunk or lying dry. */
export type Block = readonly [x: number, y: number, z: number, size: number];

/** What stands together at one place, the water's surface at y 0 (m); `seed` tells its breaks from another's. */
export interface ErodedForm { seed: number; walls?: readonly Wall[]; stacks?: readonly Stack[]; blocks?: readonly Block[] }

/** Rock lies under the water down to here (m), below the bed. */
const ROOT = -24;
/** Weather wears its surface in and out by no more than this (m). */
const WORN = 11;

function wallOf(wall: Wall, noise: Noise): Solid {
  const { from, to, face, thick, top, vaults = [] } = wall;
  const out = Math.sign(to - from);
  const long = Math.abs(to - from);
  return (x, y, z) => {
    // along the wall from inside its cliff, and how far still to the cliff's face
    const along = (x - from) * out;
    const near = 1 - step((x - face) * out, -10, 55);
    const middle = 13 * noise.sample(x / 70, 3.5, 0.5) * (1 - near);
    const off = Math.abs(z - middle);
    // thicker where it leaves its cliff and towards its foot, undercut at the waterline
    const foot = Math.max(0, 1 - y / 34);
    const cut = Math.max(0, 1 - Math.abs(y - 5) / 8);
    const half = thick * (1 + 0.3 * noise.sample(x / 48, 7.5, 0.5)) + 34 * near * near + 7 * foot * foot - 4 * cut;
    const share = Math.min(1, Math.max(0, along / long));
    const crest = top[0] + (top[1] - top[0]) * share + 9 * noise.fractal(x / 38, 1.5, 0.5, 2);
    let d = both(off - half, y - crest, 14);
    d = both(d, along - long + 6 * noise.sample(0.5, y / 30, 9.5), 18);
    for (const { x: at, wide, high, lean = 0 } of vaults) {
      const up = Math.max(0, y);
      // wider at both mouths than in its throat, its crown to one side of its middle
      const mouth = 1 + (0.22 * off) / Math.max(half, 1);
      const [a, b] = [wide * mouth, high * (0.9 + 0.1 * mouth)];
      const [u, v] = [(x - at - (lean * up) / high) / a, up / b];
      const r = Math.sqrt(u * u + v * v);
      d = both(d, (1 - r) * Math.min(a, b), 5);
    }
    return d;
  };
}

/** The upright joints a stack broke along: how many, each off its even turn and its even distance by chance. */
const JOINTS = 6;
function stackOf({ x: at, z: across, wide, high, lean = [0, 0] }: Stack, noise: Noise): Solid {
  const joints = Array.from({ length: JOINTS }, (_, k) => {
    // the sides' directions by a rational turn of the circle, no angle needed
    const t = (k + 0.5 + 0.35 * noise.sample(at + k * 7.3, 1.5, across)) / JOINTS;
    const q = 4 * t - 2;
    const [c, s] = Math.abs(q) <= 1 ? [1 - q * q, 2 * q] : [-(1 - (2 - Math.abs(q)) * (2 - Math.abs(q))), 2 * Math.sign(q) * (2 - Math.abs(q))];
    const n = Math.sqrt(c * c + s * s);
    return { nx: c / n, nz: s / n, off: 1 + 0.28 * noise.sample(at, k * 5.7, across), taper: 0.32 + 0.22 * noise.sample(at, k * 3.1 + 40, across) };
  });
  // from here on up one side's slab has fallen off
  const cap = 0.55 + 0.25 * noise.sample(at, 9.5, across);
  return (x, y, z) => {
    const share = Math.max(0, y) / high;
    const [dx, dz] = [x - at - lean[0] * share, z - across - lean[1] * share];
    // sheer sides leaning in towards the top, a foot of its own rubble, its top broken off aslant
    const foot = Math.max(0, 1 - y / 11);
    let r = -Infinity;
    joints.forEach(({ nx, nz, off, taper }, k) => (r = Math.max(r, nx * dx + nz * dz - wide * off * (1.3 - taper * share - (share > cap && k < 2 ? 0.45 : 0)))));
    r -= 4 * foot * foot;
    return both(r, y - high + 0.45 * dx - 0.2 * dz, 3);
  };
}

/** The form's distances to its surface (see Solid). */
export function erodedSolid(form: ErodedForm): Solid {
  const noise = new Noise(form.seed);
  const parts = [...(form.walls ?? []).map((wall) => wallOf(wall, noise)), ...(form.stacks ?? []).map((stack) => stackOf(stack, noise))];
  const blocks = form.blocks ?? [];
  const standing: Solid = (x, y, z) => {
    let d = Infinity;
    for (const part of parts) d = d === Infinity ? part(x, y, z) : either(d, part(x, y, z), 9);
    if (Math.abs(d) > WORN + 4) return d;
    // hard beds stand out and soft ones are worn back, dipping a little across the place; joints cut them upright
    const bed = y + 0.07 * x + 0.04 * z + 3 * noise.sample(x / 60, 0.5, z / 60);
    // a bed breaks off in a step, never a swell, and no two sides of a rock alike
    const ledge = 2.6 * (noise.sample(x / 26, bed / 11, z / 26) + 0.4 * noise.sample(x / 40, bed / 5, z / 40));
    const hard = Math.min(1, Math.max(-1, ledge));
    const joint = noise.fractal(x / 21, y / 75, z / 21, 2, true);
    const rough = noise.fractal(x / 10, y / 10, z / 10, 2);
    return d - 2.4 * hard + 3.4 * joint - 1.8 * rough;
  };
  return (x, y, z) => {
    let d = standing(x, y, z);
    for (const [bx, by, bz, size] of blocks) {
      // a block is a box turned any way, sharp where it broke, one corner gone
      const turn = noise.sample(bx, by, bz);
      const [dx, dy, dz] = [x - bx, y - by, z - bz];
      const [u, w] = [dx + turn * dz, dz - turn * dx];
      const v = dy + 0.35 * turn * dx;
      const n = Math.sqrt(1 + turn * turn);
      const box = Math.max(Math.abs(u) / n - size, Math.abs(w) / n - size * 0.72, Math.abs(v) - size * 0.62, (u + w + v) / (1.75 * n) - size * 0.72);
      d = Math.min(d, box);
    }
    return d;
  };
}

/** The room a form takes (m): its corners, deep into its cliffs and the bed. */
export function erodedRoom({ walls = [], stacks = [], blocks = [] }: ErodedForm): THREE.Box3 {
  const room = new THREE.Box3();
  for (const { from, to, thick, top } of walls) {
    const wide = thick * 1.3 + 34 + 16;
    room.expandByPoint(new THREE.Vector3(Math.min(from, to), ROOT, -wide)).expandByPoint(new THREE.Vector3(Math.max(from, to) + (to > from ? WORN : 0), Math.max(...top) + 18, wide));
    if (to < from) room.expandByPoint(new THREE.Vector3(to - WORN, 0, 0));
  }
  for (const { x, z, wide, high, lean = [0, 0] } of stacks) {
    const r = wide * 1.8 + 14;
    for (const share of [0, 1]) room.expandByPoint(new THREE.Vector3(x + lean[0] * share - r, ROOT, z + lean[1] * share - r)).expandByPoint(new THREE.Vector3(x + lean[0] * share + r, high + 14, z + lean[1] * share + r));
  }
  for (const [x, y, z, size] of blocks) room.expandByPoint(new THREE.Vector3(x - size * 2, ROOT, z - size * 2)).expandByPoint(new THREE.Vector3(x + size * 2, y + size * 2, z + size * 2));
  return room;
}

/** A solid's samples on a grid of `cell` (m) over its room. */
function sampled(form: ErodedForm, cell: number) {
  const solid = erodedSolid(form);
  const room = erodedRoom(form);
  const n = room.getSize(new THREE.Vector3()).divideScalar(cell).ceil();
  const [nx, ny, nz] = [n.x + 1, n.y + 1, n.z + 1];
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++) values[i++] = solid(room.min.x + l * cell, room.min.y + j * cell, room.min.z + k * cell);
  return { values, nx, ny, nz, min: room.min };
}

/** A box of a form (m): its middle and its half extents. */
export interface ErodedBox { center: THREE.Vector3; half: THREE.Vector3 }

/** The form as boxes (m), the largest first: its solid cells of `cell` joined into as few as grow out of them. */
export function erodedBoxes(form: ErodedForm, cell = 9): ErodedBox[] {
  const { values, nx, ny, nz, min } = sampled(form, cell);
  const full = (x: number, y: number, z: number) => values[x + nx * (y + ny * z)] < 0;
  const taken = new Uint8Array(values.length);
  const free = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= nx || y >= ny || z >= nz || taken[x + nx * (y + ny * z)] || !full(x, y, z)) return false;
    return true;
  };
  const boxes: ErodedBox[] = [];
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    if (!free(x, x, y, y, z, z)) continue;
    let [x1, y1, z1] = [x, y, z];
    while (free(x1 + 1, x1 + 1, y, y, z, z)) x1++;
    while (free(x, x1, y, y, z1 + 1, z1 + 1)) z1++;
    while (free(x, x1, y1 + 1, y1 + 1, z, z1)) y1++;
    for (let c = z; c <= z1; c++) for (let b = y; b <= y1; b++) for (let a = x; a <= x1; a++) taken[a + nx * (b + ny * c)] = 1;
    boxes.push({
      center: new THREE.Vector3(min.x + ((x + x1) / 2) * cell, min.y + ((y + y1) / 2) * cell, min.z + ((z + z1) / 2) * cell),
      half: new THREE.Vector3(((x1 - x + 1) / 2) * cell, ((y1 - y + 1) / 2) * cell, ((z1 - z + 1) / 2) * cell),
    });
  }
  const size = ({ half }: ErodedBox) => half.x * half.y * half.z;
  return boxes.sort((a, b) => size(b) - size(a));
}

/** Faces meeting at more than this stand in a sharp edge (radians). */
const CREASE = 0.6;
/** The sides of a cell, by the two axes each edge of it lies across. */
const AXES = [[0, 1, 2], [1, 2, 0], [2, 0, 1]] as const;

/** The form's body drawn (m), three points of its own to a face, a point in every cell of `cell` its surface runs through (a surface net): open where it ends in its cliff and under the bed. */
export function erodedBody(form: ErodedForm, cell = 3): THREE.BufferGeometry {
  const { values, nx, ny, nz, min } = sampled(form, cell);
  const stride = [1, nx, nx * ny];
  const size = [nx, ny, nz];
  const vertex = new Int32Array(values.length).fill(-1);
  const position: number[] = [];
  const index: number[] = [];
  const at = [0, 0, 0];
  for (at[2] = 0; at[2] < nz - 1; at[2]++) for (at[1] = 0; at[1] < ny - 1; at[1]++) for (at[0] = 0; at[0] < nx - 1; at[0]++) {
    const i = at[0] + nx * (at[1] + ny * at[2]);
    // the middle of where the surface cuts the cell's edges
    const sum = [0, 0, 0];
    let cuts = 0;
    for (const [a, b, c] of AXES) for (let k = 0; k < 4; k++) {
      const [sb, sc] = [k & 1, k >> 1];
      const from = i + sb * stride[b] + sc * stride[c];
      const [v0, v1] = [values[from], values[from + stride[a]]];
      if (v0 < 0 === v1 < 0) continue;
      sum[a] += v0 / (v0 - v1);
      sum[b] += sb;
      sum[c] += sc;
      cuts++;
    }
    if (!cuts) continue;
    vertex[i] = position.length / 3;
    position.push(min.x + (at[0] + sum[0] / cuts) * cell, min.y + (at[1] + sum[1] / cuts) * cell, min.z + (at[2] + sum[2] / cuts) * cell);
  }
  // a face of four cells round every edge the surface cuts, turned outwards
  for (at[2] = 0; at[2] < nz - 1; at[2]++) for (at[1] = 0; at[1] < ny - 1; at[1]++) for (at[0] = 0; at[0] < nx - 1; at[0]++) {
    const i = at[0] + nx * (at[1] + ny * at[2]);
    for (const [a, b, c] of AXES) {
      if (at[b] === 0 || at[c] === 0 || at[a] >= size[a] - 1) continue;
      const inside = values[i] < 0;
      if (inside === values[i + stride[a]] < 0) continue;
      const [p, q, r, s] = [vertex[i], vertex[i - stride[b]], vertex[i - stride[b] - stride[c]], vertex[i - stride[c]]];
      if (inside) index.push(p, q, r, p, r, s);
      else index.push(p, r, q, p, s, r);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return toCreasedNormals(geometry, CREASE);
}
