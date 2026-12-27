import * as THREE from 'three';
import { Noise } from './noise';
import { hypot } from '../detmath';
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
  /** The rafts' height over it as the ground draws it where those `standing` are blocks (see chaosDrawn in world/europa). */
  chaos(x: number, z: number, standing: ReadonlySet<Raft>): number;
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
/** How finely a block is drawn: the grid of its sides (`step`, units along), its rows from the foot to the lip, the rings of its top as shares of the way to its middle. */
interface Detail {
  step: number;
  rows: number;
  rings: readonly number[];
}
/** Close by every scoop (9 m along); from FAR on (units, 1.1 km from a chunk's middle, so no block nearer than some 600 m) the outline and the light and dark of its sides, an eighth of the triangles. */
const NEAR: Detail = { step: 180, rows: 6, rings: [0.12, 0.45] };
const COARSE: Detail = { step: 480, rows: 3, rings: [0.2] };
const FAR = 22000;
/** The rafts drawn together (units, 700 m): out of view, none of them is drawn. */
const CHUNK = 14000;
/** A raft under this share of its height is left to the ground's own relief. */
const STANDING = 0.3;

/** The rafts that stand high enough on `ground` to be drawn as blocks. */
export const standingRafts = (rafts: readonly Raft[], ground: RaftGround): Raft[] => rafts.filter(({ x, z }) => ground.share(x, z) >= STANDING);

/** The lines of one raft's block: each row a closed loop of `around` points from the foot up over the lip to the rings of its top, and its middle. */
function blockOf(raft: Raft, ground: RaftGround, face: number, { step, rows: sides, rings }: Detail, position: number[], tone: number[], index: number[]) {
  const { x, z, corners } = raft;
  const first = position.length / 3;
  const height = (du: number, dv: number) => ground.plain(x + du, z + dv) + (raft.rise + raft.leanX * du + raft.leanZ * dv) * ground.share(x + du, z + dv) + LIFT;
  const put = (du: number, y: number, dv: number, shade: number) => {
    position.push(x + du, y, z + dv);
    tone.push(shade);
  };
  /** Each side: where it begins, the way along it and the way inwards from it, its length. */
  const edges = corners.map(([ax, az], k) => {
    const [bx, bz] = corners[(k + 1) % corners.length];
    const long = Math.max(1, hypot(bx - ax, bz - az));
    const [ex, ez] = [(bx - ax) / long, (bz - az) / long];
    return { ax: ax - x, az: az - z, ex, ez, nx: -ez, nz: ex, long };
  });
  // the sides in turn: a point of the rim, the way inwards from there, how far along the whole way round it lies, how far off the next corner
  const rim: { du: number; dv: number; iu: number; iv: number; at: number; corner: number }[] = [];
  let at = 0;
  edges.forEach(({ ax, az, ex, ez, nx, nz, long }, k) => {
    const before = edges[(k + edges.length - 1) % edges.length];
    const parts = Math.max(1, Math.round(long / step));
    for (let p = 0; p < parts; p++) {
      const run = (long * p) / parts;
      // a corner goes in from both its sides, a sharp one no farther than half again as deep
      const both = Math.max(0.6, 1 + nx * before.nx + nz * before.nz);
      const [iu, iv] = p ? [nx, nz] : [(nx + before.nx) / both, (nz + before.nz) / both];
      rim.push({ du: ax + ex * run, dv: az + ez * run, iu, iv, at: at + run, corner: Math.min(run, long - run) });
    }
    at += long;
  });
  const around = rim.length;
  for (let row = 0; row < sides; row++) {
    const up = row / (sides - 1);
    for (const { du, dv, iu, iv, at: way, corner } of rim) {
      const lip = height(du, dv);
      const foot = Math.min(lip, ground.plain(x + du, z + dv)) - FOOT;
      const y = foot + (lip - foot) * up;
      const deep = cliff(way, y, face);
      const back = SIDE[0] + (SIDE[1] - SIDE[0]) * Math.min(1, deep * 1.1 + 0.15 * up) + CORNER * Math.max(0, 1 - corner / 400) * (0.5 + 0.5 * cells.sample(way / 300, y / 500, face + 5.1));
      put(du + iu * back, y - (row === sides - 1 ? ROUGH * deep : 0), dv + iv * back, Math.max(0.05, deep));
    }
  }
  for (const ring of rings) {
    for (const { du, dv, iu, iv } of rim) {
      const [pu, pv] = [(du + iu * SIDE[1]) * (1 - ring), (dv + iv * SIDE[1]) * (1 - ring)];
      put(pu, height(pu, pv) - ROUGH * (0.5 + 0.5 * cells.sample((x + pu) / 260, 3.7, (z + pv) / 260)), pv, 0);
    }
  }
  put(0, height(0, 0), 0, 0);
  const rows = sides + rings.length;
  for (let row = 0; row < rows - 1; row++) {
    for (let k = 0; k < around; k++) {
      const [a, b] = [first + row * around + k, first + row * around + ((k + 1) % around)];
      index.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const last = first + (rows - 1) * around;
  for (let k = 0; k < around; k++) index.push(last + k, first + rows * around, last + ((k + 1) % around));
}

/** The turns the chunks of one ground take: how many there are, how often one was asked for its level, from which turn on the next may be built. */
interface Pace {
  chunks: number;
  turn: number;
  free: number;
}
const [eye, here] = [new THREE.Vector3(), new THREE.Vector3()];
/**
 * A chunk drawn coarse until the camera first comes near it, its near level built then, one chunk
 * a frame at most: all of them at once take most of a second, on a phone long enough for an
 * online round to take the browser for cut off (CUT_OFF_MS in net/session).
 */
class ChunkLOD extends THREE.LOD {
  constructor(
    private build: (() => THREE.Object3D) | null = null,
    private pace: Pace = { chunks: 1, turn: 0, free: 0 },
  ) {
    super();
  }

  /** The field places clones of its shapes: each brings its near level the same way. */
  override copy(source: this) {
    super.copy(source);
    [this.build, this.pace] = [source.build, source.pace];
    return this;
  }

  override update(camera: THREE.Camera) {
    const turn = ++this.pace.turn;
    if (this.build && turn >= this.pace.free && eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(here.setFromMatrixPosition(this.matrixWorld)) < FAR) {
      // every chunk is asked once a frame, so this many turns on it is the next frame
      this.pace.free = turn + this.pace.chunks;
      Object.assign(this.levels[0], { distance: FAR, hysteresis: 0.05 });
      this.addLevel(this.build(), 0);
      // the frame's matrices are done already, and its ground places its parts but once (see world/still)
      this.updateMatrixWorld(true);
      this.build = null;
    }
    super.update(camera);
  }
}

/**
 * The blocks of `rafts` on `ground`, in chunks drawn only where they are in view, in the
 * ground's own `material`; `paint` gives each point its tone from where it stands and how broken
 * the ice is there (0 on the top, up to 1 in the deepest scoop of a side). Flat faces, so every
 * ridge between two scoops is sharp. A chunk far off is drawn coarser (see COARSE, ChunkLOD). Normals and
 * tones are kept in bytes: the Lineae's blocks alone have some half a million triangles.
 */
export function raftBlocks(rafts: readonly Raft[], ground: RaftGround, material: THREE.Material, paint: (x: number, z: number, broken: number, color: THREE.Color) => void, dress: (geometry: THREE.BufferGeometry) => THREE.BufferGeometry): THREE.Group {
  const chunks = new Map<string, { raft: Raft; face: number }[]>();
  standingRafts(rafts, ground).forEach((raft, k) => {
    const key = `${Math.floor(raft.x / CHUNK)}:${Math.floor(raft.z / CHUNK)}`;
    const chunk = chunks.get(key) ?? [];
    chunks.set(key, chunk);
    chunk.push({ raft, face: 20 * k });
  });
  const color = new THREE.Color();
  /** The blocks of a chunk in one mesh, its geometry about `middle`. */
  const drawn = (chunk: readonly { raft: Raft; face: number }[], detail: Detail, middle: THREE.Vector3) => {
    const [position, tone, index]: number[][] = [[], [], []];
    for (const { raft, face } of chunk) blockOf(raft, ground, face, detail, position, tone, index);
    const joined = new THREE.BufferGeometry();
    joined.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    const colors = new Uint8Array(tone.length * 3);
    tone.forEach((broken, i) => {
      paint(position[3 * i], position[3 * i + 2], broken, color);
      colors.set([color.r, color.g, color.b].map((share) => Math.round(255 * Math.min(1, share))), 3 * i);
    });
    joined.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
    joined.setIndex(index);
    const flat = joined.toNonIndexed();
    flat.computeVertexNormals();
    // its texture laid by where it stands in the world, so both levels carry the same
    const dressed = dress(flat).translate(-middle.x, -middle.y, -middle.z);
    const normals = dressed.getAttribute('normal');
    dressed.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(normals.array, (share) => Math.round(127 * share)), 3, true));
    const mesh = new THREE.Mesh(dressed, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const group = new THREE.Group();
  const pace: Pace = { chunks: 0, turn: 0, free: 0 };
  for (const [key, chunk] of chunks) {
    const [i, j] = key.split(':').map(Number);
    const [x, z] = [(i + 0.5) * CHUNK, (j + 0.5) * CHUNK];
    // built once, shared by every clone of the ground
    let near: THREE.Mesh | null = null;
    const lod: ChunkLOD = new ChunkLOD(() => (near ??= drawn(chunk, NEAR, lod.position)).clone(), pace);
    lod.position.set(x, ground.plain(x, z), z);
    lod.addLevel(drawn(chunk, COARSE, lod.position), 0);
    pace.chunks++;
    group.add(lod);
  }
  return group;
}
