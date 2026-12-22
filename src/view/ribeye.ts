import * as THREE from 'three';
import { hypot } from '../detmath';

/**
 * The ribeye of Orange Steaks as the butcher cuts it, seen from above in the plane (y up, about one
 * unit wide): the one drawing behind the ad's hologram (view/products) and the logo's icon
 * (view/brandicons), so the two always show the same steak. The big eye of lean meat is parted
 * from the cap on its left by a crescent of fat, a rim of fat runs along the cap's edge, and a few
 * veins of marbling through the meat.
 */
const OUTLINE = [[-0.5, 0.06], [-0.44, 0.26], [-0.24, 0.34], [0.04, 0.3], [0.3, 0.33], [0.48, 0.22], [0.53, 0.0], [0.44, -0.2], [0.2, -0.29], [0.0, -0.26], [-0.22, -0.33], [-0.43, -0.22], [-0.5, 0.06]];
const SEAM = [[-0.36, 0.3], [-0.16, 0.2], [-0.08, 0.03], [-0.14, -0.14], [-0.34, -0.27]];
/**
 * The marbling, laid by hand as a butcher's drawing shows it: one long wave across the eye with a
 * branch off it, shorter streaks of different lengths and bends here and there, one in the cap.
 * Each vein's points, how wide it is on the hologram, and on the icon, whose veins are drawn
 * bolder to be seen small (0: too short to be drawn there).
 */
const VEINS: readonly { points: number[][]; model: number; icon: number }[] = [
  { points: [[0.04, 0.17], [0.14, 0.1], [0.27, 0.13], [0.41, 0.05]], model: 0.014, icon: 0.026 },
  { points: [[0.15, 0.1], [0.19, 0.02], [0.27, -0.04]], model: 0.01, icon: 0.021 },
  { points: [[0.01, -0.06], [0.08, -0.02], [0.15, -0.09]], model: 0.012, icon: 0.024 },
  { points: [[0.24, -0.06], [0.31, -0.13], [0.4, -0.15]], model: 0.011, icon: 0.023 },
  { points: [[0.33, 0.0], [0.38, 0.06]], model: 0.008, icon: 0 },
  { points: [[-0.34, 0.04], [-0.3, 0.12], [-0.27, 0.15]], model: 0.01, icon: 0.02 },
];
/** How far to the right the rim of fat follows the cap's edge. */
const CAP_END = -0.16;

/** A smooth line through points in the plane (Catmull-Rom), `count` steps along it; one that ends where it begins runs on round without a kink. */
function smooth(points: number[][], count: number): THREE.Vector2[] {
  const last = points.length - 1;
  const closed = points[0][0] === points[last][0] && points[0][1] === points[last][1];
  const at = (i: number) => points[closed ? (i + last) % last : Math.max(0, Math.min(last, i))];
  return Array.from({ length: count + 1 }, (_, k) => {
    const along = (k / count) * last;
    const i = Math.min(Math.floor(along), last - 1);
    const t = along - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const blend = (n: number) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
    return new THREE.Vector2(blend(0), blend(1));
  });
}

/**
 * The outline of a band along a line in the plane, `width(t)` wide at the share `t` of the way
 * along it, set off `offset` to its left (the line's normal turned a quarter counterclockwise).
 */
export function ribbon(line: readonly THREE.Vector2[], width: (t: number) => number, offset = 0): THREE.Vector2[] {
  const left: THREE.Vector2[] = [];
  const right: THREE.Vector2[] = [];
  line.forEach((p, i) => {
    const prev = line[Math.max(0, i - 1)];
    const next = line[Math.min(line.length - 1, i + 1)];
    const length = hypot(next.x - prev.x, next.y - prev.y);
    const normal = new THREE.Vector2((prev.y - next.y) / length, (next.x - prev.x) / length);
    const half = width(i / (line.length - 1)) / 2;
    left.push(p.clone().addScaledVector(normal, offset + half));
    right.push(p.clone().addScaledVector(normal, offset - half));
  });
  return [...left, ...right.reverse()];
}

const outline = smooth(OUTLINE, 72).slice(0, -1);
const half = outline.length >> 1;

export const RIBEYE = {
  /** The steak's edge, once around. */
  outline,
  /** The line of the crescent of fat between the cap and the eye. */
  seam: smooth(SEAM, 24),
  /** The cap's edge, along which its rim of fat runs (the outline begins on the cap's side, so it is read from its far end round to keep the edge in one piece). */
  edge: [...outline.slice(half), ...outline.slice(0, half)].filter((p) => p.x < CAP_END),
  /** The marbling's lines with their widths (see VEINS). */
  veins: VEINS.map(({ points, ...widths }) => ({ line: smooth(points, 14), ...widths })),
} as const;
