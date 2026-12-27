import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ, setFromAxisAngle } from '../detthree';
import { Randomizer } from '../random';
import { boxUv, industrialSurface, surfaced } from '../view/surfaces';
import { away, type Stand } from './footing';
import { type GroundGrid, gridHeight } from './groundlod';
import { type Puddle, puddleField } from './puddles';
import { type Strewn, strewnChunks } from './strewn';
import type { TraceSite } from './traces';

/**
 * The rubbish round the places people live and work at. Nobody in the system carries anything
 * away: what broke was thrown behind the next wall, a drum that leaked was left in its puddle, a
 * rover that died was stripped where it stood. So every busy site lies in its own litter (see
 * TraceSite.litter), in heaps where it was always tipped, single pieces between them, thinning
 * out within a few hundred meters into the wilds: drums, crates, tanks, bent plates, girders,
 * wheels, containers, dead rovers, the oil that ran out of them still wet, for it was made for
 * vacuum. Only the rich have theirs carried off. In the pieces' true sizes, from a fixed seed, on
 * the ground as it is drawn. Looks only.
 */

/** Paints of what is thrown away: bare steel, rust, faded red, ochre, green, the haulers' blue, soot. */
const PAINTS = [0x6d6a66, 0x6b3d22, 0x7a2a1c, 0x8a6a2c, 0x46553c, 0x33485f, 0x24211f] as const;

/** `geometry` in one paint, its texture laid on at true scale. */
function painted(geometry: THREE.BufferGeometry, color: number, shade = 1): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const [tint, count] = [new THREE.Color(color).multiplyScalar(shade), flat.getAttribute('position').count];
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return boxUv(flat, 160);
}

/** Whether the shapes are being built as they are seen from afar: fewer corners round, no hoops or straps (see litterKinds). */
let far = false;

/** A drum of ship's fluids (units: 1.9 m high, 1.3 m across), its hoops, its lid; standing on y = 0. */
function drum(color: number): THREE.BufferGeometry[] {
  return [
    painted(new THREE.CylinderGeometry(13, 13, 38, far ? 6 : 14).translate(0, 19, 0), color),
    ...(far ? [] : [1.5, 13, 25, 36.5]).map((y) => painted(new THREE.CylinderGeometry(13.9, 13.9, 1.6, 14).translate(0, y, 0), color, 0.75)),
  ];
}
/** A crate, one board stove in. */
const crate = (color: number, size: number) => [painted(new THREE.BoxGeometry(size, size * 0.7, size * 0.8).translate(0, size * 0.35, 0), color), painted(new THREE.BoxGeometry(size * 1.04, size * 0.08, size * 0.84).translate(0, size * 0.62, 0), color, 0.6)];
/** A wheel of a rover (3 m across), its rim and hub. */
const wheel = () => far ? [painted(rotateX(new THREE.CylinderGeometry(30, 30, 14, 8), Math.PI / 2), 0x24211f)] : [painted(new THREE.TorusGeometry(23, 8, 7, 16), 0x24211f), painted(rotateX(new THREE.CylinderGeometry(15, 15, 9, 10), Math.PI / 2), PAINTS[0])];
/** A plate torn off a hull, bent along a line. */
function plate(r: Randomizer, color: number): THREE.BufferGeometry[] {
  const [w, d] = [r.range(50, 130), r.range(40, 90)];
  const sheet = new THREE.BoxGeometry(w, 1.6, d, far ? 2 : 6, 1, far ? 1 : 3);
  const at = sheet.getAttribute('position');
  const [bend, twist] = [r.range(0.004, 0.012), r.range(-0.003, 0.003)];
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + bend * at.getX(i) * at.getX(i) + twist * at.getX(i) * at.getZ(i));
  sheet.computeVertexNormals();
  return [painted(sheet, color)];
}
/** A tank of a ship (6 m long), domed at both ends, a strap round it. */
const tank = (color: number) => [painted(rotateZ(new THREE.CapsuleGeometry(28, 74, far ? 2 : 5, far ? 7 : 14), Math.PI / 2).translate(0, 26, 0), color), painted(rotateZ(new THREE.CylinderGeometry(29.5, 29.5, 6, far ? 7 : 14), Math.PI / 2).translate(18, 26, 0), PAINTS[6])];

/** A container of the haulers (12 m long), ribbed, one leaf of its door hanging open. */
function container(color: number): THREE.BufferGeometry[] {
  const parts = [painted(new THREE.BoxGeometry(240, 96, 96).translate(0, 48, 0), color, 0.8)];
  if (!far) for (let x = -112; x <= 112; x += 16) for (const z of [-49, 49]) parts.push(painted(new THREE.BoxGeometry(8, 88, 3).translate(x, 48, z), color));
  for (const x of [-118, 118]) for (const z of [-47, 47]) parts.push(painted(new THREE.BoxGeometry(7, 98, 7).translate(x, 49, z), color, 0.6));
  parts.push(painted(rotateY(new THREE.BoxGeometry(46, 90, 2).translate(23, 48, 0), -0.7).translate(120, 0, 46), color), painted(new THREE.BoxGeometry(1, 84, 40).translate(121, 48, 24), 0x050505));
  return parts;
}

/** A rover left where it died (7 m long): its frame down on one side, its cab's glass out, two wheels gone, one lying beside it. */
function rover(color: number): THREE.BufferGeometry[] {
  const body = [
    ...[painted(new THREE.BoxGeometry(140, 12, 52).translate(0, 34, 0), PAINTS[0], 0.6), painted(new THREE.BoxGeometry(52, 40, 54).translate(36, 60, 0), color), painted(new THREE.BoxGeometry(54, 16, 48).translate(37, 64, 0), 0x070809)],
    painted(new THREE.BoxGeometry(70, 16, 50).translate(-32, 48, 0), color, 0.7),
    ...[[46, 27], [-46, 27], [46, -27]].flatMap(([x, z]) => wheel().map((part) => part.translate(x, 26, z))),
  ].map((part) => rotateX(part, -0.16));
  return [...body, ...wheel().map((part) => rotateX(part, Math.PI / 2 - 0.1).translate(-70, 8, -66))];
}

/** A heap (some 25 m across): what was tipped here for years, each piece fallen as it would, the big ones under the small. */
function heap(r: Randomizer): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const paint = () => PAINTS[r.nextInt() % PAINTS.length];
  const turn = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const drop = (pieces: THREE.BufferGeometry[], lean: number, out: number, up = 0) => {
    const a = r.range(0, Math.PI * 2);
    const d = out * Math.sqrt(r.nextFloat());
    axis.set(r.range(-1, 1), 0, r.range(-1, 1)).normalize();
    setFromAxisAngle(turn, axis, lean);
    const spin = r.range(0, Math.PI * 2);
    for (const piece of pieces) parts.push(rotateY(piece, spin).applyQuaternion(turn).translate(cos(a) * d, up * (1 - d / out), sin(a) * d));
  };
  drop(tank(paint()), r.range(0, 0.25), 90);
  for (let k = 0; k < 5; k++) drop(plate(r, paint()), r.range(0.1, 0.6), 150, 50);
  for (let k = 0; k < 4; k++) drop(crate(paint(), r.range(24, 44)), r.range(0, 0.7), 170, 25);
  for (let k = 0; k < 4; k++) drop(drum(paint()).map((part) => (k ? rotateZ(part, Math.PI / 2).translate(0, 13, 0) : part)), k ? 0.05 : 0, 190, 0);
  for (let k = 0; k < 3; k++) drop([painted(new THREE.BoxGeometry(r.range(120, 220), 9, 12).translate(0, 8, 0), paint(), 0.8)], r.range(0.05, 0.35), 110, 40);
  for (let k = 0; k < 2; k++) drop(wheel(), Math.PI / 2 - 0.12, 200, 8);
  for (let k = 0; k < 16; k++) {
    const size = r.range(6, 18);
    drop([painted(new THREE.BoxGeometry(size, size * r.range(0.2, 0.8), size * r.range(0.4, 1)), paint(), 0.8)], r.range(0, 1.2), 260, 10);
  }
  return parts;
}

/** What lies about, by kind: its shape, how large it is across (units), how much of a site's litter it is. */
interface Kind {
  shape: THREE.BufferGeometry;
  /** The same with fewer faces, for those far off. */
  far: THREE.BufferGeometry;
  size: number;
  share: number;
  /** How large a puddle runs out of it now and then (units, none unless given). */
  leaks?: number;
}
/** How far a far shape's faces stray from the full one's (units, 25 cm: a drum's hoops, a tank's corners). */
const FAR_STRAY = 5;
let kinds: Kind[] | null = null;
function litterKinds(): Kind[] {
  if (kinds) return kinds;
  far = true;
  // the same seed lays both alike
  const coarse = buildKinds();
  far = false;
  return (kinds = buildKinds().map((kind, k) => ({ ...kind, far: coarse[k].shape })));
}
function buildKinds(): Omit<Kind, 'far'>[] {
  const r = new Randomizer(4720);
  const lying = (parts: THREE.BufferGeometry[]) => parts.map((part) => rotateZ(part, Math.PI / 2).translate(19, 13, 0));
  const kind = (parts: THREE.BufferGeometry[], share: number, leaks?: number) => {
    const shape = mergeGeometries(parts);
    shape.computeBoundingBox();
    return { shape, size: shape.boundingBox!.getSize(new THREE.Vector3()).length(), share, leaks };
  };
  return [
    kind(heap(r), 0.16, 150),
    kind(heap(r), 0.14, 110),
    // drums as they were set down, one of them tipped over
    kind([...drum(PAINTS[2]), ...drum(PAINTS[5]).map((part) => part.translate(31, 0, 6)), ...lying(drum(PAINTS[3])).map((part) => rotateY(part, 0.6).translate(-20, 0, 40))], 0.26, 95),
    kind(lying(drum(PAINTS[1])), 0.16, 80),
    kind(container(PAINTS[5]), 0.05),
    kind(container(PAINTS[1]), 0.05),
    kind(rover(PAINTS[3]), 0.06, 120),
    kind([...plate(r, PAINTS[0]), ...plate(r, PAINTS[1]).map((part) => rotateX(part, 0.2).translate(50, 6, 30))], 0.12),
  ];
}

/** Pieces round a site of the full traffic, the heaps they gather round, how far out from its edge most lie (units, 90 m). */
const PIECES = 90;
const TIPS = 5;
const SPREAD = 1800;
/** No litter on ground steeper than this (rise over run), nor nearer than this to a wall (units, 4 m). */
const STEEP = 0.45;
const CLEAR = 80;
/** How far a puddle lies over the ground (units, 20 cm: under what the ground's small relief could cover). */
const LIFT = 4;

/** What lies where round `sites` on `grid`: each kind's pieces and the puddles run out of them. */
export function litterPlan(seed: number, sites: readonly TraceSite[], stands: readonly Stand[], grid: GroundGrid): { pieces: Strewn[][]; oil: Puddle[] } {
  const r = new Randomizer(seed);
  const all = litterKinds();
  const pieces: Strewn[][] = all.map(() => []);
  const oil: Puddle[] = [];
  const height = (x: number, z: number) => gridHeight(grid, x, z);
  const inWall = (x: number, z: number, size: number) => stands.some((stand) => stand.prints.some((print) => away(print, x - stand.x, z - stand.z) < CLEAR + size / 2));
  const up = new THREE.Vector3();
  const spin = new THREE.Quaternion();
  for (const { x, z, size, busy, litter = 1, town } of sites) {
    const share = Math.min(1, busy) * litter;
    const tips = Array.from({ length: TIPS }, () => [r.range(0, Math.PI * 2), r.nextFloat()]);
    for (let k = 0; k < PIECES * share; k++) {
      // most round the places where it was always tipped, the rest anywhere
      const [tipAngle, tipOut] = tips[r.nextInt() % TIPS];
      const loose = r.nextFloat() < 0.35;
      const angle = loose ? r.range(0, Math.PI * 2) : tipAngle + r.range(-1, 1) * r.nextFloat() * 0.35;
      const out = (loose ? r.nextFloat() * r.nextFloat() * 2.2 : tipOut + r.range(-1, 1) * r.nextFloat() * 0.4) * SPREAD;
      const d = town ? size * Math.sqrt(r.nextFloat()) * 1.1 : size + Math.max(0, out);
      const [px, pz] = [x + cos(angle) * d, z + sin(angle) * d];
      let pick = r.nextFloat();
      let kind = 0;
      while (kind < all.length - 1 && pick > all[kind].share) pick -= all[kind++].share;
      const [turn, scale, wet] = [r.range(0, Math.PI * 2), r.range(0.9, 1.15), r.nextFloat()];
      const step = 60;
      const [slopeX, slopeZ] = [(height(px + step, pz) - height(px - step, pz)) / (2 * step), (height(px, pz + step) - height(px, pz - step)) / (2 * step)];
      if (slopeX * slopeX + slopeZ * slopeZ > STEEP * STEEP || inWall(px, pz, all[kind].size)) continue;
      // set on the ground as it leans, a hand deep in the dust
      up.set(-slopeX, 1, -slopeZ).normalize();
      const orientation = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, up).multiply(setFromAxisAngle(spin, THREE.Object3D.DEFAULT_UP, turn));
      pieces[kind].push({ matrix: new THREE.Matrix4().compose(new THREE.Vector3(px, height(px, pz) - 2, pz), orientation, new THREE.Vector3(scale, scale, scale)), size: all[kind].size * scale });
      const { leaks } = all[kind];
      if (leaks && wet < 0.6) oil.push({ x: px + cos(turn) * leaks * 0.5, z: pz + sin(turn) * leaks * 0.5, radius: leaks * (0.6 + wet) });
    }
  }
  return { pieces, oil };
}

let paint: THREE.MeshStandardMaterial | null = null;

/** The litter round `sites` on the ground whose drawn grid is `grid`, in the ground's frame, clear of the `stands`' walls. */
export function groundLitter(seed: number, sites: readonly TraceSite[], stands: readonly Stand[], grid: GroundGrid): THREE.Group {
  const { pieces, oil } = litterPlan(seed, sites, stands, grid);
  if (!paint) {
    paint = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(4721), 1), color: 0xffffff, vertexColors: true });
    // shared by every ground: none of them makes it its own (see world/lineae, icyGround)
    paint.userData.litter = true;
  }
  const reach = Math.max(grid.nx * grid.cellX, grid.nz * grid.cellZ) / 2;
  const group = new THREE.Group();
  pieces.forEach((list, k) => {
    if (!list.length) return;
    const { shape, far } = litterKinds()[k];
    const strewn = strewnChunks(shape, paint!, list, reach, 5, { shape: far, stray: FAR_STRAY });
    strewn.traverse((object) => (object.castShadow = object instanceof THREE.Mesh));
    group.add(strewn);
  });
  return group.add(puddleField(oil, 'oil', (x, z) => gridHeight(grid, x, z), LIFT, reach, 5));
}
