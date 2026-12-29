import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { StrayLOD, TOLERANCE } from './groundlod';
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

/**
 * A plate of ice broken off a wall: its foot (m), its half width, its half thickness, its length from
 * foot to top, how far it leans in x and z for every meter it rises, and how far its broad face is
 * turned from looking along x.
 */
export interface Plate { x: number; y: number; z: number; wide: number; thick: number; high: number; lean: readonly [number, number]; turn?: number }

/**
 * A spire of ice, what is left where the ice around it turned to vapor in the sun: its middle (m), its
 * half width at the foot, its height, how far its tip stands off its foot in x and z; `blunt` from
 * 0, a needle, to 1, a stump.
 */
export interface Spire { x: number; z: number; wide: number; high: number; lean?: readonly [number, number]; blunt?: number }

/** What stands together at one place, the water's surface (or the ground) at y 0 (m); `seed` tells its breaks from another's. */
export interface ErodedForm { seed: number; spires?: readonly Spire[]; walls?: readonly Wall[]; stacks?: readonly Stack[]; plates?: readonly Plate[]; blocks?: readonly Block[] }

/** 1 m in units. */
const METER = 20;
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

/** A plate's own axes: up along it, through its broad face, across it. */
function plateAxes({ lean, turn = 0 }: Plate) {
  const up = new THREE.Vector3(lean[0], 1, lean[1]).normalize();
  const through = new THREE.Vector3(1, 0, turn);
  through.addScaledVector(up, -through.dot(up)).normalize();
  return { up, through, across: new THREE.Vector3().crossVectors(up, through) };
}
/** How deep a plate's foot is sunk in the rubble it stands in (m). */
const SUNK = 34;
/** A plate cleaves flat along its broad faces and breaks in steps along its sides and its top; a layer of it has split off above a ragged line. */
function plateOf(plate: Plate, noise: Noise): Solid {
  const { x: at, y: foot, z: along, wide, thick, high } = plate;
  const { up, through, across } = plateAxes(plate);
  return (x, y, z) => {
    const [dx, dy, dz] = [x - at, y - foot, z - along];
    const s = dx * up.x + dy * up.y + dz * up.z;
    const t = dx * through.x + dy * through.y + dz * through.z;
    const v = dx * across.x + dy * across.y + dz * across.z;
    const far = Math.max(Math.abs(t) - thick, Math.abs(v) - (1.1 * wide + 0.135 * high), s - 1.12 * high, -SUNK - s);
    if (far > WORN + 4) return far;
    const side = Math.sign(v);
    // the breaks run in straight stretches from joint to joint, not in curves
    const jag = (value: number, stretch: number, row: number) => {
      const k = Math.floor(value / stretch);
      const share = value / stretch - k;
      const [a, b] = [noise.sample(k * 3.7, row, at), noise.sample((k + 1) * 3.7, row, at)];
      return a + (b - a) * Math.min(1, share * 2.5);
    };
    const edge = wide * (1.02 + 0.08 * jag(s, 64, 2.5 + side)) - 0.12 * side * s;
    const top = high * (0.94 + 0.16 * jag(v, 27, 8.5)) - 0.35 * Math.abs(v + 0.4 * wide);
    const split = high * (0.55 + 0.4 * jag(v, 33, 13.5));
    const face = s > split && t < 0 ? thick * 0.45 : thick;
    // shallow scoops in the broad faces, the grain of the break on its sides
    const scoop = 1.8 * Math.abs(noise.fractal(s / 45, t / 60, v / 45, 2));
    return both(both(Math.abs(t) - face + scoop, side * v - edge, 7), both(s - top, -SUNK - s, 7), 7);
  };
}

/** A spire: slender, its flanks sharp ribs with deep runnels between them that reach from its tip down into its foot, knobs where a harder layer held out longer, and close round its foot a low heap of what slid off. */
function spireOf({ x: at, z: across, wide, high, lean = [0, 0], blunt = 0 }: Spire, noise: Noise): Solid {
  return (x, y, z) => {
    const share = Math.min(1.2, Math.max(-0.3, y / high));
    const bend = share * Math.abs(share);
    const [dx, dz] = [x - at - lean[0] * bend, z - across - lean[1] * bend];
    const r = Math.sqrt(dx * dx + dz * dz);
    const left = Math.max(0, 1 - Math.max(0, share));
    const apron = Math.max(0, 1 - Math.max(0, y) / 10);
    // under the ground it stands in it widens on, so a slope never bares its underside
    const root = Math.max(0, -y) * 0.3;
    const core = wide * (0.34 * left + 0.66 * left * left * left + blunt * 0.3 * Math.sqrt(left)) + 1.8 * Math.sqrt(left);
    const far = Math.max(r - 1.5 * core - 0.45 * wide * apron * apron - 1.4 * root, y - high);
    if (far > WORN + 4) return far;
    // the ribs by the way round, read off a circle so they close on themselves, wandering a little on their way down
    const [u, v] = [dx / Math.max(r, 1), dz / Math.max(r, 1)];
    const rib = 1 - 2.6 * Math.abs(noise.sample(u * 1.9 + at * 0.37, 2.5 + y / 90, v * 1.9 + across * 0.37));
    const fine = 1 - 2.2 * Math.abs(noise.sample(u * 4.6 + at, 7.5 + y / 55, v * 4.6 + across));
    const knob = noise.sample(x / 40, y / 10, z / 40);
    const girth = core * (0.86 + 0.42 * rib + 0.16 * fine + 0.2 * knob) + 0.28 * wide * apron * apron * (1 + 0.3 * rib) + root;
    return both(0.8 * (r - girth), y - high + 0.8 * blunt * dx, 3);
  };
}

/** The form's distances to its surface (see Solid). */
export function erodedSolid(form: ErodedForm): Solid {
  const noise = new Noise(form.seed);
  const parts = [...(form.walls ?? []).map((wall) => wallOf(wall, noise)), ...(form.stacks ?? []).map((stack) => stackOf(stack, noise))];
  const plates = (form.plates ?? []).map((plate) => plateOf(plate, noise));
  const spires = (form.spires ?? []).map((spire) => spireOf(spire, noise));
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
    let d = parts.length ? standing(x, y, z) : Infinity;
    for (const plate of plates) d = Math.min(d, plate(x, y, z));
    for (const spire of spires) d = d === Infinity ? spire(x, y, z) : either(d, spire(x, y, z), 5);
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
export function erodedRoom({ walls = [], stacks = [], plates = [], spires = [], blocks = [] }: ErodedForm): THREE.Box3 {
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
  for (const plate of plates) {
    const { up, through, across } = plateAxes(plate);
    for (const s of [-SUNK - 4, plate.high * 1.12]) for (const t of [-1, 1]) for (const v of [-1, 1]) {
      room.expandByPoint(new THREE.Vector3(plate.x, plate.y, plate.z).addScaledVector(up, s).addScaledVector(through, t * (plate.thick + 6)).addScaledVector(across, v * (1.1 * plate.wide + 0.135 * plate.high + 6)));
    }
  }
  for (const { x, z, wide, high, lean = [0, 0], blunt = 0 } of spires) {
    // at its foot under the ground it is broader yet
    const r = wide * (2.2 + blunt) + 10;
    for (const share of [0, 1]) room.expandByPoint(new THREE.Vector3(x + lean[0] * share - r * (1 - share), ROOT, z + lean[1] * share - r * (1 - share))).expandByPoint(new THREE.Vector3(x + lean[0] * share + r * (1 - share), high + 6, z + lean[1] * share + r * (1 - share)));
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

/** The form as a piece of the field: its boxes in units about its largest's middle, which the piece is placed by; that middle in the form's frame (`parts` the boxes besides the largest, `cell` how fine, m). */
export function erodedPiece(form: ErodedForm, cell = 9): { middle: THREE.Vector3; half: THREE.Vector3; parts: ErodedBox[] } {
  const boxes = erodedBoxes(form, cell).map(({ center, half }) => ({ center: center.multiplyScalar(METER), half: half.multiplyScalar(METER) }));
  const middle = boxes[0].center.clone();
  boxes.forEach(({ center }) => center.sub(middle));
  return { middle, half: boxes[0].half, parts: boxes.slice(1) };
}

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
export function erodedBody(form: ErodedForm, cell = BODY_CELL): THREE.BufferGeometry {
  const job = { form, cell };
  const { position, normal } = baked.get(keyOf(job)) ?? bakeBody(job);
  baked.delete(keyOf(job));
  drawn.add(keyOf(job));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return geometry;
}

/** A body to bake: its form and its cell (m). */
export interface ErodedJob { form: ErodedForm; cell: number }
/** A body as arrays, to hand from a worker. */
export interface BodyArrays { position: Float32Array; normal: Float32Array }
const keyOf = ({ form, cell }: ErodedJob) => `${cell}:${JSON.stringify(form)}`;
/** The bodies a worker baked ahead (see world/erodedbake), each until it is drawn; and those drawn, which need none. */
const baked = new Map<string, BodyArrays>();
const drawn = new Set<string>();
/** Keeps a body baked ahead until it is drawn. */
export function keepBody(job: ErodedJob, body: BodyArrays) {
  if (needsBody(job)) baked.set(keyOf(job), body);
}
/** Whether a body is neither baked nor drawn yet. */
export const needsBody = (job: ErodedJob) => !baked.has(keyOf(job)) && !drawn.has(keyOf(job));

/** Bakes a body (see erodedBody). */
export function bakeBody({ form, cell }: ErodedJob): BodyArrays {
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
  const creased = toCreasedNormals(geometry, CREASE);
  return { position: creased.getAttribute('position').array as Float32Array, normal: creased.getAttribute('normal').array as Float32Array };
}

/** A body's levels: the cells of each as so many of the finest's. */
export const COARSER = [1, 2, 4];
/** The finest level's cell (m). */
export const BODY_CELL = 3;
/**
 * The form's body in levels of detail, each drawn once a cell of it shows no larger than a pixel of
 * the picture: an edge or a crack narrower than a cell is rounded off, which the eye sees long before
 * it sees a face moved. So a level counts as straying by TOLERANCE cells of its own (see
 * world/groundlod). `dressed` makes the mesh of a level from its body (m), colored and in the frame of its piece,
 * METER to the meter; all levels share the finest's material.
 */
export function erodedLevels(form: ErodedForm, dressed: (body: THREE.BufferGeometry) => THREE.Mesh, cell = BODY_CELL): StrayLOD {
  const lod = new StrayLOD();
  const [finest, ...coarser] = COARSER.map((times) => dressed(erodedBody(form, cell * times)));
  finest.geometry.computeBoundingBox();
  lod.box.copy(finest.geometry.boundingBox!);
  lod.errors = COARSER.map((times, level) => (level ? TOLERANCE * METER * cell * times : 0));
  for (const mesh of coarser) mesh.material = finest.material;
  [finest, ...coarser].forEach((mesh, level) => lod.addLevel(mesh, level));
  return lod;
}
