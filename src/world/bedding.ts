import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateY } from '../detthree';
import { smooth } from './cladding';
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

/** Where a leg's top is measured along a sleeper (units from the hips: thigh, thigh, knee, shin, ankle, heel, toes). */
const STATIONS = [0, -4, -8, -11, -14.5, -16, -17, -18.7] as const;
/** The figures' legs (see tools/people/extras.py), left and right: how high their tops lie over the pad (units) at the stations, measured on the figures. */
const LEGS = {
  host: [[5.8, 6, 6.1, 5.5, 4.8, 5.7, 8.1, 8.1], [5.7, 5.6, 5, 4.3, 3.7, 4.6, 7.1, 7.1]],
  hostess: [[6.1, 6.8, 7.2, 6.4, 5.5, 5.6, 6.6, 7.4], [6.1, 6.1, 5.6, 5.2, 5.1, 5.5, 6.6, 7.4]],
} as const;
export type Lying = keyof typeof LEGS;
/** Where their feet stand, turned a little outward (units across, left and right). */
const FEET = { host: [3.6, -2.4], hostess: [2.2, -1.2] } as const;
/** An arm along the trunk: how far out it lies (units) and how thick it is to either side. */
const ARM = 4.25;
const ARM_HALF = 1.1;
/** How far the body sinks into the pad (units, 3 cm). */
export const SINK = 0.6;

/** The height read between the stations. */
function along(tops: readonly number[], z: number): number {
  if (z >= STATIONS[0]) return tops[0];
  for (let k = 1; k < STATIONS.length; k++) {
    if (z < STATIONS[k]) continue;
    const t = (STATIONS[k - 1] - z) / (STATIONS[k - 1] - STATIONS[k]);
    return tops[k - 1] + (tops[k] - tops[k - 1]) * t;
  }
  return 0;
}
/** A limb's round top: `top` high at its middle, `half` wide to either side, nothing beyond. */
const round = (dx: number, top: number, half: number) => (Math.abs(dx) >= half ? 0 : top - half * (1 - Math.sqrt(1 - (dx / half) * (dx / half))));

/** How high a body lying flat on its back reaches over the pad at (x, z): two legs with their feet standing up, hips, belly and chest, the arms along the trunk. */
export function bodyTop(figure: Lying, x: number, z: number): number {
  let top = 0;
  if (z < 1) {
    const half = 1.7 + smooth(-13, -5, z);
    const foot = smooth(-14, -17, z);
    for (const [k, side] of [1, -1].entries()) top = Math.max(top, round(x - side * 2.75 - (FEET[figure][k] - side * 2.75) * foot, along(LEGS[figure][k], z), half));
  }
  if (z > -3) top = Math.max(top, round(x / 1.7, 6.1 * smooth(-3, -0.5, z), 2.5));
  // the arms along the trunk, the hands beside the hips, rising to the shoulders
  if (z > -4 && z < 12) top = Math.max(top, round(Math.abs(x) - ARM, 2.2 + 2.1 * smooth(4, 10, z), ARM_HALF));
  return Math.max(0, top - SINK);
}

/** The cloth's grid (units), and how it falls where nothing carries it: the curve its weight draws it down in (1/units): heavy wool, down on the pad within a hand's breadth or two of what holds it up. */
const CELL = 0.5;
const WEIGHT = 1.3;
/** How often the cloth settles: enough for it to come to rest over a body's length. */
const SETTLE = 500;

/**
 * A blanket's height over the pad where it lies over what `body` says, from `foot` to `head` along
 * it and `half` to either side: never under the body, never under the pad, hanging between what
 * carries it as cloth does, its sides lying on the pad's edges, where what hangs over them pulls it
 * down. Read at (x, z).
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
      lie[k] = under[k];
    }
  }
  const sag = (WEIGHT * CELL * CELL) / 4;
  for (let n = 0; n < SETTLE; n++) {
    for (let j = 0; j < h; j++) {
      const [up, down] = [Math.min(h - 1, j + 1) * w, Math.max(0, j - 1) * w];
      for (let i = 1; i < w - 1; i++) {
        const k = j * w + i;
        const mean = (lie[k + 1] + lie[k - 1] + lie[up + i] + lie[down + i]) / 4;
        lie[k] = Math.max(under[k], mean - sag);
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
      lie[k] += (0.1 + 0.5 * free) * Math.max(0, folds.fractal((x + wander) * 0.75, 7, z * 0.12, 3, true));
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
