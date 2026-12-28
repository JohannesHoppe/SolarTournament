import * as THREE from 'three';
import { cos, sin } from '../detmath';

/**
 * The parts the ships' hulls are built from: bodies lofted from one cross section to another, in
 * their paint (see ship/models), bells, hoops, and pipes and cables laid along a line. Looks only.
 */

export type Section = [number, number][];
/** One end of a loft: its depth along the ship (z, the nose towards -z), its scale and its center. */
export type End = { z: number; w: number; h: number; x?: number; y?: number };

/** An octagon with flat sides, top and bottom, the cross section of most hull parts (width and height 2). */
export const OCTAGON: Section = [[-1, -0.6], [-0.6, -1], [0.6, -1], [1, -0.6], [1, 0.6], [0.6, 1], [-0.6, 1], [-1, 0.6]];
export const RECTANGLE: Section = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
/** A blade: thin and pointed at both edges. */
export const BLADE: Section = [[-1, 0], [0, -1], [1, 0], [0, 1]];

/**
 * A hull part lofted from one cross section to another: the section scaled to each end and
 * moved to its center, the sides joined facet by facet, both ends capped unless `open` leaves
 * one or both of them out (a bell's mouth). Its normals are the facets' own (see hull for how the
 * hull is shaded).
 */
export function loft(section: Section, back: End, front: End, open: 'back' | 'front' | 'both' | null = null): THREE.BufferGeometry {
  const ring = (end: End) => section.map(([x, y]) => new THREE.Vector3((end.x ?? 0) + x * end.w, (end.y ?? 0) + y * end.h, end.z));
  const a = ring(back);
  const b = ring(front);
  const points: THREE.Vector3[] = [];
  // every face wound to look away from the part's middle (a loft of a convex section is convex),
  // whichever way the loft runs: the paint laid on it by its normal (see boxUv) then reads the
  // right way round from outside, never mirrored
  const middle = new THREE.Vector3();
  for (const p of [...a, ...b]) middle.addScaledVector(p, 1 / (a.length + b.length));
  const face = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => {
    const facing = q.clone().sub(p).cross(r.clone().sub(p)).dot(p.clone().add(q).add(r).multiplyScalar(1 / 3).sub(middle));
    if (facing >= 0) points.push(p, q, r);
    else points.push(p, r, q);
  };
  const n = section.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face(a[i], b[i], b[j]);
    face(a[i], b[j], a[j]);
  }
  for (let i = 1; i < n - 1; i++) {
    if (open !== 'back' && open !== 'both') face(a[0], a[i + 1], a[i]);
    if (open !== 'front' && open !== 'both') face(b[0], b[i], b[i + 1]);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Paints a part in one color, so parts of several colors merge into one mesh; `finish` says
 * how much of the coat's lacquer, polish and metal it has (1 all of it, 0 none: dull soot),
 * carried in the color's alpha (see hullShader).
 */
export function paint(geometry: THREE.BufferGeometry, color: number, finish = 1): THREE.BufferGeometry {
  return paintAlong(geometry, 0, color, 1, color, finish);
}

/** Paints a part from `fromColor` at depth `from` to `toColor` at depth `to`, blended between them (see paint). */
export function paintAlong(geometry: THREE.BufferGeometry, from: number, fromColor: number, to: number, toColor: number, finish = 1): THREE.BufferGeometry {
  const a = new THREE.Color(fromColor);
  const b = new THREE.Color(toColor);
  const c = new THREE.Color();
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    c.lerpColors(a, b, THREE.MathUtils.clamp((position.getZ(i) - from) / (to - from), 0, 1));
    colors.set([c.r, c.g, c.b, finish], i * 4);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return geometry;
}

/** The inside of a bell, its liner, black with the soot of its burns, dull (see paint). */
export const SOOT = 0x0c0c0d;
export const sooty = (geometry: THREE.BufferGeometry) => paint(geometry, SOOT, 0);

/**
 * A bell, open at its mouth: lofted through `ends` from its throat to its mouth, the outside
 * painted in `colors` at each end (a burn's heat tints it towards the rim), and inside it a
 * sooty liner (or one painted from its throat to its mouth, `inside`) `wall` thinner all round, closed a wall's depth before the throat. The liner lies
 * well clear of the outside (see SKIN), so looking into the mouth shows its dark hollow, never a
 * flickering lid. The throat goes into what carries the bell, which hides the open outside there.
 */
export function bell(section: Section, ends: End[], colors: number[], wall: number, inside?: [number, number]): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const thin = (end: End): End => ({ ...end, w: end.w - wall, h: end.h - wall });
  const first = ends[1].z - ends[0].z;
  const lined = [at([ends[0], ends[1]], ends[0].z + Math.sign(first) * wall), ...ends.slice(1)];
  for (let i = 1; i < ends.length; i++) {
    parts.push(paintAlong(loft(section, ends[i - 1], ends[i], 'both'), ends[i - 1].z, colors[i - 1], ends[i].z, colors[i]));
    const liner = loft(section, thin(lined[i - 1]), thin(lined[i]), i === 1 ? 'front' : 'both');
    parts.push(inside ? paintAlong(liner, ends[0].z, inside[0], ends[ends.length - 1].z, inside[1]) : sooty(liner));
  }
  return parts;
}

/**
 * What lies in a fighter's bell lofted through `ends`, its wall `wall` thick: the injector's plate
 * at the throat with a ring of orifices round its middle one, and the tubes of the liner running from it out to
 * the rim, scorched `hot` at the throat and sooty farther out. The drive's jet hides it while it burns.
 */
export function bellInside(section: Section, ends: End[], wall: number, hot: number, steel: number): THREE.BufferGeometry[] {
  const [root, mouth] = [ends[0], ends[ends.length - 1]];
  const forward = Math.sign(mouth.z - root.z);
  const [x, y] = [root.x ?? 0, root.y ?? 0];
  const foot = root.z + forward * (wall + 0.4);
  const inner = at(ends[0].z < mouth.z ? ends : [...ends].reverse(), foot);
  const stud = (cx: number, cy: number, wide: number, long: number, color: number) => paint(loft(OCTAGON, { z: foot, w: wide, h: wide, x: cx, y: cy }, { z: foot + forward * long, w: wide * 0.7, h: wide * 0.7, x: cx, y: cy }, 'back'), color, 0.4);
  const parts = [
    paint(loft(section, { ...inner, w: inner.w - wall - 0.3, h: inner.h - wall - 0.3 }, { ...inner, z: foot + forward * 0.5, w: inner.w - wall - 1.2, h: inner.h - wall - 1.2 }, 'back'), hot, 0.4),
    stud(x, y, inner.w * 0.2, 4.5, steel),
  ];
  for (let k = 0; k < 8; k++) {
    const angle = ((k + 0.5) / 8) * Math.PI * 2;
    parts.push(stud(x + cos(angle) * inner.w * 0.55, y + sin(angle) * inner.h * 0.55, inner.w * 0.09, 1.8, steel));
  }
  // the liner's tubes, three to a face of the bell
  section.forEach(([px, py], i) => {
    const [qx, qy] = section[(i + 1) % section.length];
    for (const k of [0.17, 0.5, 0.83]) {
      const on = (end: End, off: number) => new THREE.Vector3((end.x ?? 0) + (px + (qx - px) * k) * (end.w - wall - off), (end.y ?? 0) + (py + (qy - py) * k) * (end.h - wall - off), end.z);
      parts.push(paintAlong(pipe([on(inner, 0.4), ...ends.slice(1).map((end) => on(end, 0.4))], 0.8, 4), root.z, hot, mouth.z, SOOT_WARM, 0.2));
    }
  });
  return parts;
}

/** The soot at a bell's rim, a shade lighter than the liner's, so its tubes show. */
const SOOT_WARM = 0x26221f;

/** Mirrors a part to the other side (x), keeping its faces turned outwards. */
export function mirror(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const copy = geometry.clone().scale(-1, 1, 1);
  // the mirror turns the winding inside out: swap two corners of every triangle, with everything
  // painted on them (the vertex colors carry the heat tint and the radiators' warmth)
  for (const [name, attribute] of Object.entries(copy.attributes)) {
    if (name === 'normal') continue;
    const size = attribute.itemSize;
    for (let i = 0; i < attribute.count; i += 3) {
      for (let k = 0; k < size; k++) {
        const second = attribute.getComponent(i + 1, k);
        attribute.setComponent(i + 1, k, attribute.getComponent(i + 2, k));
        attribute.setComponent(i + 2, k, second);
      }
    }
  }
  copy.computeVertexNormals();
  return copy;
}

/** Both sides of a part. */
export const pair = (geometry: THREE.BufferGeometry) => [geometry, mirror(geometry)];

/** A loft's cross section at depth `z`, between the ends it lies between (`ends` from the nose back). */
export function at(ends: End[], z: number): End {
  let i = 1;
  while (i < ends.length - 1 && ends[i].z < z) i++;
  const a = ends[i - 1];
  const b = ends[i];
  const k = (z - a.z) / (b.z - a.z);
  const mix = (p: number, q: number) => p + (q - p) * k;
  return { z, w: mix(a.w, b.w), h: mix(a.h, b.h), x: mix(a.x ?? 0, b.x ?? 0), y: mix(a.y ?? 0, b.y ?? 0) };
}

/**
 * A hoop around a part lofted through `ends`: `half` deep on either side of depth `z`, standing
 * `stand` off it, its two faces rings from the part out to the hoop (no lid across the part).
 */
export function hoop(section: Section, ends: End[], z: number, half: number, stand: number): THREE.BufferGeometry {
  const ring = (end: End, grow: number) => section.map(([x, y]) => new THREE.Vector3((end.x ?? 0) + x * (end.w + grow), (end.y ?? 0) + y * (end.h + grow), end.z));
  const points: THREE.Vector3[] = [];
  const n = section.length;
  const rings = [z - half, z + half].map((d) => [ring(at(ends, d), 0), ring(at(ends, d), stand)]);
  const [[, outerA], [, outerB]] = rings;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    points.push(outerA[i], outerB[i], outerB[j], outerA[i], outerB[j], outerA[j]);
    for (const [inner, outer] of rings) points.push(inner[i], outer[i], outer[j], inner[i], outer[j], inner[j]);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  // how thick it looks from afar (see ship/detail)
  geometry.userData = { thick: 2 * half };
  return geometry;
}

/** `section` with every corner rounded off over `reach` of the edges beside it, in `steps` steps: a body as if cast, never folded from sheets. */
export function rounded(section: Section, reach: number, steps: number): Section {
  const out: Section = [];
  section.forEach(([x, y], i) => {
    const before = section[(i + section.length - 1) % section.length];
    const after = section[(i + 1) % section.length];
    const toward = ([px, py]: readonly [number, number]) => [x + (px - x) * reach, y + (py - y) * reach] as const;
    const [a, b] = [toward(before), toward(after)];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const [p, q, r] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
      out.push([p * a[0] + q * x + r * b[0], p * a[1] + q * y + r * b[1]]);
    }
  });
  return out;
}

/** The stations of a body faired through `ends` (from the nose back), one every `step` units: swelling and narrowing in one smooth line, never bulging beyond its ends. */
export function faired(ends: readonly End[], step: number): End[] {
  const value = (end: End, key: 'w' | 'h' | 'x' | 'y') => end[key] ?? 0;
  const slope = (i: number, key: 'w' | 'h' | 'x' | 'y') => (value(ends[i + 1], key) - value(ends[i], key)) / (ends[i + 1].z - ends[i].z);
  // each station's own slope: none where the line turns back, else the harmonic mean of its neighbors'
  const tangent = (i: number, key: 'w' | 'h' | 'x' | 'y') => {
    if (i === 0) return slope(0, key);
    if (i === ends.length - 1) return slope(i - 1, key);
    const [a, b] = [slope(i - 1, key), slope(i, key)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const out: End[] = [];
  for (let i = 0; i + 1 < ends.length; i++) {
    const [a, b] = [ends[i], ends[i + 1]];
    const long = b.z - a.z;
    const count = Math.max(1, Math.round(long / step));
    for (let k = 0; k < count; k++) {
      const t = k / count;
      const mix = (key: 'w' | 'h' | 'x' | 'y') =>
        (2 * t * t * t - 3 * t * t + 1) * value(a, key) + (t * t * t - 2 * t * t + t) * long * tangent(i, key) + (3 * t * t - 2 * t * t * t) * value(b, key) + (t * t * t - t * t) * long * tangent(i + 1, key);
      out.push({ z: a.z + long * t, w: mix('w'), h: mix('h'), x: mix('x'), y: mix('y') });
    }
  }
  return [...out, ends[ends.length - 1]];
}

/** A body lofted through all of its stations `ends` (from the nose back), closed at both ends unless `open`. */
export const body = (section: Section, ends: readonly End[], open = false): THREE.BufferGeometry[] =>
  ends.slice(1).map((end, i) => loft(section, end, ends[i], open || (i > 0 && i < ends.length - 2) ? 'both' : ends.length === 2 ? null : i === 0 ? 'back' : 'front'));

/** A pipe or a cable of `radius` (at each share of its length, where it tapers) along the line of `points`, its ends closed, `sides` faces round. */
export function pipe(points: readonly THREE.Vector3[], radius: number | ((share: number) => number), sides = 6): THREE.BufferGeometry {
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  // the ring's frame is carried along the line, so the pipe never twists
  side.set(0, 1, 0);
  const rings = points.map((p, i) => {
    along.copy(points[Math.min(points.length - 1, i + 1)]).sub(points[Math.max(0, i - 1)]).normalize();
    if (Math.abs(side.dot(along)) > 0.9) side.set(1, 0, 0);
    side.addScaledVector(along, -side.dot(along)).normalize();
    up.crossVectors(along, side);
    const thick = typeof radius === 'number' ? radius : radius(i / (points.length - 1));
    return Array.from({ length: sides }, (_, k) => {
      const angle = (k / sides) * Math.PI * 2;
      return p.clone().addScaledVector(side, cos(angle) * thick).addScaledVector(up, sin(angle) * thick);
    });
  });
  const corners: THREE.Vector3[] = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides;
      corners.push(rings[i][k], rings[i][n], rings[i + 1][n], rings[i][k], rings[i + 1][n], rings[i + 1][k]);
    }
  }
  const last = rings[rings.length - 1];
  for (let k = 1; k + 1 < sides; k++) corners.push(rings[0][0], rings[0][k + 1], rings[0][k], last[0], last[k], last[k + 1]);
  const geometry = new THREE.BufferGeometry().setFromPoints(corners);
  geometry.computeVertexNormals();
  geometry.userData = { thick: 2 * (typeof radius === 'number' ? radius : Math.max(...points.map((_, i) => radius(i / (points.length - 1))))) };
  return geometry;
}

/** A line of `count` + 1 points from `a` to `b`, hanging or bulging towards `c`. */
export const bow = (a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, count = 8): THREE.Vector3[] =>
  Array.from({ length: count + 1 }, (_, k) => {
    const t = k / count;
    return a.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(b, t * t);
  });

/** Darkens or lightens a part's paint by `shade` at each of its corners (soot, faded paint). */
export function shaded(geometry: THREE.BufferGeometry, shade: (p: THREE.Vector3) => number): THREE.BufferGeometry {
  const { position, color } = geometry.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const k = shade(p.fromBufferAttribute(position, i));
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
  return geometry;
}
