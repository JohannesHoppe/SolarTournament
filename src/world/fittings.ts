import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxUv, deckSurface, STATION_TILE, stationSurface, surfaced, wornSurface, type Wear } from '../view/surfaces';
import { cos, sin } from '../detmath';
import { LAMP_GLINT, sheetSteel } from './cladding';
import { glintHeld } from '../view/skylight';

/**
 * What the rooms of the scenes in person (Rask's office, Patience's galley, the Gullet) are lined
 * and fitted with, each part in a surface of its own at its true scale: the walls and the ceiling
 * in the yards' patched plating, plates of half a meter to a meter and a half; the floor a deck
 * of tread plate, worn bright where the boots go; the furniture in painted sheet steel, chipped
 * and grimy; and the trim that makes a room of plates out of a box: a rib every RIB_STEP along
 * each wall, a skirting rail at its foot and a rail under the ceiling, pipe runs on brackets.
 */

/** The walls' plating repeats every WALL_TILE units (4 m): its plates of 0.5 to 1.5 m, its stencils some 14 cm high. */
export const WALL_TILE = STATION_TILE / 2;
/** The furniture's painted steel repeats every FURNITURE_TILE units (2 m): its sheet's seams half a meter apart, its stencils 10 cm high. */
export const FURNITURE_TILE = 40;
/** How far apart a wall's ribs stand (units, 1.2 m), how wide and how deep each is (units: 12 cm, 8 cm). */
export const RIB_STEP = 24;
const RIB_WIDTH = 2.4;
const RIB_DEPTH = 1.6;
/** The skirting rail at a wall's foot and the rail under its ceiling (units: 20 cm high, 4 cm proud of the ribs). */
const RAIL_HEIGHT = 4;
const RAIL_DEPTH = RIB_DEPTH + 0.8;

/** A room's lining: its stencils' texts, its seed, the paint's tint over the plating. */
export interface Lining {
  key: string;
  seed: number;
  tint: number;
  texts: readonly string[];
}

const materials = new Map<string, THREE.MeshStandardMaterial>();
const kept = (key: string, make: () => THREE.MeshStandardMaterial) => {
  let material = materials.get(key);
  if (!material) materials.set(key, (material = make()));
  return material;
};

/** The walls' and the ceiling's plating: the yards' plating (see view/surfaces, stationSurface) with its relief, in the room's paint. */
export function wallPlating(lining: Lining): THREE.MeshStandardMaterial {
  return kept(`walls:${lining.key}`, () => {
    const surface = stationSurface(lining.seed, lining.texts);
    return new THREE.MeshStandardMaterial({ map: surface.map, roughnessMap: surface.orm, metalnessMap: surface.orm, roughness: 1, metalness: 1, normalMap: surface.normal, color: lining.tint });
  });
}

/** The floor's tread plate (see view/surfaces, deckSurface), in `tint`. */
export function deckPlate(seed: number, tint = 0xb4b0a8): THREE.MeshStandardMaterial {
  return kept(`deck:${seed}:${tint}`, () => {
    const surface = deckSurface(seed);
    return new THREE.MeshStandardMaterial({ map: surface.map, roughnessMap: surface.orm, metalnessMap: surface.orm, roughness: 1, metalness: 1, normalMap: surface.normal, color: tint });
  });
}

/** The furniture's sheet steel, painted and worn through: chipped, scratched, grimy, rust at its seams, a stencil or two. */
const FURNITURE: Wear = { rust: 0.35, chips: 0.55, grime: 0.6, scratches: 0.7, seams: 0.55, stencils: [], roughness: 0.62, metalness: 0.25, flakes: true };

/** Painted sheet steel for furniture in `color` (see world/cladding, sheetPixels), dull enough that no lamp over it blinds; or, with `stencils` on it, the riveted sheet of the depots' crates (see FURNITURE). */
export function paintedSteel(seed: number, color: number, stencils: readonly string[] = []): THREE.MeshStandardMaterial {
  return kept(`steel:${seed}:${color}:${stencils.join('|')}`, () => !stencils.length ? sheetSteel(seed, color) : new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(seed, { ...FURNITURE, stencils }), 0.5), color }));
}

/** Seat padding in cracked vinyl: worn shiny where people sat, split along its seams, grimy. */
const VINYL: Wear = { rust: 0, chips: 0.25, grime: 0.7, scratches: 0.8, seams: 0.35, stencils: [], roughness: 0.68, metalness: 0.02, relief: 'flush' };

/** A seat's padding in cracked vinyl of `color` (see VINYL). */
export function upholstery(seed: number, color: number): THREE.MeshStandardMaterial {
  return kept(`vinyl:${seed}:${color}`, () => new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(seed, VINYL), 0.3), color }));
}

/**
 * A sign bent round a round body (a cab, a tank, a bottle, a drum), never a flat board floating
 * before it: a band of a cylinder about y of `radius` (units), `width` along its arc and `height`
 * tall, its middle facing out along `facing` (quarter turns from +z towards +x: 0 faces +z, 1 +x,
 * 2 -z, 3 -x), its picture reading left to right from outside. Looks only.
 */
export function wrappedSign(width: number, height: number, radius: number, facing: number): THREE.BufferGeometry {
  const arc = width / radius;
  return new THREE.CylinderGeometry(radius, radius, height, Math.max(8, Math.ceil(arc * 16)), 1, true, (facing * Math.PI) / 2 - arc / 2, arc);
}

/**
 * A sign laid along a round body lying along x (a hull, a vault), never a flat board standing off
 * it: a band `length` along x (its middle at x 0) and `height` round the body, `radius(x)` from
 * the x axis at each x (a hull that swells and tapers: the sign follows it), its middle at
 * `centre` (rad round x from +z towards +y), its picture reading along +x seen from +z. Looks only.
 */
export function sleeveSign(length: number, height: number, radius: (x: number) => number, centre: number): THREE.BufferGeometry {
  // a flat band of the sign's size, each point then laid round the body at its height along the arc
  const geometry = new THREE.PlaneGeometry(length, height, 24, 8);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const r = radius(x);
    const angle = centre + position.getY(i) / r;
    position.setXYZ(i, x, r * sin(angle), r * cos(angle));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A lamp's shade, `radius` across its mouth and `height` tall, seen from under it too: a painted cone, its middle at the origin. */
export function lampshade(radius: number, height: number): THREE.Mesh {
  const paint = kept('shade', () => Object.assign(glintHeld(sheetSteel(1, 0x4c4f48).clone(), LAMP_GLINT), { side: THREE.DoubleSide }));
  return new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius, height, 40, 1, true), paint);
}

/** A box `w` by `h` by `d` about (x, y, z), not indexed, as `laid` and `joined` take it. */
export const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();

/** A tube of `radius` (units) from `a` to `b`: a chair's frame, a stool's footring post, a rail. */
export function tube(a: THREE.Vector3, b: THREE.Vector3, radius: number, sides = 8): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  const length = along.length();
  along.normalize();
  const side = new THREE.Vector3(0, 0, 1).cross(along);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  const basis = new THREE.Matrix4().makeBasis(side, along, side.clone().cross(along));
  return new THREE.CylinderGeometry(radius, radius, length, sides).applyMatrix4(basis).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).toNonIndexed();
}

/** A run of tube through `points` (units), each stretch its own tube. */
export const tubeRun = (points: readonly THREE.Vector3[], radius: number, sides = 6) => points.slice(1).map((p, i) => tube(points[i], p, radius, sides));
/** A line hanging between two points (units), sagging `sag` at its middle, in `steps` stretches. */
export const sagging = (a: THREE.Vector3, b: THREE.Vector3, sag: number, steps = 8) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - 4 * sag * t * (1 - t));
  });

/**
 * A crew's mug standing at `at` (its foot, units): 12 cm high and 8 cm across, lidded with a
 * spout to drink through (at Psyche's or Ceres's pull a knock floats a drink out of an open
 * cup), its handle on the side towards +x.
 */
export function mug(at: THREE.Vector3): THREE.BufferGeometry[] {
  const { x, y, z } = at;
  return [
    new THREE.CylinderGeometry(0.8, 0.72, 2.4, 12).translate(x, y + 1.2, z).toNonIndexed(),
    new THREE.CylinderGeometry(0.86, 0.86, 0.3, 12).translate(x, y + 2.55, z).toNonIndexed(),
    new THREE.CylinderGeometry(0.16, 0.22, 0.6, 6).translate(x - 0.45, y + 2.95, z).toNonIndexed(),
    new THREE.TorusGeometry(0.55, 0.14, 5, 10, Math.PI).applyMatrix4(HANDLE).translate(x + 0.8, y + 1.25, z).toNonIndexed(),
  ];
}
/** A half torus (built in the xy plane, its arc from +x through +y) turned a quarter back about z, to bulge off a mug's side towards +x. */
const HANDLE = new THREE.Matrix4().set(0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);

/** A part without its index (as it is drawn, triangle by triangle), so parts built either way join. */
const unindexed = (part: THREE.BufferGeometry) => (part.index ? part.toNonIndexed() : part);
/** Parts joined into one geometry. */
export const joined = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(unindexed));

/** A room's parts in one of its materials, laid at `tile`: one mesh. */
export function laid(parts: THREE.BufferGeometry[], material: THREE.Material, tile: number): THREE.Mesh {
  return new THREE.Mesh(joined(parts.map((part) => boxUv(unindexed(part), tile))), material);
}

/**
 * A wall of a room as its trim sees it: the axis it runs along, where it stands across that axis
 * (its face inside the room), which way the room lies from it, from where to where along it it
 * runs, how high the room is, and the stretches along it where no rib stands (a window, a door,
 * a sign, a hole).
 */
export interface Wall {
  along: 'x' | 'z';
  at: number;
  inward: 1 | -1;
  from: number;
  to: number;
  height: number;
  open?: readonly (readonly [number, number])[];
}

/** A box on a wall: `s` along it, `y` up, `d` out from its face into the room, of size (length along, height, depth). */
export function onWall(wall: Wall, length: number, height: number, depth: number, s: number, y: number, d: number): THREE.BufferGeometry {
  const out = wall.at + wall.inward * d;
  const geometry = wall.along === 'x' ? new THREE.BoxGeometry(length, height, depth).translate(s, y, out) : new THREE.BoxGeometry(depth, height, length).translate(out, y, s);
  return geometry.toNonIndexed();
}

/**
 * A wall's trim: ribs every RIB_STEP from its floor to its ceiling (none in its open stretches), a
 * skirting rail along its foot and a rail under its ceiling, each broken where the wall is open.
 */
export function wallTrim(wall: Wall): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const open = (s: number, reach: number) => (wall.open ?? []).some(([a, b]) => s + reach > a && s - reach < b);
  const first = wall.from + RIB_STEP / 2;
  for (let s = first; s < wall.to - RIB_STEP / 4; s += RIB_STEP) {
    if (!open(s, RIB_WIDTH)) parts.push(onWall(wall, RIB_WIDTH, wall.height, RIB_DEPTH, s, wall.height / 2, RIB_DEPTH / 2));
  }
  // the rails, in stretches between the open ones
  const cuts = [...(wall.open ?? [])].sort((a, b) => a[0] - b[0]);
  let start = wall.from;
  for (const [a, b] of [...cuts, [wall.to, wall.to] as const]) {
    const end = Math.min(a, wall.to);
    if (end - start > 1) {
      for (const y of [RAIL_HEIGHT / 2, wall.height - RAIL_HEIGHT / 2]) parts.push(onWall(wall, end - start, RAIL_HEIGHT, RAIL_DEPTH, (start + end) / 2, y, RAIL_DEPTH / 2));
    }
    start = Math.max(start, b);
  }
  return parts;
}

/** A cylinder built along y laid along x or z (a quarter turn about z or x, no trigonometry). */
const ALONG = {
  x: new THREE.Matrix4().set(0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1),
  z: new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1),
} as const;

/** How far apart a pipe run's brackets are (units, 1.2 m: one on every rib). */
const BRACKET_STEP = RIB_STEP;

/**
 * Pipes run along a wall under its ceiling, `drop` below it: one of each radius in `radii`
 * (units), side by side out from the wall, held by a bracket on every rib.
 */
export function pipeRun(wall: Wall, drop: number, radii: readonly number[]): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const y = wall.height - drop;
  let out = RAIL_DEPTH;
  const length = wall.to - wall.from;
  const middle = (wall.from + wall.to) / 2;
  for (const radius of radii) {
    out += radius + 0.6;
    const pipe = new THREE.CylinderGeometry(radius, radius, length, 10).applyMatrix4(ALONG[wall.along]);
    const across = wall.at + wall.inward * out;
    parts.push((wall.along === 'x' ? pipe.translate(middle, y, across) : pipe.translate(across, y, middle)).toNonIndexed());
    out += radius + 0.6;
  }
  // a strap of flat bar round them from the wall on every rib
  for (let s = wall.from + RIB_STEP / 2; s < wall.to; s += BRACKET_STEP) parts.push(onWall(wall, 1.2, 1, out, s, y + Math.max(...radii) + 0.5, out / 2));
  return parts;
}
