import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CentripetalCurve, rotateX, rotateY, rotateZ, setFromEuler } from '../detthree';
import { cos, sin } from '../detmath';
import { paneGlass } from '../view/glass';
import { glintHeld } from '../view/skylight';
import { LAMP_GLINT } from './cladding';
import { COLA_RED } from '../game/satire-ads';
import { boxUv, canPrint } from '../view/surfaces';
import { bottleLabelTexture, calendarTexture, coffeeRingTexture, furTexture, paperTexture, spineTexture, stickyTexture, tagTexture } from '../view/paper';
import { repeating, sparkBurstTexture } from '../view/textures';
import { wool } from './clinic';
import { mug, paintedSteel, tube, upholstery } from './fittings';
import { bootInto } from './boots';
import { limpCloth } from './limpsuit';
import { Noise } from './noise';
import { Randomizer } from '../random';

/**
 * What lies about in the rooms people live and work in (the office, the galley, the Gullet): the
 * clutter of a used-up system, each thing at its true size in a surface of its own, worn. A room
 * collects its things into a Clutter, which joins all of them of one material into one mesh, so
 * a room's clutter costs a draw call for each material, however much of it lies about.
 *
 * Units: 5 cm; every builder takes the point its thing stands on (its foot, on the floor or a
 * surface) and a turn about y (rad, 0 its front towards +z).
 */

/** The materials the clutter is drawn in, made once. */
const PAINTS = {
  red: 0x8a2a22,
  olive: 0x59603f,
  grey: 0x6a6c68,
  white: 0xc8c4b8,
  blue: 0x3c5068,
  rust: 0x7a4a2c,
} as const;
type Paint = keyof typeof PAINTS;
const steel = (paint: Paint, stencils: readonly string[] = []) => paintedSteel(9100 + Object.keys(PAINTS).indexOf(paint), PAINTS[paint], stencils);
const looks = new Map<string, THREE.Material>();
const look = (key: string, make: () => THREE.Material) => {
  let material = looks.get(key);
  if (!material) looks.set(key, (material = make()));
  return material;
};
/** Paper takes the room's light as paper does: a little grey, never glowing white under a lamp. */
const printed = (key: string, map: () => THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) => look(key, () => new THREE.MeshStandardMaterial({ map: map(), roughness: 0.92, metalness: 0, color: 0xb4b0a8, ...extra }));

/** Bottles of thick, scratched glass: green, brown and clear-grey, glossy. */
const GLASS = [0x2f5a32, 0x5a3418, 0x8a9294] as const;

/** What stands in them by their glass: red wine, dark rum, amber spirits. */
const DRINKS = [0x4a0c16, 0x4a2208, 0x9a4e10] as const;
/** How full the bottles left standing are, one after the other (a share of their height): some drunk up, none untouched. */
const LEVELS = [0.42, 0.24, 0, 0.52, 0.33] as const;

/** A bottle's outline from its foot up (radius and height, units), turned on a lathe. */
export const bottleShape = () => [[0, 0], [1.6, 0], [1.6, 3.6], [1.3, 4.4], [0.55, 5.2], [0.5, 6.4], [0.6, 6.6], [0, 6.6]].map(([r, h]) => new THREE.Vector2(r * 0.85, h));
/** The bottles' glass in a shade of GLASS, thin enough to show what is left in them. */
export const bottleGlass = (shade: number) => look(`glass:${shade}`, () => new THREE.MeshStandardMaterial({ color: GLASS[shade % GLASS.length], roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 }));
/** A bottle's paper label by its glass, and what it holds. */
export const bottleLabel = (shade: number) => printed(`bottle-label:${shade % GLASS.length}`, () => bottleLabelTexture(shade));
export const bottleDrink = (shade: number) => look(`drink:${shade % DRINKS.length}`, () => new THREE.MeshStandardMaterial({ color: DRINKS[shade % DRINKS.length], roughness: 0.1, metalness: 0 }));

/** The label round a bottle's belly, its front turned by `turn` (rad, 0 towards +z), the glass bare at its back. */
export const labelBand = (turn = 0) => new THREE.CylinderGeometry(1.39, 1.39, 2, 16, 1, true, turn - 1.9, 3.8).translate(0, 1.9, 0);

/** What is left in a bottle standing on its foot, `level` of its height: its outline just inside the glass, flat on top. */
export function drinkIn(level: number, sides = 12): THREE.BufferGeometry {
  const outline = bottleShape();
  const top = level * outline[6].y;
  const inside = outline.slice(0, 6).filter(({ y }) => y < top);
  const [below, above] = [inside[inside.length - 1], outline[inside.length]];
  const share = (top - below.y) / (above.y - below.y);
  const rim = below.x + (above.x - below.x) * share;
  return new THREE.LatheGeometry([...inside.map(({ x, y }) => new THREE.Vector2(x * 0.92, y + 0.08)), new THREE.Vector2(rim * 0.92, top + 0.08), new THREE.Vector2(0, top + 0.08)], sides);
}

/**
 * Bottles (75 cl wine, 70 cl spirits) at `spots`, each with its label, standing with what is left
 * in them (see LEVELS; `empties`: with nothing) or knocked over and run dry, `shade` an index into GLASS.
 */
export function bottles(clutter: Clutter, spots: readonly (readonly [number, number, number, boolean, number])[], empties = false) {
  const shape = bottleShape();
  spots.forEach(([x, y, z, down, shade], i) => {
    const pose = (part: THREE.BufferGeometry) => (down ? rotateZ(part, Math.PI / 2).translate(x + 3, y + 1.36, z) : part.translate(x, y, z));
    clutter.add(bottleGlass(shade), [pose(new THREE.LatheGeometry(shape, 14))], 0);
    clutter.add(bottleLabel(shade), [pose(labelBand(i * 2.4))], 0);
    const level = down || empties ? 0 : LEVELS[i % LEVELS.length];
    if (level) clutter.add(bottleDrink(shade), [pose(drinkIn(level))], 0);
  });
}

/** A bottle with its cork in (or `open`), in glass `shade`, filled to `level`, standing on its foot: its glass the mesh, what it holds, its label and the cork under wax on it. */
export function corked(shade: number, level: number, turn = 0, open = false): THREE.Mesh {
  const wax = look('wax', () => new THREE.MeshStandardMaterial({ color: 0x6a1512, roughness: 0.45, metalness: 0 }));
  const bottle = new THREE.Mesh(new THREE.LatheGeometry(bottleShape(), 18), bottleGlass(shade));
  bottle.add(new THREE.Mesh(drinkIn(level, 18), bottleDrink(shade)), new THREE.Mesh(labelBand(turn), bottleLabel(shade)));
  if (!open) bottle.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.6, 1.3, 14).translate(0, 6.3, 0), wax));
  return bottle;
}

/** A full bottle of good spirits: clear glass, amber to the neck. */
export const sealed = () => corked(2, 0.93);

/** A room's clutter, its things gathered by material and joined at the end into one mesh each. */
export class Clutter {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  /** Puts `geometries` (in the room's frame) in `material`, its surface laid on these at `tile` units (0: their own texture coordinates), whatever else in the room is made of it. */
  add(material: THREE.Material, geometries: THREE.BufferGeometry[], tile = 20) {
    if (!geometries.length) return;
    if (tile) repeating(material);
    const list = this.parts.get(material) ?? [];
    for (const geometry of geometries) {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      list.push(tile ? boxUv(flat, tile) : flat);
    }
    this.parts.set(material, list);
  }

  /** The things joined, a mesh for each material, added to `root`. */
  build(root: THREE.Object3D) {
    for (const [material, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material);
      mesh.name = 'clutter';
      root.add(mesh);
    }
  }
}

/** A box of size (w, h, d) standing on (x, y, z) at its foot's middle, turned by `turn` about y. */
const placed = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, turn: number) => rotateY(geometry, turn).translate(x, y, z);
const block = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);

/** A lever-arch file (32 cm high, 8 cm thick, 28 deep) in `color`, its labelled spine towards +z. */
export function binder(clutter: Clutter, at: THREE.Vector3, turn: number, color: number, label: string, seed: number, lying = false) {
  const body = block(1.6, 6.4, 5.6, 0, 0, -0.1);
  const spine = new THREE.PlaneGeometry(1.6, 6.4).translate(0, 3.2, 2.71);
  const pose = (g: THREE.BufferGeometry) => placed(lying ? rotateZ(g, Math.PI / 2).translate(3.2, 0.8, 0) : g, at.x, at.y, at.z, turn);
  clutter.add(upholstery(9200 + seed, color), [pose(body)], 10);
  const material = printed(`spine:${label}:${seed}`, () => spineTexture(label, seed), { color });
  clutter.add(material, [pose(spine)], 0);
}

/** A computer's screen on its foot (50 cm across), its picture `screen` towards +z, sticky notes on its frame. */
export function monitor(clutter: Clutter, at: THREE.Vector3, turn: number, screen: THREE.Texture) {
  const frame = [block(10, 6.6, 0.9, 0, 1.6, 0), block(1.2, 1.6, 0.8, 0, 0, -0.2), block(4, 0.3, 3, 0, 0, -0.4)];
  clutter.add(steel('grey'), frame.map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
  clutter.add(look(`screen:${screen.uuid}`, () => new THREE.MeshBasicMaterial({ map: screen, toneMapped: false })), [placed(new THREE.PlaneGeometry(9, 5.6).translate(0, 4.9, 0.46), at.x, at.y, at.z, turn)], 0);
  const notes: [string, number, number, number][] = [
    ['#e8d84a', 4.6, 7.6, 0.2],
    ['#e85a9a', -4.4, 7.2, -0.15],
    ['#e8d84a', 4.9, 3.2, 0.1],
  ];
  notes.forEach(([tint, x, y, tilt], k) => {
    const note = rotateZ(new THREE.PlaneGeometry(1.5, 1.5), tilt).translate(x, y, 0.5);
    clutter.add(printed(`sticky:${tint}:${k}`, () => stickyTexture(tint, 8200 + k)), [placed(note, at.x, at.y, at.z, turn)], 0);
  });
}

/** A stack of paper (A4) on a surface, a wrench lying across it to hold it down. */
export function paperStack(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const sheets = [block(4.2, 1.2, 6, 0, 0, 0), block(4.1, 0.4, 5.9, 0.15, 1.2, -0.1)].map((g) => placed(rotateY(g, 0.05), at.x, at.y, at.z, turn));
  clutter.add(printed('paper', paperTexture), sheets, 6);
  const wrench = [block(0.5, 0.25, 5, 0, 1.6, 0), new THREE.CylinderGeometry(0.75, 0.75, 0.3, 10).translate(0, 1.75, 2.6), new THREE.CylinderGeometry(0.6, 0.6, 0.3, 10).translate(0, 1.75, -2.6)];
  clutter.add(steel('grey'), wrench.map((g) => placed(rotateY(g, 0.6), at.x, at.y, at.z, turn)), 4);
}

/** Rask's houseplant, as ugly as one gets and still kept: a rusted tin for a pot, the soil cracked and his cigar stubs in it, long limp leaves gone brown over their yellow rims, and its one upright shoot tied to a screwdriver with wire. */
export function deadPlant(clutter: Clutter, at: THREE.Vector3) {
  const pot = new THREE.LatheGeometry([[0, 0], [1.7, 0], [2.1, 3.4], [2.35, 3.5], [2.35, 3.8], [2.05, 3.8], [2, 3.3], [0, 3.2]].map(([r, h]) => new THREE.Vector2(r, h)), 24).translate(at.x, at.y, at.z);
  clutter.add(steel('rust'), [pot], 6);
  clutter.add(upholstery(9303, 0x2c2118), [new THREE.SphereGeometry(1.95, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.22, 1).translate(at.x, at.y + 3.2, at.z)], 3);
  const r = new Randomizer(9301);
  const [stems, brown, yellow]: THREE.BufferGeometry[][] = [[], [], []];
  const top = at.clone().setY(at.y + 3.4);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + r.range(-0.25, 0.25);
    const [rise, far, wide] = [k === 0 ? 7.4 : r.range(2.2, 5.4), k === 0 ? 0.9 : r.range(2.4, 4.2), r.range(0.55, 0.95)];
    // up out of the pot, over, and hanging: a leaf as a strip bent along its rib, its sides curled in
    const along = (t: number) => new THREE.Vector3(top.x + cos(a) * far * t, top.y + rise * (2.4 * t - 2.1 * t * t) * (k === 0 ? 0.9 : 1) - (k === 0 ? 0 : 1.4 * t * t), top.z + sin(a) * far * t);
    stems.push(tube(along(0), along(0.2), 0.16, 6), tube(along(0.2), along(0.4), 0.13, 6));
    const leaf = new THREE.PlaneGeometry(2, 1, 4, 9);
    const points = leaf.attributes.position;
    const twist = r.range(-0.9, 0.9);
    for (let i = 0; i < points.count; i++) {
      const [side, t] = [points.getX(i), 0.34 + 0.66 * (0.5 - points.getY(i))];
      const own = (t - 0.34) / 0.66;
      const half = wide * side * sin(Math.PI * Math.min(1, own * 0.86 + 0.09));
      const spot = along(t);
      const turned = twist * own;
      points.setXYZ(i, spot.x - sin(a + turned) * half, spot.y + 0.5 * side * side * wide * (1 - own * 0.5) + 0.12 * sin(9 * own + k), spot.z + cos(a + turned) * half);
    }
    leaf.computeVertexNormals();
    (k % 3 === 1 ? yellow : brown).push(leaf);
  }
  clutter.add(upholstery(9304, 0x55602c), stems, 4);
  clutter.add(Object.assign(upholstery(9305, 0x5b3c1e).clone(), { side: THREE.DoubleSide }), brown, 4);
  clutter.add(Object.assign(upholstery(9306, 0x8a7a2e).clone(), { side: THREE.DoubleSide }), yellow, 4);
  // the splint, its handle up
  const [foot, head] = [at.clone().add(new THREE.Vector3(0.5, 3.2, 0.3)), at.clone().add(new THREE.Vector3(0.8, 8.6, 0.5))];
  clutter.add(steel('grey'), [tube(foot, head, 0.13, 8)], 4);
  clutter.add(steel('red'), [tube(head, head.clone().add(new THREE.Vector3(0.12, 1.8, 0.08)), 0.36, 10)], 4);
  // two stubs put out in it
  clutter.add(upholstery(9307, 0x3a2616), [tube(at.clone().add(new THREE.Vector3(-0.9, 3.4, 0.8)), at.clone().add(new THREE.Vector3(-1.3, 4.3, 1.1)), 0.26, 10), tube(at.clone().add(new THREE.Vector3(0.9, 3.5, -0.8)), at.clone().add(new THREE.Vector3(1.6, 4, -1)), 0.26, 10)], 4);
}

/**
 * A cloth hung by one point, as rings of points round its middle from its top down: `half` how far
 * it reaches to either side and `deep` to the front and back at each height, `folds` how deep its
 * folds are there; the folds run down it, wandering, deeper where nothing holds it open.
 */
function hungCloth(rings: readonly { y: number; half: number; deep: number; folds: number; x?: number; z?: number }[], seed: number, count: number): THREE.BufferGeometry {
  const [around, down] = [56, 5];
  const wander = new Noise(seed);
  const at: number[] = [];
  const index: number[] = [];
  const rows = (rings.length - 1) * down + 1;
  for (let row = 0; row < rows; row++) {
    const k = Math.min(rings.length - 2, Math.floor(row / down));
    const share = row / down - k;
    const [a, b] = [rings[k], rings[k + 1]];
    const mix = (from = 0, to = 0) => from + (to - from) * share;
    const y = mix(a.y, b.y);
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2;
      const [s, c] = [sin(angle), cos(angle)];
      const shift = wander.fractal(s * 1.3, y * 0.12, c * 1.3, 2) * 2.4;
      const fold = 1 + mix(a.folds, b.folds) * (cos(angle * count + shift) + 0.5 * cos(angle * (count * 2 - 1) - shift * 1.7));
      at.push(mix(a.x, b.x) + s * mix(a.half, b.half) * fold, y + 0.25 * wander.fractal(s * 2, 7.7, c * 2, 2) * share, mix(a.z, b.z) + c * mix(a.deep, b.deep) * fold);
      if (row) {
        const [p, q] = [row * around + i, row * around + ((i + 1) % around)];
        index.push(p - around, p, q - around, q - around, p, q);
      }
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  cloth.setIndex(index);
  cloth.computeVertexNormals();
  return cloth;
}

/**
 * A long work coat hung by its loop on a hook on the wall at `at`, facing +z turned by `turn`: no
 * shoulders in it, so it falls from the loop in folds, its sleeves hanging limp and flat at its
 * sides, one a little before it, its collar fallen forward.
 */
export function coatOnHook(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const pose = (g: THREE.BufferGeometry) => placed(g, at.x, at.y, at.z, turn);
  clutter.add(steel('grey'), [block(0.4, 0.4, 1.4, 0, 0, 0.7), block(0.4, 0.9, 0.35, 0, 0.1, 1.4)].map(pose), 4);
  const body = hungCloth([
    { y: 0.1, half: 0.35, deep: 0.3, folds: 0.05, z: 1 },
    { y: -1, half: 1.1, deep: 0.65, folds: 0.12, z: 1 },
    { y: -3.6, half: 2.1, deep: 0.95, folds: 0.14, z: 1.15 },
    { y: -8, half: 2.35, deep: 1, folds: 0.15, z: 1.2 },
    { y: -15, half: 2.6, deep: 1.05, folds: 0.17, x: 0.15, z: 1.25 },
    { y: -21, half: 2.95, deep: 1.1, folds: 0.2, x: 0.25, z: 1.3 },
  ], 9311, 7);
  const sleeve = (side: number, seed: number, z: number) => hungCloth([
    { y: -2.4, half: 0.7, deep: 0.6, folds: 0.08, x: side * 1.5, z: 1.15 },
    { y: -4.6, half: 0.95, deep: 0.55, folds: 0.1, x: side * 2.3, z: z * 0.7 + 0.35 },
    { y: -9, half: 0.85, deep: 0.45, folds: 0.13, x: side * 2.6, z },
    { y: -13, half: 0.75, deep: 0.42, folds: 0.12, x: side * 2.5, z: z + 0.1 },
    { y: -14.4, half: 0.85, deep: 0.5, folds: 0.05, x: side * 2.45, z: z + 0.1 },
  ], seed, 4);
  const collar = hungCloth([
    { y: -0.2, half: 0.55, deep: 0.4, folds: 0.05, z: 1.15 },
    { y: -0.9, half: 1.35, deep: 0.85, folds: 0.1, z: 1.3 },
    { y: -2.3, half: 1.75, deep: 1.05, folds: 0.12, z: 1.35 },
  ], 9314, 5);
  const cloth = look('coat', () => Object.assign(wool(9302, 0x5c4630, 0.5).clone(), { side: THREE.DoubleSide }));
  clutter.add(cloth, [body, sleeve(-1, 9312, 1.5), sleeve(1, 9313, 2.2), collar].map(pose), 10);
}

/** The pin-up calendar of BodyPress (see view/paper), 60 by 90 cm, hanging on a wall at `at` (its middle), facing +z turned by `turn`. */
export function calendar(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const page = rotateY(new THREE.PlaneGeometry(12, 18), turn).translate(at.x, at.y, at.z);
  clutter.add(printed('calendar', calendarTexture, { alphaTest: 0.5, side: THREE.DoubleSide }), [page], 0);
  clutter.add(steel('grey'), [placed(rotateX(new THREE.CylinderGeometry(0.15, 0.15, 0.6, 6), Math.PI / 2).translate(0, 9.1, -0.2), at.x, at.y, at.z, turn)], 4);
}

/**
 * A board of keys on a wall at `at` (its middle), 70 by 55 cm, facing +z turned by `turn`: a steel
 * plate in its frame, a stripe of the yard's red along its head, three rows of hooks with the keys
 * of what stands outside, each on its ring with a tag in the row's color, some hooks bare; hung
 * from `seed`.
 */
export function keyBoard(clutter: Clutter, at: THREE.Vector3, turn: number, seed: number) {
  const r = new Randomizer(seed);
  const pose = (g: THREE.BufferGeometry) => placed(g, at.x, at.y, at.z, turn);
  clutter.add(steel('grey'), [pose(block(14, 11, 0.3, 0, -5.5, 0.15))], 12);
  clutter.add(steel('rust'), [pose(block(14.6, 0.6, 0.7, 0, 5.2, 0.35)), pose(block(14.6, 0.6, 0.7, 0, -5.8, 0.35)), ...[-1, 1].map((s) => pose(block(0.6, 11, 0.7, s * 7, -5.5, 0.35)))], 12);
  clutter.add(steel('red'), [pose(block(13.2, 1, 0.1, 0, 4, 0.33))], 12);
  const metal: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 3; row++) {
    const tags: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 8; k++) {
      const [x, y] = [-5.6 + k * 1.6, 3.2 - row * 3];
      metal.push(pose(block(0.14, 0.14, 0.6, x, y, 0.55)), pose(block(0.14, 0.34, 0.14, x, y + 0.14, 0.85)));
      if (r.nextFloat() < 0.3) continue;
      // the key hangs from its ring, swung a little to one side, its tag before it
      const swung = r.range(-0.22, 0.22);
      const hang = (g: THREE.BufferGeometry) => pose(rotateZ(g, swung).translate(x, y, 0.65));
      metal.push(hang(new THREE.TorusGeometry(0.3, 0.05, 6, 14).translate(0, -0.25, 0)), hang(block(0.2, 1.15, 0.08, 0.16, -1.65, 0)), hang(block(0.28, 0.16, 0.08, 0.3, -1.55, 0)));
      tags.push(hang(block(0.62, 0.95, 0.07, -0.24, -1.5, 0.1)));
    }
    clutter.add(steel((['white', 'olive', 'blue'] as const)[row]), tags, 4);
  }
  clutter.add(toolSteel(), metal, 4);
}

/** A coffee ring left on a surface at `at`. */
export function coffeeRing(clutter: Clutter, at: THREE.Vector3) {
  clutter.add(printed('coffee', coffeeRingTexture, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), [rotateX(new THREE.PlaneGeometry(3, 3), -Math.PI / 2).translate(at.x, at.y + 0.02, at.z)], 0);
}

/**
 * What makes a box a crate that was made to be carried: angles of bare steel down its corners, a
 * frame round its foot, two hasps hanging open under the lid on its long sides, and a handle of
 * round bar on each end.
 */
function crateFittings(w: number, h: number, d: number): THREE.BufferGeometry[] {
  const [out, leg] = [0.12, Math.min(1, w * 0.09)];
  const [x, z] = [w / 2, d / 2];
  const v = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
  const corners = [-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [
    block(leg, h * 0.98, out, sx * (x + out - leg / 2), 0, sz * (z + out / 2)),
    block(out, h * 0.98, leg, sx * (x + out / 2), 0, sz * (z + out - leg / 2)),
  ]));
  const foot = [-1, 1].flatMap((s) => [block(w, leg * 0.7, out, 0, 0, s * (z + out / 2)), block(out, leg * 0.7, d, s * (x + out / 2), 0, 0)]);
  const hasps = [-1, 1].flatMap((s) => [-0.27, 0.27].flatMap((along) => [
    block(leg * 0.8, h * 0.16, 0.16, w * along, h * 0.78, s * (z + 0.08)),
    block(leg * 0.5, h * 0.1, 0.34, w * along, h * 0.72, s * (z + 0.17)),
  ]));
  const grips = [-1, 1].flatMap((s) => {
    const [from, to, high] = [-d * 0.17, d * 0.17, h * 0.62];
    const off = s * (x + 0.55);
    return [tube(v(s * x, high, from), v(off, high - 0.3, from), 0.13, 6), tube(v(off, high - 0.3, from), v(off, high - 0.3, to), 0.13, 6), tube(v(off, high - 0.3, to), v(s * x, high, to), 0.13, 6)];
  });
  return [...corners, ...foot, ...hasps, ...grips];
}

/** A crate of steel (`w` by `h` by `d`) with its fittings, its lid lying askew on it, spare parts showing under it; `stencils` stenciled on its sides. */
export function crate(clutter: Clutter, at: THREE.Vector3, turn: number, w: number, h: number, d: number, paint: Paint = 'olive', stencils: readonly string[] = []) {
  clutter.add(steel(paint, stencils), [placed(block(w, h, d), at.x, at.y, at.z, turn)], stencils.length ? 20 : 40);
  clutter.add(lidSteel('grey'), crateFittings(w, h, d).map((part) => placed(part, at.x, at.y, at.z, turn)), 12);
  // the lid askew, and the crate's rim where it shows past the lid's corners, both scuffed matt
  clutter.add(lidSteel(paint), [placed(rotateY(block(w * 1.02, 0.4, d * 1.02, 0, h, 0), 0.18).translate(0.8, 0, -0.5), at.x, at.y, at.z, turn), placed(block(w * 1.002, 0.02, d * 1.002, 0, h + 0.005, 0), at.x, at.y, at.z, turn)], 20);
}

/** A crate's lid: its paint dulled by the hands and boots on it, scuffed matt, so a lamp over it never flares off its top. */
const lidSteel = (paint: Paint) =>
  look(`lid:${paint}`, () => {
    // a clone leaves its original's held glint behind
    const material = glintHeld(steel(paint).clone(), LAMP_GLINT);
    // no relief on a lid's thin edges, whose steep bumps would catch the lamp as a white streak
    material.normalMap = null;
    material.roughnessMap = null;
    material.metalnessMap = null;
    material.roughness = 0.92;
    material.metalness = 0.3;
    material.envMapIntensity = 0.3;
    return material;
  });

/** The paints and the stencils of the crates of spares, as the depots sent them. */
const SPARES: readonly (readonly [Paint, readonly string[]])[] = [
  ['olive', ['SPARES', 'P/N 41-0772']],
  ['grey', ['FRAGILE', 'LOT 2583-K']],
  ['blue', ['FILTERS', 'P/N 07-118']],
  ['rust', ['SEALS', 'DEPOT 9']],
];

/** A point turned about `centre`'s upright by `turn` (rad), as `placed` turns a thing about its foot. */
const turnedAbout = (point: THREE.Vector3, centre: THREE.Vector3, turn: number) => {
  const [dx, dz] = [point.x - centre.x, point.z - centre.z];
  return new THREE.Vector3(centre.x + dx * cos(turn) + dz * sin(turn), point.y, centre.z - dx * sin(turn) + dz * cos(turn));
};

/**
 * Crates of spare parts stacked high against a wall at `at` (the stack's foot), `columns` side by
 * side along x (turned by `turn`) and up to `tall` high, each crate a little smaller than the one
 * under it and set askew on it, in the paints and stencils of the depots they came from.
 */
export function crateStack(clutter: Clutter, at: THREE.Vector3, turn: number, columns: number, tall: number, seed: number) {
  const r = new Randomizer(seed);
  for (let c = 0; c < columns; c++) {
    let [w, y] = [r.range(10, 12), 0];
    const high = Math.max(1, tall - (c % 2));
    for (let k = 0; k < high; k++) {
      const [h, d] = [r.range(6, 9), r.range(8, 10)];
      const [paint, stencils] = SPARES[Math.floor(r.range(0, SPARES.length))];
      const spot = turnedAbout(new THREE.Vector3(at.x + c * 13 + r.range(-0.6, 0.6), at.y + y, at.z + r.range(-0.6, 0.6)), at, turn);
      crate(clutter, spot, turn + r.range(-0.1, 0.1), w, h, d, paint, stencils);
      y += h + 0.4;
      w *= 0.94;
    }
  }
}

/** Steel of hand tools, bare and oily. */
const toolSteel = () => look('tool-steel', () => new THREE.MeshStandardMaterial({ color: 0x8a8c8e, roughness: 0.45, metalness: 0.85 }));

/** A flat forging lying on its side: its outline (x across, z along, in units), `thick`, its edges rounded. */
function forged(outline: THREE.Shape, thick: number, bevel = 0.05): THREE.BufferGeometry {
  const body = new THREE.ExtrudeGeometry(outline, { depth: thick - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 8 });
  // drawn in x and y and pushed along z: y becomes z, the thickness stands up from the ground
  return rotateX(body, Math.PI / 2).translate(0, thick - bevel, 0);
}

/** An open-ended spanner: a waisted shank, a round head at each end, its jaws opening a little askew. */
function spanner(): THREE.BufferGeometry[] {
  const head = (z: number, size: number, open: number) => {
    const outline = new THREE.Shape();
    // round the back from one jaw's tip to the other's, then into the mouth between them
    outline.absarc(0, 0, size, 0.5, Math.PI * 2 - 0.5, false);
    const [deep, wide] = [-size * 0.15, size * 0.48];
    outline.lineTo(size * 0.88, -wide);
    outline.lineTo(deep, -wide);
    outline.lineTo(deep - size * 0.2, 0);
    outline.lineTo(deep, wide);
    outline.lineTo(size * 0.88, wide);
    return rotateY(forged(outline, 0.26), open).translate(0, 0, z);
  };
  const shank = new THREE.Shape([[-0.32, -2], [-0.22, -1.2], [-0.22, 1.2], [-0.36, 2.1], [0.36, 2.1], [0.22, 1.2], [0.22, -1.2], [0.32, -2]].map(([x, y]) => new THREE.Vector2(x, y)));
  return [forged(shank, 0.2, 0.04), head(-2.35, 0.62, Math.PI / 2 + 0.26), head(2.45, 0.76, -Math.PI / 2 + 0.26)];
}

/** A cross-peen hammer lying on its side: the striking face, its chamfer, neck, eye and wedge, and the handle swelling to its grip. */
function hammer(): { head: THREE.BufferGeometry[]; handle: THREE.BufferGeometry } {
  const face = new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.5, 0.08], [0.5, 0.42], [0.34, 0.6], [0.36, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const eye = forged(new THREE.Shape([[-0.5, -0.36], [0.3, -0.42], [1.35, -0.1], [1.35, 0.1], [0.3, 0.42], [-0.5, 0.36]].map(([x, y]) => new THREE.Vector2(x, y))), 0.8, 0.07);
  // the face looks across the handle, its middle as high as the eye's
  const head = [rotateZ(face, -Math.PI / 2).translate(-1.2, 0.5, 3), eye.translate(0, 0.1, 3)];
  const grip = new THREE.LatheGeometry([[0, 0], [0.26, 0.02], [0.34, 0.2], [0.33, 1.6], [0.24, 2.6], [0.2, 4.2], [0.24, 5.4], [0.24, 6.5], [0, 6.52]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  // flattened as a handle is, so it does not roll in the hand
  return { head, handle: rotateX(grip, Math.PI / 2).scale(0.78, 1, 1).translate(0, 0.42, -3.1) };
}

/** A pair of pliers lying open: two jaws from the rivet, two handles bowed away from each other in their grips. */
function pliers(): { steel: THREE.BufferGeometry[]; grips: THREE.BufferGeometry[] } {
  const steel: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.26, 0.26, 0.42, 10).translate(0, 0.21, 0.9)];
  const grips: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const jaw = new THREE.Shape([[0.03, 0.7], [0.4, 0.6], [0.36, 1.5], [0.16, 2.3], [0.03, 2.3]].map(([x, y]) => new THREE.Vector2(x * side, y)));
    steel.push(forged(jaw, 0.3, 0.03));
    const bow = new CentripetalCurve([[0.12, 0.8], [0.5, 0], [0.72, -1.2], [0.6, -2.6]].map(([x, z]) => new THREE.Vector3(x * side, 0.2, z)));
    grips.push(new THREE.TubeGeometry(bow, 12, 0.17, 7));
  }
  return { steel, grips };
}

/**
 * Hand tools lying about at `at` within `spread` (units) of it: spanners, a hammer, screwdrivers,
 * pliers and a pry bar, each at its true size, steel with grips of red or black, `count` of them,
 * laid from `seed`.
 */
export function tools(clutter: Clutter, at: THREE.Vector3, spread: number, count: number, seed: number) {
  const r = new Randomizer(seed);
  const metal: THREE.BufferGeometry[] = [];
  const grips: THREE.BufferGeometry[] = [];
  for (let k = 0; k < count; k++) {
    const [x, z, turn] = [at.x + r.range(-spread, spread), at.z + r.range(-spread, spread), r.range(0, Math.PI * 2)];
    const lay = (g: THREE.BufferGeometry) => placed(g, x, at.y, z, turn);
    const kind = (k + seed) % 5;
    if (kind === 0) {
      // a spanner, 25 cm: its shank and two open jaws
      metal.push(...spanner().map(lay));
    } else if (kind === 1) {
      // a hammer, 32 cm: its head of steel on a handle with its grip
      const { head, handle } = hammer();
      metal.push(...head.map(lay));
      grips.push(lay(handle));
    } else if (kind === 2) {
      // a screwdriver, 22 cm: its grip and its shaft
      grips.push(lay(rotateX(new THREE.CylinderGeometry(0.36, 0.4, 2.2, 8), Math.PI / 2).translate(0, 0.4, -1.4)));
      metal.push(lay(rotateX(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), Math.PI / 2).translate(0, 0.4, 1)));
    } else if (kind === 3) {
      // pliers, 20 cm: the jaws, two handles in grips splayed from their joint
      const pair = pliers();
      metal.push(...pair.steel.map(lay));
      grips.push(...pair.grips.map(lay));
    } else {
      // a pry bar, 60 cm, its claw bent up
      metal.push(lay(rotateX(new THREE.CylinderGeometry(0.22, 0.22, 11, 6), Math.PI / 2).translate(0, 0.22, 0)), lay(rotateX(block(0.5, 0.25, 1.4, 0, 0, 0), -0.6).translate(0, 0.5, 6)));
    }
  }
  clutter.add(toolSteel(), metal, 4);
  clutter.add(upholstery(9310, seed % 2 ? 0x8a2a1e : 0x2a2a2a), grips, 2);
}

/** Enamel plates (25 cm) at `spots` (x, y, z and how many stacked): left on a table or stacked dirty, a fork on a single one. */
export function plates(clutter: Clutter, spots: readonly (readonly [number, number, number, number])[]) {
  const dishes: THREE.BufferGeometry[] = [];
  const rims: THREE.BufferGeometry[] = [];
  const forks: THREE.BufferGeometry[] = [];
  for (const [x, y, z, stack] of spots) {
    for (let k = 0; k < stack; k++) {
      // a flat well, a wide lip rising from it, and the rolled edge in the ware's dark blue
      const turned = (profile: readonly (readonly [number, number])[]) => new THREE.LatheGeometry(profile.map(([radius, h]) => new THREE.Vector2(radius, h)), 40).translate(x + k * 0.15, y + k * 0.4, z);
      dishes.push(turned([[0, 0], [1.6, 0], [2.5, 0.42], [2.5, 0.52], [1.65, 0.14], [1.5, 0.1], [0, 0.1]]));
      rims.push(turned([[2.46, 0.4], [2.6, 0.42], [2.66, 0.5], [2.6, 0.58], [2.46, 0.56]]));
    }
    if (stack === 1) forks.push(rotateY(block(0.25, 0.08, 3.6, 0.6, 0.25, 0), 0.4).translate(x, y, z));
  }
  clutter.add(look('enamel', () => new THREE.MeshStandardMaterial({ color: 0x5c5e58, roughness: 0.72, metalness: 0 })), dishes, 4);
  clutter.add(look('enamel-rim', () => new THREE.MeshStandardMaterial({ color: 0x18233a, roughness: 0.6, metalness: 0 })), rims, 4);
  clutter.add(toolSteel(), forks, 2);
}

/** Lidded mugs (see world/fittings) at `spots`, left wherever they were put down. */
export function mugs(clutter: Clutter, spots: readonly (readonly [number, number, number])[], paint: Paint = 'white') {
  clutter.add(steel(paint), spots.flatMap(([x, y, z]) => mug(new THREE.Vector3(x, y, z))), 4);
}

/**
 * What a shelf of a working ship gathers, from `from` to `to` along x at height `y`, on a shelf
 * whose wall lies at `wall` (z) with the room towards `facing` (z) of it, `depth` deep: tins,
 * boxes, spray cans, rolls of tape, packed in from `seed`. `alongZ` lays the shelf along z
 * instead (from, to along z; wall and facing along x).
 */
export function shelfFill(clutter: Clutter, from: number, to: number, y: number, wall: number, depth: number, facing: 1 | -1, seed: number, alongZ = false) {
  const r = new Randomizer(seed);
  const [tins, boxes, sprays, tape]: THREE.BufferGeometry[][] = [[], [], [], []];
  const at = (along: number, across: number, g: THREE.BufferGeometry) => (alongZ ? g.translate(across, y, along) : g.translate(along, y, across));
  for (let s = from + 1.5; s < to - 1.5; s += r.range(1.8, 3.6)) {
    const across = wall + facing * r.range(1.4, depth - 1.4);
    const kind = r.nextFloat();
    if (kind < 0.35) {
      const radius = r.range(0.8, 1.2);
      const h = r.range(1.4, 3);
      tins.push(at(s, across, new THREE.CylinderGeometry(radius, radius, h, 10).translate(0, h / 2, 0)));
    } else if (kind < 0.7) {
      const [w, h, d] = [r.range(1.8, 3.4), r.range(1.4, 3.6), r.range(1.6, Math.min(3, depth - 1))];
      boxes.push(at(s, across, rotateY(block(w, h, d, 0, 0, 0), r.range(-0.2, 0.2))));
      s += w / 2;
    } else if (kind < 0.85) sprays.push(at(s, across, new THREE.CylinderGeometry(0.4, 0.4, 2.8, 8).translate(0, 1.4, 0)), at(s, across, new THREE.CylinderGeometry(0.2, 0.3, 0.5, 6).translate(0, 3.05, 0)));
    else tape.push(at(s, across, rotateX(new THREE.TorusGeometry(0.9, 0.45, 6, 14), Math.PI / 2).translate(0, 0.45, 0)));
  }
  clutter.add(steel('grey', ['SEALANT', 'NO 3']), tins, 3);
  clutter.add(look('cardboard', () => new THREE.MeshStandardMaterial({ map: paperTexture(), color: 0x9a7a52, roughness: 0.95, metalness: 0 })), boxes, 6);
  clutter.add(steel('red'), sprays, 2);
  clutter.add(upholstery(9311, 0x8e9092), tape, 2);
}

/**
 * A welding set on its trolley at `at`: two gas bottles (oxygen in black, the fuel gas in maroon,
 * 1.1 m) chained to it, their regulators and gauges, the hoses hanging and coiled on the floor,
 * the torch lying on the coils.
 */
export function weldingSet(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const pose = (g: THREE.BufferGeometry) => placed(g, at.x, at.y, at.z, turn);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const bottle = (x: number) => [new THREE.CylinderGeometry(1.15, 1.15, 20, 14).translate(x, 11.5, 0), new THREE.SphereGeometry(1.15, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, 21.5, 0), block(0.6, 1.2, 0.6, x, 22.4, 0)];
  clutter.add(look('oxygen', () => new THREE.MeshStandardMaterial({ color: 0x1c1e20, roughness: 0.5, metalness: 0.4 })), bottle(-1.4).map(pose), 6);
  clutter.add(steel('red'), bottle(1.4).map(pose), 6);
  // the trolley: its frame, its wheels, the chain round both bottles, the regulators with their gauges
  const frame = [
    tube(v(-3, 1.2, -1.6), v(-3, 26, -2.4), 0.25),
    tube(v(3, 1.2, -1.6), v(3, 26, -2.4), 0.25),
    tube(v(-3, 26, -2.4), v(3, 26, -2.4), 0.25),
    block(7, 0.4, 3.6, 0, 0.6, 0),
    rotateZ(new THREE.CylinderGeometry(1.2, 1.2, 0.6, 12), Math.PI / 2).translate(-3.3, 1.2, -1.6),
    rotateZ(new THREE.CylinderGeometry(1.2, 1.2, 0.6, 12), Math.PI / 2).translate(3.3, 1.2, -1.6),
    rotateX(new THREE.TorusGeometry(3, 0.12, 4, 18), Math.PI / 2).scale(1, 1, 0.5).translate(0, 16, 0),
    ...[-1.4, 1.4].flatMap((x) => [block(0.8, 1, 0.8, x, 23, 0.6), rotateX(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 10), Math.PI / 2).translate(x, 23.6, 1.2)]),
  ];
  clutter.add(steel('grey'), frame.map(pose), 4);
  // the hoses down from the regulators and coiled on the floor, the torch on them
  const hoses: THREE.BufferGeometry[] = [];
  for (const [x, dx] of [[-1.4, -0.4], [1.4, 0.4]]) {
    hoses.push(tube(v(x, 23, 1.2), v(x + dx, 12, 3), 0.25, 5), tube(v(x + dx, 12, 3), v(x + dx * 3, 0.5, 5), 0.25, 5));
    for (let k = 0; k < 3; k++) hoses.push(rotateX(new THREE.TorusGeometry(3.2 - k * 0.3, 0.25, 5, 18), Math.PI / 2).translate(dx * 8, 0.25 + k * 0.45, 7));
  }
  clutter.add(upholstery(9312, 0x2a2a2a), hoses.map(pose), 4);
  clutter.add(toolSteel(), [rotateY(block(0.5, 0.5, 5, 0, 1.6, 0), 0.7).translate(0, 0, 7), rotateY(block(0.4, 0.4, 1.4, 1.6, 1.6, 2.4), 0.7).translate(0, 0, 7)].map(pose), 2);
}

/**
 * A clone's pressure suit hung up for repair on a hook at `at` (the hook, on a wall facing +z
 * turned by `turn`): empty and limp on a wire hanger, one sheet of slate grey cloth fallen flat
 * against the wall (world/limpsuit), a sleeve each side laid over it, its gloves dangling at their
 * ends, the legs bunched at the knees over the weight of the boots; the helmet's ring empty at the
 * neck; mended where it failed: strips of silver tape across a tear on the chest, patches of orange
 * repair cloth glued over a knee and the hip, a tag on the sleeve saying what failed. The boots are
 * fetched into `root`.
 */
export function suitForRepair(clutter: Clutter, at: THREE.Vector3, turn: number, root: THREE.Object3D) {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const pose = (g: THREE.BufferGeometry) => placed(g, at.x, at.y, at.z, turn);
  const body = limpCloth([
    [-2.6, -3.6, 2.6, -3.6, 1.1, 1.1], [0, -3.4, 0, -9, 3.5, 3.3], [0, -9, 0, -15.4, 3.3, 3.2],
    [-1.5, -16.5, -2, -25, 1.75, 1.45], [-2, -25, -1.6, -33, 1.45, 1.25], [1.5, -16.5, 2.3, -24.6, 1.75, 1.45], [2.3, -24.6, 2.9, -32.4, 1.45, 1.25],
  ], 1.9, [-13.2, -25, -31.6], 9313);
  const sleeve = (s: number, hangs: number) => limpCloth([[s * 3.1, -3.9, s * 4.3, -10.4, 1.35, 1.1], [s * 4.3, -10.4, s * (4 + hangs), -17, 1.1, 0.85]], 1.5, [-10.6, -16.2], 9317 + s).translate(0, 0, 0.5);
  clutter.add(upholstery(9313, 0x6c757c), [body, sleeve(-1, 0.3), sleeve(1, 0)].map(pose), 8);
  // the gloves at the cuffs: a palm, four fingers fallen together, a thumb
  const glove = (x: number, y: number, s: number) => limpCloth([[x, y, x, y - 1.3, 0.75, 0.8], [x - 0.42, y - 1.6, x - 0.5, y - 3.1, 0.28, 0.24], [x, y - 1.6, x, y - 3.4, 0.28, 0.24], [x + 0.42, y - 1.6, x + 0.5, y - 3.1, 0.28, 0.24], [x + s * 0.7, y - 0.6, x + s * 1.1, y - 1.9, 0.28, 0.24]], 0.9, [y], 9320 + s).translate(0, 0, 0.6);
  // the collar's ring, and the cuffs' the gloves lock into
  const ring = (radius: number, thick: number, x: number, y: number, z: number) => rotateX(new THREE.TorusGeometry(radius, thick, 10, 32), Math.PI / 2).scale(1, 1, 0.55).translate(x, y, z);
  clutter.add(upholstery(9314, 0x34383c), [glove(-4.3, -18, 1), glove(4, -18, -1)].map(pose), 4);
  clutter.add(steel('grey'), [ring(2, 0.36, 0, -2.3, 1.3), ring(1.05, 0.2, -4.3, -17.5, 1), ring(1.05, 0.2, 4, -17.5, 1)].map(pose), 4);
  // a clone's number on its chest, as stencilled cloth sewn on
  clutter.add(paintedSteel(9316, 0xa8a49a, ['7731']), [rotateZ(new RoundedBoxGeometry(3.6, 1.7, 0.16, 3, 0.07), 0.05).translate(0.3, -5.4, 1.95)].map(pose), 4);
  for (const [x, y, lean] of [[-1.6, -34.6, 0.1], [2.95, -34, -0.3]] as const) {
    const boot = new THREE.Group();
    // hanging by its shaft, the toe dropped
    setFromEuler(boot.quaternion, 0.7, turn, lean, 'YXZ');
    boot.position.set(x * cos(turn) + 2 * sin(turn), y, 2 * cos(turn) - x * sin(turn)).add(at);
    root.add(boot);
    bootInto(boot, 0x8e9094);
  }
  // the hook in the wall and the wire hanger on it, its arms into the shoulders
  const hanger = [block(0.5, 0.5, 2.2, 0, 0.2, 1.1), tube(v(0, 0.4, 1.9), v(0, -0.8, 1.4), 0.15, 5), tube(v(0, -0.8, 1.4), v(-3.1, -2.8, 0.7), 0.15, 5), tube(v(0, -0.8, 1.4), v(3.1, -2.8, 0.7), 0.15, 5)];
  clutter.add(steel('grey'), hanger.map(pose), 4);
  // the repairs, each a hair proud of the cloth
  const strip = (w: number, h: number, x: number, y: number, z: number, lean: number) => rotateZ(new RoundedBoxGeometry(w, h, 0.12, 2, 0.05), lean).translate(x, y, z);
  clutter.add(upholstery(9311, 0x8e9092), [strip(4.6, 0.9, -0.4, -9.6, 2, 0.5), strip(4.6, 0.9, -0.4, -9.6, 2.06, -0.4)].map(pose), 2);
  clutter.add(upholstery(9315, 0xc8641e), [strip(2.2, 2.2, 2.3, -23.6, 1.75, 0.3), strip(2, 1.8, -1.7, -14.8, 1.9, -0.1)].map(pose), 2);
  clutter.add(printed('tag', tagTexture, { side: THREE.DoubleSide }), [pose(rotateZ(new THREE.PlaneGeometry(1.4, 2.1), 0.15).translate(-4.6, -12.6, 2.3))], 0);
}

/** The glass of a tumbler: clear and thin, seen by its rim and by the room it mirrors, never milky under a lamp. */
function tumblerGlass() {
  const glass = paneGlass({ color: 0x76827f, opacity: 0.2, roughness: 0.12, glint: 1.2, side: THREE.DoubleSide });
  glass.envMap = null;
  return glass;
}

/** Drinking glasses, `lidded` as every drink at low gravity is (8 cm high), at `spots`: standing, or knocked over and rolled where `down`. */
export function glasses(clutter: Clutter, spots: readonly (readonly [number, number, number, boolean])[], lidded = true) {
  const list = spots.flatMap(([x, y, z, down]) => {
    const parts = [new THREE.CylinderGeometry(0.95, 0.75, 2.6, 24, 1, true).translate(0, 1.3, 0), new THREE.CylinderGeometry(0.75, 0.75, 0.25, 24).translate(0, 0.12, 0)];
    return parts.map((g) => (down ? rotateY(rotateZ(g, Math.PI / 2), x + z).translate(x, y + 0.9, z) : g.translate(x, y, z)));
  });
  clutter.add(look('tumbler', tumblerGlass), list, 0);
  if (!lidded) return;
  const lids = spots.filter(([, , , down]) => !down).flatMap(([x, y, z]) => [new THREE.CylinderGeometry(1, 1, 0.3, 24).translate(x, y + 2.7, z), new THREE.CylinderGeometry(0.2, 0.25, 0.7, 6).translate(x + 0.5, y + 3.1, z)]);
  clutter.add(steel('grey'), lids, 2);
}

/** A lidded glass standing at a spot with a finger of the good bottle in it (Hedda's evening). */
export function pouredGlass(clutter: Clutter, x: number, y: number, z: number) {
  glasses(clutter, [[x, y, z, false]]);
  clutter.add(bottleDrink(2), [new THREE.CylinderGeometry(0.76, 0.7, 0.8, 20).translate(x, y + 0.65, z)], 0);
}

/** A pressed steel ashtray standing at `at` (its foot, units): 14 cm across, 3 cm deep, its rim in three arcs with a rest for a cigar between each. */
export function ashtrayParts(at: THREE.Vector3): THREE.BufferGeometry[] {
  const bowl = new THREE.LatheGeometry([[0, 0], [1.3, 0], [1.4, 0.5], [1.15, 0.5], [1.05, 0.18], [0, 0.18]].map(([radius, h]) => new THREE.Vector2(radius, h)), 16).toNonIndexed();
  const rim = [0, 1, 2].map((k) => rotateY(rotateX(new THREE.TorusGeometry(1.28, 0.13, 5, 8, ((2 * Math.PI) / 3) * 0.78), Math.PI / 2), (k * 2 * Math.PI) / 3 + 0.25).toNonIndexed());
  return [bowl, ...rim].map((part) => part.translate(at.x, at.y, at.z));
}

/** Ashtrays at `spots`, full: each with its ash and a handful of butts stubbed out in it. */
export function ashtrays(clutter: Clutter, spots: readonly (readonly [number, number, number])[]) {
  clutter.add(steel('grey'), spots.flatMap(([x, y, z]) => ashtrayParts(new THREE.Vector3(x, y, z))), 2);
  const r = new Randomizer(9320);
  const butts = spots.flatMap(([x, y, z]) => Array.from({ length: 5 }, () => rotateY(rotateZ(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 6), Math.PI / 2 - 0.2), r.range(0, Math.PI * 2)).translate(x + r.range(-0.6, 0.6), y + 0.45, z + r.range(-0.6, 0.6))));
  clutter.add(upholstery(9321, 0xd8c8a0), butts, 1);
  clutter.add(upholstery(9322, 0x5a5652), spots.map(([x, y, z]) => new THREE.CylinderGeometry(0.95, 1, 0.15, 10).translate(x, y + 0.26, z)), 1);
}

/** A crate of empties at `at`: a plastic crate of 4 by 3, the Gullet's bottles back in it necks up, a gap or two, in glass `shade` (see GLASS). */
export function empties(clutter: Clutter, at: THREE.Vector3, turn: number, shade: number) {
  const pose = (g: THREE.BufferGeometry) => placed(g, at.x, at.y, at.z, turn);
  clutter.add(upholstery(9323, 0x3a4a38), [block(13, 0.5, 10, 0, 0, 0), block(13, 5, 0.5, 0, 0, 4.75), block(13, 5, 0.5, 0, 0, -4.75), block(0.5, 5, 10, 6.25, 0, 0), block(0.5, 5, 10, -6.25, 0, 0)].map(pose), 6);
  const spots: [number, number, number, boolean, number][] = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      if ((i + j * 3 + shade) % 7 === 3) continue;
      const p = turnedAbout(new THREE.Vector3(at.x - 4.8 + i * 3.2, at.y + 0.4, at.z - 3 + j * 3), at, turn);
      spots.push([p.x, p.y, p.z, false, shade + ((i + j) % 2)]);
    }
  bottles(clutter, spots, true);
}

/** Loose sheets of paper (A4) dropped round `at` within `spread` (units), `count` of them, each lying flat at a turn of its own, a hair over what they lie on. */
export function looseSheets(clutter: Clutter, at: THREE.Vector3, spread: number, count: number, seed: number) {
  const r = new Randomizer(seed);
  const sheets = Array.from({ length: count }, (_, k) => rotateY(rotateX(new THREE.PlaneGeometry(4.2, 6), -Math.PI / 2), r.range(0, Math.PI * 2)).translate(at.x + r.range(-spread, spread), at.y + 0.05 + 0.02 * k, at.z + r.range(-spread, spread)));
  clutter.add(printed('sheet', paperTexture, { side: THREE.DoubleSide, color: 0x9a9484 }), sheets, 0);
}

/** Files of paper in card folders stacked on the floor at `at`, `high` of them, each a little askew. */
export function fileStack(clutter: Clutter, at: THREE.Vector3, turn: number, high: number, seed: number) {
  const r = new Randomizer(seed);
  const card: THREE.BufferGeometry[] = [];
  const paper: THREE.BufferGeometry[] = [];
  let y = 0;
  for (let k = 0; k < high; k++) {
    const thick = r.range(0.6, 1.6);
    const twist = r.range(-0.2, 0.2);
    const lay = (g: THREE.BufferGeometry) => placed(rotateY(g, twist), at.x, at.y, at.z, turn);
    card.push(lay(block(4.6, 0.15, 6.4, 0, y, 0)), lay(block(4.6, 0.15, 6.4, 0, y + thick, 0)));
    paper.push(lay(block(4.3, thick - 0.15, 6.1, 0.15, y + 0.15, 0.1)));
    y += thick + 0.15;
  }
  clutter.add(upholstery(9330 + (seed % 3), [0x8a7a5a, 0x5a6a7a, 0x7a5a4a][seed % 3]), card, 4);
  clutter.add(printed('paper', paperTexture), paper, 6);
}

/** Data bricks stacked at `at`, `high` of them: worn cases of a hand's size, a grip at one end, a label and the contacts at the other, as every yard keeps its books on. */
export function dataBricks(clutter: Clutter, at: THREE.Vector3, turn: number, high: number, seed: number) {
  const r = new Randomizer(seed + 700);
  for (let k = 0; k < high; k++) {
    const [y, twist, paint] = [k * 1.75, r.range(-0.16, 0.16), (['grey', 'olive', 'blue', 'grey', 'red'] as const)[Math.floor(r.range(0, 5))]];
    const lay = (g: THREE.BufferGeometry) => placed(rotateY(g, twist), at.x, at.y, at.z, turn);
    clutter.add(steel(paint), [block(4.2, 1.5, 6.6, 0, y, 0), block(3.4, 0.2, 5.6, 0, y + 1.5, 0), block(3, 0.5, 0.7, 0, y + 0.5, 3.6)].map(lay), 10);
    clutter.add(look('brick-contacts', () => new THREE.MeshStandardMaterial({ color: 0x9a7a3a, metalness: 0.8, roughness: 0.45 })), [block(2.6, 0.5, 0.12, 0, y + 0.45, -3.34)].map(lay), 0);
    clutter.add(printed('paper', paperTexture), [new THREE.PlaneGeometry(1, 1.1).applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1)).scale(1, 1, 2.6).translate(2.13, y + 0.75, r.range(-1, 1))].map(lay), 0);
  }
}

/** A toolbox in chipped red on the floor or a bench, its handle up. */
export function toolbox(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const box = [block(9, 4, 4), block(9.2, 0.5, 4.2, 0, 4, 0), tube(new THREE.Vector3(-2.5, 4.5, 0), new THREE.Vector3(-2.5, 5.8, 0), 0.2, 5), tube(new THREE.Vector3(2.5, 4.5, 0), new THREE.Vector3(2.5, 5.8, 0), 0.2, 5), tube(new THREE.Vector3(-2.5, 5.8, 0), new THREE.Vector3(2.5, 5.8, 0), 0.25, 6)];
  clutter.add(steel('red'), box.map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
}

/** A jerrycan (20 l: 35 by 47 by 16 cm), its three handles on top. */
export function jerrycan(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const can = [block(7, 9.4, 3.2), block(1, 1.2, 1, 2.6, 9.4, 0), ...[-1.6, 0, 1.6].map((x) => block(0.5, 1.6, 0.4, x - 0.6, 9.4, 0))];
  clutter.add(steel('olive'), can.map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
}

/** A fire extinguisher (60 cm), its hose and nozzle; in a bracket on a wall where `mounted`, or lying dented and tagged where `broken`. */
export function extinguisher(clutter: Clutter, at: THREE.Vector3, turn: number, broken = false) {
  const body = new THREE.CylinderGeometry(1.6, 1.6, 10, 12).translate(0, 5, 0);
  if (broken) body.scale(1, 1, 0.82).translate(0, 0, 0.2);
  const parts = [body, new THREE.SphereGeometry(1.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 10, 0), block(0.7, 1.6, 0.7, 0, 10.8, 0), tube(new THREE.Vector3(0, 12, 0), new THREE.Vector3(0.8, 12.2, 1.8), 0.25, 5), tube(new THREE.Vector3(0.8, 12.2, 1.8), new THREE.Vector3(1.6, 4, 1.8), 0.28, 6)];
  const pose = (g: THREE.BufferGeometry) => placed(broken ? rotateZ(g, Math.PI / 2).translate(6, 1.6, 0) : g, at.x, at.y, at.z, turn);
  clutter.add(steel('red'), parts.map(pose), 8);
  if (broken) clutter.add(printed('tag', tagTexture, { side: THREE.DoubleSide }), [pose(new THREE.PlaneGeometry(1.4, 2.1).translate(-0.6, 10, 1.75))], 0);
  else clutter.add(steel('grey'), [placed(block(3.6, 0.6, 1, 0, 3, -1.9), at.x, at.y, at.z, turn), placed(block(3.6, 0.6, 1, 0, 7, -1.9), at.x, at.y, at.z, turn)], 4);
}

/** A first-aid kit (40 by 30 by 12 cm) with its cross: on a wall, or lying open on the floor, its contents spilled round it. */
export function firstAid(clutter: Clutter, at: THREE.Vector3, turn: number, open = false) {
  const box = open ? [block(8, 1.8, 6)] : [block(8, 6, 2.4)];
  clutter.add(steel('white'), box.map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
  const cross = open ? [] : [block(2.6, 0.8, 0.2, 0, 2.6, 1.25), block(0.8, 2.6, 0.2, 0, 1.7, 1.25)];
  if (open) {
    // the lid fallen back, the bandages and the packs spilled
    clutter.add(steel('white'), [placed(rotateX(block(8, 0.4, 6), -0.35).translate(0, 0, -6), at.x, at.y, at.z, turn)], 10);
    cross.push(rotateX(block(2.6, 0.2, 0.8, 0, 0, -5.4), -0.35), rotateX(block(0.8, 0.2, 2.6, 0, 0, -5.4), -0.35));
    const spilled = [rotateZ(new THREE.CylinderGeometry(0.7, 0.7, 1.6, 10), Math.PI / 2).translate(6.5, 0.7, 1.5), rotateZ(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 10), Math.PI / 2).translate(-5.5, 0.6, 4), block(2, 0.5, 1.4, 4, 0, 5), block(1.6, 0.4, 2.2, -2, 0, 6.5)];
    clutter.add(upholstery(9303, 0xe0dccc), spilled.map((g) => placed(g, at.x, at.y, at.z, turn)), 4);
  }
  clutter.add(steel('red'), cross.map((g) => placed(g, at.x, at.y, at.z, turn)), 4);
}

/** A drink can's radius and height (units): 6.6 by 11.5 cm. */
const [CAN_RADIUS, CAN_HEIGHT] = [0.66, 2.3];

/** Drink cans (33 cl) at `spots`, standing or knocked over, in Colateral Cola's red with its logo up the side, facing -z or turned about y by the last number (radians). The print is lacquer, which takes a room's light where bare metal without a reflection stays black. */
export function cans(clutter: Clutter, spots: readonly (readonly [number, number, number, boolean, number?])[]) {
  const list = spots.map(([x, y, z, down, turn = 0]) => {
    const can = new THREE.CylinderGeometry(CAN_RADIUS, CAN_RADIUS, CAN_HEIGHT, 16);
    // the lids are bare metal, as the print's rims are
    const { normal, uv } = can.attributes;
    for (let i = 0; i < uv.count; i++) if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, 0.5, 0.01);
    if (turn) rotateY(can, turn);
    return down ? rotateZ(can, Math.PI / 2).translate(x, y + CAN_RADIUS, z) : can.translate(x, y + CAN_HEIGHT / 2, z);
  });
  clutter.add(look('can', () => new THREE.MeshStandardMaterial({ map: canPrint(COLA_RED, 2 * Math.PI * CAN_RADIUS, CAN_HEIGHT), color: 0xb0a4a0, roughness: 0.48, metalness: 0.1 })), list, 0);
}

/** A mop in its bucket, leaning against a wall. */
export function mop(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const bucket = new THREE.LatheGeometry([[0, 0], [2.2, 0], [2.7, 5.4], [2.9, 5.6], [0, 5.6]].map(([r, h]) => new THREE.Vector2(r, h)), 14);
  clutter.add(steel('blue'), [placed(bucket, at.x, at.y, at.z, turn)], 6);
  clutter.add(steel('grey'), [placed(tube(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 27, -4), 0.25, 6), at.x, at.y, at.z, turn)], 6);
  const strands = Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * Math.PI * 2;
    return tube(new THREE.Vector3(0, 2, 0), new THREE.Vector3(1.3 * cos(a), 0.6, 1.3 * sin(a)), 0.25, 4);
  });
  clutter.add(upholstery(9304, 0x8a8270), strands.map((g) => placed(g, at.x, at.y, at.z, turn)), 4);
}

/** Coils of cable lying on the floor, black rubber. */
export function cableCoils(clutter: Clutter, at: THREE.Vector3, count: number) {
  const coils = Array.from({ length: count }, (_, k) => rotateX(new THREE.TorusGeometry(3 - k * 0.25, 0.3, 5, 20), Math.PI / 2).translate(at.x + k * 0.3, at.y + 0.3 + k * 0.55, at.z - k * 0.2));
  clutter.add(upholstery(9305, 0x1e1e1e), coils, 6);
}

/**
 * A dead rat lying on its side, a little flattened: a body of 22 cm and a tail as long, its fur
 * drawn (see view/paper), pale feet curled, a pointed snout. Rare: one in a corner here and there.
 */
export function deadRat(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const body = new THREE.LatheGeometry([[0, -2.4], [0.9, -2], [1.4, -0.8], [1.5, 0.4], [1.2, 1.4], [0.7, 2], [0.4, 2.5], [0, 2.8]].map(([r, h]) => new THREE.Vector2(r, h)), 12);
  // along z, rolled onto its side and sagging flat under its own weight
  const lying = (g: THREE.BufferGeometry) => placed(rotateZ(rotateX(g, Math.PI / 2), Math.PI / 2).scale(1, 0.72, 1).translate(0, 1.08, 0), at.x, at.y, at.z, turn);
  const ears = [new THREE.SphereGeometry(0.4, 6, 4).scale(1, 0.4, 1).translate(0.55, 2.0, -0.9), new THREE.SphereGeometry(0.4, 6, 4).scale(1, 0.4, 1).translate(-0.55, 2.0, -0.9)];
  clutter.add(look('fur', () => new THREE.MeshStandardMaterial({ map: furTexture(), roughness: 0.95, metalness: 0 })), [body, ...ears].map(lying), 0);
  // its tail in a slack curve along the floor, and its feet
  const tail: THREE.BufferGeometry[] = [];
  let last = new THREE.Vector3(0, 0.25, -2.3);
  for (let k = 1; k <= 6; k++) {
    const next = new THREE.Vector3(0.9 * sin(k * 0.6), 0.2, -2.3 - k * 0.8);
    tail.push(tube(last, next, 0.2 - k * 0.025, 5));
    last = next;
  }
  const feet = [[0.8, -1.2], [0.8, 1.2], [0.4, -0.9], [0.4, 1.4]].map(([y, z]) => block(0.25, 0.25, 0.5, -1, y, z));
  clutter.add(upholstery(9306, 0xb8907a), [...tail, ...feet].map((g) => placed(g, at.x, at.y, at.z, turn)), 2);
}

/**
 * A cable torn loose, dangling from the ceiling at `top` down to `bottom`, its bare end throwing a
 * shower of sparks now and then (a sprite, flashing at random intervals; never where motion is to be
 * reduced). Nobody minds it.
 */
export function sparkingCable(clutter: Clutter, root: THREE.Object3D, top: THREE.Vector3, bottom: THREE.Vector3) {
  // pulled out of its clips: along the ceiling first, then down in the curl it had on its drum
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const down = top.y - bottom.y;
  const curl = new CentripetalCurve([top.clone().add(v(-26, 0.2, 0)), top.clone().add(v(-14, -1.1, 0.8)), top.clone().add(v(-5, -0.8, 0)), top.clone().add(v(-0.6, -down * 0.16, 0.4)), top.clone().lerp(bottom, 0.45).add(v(1.6, 0, 0.9)), top.clone().lerp(bottom, 0.75).add(v(-0.9, 0, -0.7)), bottom]);
  clutter.add(upholstery(9305, 0x1e1e1e), [new THREE.TubeGeometry(curl, 60, 0.3, 8)], 6);
  clutter.add(steel('grey'), [-26, -14].map((x) => block(1.6, 0.5, 1.2, top.x + x, top.y - 0.5, top.z)), 2);
  clutter.add(steel('rust'), [tube(bottom, bottom.clone().add(new THREE.Vector3(0.3, -0.8, 0.1)), 0.12, 4)], 2);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkBurstTexture(), color: new THREE.Color(1, 0.85, 0.6).multiplyScalar(2), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }));
  spark.position.copy(bottom).add(new THREE.Vector3(0.3, -0.9, 0.1));
  spark.scale.setScalar(9);
  spark.visible = false;
  // its bursts' times kept on the sprite itself, so a copy of the room sparks as well (see sparkClock)
  spark.userData.spark = { until: 0, next: 2, shown: 2 };
  root.add(spark);
}
/** How long a burst of sparks lasts (s). */
const SPARK_BURST = 0.15;

/**
 * An object that steps the sparks of the room it is added to while it is drawn: a mesh with
 * nothing to show, never culled, stepping before it is drawn every sprite of its parent that
 * sparks, by the clock, so a frame drawn in several passes sparks no faster: a burst of
 * SPARK_BURST seconds every few seconds, at random. Where motion is to be reduced, none.
 */
export function sparkClock(): THREE.Object3D {
  const clock = new SparkClock(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  clock.frustumCulled = false;
  return clock;
}

/** The clock as a class of its own, its step a method, so a copy of the room (`clone`) steps too. */
class SparkClock extends THREE.Mesh {
  override onBeforeRender() {
    if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const now = performance.now() / 1000;
    for (const part of this.parent?.children ?? []) {
      const burst = part.userData.spark as { until: number; next: number; shown: number } | undefined;
      if (!burst) continue;
      if (now > burst.next) {
        burst.until = now + SPARK_BURST * (0.5 + Math.random());
        burst.next = burst.until + 2 + Math.random() * 12;
        burst.shown = 0;
      }
      // a burst shows for its time, and for two frames at least however slowly they come
      if (now < burst.until || burst.shown < 2) {
        part.visible = true;
        // the streaks reach 20 to 35 cm, tilted a little at random, so no two bursts look alike
        part.scale.setScalar(7 + Math.random() * 6);
        (part as THREE.Sprite).material.rotation = Math.random() - 0.5;
        burst.shown++;
      } else part.visible = false;
    }
  }
}
