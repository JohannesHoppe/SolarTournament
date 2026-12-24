import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARMOR_TILE } from '../view/surfaces';
import { Randomizer } from '../random';
import { evenRows, plate, platedStretch, rect, skin, type Cut, type Face } from '../world/plates';

/**
 * The armor of the President's battleship as it is built: every wall laid with real plates (see
 * world/plates), beveled, with gaps between them, their outside lying in the face its colliders
 * follow; under them the ship's structure in the dark. Looks only.
 */

/** How far the structure lies under the plates' faces (units, 1.2 m). */
export const SKIN = 24;
/** The hull's plates (units): 20 to 70 m long, 40 cm apart. */
export const HULL_CUT: Cut = { short: 400, long: 1400, gap: 8, lift: SKIN, bevel: 9 };
/** The plates of what is built on it: the citadels, the turrets, the sponsons. */
export const SMALL_CUT: Cut = { short: 180, long: 560, gap: 5, lift: 14, bevel: 6 };
/** The citadels' plates, large and close: a palace's facing, never bricks. */
export const COURT_CUT: Cut = { short: 500, long: 1500, gap: 4, lift: 14, bevel: 5 };
/** The structure's tone beside the plates'. */
const BARE = 0.16;

/** A wall between two stations along the hull, turned so it looks away from `inside`; its first edge keeps running along the hull. */
export function facing([a, b, c, d]: Face, inside: THREE.Vector3): Face {
  const normal = b.clone().sub(a).cross(d.clone().sub(a));
  const out = a.clone().add(b).add(c).add(d).multiplyScalar(0.25).sub(inside);
  return normal.dot(out) < 0 ? [b, a, d, c] : [a, b, c, d];
}

/** Geometry in the plates' own form (no index, a tone), as the structure under them. */
export function bare(geometry: THREE.BufferGeometry, tone = BARE): THREE.BufferGeometry {
  const loose = geometry.index ? geometry.toNonIndexed() : geometry;
  loose.setAttribute('color', new THREE.Float32BufferAttribute(new Array(loose.getAttribute('position').count * 3).fill(tone), 3));
  return loose;
}

/** Collects a ship's plates, their lengths and tones from one seed. */
export class Plating {
  readonly plates: THREE.BufferGeometry[] = [];
  private readonly r: Randomizer;

  constructor(seed: number) {
    this.r = new Randomizer(seed);
  }

  /** Plates over a wall in strakes about `high` units each, or in the `rows` given, none over the stretches of `free` (from, to along z, for a wall along the hull). */
  wall(face: Face, high: number | readonly (readonly [number, number])[], cut: Cut = HULL_CUT, free: readonly (readonly [number, number])[] = []): void {
    const rows = typeof high === 'number' ? evenRows(Math.max(1, Math.round((face[1].distanceTo(face[2]) + face[0].distanceTo(face[3])) / 2 / high))) : high;
    const [from, long] = [face[0].z, face[1].z - face[0].z];
    const spans = free.map(([p, q]) => [(p - from) / long, (q - from) / long].sort((a, b) => a - b) as [number, number]);
    this.plates.push(...skin(this.r, face, rows, spans, cut, ARMOR_TILE));
  }

  /** One smooth plate over a stretch of a wall along the hull, for a seal or a name. */
  clear(face: Face, from: number, to: number, cut: Cut = HULL_CUT): void {
    const share = (z: number) => (z - face[0].z) / (face[1].z - face[0].z);
    const [u0, u1] = [share(from), share(to)].sort((a, b) => a - b);
    const made = platedStretch(face, [u0, 0, u1, 1], cut, 1, [0.1, 0.1], ARMOR_TILE * 4);
    if (made) this.plates.push(made);
  }

  /** A frame of the hull showing through its armor: a slab `wide` along the hull up the whole of `face` at `z`, standing `lift` out of it. */
  frame(face: Face, z: number, wide: number, lift: number): void {
    const u = (z - face[0].z) / (face[1].z - face[0].z);
    const [low, high] = [face[0].clone().lerp(face[1], u), face[3].clone().lerp(face[2], u)];
    const up = high.clone().sub(low);
    const tall = up.length();
    up.normalize();
    const out = face[1].clone().sub(face[0]).cross(up).normalize();
    this.plates.push(plate({ at: low, along: up.clone().cross(out), up }, rect(-wide / 2, 0, wide / 2, tall), { lift, bevel: lift * 0.6, tone: 0.8, shift: [0.4, 0.2] }, ARMOR_TILE));
  }

  /** A body closed by `faces` (each against the clock from outside), plated over its structure, as one geometry. */
  body(faces: readonly Face[], high: number, cut: Cut = SMALL_CUT): void {
    for (const face of faces) {
      this.wall(face, high, cut);
      this.under(face, cut.lift);
    }
  }

  /** The structure `deep` under a wall. */
  under([a, b, c, d]: Face, deep: number): void {
    const sink = b.clone().sub(a).cross(d.clone().sub(a)).normalize().multiplyScalar(-deep);
    const corners = [a, b, c, a, c, d].map((p) => p.clone().add(sink));
    const geometry = new THREE.BufferGeometry().setFromPoints(corners);
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
    geometry.computeVertexNormals();
    this.plates.push(bare(geometry));
  }

  /** All of it as one geometry. */
  merged(): THREE.BufferGeometry {
    const whole = mergeGeometries(this.plates);
    for (const part of this.plates) part.dispose();
    this.plates.length = 0;
    return whole;
  }
}
