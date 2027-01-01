import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateY } from '../detthree';
import { BODY_GRID, BODY_SHAPES, BODY_STEP } from './bodyshape';
import { smooth } from './cladding';
import { drape } from './clinic';
import { Noise } from './noise';

/**
 * The people in the Host deck's couches and the blankets over them (see world/couches). A blanket
 * lies on the body under it as cloth does: carried by its legs, its belly and its toes, sagging
 * between them, falling to the pad beside them (`clothOver`). The Host's own couch has its back
 * raised: what lies on it is laid out flat first, then bent up at the hips with the pad
 * (`reclined`), and its body is a real figure's, seen from its own eyes (`ownBody`).
 * A body's frame: x across it, y up from the pad, z from its hips (0) towards its head. Units of
 * 5 cm. Looks only.
 */

/** How far the own couch's back is raised (rad, 30°), and from where to where along the body it bends (units from the hips). */
const RAISED = 0.52;
const BEND = [-1.5, 5.5] as const;
const RADIUS = (BEND[1] - BEND[0]) / RAISED;

/** How far the pad is turned up at `z` along the body (rad). */
const turnedAt = (z: number) => RAISED * Math.min(1, Math.max(0, (z - BEND[0]) / (BEND[1] - BEND[0])));

/** A point of a body lying flat, moved to where it lies on the raised back. */
export function reclined(p: THREE.Vector3): THREE.Vector3 {
  if (p.z <= BEND[0]) return p;
  const angle = turnedAt(p.z);
  const past = Math.max(0, p.z - BEND[1]);
  const [c, s] = [cos(angle), sin(angle)];
  return p.set(p.x, RADIUS * (1 - c) + past * s + p.y * c, BEND[0] + RADIUS * s + past * c - p.y * s);
}

/** A geometry built over the flat pad, bent up with the raised back, its normals turned along. */
export function reclinedGeometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position, normal } = geometry.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const angle = turnedAt(position.getZ(i));
    const [c, s] = [cos(angle), sin(angle)];
    const [ny, nz] = [normal.getY(i), normal.getZ(i)];
    normal.setXYZ(i, normal.getX(i), ny * c + nz * s, nz * c - ny * s);
    p.fromBufferAttribute(position, i);
    reclined(p);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  return geometry;
}

export type Lying = keyof typeof BODY_SHAPES;
/** How far the body sinks into the pad (units, 3 cm). */
export const SINK = 0.6;

/** How high the figure lying flat on its back reaches over the pad at (x, z), as measured on it (see world/bodyshape): its toes, its shins, its belly, its arms along the trunk; 0 beside it. */
export function bodyTop(figure: Lying, x: number, z: number): number {
  const column = Math.round((x - BODY_GRID.x) / BODY_GRID.cell);
  const row = Math.round((z - BODY_GRID.z) / BODY_GRID.cell);
  const digit = BODY_SHAPES[figure][row]?.[column];
  return digit ? Math.max(0, parseInt(digit, 36) * BODY_STEP - SINK) : 0;
}

/** The cloth's grid (units), and how it falls where nothing carries it: the curve its weight draws it down in (1/units): heavy wool, down on the pad within a hand's breadth or two of what holds it up. */
const CELL = 0.5;
const WEIGHT = 2;
/** Over the feet it stands as a tent, held up by the toes and pulled tight between them and where it is tucked in: the same there, from where to where along the body (units from the hips), and how far off the toes it stays. */
const TENT = { weight: 0.3, from: -14, to: -16.5, off: 0.3 } as const;
/** How often the cloth settles: enough for it to come to rest over a body's length. */
const SETTLE = 500;

/**
 * A blanket's height over the pad where it lies over what `body` says, from `foot` to `head` along
 * it and `half` to either side: never under the body, never under the pad, hanging between what
 * carries it as cloth does, both its sides and its foot down on the pad, where they are tucked flat.
 * Read at (x, z).
 */
export function clothOver(body: (x: number, z: number) => number, half: number, foot: number, head: number, seed: number): (x: number, z: number) => number {
  const [w, h] = [Math.round((2 * half) / CELL) + 1, Math.round((head - foot) / CELL) + 1];
  const under = new Float32Array(w * h);
  const lie = new Float32Array(w * h);
  const folds = new Noise(seed);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [x, z] = [i * CELL - half, foot + j * CELL];
      const k = j * w + i;
      // the highest within half a cell round the point, so a steep toe never pokes through between two
      const near = CELL / 2;
      under[k] = Math.max(body(x, z), body(x - near, z - near), body(x + near, z - near), body(x - near, z + near), body(x + near, z + near));
      if (under[k] > 0) under[k] += TENT.off * smooth(TENT.from, TENT.to, z);
      lie[k] = under[k];
    }
  }
  const sags = Array.from({ length: h }, (_, j) => ((WEIGHT + (TENT.weight - WEIGHT) * smooth(TENT.from, TENT.to, foot + j * CELL)) * CELL * CELL) / 4);
  for (let n = 0; n < SETTLE; n++) {
    // from the row after the foot's: that one lies on the pad
    for (let j = 1; j < h; j++) {
      const [up, down] = [Math.min(h - 1, j + 1) * w, (j - 1) * w];
      for (let i = 1; i < w - 1; i++) {
        const k = j * w + i;
        const mean = (lie[k + 1] + lie[k - 1] + lie[up + i] + lie[down + i]) / 4;
        lie[k] = Math.max(under[k], mean - sags[j]);
      }
    }
  }
  // folds along the body, deep where the cloth hangs free, a trace of them where it lies on something
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const [x, z] = [i * CELL - half, foot + j * CELL];
      const free = smooth(0, 1.2, lie[k] - under[k]) * smooth(0, 0.8, lie[k]);
      const wander = 1.6 * folds.fractal(x * 0.1, 3, z * 0.16, 2);
      lie[k] += (0.06 + 0.4 * free) * Math.max(0, folds.fractal((x + wander) * 0.75, 7, z * 0.12, 3, true));
    }
  }
  return (x, z) => {
    const [u, v] = [Math.min(w - 1.001, Math.max(0, (x + half) / CELL)), Math.min(h - 1.001, Math.max(0, (z - foot) / CELL))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - j];
    const k = j * w + i;
    return (lie[k] * (1 - s) + lie[k + 1] * s) * (1 - t) + (lie[k + w] * (1 - s) + lie[k + w + 1] * s) * t;
  };
}

/** A blanket nobody straightens: how high its creases stand (units, 6 cm), how far its hem is pushed down crooked, and how far down from the hem it lies bunched (units). */
const RUMPLED = { crease: 1.2, askew: 3.2, bunched: 7 } as const;

/**
 * A blanket `width` wide over a body of the figure `figure`, from `from` to `head` along it (units
 * from its hips), all of it on the pad: in the body's frame, over the flat pad, its grid `step`
 * fine. `rumpled`, it lies as a sleeper leaves it: creased at a slant, its hem pushed down crooked
 * and bunched there; creases only ever stand up, so it is never deeper in the body.
 */
export function blanketOver(figure: Lying, width: number, from: number, head: number, seed: number, step: number, rumpled = false): THREE.BufferGeometry {
  const lie = clothOver((x, z) => bodyTop(figure, x, z), width / 2, from, head, seed);
  const middle = (from + head) / 2;
  const cloth = drape(width, head - from, (x, z) => lie(x, z + middle), step).translate(0, 0, middle);
  if (!rumpled) return cloth;
  const folds = new Noise(seed + 1);
  const { position } = cloth.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const near = smooth(head - 2 * RUMPLED.bunched, head, z);
    const down = z - near * RUMPLED.askew * (0.5 + 0.35 * (x / (width / 2)) + 0.5 * folds.fractal(x * 0.3, 11, 2, 2));
    // sharp ridges running at a slant across the body, closer together where the hem is bunched
    const ridge = (across: number, along: number, layer: number) => {
      const r = 1 - Math.min(1, Math.abs(folds.fractal(across, layer, along, 2)) * 3.2);
      return r * r;
    };
    const wide = ridge((x + 0.6 * z) * 0.16, (z - 0.6 * x) * 0.07, 3);
    const fine = 0.5 * ridge((x - 0.4 * z) * 0.34, (z + 0.4 * x) * 0.13, 9);
    const tight = near * ridge(x * 0.09, z * 0.34, 6);
    const flat = smooth(width / 2, width / 2 - 2.5, Math.abs(x)) * 0.8 + 0.2;
    position.setXYZ(i, x, y - lie(x, z) + lie(x, down) + RUMPLED.crease * flat * Math.max(wide * 0.8, fine, tight), down);
  }
  cloth.computeVertexNormals();
  return cloth;
}

/** Lays slabs of a couch with its back raised under a body whose hips lie at `hips` (units, the room's frame), its head towards -z: `w` across and `h` thick, their middle `y` over the pad's top, from `from` to `to` along the body. */
export const raisedPad = (hips: THREE.Vector3) => (w: number, h: number, y: number, from: number, to: number) =>
  rotateY(reclinedGeometry(new THREE.BoxGeometry(w, h, to - from, 1, 1, 48).translate(0, y, (from + to) / 2)), Math.PI).translate(hips.x, hips.y, hips.z).toNonIndexed();

/** How thick an old mattress is (units, 13 cm), how round its edges, how deep a body's years have pressed it in along its middle. */
const THICK = 2.6;
const ROUND = 1.2;
const HOLLOW = 0.45;

/** An old mattress `width` wide, from `from` to `to` along the body on it, its top at 0: its edges round and lumpy, its middle worn into a hollow, tied down in rows of buttons. */
export function mattress(width: number, from: number, to: number, seed: number): THREE.BufferGeometry {
  const lumps = new Noise(seed);
  const geometry: THREE.BufferGeometry = new THREE.BoxGeometry(width, THICK, to - from, 28, 6, Math.ceil((to - from) * 1.5)).translate(0, -THICK / 2, (from + to) / 2);
  const { position } = geometry.attributes;
  const p = new THREE.Vector3();
  const core = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    // rounded: every point no farther than ROUND from the box drawn in by as much
    core.set(Math.min(width / 2 - ROUND, Math.max(ROUND - width / 2, p.x)), Math.min(-ROUND, Math.max(ROUND - THICK, p.y)), Math.min(to - ROUND, Math.max(from + ROUND, p.z)));
    const out = p.clone().sub(core);
    if (out.lengthSq() > 0) p.copy(core).add(out.setLength(ROUND));
    const above = smooth(-THICK / 2, 0, p.y);
    const middle = smooth(width / 2, 1, Math.abs(p.x));
    const button = smooth(0.9, 0, Math.min(Math.abs(Math.abs(p.x) - width / 4), 9) + Math.abs(p.z - Math.round(p.z / 6) * 6));
    p.y += above * (0.3 * lumps.fractal(p.x * 0.3, 2, p.z * 0.25, 2) - HOLLOW * middle - 0.35 * button);
    p.x += 0.35 * lumps.fractal(p.z * 0.2, p.y * 0.4, Math.sign(p.x) * 4, 2) * smooth(width / 4, width / 2, Math.abs(p.x));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Where the own body ends for its own eyes: the base of its neck (units from its hips), its middle over the pad, and over how far it closes there into a round. */
const NECK = 11;
const NECK_HEIGHT = 3.4;
const CLOSED = 1.3;
/** A figure is built in meters. */
const METER = 20;

/** A head's part cut down to the base of its neck, which closes over into a round, so nobody looking down at themselves sees into it. */
function beheaded(geometry: THREE.BufferGeometry) {
  const { position, normal } = geometry.attributes;
  const index = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: position.count }, (_, k) => k);
  const kept: number[] = [];
  for (let k = 0; k < index.length; k += 3) {
    const corners = index.slice(k, k + 3);
    if (corners.some((c) => position.getZ(c) < NECK + CLOSED)) kept.push(...corners);
  }
  geometry.setIndex(kept);
  for (let i = 0; i < position.count; i++) {
    const past = Math.min(1, Math.max(0, (position.getZ(i) - NECK) / CLOSED));
    if (!past) continue;
    const share = Math.sqrt(1 - past * past);
    position.setXYZ(i, position.getX(i) * share, NECK_HEIGHT + (position.getY(i) - NECK_HEIGHT) * share, NECK + 0.7 * past);
    const n = new THREE.Vector3(normal.getX(i) * share, normal.getY(i) * share, normal.getZ(i) * share + past).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

/** The Host's own body as its own eyes see it: a sleeper's figure without its head, bent up with the raised back. A new figure; the one given stays as it is. */
export function ownBody(sleeper: THREE.Group): THREE.Group {
  const body = sleeper.clone(true);
  body.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    // the figure's head lies towards -z: turned half round into the body's frame and back
    const geometry: THREE.BufferGeometry = rotateY((part.geometry as THREE.BufferGeometry).clone().scale(METER, METER, METER), Math.PI);
    if ((part.material as THREE.Material).name.endsWith('_head')) beheaded(geometry);
    part.geometry = rotateY(reclinedGeometry(geometry), Math.PI).scale(1 / METER, 1 / METER, 1 / METER);
  });
  return body;
}
