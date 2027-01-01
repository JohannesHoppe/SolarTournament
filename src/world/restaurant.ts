import * as THREE from 'three';
import { atan2, cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ, setRotation } from '../detthree';
import { Randomizer } from '../random';
import type { Surface } from '../view/contact';
import { paneGlass } from '../view/glass';
import { HologramLight } from '../view/hologram';
import { menuTexture, runnerTexture } from '../view/menucard';
import { boxUv, GOLD_TILE, ivoryMarbleSurface, IVORY_TILE, plainGold, surfaced } from '../view/surfaces';
import { wool } from './clinic';
import { sealed } from './clutter';
import { box, joined, pad, tube, upholstery } from './fittings';
import { chair, linenTexture, loose, turned } from './hall';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * The Bottleneck, the restaurant in the neck of Highball's hotel over Venus (docs/campaign/STORY.md,
 * "A perfect match"), a scene in person ('table', see campaign/scenes): far too fine and too dear
 * for either of the two who meet there. A round room of 15 m, half of its wall the bottle's glass
 * between gold ribs, the top of the acid clouds under it, half of it dark wine-red panels in gold
 * mouldings; round tables in white damask, a candle on each, a loudspeaker in a marble pedestal and over it the hologram of a violin that plays itself
 * where a violinist would stand. The smallest table, for two, stands at the glass; the clone sits at
 * it. Built in its own frame (the floor's middle at the origin, y up, the glass towards -x) and
 * hung at RESTAURANT beside the city, as high as the bottle's neck.
 */

/** Where the room hangs: out over the clouds, its glass turned from the city, as high as the hotel's neck. */
export const RESTAURANT = new THREE.Vector3(-26000, 3600, 0);
const SEED = 7310;
/** The room (units): its radius, its height, and how much of its round is glass (rad to either side of -x). */
const RADIUS = 150;
const HEIGHT = 74;
const GLASS = 1.35;
/** How much farther back the guest sits, so his hands lie before his plate and not in it (units). */
const BACK = 2.8;
/** The table for two (its middle, its radius, its height), the two who sit at it, and the eyes of the one who looks across. */
const TWO = { x: -112, z: 10, radius: 10.5, top: 15 } as const;
const SEAT_OFF = 17;
export const SEATED_EYE = 24.4;
export const TABLE_SPOTS = { host: new THREE.Vector3(TWO.x, 0, TWO.z + SEAT_OFF), guest: new THREE.Vector3(TWO.x, 10.7, TWO.z - SEAT_OFF - BACK) } as const;
/** Where a helmet lies once it is off: on the table's edge, towards the glass. */
export const HELMET_AT = new THREE.Vector3(TWO.x + 6.2, TWO.top, TWO.z - 3.8);

/** The other tables (x, z, the turn of their two chairs), each with a couple. */
const OTHERS: readonly { x: number; z: number; turn: number }[] = [
  { x: -96, z: -74, turn: 0.5 },
  { x: -34, z: -92, turn: 1.9 },
  { x: -30, z: -30, turn: 0.9 },
  { x: 40, z: -58, turn: 2.6 },
  { x: -40, z: 78, turn: 1.2 },
];
const COUPLE_OFF = 21;
/** Where the silent couples sit and which way they face (in the room's frame, their seats' height), and where the waiter stands. */
export const DINERS: readonly { at: THREE.Vector3; facing: number }[] = OTHERS.flatMap(({ x, z, turn }) => [0, Math.PI].map((half) => ({ at: new THREE.Vector3(x + sin(turn + half) * COUPLE_OFF, 9.6, z + cos(turn + half) * COUPLE_OFF), facing: turn + half + Math.PI })));
export const WAITER = new THREE.Vector3(-70, 0, -52);
const PEDESTAL = { x: 14, z: -18 } as const;

const CANDLE = 0xffa850;
const LAMPS: readonly Lamp[] = [
  // the pendant over the table for two: the cloth bright, faces by what it throws back
  { at: [TWO.x + 3, 60, TWO.z + 3], aim: [TWO.x, 0, TWO.z - 5], color: 0xffd9a0, level: 1.5, angle: 0.52, penumbra: 0.8, soft: 6, reach: 110, rank: 0 },
  { at: [-32, 70, -52], aim: [-34, 0, -60], color: 0xffcf94, level: 0.95, angle: 1.05, penumbra: 0.9, soft: 7, reach: 170, rank: 1, housing: { look: 'trim', off: 9, tint: 0x6e5228 } },
  { at: [70, 70, 0], aim: [96, 10, -20], color: 0xffc484, level: 0.7, angle: 0.9, penumbra: 0.9, reach: 150, housing: { look: 'trim', off: 9, tint: 0x6e5228 } },
];
const SPILLS: readonly Spill[] = [
  { at: [TWO.x - 4.4, TWO.top + 9, TWO.z + 0.2], color: CANDLE, level: 1.15, reach: 40 },
  { at: [OTHERS[0].x, 23, OTHERS[0].z], color: CANDLE, level: 0.8, reach: 46 },
  { at: [OTHERS[1].x, 23, OTHERS[1].z], color: CANDLE, level: 0.8, reach: 46 },
];
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-RADIUS, -RADIUS, RADIUS, RADIUS] },
  { y: TWO.top, rect: [TWO.x - 11, TWO.z - 11, TWO.x + 11, TWO.z + 11] },
];

const on = (angle: number, radius: number, y = 0) => new THREE.Vector3(cos(angle) * radius, y, sin(angle) * radius);

/** A tablecloth to the floor, its hang in soft folds, more of them and deeper towards its hem. */
function cloth(radius: number, high: number, folds: number, r: Randomizer): THREE.BufferGeometry[] {
  const hang = new THREE.CylinderGeometry(radius, radius, high, folds * 10, 14, true).translate(0, high / 2, 0);
  const at = hang.attributes.position;
  const uv = hang.attributes.uv;
  const shift = r.range(0, 6);
  for (let i = 0; i < at.count; i++) {
    const a = atan2(at.getZ(i), at.getX(i));
    const down = 1 - at.getY(i) / high;
    const wave = sin(a * folds + shift + sin(a * 3 + shift) * 1.3) * (0.15 + 1.5 * down) + down * 1.8;
    const out = radius + wave;
    at.setX(i, cos(a) * out);
    at.setZ(i, sin(a) * out);
    uv.setXY(i, (uv.getX(i) * 2 * Math.PI * radius) / 20, (uv.getY(i) * high) / 20);
  }
  hang.computeVertexNormals();
  return [hang.toNonIndexed(), boxUv(rotateX(new THREE.CircleGeometry(radius + 0.05, 48), -Math.PI / 2).translate(0, high, 0).toNonIndexed(), 20)];
}

type Kind = 'gold' | 'ivory' | 'linen' | 'porcelain' | 'crystal' | 'wine' | 'poured' | 'wax' | 'flame' | 'velvet' | 'food' | 'bottle' | 'label';
type Parts = Record<Kind, THREE.BufferGeometry[]>;

/** A candle in its gold stick: the flame a drop of light, the wax under it lit through. */
function candle(x: number, y: number, z: number, parts: Parts) {
  parts.gold.push(loose(turned([[0, 0], [2, 0], [2, 0.3], [0.7, 0.8], [0.5, 2.4], [0.9, 2.8], [0.9, 3.2], [0, 3.2]], 24, GOLD_TILE).translate(x, y, z)));
  parts.wax.push(new THREE.CylinderGeometry(0.42, 0.45, 4.6, 16).translate(x, y + 5.4, z).toNonIndexed());
  parts.flame.push(new THREE.SphereGeometry(0.34, 12, 10).scale(1, 2.5, 1).translate(x, y + 8.7, z).toNonIndexed());
}

/** A stemmed glass, `full` of red wine to that share of its bowl (`served`: poured at the table for two, once it has ordered). */
function glass(x: number, y: number, z: number, full: number, served: boolean, parts: Parts) {
  const stand = (g: THREE.BufferGeometry) => loose(g.scale(0.78, 0.78, 0.78).translate(x, y, z));
  parts.crystal.push(stand(turned([[0, 0], [1.4, 0], [1.4, 0.1], [0.16, 0.35], [0.13, 2.5], [0.5, 2.8], [1.25, 3.8], [1.35, 4.8], [1.1, 6]], 24, 20)));
  if (full > 0) parts[served ? 'poured' : 'wine'].push(stand(turned([[0, 2.75], [0.46, 2.85], [1.2, 3.8], [1.2, 3.8 + full], [0, 3.8 + full]], 24, 20)));
}

/** What stands along y laid down, its top away from whoever sits before it (-z). */
const LYING = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0));

/** A place laid: a porcelain plate with a gold rim, a fork and a knife, a napkin; `dish` on the plate or nothing. */
function place(x: number, y: number, z: number, turn: number, dish: boolean, parts: Parts) {
  const put = (g: THREE.BufferGeometry) => rotateY(g, turn).translate(x, y, z);
  parts.porcelain.push(put(loose(turned([[0, 0.12], [2.4, 0.12], [2.7, 0.3], [4.1, 0.62], [4.1, 0.5], [2.4, 0], [0, 0]], 40, 20))));
  parts.gold.push(put(rotateX(new THREE.TorusGeometry(4.08, 0.09, 6, 48), Math.PI / 2).translate(0, 0.6, 0).toNonIndexed()));
  // the fork on the left, four tines on a shoulder, the knife on the right, its blade drawn out to a point; both 20 cm long
  const handle = (dx: number) => put(new THREE.CylinderGeometry(0.1, 0.19, 2.3, 10).applyMatrix4(LYING).scale(1, 0.5, 1).translate(dx, 0.12, 1.1).toNonIndexed());
  parts.gold.push(handle(-5.2), handle(5.2), put(box(0.44, 0.07, 0.5, -5.2, 0.12, -0.25)));
  for (let tine = 0; tine < 4; tine++) parts.gold.push(put(box(0.055, 0.06, 0.95, -5.2 + (tine - 1.5) * 0.13, 0.12, -0.95)));
  const blade = new THREE.Shape().moveTo(-0.12, 0).lineTo(0.12, 0).lineTo(0.2, 0.3).quadraticCurveTo(0.26, 1.5, -0.12, 2).lineTo(-0.12, 0);
  parts.gold.push(put(loose(new THREE.ExtrudeGeometry(blade, { depth: 0.04, bevelEnabled: false, curveSegments: 8 })).applyMatrix4(LYING).translate(5.2, 0.12, -0.05)));
  // the napkin folded in three, no fold quite on the one below it
  for (const [k, [w, d, skew]] of ([[2.7, 4.2, 0], [2.6, 4, 0.05], [2.5, 2.1, -0.04]] as const).entries()) parts.linen.push(put(rotateY(pad(w, 0.2, d, 0.09), skew).translate(-7.6, 0.12 + k * 0.19, 0.3)));
  // the one dish they can just about pay for: three bites of something, a leaf and a dot of sauce, in the middle of a great deal of plate
  if (dish) for (const [dx, dz, size] of [[-0.6, 0.2, 0.52], [0.4, -0.3, 0.44], [0.25, 0.65, 0.4]] as const) parts.food.push(put(new THREE.DodecahedronGeometry(size, 1).scale(1, 0.6, 1).translate(dx, 0.4, dz).toNonIndexed()));
}

const STILL = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const VIOLIN_LIGHT = new HologramLight('#d8954a', 0.2);

/** The violin of light over the pedestal, some 1.1 m high, and the bow across its strings. */
function holoViolin(): { violin: THREE.Group; bow: THREE.Object3D } {
  const violin = new THREE.Group();
  // half its outline from the foot up: the lower bout, the waist cut in, the upper bout
  const half = [[0, -8], [2.6, -7.7], [4, -6], [4, -4.2], [3, -2.7], [2.3, -1.4], [2.5, -0.3], [3.2, 0.7], [3.3, 2], [2.5, 3.2], [0.7, 3.6]] as const;
  const body = new THREE.Shape([...half.map(([x, y]) => new THREE.Vector2(x, y)), ...half.slice(1).reverse().map(([x, y]) => new THREE.Vector2(-x, y))]);
  const parts = [
    new THREE.ExtrudeGeometry(body, { depth: 1.3, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2 }).translate(0, 0, -0.65),
    box(0.9, 9, 0.7, 0, 7, 0.6),
    rotateZ(new THREE.CylinderGeometry(0.8, 0.8, 1.1, 18), Math.PI / 2).translate(0, 12, 0.3),
    box(2.2, 1.1, 0.3, 0, -2.2, 1.4),
    ...[-0.45, -0.15, 0.15, 0.45].map((x) => tube(new THREE.Vector3(x, -6, 1.2), new THREE.Vector3(x * 0.6, 11.4, 1.2), 0.06, 4)),
    ...[-1, 1].flatMap((s) => [10.4, 11.2].map((y) => tube(new THREE.Vector3(0, y, 0.4), new THREE.Vector3(s * 1.7, y, 0.4), 0.16, 6))),
  ];
  for (const part of parts) violin.add(new THREE.Mesh(part, undefined));
  const bow = new THREE.Group();
  bow.add(new THREE.Mesh(tube(new THREE.Vector3(-8.5, -0.8, 2.6), new THREE.Vector3(8.5, -0.8, 2.6), 0.14, 6)), new THREE.Mesh(tube(new THREE.Vector3(-8.2, -0.8, 1.7), new THREE.Vector3(8.2, -0.8, 1.7), 0.07, 5)), new THREE.Mesh(box(0.8, 0.5, 1, 7.6, -0.8, 2.1)));
  violin.add(bow);
  VIOLIN_LIGHT.dress(violin, () => false);
  return { violin, bow };
}

let built: THREE.Group | null = null;
/** What is brought to the table for two once the two have ordered. */
const SERVED: ReadonlySet<Kind> = new Set<Kind>(['food', 'poured', 'bottle', 'label']);
/** The table for two with its dishes and its wine on it, or laid and waiting. */
export function serve(on: boolean) {
  for (const part of restaurant().children) if (SERVED.has(part.name as Kind)) part.visible = on;
}

/** The room, built the first time. */
export function restaurant(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const r = new Randomizer(SEED);
  const parts: Parts = { gold: [], ivory: [], linen: [], porcelain: [], crystal: [], wine: [], poured: [], wax: [], flame: [], velvet: [], food: [], bottle: [], label: [] };
  const arc = (from: number, to: number, radius: number, high: number, y: number, segments: number) => {
    // three.js's cylinder starts at +z and runs to +x: angles here run from +x to +z
    const band = new THREE.CylinderGeometry(radius, radius, high, segments, 1, true, Math.PI / 2 - to, to - from).translate(0, y + high / 2, 0);
    const uv = band.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (to - from) * radius) / 40, (uv.getY(i) * high) / 40);
    return band.toNonIndexed();
  };
  const [glassFrom, glassTo] = [Math.PI - GLASS, Math.PI + GLASS];

  // the floor: a deep wool carpet with a ring of gold thread, marble along the wall
  root.add(new THREE.Mesh(boxUv(rotateX(new THREE.CircleGeometry(RADIUS - 14, 96), -Math.PI / 2).toNonIndexed(), 90), new THREE.MeshStandardMaterial({ map: runnerTexture(), roughness: 0.95, metalness: 0 })));
  parts.ivory.push(boxUv(rotateX(new THREE.RingGeometry(RADIUS - 14, RADIUS, 96), -Math.PI / 2).toNonIndexed(), IVORY_TILE));
  parts.gold.push(rotateX(new THREE.TorusGeometry(RADIUS - 14, 0.35, 6, 128), Math.PI / 2).toNonIndexed());

  // the wall's dark half: panels of wine-red silk in gold mouldings over a marble skirting, a lamp on every other
  root.add(new THREE.Mesh(arc(glassTo - Math.PI * 2, glassFrom, RADIUS, HEIGHT, 0, 96), new THREE.MeshStandardMaterial({ map: wool(SEED, 0x4a1019, 0.1).map, color: 0x5c1622, roughness: 0.75, metalness: 0, side: THREE.BackSide })));
  const panels = 11;
  const dark = glassFrom - (glassTo - Math.PI * 2);
  for (let k = 0; k < panels; k++) {
    const [from, to] = [0.08, 0.92].map((s) => glassTo - Math.PI * 2 + (dark * (k + s)) / panels);
    const middle = (from + to) / 2;
    const at = (a: number, y: number) => on(a, RADIUS - 0.8, y);
    for (const [low, high] of [[5, 20], [24, 62]] as const) {
      const steps = 8;
      const ring = [...Array.from({ length: steps + 1 }, (_, i) => at(from + ((to - from) * i) / steps, low)), ...Array.from({ length: steps + 1 }, (_, i) => at(to - ((to - from) * i) / steps, high))];
      ring.forEach((p, i) => parts.gold.push(tube(p, ring[(i + 1) % ring.length], 0.42, 8)));
    }
    if (k % 2) {
      const p = on(middle, RADIUS - 3.4, 44);
      parts.gold.push(tube(on(middle, RADIUS - 0.6, 42), p, 0.5, 8), loose(turned([[0, 0], [1.6, 0.2], [2, 1], [0.6, 1.4]], 20, GOLD_TILE).translate(p.x, p.y, p.z)));
      // the bulb in a tulip of fluted glass, a ring of gold round its mouth
      parts.flame.push(new THREE.SphereGeometry(0.8, 16, 12).scale(1, 1.6, 1).translate(p.x, p.y + 2.9, p.z).toNonIndexed());
      parts.crystal.push(loose(turned([[0.7, 1.3], [1.9, 2.4], [2.2, 4], [1.9, 5.6], [2.4, 6.4]], 20, 20).translate(p.x, p.y, p.z)));
      parts.gold.push(rotateX(new THREE.TorusGeometry(2.4, 0.16, 8, 32), Math.PI / 2).translate(p.x, p.y + 6.4, p.z).toNonIndexed());
    }
  }
  parts.ivory.push(arc(glassTo - Math.PI * 2, glassFrom, RADIUS - 0.7, 4, 0, 96));

  // the bottle's glass: tall panes between ribs of gold, a rail before them
  const panes = 9;
  root.add(new THREE.Mesh(arc(glassFrom, glassTo, RADIUS, HEIGHT, 0, panes * 6), paneGlass({ color: 0x5a1a20, opacity: 0.16, reflection: 0.7, side: THREE.DoubleSide })));
  for (let k = 0; k <= panes; k++) {
    const a = glassFrom + ((glassTo - glassFrom) * k) / panes;
    parts.gold.push(tube(on(a, RADIUS - 0.8, 0), on(a, RADIUS - 0.8, HEIGHT), 1.1, 14));
    if (k < panes) {
      const steps = 6;
      for (const y of [17, 0.8]) for (let s = 0; s < steps; s++) parts.gold.push(tube(on(a + ((glassTo - glassFrom) * s) / panes / steps, RADIUS - 1.6, y), on(a + ((glassTo - glassFrom) * (s + 1)) / panes / steps, RADIUS - 1.6, y), 0.5, 8));
    }
  }

  // the ceiling: ivory rings stepping up to a gold rosette, a cornice along the wall
  for (const [k, [inner, outer, y]] of ([[104, RADIUS, HEIGHT], [52, 104, HEIGHT + 5], [0.01, 52, HEIGHT + 10]] as const).entries()) {
    parts.ivory.push(boxUv(rotateX(new THREE.RingGeometry(inner, outer, 96), Math.PI / 2).translate(0, y, 0).toNonIndexed(), IVORY_TILE));
    if (k < 2) {
      const step = new THREE.CylinderGeometry(inner, inner, 5, 96, 1, true).translate(0, y + 2.5, 0).toNonIndexed();
      parts.ivory.push(boxUv(step, IVORY_TILE));
      parts.gold.push(rotateX(new THREE.TorusGeometry(inner, 0.9, 8, 128), Math.PI / 2).translate(0, y, 0).toNonIndexed());
    }
  }
  parts.gold.push(rotateX(new THREE.TorusGeometry(RADIUS - 1.4, 1.6, 8, 128), Math.PI / 2).translate(0, HEIGHT - 1, 0).toNonIndexed());
  // a line of light round each step, in the brand's red
  const line = new THREE.Mesh(joined([[104, HEIGHT + 3.4], [52, HEIGHT + 8.4]].map(([ring, y]) => rotateX(new THREE.TorusGeometry(ring - 0.8, 0.34, 8, 160), Math.PI / 2).translate(0, y, 0).toNonIndexed())), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.26, 0.2).multiplyScalar(0.85), toneMapped: false }));
  line.userData.thin = true;
  root.add(line);
  // the pendants: a small gold shade on a rod over every table
  for (const { x, z, drop } of [{ x: TWO.x + 3, z: TWO.z + 3, drop: 58 }, ...OTHERS.map(({ x, z }) => ({ x, z, drop: 56 }))]) {
    parts.gold.push(tube(new THREE.Vector3(x, drop + 4, z), new THREE.Vector3(x, HEIGHT + 4, z), 0.25, 8), loose(turned([[0.4, 5], [1, 4.6], [4.2, 0.2], [4.4, 0], [4, 0.2], [0.8, 4.2]], 32, GOLD_TILE).translate(x, drop, z)));
    parts.flame.push(new THREE.SphereGeometry(1.2, 14, 10).translate(x, drop + 1.6, z).toNonIndexed());
  }

  // the tables, with their chairs, candles, glasses and plates
  const { gold: frame, linen: pad } = chair();
  const sit = (x: number, z: number, facing: number) => {
    parts.gold.push(...frame.map((part) => loose(rotateY(part.clone(), facing).translate(x, 0, z))));
    parts.velvet.push(...pad.map((part) => loose(rotateY(part.clone(), facing).translate(x, 0, z))));
  };
  const lay = (x: number, z: number, radius: number, turn: number, dish: boolean) => {
    parts.linen.push(...cloth(radius, TWO.top, 13, r).map((part) => part.translate(x, 0, z)));
    for (const half of [0, Math.PI]) {
      const a = turn + half;
      const [dx, dz] = [sin(a), cos(a)];
      // the guest at the table for two has pushed his plate away: his hands lie before it
      const out = radius - (dish && half ? 7.8 : 4.8);
      place(x + dx * out, TWO.top + 0.05, z + dz * out, a, dish, parts);
      // each one's glass by the right hand, ahead of the knife
      glass(x + dx * (radius - 8.6) + dz * 5, TWO.top + 0.05, z + dz * (radius - 8.6) - dx * 5, dish ? 0.55 : r.range(0.1, 0.8), dish, parts);
    }
  };
  lay(TWO.x, TWO.z, TWO.radius, 0, true);
  // beside the line between the two, so neither looks into the flame
  candle(TWO.x - 4.4, TWO.top, TWO.z + 0.2, parts);
  sit(TWO.x, TWO.z - SEAT_OFF - BACK - 1, 0);
  for (const { x, z, turn } of OTHERS) {
    lay(x, z, 14, turn, false);
    candle(x, TWO.top, z, parts);
    for (const half of [0, Math.PI]) sit(x + sin(turn + half) * (COUPLE_OFF + 1), z + cos(turn + half) * (COUPLE_OFF + 1), turn + half + Math.PI);
  }

  // the bottle each of the two brought along, the same one, still corked: opening them costs extra
  for (const [dx, dz, turn] of [[9, 0.6, 2.4], [8.2, 4, 0.5]] as const) {
    const bottle = sealed();
    bottle.position.set(TWO.x + dx, TWO.top, TWO.z + dz);
    setRotation(bottle, 0, turn, 0);
    root.add(bottle);
  }
  // the second cheapest wine, and the card with its prices beside it
  const wineAt = new THREE.Vector3(TWO.x - 7.6, TWO.top, TWO.z - 0.6);
  parts.bottle.push(loose(turned([[0, 0], [1.6, 0], [1.7, 0.3], [1.7, 7.6], [1.4, 8.8], [0.6, 9.8], [0.55, 12.6], [0.68, 12.7], [0.68, 13.2], [0, 13.2]], 32, 20).scale(0.48, 0.48, 0.48).translate(wineAt.x, wineAt.y, wineAt.z)));
  parts.label.push(new THREE.CylinderGeometry(1.74, 1.74, 3.6, 24, 1, true, -0.6, 2.2).translate(0, 4.4, 0).scale(0.48, 0.48, 0.48).translate(wineAt.x, wineAt.y, wineAt.z).toNonIndexed());
  const card = rotateX(new THREE.PlaneGeometry(3.6, 5.1), -0.3).translate(0, 2.5, 0);
  root.add(new THREE.Mesh(rotateY(card, 0.62).translate(TWO.x - 5.6, TWO.top, TWO.z + 3), new THREE.MeshStandardMaterial({ map: menuTexture(), roughness: 0.8, metalness: 0, side: THREE.DoubleSide })));

  // where a violinist would stand: a loudspeaker in a marble pedestal, over it the hologram of a violin that plays itself, a rope round it
  parts.ivory.push(boxUv(turned([[0, 0], [9, 0], [9, 2], [6, 3], [5.4, 4], [5.4, 20], [6.4, 21], [7, 22], [0, 22]], 32, IVORY_TILE).toNonIndexed(), IVORY_TILE).translate(PEDESTAL.x, 0, PEDESTAL.z));
  // the loudspeaker: a gold mesh round the shaft, the projector's ring on its top
  for (let k = 0; k < 24; k++) {
    const [a, b] = [on((k / 24) * Math.PI * 2, 5.7, 6), on(((k + 2) / 24) * Math.PI * 2, 5.7, 18)].map((p) => p.add(new THREE.Vector3(PEDESTAL.x, 0, PEDESTAL.z)));
    parts.gold.push(tube(a, b, 0.12, 5));
  }
  parts.gold.push(rotateX(new THREE.TorusGeometry(4.6, 0.4, 8, 48), Math.PI / 2).translate(PEDESTAL.x, 22.2, PEDESTAL.z).toNonIndexed());
  const { violin, bow } = holoViolin();
  violin.position.set(PEDESTAL.x, 35, PEDESTAL.z);
  root.add(violin);
  for (let k = 0; k < 6; k++) {
    const post = on((k / 6) * Math.PI * 2, 17).add(new THREE.Vector3(PEDESTAL.x, 0, PEDESTAL.z));
    parts.gold.push(loose(turned([[0, 0], [2.4, 0], [2.4, 0.4], [0.5, 1], [0.5, 16], [1.1, 16.8], [0, 18]], 16, GOLD_TILE).translate(post.x, 0, post.z)));
    const next = on(((k + 1) / 6) * Math.PI * 2, 17).add(new THREE.Vector3(PEDESTAL.x, 0, PEDESTAL.z));
    for (let s = 0; s < 8; s++) {
      const sag = (t: number) => post.clone().lerp(next, t).setY(15.4 - 4 * (1 - (2 * t - 1) * (2 * t - 1)));
      parts.velvet.push(tube(sag(s / 8), sag((s + 1) / 8), 0.6, 8));
    }
  }

  const materials: Record<Kind, THREE.Material> = {
    // everything of gold here is slender (rods, rims, cutlery)
    gold: Object.assign(plainGold(), { side: THREE.DoubleSide }),
    ivory: new THREE.MeshStandardMaterial({ ...surfaced(ivoryMarbleSurface(), 0.2), side: THREE.DoubleSide }),
    linen: new THREE.MeshStandardMaterial({ map: linenTexture(), roughness: 0.88, metalness: 0, side: THREE.DoubleSide }),
    porcelain: new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.2, metalness: 0 }),
    crystal: paneGlass({ color: 0xe8e4dc, opacity: 0.2, reflection: 1.4, side: THREE.DoubleSide }),
    wine: new THREE.MeshStandardMaterial({ color: 0x3a0410, roughness: 0.1, metalness: 0 }),
    poured: new THREE.MeshStandardMaterial({ color: 0x3a0410, roughness: 0.1, metalness: 0 }),
    wax: new THREE.MeshStandardMaterial({ color: 0xf0dcb4, roughness: 0.6, metalness: 0, emissive: 0xff8a30, emissiveIntensity: 0.25 }),
    flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.34).multiplyScalar(2.6), toneMapped: false }),
    velvet: upholstery(SEED + 1, 0x5a0f1c),
    food: new THREE.MeshStandardMaterial({ color: 0x8a3a1c, roughness: 0.35, metalness: 0 }),
    bottle: new THREE.MeshStandardMaterial({ color: 0x0c1a10, roughness: 0.12, metalness: 0 }),
    label: new THREE.MeshStandardMaterial({ color: 0xe4d8b8, roughness: 0.85, metalness: 0 }),
  };
  for (const kind of Object.keys(parts) as Kind[]) {
    const mesh = new THREE.Mesh(joined(parts[kind]), materials[kind]);
    mesh.name = kind;
    if (SERVED.has(kind)) mesh.visible = false;
    root.add(mesh);
  }

  let time = 0;
  const show = (dt: number) => {
    time += dt;
    // the bow's strokes, long ones and short ones, the violin leaning into them
    const stroke = STILL ? 0 : sin(time * 1.7) * (0.72 + 0.28 * sin(time * 0.43));
    bow.position.x = stroke * 5.4;
    if (!STILL) setRotation(violin, 0, -0.75 + 0.22 * sin(time * 0.31), 0.32 + 0.05 * stroke);
    VIOLIN_LIGHT.tick(time, STILL, 2, RESTAURANT.y + 35, 22);
  };
  setRotation(violin, 0, -0.75, 0.32);
  show(0);
  root.userData.animate = show;

  hangLamps(root, LAMPS, SPILLS);
  root.userData.surfaces = SURFACES;
  root.position.copy(RESTAURANT);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** A point of the room (in its frame, on its floor) in the world. */
export const inRestaurant = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(RESTAURANT);
