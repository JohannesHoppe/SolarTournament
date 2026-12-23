import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { block, lattice, macroUv, noUv, patchedPlating, type PlatingPaint, PLATING_TILE, withCollider } from './boneyard';
import { boxUv, foilSurface, industrialSurface, shine, solarWing, surfaced, tiledUv, unindexed, WING_FRONT } from '../view/surfaces';
import { CentripetalCurve, mergeVertices, rotateX, rotateY, rotateZ } from '../detthree';
import { cos, sin } from '../detmath';
import { Randomizer } from '../random';
import { POST_HALF } from './callisto';
import { evenRows, quads, sides, skin, type Storey, storeyCorners } from './plates';
import type { Footprint, GroundLamp, Stand } from './footing';
import type { Placement } from './asteroids';
import { litWindows, type Pane } from '../view/windows';

/**
 * The outposts people keep, or kept, on the airless moons, each the shape its work gives it, all
 * within one box (POST_HALF, see world/callisto) they collide as: the Navy's listening post on
 * Callisto, a sloped bunker under a dish that fills the sky; the science station on Europa, its
 * modules on legs over ice nothing may melt into, a drill's derrick at its end; the sun miners'
 * camp on Mercury, mounded domes in the shade of a sail of gold foil. Each in its box's frame, its
 * floor (-y of the box) under the ground.
 */

/** An outpost: its plating (see patchedPlating), its windows, what of it stands on the ground, how high the ground is banked up against that (units; nothing where it stands on feet), and its lamps outside. */
interface Outpost {
  paint: PlatingPaint & { key: string };
  panes: readonly Pane[];
  prints: readonly Footprint[];
  bank?: number;
  floods?: readonly GroundLamp[];
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FLOOR = -POST_HALF.y;
const RED_LAMP = new THREE.Color(1, 0.12, 0.08).multiplyScalar(3);

/** What an outpost at `placement` casts on the ground whose height is `surface`: its walls' shade, its lit windows' pools, the ground banked against it (see world/footing). */
export function outpostStand({ position, orientation }: Placement, surface: (x: number, z: number) => number, { panes, prints, bank, floods = [] }: Outpost): Stand {
  return {
    prints,
    lamps: [...floods, ...panes.filter((pane) => pane.lit).map(({ at, facing }) => ({ at: at.clone().addScaledVector(facing, 20), light: new THREE.Color(9, 7, 4.6) }))],
    x: position.x,
    z: position.z,
    rise: position.y - surface(position.x, position.z),
    turn: orientation,
    bank: bank === undefined ? undefined : { high: bank },
  };
}

/** The steel of an outpost's frames, legs and dishes; what the ground throws back reaches it in the shade as it does the plating. */
const steel = (color: number) => {
  const surface = industrialSurface(5102);
  return new THREE.MeshStandardMaterial({ ...surfaced(surface, 2), color, emissive: color, emissiveMap: surface.map, emissiveIntensity: 0.16 });
};
/** A part ready to join any other: no index, no texture coordinates of its own. */
const loose = (part: THREE.BufferGeometry) => noUv(unindexed(part));
/** Parts in one mesh of steel, or of an outpost's plating. */
const inSteel = (parts: THREE.BufferGeometry[], material: THREE.Material) => new THREE.Mesh(boxUv(mergeGeometries(parts.map(loose)), 400), material);
/** A round part `radius` through its middle and `along` from end to end (units), its plates laid round it, a whole number of tiles; laid from the box's sides (boxUv) they would tear where the sides meet on the curve. */
const wrapped = (part: THREE.BufferGeometry, radius: number, along: number) => unindexed(tiledUv(part, Math.max(1, Math.round((2 * Math.PI * radius) / PLATING_TILE)) * PLATING_TILE, along, PLATING_TILE));
const inRoundPlating = (parts: THREE.BufferGeometry[], { paint }: Outpost, shift: number) => new THREE.Mesh(macroUv(mergeGeometries(parts), shift), patchedPlating(paint.key, paint));
const inPlating = (parts: THREE.BufferGeometry[], { paint }: Outpost, shift: number) => new THREE.Mesh(macroUv(boxUv(mergeGeometries(parts.map(loose)), PLATING_TILE), shift), patchedPlating(paint.key, paint));
const lamps = (parts: THREE.BufferGeometry[], color = RED_LAMP) => new THREE.Mesh(mergeGeometries(parts.map(loose)), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
/** A drum of `radius`, `long`, about y with its foot at `y`. */
const drum = (radius: number, long: number, x: number, y: number, z: number, top = radius, round = 24) => new THREE.CylinderGeometry(top, radius, long, round).translate(x, y + long / 2, z);

/** A round of a paraboloid looking up along y, its middle at the origin, `deep` at its rim. */
const bowl = (radius: number, deep: number, out: number, angle: number) => v(cos(angle) * radius * out, deep * out * out, sin(angle) * radius * out);

/** A great dish looking up along y: panels on ribs, some gone (`lost`, 0..1), the rim's hoop, the feed on its three legs; the panels apart from the steel. */
function dish(r: Randomizer, radius: number, lost: number): { panels: THREE.BufferGeometry; frame: THREE.BufferGeometry[] } {
  const deep = radius * 0.3;
  const ROUND = 24;
  const RINGS = [0.1, 0.4, 0.7, 1];
  const panels: (readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3])[] = [];
  const frame: THREE.BufferGeometry[] = [];
  const tube = (points: THREE.Vector3[], thick: number) => frame.push(new THREE.TubeGeometry(new CentripetalCurve(points), points.length * 2, thick, 5));
  for (let k = 0; k < ROUND; k++) {
    const [a, b] = [(k / ROUND) * Math.PI * 2, ((k + 1) / ROUND) * Math.PI * 2];
    for (let i = 0; i + 1 < RINGS.length; i++) if (r.nextFloat() > lost) panels.push([bowl(radius, deep, RINGS[i], b), bowl(radius, deep, RINGS[i], a), bowl(radius, deep, RINGS[i + 1], a), bowl(radius, deep, RINGS[i + 1], b)]);
    if (k % 2) continue;
    // a rib behind the panels, deeper towards the hub
    tube([0.08, 0.36, 0.68, 1].map((out) => bowl(radius, deep, out, a).setY(deep * out * out - 8 - (1 - out) * radius * 0.16)), 7);
    tube([0.1, 0.55, 1].map((out) => bowl(radius, deep, out, a).setY(deep * out * out - 8)), 5);
  }
  for (const out of [0.4, 0.7, 1]) frame.push(rotateX(new THREE.TorusGeometry(radius * out, out === 1 ? 12 : 6, 5, 48), Math.PI / 2).translate(0, deep * out * out - 6, 0));
  frame.push(new THREE.CylinderGeometry(radius * 0.14, radius * 0.18, radius * 0.24, 16).translate(0, -radius * 0.12, 0));
  const focus = v(0, radius * 0.72, 0);
  for (let k = 0; k < 3; k++) tube([bowl(radius, deep, 0.62, k * 2.094), bowl(radius, deep, 0.31, k * 2.094).lerp(focus, 0.5), focus], 6);
  frame.push(new THREE.CylinderGeometry(26, 40, 70, 10).translate(0, focus.y, 0));
  return { panels: quads(panels), frame };
}

/** The faces of a block through `storeys` with its flat roof, as plain walls; `under` how far it is drawn in under armor (units). */
function mass(storeys: readonly Storey[], under = 0): THREE.BufferGeometry {
  const rings = storeys.map((storey) => storeyCorners(storey, under));
  for (const corner of rings[rings.length - 1]) corner.y -= under;
  const roof = rings[rings.length - 1];
  return quads([...rings.slice(1).flatMap((ring, k) => sides(rings[k], ring)), ...[[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]].map(([a, b, c, d]) => [roof[a], roof[b], roof[c], roof[d]] as const)]);
}

/** The post's bunker (units): walls leaning in from the ground to a flat roof 18 m over it, their corners cut off. */
const BUNKER: readonly Storey[] = [
  { y: FLOOR, wide: 690, fore: -490, aft: 490, nose: 210, heel: 210 },
  { y: FLOOR + 470, wide: 545, fore: -365, aft: 365, nose: 165, heel: 165 },
  { y: FLOOR + 560, wide: 470, fore: -300, aft: 300, nose: 140, heel: 140 },
];
/** How its armor is cut, and how many units its plates' texture repeats after. */
const BUNKER_ARMOR = { short: 200, long: 520, gap: 12, lift: 14, bevel: 9 };
const BUNKER_TILE = 480;
/** The bunker's armor over its walls and roof, a strake of the walls left open for the slit, a plate here and there gone. */
function bunkerArmor(r: Randomizer): THREE.Mesh {
  const rings = BUNKER.map((storey) => storeyCorners(storey));
  const roof = rings[2];
  const plates = [
    ...sides(rings[0], rings[1]).flatMap((face) => skin(r, face, [[0, 0.41], [0.41, 0.82], [0.95, 1]], [], BUNKER_ARMOR, BUNKER_TILE)),
    ...sides(rings[1], rings[2]).flatMap((face) => skin(r, face, evenRows(1), [], BUNKER_ARMOR, BUNKER_TILE)),
    ...[[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]].flatMap(([a, b, c, d]) => skin(r, [roof[a], roof[b], roof[c], roof[d]], evenRows(2), [], BUNKER_ARMOR, BUNKER_TILE)),
  ].filter(() => r.nextFloat() > 0.05);
  const armor = patchedPlating(`${LISTENING_POST.paint.key}-armor`, LISTENING_POST.paint);
  armor.vertexColors = true;
  return new THREE.Mesh(macroUv(mergeGeometries(plates), 0.4, BUNKER_TILE), armor);
}
/** The lamp over its door, still burning on the last cell. */
const DOOR_LAMP = v(-720, FLOOR + 430, 0);
/** The Navy's old listening post on Callisto: old olive, stencilled, patched where it was hit; long dead, nobody has kept it up. */
export const LISTENING_POST: Outpost = { paint: { key: 'navy-post', seed: 5101, tint: 0x8c9480, texts: ['UEN LP-3', 'NAVY', 'NO ENTRY', 'RESTRICTED', 'CALLISTO'], even: 0.75, tone: 0.34, worn: 0.6, light: 2.2 }, panes: [], prints: [[-690, -490, 690, 490]], bank: 90, floods: [{ at: DOOR_LAMP.clone().add(v(-50, 0, 0)), light: new THREE.Color(60, 34, 10) }] };

/**
 * The Navy's listening post: a bunker of sloped walls dug into the ground, a slit under its roof's
 * edge, its blast door in a porch at one end; on its roof the ear it was built for, a dish 46 m
 * across in its yoke on a turntable, panels fallen out of it, still turned up at the sky; a second
 * one collapsed beside it, aerials, vents, cables; one red beacon and the lamp over the door left.
 */
export function listeningPost(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const r = new Randomizer(LISTENING_POST.paint.seed + 7);
  const roof = FLOOR + 560;
  const grey = steel(0x7b7f78);
  const porch = mass([{ y: FLOOR, wide: 150, fore: -170, aft: 170, nose: 40, heel: 40 }, { y: FLOOR + 400, wide: 110, fore: -120, aft: 120, nose: 30, heel: 30 }]).translate(-560, 0, 0);
  group.add(inSteel([mass(BUNKER, 24)], steel(0x2c2e2b)), inPlating([porch, drum(190, 60, 60, roof, 0), drum(60, 130, -330, roof, 150)], LISTENING_POST, 0.4), bunkerArmor(r));
  // the slit all round under the roof's edge, dark glass between posts
  const slit = [1, 1.01].map((out, k): Storey => ({ y: FLOOR + 395 + k * 44, wide: (568 - k * 14) * out, fore: -(385 - k * 12) * out, aft: (385 - k * 12) * out, nose: 172, heel: 172 }));
  group.add(new THREE.Mesh(quads(sides(storeyCorners(slit[0]), storeyCorners(slit[1]))), new THREE.MeshStandardMaterial({ color: 0x07090a, roughness: 0.2, metalness: 0.3 })));
  // the dish in its yoke, tilted 40° off the zenith
  const { panels, frame } = dish(r, 460, 0.13);
  const hub = v(60, roof + 330, 0);
  const tilt = (geometry: THREE.BufferGeometry) => rotateZ(geometry.translate(0, 60, 0), -0.7).translate(hub.x, hub.y, hub.z);
  const metal: THREE.BufferGeometry[] = frame.map(tilt);
  for (const side of [-1, 1]) metal.push(rotateX(block(120, 360, 44, 0, 160, 0), side * 0.16).translate(hub.x, roof + 40, side * 150), rotateX(drum(46, 50, 0, 0, 0), Math.PI / 2).translate(hub.x, hub.y, side * 100 - 25));
  metal.push(block(70, 90, 220, hub.x, hub.y, 0));
  // aerials, vents and hatches on the roof, cables down to the ground, the door
  for (const [x, z, high] of [[-400, -200, 760], [-400, 60, 520]]) metal.push(...lattice(v(14, high / 2, 14), 90).map((part) => part.translate(x, roof + high / 2, z)));
  for (let k = 0; k < 5; k++) metal.push(block(r.range(50, 110), r.range(24, 60), r.range(50, 110), r.range(-300, -170), roof + 20, r.range(-230, 20)));
  for (const z of [-90, 90]) metal.push(rotateZ(block(16, 520, 16, 0, 0, 0), -0.3).translate(560, FLOOR + 300, z));
  metal.push(block(10, 190, 150, -706, FLOOR + 285, 0));
  // the second dish, off its mount and lying against the wall
  const fallen = dish(r, 210, 0.3);
  const lying = (geometry: THREE.BufferGeometry) => rotateY(rotateX(geometry, 0.95), 0.4).translate(330, FLOOR + 330, 410);
  metal.push(...fallen.frame.map(lying));
  group.add(inSteel(metal, grey));
  const skin = steel(0x9a9c90);
  skin.side = THREE.DoubleSide;
  group.add(inSteel([tilt(panels), lying(fallen.panels)], skin));
  group.add(lamps([block(26, 26, 26, -400, roof + 775, -200)]), lamps([block(20, 18, 70, DOOR_LAMP.x, DOOR_LAMP.y, 0)], new THREE.Color(1, 0.6, 0.2).multiplyScalar(2.6)));
  return withCollider(group, half);
}

/** The station's modules (units): where each middle stands along x, half its length, its radius; the deck they stand at, their middles over the floor. */
const MODULES = [{ x: -500, half: 170, radius: 165 }, { x: -60, half: 215, radius: 225 }, { x: 330, half: 130, radius: 150 }] as const;
const DECK = 470;
/** A module's cross-section is an octagon lying on a flat side: how far its flats stand off the middle, over its radius. */
const FLAT = cos(Math.PI / 8);
const stationPanes = MODULES.flatMap(({ x, half, radius }, m) =>
  [-1, 1].flatMap((side) => {
    const count = Math.round(half / 60);
    return Array.from({ length: count }, (_, k): Pane => ({ at: v(x + ((k + 0.5) / count - 0.5) * half * 1.6, FLOOR + DECK + 10, side * (radius * FLAT + 5)), half: [30, m === 1 ? 44 : 26], facing: v(0, 0, side), lit: m === 1 && side > 0 && k === 1 }));
  }),
);
const LEGS = MODULES.flatMap(({ x, half, radius }) => [-1, 1].flatMap((end) => [-1, 1].map((side) => ({ x: x + end * half * 0.62, z: side * (radius + 70), top: side * radius * 0.6 }))));
/** The science station on Europa: an outfit's white, its stencils, worn by the cold; one window lit, its last scientist's. */
export const SCIENCE_STATION: Outpost = { paint: { key: 'europa-station', seed: 6101, tint: 0xd8d6cc, texts: ['EUROPA SCIENCE', 'OCEAN PROBE 4', 'LIFE?', 'KEEP OUT', 'DEEP STATION'], even: 0.85, tone: 0.62, worn: 0.3 }, panes: stationPanes, prints: [...LEGS.map(({ x, z }) => [x, z, 20] as const), [470, -60, 630, 60]] };

/**
 * The science station: three octagonal modules in line, joined by bellows, on jacks with broad
 * feet well over the ice, so their warmth never melts it and they can be jacked up when it moves;
 * the middle one the mess, two decks high with its tall windows; a stair, radiators on the roofs,
 * a mast; and at the end the derrick over the borehole down to the ocean, its pipes racked beside it.
 */
export function scienceStation(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const deck = FLOOR + DECK;
  /** An octagonal tube along x, lying on a flat side. */
  const tube = (x: number, long: number, radius: number, end = radius) => rotateZ(rotateY(new THREE.CylinderGeometry(end, radius, long, 8), Math.PI / 8), Math.PI / 2).translate(x, deck, 0).toNonIndexed();
  const shells: THREE.BufferGeometry[] = [];
  const bands: THREE.BufferGeometry[] = [];
  const bellows: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  for (const { x, half: long, radius } of MODULES) {
    shells.push(tube(x, long * 2 - 80, radius), tube(x - long + 20, 40, radius * 0.86, radius).clone(), tube(x + long - 20, 40, radius, radius * 0.86));
    for (const end of [-1, 1]) bands.push(tube(x + end * long * 0.7, 34, radius + 4));
    // the radiators, standing on edge along the roof
    for (const side of [-1, 1]) metal.push(rotateX(block(long * 1.3, 90, 6, 0, 45, 0), side * 0.35).translate(x, deck + radius * FLAT, side * radius * 0.28));
  }
  for (let i = 0; i + 1 < MODULES.length; i++) {
    const from = MODULES[i].x + MODULES[i].half - 30;
    const to = MODULES[i + 1].x - MODULES[i + 1].half + 30;
    for (let x = from; x < to; x += 14) bellows.push(tube(x, 9, 98), tube(x + 7, 7, 84));
  }
  // the legs: a jack from the module's shoulder down to a broad foot, and a brace
  for (const { x, z, top } of LEGS) {
    metal.push(rotateX(new THREE.CylinderGeometry(24, 24, 260, 10), 0).translate(x, deck - 60, z), new THREE.CylinderGeometry(14, 14, DECK - 90, 8).translate(x, FLOOR + (DECK - 90) / 2 + 60, z));
    metal.push(new THREE.CylinderGeometry(58, 74, 22, 8).translate(x, FLOOR + 118, z), block(46, 40, Math.abs(z - top), x, deck - 40, (z + top) / 2), block(46, 30, Math.abs(z - top), x, deck + 50, (z + top) / 2));
  }
  // the stair up to the middle module, and a mast with its small dish
  for (let k = 0; k < 9; k++) metal.push(block(80, 6, 24, 90, FLOOR + 130 + k * 26, 420 - k * 22));
  for (const x of [48, 132]) metal.push(rotateX(block(6, 330, 10, x, 0, 0), -0.7).translate(0, FLOOR + 240, 330));
  metal.push(...lattice(v(12, 260, 12), 80).map((part) => part.translate(-560, deck + 150 + 260, 0)), rotateZ(new THREE.SphereGeometry(90, 20, 6, 0, Math.PI * 2, 0, 0.8), 2.3).translate(-500, deck + 620, 0));
  // the derrick over the borehole, tapering, its crown and block, the string hanging in it, the pipes racked beside it
  const [foot, top] = [FLOOR + 60, half.y - 60];
  const [wide, narrow, x0] = [120, 34, 550];
  const corner = (u: number, w: number, t: number) => v(x0 + u * (wide + (narrow - wide) * t), foot + (top - foot) * t, w * (wide + (narrow - wide) * t));
  const beam = (a: THREE.Vector3, b: THREE.Vector3, thick: number) => metal.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, thick, 4));
  const BAYS = 9;
  for (const [u, w, u2, w2] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
    beam(corner(u, w, 0), corner(u, w, 1), 11);
    for (let k = 0; k < BAYS; k++) {
      beam(corner(u, w, k / BAYS), corner(u2, w2, k / BAYS), 6);
      beam(corner(u, w, k / BAYS), corner(u2, w2, (k + 1) / BAYS), 5);
    }
  }
  metal.push(block(110, 40, 110, x0, top, 0), drum(9, top - foot, x0, foot, 0, 9, 6), block(60, 90, 40, x0, top - 420, 0), drum(80, 60, x0, FLOOR + 90, 0), block(260, 14, 260, x0, FLOOR + 170, 0));
  for (let k = 0; k < 9; k++) metal.push(rotateX(drum(9, 760, 0, 0, 0, 9, 6), 0.13).translate(x0 - 70 + k * 18, FLOOR + 100, -210));
  group.add(inPlating(shells, SCIENCE_STATION, 0.4), inPlating(bands, { ...SCIENCE_STATION, paint: { ...SCIENCE_STATION.paint, key: 'europa-station-band', tint: 0x3f6fae } }, 0.2));
  group.add(new THREE.Mesh(mergeGeometries(bellows.map(loose)), new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.9 })));
  group.add(inSteel(metal, steel(0x858b90)), litWindows(stationPanes, 1.6), lamps([block(26, 26, 26, x0, top + 34, 0), block(16, 16, 16, -560, deck + 680, 0)]));
  return withCollider(group, half);
}

/** The camp's domes (units): middle x and z, radius; the drum between the first two. */
const DOMES = [[-330, -190, 290], [250, -230, 240], [560, 60, 120]] as const;
const CAMP_LEVEL = FLOOR + 200;
/** The domes' portholes, each looking out of the shade; nearly all lit: a shift sleeps, a shift eats. */
const campPanes = DOMES.flatMap(([x, z, radius], d) =>
  [-2, -1, 0, 1, 2].slice(d === 2 ? 1 : 0, d === 2 ? 4 : 5).map((k): Pane => {
    const facing = v(sin(k * 0.62), 0, -cos(k * 0.62));
    const out = Math.sqrt(1 - 0.36);
    return { at: v(x, CAMP_LEVEL + radius * 0.6, z).addScaledVector(facing, radius * out + 6), half: [30, 24], facing, lit: k !== 1 || d === 1 };
  }),
);
/** The sun sail: how many bays between its masts, the arc they stand on (its radius and half its angle), the sail's foot and head at a mast over the camp's level, and how deep a bay's edges sag and its cloth billows (units). */
const SAIL = { bays: 4, radius: 1500, arc: 0.43, foot: 90, head: 1000, sag: 70, billow: 95 };
const SAIL_BACK = 480 - SAIL.radius;
/** A mast's bearing from the arc's middle. */
const mastAngle = (k: number) => (k / SAIL.bays - 0.5) * 2 * SAIL.arc;
/** The floodlights on the three masts in the middle, down into the sail's shade. */
const CAMP_FLOODS = [1, 2, 3].map((k) => v(sin(mastAngle(k)) * (SAIL.radius - 60), CAMP_LEVEL + 640, SAIL_BACK + cos(mastAngle(k)) * (SAIL.radius - 60)));
/** The sun miners' camp on Mercury: their paint bleached by a sun seven times as strong as at Earth. */
export const MINERS_CAMP: Outpost = { paint: { key: 'sun-miners', seed: 20101, tint: 0xd8cbb0, texts: ['CALORIS SUN MINERS', 'SHIFT 4', 'SHADE ONLY', 'MIND THE GLARE', 'NOON IS DEATH'], even: 0.8, tone: 0.45, worn: 0.45, light: 1.8 }, panes: campPanes, prints: DOMES, bank: 130, floods: CAMP_FLOODS.map((at) => ({ at: at.clone().add(v(0, 0, -330)), light: new THREE.Color(70, 59, 40) })) };

/**
 * One bay of the sun sail between mast `k` and the next: foil sheets sewn side by side, hung from
 * the masts' heads and held at their feet, its upper and lower edge sagging between them, its
 * cloth blown towards the sun by nothing but its own tension; its sheets from `from` to `to` (0..1).
 */
function sailBay(k: number, from: number, to: number): THREE.BufferGeometry {
  const sheet = new THREE.PlaneGeometry(1, 1, 16, 14).toNonIndexed();
  const position = sheet.attributes.position;
  const uv = sheet.attributes.uv;
  const long = (2 * SAIL.arc * SAIL.radius) / SAIL.bays;
  for (let i = 0; i < position.count; i++) {
    const across = from + (to - from) * (position.getX(i) + 0.5);
    const up = position.getY(i) + 0.5;
    const bow = 4 * across * (1 - across);
    const angle = mastAngle(k + across);
    const out = SAIL.radius + SAIL.billow * bow * (0.35 + 2.6 * up * (1 - up));
    // the edges sag towards the sail's middle, which is pulled taut
    position.setXYZ(i, sin(angle) * out, CAMP_LEVEL + SAIL.foot + SAIL.sag * bow + up * (SAIL.head - SAIL.foot - 2 * SAIL.sag * bow), SAIL_BACK + cos(angle) * out);
    uv.setXY(i, ((k + across) * long) / SAIL_TILE, (up * SAIL.head) / SAIL_TILE);
  }
  const smooth = mergeVertices(sheet.deleteAttribute('normal'));
  smooth.computeVertexNormals();
  return smooth.toNonIndexed();
}

/** How large a repeat of the foil's crinkles is on the sail (units, 13 m). */
const SAIL_TILE = 260;

/** A steel rope from `a` to `b` (units), `thick` through. */
function rope(a: THREE.Vector3, b: THREE.Vector3, thick = 3): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, thick, 5);
}

/**
 * The sun miners' camp, the sun in front of it (+z, see world/mercury): a sail of gold foil 60 m
 * wide and 45 m high strung between five lattice masts, stayed by ropes to anchors on both
 * sides, sewn of sheets, one mended in silver and one torn off; in its shade three domes in the
 * plain's dust heaped up against them, joined by a tube, an airlock, tanks, two solar panels
 * out for mending, a mast that sees over the sail.
 */
export function minersCamp(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const metal: THREE.BufferGeometry[] = [];
  const foil: Record<'gold' | 'silver', THREE.BufferGeometry[]> = { gold: [], silver: [] };
  for (let k = 0; k <= SAIL.bays; k++) {
    const angle = mastAngle(k);
    const on = (out: number, y: number) => v(sin(angle) * out, y, SAIL_BACK + cos(angle) * out);
    const tall = CAMP_LEVEL + SAIL.head + 50 - FLOOR;
    // the lattice mast behind the sail, a yard at its head and one at its foot, the ropes the sail hangs on
    const foot = on(SAIL.radius - 45, FLOOR + tall / 2);
    metal.push(...lattice(v(30, tall / 2, 30), 130).map((part) => rotateY(part, angle).translate(foot.x, foot.y, foot.z)));
    for (const y of [SAIL.foot, SAIL.head]) metal.push(rotateY(block(18, 18, 74, 0, 0, 0), angle).translate(on(SAIL.radius - 20, 0).x, CAMP_LEVEL + y, on(SAIL.radius - 20, 0).z));
    // its stays: two back into the shade, one out to the sun, each to an anchor block in the ground
    const head = on(SAIL.radius - 45, CAMP_LEVEL + SAIL.head + 30);
    for (const [out, aside] of [[SAIL.radius - 330, -60], [SAIL.radius - 330, 60]] as const) {
      const anchor = on(out, FLOOR + 190).add(v(cos(angle) * aside, 0, -sin(angle) * aside));
      metal.push(rope(head, anchor), rotateY(block(44, 60, 44, 0, 0, 0), angle).translate(anchor.x, FLOOR + 170, anchor.z));
    }
    if (k === SAIL.bays) continue;
    // four sheets to a bay: a silver one for a mended one, a gap where one tore off
    for (let sheet = 0; sheet < 4; sheet++) {
      const seam = k * 4 + sheet;
      if (seam === 13) continue;
      foil[seam === 5 || seam === 6 ? 'silver' : 'gold'].push(sailBay(k, sheet / 4 + 0.004, (sheet + 1) / 4 - 0.004));
    }
    // the edges' ropes, along the sag of the head and the foot
    for (const up of [0, 1]) {
      const points = Array.from({ length: 9 }, (_, n) => {
        const across = n / 8;
        const bow = 4 * across * (1 - across);
        const out = SAIL.radius + SAIL.billow * bow * 0.35;
        const bearing = mastAngle(k + across);
        return v(sin(bearing) * out, CAMP_LEVEL + (up ? SAIL.head - SAIL.sag * bow : SAIL.foot + SAIL.sag * bow), SAIL_BACK + cos(bearing) * out);
      });
      metal.push(new THREE.TubeGeometry(new CentripetalCurve(points), 16, 5, 6));
    }
  }
  const shells: THREE.BufferGeometry[] = [];
  const cups: THREE.BufferGeometry[] = [];
  for (const [x, z, size] of DOMES) {
    shells.push(wrapped(new THREE.SphereGeometry(size, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), size, Math.PI * size).translate(x, CAMP_LEVEL, z), wrapped(drum(size, 200, x, FLOOR, z, size, 32), size, 200));
    cups.push(drum(size * 0.2, 40, x, CAMP_LEVEL + size - 10, z));
    for (let k = 0; k < 8; k++) metal.push(rotateY(new THREE.TorusGeometry(size + 4, 7, 5, 16, Math.PI / 2), (k / 8) * Math.PI * 2).translate(x, CAMP_LEVEL, z));
  }
  // the tube between the domes, the airlock on the small one, tanks beside them
  shells.push(rotateZ(wrapped(new THREE.CylinderGeometry(80, 80, 240, 14), 80, 240), Math.PI / 2).translate(-30, CAMP_LEVEL + 70, -205), rotateX(wrapped(new THREE.CylinderGeometry(76, 76, 220, 14), 76, 220), Math.PI / 2).translate(560, CAMP_LEVEL + 66, -70));
  for (let k = 0; k < 3; k++) shells.push(rotateX(wrapped(new THREE.CapsuleGeometry(56, 190, 6, 14), 56, 190 + Math.PI * 56), Math.PI / 2).translate(-600 - (k % 2) * 6, CAMP_LEVEL + 60 + (k === 2 ? 98 : 0), 190 + (k === 2 ? 60 : k * 120)));
  // two solar panels out for mending, leant on a trestle, their cells to the eye
  const panels: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const at = (part: THREE.BufferGeometry) => part.translate(30 + side * 125, CAMP_LEVEL - 10, 170);
    const face = rotateY(new THREE.PlaneGeometry(210, 150), Math.PI);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.7, WING_FRONT[0] + (WING_FRONT[1] - WING_FRONT[0]) * uv.getY(i));
    panels.push(at(rotateX(face.translate(0, 80, -5), 0.45)));
    metal.push(at(rotateX(block(222, 162, 8, 0, 80, 0), 0.45)), ...[-80, 80].map((x) => at(rotateX(block(10, 150, 10, x, 70, 60), -0.35))));
  }
  metal.push(block(110, 130, 8, 560, CAMP_LEVEL + 70, -184), ...lattice(v(16, 620, 16), 110).map((part) => part.translate(40, CAMP_LEVEL + 620, -330)));
  // the sun behind it glows faintly through the foil's pinholes and creases, so the shade's side is never black
  const cloth = (tone: 'gold' | 'silver', glow: number) => {
    const { map, normalMap } = foilSurface(tone);
    return new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.42, metalness: 0.7, envMap: shine(), envMapIntensity: 0.8, emissive: glow, emissiveMap: map, emissiveIntensity: 0.22, side: THREE.DoubleSide });
  };
  const cells = solarWing();
  const sail = (parts: THREE.BufferGeometry[], material: THREE.Material) => new THREE.Mesh(mergeGeometries(parts), material);
  group.add(inRoundPlating(shells, MINERS_CAMP, 0.4), inPlating(cups, MINERS_CAMP, 0.4), inSteel(metal, steel(0x8d8778)), sail(foil.gold, cloth('gold', 0xe8c898)), sail(foil.silver, cloth('silver', 0xb8b0a0)), sail(panels, new THREE.MeshStandardMaterial({ map: cells.map, roughnessMap: cells.orm, metalnessMap: cells.orm, roughness: 1, metalness: 1, envMap: shine(), envMapIntensity: 1, emissive: 0xffffff, emissiveMap: cells.map, emissiveIntensity: 0.25 })));
  group.add(litWindows(campPanes, 1.6), lamps([block(26, 26, 26, 40, CAMP_LEVEL + 1255, -330)]));
  group.add(lamps(CAMP_FLOODS.map((at) => block(60, 26, 20, at.x, at.y, at.z)), new THREE.Color(1, 0.86, 0.6).multiplyScalar(2.6)));
  return withCollider(group, half);
}
