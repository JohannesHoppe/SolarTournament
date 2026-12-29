import * as THREE from 'three';
import { Randomizer } from '../random';
import { type Cut, type Face, onFace, platedStretch } from '../world/plates';
import { asPlate } from './detail';
import { at, bow, type End, hoop, loft, OCTAGON, paint, pipe, RECTANGLE, type Section, shaded, sooty } from './lofts';

/**
 * The depots' fighters as centuries of war and the Games left them (the human interceptor, Lot
 * 7731, the Magpie; see ship/models): their skin is armor plate by plate over a sooty frame,
 * every plate of its own shade, some of another ship's paint, some sprung at an edge, some gone
 * with the pipes under them bared; patches welded crookedly over holes; and at the stern, which
 * a Host looks at all the time, pipes, cables hanging loose, a dented bell and rudders with
 * stretches missing. The hangar's plating mends it, step by step (HURT): at its last nothing is
 * gone, sprung or hanging, and the hull is whole and still a patchwork of old plates, welds and
 * strangers' paint. Looks only: a ship collides as its model file's box says.
 */

/** How much of its damage a hull still carries at each step of the plating (0 stock .. 3; a share). */
export const HURT = [1, 0.55, 0.22, 0] as const;

/** How an armored part is clad: its paint, its plates' lengths (units), and how many of a hundred are of another ship's paint (`surplus`), sprung at an edge, or gone. */
export interface Cladding {
  seed: number;
  color: number;
  surplus: readonly number[];
  short?: number;
  long?: number;
  odd?: number;
  sprung?: number;
  gone?: number;
  finish?: number;
  /** How much of the damage it still carries (0..1, see HURT); the plates lie alike at every share. */
  hurt?: number;
}

/** The plates' gap, how deep they stand over the frame and their bevel (units: 7, 17 and 6 cm). */
const PLATES = { gap: 1.4, lift: 3.4, bevel: 1.2 } as const;
/** A strake of plates is about this high (units, 1.9 m). */
const STRAKE = 38;
/** How far a sprung plate's loose edge stands off the hull (radians). */
const SPRUNG = [0.05, 0.13] as const;

const tinted = (color: number, tone: number) => new THREE.Color(color).multiplyScalar(tone).getHex();

/** The faces of a loft from `fore` to `aft`, each with its way along the ship first (from the stern to the nose), seen from outside. */
function facesOf(section: Section, fore: End, aft: End): Face[] {
  const corner = (end: End, [x, y]: readonly [number, number]) => new THREE.Vector3((end.x ?? 0) + x * end.w, (end.y ?? 0) + y * end.h, end.z);
  return section.map((p, i) => {
    const q = section[(i + 1) % section.length];
    return [corner(aft, p), corner(fore, p), corner(fore, q), corner(aft, q)] as const;
  });
}

/** Turns a plate about its fore edge, so its aft edge stands off the hull by `angle`. */
function spring(plate: THREE.BufferGeometry, face: Face, angle: number) {
  const out = face[1].clone().sub(face[0]).cross(face[3].clone().sub(face[0])).normalize();
  const along = face[1].clone().sub(face[0]).normalize();
  const { position } = plate.attributes;
  const p = new THREE.Vector3();
  let fore = -Infinity;
  for (let i = 0; i < position.count; i++) fore = Math.max(fore, p.fromBufferAttribute(position, i).dot(along));
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    p.addScaledVector(out, (fore - p.dot(along)) * angle);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  plate.computeVertexNormals();
}

/**
 * A part lofted through its stations `ends` (from the nose back), clad in plates over its sooty
 * frame: their outsides lie in the loft's own faces, so what is laid on it (stripes, paint) still lies on it.
 */
export function clad(section: Section, ends: readonly End[], { seed, color, surplus, short = 46, long = 104, odd = 9, sprung = 5, gone = 4, finish = 1, hurt = 1 }: Cladding): THREE.BufferGeometry[] {
  const r = new Randomizer(seed);
  // what is broken about a plate has dice of its own, so mending one never moves the others
  const breaks = new Randomizer(seed * 31 + 7);
  // and so has the paint of the plate that takes a lost one's place
  const spares = new Randomizer(seed * 17 + 3);
  const cut: Cut = { short, long, ...PLATES };
  const parts: THREE.BufferGeometry[] = [];
  const thin = (end: End, along: number): End => ({ ...end, z: end.z + along, w: Math.max(0.5, end.w - PLATES.lift - 0.4), h: Math.max(0.5, end.h - PLATES.lift - 0.4) });
  for (let i = 0; i + 1 < ends.length; i++) {
    const [fore, aft] = [ends[i], ends[i + 1]];
    parts.push(sooty(loft(section, thin(aft, -0.5), thin(fore, 0.5))));
    for (const face of facesOf(section, fore, aft)) {
      const length = face[0].distanceTo(face[1]);
      const high = (face[0].distanceTo(face[3]) + face[1].distanceTo(face[2])) / 2;
      const rows = Math.max(1, Math.round(high / STRAKE));
      // straight up, where the racing stripes lie: whole and flat
      const top = face[1].clone().sub(face[0]).cross(face[3].clone().sub(face[0])).normalize().y > 0.93;
      for (let row = 0; row < rows; row++) {
        for (let u = 0; u < 1 - 1e-6; ) {
          const step = r.range(short, long) / length;
          const to = (1 - u - step) * length < short ? 1 : u + step;
          const chance = r.nextFloat() * 100;
          const [angle, slack] = [breaks.range(...SPRUNG), breaks.range(-3, 1)];
          const tone = r.range(0.72, 1.12);
          const spare = spares.nextInt();
          const stretch = [u, row / rows, to, (row + 1) / rows] as const;
          u = to;
          if (!top && chance < gone * hurt) {
            parts.push(...bared(slack, face, stretch));
            continue;
          }
          const plate = platedStretch(face, stretch, cut, 1, [0, 0], 1);
          if (!plate) continue;
          plate.deleteAttribute('uv');
          if (!top && chance > 100 - sprung * hurt) spring(plate, face, angle);
          // where one was gone, whatever the racks had
          const other = chance > 50 && chance < 50 + odd ? r.nextInt() : chance < gone ? spare : null;
          parts.push(paint(asPlate(plate), tinted(other === null ? color : surplus[other % surplus.length], tone), finish));
        }
      }
    }
  }
  return parts;
}

/** What shows where a plate is gone: two pipes and a cable along the frame, a rib across it. */
function bared(slack: number, face: Face, [u0, v0, u1, v1]: readonly [number, number, number, number]): THREE.BufferGeometry[] {
  const out = face[1].clone().sub(face[0]).cross(face[3].clone().sub(face[0])).normalize();
  const point = (u: number, v: number, deep: number) => onFace(face, u, v).addScaledVector(out, -deep);
  const v = (k: number) => v0 + (v1 - v0) * k;
  return [
    paint(pipe([point(u0, v(0.28), 2.4), point(u1, v(0.28), 2.4)], 1.5), 0x8c6a3a),
    paint(pipe([point(u0, v(0.5), 2.6), point(u1, v(0.5), 2.6)], 1.1), 0x70757c),
    paint(pipe(bow(point(u0, v(0.7), 3), point((u0 + u1) / 2, v(0.95), slack), point(u1, v(0.75), 3)), 0.8, 5), 0x9a2f22, 0.3),
    paint(pipe([point((u0 + u1) / 2, v(0.02), 3), point((u0 + u1) / 2, v(0.98), 3)], 1.8, 4), 0x34383e),
  ];
}

/** A patch over a hole: where on a clad part's face its middle lies (shares along it from the stern, and up it), its size (units), how crooked it was welded on (radians), its steel's paint. */
export interface Patch {
  station: number;
  side: number;
  u: number;
  v: number;
  long: number;
  high: number;
  turn: number;
  color: number;
}
/** The weld's bead round a patch, browned by its heat. */
const BEAD = 0x5a4634;

/** A sheet of other steel welded over a part lofted through `ends`, crooked, on its bead. */
export function patched(section: Section, ends: readonly End[], { station, side, u, v, long, high, turn, color }: Patch): THREE.BufferGeometry[] {
  const face = facesOf(section, ends[station], ends[station + 1])[side];
  const along = face[1].clone().sub(face[0]).normalize();
  const out = along.clone().cross(face[3].clone().sub(face[0])).normalize();
  const frame = new THREE.Matrix4().makeBasis(along, out.clone().cross(along), out).setPosition(onFace(face, u, v));
  const sheet = (grow: number, foot: number, stand: number, paintIn: number) => {
    const end = (z: number, less: number): End => ({ z, w: long / 2 + grow - less, h: high / 2 + grow - less });
    // built lying in x and y, turned by hand as it was laid on
    const part = loft(RECTANGLE, end(stand, 0.5), end(foot, 0));
    const spin = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, turn, 0).normalize(), new THREE.Vector3(-turn, 1, 0).normalize(), new THREE.Vector3(0, 0, 1));
    return paint(part.applyMatrix4(spin).applyMatrix4(frame), paintIn, paintIn === BEAD ? 0.4 : 1);
  };
  return [sheet(1.6, -1, 0.7, BEAD), sheet(0, -1, 1.7, color)];
}

/** Soot from the drives over a part's aft end: black at depth `to`, none forward of `from`. */
export const sooted = (parts: THREE.BufferGeometry[], from: number, to: number, dark = 0.75): THREE.BufferGeometry[] =>
  parts.map((part) => shaded(part, (p) => 1 - dark * THREE.MathUtils.smoothstep(p.z, from, to)));

/** A bell's side knocked in: every corner of `part` within `reach` (units) of `at` pushed by `push`, most in the middle. */
export function dented(part: THREE.BufferGeometry, middle: THREE.Vector3, reach: number, push: THREE.Vector3): THREE.BufferGeometry {
  const { position } = part.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const near = 1 - p.fromBufferAttribute(position, i).distanceTo(middle) / reach;
    if (near <= 0) continue;
    p.addScaledVector(push, Math.min(1, near * 1.6));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  part.computeVertexNormals();
  return part;
}

/** What the plumbing at the stern is painted in: bare steel, brass, the red of a fuel line, a black cable, a yellow one. */
const LINES = { steel: 0x7d828a, brass: 0x8f6d33, fuel: 0x7e2a1f, cable: 0x15161a, yellow: 0x9c7a1e } as const;

/**
 * The plumbing across the stern between the drive block and the nacelles, as mechanics of many
 * depots left it: coolant and fuel lines bulging out over the block, clamped, no two sides
 * alike; a loom of cables sagging from the bulkhead, two torn off and hanging while the hull is
 * still hurt (`hurt`, see HURT), the loom pulled tight as it is mended.
 */
export function plumbing(hurt: number): THREE.BufferGeometry[] {
  const sag = 0.35 + 0.65 * hurt;
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const line = (a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, radius: number, color: number, finish = 1) => paint(pipe(bow(a, c, b), radius), color, finish);
  const clamp = (p: THREE.Vector3, size: number) => paint(loft(RECTANGLE, { z: p.z + 1.5, w: size, h: size, x: p.x, y: p.y }, { z: p.z - 1.5, w: size, h: size, x: p.x, y: p.y }), 0x34383e);
  return [
    // right: the drive's own two lines, still where the yard laid them
    line(v(22, 25, 258), v(44, 40, 284), v(70, 18, 262), 3, LINES.steel),
    line(v(22, -24, 258), v(46, -38, 282), v(70, -14, 262), 3, LINES.steel),
    line(v(30, 10, 262), v(48, 12, 280), v(66, 4, 264), 1.8, LINES.brass),
    // left: a fuel line of another ship, too long, and a thin one beside it
    line(v(-20, 26, 258), v(-52, 66, 292), v(-72, 20, 262), 3.4, LINES.fuel),
    line(v(-26, -22, 258), v(-44, -50, 288), v(-68, -16, 262), 2.2, LINES.brass),
    line(v(-28, 0, 264), v(-46, -10, 284), v(-64, 2, 264), 1.6, LINES.steel),
    clamp(v(43, 31, 268), 4.5),
    clamp(v(-47, 43, 273), 5),
    // the loom under the bulkhead, sagging, and the end nobody reconnected
    line(v(-44, 44, 245), v(-10, 44 - 22 * sag, 262 + 14 * sag), v(26, 44, 245), 1.4, LINES.cable, 0.3),
    line(v(-38, 45, 245), v(4, 45 - 31 * sag, 262 + 12 * sag), v(40, 43, 245), 1.1, LINES.yellow, 0.4),
    ...(hurt > 0.5
      ? [
          line(v(-30, 46, 245), v(-14, 30, 280), v(-20, -4, 281), 1.2, LINES.cable, 0.3),
          line(v(-20, -4, 281), v(-22, -14, 282), v(-15, -20, 284), 1, LINES.cable, 0.3),
        ]
      : []),
    ...(hurt > 0 ? [line(v(18, 45, 245), v(24, 36, 268), v(33, 16, 272), 0.9, LINES.fuel, 0.4)] : []),
  ];
}

/** The rudders' stretches up a fin's trailing edge (shares of its height, from its foot), how each stands (turned out, units at its end). */
const RUDDER: readonly { from: number; to: number; out: number }[] = [
  { from: 0.02, to: 0.3, out: 1.5 },
  { from: 0.32, to: 0.62, out: -2.5 },
  { from: 0.64, to: 0.96, out: 5 },
];
/** How far a rudder reaches behind the fin (units, 1.7 m). */
const RUDDER_LONG = 34;

/**
 * The rudders at the trailing edge of the right fin lofted through `fin` (its last station): three
 * wedges on a hinge's rod, each hanging at its own angle the more the hull is hurt
 * (`hurt`, see HURT), `gone` of them torn off to the rod and its stubs.
 */
export function rudders(fin: End, colors: readonly number[], gone: readonly number[], hurt: number): THREE.BufferGeometry[] {
  const [x, y] = [fin.x ?? 0, (fin.y ?? 0) - fin.h];
  const parts: THREE.BufferGeometry[] = [paint(pipe([new THREE.Vector3(x, y + 3, fin.z + 3), new THREE.Vector3(x, y + 2 * fin.h - 3, fin.z + 3)], 2.4), 0x34383e)];
  RUDDER.forEach(({ from, to, out }, k) => {
    const [low, high] = [y + 2 * fin.h * from, y + 2 * fin.h * to];
    const middle = (low + high) / 2;
    if (gone.includes(k)) {
      // two stubs of its ribs, bent
      for (const [share, bend] of [[0.2, 5], [0.7, -4]] as const) {
        const at = low + (high - low) * share;
        parts.push(paint(loft(RECTANGLE, { z: fin.z + 17, w: 0.8, h: 2, x: x + bend, y: at + 2 }, { z: fin.z + 2, w: 2, h: 2.5, x, y: at }), 0x6b4f33));
      }
      return;
    }
    const half = (high - low) / 2;
    parts.push(paint(loft(RECTANGLE, { z: fin.z + RUDDER_LONG, w: 1.2, h: half * 0.94, x: x + out * hurt, y: middle - hurt }, { z: fin.z + 4, w: fin.w * 0.62, h: half, x, y: middle }), colors[k % colors.length]));
    // its hinges' knuckles
    for (const share of [-0.6, 0.6]) parts.push(paint(loft(RECTANGLE, { z: fin.z + 6, w: fin.w * 0.75, h: 3, x, y: middle + share * half }, { z: fin.z - 1, w: fin.w * 0.75, h: 3, x, y: middle + share * half }), 0x5b5f66));
  });
  return parts;
}

/** Bands of steel strapped round a nacelle lofted through `ends` at the depths `at`, holding its plates on. */
export const straps = (ends: End[], depths: readonly number[], color: number): THREE.BufferGeometry[] => depths.map((z) => paint(hoop(OCTAGON, ends, z, 3, 1.3), color));

/** The tubes the coolant runs through down the outside of a bell lofted through `ends`, two to each of its faces, and the rolled lip at its mouth. */
export function coolantTubes(ends: End[], color: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [paint(hoop(OCTAGON, ends, ends[ends.length - 1].z - 1.2, 1.2, 1.6), color)];
  OCTAGON.forEach(([x, y], i) => {
    const [nx, ny] = OCTAGON[(i + 1) % OCTAGON.length];
    for (const k of [0.3, 0.7]) {
      const on = (end: End) => new THREE.Vector3((end.x ?? 0) + (x + (nx - x) * k) * end.w, (end.y ?? 0) + (y + (ny - y) * k) * end.h, end.z);
      parts.push(paint(pipe(ends.map(on), 1, 4), color));
    }
  });
  return parts;
}

/** A whip antenna at `foot`, bent where something struck it, or put straight again. */
export const antenna = (foot: THREE.Vector3, bent: boolean): THREE.BufferGeometry =>
  paint(pipe((bent ? [[0, 0, 0], [0, 26, 4], [9, 40, 14], [22, 45, 24]] : [[0, 0, 0], [0, 26, 4], [0, 52, 9]]).map(([x, y, z]) => foot.clone().add(new THREE.Vector3(x, y, z))), 0.7, 4), 0x34383e);

/** The station of a part at depth `z` among `ends`, for stretches of it clad in a paint of their own. */
export const stretch = (ends: End[], from: number, to: number): End[] => [at(ends, from), ...ends.filter(({ z }) => z > from && z < to), at(ends, to)];
