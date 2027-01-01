/**
 * Shades the people: how much of the light around it each point of a figure misses because the
 * figure itself is in the way (ambient occlusion): the eye sockets, under the nose, the lips and
 * the chin, behind the ears, the neck in its collar, the armpits, between the legs. Reckoned once
 * on the finished figure in its rest pose and kept in the file as an attribute of its points
 * (`_SHADE`, 0 open to 1 shut in), which the people's shader reads (src/view/personlook.ts):
 * a face takes its depth from these shadows far more than from its relief. Beside it stands from where
 * light does reach the point (`_OPEN`): the middle of the directions the figure leaves free, and how
 * wide they are (the cosine of a cone as large as they are together), so each lamp is held against
 * it on its own: one overhead leaves the eye sockets, what is under the nose and the chin and the
 * neck dark, one from the side the cheek beyond the nose.
 *
 *   node tools/people/shade.ts [files...]     every figure in public/assets/people without any
 *
 * Run again on a figure already shaded, it writes the same file.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { cos, sin } from '../../src/detmath.ts';

const PEOPLE = join(dirname(fileURLToPath(import.meta.url)), '../../public/assets/people');
/** Rays per point, and how far they look (m): what lies farther off is the room's matter, not the figure's. */
const RAYS = 96;
const REACH = 0.3;
/** Where a ray starts off the surface (m). */
const OFF = 0.0015;
/** What a ray that meets hair cards or lashes (cut out of see-through cards) loses, of 1. */
const CARDS = 0.4;
/** How near a card keeps nothing out (m): strip lies on strip and on the scalp, and light goes through loose hair; taken for lids, they would leave black holes in it. */
const LOOSE = 0.02;

/** The most shade a figure's parts take: a head all of it; cloth never more, since the arm that shuts a sleeve's top or an armhole in at rest lifts off it in every other pose, and what comes out is cloth in the light, not a black hole. Loose hair never all of it: its strands let light through and stir. */
const MOST = { garb: 0.4, cloth: 0.65, hair: 0.7, head: 1 } as const;

interface Gltf {
  nodes: { mesh?: number; children?: number[]; skin?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[];
  scenes: { nodes: number[] }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  materials: { name: string; alphaMode?: string }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[];
  bufferViews: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; target?: number }[];
  buffers: { byteLength: number }[];
}

/** One mesh's points in the figure's space. */
interface Part {
  attributes: Record<string, number>;
  at: Float32Array;
  normal: Float32Array;
  index: ArrayLike<number>;
  weight: number;
  /** The most shade its points take, 0 to 1 (see MOST). */
  most: number;
}

function read(file: string): { json: Gltf; bin: Buffer } {
  const bytes = readFileSync(file);
  const length = bytes.readUInt32LE(12);
  return { json: JSON.parse(bytes.toString('utf8', 20, 20 + length)), bin: bytes.subarray(20 + length + 8) };
}

function write(file: string, json: Gltf, bin: Buffer) {
  const text = Buffer.from(JSON.stringify(json));
  const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + padded.length + bin.length, 8);
  head.writeUInt32LE(padded.length, 12);
  head.write('JSON', 16);
  const chunk = Buffer.alloc(8);
  chunk.writeUInt32LE(bin.length, 0);
  chunk.write('BIN\0', 4);
  writeFileSync(file, Buffer.concat([head, padded, chunk, bin]));
}

const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function values({ json, bin }: { json: Gltf; bin: Buffer }, accessor: number): Float32Array {
  const a = json.accessors[accessor];
  const view = json.bufferViews[a.bufferView];
  const wide = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType]!;
  const n = SIZE[a.type];
  const stride = view.byteStride ?? wide * n;
  const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++)
    for (let k = 0; k < n; k++) {
      const at = from + i * stride + k * wide;
      out[i * n + k] = a.componentType === 5126 ? bin.readFloatLE(at) : a.componentType === 5125 ? bin.readUInt32LE(at) : a.componentType === 5123 ? bin.readUInt16LE(at) : bin.readUInt8(at);
    }
  return out;
}

/** Every mesh of the figure in its space; a skinned one's points are in its rest pose already. */
function partsOf(file: { json: Gltf; bin: Buffer }): Part[] {
  const { json } = file;
  const parts: Part[] = [];
  const visit = (at: number, above: THREE.Matrix4) => {
    const node = json.nodes[at];
    const own = new THREE.Matrix4();
    if (node.matrix) own.fromArray(node.matrix);
    else own.compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...((node.rotation ?? [0, 0, 0, 1]) as [number, number, number, number])), new THREE.Vector3(...(node.scale ?? [1, 1, 1])));
    own.premultiply(above);
    if (node.mesh !== undefined) {
      const matrix = node.skin === undefined ? own : new THREE.Matrix4();
      const turned = new THREE.Matrix3().getNormalMatrix(matrix);
      for (const { attributes, indices, material } of json.meshes[node.mesh].primitives) {
        const position = values(file, attributes.POSITION);
        const normal = values(file, attributes.NORMAL);
        const v = new THREE.Vector3();
        for (let i = 0; i < position.length; i += 3) {
          v.fromArray(position, i).applyMatrix4(matrix).toArray(position, i);
          v.fromArray(normal, i).applyMatrix3(turned).normalize().toArray(normal, i);
        }
        const { alphaMode, name } = json.materials[material];
        const weight = /glass|visor|lens/i.test(name) ? 0 : alphaMode && alphaMode !== 'OPAQUE' ? CARDS : 1;
        const most = /_(garb|trim)$/i.test(name) ? MOST.garb : /_body$/i.test(name) ? MOST.cloth : /_opacity$/i.test(name) ? MOST.hair : MOST.head;
        parts.push({ attributes, at: position, normal, index: values(file, indices), weight, most });
      }
    }
    for (const child of node.children ?? []) visit(child, own);
  };
  for (const root of json.scenes[0].nodes) visit(root, new THREE.Matrix4());
  return parts;
}

/** The figure's faces in a grid of cells as wide as CELL (m), for the rays to walk. */
const CELL = 0.012;
class Faces {
  private readonly cells = new Map<number, number[]>();
  /** Per face: corner, two edges, weight. */
  private readonly face: number[] = [];
  private readonly met: Int32Array;
  private ray = 0;

  constructor(parts: readonly Part[]) {
    for (const { at, index, weight } of parts) {
      if (!weight) continue;
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
        const f = this.face.length / 10;
        this.face.push(at[a], at[a + 1], at[a + 2], at[b] - at[a], at[b + 1] - at[a + 1], at[b + 2] - at[a + 2], at[c] - at[a], at[c + 1] - at[a + 1], at[c + 2] - at[a + 2], weight);
        const span = [0, 1, 2].map((k) => [cell(Math.min(at[a + k], at[b + k], at[c + k])), cell(Math.max(at[a + k], at[b + k], at[c + k]))]);
        for (let x = span[0][0]; x <= span[0][1]; x++)
          for (let y = span[1][0]; y <= span[1][1]; y++)
            for (let z = span[2][0]; z <= span[2][1]; z++) {
              const key = keyOf(x, y, z);
              const list = this.cells.get(key);
              if (list) list.push(f);
              else this.cells.set(key, [f]);
            }
      }
    }
    this.met = new Int32Array(this.face.length / 10).fill(-1);
  }

  /** How much of the light along the ray is kept out (0 to 1): a face close by all of it, one at REACH none. */
  shut(o: readonly number[], d: readonly number[]): number {
    const id = ++this.ray;
    let most = 0;
    const at = o.map(cell);
    const step = d.map((v) => (v > 0 ? 1 : -1));
    const next = o.map((v, k) => (d[k] === 0 ? Infinity : ((at[k] + (d[k] > 0 ? 1 : 0)) * CELL - v) / d[k]));
    const each = d.map((v) => (v === 0 ? Infinity : CELL / Math.abs(v)));
    for (let far = 0; far < REACH; ) {
      for (const f of this.cells.get(keyOf(at[0], at[1], at[2])) ?? []) {
        if (this.met[f] === id) continue;
        this.met[f] = id;
        const t = this.hit(f * 10, o, d);
        if (this.face[f * 10 + 9] < 1 && t < LOOSE) continue;
        if (t < REACH) most = Math.max(most, this.face[f * 10 + 9] * (1 - (t * t) / (REACH * REACH)));
      }
      const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
      far = next[k];
      next[k] += each[k];
      at[k] += step[k];
      // a solid face met before this cell's end: nothing beyond keeps out more
      if (most > 1 - (far * far) / (REACH * REACH)) break;
    }
    return most;
  }

  private hit(i: number, o: readonly number[], d: readonly number[]): number {
    const f = this.face;
    const [ux, uy, uz, vx, vy, vz] = [f[i + 3], f[i + 4], f[i + 5], f[i + 6], f[i + 7], f[i + 8]];
    const px = d[1] * vz - d[2] * vy;
    const py = d[2] * vx - d[0] * vz;
    const pz = d[0] * vy - d[1] * vx;
    const det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-14) return Infinity;
    const [tx, ty, tz] = [o[0] - f[i], o[1] - f[i + 1], o[2] - f[i + 2]];
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) return Infinity;
    const qx = ty * uz - tz * uy;
    const qy = tz * ux - tx * uz;
    const qz = tx * uy - ty * ux;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) return Infinity;
    const t = (vx * qx + vy * qy + vz * qz) / det;
    return t > 0 ? t : Infinity;
  }
}
const cell = (v: number) => Math.floor(v / CELL);
const keyOf = (x: number, y: number, z: number) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512;

/** Directions over a dome round +z, thick towards its middle as light counts there (a spiral, the same every run). */
const DOME = Array.from({ length: RAYS }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / RAYS);
  const turn = i * 2.399963229728653;
  return [r * cos(turn), r * sin(turn), Math.sqrt(1 - r * r)];
});

/** From how much kept out on a ray's way (see Faces.shut) a lamp there does not reach the point. */
const BLOCKED = 0.3;

/** Each point's shade, and from where light reaches it (three shares of the direction and the cone's cosine, in 127 steps). */
function shade(parts: readonly Part[]): { shut: Float32Array; open: Int8Array }[] {
  const faces = new Faces(parts);
  return parts.map(({ at, normal, most }) => {
    const out = new Float32Array(at.length / 3);
    const open = new Int8Array(out.length * 4);
    const free = new THREE.Vector3();
    const ray = new THREE.Vector3();
    const n = new THREE.Vector3();
    const s = new THREE.Vector3();
    const t = new THREE.Vector3();
    for (let i = 0; i < out.length; i++) {
      n.fromArray(normal, i * 3);
      s.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize();
      t.crossVectors(n, s);
      const o = [0, 1, 2].map((k) => at[i * 3 + k] + n.getComponent(k) * OFF);
      let shut = 0;
      // the dome's directions stand thicker towards its middle: over the cosine each counts for as much sky as any other
      let [seen, sky] = [0, 0];
      free.set(0, 0, 0);
      for (const [x, y, z] of DOME) {
        ray.set(x * s.x + y * t.x + z * n.x, x * s.y + y * t.y + z * n.y, x * s.z + y * t.z + z * n.z);
        const kept = faces.shut(o, ray.toArray());
        shut += kept;
        const share = 1 / Math.max(z, 0.1);
        sky += share;
        if (kept >= BLOCKED) continue;
        seen += share;
        free.addScaledVector(ray, share);
      }
      // cloth never shut in farther than its part allows (see MOST)
      const part = Math.max(seen / sky, 1 - most);
      if (free.lengthSq() === 0) free.copy(n);
      free.normalize().lerp(n, most < 1 ? 1 - most : 0).normalize();
      open.set([...free.toArray(), 1 - part].map((v) => Math.round(v * 127)), i * 4);
      // in 255 steps: no digits that say nothing
      out[i] = Math.round(Math.min(most, shut / RAYS) * 255) / 255;
    }
    return { shut: out, open };
  });
}

const given = process.argv.slice(2);
const files = given.length ? given : readdirSync(PEOPLE).filter((name) => name.endsWith('.glb') && name !== 'moves.glb' && !name.startsWith('suit-') && !name.startsWith('frozen-')).map((name) => join(PEOPLE, name));
for (const path of files) {
  const file = read(path);
  const { json } = file;
  const parts = partsOf(file);
  const shades = shade(parts);
  const more: Buffer[] = [];
  let end = file.bin.length;
  /** An attribute of a mesh's points written over the one it has, or added. */
  const keep = (attributes: Record<string, number>, name: string, data: Float32Array | Int8Array, accessor: { componentType: number; count: number; type: string; normalized?: boolean }) => {
    const bytes = Buffer.from(data.buffer);
    if (attributes[name] !== undefined) {
      bytes.copy(file.bin, json.bufferViews[json.accessors[attributes[name]].bufferView].byteOffset);
      return;
    }
    json.bufferViews.push({ buffer: 0, byteOffset: end, byteLength: bytes.length, target: 34962 });
    json.accessors.push({ bufferView: json.bufferViews.length - 1, ...accessor });
    attributes[name] = json.accessors.length - 1;
    more.push(bytes);
    end += bytes.length;
  };
  parts.forEach(({ attributes }, i) => {
    const { shut, open } = shades[i];
    keep(attributes, '_SHADE', shut, { componentType: 5126, count: shut.length, type: 'SCALAR' });
    keep(attributes, '_OPEN', open, { componentType: 5120, normalized: true, count: shut.length, type: 'VEC4' });
  });
  json.buffers[0].byteLength = end;
  write(path, json, Buffer.concat([file.bin, ...more]));
  const all = shades.flatMap(({ shut }) => [...shut]);
  console.log(`${basename(path)}: ${all.length} points, ${(all.reduce((a, b) => a + b, 0) / all.length).toFixed(2)} of the light kept out on average`);
}
