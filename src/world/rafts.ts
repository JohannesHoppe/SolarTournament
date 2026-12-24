import * as THREE from 'three';
import { Noise } from './noise';
import type { Raft } from './europa';

/**
 * How Europa's broken ice looks: ice breaks as glass does, in shallow scoops that meet in sharp
 * ridges (`scoops`), and the rafts of its chaos terrain stand as blocks of it on the ground, their
 * sides sheer and broken (`raftBlocks`). Looks only: a ship meets the ground's relief (see chaosAt
 * in world/europa), whose rafts fall off over some 12 m, too soft for a fresh break on the ground's
 * grid of 25 m; the block's side stands within that fall, and what of it lies outside is the scree
 * at the block's foot.
 */

/** A scoop's cell along the face and up it (units: 35 m and 22 m), and how much deeper the middle of one lies than its rim. */
const SCOOP = [700, 440] as const;
const HOLLOW = 0.8;
const cells = new Noise(6012);
/**
 * How deep a broken face of ice lies back at (along, up) (units on the face; `face` tells one
 * face from the next), from 0 to 1: every cell holds a hollow about a point of its own, and
 * where two meet the shallower stands, so sharp ridges run between them.
 */
export function scoops(along: number, up: number, face: number): number {
  const u = along / SCOOP[0];
  const v = up / SCOOP[1];
  const [ci, cj] = [Math.floor(u), Math.floor(v)];
  let depth = 0;
  for (let i = ci - 1; i <= ci + 1; i++) {
    for (let j = cj - 1; j <= cj + 1; j++) {
      const du = u - i - 0.5 - 0.4 * cells.sample(i + 0.5, j + 0.5, face + 0.3);
      const dv = v - j - 0.5 - 0.4 * cells.sample(i + 0.5, j + 0.5, face + 7.3);
      const own = 0.65 + 0.35 * cells.sample(i + 0.5, j + 0.5, face + 13.3);
      depth = Math.max(depth, own - HOLLOW * (du * du + dv * dv));
    }
  }
  return depth;
}

/**
 * How deep a cliff of ice is broken back at (along, up) on its `face`, from 0 to 1: its scoops,
 * and through them notches that run down it from lip to foot, some 20 to 50 m apart, wandering,
 * where it split along its cracks.
 */
export function cliff(along: number, up: number, face: number): number {
  const wander = 0.5 * cells.sample(up / 500, along / 2600, face + 17.7);
  const notch = 1 - Math.min(1, 4.5 * Math.abs(cells.sample(along / 620 + wander, up / 4000, face + 23.1)));
  return 0.55 * scoops(along, up, face) + 0.45 * notch;
}
/**
 * The light a face of ice broken `depth` deep (see cliff) gives back at `color`: all of it on a
 * ridge, down in a hollow a third of the red and most of the blue, as light that goes into ice comes out blue.
 */
export function hollowed(depth: number, color: THREE.Color): THREE.Color {
  const lit = 1 - 0.75 * Math.min(1, Math.max(0, (depth - 0.15) / 0.6));
  color.r *= lit;
  color.g *= 0.22 + 0.78 * lit;
  color.b *= 0.42 + 0.58 * lit;
  return color;
}

/** The land the rafts stand on: its height at (x, z) without them, and how much of a raft's height it lets stand there (0 to 1). */
export interface RaftGround {
  plain(x: number, z: number): number;
  share(x: number, z: number): number;
}
/** The block's side lies between these inside its raft's edge (units: 2 to 9 m, where the relief falls off), scooped between them. */
const SIDE = [30, 200] as const;
/** Its corners are broken off up to this much deeper (units, 5 m). */
const CORNER = 100;
/** Its top lies this far over the relief's (units, 1.5 m), so the ground under it never shows through, its ice uneven by up to ROUGH under that (0.9 m). */
const LIFT = 30;
const ROUGH = 18;
/** Its foot stands this deep in the ground (units, 10 m). */
const FOOT = 200;
/** The grid of its sides (units: 6.5 m along) and its rows from the foot to the lip; the rings of its top as shares of the way to its middle. */
const STEP = 130;
const ROWS = 7;
const RINGS = [0.12, 0.45] as const;
/** The rafts drawn together (units, 700 m): out of view, none of them is drawn. */
const CHUNK = 14000;
/** A raft under this share of its height is left to the ground's own relief. */
const STANDING = 0.3;

/** The lines of one raft's block: each row a closed loop of `around` points from the foot up over the lip to the rings of its top, and its middle. */
function blockOf(raft: Raft, ground: RaftGround, face: number, position: number[], tone: number[], index: number[]) {
  const { x, z, c, s, hu, hv } = raft;
  const [nu, nv] = [Math.max(3, Math.round((2 * hu) / STEP)), Math.max(3, Math.round((2 * hv) / STEP))];
  const around = 2 * (nu + nv);
  const first = position.length / 3;
  const top = (du: number, dv: number) => {
    const [px, pz] = [x + du * c - dv * s, z + du * s + dv * c];
    return ground.plain(px, pz) + (raft.rise + raft.leanU * du + raft.leanV * dv) * ground.share(px, pz) + LIFT;
  };
  const put = (du: number, y: number, dv: number, shade: number) => {
    position.push(x + du * c - dv * s, y, z + du * s + dv * c);
    tone.push(shade);
  };
  const sizes = [nu, nv, nu, nv];
  // the four sides in turn: a point of the rim, how far along the whole way round it lies, and inwards from there
  const rim: { du: number; dv: number; iu: number; iv: number; at: number }[] = [];
  let at = 0;
  for (let side = 0; side < 4; side++) {
    const long = side % 2 ? hv : hu;
    for (let k = 0; k < sizes[side]; k++) {
      const run = -1 + (2 * k) / sizes[side];
      const along = side < 2 ? run : -run;
      const [du, dv] = side % 2 ? [side === 1 ? hu : -hu, along * hv] : [along * hu, side === 0 ? -hv : hv];
      // a corner goes in on both sides, the points beside it on their own
      const corner = k === 0;
      rim.push({ du, dv, iu: side % 2 || corner ? -Math.sign(du) : 0, iv: side % 2 === 0 || corner ? -Math.sign(dv) : 0, at: at + (run + 1) * long });
    }
    at += 2 * long;
  }
  const height = (du: number, dv: number) => top(du, dv);
  for (let row = 0; row < ROWS; row++) {
    const up = row / (ROWS - 1);
    for (const { du, dv, iu, iv, at: way } of rim) {
      const lip = height(du, dv);
      const foot = Math.min(lip, ground.plain(x + du * c - dv * s, z + du * s + dv * c)) - FOOT;
      const y = foot + (lip - foot) * up;
      const deep = cliff(way, y, face);
      const back = SIDE[0] + (SIDE[1] - SIDE[0]) * Math.min(1, deep * 1.1 + 0.15 * up) + CORNER * Math.max(0, 1 - (hu - Math.abs(du) + hv - Math.abs(dv)) / 400) * (0.5 + 0.5 * cells.sample(way / 300, y / 500, face + 5.1));
      put(du + iu * back, y - (row === ROWS - 1 ? ROUGH * deep : 0), dv + iv * back, Math.max(0.05, deep));
    }
  }
  for (const ring of RINGS) {
    for (const { du, dv, iu, iv } of rim) {
      const [pu, pv] = [(du + iu * SIDE[1]) * (1 - ring), (dv + iv * SIDE[1]) * (1 - ring)];
      put(pu, height(pu, pv) - ROUGH * (0.5 + 0.5 * cells.sample((x + pu) / 260, 3.7, (z + pv) / 260)), pv, 0);
    }
  }
  put(0, height(0, 0), 0, 0);
  const rows = ROWS + RINGS.length;
  for (let row = 0; row < rows - 1; row++) {
    for (let k = 0; k < around; k++) {
      const [a, b] = [first + row * around + k, first + row * around + ((k + 1) % around)];
      index.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const last = first + (rows - 1) * around;
  for (let k = 0; k < around; k++) index.push(last + k, first + rows * around, last + ((k + 1) % around));
}

/**
 * The blocks of `rafts` on `ground`, in chunks drawn only where they are in view, in the
 * ground's own `material`; `paint` gives each point its tone from where it stands and how broken
 * the ice is there (0 on the top, up to 1 in the deepest scoop of a side). Flat faces, so every
 * ridge between two scoops is sharp.
 */
export function raftBlocks(rafts: readonly Raft[], ground: RaftGround, material: THREE.Material, paint: (x: number, z: number, broken: number, color: THREE.Color) => void, dress: (geometry: THREE.BufferGeometry) => THREE.BufferGeometry): THREE.Group {
  const chunks = new Map<string, { position: number[]; tone: number[]; index: number[] }>();
  rafts.forEach((raft, k) => {
    if (raft.rise * ground.share(raft.x, raft.z) < STANDING * raft.rise) return;
    const key = `${Math.floor(raft.x / CHUNK)}:${Math.floor(raft.z / CHUNK)}`;
    let chunk = chunks.get(key);
    if (!chunk) chunks.set(key, (chunk = { position: [], tone: [], index: [] }));
    blockOf(raft, ground, 20 * k, chunk.position, chunk.tone, chunk.index);
  });
  const group = new THREE.Group();
  const color = new THREE.Color();
  for (const { position, tone, index } of chunks.values()) {
    const joined = new THREE.BufferGeometry();
    joined.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    const colors = new Float32Array(tone.length * 3);
    tone.forEach((broken, i) => {
      paint(position[3 * i], position[3 * i + 2], broken, color);
      color.toArray(colors, 3 * i);
    });
    joined.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    joined.setIndex(index);
    const flat = joined.toNonIndexed();
    flat.computeVertexNormals();
    const mesh = new THREE.Mesh(dress(flat), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
