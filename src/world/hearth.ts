import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import type { Surface } from '../view/contact';
import { breadTexture, craterNightTexture, drawingTexture, quiltTexture, rugTexture, suitClothTexture } from '../view/homespun';
import { glintHeld } from '../view/skylight';
import { DECK_TILE, industrialSurface, screenTexture, surfaced } from '../view/surfaces';
import { mattress } from './bedding';
import { CLIFF_X, onPlace, TERRACE } from './ceres';
import { hewn, hewnFace } from './cladding';
import { drape, wool } from './clinic';
import { Clutter, coatOnHook } from './clutter';
import { box, deckPlate, FURNITURE_TILE, joined, laid, lampshade, paintedSteel, pipeRun, sagging, tube, tubeRun, type Wall } from './fittings';
import { fit, Fixtures } from './fixtures';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * Yelka's room in the oldest quarter of Occator (docs/campaign/STORY.md, "Good night, Ma"), a scene
 * in person (see campaign/scenes, 'hearth'): one room of 4.4 by 3.6 m hewn into the cliff and
 * limewashed by hand, where an old Rockborn woman has lived all her life and brought up a son.
 * Nothing in it is new and everything in it is looked after: a stove with a pot of soup on it, a
 * table under a lamp with a checked cloth and two chairs, one of them never sat on, a bed under a
 * quilt of patches with a round window over it on the crater's night, a rag rug, his jacket on its
 * hook; and on the chest of drawers, where another would keep a shrine, the receiver his ship
 * calls on every evening, its small lamp lit, a child's drawing over it and the jar she has saved
 * in beside it. Built in its own frame (the floor's middle at the origin, y up, the door towards
 * +x, the window towards -x) and set at HEARTH in the world.
 */

/** Where the room lies: in the rock of the wall's first cliff, among the old galleries beside the market. */
export const HEARTH = onPlace(CLIFF_X + 2600, TERRACE + 4200, -3000);
/** The room's inner half extents (units: 4.4 m long, 3.6 m wide, 2.3 m high). */
const HALF = new THREE.Vector3(44, 23, 36);
const SEED = 9420;
/** Where the clone stands, a step in from the door, and its eyes over the floor (units, 1.7 m). */
export const HEARTH_DOOR = new THREE.Vector3(27, 0, 4);
export const HEARTH_EYE = 34;
/** Where Yelka stands: between her stove and the table. */
export const HEARTH_SPOTS = { yelka: new THREE.Vector3(-13, 0, -7) } as const;

/** The table (units: its middle, 95 by 75 cm, 75 cm high), the stove, the chest of drawers under the drawing, the bed along the window's wall. */
const TABLE = { x: -7, z: 15, w: 19, d: 15, top: 15 } as const;
const STOVE = { x: -8, w: 15, d: 11, top: 17.5 } as const;
const CHEST = { x: -HALF.x + 5.5, z: -19, w: 11, d: 22, top: 17 } as const;
const BED = { x: -HALF.x + 9.5, from: -4, to: HALF.z - 1, w: 17, top: 9.5 } as const;
const WINDOW = { y: 28, z: 14, radius: 6.5 } as const;
/** The receiver on the chest, and its small lamp. */
const RECEIVER = new THREE.Vector3(CHEST.x + 0.5, CHEST.top, CHEST.z - 3);

/**
 * The room's light: the lamp hung low over the table under a shade of cloth, warm, the cloth under it bright and the
 * walls falling away into brown; the stove's fire through its door; the receiver's amber lamp, the
 * one light in the room that is never put out; the window's trace of blue on the quilt.
 */
const LAMP = new THREE.Vector3(TABLE.x, 36, TABLE.z - 2);
const LAMPS: readonly Lamp[] = [
  { at: [LAMP.x, LAMP.y - 1.5, LAMP.z], aim: [LAMP.x - 1, 0, LAMP.z - 5], color: 0xffc68a, level: 2.3, angle: 1.25, penumbra: 0.75, soft: 7, reach: 160, rank: 0, air: 1.6e-4, wide: 0.45, through: 0.07 },
  // the old gallery's lamp over her counter, by which she cooks
  { at: [20, HALF.y * 2 - 3.5, -20], aim: [20, 15, -28], color: 0xffb878, level: 0.95, angle: 1.1, penumbra: 0.9, soft: 6, reach: 110, rank: 1, wide: 0.5, housing: { look: 'cage', off: 3.5 } },
];
const SPILLS: readonly Spill[] = [
  // the fire on the rug and on her skirt
  { at: [STOVE.x, 7, -HALF.z + STOVE.d + 9], color: 0xff9248, level: 2.2, reach: 80 },
  { at: [RECEIVER.x + 6, RECEIVER.y + 4, RECEIVER.z + 1], color: 0xffa040, level: 0.45, reach: 34 },
];
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] },
  { y: TABLE.top + 0.15, rect: [TABLE.x - TABLE.w / 2, TABLE.z - TABLE.d / 2, TABLE.x + TABLE.w / 2, TABLE.z + TABLE.d / 2] },
  { y: CHEST.top, rect: [CHEST.x - CHEST.w / 2, CHEST.z - CHEST.d / 2, CHEST.x + CHEST.w / 2, CHEST.z + CHEST.d / 2] },
];

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lathe = (points: readonly (readonly [number, number])[], sides = 28) => new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), sides);
const glowing = (r: number, g: number, b: number, by: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b).multiplyScalar(by), toneMapped: false });

/** The stove's bell (units: radius out and height up), from its throat to its mouth. */
const BELL: readonly (readonly [number, number])[] = [[0, 2.4], [3.4, 2.4], [4.4, 5], [5.5, 8], [6.4, 11.4], [7, 14.6], [7.2, 16.6]];
/** The bell's cooling tubes, and the height of its lowest slot and from one to the next. */
const TUBES = 72;
const SLOT_Y = 6.6;
const SLOT_STEP = 1.5;
const bell = (profile: typeof BELL) => new THREE.LatheGeometry(profile.map(([out, up]) => new THREE.Vector2(out, up)), 48);
/** How wide the bell is at the height `y`. */
function bellWide(y: number): number {
  const k = Math.max(1, BELL.findIndex(([, up]) => up > y));
  const [[a, low], [b, high]] = [BELL[k - 1], BELL[k]];
  return a + ((b - a) * (y - low)) / (high - low);
}
/** The cloth's panels round the lamp's shade, and the points between two seams. */
const PANELS = 8;
const PER_PANEL = 8;
/**
 * The shade over the table as she sewed it: panels of cloth pulled in between their wires, a
 * seam where two meet and a hem round the mouth, both twice the cloth and so darker; the bulb
 * glowing through them brightest where it is near, the top and the seams' folds dim.
 */
function shadeCloth(radius: number, height: number): THREE.BufferGeometry {
  const cloth = new THREE.CylinderGeometry(radius * 0.16, radius, height, PANELS * PER_PANEL, 14, true);
  const [at, uv] = [cloth.attributes.position, cloth.attributes.uv];
  const tone = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const column = i % (PANELS * PER_PANEL + 1);
    // 0 at a seam, 1 in a panel's middle; 0 at the top, 1 at the hem
    const middle = 1 - Math.abs(((column % PER_PANEL) / PER_PANEL) * 2 - 1);
    const down = 0.5 - at.getY(i) / height;
    const slack = 1 - 0.09 * sin(middle * (Math.PI / 2)) * down;
    at.setX(i, at.getX(i) * slack);
    at.setZ(i, at.getZ(i) * slack);
    const seam = middle === 0 ? 0.42 : 0.8 + 0.2 * middle;
    const hem = down > 0.93 ? 0.45 : 1;
    const light = (0.22 + 0.78 * sin(Math.min(1, down * 1.25) * (Math.PI / 2))) * seam * hem;
    // the thicker the cloth, the redder what comes through
    tone.set([light, light * (0.75 + 0.25 * light), light * (0.5 + 0.5 * light)], i * 3);
    uv.setXY(i, (column / PER_PANEL) * 0.5, down * 0.5);
  }
  cloth.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  cloth.computeVertexNormals();
  return cloth;
}

/** A cloth over the table: flat on it, hanging a hand's breadth over its edges in soft folds. */
function tablecloth(): THREE.BufferGeometry {
  const [hw, hd, over] = [TABLE.w / 2 + 0.2, TABLE.d / 2 + 0.2, 4.2];
  const cloth = rotateX(new THREE.PlaneGeometry((hw + over) * 2, (hd + over) * 2, 72, 60), -Math.PI / 2);
  const at = cloth.attributes.position;
  const uv = cloth.attributes.uv;
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    const [px, pz] = [Math.max(-hw, Math.min(hw, x)), Math.max(-hd, Math.min(hd, z))];
    const [ox, oz] = [Math.abs(x) - Math.abs(px), Math.abs(z) - Math.abs(pz)];
    const drop = Math.max(ox, oz);
    // the folds, deeper towards the hem, a corner's cloth gathered in one
    const fold = (drop / over) * (0.35 + 0.45 * sin(x * 1.1 + z * 1.3) * cos(x * 0.37 - z * 0.53));
    at.setXYZ(i, px + Math.sign(x) * (ox > 0 ? fold : 0), TABLE.top + 0.12 - drop, pz + Math.sign(z) * (oz > 0 ? fold : 0));
    uv.setXY(i, x / 8, z / 8);
  }
  cloth.computeVertexNormals();
  return cloth.translate(TABLE.x, 0, TABLE.z);
}

/** A chair of bent tube, its back's two slats and its seat of board, a knitted cushion on it: standing at (x, z), its back away from where it faces (rad about y, 0 towards +z). */
export function chair(x: number, z: number, turn: number, metal: THREE.BufferGeometry[], boards: THREE.BufferGeometry[], cushions: THREE.BufferGeometry[]) {
  const set = (g: THREE.BufferGeometry) => rotateY(g, turn).translate(x, 0, z);
  for (const s of [-1, 1]) {
    metal.push(...[tube(v(s * 3.9, 0, 3.8), v(s * 3.7, 8.6, 3.6), 0.32), tube(v(s * 3.9, 0, -4.4), v(s * 3.7, 8.6, -3.8), 0.32), tube(v(s * 3.7, 8.6, -3.8), v(s * 3.6, 18.5, -5), 0.32), tube(v(s * 3.8, 3.4, 3.7), v(s * 3.8, 3.4, -4.1), 0.22)].map(set));
  }
  boards.push(set(box(8.2, 0.5, 8.4, 0, 8.8, 0)), set(box(7.4, 1.8, 0.4, 0, 13.4, -4.45)), set(box(7.4, 2.2, 0.4, 0, 17.4, -4.95)));
  const cushion = new THREE.BoxGeometry(7.6, 1, 7.6, 12, 2, 12);
  const at = cushion.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [px, pz] = [at.getX(i) / 3.8, at.getZ(i) / 3.8];
    const full = (1 - px * px * px * px) * (1 - pz * pz * pz * pz);
    at.setY(i, at.getY(i) * (0.35 + 0.75 * full));
  }
  cushion.computeVertexNormals();
  cushions.push(set(cushion.translate(0, 9.6, 0)));
}

/** A spoon lying at (x, y, z), its bowl towards `turn` (rad about y, 0 towards +z): a hollow oval and a handle widening to its end. */
export function spoon(x: number, y: number, z: number, turn: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 4.4, 8, 26).toNonIndexed();
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [s, t] = [at.getX(i) * 2, at.getY(i) + 2.2];
    // from the bowl's tip (0) over the neck to the handle's end (4.4)
    const inBowl = t < 1.4;
    const u = inBowl ? t / 0.7 - 1 : 0;
    const half = inBowl ? Math.max(0.09, 0.46 * Math.sqrt(Math.max(0, 1 - u * u))) : 0.09 + 0.11 * ((t - 1.4) / 3) * ((t - 1.4) / 3);
    const deep = inBowl ? 0.2 * Math.max(0, 1 - u * u) * (1 - s * s) : 0;
    const rise = inBowl ? 0 : 0.3 * sin(((t - 1.4) / 3) * Math.PI * 0.62);
    at.setXYZ(i, s * half, 0.24 - deep + rise, 2.2 - t);
  }
  g.computeVertexNormals();
  return rotateY(g, turn).translate(x, y, z);
}

/** Half a loaf of dark bread, its cut face towards +x: a crust risen and split, flat underneath. */
function halfLoaf(): { crust: THREE.BufferGeometry; crumb: THREE.BufferGeometry } {
  const [rings, sides] = [22, 40];
  const outline = (t: number, a: number) => {
    const out = Math.sqrt(Math.max(0, 1 - t * t * t * t));
    const lump = 1 + 0.03 * sin(a * 3 + t * 5) + 0.02 * sin(a * 7 - t * 9);
    return v(t * 2.7, Math.max(-0.62, sin(a) * 1.25 * out * lump), cos(a) * 1.6 * out * lump);
  };
  const crust = new THREE.PlaneGeometry(1, 1, sides, rings);
  const at = crust.attributes.position;
  for (let i = 0; i < at.count; i++) at.setXYZ(i, ...outline(-1 + (at.getY(i) + 0.5) * 1.35, (at.getX(i) + 0.5) * Math.PI * 2).toArray());
  crust.computeVertexNormals();
  const crumb = new THREE.CircleGeometry(1, sides);
  const face = crumb.attributes.position;
  const uv = crumb.attributes.uv;
  for (let i = 0; i < face.count; i++) {
    const p = i ? outline(0.35, ((i - 1) / sides) * Math.PI * 2) : v(0.35 * 2.7, 0.2, 0);
    face.setXYZ(i, p.x, p.y, p.z);
    uv.setXY(i, p.z / 4 + 0.5, p.y / 4 + 0.5);
  }
  crumb.computeVertexNormals();
  return { crust, crumb };
}

let built: THREE.Group | null = null;

/** The room, built the first time. */
export function hearth(): THREE.Group {
  if (built) return built;
  const { x: hx, y: hy, z: hz } = HALF;
  const top = hy * 2;
  const r = new Randomizer(SEED);
  const root = new THREE.Group();
  const steel = glintHeld(new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(SEED, ['OCCATOR 3']), 0.6), color: 0x5a554c }), 0.4);
  const cloth = (map: THREE.Texture, repeat = 1) => {
    if (repeat !== 1) map.repeat.setScalar(repeat);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  };

  // the hole, hewn and limewashed, a floor of old deck plate under the rug
  root.add(laid([box(hx * 2 + 6, 4, hz * 2 + 6, 0, -2, 0)], deckPlate(SEED, 0x7a7266), DECK_TILE));
  const rock = (length: number, height: number, turn: number, x: number, y: number, z: number, seed: number) => rotateY(hewnFace(length, height, 2, SEED + seed, 2), turn).translate(x, y, z);
  const windowed = rock(hz * 2, top, Math.PI / 2, -hx, hy, 0, 4);
  root.add(new THREE.Mesh(joined([
    rotateX(hewnFace(hx * 2, hz * 2, 2, SEED + 1, 2), Math.PI / 2).translate(0, top, 0),
    rock(hx * 2, top, 0, 0, hy, -hz, 2),
    rock(hx * 2, top, Math.PI, 0, hy, hz, 3),
    windowed,
    rock(hz * 2, top, -Math.PI / 2, hx, hy, 0, 5),
  ]), hewn(SEED, 0xd8c8a8)));
  const wall: Record<'stove' | 'coat' | 'window' | 'door', Wall> = {
    stove: { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: top },
    coat: { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: top },
    window: { along: 'z', at: -hx, inward: 1, from: -hz, to: hz, height: top },
    door: { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: top },
  };
  const [metal, boards, cushions]: THREE.BufferGeometry[][] = [[], [], []];
  metal.push(...pipeRun(wall.stove, 4, [1.1, 0.7]));

  // the window over the bed: a hull's old porthole let into the rock, the crater's night behind it
  const pane = (g: THREE.BufferGeometry, out: number) => rotateY(g, Math.PI / 2).translate(-hx + out, WINDOW.y, WINDOW.z);
  root.add(new THREE.Mesh(pane(new THREE.CircleGeometry(WINDOW.radius, 40), 0.35), new THREE.MeshBasicMaterial({ map: craterNightTexture(), toneMapped: false })));
  root.add(new THREE.Mesh(pane(new THREE.CircleGeometry(WINDOW.radius, 40), 0.6), new THREE.MeshPhysicalMaterial({ color: 0x10141a, transparent: true, opacity: 0.18, roughness: 0.12, metalness: 0, depthWrite: false })));
  metal.push(pane(new THREE.TorusGeometry(WINDOW.radius + 0.5, 0.95, 10, 44), 0.5).toNonIndexed());
  for (let k = 0; k < 8; k++) metal.push(pane(rotateX(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 8), Math.PI / 2).translate(cos((k / 8) * Math.PI * 2) * (WINDOW.radius + 0.6), sin((k / 8) * Math.PI * 2) * (WINDOW.radius + 0.6), 0), 1.5).toNonIndexed());

  // the bed along that wall: a frame of tube, its mattress, a pillow, the quilt tucked in
  const middle = (BED.from + BED.to) / 2;
  const long = BED.to - BED.from;
  for (const z of [BED.from, BED.to - 0.8]) {
    for (const s of [-1, 1]) metal.push(tube(v(BED.x + (s * BED.w) / 2, 0, z), v(BED.x + (s * BED.w) / 2, z === BED.from ? 15 : 19, z), 0.5));
    for (const y of z === BED.from ? [14.6, 11] : [18.6, 14.5, 10.5]) metal.push(tube(v(BED.x - BED.w / 2, y, z), v(BED.x + BED.w / 2, y, z), 0.35));
  }
  for (const s of [-1, 1]) metal.push(box(0.6, 1.8, long, BED.x + (s * BED.w) / 2, BED.top - 3, middle));
  root.add(new THREE.Mesh(joined([mattress(BED.w - 1, -long / 2 + 1, long / 2 - 1.2, SEED + 11).translate(BED.x, BED.top, middle), mattress(BED.w - 5, -4.2, 4.2, SEED + 12).translate(BED.x, BED.top + 1.9, BED.to - 6.5)]), wool(SEED + 13, 0xa89c84, 0.1)));
  const lumps = (x: number, z: number) => 0.35 + 0.3 * sin(x * 0.7 + 1) * sin(z * 0.45) + 0.18 * sin(z * 1.3 + x * 0.4);
  root.add(new THREE.Mesh(drape(BED.w - 0.4, long - 12, lumps, 0.6).translate(BED.x, BED.top, middle - 5), cloth(quiltTexture(), 8 / 26)));

  // the table under its cloth, two chairs: the near one turned out for whoever comes, the other
  // pushed in at its place, where nobody sits
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) metal.push(tube(v(TABLE.x + sx * (TABLE.w / 2 - 1.2), 0, TABLE.z + sz * (TABLE.d / 2 - 1.2)), v(TABLE.x + sx * (TABLE.w / 2 - 1.2), TABLE.top - 0.8, TABLE.z + sz * (TABLE.d / 2 - 1.2)), 0.5));
  boards.push(box(TABLE.w, 0.9, TABLE.d, TABLE.x, TABLE.top - 0.5, TABLE.z));
  root.add(new THREE.Mesh(tablecloth(), cloth(suitClothTexture())));
  chair(TABLE.x + 14, TABLE.z - 1, -Math.PI / 2 - 0.45, metal, boards, cushions);
  chair(TABLE.x - 1, TABLE.z + 11.5, Math.PI, metal, boards, cushions);

  // the stove: a fighter's drive bell stood on its throat, a reactor's shield plate for a top, the fire's slots cut into its flank, its flue
  const stoveZ = -hz + STOVE.d / 2 + 1;
  const front = -hz + STOVE.d + 1;
  const iron = glintHeld(paintedSteel(SEED + 20, 0x2c2a28).clone(), 0.35);
  /** A bar laid round the bell's front at the height `y`, `off` its wall, `thick` through. */
  const round = (y: number, off: number, thick: number) => rotateX(rotateZ(new THREE.TorusGeometry(bellWide(y) + off, thick, 8, 28, 1), Math.PI / 2 - 0.5), Math.PI / 2).translate(STOVE.x, y, stoveZ).toNonIndexed();
  root.add(laid([
    bell(BELL).translate(STOVE.x, 0, stoveZ).toNonIndexed(),
    // its wall of cooling tubes, one against the next, a hoop at every third of its height
    ...Array.from({ length: TUBES }, (_, k) => tubeRun(BELL.slice(1).map(([out, y]) => v(STOVE.x + cos((k / TUBES) * Math.PI * 2) * out, y, stoveZ + sin((k / TUBES) * Math.PI * 2) * out)), 0.34, 6)).flat(),
    // the lips of the slots its fire shows through
    ...[0, 1, 2].flatMap((k) => [-0.45, 0.45].map((over) => round(SLOT_Y + k * SLOT_STEP + over, 0.5, 0.16))),
    ...[2, 4].map((k) => rotateX(new THREE.TorusGeometry(BELL[k][0] + 0.4, 0.3, 8, 48), Math.PI / 2).translate(STOVE.x, BELL[k][1], stoveZ).toNonIndexed()),
    new THREE.CylinderGeometry(6.4, 6.8, 1, 32).translate(STOVE.x, 0.5, stoveZ).toNonIndexed(),
    tube(v(STOVE.x, 0.6, stoveZ), v(STOVE.x, 3, stoveZ), 3.2, 20),
    box(STOVE.w + 1.6, 1, STOVE.d + 1.4, STOVE.x, STOVE.top - 0.5, stoveZ),
    new THREE.CylinderGeometry(3.4, 3.4, 0.3, 28).translate(STOVE.x - 3.6, STOVE.top + 0.1, stoveZ + 0.6).toNonIndexed(),
    new THREE.CylinderGeometry(2.4, 2.4, 0.3, 28).translate(STOVE.x + 4, STOVE.top + 0.1, stoveZ + 0.6).toNonIndexed(),
    tube(v(STOVE.x + 5, STOVE.top, stoveZ - 3.4), v(STOVE.x + 5, top - 8, stoveZ - 3.4), 1.3, 16),
    tube(v(STOVE.x + 5, top - 8, stoveZ - 3.4), v(STOVE.x + 5, top - 6.6, -hz - 1), 1.3, 16),
  ], iron, FURNITURE_TILE));
  // slots cut between the tubes, following the bell round: embers at the grate, hottest in the middle of the lowest, dull towards the ends
  const slots = [0, 1, 2].map((k) => {
    const slot = round(SLOT_Y + k * SLOT_STEP, 0.16, 0.3);
    const uv = slot.getAttribute('uv');
    const heat = Array.from({ length: uv.count }, (_, i) => {
      const along = 1 - Math.abs(uv.getX(i) * 2 - 1);
      const hot = (0.2 + 0.8 * along) * (1 - 0.28 * k) * (0.72 + 0.28 * sin(uv.getX(i) * 23 + k * 2));
      return [hot, hot * hot * 0.55, hot * hot * hot * 0.2];
    }).flat();
    return slot.setAttribute('color', new THREE.Float32BufferAttribute(heat, 3));
  });
  const embers = glowing(1, 0.62, 0.4, 1.3);
  embers.vertexColors = true;
  root.add(new THREE.Mesh(joined(slots), embers));
  // the rail to dry a cloth on, held at both ends under the top
  metal.push(tube(v(STOVE.x - STOVE.w / 2, STOVE.top - 2, front + 1.7), v(STOVE.x + STOVE.w / 2, STOVE.top - 2, front + 1.7), 0.3));
  for (const s of [-1, 1]) metal.push(tube(v(STOVE.x + s * (STOVE.w / 2 - 1), STOVE.top - 2, front + 1.7), v(STOVE.x + s * (STOVE.w / 2 - 1), STOVE.top - 0.9, front - 0.6), 0.25));

  // the pot on it, dented and scoured, a ladle in it; the soup thick to its brim
  const pot = v(STOVE.x - 3.6, STOVE.top + 0.3, stoveZ + 0.6);
  const enamel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(SEED + 1, []), 0.25), color: 0x8a5a44, roughness: 0.5, metalness: 0.1 });
  root.add(laid([lathe([[0, 0], [3, 0], [3.3, 0.5], [3.35, 5], [3.6, 5.2], [3.35, 5.3], [3.1, 5.1], [3.05, 0.6]]).translate(pot.x, pot.y, pot.z), ...[-1, 1].map((s) => rotateY(new THREE.TorusGeometry(0.8, 0.2, 8, 16), Math.PI / 2 - 0.3).translate(pot.x + s * 3.7, pot.y + 4, pot.z))], enamel, 14));
  root.add(new THREE.Mesh(new THREE.CircleGeometry(3.08, 32).applyMatrix4(FLAT).translate(pot.x, pot.y + 4.2, pot.z), new THREE.MeshStandardMaterial({ color: 0x6a3a14, roughness: 0.35 })));
  metal.push(tube(v(pot.x + 1, pot.y + 3.6, pot.z), v(pot.x + 3.2, pot.y + 9.4, pot.z - 1), 0.2));

  // two bowls and spoons on the cloth, one before each chair, and half a loaf on its board
  const ware = new THREE.MeshStandardMaterial({ color: 0x8a8272, roughness: 0.45, metalness: 0 });
  const bowl = (x: number, z: number) => lathe([[0, 0], [1.2, 0], [1.4, 0.3], [2.5, 1.7], [2.65, 1.75], [2.45, 1.5], [1.3, 0.5], [0, 0.4]]).translate(x, TABLE.top + 0.2, z);
  root.add(new THREE.Mesh(joined([bowl(TABLE.x + 5, TABLE.z - 1), bowl(TABLE.x - 1, TABLE.z + 3.6)]), ware));
  const cutlery = new THREE.MeshStandardMaterial({ color: 0x8e8c86, metalness: 0.9, roughness: 0.38, side: THREE.DoubleSide });
  root.add(new THREE.Mesh(joined([spoon(TABLE.x + 5, TABLE.top + 0.14, TABLE.z - 4.6, -Math.PI / 2 + 0.1), spoon(TABLE.x + 2.8, TABLE.top + 0.14, TABLE.z + 3.8, Math.PI - 0.12)]), glintHeld(cutlery, 0.4)));
  boards.push(box(6, 0.5, 4, TABLE.x - 5.2, TABLE.top + 0.4, TABLE.z - 3.4));
  const { crust, crumb } = halfLoaf();
  const lying = (g: THREE.BufferGeometry) => rotateY(g, 0.25).translate(TABLE.x - 4.6, TABLE.top + 1.3, TABLE.z - 3.4);
  root.add(new THREE.Mesh(lying(crust), new THREE.MeshStandardMaterial({ map: breadTexture(true), roughness: 0.95, metalness: 0, side: THREE.DoubleSide })), new THREE.Mesh(lying(crumb), new THREE.MeshStandardMaterial({ map: breadTexture(false), roughness: 1, metalness: 0, side: THREE.DoubleSide })));

  // the chest of drawers, and on it the receiver: a ship's radio out of its rack, a round
  // loudspeaker behind a grille, a dial, its one lamp lit; the jar of coins; over them the drawing
  boards.push(box(CHEST.w, CHEST.top - 1.6, CHEST.d, CHEST.x, (CHEST.top - 1.6) / 2 + 1, CHEST.z), box(CHEST.w + 1, 0.7, CHEST.d + 1, CHEST.x + 0.3, CHEST.top - 0.35, CHEST.z));
  const drawers = new Fixtures();
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) drawers.drawer({ along: 'z', at: CHEST.x + CHEST.w / 2, inward: 1, from: 0, to: 0, height: top }, CHEST.z + s * 5.4, 2 + k * 4.8, 10.2, 4.4);
  drawers.valve(wall.stove, 30, 24, 3.4);
  drawers.run(wall.stove, [[30, top - 4], [30, 24], [30, 3]], 0.8);
  drawers.box(wall.door, -18, 30);
  drawers.run(wall.door, [[-18, 30], [-18, top - 2]]);
  const radio = paintedSteel(SEED + 21, 0x55604e);
  const [rx, ry, rz] = [RECEIVER.x, RECEIVER.y, RECEIVER.z];
  root.add(laid([box(6, 7.4, 11, rx, ry + 3.9, rz), box(6.4, 0.5, 11.4, rx, ry + 7.7, rz)], radio, FURNITURE_TILE));
  const face = rx + 3;
  const facing = (g: THREE.BufferGeometry, out: number, y: number, z: number) => rotateY(g, Math.PI / 2).translate(face + out, ry + y, rz + z).toNonIndexed();
  root.add(new THREE.Mesh(joined([facing(new THREE.CircleGeometry(2.5, 32), 0.03, 4, 2.2), box(0.1, 2.2, 4, face + 0.03, ry + 5.5, rz - 3.1)]), new THREE.MeshStandardMaterial({ color: 0x14120f, roughness: 0.95 })));
  metal.push(facing(new THREE.TorusGeometry(2.6, 0.22, 8, 36), 0.1, 4, 2.2), ...[-1.8, -0.9, 0, 0.9, 1.8].map((dz) => box(0.16, 2 * Math.sqrt(6.4 - dz * dz), 0.18, face + 0.14, ry + 4, rz + 2.2 + dz)));
  for (const [y, z, out] of [[2.4, -4.2, 0.62], [2.4, -2.1, 0.62], [2.4, -0.6, 0.3]]) metal.push(facing(rotateX(new THREE.CylinderGeometry(out, out * 1.1, 0.8, 16), Math.PI / 2), 0.4, y, z));
  root.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10).translate(face + 0.2, ry + 6.4, rz - 0.6), glowing(1, 0.55, 0.14, 2.2)));
  root.add(new THREE.Mesh(joined(tubeRun(sagging(v(rx - 1, ry + 7.8, rz - 4), v(-hx + 1, top - 3, rz - 9), 2, 12), 0.14)), new THREE.MeshStandardMaterial({ color: 0x1c1a17, roughness: 0.7 })));

  // the screen he let into it, out of a cockpit, its wires taped along the case
  root.add(new THREE.Mesh(facing(new THREE.PlaneGeometry(3.6, 1.8), 0.1, 5.5, -3.1), new THREE.MeshBasicMaterial({ map: screenTexture(['RADIO 2584', 'SIGNAL  2 / 5'], '#e0a040'), color: 0xb0b0b0 })));
  metal.push(...tubeRun([v(face + 0.1, ry + 4.3, rz - 4.6), v(face + 0.5, ry + 3.2, rz - 5), v(face + 0.2, ry + 1, rz - 5.3), v(rx, ry + 0.4, rz - 5.7)], 0.12, 6));

  // the jar: thick glass, half full of small coins, its lid beside it
  const jar = v(CHEST.x + 1.8, CHEST.top, CHEST.z + 6.6);
  const coins: THREE.BufferGeometry[] = [];
  // poured in: layer on layer out to the glass, the top a little heaped
  for (let k = 0; k < 260; k++) {
    const [a, out] = [r.range(0, Math.PI * 2), 1.5 * Math.sqrt(r.nextFloat())];
    const coin = rotateY(rotateX(new THREE.CylinderGeometry(0.4, 0.4, 0.09, 14), r.range(-0.45, 0.45)), r.range(0, 3));
    coins.push(coin.translate(jar.x + cos(a) * out, jar.y + 0.22 + (k / 260) * (2.75 - 0.35 * out), jar.z + sin(a) * out).toNonIndexed());
  }
  root.add(new THREE.Mesh(joined(coins), glintHeld(new THREE.MeshStandardMaterial({ color: 0x9a7436, roughness: 0.42, metalness: 0.9 }), 0.4)));
  root.add(new THREE.Mesh(lathe([[0, 0.05], [1.9, 0.05], [2, 0.3], [2, 4.6], [1.6, 5.2], [1.6, 5.7], [1.75, 5.8]]).translate(jar.x, jar.y, jar.z), new THREE.MeshPhysicalMaterial({ color: 0xc8d4cc, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })));

  // the drawing in a frame he cut from hull plate, over the receiver
  const picture = (g: THREE.BufferGeometry, out: number) => rotateY(g, Math.PI / 2).translate(-hx + out, 32.5, CHEST.z + 1);
  root.add(new THREE.Mesh(picture(new THREE.PlaneGeometry(9.6, 7.2), 0.62), new THREE.MeshStandardMaterial({ map: drawingTexture(), roughness: 0.9, metalness: 0 })));
  for (const [w, h, y, z] of [[10.8, 0.7, 3.9, 0], [10.8, 0.7, -3.9, 0], [0.7, 8.5, 0, 5.1], [0.7, 8.5, 0, -5.1]]) metal.push(box(0.9, h, w, -hx + 0.5, 32.5 + y, CHEST.z + 1 + z));

  // the lamp over the table on its cord
  metal.push(tube(v(LAMP.x, LAMP.y + 2, LAMP.z), v(LAMP.x, top, LAMP.z), 0.12, 6));
  const shade = lampshade(4.6, 3.6, null);
  shade.geometry = shadeCloth(4.6, 3.6);
  shade.material = new THREE.MeshBasicMaterial({ map: suitClothTexture(), color: new THREE.Color(1, 0.58, 0.28).multiplyScalar(1.15), vertexColors: true, side: THREE.DoubleSide });
  shade.position.set(LAMP.x, LAMP.y, LAMP.z);
  root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12).translate(LAMP.x, LAMP.y - 0.9, LAMP.z), glowing(1, 0.76, 0.44, 2.2)));

  // the rug before the stove
  const rug = new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 1, metalness: 0, transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  root.add(new THREE.Mesh(new THREE.CircleGeometry(1, 48).applyMatrix4(FLAT).scale(19, 1, 11.5).translate(3, 0.16, -9), rug));

  // the shelf over the counter: her jars, each of its own height, their lids of tin, three bowls in a
  // stack, two mugs on their hooks below
  const [jars, lids]: THREE.BufferGeometry[][] = [[], []];
  for (let x = 4; x < 21; x += r.range(3, 4)) {
    const [out, high, z] = [r.range(1.05, 1.5), r.range(2.6, 4.6), -hz + r.range(2.4, 4.4)];
    jars.push(lathe([[0, 0], [out, 0], [out * 1.04, 0.4], [out, high * 0.82], [out * 0.8, high]], 20).translate(x, 30.4, z).toNonIndexed());
    lids.push(new THREE.CylinderGeometry(out * 0.86, out * 0.86, 0.5, 20).translate(x, 30.6 + high, z).toNonIndexed());
  }
  root.add(new THREE.Mesh(joined(jars), glintHeld(new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.3, metalness: 0 }), 0.5)));
  metal.push(...lids);
  root.add(new THREE.Mesh(joined([0, 1, 2].map((k) => bowl(0, 0).translate(26, 30.2 - TABLE.top + k * 0.7, -hz + 3.4))), ware));

  // the door the clone came in by, behind its back, and a shelf over the stove
  metal.push(box(1.4, 40, 17, hx - 0.7, 20, 4), box(2.4, 2, 21, hx - 1.2, 41, 4), ...[-1, 1].map((s) => box(2.4, 42, 2, hx - 1.2, 21, 4 + s * 9.5)));
  boards.push(box(30, 0.7, 6, 16, 30, -hz + 3.2), ...[4, 28].map((x) => box(0.6, 3, 5, x, 28.2, -hz + 2.6)));
  boards.push(box(26, 1, 9, 18, 16.5, -hz + 5.4), box(25, 15.4, 8, 18, 8.5, -hz + 5));

  const clutter = new Clutter();
  coatOnHook(clutter, v(8, 37, hz), Math.PI);
  clutter.build(root);
  // his boots under his jacket, side by side, greased every spring
  const leather = new THREE.MeshStandardMaterial({ color: 0x2c2018, roughness: 0.55, metalness: 0 });
  root.add(new THREE.Mesh(joined([-1.4, 1.4].flatMap((dx) => [
    rotateY(lathe([[0, 0.5], [1.05, 0.5], [1.0, 3], [1.1, 6.4], [0.95, 6.5], [0.85, 3]], 16), 0).translate(8 + dx, 0, hz - 3.6).toNonIndexed(),
    new THREE.SphereGeometry(1, 16, 10).scale(1.05, 1, 2.5).translate(8 + dx, 1.1, hz - 5.4).toNonIndexed(),
    box(2.1, 0.5, 5.4, 8 + dx, 0.25, hz - 5),
  ])), leather));

  fit(root, steel, [[drawers, paintedSteel(SEED + 22, 0x6a5a44)]]);
  root.add(laid(metal, steel, 30), laid(boards, paintedSteel(SEED + 23, 0x6e5a40), FURNITURE_TILE), new THREE.Mesh(joined(cushions), wool(SEED + 24, 0x7a3a2a, 0.3)));

  hangLamps(root, LAMPS, SPILLS);
  root.userData.surfaces = SURFACES;
  root.position.copy(HEARTH);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** A disc facing +z laid flat, facing up (a quarter turn about x, no trigonometry). */
const FLAT = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

/** A point of the room (in its frame, on its floor) in the world. */
export const inHearth = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(HEARTH);
