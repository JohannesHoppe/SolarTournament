import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { bow, type End, mirror, paint, pipe, type Section, shaded } from './lofts';

/**
 * What the Sovereign wears as the President's gift (see ship/models, sovereign), sculpted, never
 * painted on: round mouldings of gold, crowns of leaves round its bells, and at its stern, which
 * its Host looks at all the time, a star in a sunburst within a wreath of laurel. Looks only.
 */

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The recesses of the gold keep the dark of its patina, as chased metal does. */
const PATINA = 0.42;

/** A round moulding of gold along a body through `ends`, at (cx, cy) of its cross section, `thick` in its middle and running out to its nose. */
export function moulding(ends: readonly End[], cx: number, cy: number, thick: number, color: number): THREE.BufferGeometry[] {
  const points = ends.map((end) => v((end.x ?? 0) + cx * end.w, (end.y ?? 0) + cy * end.h, end.z));
  return [paint(pipe(points, thick, 8), color)];
}

/** A round moulding round a cross section of a body at `end`. */
export function ring(section: Section, end: End, thick: number, color: number): THREE.BufferGeometry {
  const points = [...section, section[0], section[1]].map(([x, y]) => v((end.x ?? 0) + x * end.w, (end.y ?? 0) + y * end.h, end.z));
  return paint(pipe(points, thick, 6), color);
}

/**
 * A leaf from its foot to its tip: `spine` its middle line, `wide` its half width at its widest,
 * across `side`, arched over `out`, a rib raised along its middle, its hollows dark with patina.
 */
function leaf(spine: readonly THREE.Vector3[], side: THREE.Vector3, out: THREE.Vector3, wide: number, color: number): THREE.BufferGeometry {
  const ACROSS = 6;
  const corner = (i: number, k: number) => {
    const t = i / (spine.length - 1);
    const across = (k / ACROSS) * 2 - 1;
    const half = wide * Math.sqrt(Math.max(0, sin(Math.PI * Math.min(1, 0.16 + 0.84 * t)))) * (t === 1 ? 0 : 1);
    // two lobes falling to the edge, the rib between them
    const high = wide * (0.42 * (1 - across * across) + (k === ACROSS / 2 ? 0.22 : 0));
    return { p: spine[i].clone().addScaledVector(side, across * half).addScaledVector(out, high * (1 - 0.6 * t)), dark: Math.abs(across) > 0.9 ? PATINA : Math.abs(across) < 0.4 && k !== ACROSS / 2 ? 0.75 : 1 };
  };
  const points: THREE.Vector3[] = [];
  const darks: number[] = [];
  const facing = new THREE.Vector3();
  for (let i = 0; i + 1 < spine.length; i++) {
    for (let k = 0; k < ACROSS; k++) {
      const [a, b, c, d] = [corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k)];
      facing.copy(b.p).sub(a.p).cross(d.p.clone().sub(a.p));
      const order = facing.dot(out) >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
      for (const { p, dark } of order) points.push(p), darks.push(dark);
    }
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  let at = 0;
  return shaded(paint(geometry, color), () => darks[at++]);
}

/** A crown of `count` leaves round a nacelle's end at `end`, reaching `long` aft over the bell, their tips curling out. */
export function crown(end: End, count: number, long: number, color: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < count; k++) {
    const angle = ((k + 0.5) / count) * Math.PI * 2;
    const out = v(cos(angle), sin(angle), 0);
    const side = v(-sin(angle), cos(angle), 0);
    // every other leaf shorter and lying under its neighbors
    const under = k % 2 === 1;
    const reach = long * (under ? 0.78 : 1);
    const on = (t: number, stand: number) => v((end.x ?? 0) + out.x * (end.w + stand), (end.y ?? 0) + out.y * (end.h + stand), end.z + reach * t);
    const spine = Array.from({ length: 7 }, (_, i) => on(i / 6, (under ? 0 : 1.2) + 2.5 * (i / 6) + 7 * (i / 6) * (i / 6) * (i / 6) * (i / 6)));
    parts.push(leaf(spine, side, out, ((Math.PI * (end.w + end.h)) / count) * 0.62, color));
  }
  return parts;
}

/** A solid of `rim` points round `middle` (all on its foot) rising to `peak`: a ray, a star's point. */
function peak(rim: readonly THREE.Vector3[], top: THREE.Vector3): THREE.BufferGeometry {
  const points = rim.flatMap((p, i) => [p, rim[(i + 1) % rim.length], top]);
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  return geometry;
}

/** Where the stern's medallion stands: its middle (units) and its half width and height. */
export interface Medallion {
  y: number;
  z: number;
  w: number;
  h: number;
}

/**
 * The medallion at the stern: 24 rays, long and short, each a ridge falling to both sides, round
 * a domed boss with the regime's five-pointed star standing out of it, and a wreath of laurel
 * round the lower half of it, tied at its foot.
 */
export function medallion({ y, z, w, h }: Medallion, gold: number, pale: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const on = (angle: number, k: number, stand = 0) => v(cos(angle) * w * k, y + sin(angle) * h * k, z + stand);
  const RAYS = 24;
  for (let k = 0; k < RAYS; k++) {
    const angle = (k / RAYS) * Math.PI * 2;
    const half = Math.PI / RAYS;
    const reach = k % 2 ? 0.78 : 0.98;
    // broad blades side by side, the long ones standing over the short
    const stand = k % 2 ? 0 : 1.5;
    const wide = half * (k % 2 ? 0.95 : 1.15);
    parts.push(paint(peak([on(angle - wide, 0.4), on(angle, reach), on(angle + wide, 0.4), on(angle, 0.3)], on(angle, 0.48, 3 + stand)), k % 2 ? gold : pale));
  }
  // the boss: a dome in rings
  const RINGS = 4;
  const SIDES = 28;
  const dome = (i: number, k: number) => {
    const t = ((i / RINGS) * Math.PI) / 2;
    return on((k / SIDES) * Math.PI * 2, 0.46 * cos(t), 1 + 7 * sin(t));
  };
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < RINGS; i++) for (let k = 0; k < SIDES; k++) points.push(dome(i, k), dome(i, k + 1), dome(i + 1, k + 1), dome(i, k), dome(i + 1, k + 1), dome(i + 1, k));
  const boss = new THREE.BufferGeometry().setFromPoints(points);
  boss.computeVertexNormals();
  parts.push(shaded(paint(boss, gold), () => 0.7));
  // the star, round (never stretched with the boss), each point a ridge
  const size = Math.min(w, h) * 0.6;
  const tip = v(0, y, z + 14);
  const star = (k: number) => {
    const angle = Math.PI / 2 + (k * Math.PI) / 5;
    const reach = size * (k % 2 ? 0.42 : 1);
    return v(cos(angle) * reach, y + sin(angle) * reach, z + 6);
  };
  parts.push(paint(peak(Array.from({ length: 10 }, (_, k) => star(k)), tip), pale));
  // the laurel, leaf over leaf up both sides
  const stem = Array.from({ length: 13 }, (_, k) => on(-Math.PI / 2 + 0.06 + k * 0.2, 0.96, 2));
  const branch = paint(pipe(stem, (t) => 1.3 - 0.8 * t, 6), gold);
  parts.push(branch, mirror(branch));
  for (let k = 0; k < 13; k++) {
    const angle = -Math.PI / 2 + 0.12 + k * 0.19;
    const foot = on(angle, 0.96, 2);
    const along = on(angle + 0.3, 0.96, 2).sub(foot).normalize();
    const outward = v(cos(angle), sin(angle), 0);
    for (const lean of [-0.5, 0.5]) {
      const way = along.clone().addScaledVector(outward, lean).normalize();
      const long = 13 - k * 0.3;
      const spine = bow(foot, foot.clone().addScaledVector(way, long * 0.5).add(v(0, 0, 3.5)), foot.clone().addScaledVector(way, long), 6);
      const right = leaf(spine, v(0, 0, 1).cross(way).normalize(), v(0, 0, 1), 3.2, gold);
      parts.push(right, mirror(right));
    }
  }
  return parts;
}
