import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import { atan2, cos, sin } from '../detmath';
import { setFromAxisAngle } from '../detthree';
import type { Placement } from './asteroids';
import { Noise } from './noise';
import { cliff, scoops } from './rafts';

/**
 * Natural arches of rock and ice: what is left standing of a wall or a roof once everything weak
 * around it has fallen. Such an arch bears because it is pressed together along its middle line,
 * never bent, so it curves down into both walls, thin at its crown and ever thicker towards its
 * feet, one shoulder longer than the other, nothing on it straight. A ship meets it as a row of
 * turned boxes along that line (`archPlacements`), and it is drawn as one broken body about the
 * same line (`archBody`), so it is struck where it is seen.
 */
export interface ArchForm {
  /** Half its thickness at the crown (units); its width and a rib's length follow from it as RIB_HALF has them. */
  readonly thick: number;
  /** How far its middle line runs to either side of its middle (units), its feet deep in the walls. */
  readonly reach: number;
  /** How far the middle line falls from the crown to its feet (units). */
  readonly rise: number;
  /** Where its crown lies between its feet (-1 to 1). */
  readonly lean: number;
  /** How many times as thick and wide it is at its feet as at the crown. */
  readonly swell: number;
  /** How much thicker still it spreads where it comes out of the walls (times the crown's thickness), so it grows out of them and never looks stuck in; the walls stand some 0.7 of the way to its feet. */
  readonly spread: number;
  /** How far it swings to one side and the other on its way (units). */
  readonly sway: number;
  /** Tells its breaks from another arch's. */
  readonly seed: number;
}

/** The box of an arch's rib in proportion: along the line, thick, wide (half extents, units), scaled for each. */
export const RIB_HALF = new THREE.Vector3(110, 100, 190);
/** The crown's own box, whose middle an arch is placed by (half extents, units). */
export const crownHalf = ({ thick }: ArchForm) => RIB_HALF.clone().multiplyScalar(thick / RIB_HALF.y);
/** A rib begins this share of the last one's length after it, so they lie into each other. */
const STEP = 0.72;

/** The middle line at `u` (-1 to 1 from foot to foot), from the crown's middle; how much thicker it is there than at the crown. */
export function archLine({ reach, rise, lean, swell, spread, sway }: ArchForm, u: number, out: THREE.Vector3): number {
  // an ellipse's quarter down to either foot
  const v = 0.97 * (u < lean ? (lean - u) / (1 + lean) : (u - lean) / (1 - lean));
  const swing = (at: number) => at * (1 - at * at) * 2.6;
  out.set((u - lean) * reach, -rise * (1 - Math.sqrt(1 - v * v)), sway * (swing(u) - swing(lean)));
  const w = Math.min(1, Math.max(0, (v - 0.35) / 0.4));
  return 1 + (swell - 1) * v * v + spread * w * w * (3 - 2 * w);
}

const [here, there, way] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [turn, tip] = [new THREE.Quaternion(), new THREE.Quaternion()];
const UP = new THREE.Vector3(0, 1, 0);
const ALONG = new THREE.Vector3(0, 0, 1);
/** How the arch lies at `u`: its x along the middle line, its z level across it. */
function frameAt(form: ArchForm, u: number, out: THREE.Quaternion): THREE.Quaternion {
  archLine(form, Math.max(-1, u - 0.004), here);
  archLine(form, Math.min(1, u + 0.004), there);
  way.subVectors(there, here);
  setFromAxisAngle(turn, UP, atan2(-way.z, way.x));
  setFromAxisAngle(tip, ALONG, atan2(way.y, Math.sqrt(way.x * way.x + way.z * way.z)));
  return out.copy(turn).multiply(tip);
}

/** The ribs of an arch in its frame, from one foot to the other, the crown's among them (`scale` 1). */
export function archRibs(form: ArchForm): { position: THREE.Vector3; orientation: THREE.Quaternion; scale: number }[] {
  const long = 2 * crownHalf(form).x * STEP;
  const at = new THREE.Vector3();
  const rib = (u: number) => {
    const scale = archLine(form, u, at);
    return { position: at.clone(), orientation: frameAt(form, u, new THREE.Quaternion()), scale };
  };
  const ribs = [rib(form.lean)];
  for (const side of [-1, 1]) {
    let last = ribs[side < 0 ? 0 : ribs.length - 1];
    for (let u = form.lean; Math.abs(u) < 1 || u === form.lean; ) {
      // along the line in small steps until the next rib begins
      let gone = 0;
      const from = last.position.clone();
      while (gone < long * last.scale && Math.abs(u + side * 0.002) < 1) {
        u += side * 0.002;
        archLine(form, u, at);
        gone += at.distanceTo(from);
        from.copy(at);
      }
      // what is left of the foot past the last whole step gets a rib of its own
      if (gone < 0.2 * long * last.scale) break;
      last = rib(u);
      if (side < 0) ribs.unshift(last);
      else ribs.push(last);
    }
  }
  return ribs;
}

/** An arch as pieces of the field: the crown's (type `crown`, which draws the whole of it), its middle at `position`, and its other ribs (type `rib`); `as` says what they are besides solid (see Placement). */
export function archPlacements(form: ArchForm, types: { crown: number; rib: number }, position: THREE.Vector3, orientation: THREE.Quaternion, as: Pick<Placement, 'ground' | 'spanned'>): Placement[] {
  const size = form.thick / RIB_HALF.y;
  return archRibs(form).map(({ position: at, orientation: turned, scale }): Placement => {
    const crown = at.lengthSq() === 0;
    return {
      kind: 'rack',
      type: crown ? types.crown : types.rib,
      scale: crown ? 1 : size * scale,
      position: at.clone().applyQuaternion(orientation).add(position),
      // the crown draws the arch in the arch's own frame, so its box lies level
      orientation: crown ? orientation.clone() : orientation.clone().multiply(turned),
      solid: true,
      ...as,
    };
  });
}

/** How finely an arch is drawn: along it and round it. */
const LENGTHS = 168;
const ROUND = 44;
/** How far the body stands outside its ribs' boxes where nothing broke off, and how deep it is broken in, as shares of its half thickness there. */
const PROUD = 0.14;
const BROKEN = 0.26;
const CIRCLE = Array.from({ length: ROUND }, (_, k) => [cos((2 * Math.PI * k) / ROUND), sin((2 * Math.PI * k) / ROUND)] as const);
const lumps = new Noise(7741);
/** Rock and cold ice break along joints: an arch is a row of chunks 1.1 to 2.8 half thicknesses long, each broken flat on FACETS sides, no two alike. */
const FACETS = 7;
/** The least of its thickness a flat break leaves. */
const LEFT = 0.76;
/** Faces meeting at more than this stand in a sharp edge (radians). */
const CREASE = 0.5;
interface Chunk { to: number; middle: number; facets: { up: number; across: number; off: number; slant: number }[] }
/** A chunk begun `from` along the arch, of half thickness `thick`. */
function chunkFrom(r: Randomizer, from: number, thick: number): Chunk {
  const long = thick * r.range(1.1, 2.8);
  const facets = Array.from({ length: FACETS }, (_, k) => {
    const turned = ((k + r.range(-0.35, 0.35)) / FACETS) * 2 * Math.PI;
    return { up: sin(turned), across: cos(turned), off: r.range(0.8, 1.14), slant: r.range(-0.16, 0.16) };
  });
  return { to: from + long, middle: from + long / 2, facets };
}

/** An arch's body in the crown's frame, three points of its own to a face, and how deep it is broken at each point (0 to 1). */
export function archBody(form: ArchForm): { geometry: THREE.BufferGeometry; depth: Float32Array } {
  const position: number[] = [];
  const depth: number[] = [];
  const index: number[] = [];
  const [at, out, frame] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()];
  const wide = RIB_HALF.z / RIB_HALF.y;
  const r = new Randomizer(form.seed);
  let along = 0;
  let chunk = chunkFrom(r, 0, form.thick);
  const last = new THREE.Vector3();
  for (let i = 0; i <= LENGTHS; i++) {
    const u = -1 + (2 * i) / LENGTHS;
    const scale = archLine(form, u, at);
    if (i) along += at.distanceTo(last);
    last.copy(at);
    frameAt(form, u, frame);
    const thick = form.thick * scale;
    while (along > chunk.to) chunk = chunkFrom(r, chunk.to, thick);
    // no two stretches of it alike: here it is worn thinner, there it bulges to one side
    const girth = 1 + 0.12 * lumps.fractal(along / (form.thick * 5), form.seed, 0.5, 2);
    for (let k = 0; k < ROUND; k++) {
      const [c, s] = CIRCLE[k];
      // between a box and an oval, rounder underneath, where chunks fall off its corners
      const blunt = s < 0 ? 0.65 : 0.8;
      const round = (value: number) => Math.sign(value) * (blunt * Math.sqrt(Math.abs(value)) + (1 - blunt) * Math.abs(value));
      const [up, across] = [round(s), round(c)];
      const face = form.seed + (c < 0 ? 11 : 0);
      const sheer = Math.abs(c);
      const deep = sheer * cliff(along, up * thick, face) + (1 - sheer) * (s < 0 ? 1 : 0.35) * scoops(along * 0.8, across * thick * wide * 0.8, face + 31);
      const lump = lumps.fractal(along / (form.thick * 2.2), s * 1.7 + form.seed, c * 1.7, 3);
      let whole = 1 + PROUD + 0.1 * lump;
      for (const facet of chunk.facets) {
        const out = up * facet.up + across * facet.across;
        if (out > 0.2) whole = Math.min(whole, (facet.off + (facet.slant * (along - chunk.middle)) / thick) / out);
      }
      const grown = (Math.max(LEFT, whole) - BROKEN * deep) * girth;
      out.set(0, up * thick * grown, across * thick * wide * (1 + (grown - 1) * 0.6)).applyQuaternion(frame).add(at);
      position.push(out.x, out.y, out.z);
      depth.push(deep);
    }
  }
  for (let i = 0; i < LENGTHS; i++) {
    for (let k = 0; k < ROUND; k++) {
      const [a, b] = [i * ROUND + k, i * ROUND + ((k + 1) % ROUND)];
      index.push(a, a + ROUND, b, b, a + ROUND, b + ROUND);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return { geometry: toCreasedNormals(geometry, CREASE), depth: Float32Array.from(index, (i) => depth[i]) };
}
