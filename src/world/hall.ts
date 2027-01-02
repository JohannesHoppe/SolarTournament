import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxUv, GOLD_TILE, IVORY_TILE, ivoryMarbleSurface, marbleSurface, plainGold, polishedGold, shine, surfaced, tiledUv } from '../view/surfaces';
import { pixelTexture } from '../view/textures';
import { atan2, cos, hypot, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { DOME_RADIUS, surfaceHeight } from './moon';
import { domeGlass, HALL_FLOOR_LIFT as FLOOR, HALL_ROUND as HALL_RADIUS, HALL_SIDES as BAYS, HALL_TOP as CEILING, HALL_WALL as WALL } from './ballroom';
import type { Surface } from '../view/contact';
import { coat } from './clinic';
import { candleFlame } from './fittings';
import { hangLamps, type Lamp } from './lamps';

/**
 * The Ballroom's hall under its dome (docs/campaign/STORY.md, chapter 19), the scene in person
 * where the President meets the Host (see campaign/scenes): beautiful and new as only what he owns
 * is, a neoclassical rotunda in ivory marble and gold. Its wall a polygon of BAYS sides, a tall
 * arched window in every bay between fluted Corinthian columns of ivory marble with gilded
 * capitals and bases, a gilded entablature over them, a coffered ceiling, each coffer framed in
 * gold with a gilded rosette, a gilded medallion in its middle; crystal chandeliers on gold arms
 * with their candles lit, tall gold torchères before the windows, round tables in white linen with
 * gold chairs, porcelain and lilac flowers, waiting for a banquet; a floor of ivory and honey
 * marble inlaid with gold, out through the windows to the dome's foot; the President's round dais
 * of three steps in the middle, a red carpet up to it, his flags behind it; the dome's
 * gold-tinted glass over all of it, the Moon and Earth through the windows. Built in its own frame
 * (the floor's middle at the origin, y up, the dais's back towards -z) and set at the dome's
 * middle in the world, its floor over the Moon's ground under the dome.
 */

/** The plain at the dome's middle (units), where the dome's glass stands. */
const PLAIN = surfaceHeight(0, 0);
/** The marble's tile (units, 6 m: four slabs of 1.5 m a side). */
const MARBLE_TILE = 120;
/** The dais's three steps: their radii (units, 8, 6.5 and 5 m), each 0.25 m high. */
const STEPS = [160, 130, 100];
const STEP_HEIGHT = 5;
/** The sides a step's round and its gold rim are drawn with: the clone stands 1.5 m from the lowest, 16 m across, where each side is a quarter of a meter and its corners do not show. */
const DAIS_ROUND = 192;
/** The dais's top over the floor (units). */
export const DAIS_TOP = STEPS.length * STEP_HEIGHT;
/** The carpet: from the dais's foot this far towards +z (units, 25 m), this wide (units, 3 m). */
const CARPET_LENGTH = 500;
const CARPET_WIDTH = 60;
/** The carpet's top over the floor (units, 3 cm): where whoever stands on it stands. */
export const CARPET_TOP = 0.6;

/** The wall's inner face at a bay's middle (units). */
const APOTHEM = HALL_RADIUS * cos(Math.PI / BAYS);
/** A bay's window: an arch 9 m wide, its sill 2 m over the floor, springing at 10.5 m, its crown 15 m up (units). */
const WINDOW_HALF = 90;
const SILL = 40;
const SPRING = 210;
/**
 * The columns, one at each of the wall's corners: 2 m thick (units), 17 m high from their base
 * (0.8 m) over a fluted shaft (FLUTES flutes, tapering by a tenth) to the capital (2 m), stouter
 * than the Corinthian order's ten diameters, so they hold their own in a hall 100 m across.
 */
const COLUMN_RADIUS = 20;
const COLUMN_AT = HALL_RADIUS - 34;
const BASE = 16;
const SHAFT = 284;
const CAPITAL = 40;
const COLUMN_TOP = BASE + SHAFT + CAPITAL;
const FLUTES = 24;
/** The entablature over the columns: architrave, frieze and cornice (units, 1.2, 1.4 and 0.9 m), up to the ceiling; their inner faces (units). */
const ARCHITRAVE = 24;
const FRIEZE = 28;
const ENTABLATURE_IN = 936;
const FRIEZE_IN = 942;
const CORNICE_IN = 912;
/** The coffered ceiling: BEAMS beams out from the medallion (units, 8 m), rings of beams at RINGS, each beam 1.2 m wide and 1.5 m deep. */
const BEAMS = 16;
const RINGS = [340, 520, 700, 880];
const MEDALLION = 160;
const BEAM_WIDTH = 24;
const BEAM_DEPTH = 30;
/** The chandeliers: the great one over the dais, its foot 11.25 m up, so its crown and chain hang clear of the ceiling, and CHANDELIERS more round it (units, 30 m out), smaller, their feet 14 m up. */
const GREAT_FOOT = 225;
const CHANDELIERS = 8;
const CHANDELIER_RING = 600;
const CHANDELIER_FOOT = 280;
/**
 * The Ballroom's light (see world/lamps), bright and festive, every chandelier lit: the great
 * one throws its light on the dais and the carpet before it, the President's and Quill's shadows
 * on the marble; the two ring chandeliers over the carpet's sides light the guests and the
 * parade, pools on the floor falling off at their rims, theirs the next shadows. Two more
 * light the hall's sides, the others only glow: every light hung costs each pixel of a hall seen whole, and the picture of
 * the hall in its ivory and gold (view/mirror) throws their glow back. Each light hangs
 * under its chandelier's lowest crystals (they would shade it). Its map spans much of the hall, a
 * texel near a person's arm across: the shadow's edge spread over few texels, or a person's shadow
 * would blur away to nothing.
 */
function hallLamps(): Lamp[] {
  const ring = (k: number, rank?: number, aim?: readonly [number, number]): Lamp => {
    const a = ((k + 0.5) / CHANDELIERS) * Math.PI * 2;
    const [x, z] = [sin(a) * CHANDELIER_RING, cos(a) * CHANDELIER_RING];
    return { at: [x, CHANDELIER_FOOT - 12, z], aim: [aim?.[0] ?? x, 0, aim?.[1] ?? z], color: 0xffd6a0, level: 2.2, angle: 0.8, penumbra: 0.7, reach: 900, rank, soft: 2 };
  };
  return [
    { at: [0, GREAT_FOOT - 16, 0], aim: [0, 0, 120], color: 0xffe2b0, level: 2.4, angle: 0.9, penumbra: 0.7, reach: 1400, rank: 0, soft: 2 },
    // the two nearest the carpet, over the guests on either side of it
    ring(CHANDELIERS - 1, 1, [-175, 200]),
    ring(0, 2, [185, 240]),
    // and one on either side farther round, on the walls, the tables and the dancers
    ring(2),
    ring(CHANDELIERS - 3),
  ];
}
/** What stands on the floor and the carpet sits on them, round the dais and the carpet where the people are (see view/contact; in the hall's frame, over its floor). */
const HALL_SURFACES: readonly Surface[] = [
  { y: 0, rect: [-420, -60, 420, 520] },
  { y: CARPET_TOP, rect: [-CARPET_WIDTH / 2, STEPS[0] - 20, CARPET_WIDTH / 2, STEPS[0] - 20 + CARPET_LENGTH] },
  { y: DAIS_TOP, rect: [-STEPS.at(-1)!, -STEPS.at(-1)!, STEPS.at(-1)!, STEPS.at(-1)!] },
];
/** The torchères: one before every window (units, 45 m out), 10 m high to their lamps. */
const TORCHERE_AT = 900;
const TORCHERE_HEIGHT = 200;
/** The banquet's tables in rings round the dais (units, 21.5 and 32.5 m out), none on the carpet's way; each 1.8 m across and 0.75 m high, with its chairs. */
const TABLE_RINGS = [
  { radius: 430, count: 10 },
  { radius: 650, count: 16 },
];
const TABLE_RADIUS = 36;
export const TABLE_HEIGHT = 15;
export const SEATS = 8;
/** Where table `k` of a ring stands (units, on the floor). */
export const tableAt = (ring: number, k: number) => {
  const { radius, count } = TABLE_RINGS[ring];
  const a = ((k + 0.5) / count) * Math.PI * 2;
  return new THREE.Vector3(sin(a) * radius, 0, cos(a) * radius);
};
/** How far out from a table's middle its plates stand (units). */
export const PLATES_AT = TABLE_RADIUS - 8;
/** The carpet's way kept clear of tables (units, 7 m to either side of it). */
const AISLE = 140;
/** The flags behind the dais (units, 7.5 m to either side of it, 6 m behind its middle), on poles 13 m high. */
export const FLAG_SIDE = 150;
export const FLAG_BACK = -120;
const POLE = 260;

/**
 * The string quartet by the dais, on its left as the clone looks up at it (units, in the hall's
 * frame): each player's chair and music stand, the chairs in an arc open towards the carpet's foot,
 * from the first violin to the cello; `facing` (rad about y, 0 towards +z) where each player looks;
 * `seat`, its cushion's top over the floor, as high as the player sits (tools/people's figures
 * seated, their boots on the floor: 0.6 to 0.76 m).
 */
export const QUARTET: readonly { at: THREE.Vector3; facing: number; seat: number }[] = (() => {
  const middle = new THREE.Vector3(-270, 0, 10);
  const audience = atan2(0 - middle.x, 300 - middle.z);
  const seats = [12.6, 12, 12.6, 15.2];
  return [-0.95, -0.32, 0.32, 0.95].map((spread, k) => {
    const angle = audience + Math.PI + spread;
    const at = new THREE.Vector3(middle.x + sin(angle) * 55, 0, middle.z + cos(angle) * 55);
    return { at, facing: atan2(middle.x + sin(audience) * 60 - at.x, middle.z + cos(audience) * 60 - at.z), seat: seats[k] };
  });
})();

/** Where the clone stands (units, in the hall's frame): on the carpet 1.5 m before the dais's lowest step; its eyes' height (units, 1.7 m). */
export const HALL_EYE_AT = new THREE.Vector3(0, 0, 190);
export const HALL_EYE = 34;
/** Where the people stand (units, in the hall's frame): the President on the dais's top step, at its front, Quill a step below him on the lowest, to his left. */
export const HALL_SPOTS = { dais: new THREE.Vector3(0, DAIS_TOP, 80), foot: new THREE.Vector3(60, STEP_HEIGHT, 132) } as const;

/** A shape built in the xy plane laid on the floor, facing up (a quarter turn about x, no trigonometry). */
const FLAT = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

/** The parts of the hall, gathered by what they are made of and merged into one mesh each. */
interface Parts {
  ivory: THREE.BufferGeometry[];
  /** The coffers' ground. */
  night: THREE.BufferGeometry[];
  gold: THREE.BufferGeometry[];
  rods: THREE.BufferGeometry[];
  crystal: THREE.BufferGeometry[];
  glow: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  linen: THREE.BufferGeometry[];
  porcelain: THREE.BufferGeometry[];
  flowers: THREE.BufferGeometry[];
}

/** A geometry as the merge takes it: unindexed. */
export const loose = (geometry: THREE.BufferGeometry) => (geometry.index ? geometry.toNonIndexed() : geometry);
/** A geometry turned about y by `angle` and moved to `at` (no trigonometry of three.js's). */
const placed = (geometry: THREE.BufferGeometry, angle: number, x: number, y: number, z: number) => loose(rotateY(geometry, angle).translate(x, y, z));

/** A round part of the gold (three.js's cylinder of these radii and height), its engraving at its true size (see polishedGold). */
const goldCylinder = (top: number, bottom: number, height: number, segments: number, open = false) => tiledUv(new THREE.CylinderGeometry(top, bottom, height, segments, 1, open), Math.PI * (top + bottom), height, GOLD_TILE);
/** A ring of the gold (three.js's torus of this radius and tube), its engraving along the ring and round the tube. */
const goldRing = (radius: number, tube: number, tubular: number, arc = Math.PI * 2) => tiledUv(new THREE.TorusGeometry(radius, tube, 6, tubular, arc), arc * radius, 2 * Math.PI * tube, GOLD_TILE);
/** A ring of the gold lying flat at height `y`. */
const flatRing = (radius: number, tube: number, y: number, sides = Math.max(24, Math.round(radius / 8))) => goldRing(radius, tube, sides).applyMatrix4(FLAT).translate(0, y, 0);
/** A round part turned on the lathe from a profile of (radius, height) pairs (units), its surface at its true size. */
export const turned = (profile: readonly (readonly [number, number])[], segments: number, tile: number) => {
  const outline = profile.map(([r, y]) => new THREE.Vector2(r, y));
  let length = 0;
  for (let k = 1; k < outline.length; k++) length += outline[k].distanceTo(outline[k - 1]);
  const widest = Math.max(...profile.map(([r]) => r));
  return tiledUv(new THREE.LatheGeometry(outline, segments), 2 * Math.PI * widest, length, tile);
};
/** A band of the ivory round the hall (an open cylinder, seen from inside). */
const ivoryBand = (radius: number, height: number, y: number) => tiledUv(new THREE.CylinderGeometry(radius, radius, height, 96, 1, true), 2 * Math.PI * radius, height, IVORY_TILE).translate(0, y + height / 2, 0);
/** A flat ring of the ivory between two radii at height `y` (a soffit, a step's top). */
const ivoryAnnulus = (inner: number, outer: number, y: number) => boxUv(new THREE.RingGeometry(inner, outer, 96).applyMatrix4(FLAT).translate(0, y, 0), IVORY_TILE);

/** The carpet's weave: deep red with a gold border along both edges, a fine nap. */
function carpetTexture(): THREE.Texture {
  const texture = pixelTexture(128, (x, y, rgb) => {
    const edge = Math.min(x, 127 - x);
    const nap = ((x * 7 + y * 13) % 5) / 40;
    const border = edge >= 6 && edge < 12;
    rgb[0] = border ? 0.85 : 0.42 + nap;
    rgb[1] = border ? 0.62 : 0.03 + nap / 3;
    rgb[2] = border ? 0.22 : 0.05 + nap / 3;
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** White damask linen (the tablecloths, the chairs' cushions): a fine weave with a pattern of leaves woven into it, a shade brighter. */
export function linenTexture(): THREE.Texture {
  const texture = pixelTexture(128, (x, y, rgb) => {
    const weave = ((x + y) % 2) * 0.03 + ((x * 3) % 4 === 0 ? 0.02 : 0);
    const u = (x % 32) - 16;
    const v = (y % 32) - 16;
    const leaf = Math.abs(u * v) < 40 && Math.abs(u) + Math.abs(v) < 20 ? 0.04 : 0;
    const tone = 0.76 + weave + leaf;
    rgb[0] = tone;
    rgb[1] = tone * 0.985;
    rgb[2] = tone * 0.955;
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/**
 * The President's flag: a field of deep navy, the sun in gold in its middle with its rays, a ring
 * of the regime's stars round it, a border of gold.
 */
function flagTexture(): THREE.Texture {
  return pixelTexture(256, (x, y, rgb) => {
    const dx = x - 128;
    const dy = y - 128;
    const r = hypot(dx, dy);
    const a = atan2(dy, dx);
    const border = Math.min(x, y, 255 - x, 255 - y) < 10;
    const sun = r < 34;
    const ray = r >= 38 && r < 62 && cos(a * 16) > 0.6;
    // thirteen stars, each a small five-pointed star on the ring
    const star = Math.round((a / (Math.PI * 2)) * 13);
    const at = (star / 13) * Math.PI * 2;
    const sx = x - (128 + cos(at) * 88);
    const sy = y - (128 + sin(at) * 88);
    const sr = hypot(sx, sy);
    const starred = sr < 9 * (0.55 + 0.45 * cos(5 * atan2(sy, sx) + Math.PI / 2));
    const golden = border || sun || ray || starred;
    rgb[0] = golden ? 0.88 : 0.07;
    rgb[1] = golden ? 0.66 : 0.1;
    rgb[2] = golden ? 0.25 : 0.27;
  });
}

/** A column's shaft: ivory, its FLUTES flutes cut into it, tapering by a tenth towards its top. */
function shaft(): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(COLUMN_RADIUS * 0.9, COLUMN_RADIUS, SHAFT, FLUTES * 6, 6, true);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const flute = 1 - 0.07 * Math.max(0, cos(atan2(x, z) * FLUTES));
    position.setXYZ(i, x * flute, position.getY(i), z * flute);
  }
  geometry.computeVertexNormals();
  return tiledUv(geometry, 2 * Math.PI * COLUMN_RADIUS, SHAFT, IVORY_TILE);
}

/**
 * An acanthus leaf of a capital at `angle` round the column: rising from `y0` for `height`,
 * `width` wide at its foot, leaning out from `radius` and curling over at its tip, a groove
 * down its middle.
 */
function acanthus(angle: number, y0: number, height: number, width: number, radius: number): THREE.BufferGeometry {
  const leaf = new THREE.PlaneGeometry(width, height, 4, 8);
  const position = leaf.attributes.position;
  const sa = sin(angle);
  const ca = cos(angle);
  for (let i = 0; i < position.count; i++) {
    const t = position.getY(i) / height + 0.5;
    const across = position.getX(i) * (1 - 0.5 * t * t);
    const groove = 0.6 * Math.max(0, 1 - Math.abs(across) / (width * 0.12));
    const out = radius + 0.45 * height * t * t - groove;
    const up = y0 + height * t - 0.25 * height * Math.max(0, t - 0.75);
    position.setXYZ(i, ca * across + sa * out, up, -sa * across + ca * out);
  }
  leaf.computeVertexNormals();
  return tiledUv(leaf, width, height, GOLD_TILE);
}

/** A volute: a gold scroll curling down and in from a capital's corner (in the plane of `out` and up). */
class Volute extends THREE.Curve<THREE.Vector3> {
  constructor(
    private readonly at: THREE.Vector3,
    private readonly out: THREE.Vector3,
    private readonly size: number,
  ) {
    super();
  }

  override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const turn = t * Math.PI * 2.2;
    const r = this.size * (1 - 0.75 * t);
    return target.copy(this.at).addScaledVector(this.out, sin(turn) * r).setY(this.at.y + cos(turn) * r - this.size);
  }
}

/** A Corinthian column at a corner of the wall (`angle` round the hall): its base, fluted shaft and gilded capital. */
function column(angle: number, parts: Parts) {
  const x = sin(angle) * COLUMN_AT;
  const z = cos(angle) * COLUMN_AT;
  const r = COLUMN_RADIUS;
  // the Attic base: plinth, torus, scotia, torus, a ring of gold round its upper torus
  parts.ivory.push(placed(turned([[0, 0], [r * 1.45, 0], [r * 1.45, 5], [r * 1.38, 6], [r * 1.4, 7.5], [r * 1.35, 9], [r * 1.16, 10], [r * 1.12, 11.5], [r * 1.2, 12.5], [r * 1.24, 13.8], [r * 1.18, 15], [r * 1.02, 15.5], [r, BASE]], 32, IVORY_TILE), angle, x, 0, z));
  parts.gold.push(loose(flatRing(r * 1.23, 1.2, 13.8).translate(x, 0, z)));
  parts.ivory.push(loose(shaft().translate(x, BASE + SHAFT / 2, z)));
  // the capital: the astragal, the bell, two rows of eight acanthus leaves, a volute at each corner, the abacus
  const foot = BASE + SHAFT;
  parts.gold.push(loose(flatRing(r * 0.92, 1.5, foot).translate(x, 0, z)));
  parts.gold.push(placed(turned([[r * 0.88, 0], [r * 0.9, 10], [r * 0.98, 20], [r * 1.12, 30], [r * 1.18, 33]], 24, GOLD_TILE), angle, x, foot, z));
  for (let k = 0; k < 8; k++) {
    parts.gold.push(loose(acanthus(angle + (k / 8) * Math.PI * 2, foot + 2, 16, r * 0.8, r * 0.9).translate(x, 0, z)));
    parts.gold.push(loose(acanthus(angle + ((k + 0.5) / 8) * Math.PI * 2, foot + 10, 18, r * 0.8, r * 0.95).translate(x, 0, z)));
  }
  for (let k = 0; k < 4; k++) {
    const corner = angle + ((k + 0.5) / 4) * Math.PI * 2;
    const out = new THREE.Vector3(sin(corner), 0, cos(corner));
    const at = new THREE.Vector3(x, foot + CAPITAL - 4, z).addScaledVector(out, r * 1.1);
    parts.gold.push(loose(tiledUv(new THREE.TubeGeometry(new Volute(at, out, 6), 20, 1.3, 5), 30, 8, GOLD_TILE)));
  }
  // the abacus in marble under a gilded fillet: its underside, seen from the floor, mirrors nothing but the dark
  parts.ivory.push(placed(boxUv(new THREE.BoxGeometry(r * 2.7, 5, r * 2.7), IVORY_TILE), angle, x, COLUMN_TOP - 3.5, z));
  parts.gold.push(placed(boxUv(new THREE.BoxGeometry(r * 2.76, 1, r * 2.76), GOLD_TILE), angle, x, COLUMN_TOP - 0.5, z));
}

/** A bay of the wall at `angle` round the hall: the wall with its arched window, the glass and its bars, the gold round the arch. */
function bay(angle: number, parts: Parts) {
  const half = HALL_RADIUS * sin(Math.PI / BAYS) + 8;
  const arch = <P extends THREE.Path>(path: P): P => {
    path.moveTo(-WINDOW_HALF, SILL);
    path.lineTo(WINDOW_HALF, SILL);
    path.lineTo(WINDOW_HALF, SPRING);
    path.absarc(0, SPRING, WINDOW_HALF, 0, Math.PI, false);
    path.lineTo(-WINDOW_HALF, SILL);
    return path;
  };
  const wall = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(half, CEILING), new THREE.Vector2(-half, CEILING)]);
  wall.holes.push(arch(new THREE.Path()));
  const at = APOTHEM + WALL / 2;
  const put = (geometry: THREE.BufferGeometry) => placed(geometry, angle, sin(angle) * at, 0, cos(angle) * at);
  parts.ivory.push(put(boxUv(new THREE.ExtrudeGeometry(wall, { depth: WALL, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -WALL / 2), IVORY_TILE)));
  parts.glass.push(put(new THREE.ShapeGeometry(arch(new THREE.Shape()), 24)));
  // the window's bars: three uprights, two transoms, and the fan of the arch's head
  const bars: THREE.BufferGeometry[] = [];
  for (const u of [-WINDOW_HALF / 2, 0, WINDOW_HALF / 2]) {
    const top = SPRING + Math.sqrt(WINDOW_HALF * WINDOW_HALF - u * u);
    bars.push(new THREE.BoxGeometry(3, top - SILL, 4).translate(u, (top + SILL) / 2, 0));
  }
  for (const v of [SILL + 60, SILL + 120, SPRING]) bars.push(new THREE.BoxGeometry(WINDOW_HALF * 2, 3, 4).translate(0, v, 0));
  for (let k = 1; k < 6; k++) bars.push(rotateZ(new THREE.BoxGeometry(WINDOW_HALF, 3, 4).translate(WINDOW_HALF / 2, 0, 0), (k / 6) * Math.PI).translate(0, SPRING, 0));
  for (const b of bars) parts.ivory.push(put(boxUv(b, IVORY_TILE)));
  // the sill, the gold archivolt round the arch and down its sides, the keystone
  parts.ivory.push(put(boxUv(new THREE.BoxGeometry(WINDOW_HALF * 2 + 24, 4, 16).translate(0, SILL - 2, -6), IVORY_TILE)));
  parts.gold.push(put(goldRing(WINDOW_HALF + 4, 2.5, 32, Math.PI).translate(0, SPRING, -WALL / 2)));
  for (const side of [-1, 1]) parts.gold.push(put(boxUv(new THREE.BoxGeometry(5, SPRING - SILL, 5).translate(side * (WINDOW_HALF + 4), (SPRING + SILL) / 2, -WALL / 2), GOLD_TILE)));
  parts.gold.push(put(boxUv(new THREE.BoxGeometry(14, 24, 8).translate(0, SPRING + WINDOW_HALF + 10, -WALL / 2 - 2), GOLD_TILE)));
}

/** The entablature round the hall over the columns: architrave with its gold fasciae, frieze with its gold band, cornice on its dentils. */
function entablature(parts: Parts) {
  const frieze = COLUMN_TOP + ARCHITRAVE;
  const cornice = frieze + FRIEZE;
  parts.ivory.push(loose(ivoryBand(ENTABLATURE_IN, ARCHITRAVE, COLUMN_TOP)), loose(ivoryAnnulus(ENTABLATURE_IN, HALL_RADIUS + 10, COLUMN_TOP)));
  for (const y of [COLUMN_TOP + 8, COLUMN_TOP + 16, frieze - 1]) parts.gold.push(loose(goldCylinder(ENTABLATURE_IN - 1, ENTABLATURE_IN - 1, 2, 96, true).translate(0, y, 0)));
  parts.ivory.push(loose(ivoryBand(FRIEZE_IN, FRIEZE, frieze)), loose(ivoryAnnulus(ENTABLATURE_IN, FRIEZE_IN, frieze)));
  parts.gold.push(loose(goldCylinder(FRIEZE_IN - 1, FRIEZE_IN - 1, 10, 96, true).translate(0, frieze + FRIEZE / 2, 0)));
  parts.ivory.push(loose(ivoryBand(CORNICE_IN, CEILING - cornice, cornice)), loose(ivoryAnnulus(CORNICE_IN, FRIEZE_IN, cornice)));
  parts.gold.push(loose(flatRing(CORNICE_IN, 2, cornice)), loose(flatRing(CORNICE_IN, 2, CEILING - 2)));
  // the dentils under the cornice, 0.3 m wide, 0.7 m apart
  const dentils = Math.round((2 * Math.PI * (CORNICE_IN + 4)) / 14);
  for (let k = 0; k < dentils; k++) {
    const a = (k / dentils) * Math.PI * 2;
    parts.ivory.push(placed(boxUv(new THREE.BoxGeometry(6, 8, 10), IVORY_TILE), a, sin(a) * (CORNICE_IN + 6), cornice + 5, cos(a) * (CORNICE_IN + 6)));
  }
}

/** The coffered ceiling: the coffers' ground in the regime's night blue, so the gold stands out and the light stays below, the beams out from the medallion and round it, gold along every beam's edges, a gilded rosette in every coffer, the medallion. */
function ceiling(parts: Parts) {
  parts.night.push(loose(boxUv(new THREE.CircleGeometry(HALL_RADIUS + 20, 96).applyMatrix4(FLAT).translate(0, CEILING, 0), IVORY_TILE)));
  const under = CEILING - BEAM_DEPTH;
  const length = CORNICE_IN - MEDALLION;
  for (let k = 0; k < BEAMS; k++) {
    const a = (k / BEAMS) * Math.PI * 2;
    const middle = MEDALLION + length / 2;
    parts.ivory.push(placed(boxUv(new THREE.BoxGeometry(BEAM_WIDTH, BEAM_DEPTH, length), IVORY_TILE), a, sin(a) * middle, CEILING - BEAM_DEPTH / 2, cos(a) * middle));
    for (const side of [-1, 1]) parts.gold.push(placed(boxUv(new THREE.BoxGeometry(2.5, 2.5, length).translate((side * BEAM_WIDTH) / 2, 0, 0), GOLD_TILE), a, sin(a) * middle, under, cos(a) * middle));
  }
  for (const ring of RINGS) {
    parts.ivory.push(loose(ivoryBand(ring - BEAM_WIDTH / 2, BEAM_DEPTH, under)), loose(ivoryBand(ring + BEAM_WIDTH / 2, BEAM_DEPTH, under)), loose(ivoryAnnulus(ring - BEAM_WIDTH / 2, ring + BEAM_WIDTH / 2, under)));
    parts.gold.push(loose(flatRing(ring - BEAM_WIDTH / 2, 1.3, under)), loose(flatRing(ring + BEAM_WIDTH / 2, 1.3, under)));
  }
  // a rosette in the middle of every coffer, on the plaster: sixteen petals round a boss
  const rosette = mergeGeometries([loose(petals(24, 16, CEILING - 0.5)), loose(turned([[0, 0], [6, 0], [5, -2], [2, -4], [0, -4.5]], 12, GOLD_TILE).translate(0, CEILING - 0.5, 0))]);
  const bounds = [MEDALLION, ...RINGS];
  for (let ring = 0; ring + 1 < bounds.length; ring++) {
    const radius = (bounds[ring] + bounds[ring + 1]) / 2;
    for (let k = 0; k < BEAMS; k++) {
      const a = ((k + 0.5) / BEAMS) * Math.PI * 2;
      parts.gold.push(rosette.clone().translate(sin(a) * radius, 0, cos(a) * radius));
    }
  }
  // the medallion: rings of gold moulding stepping down shallowly to the great chandelier's rose, a wreath of petals round it
  parts.gold.push(loose(turned([[MEDALLION, 0], [MEDALLION - 6, -3], [130, -4], [126, -7], [100, -8], [96, -11], [60, -12], [40, -15], [16, -16], [0, -17]], 64, GOLD_TILE).translate(0, CEILING, 0)));
  parts.gold.push(loose(petals(MEDALLION * 0.78, 32, CEILING - 8.5)));
}

/** A flat flower of gold facing down at height `y`: a disc of `count` rounded petals, `radius` across to their tips. */
function petals(radius: number, count: number, y: number): THREE.BufferGeometry {
  const flower = new THREE.CircleGeometry(radius, count * 6);
  const position = flower.attributes.position;
  for (let i = 1; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getY(i);
    const petal = 0.72 + 0.28 * Math.abs(cos(atan2(z, x) * (count / 2)));
    position.setXY(i, x * petal, z * petal);
  }
  return boxUv(flower.applyMatrix4(FLAT).translate(0, y, 0), GOLD_TILE);
}

/**
 * A crystal chandelier hanging from the ceiling at (x, z), its lowest point at `foot`, `scale`
 * times the ring chandeliers' size: its chain, a gold body of urns, three tiers of curved gold arms
 * (12, 10 and 8) each ending in a cup with a lit candle and a crystal drop under it, festoons of
 * crystals hung from tip to tip, a long crystal under it all.
 */
function chandelier(x: number, z: number, foot: number, scale: number, parts: Parts) {
  const s = scale;
  const top = foot + 110 * s;
  parts.gold.push(loose(goldCylinder(1.5 * s, 1.5 * s, CEILING - top, 6).translate(x, (CEILING + top) / 2, z)));
  parts.gold.push(loose(turned([[0, 0], [4, 2], [7, 10], [5, 20], [9, 34], [12, 48], [6, 60], [4, 72], [8, 86], [5, 100], [2, 110]], 16, GOLD_TILE).scale(s, s, s).translate(x, foot, z)));
  parts.crystal.push(loose(new THREE.OctahedronGeometry(3 * s).scale(1, 3, 1).translate(x, foot - 6 * s, z)));
  const tiers = [
    { y: 18, radius: 95, arms: 12 },
    { y: 48, radius: 70, arms: 10 },
    { y: 78, radius: 42, arms: 8 },
  ];
  for (const tier of tiers) {
    const y = foot + tier.y * s;
    const radius = tier.radius * s;
    parts.gold.push(loose(flatRing(radius * 0.55, 1.3 * s, y + 4 * s).translate(x, 0, z)));
    const tips: THREE.Vector3[] = [];
    for (let k = 0; k < tier.arms; k++) {
      const a = (k / tier.arms) * Math.PI * 2;
      const out = new THREE.Vector3(sin(a), 0, cos(a));
      const from = new THREE.Vector3(x, y + 8 * s, z);
      const bend = from.clone().addScaledVector(out, radius * 0.55).setY(y - 14 * s);
      const tip = from.clone().addScaledVector(out, radius).setY(y + 6 * s);
      parts.gold.push(loose(tiledUv(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, bend, tip), 10, 2 * s, 6), radius, 9 * s, GOLD_TILE)));
      parts.gold.push(loose(turned([[0, 0], [3, 0], [5, 3], [4, 5]], 10, GOLD_TILE).scale(s, s, s).translate(tip.x, tip.y, tip.z)));
      parts.ivory.push(loose(tiledUv(new THREE.CylinderGeometry(1.5 * s, 1.5 * s, 10 * s, 8), 10 * s, 10 * s, IVORY_TILE).translate(tip.x, tip.y + 8 * s, tip.z)));
      parts.glow.push(candleFlame(5.4 * s, tip.x, tip.y + 12.3 * s, tip.z));
      parts.crystal.push(loose(new THREE.OctahedronGeometry(1.6 * s).scale(1, 3, 1).translate(tip.x, tip.y - 7 * s, tip.z)));
      tips.push(tip);
    }
    // two festoons of crystals from tip to tip, the lower sagging deeper; strands of crystals hanging from the tier's ring
    tips.forEach((tip, k) => {
      const next = tips[(k + 1) % tips.length];
      for (const sag of [12, 24]) {
        for (let d = 1; d < 9; d++) {
          const t = d / 9;
          const drop = tip.clone().lerp(next, t);
          drop.y -= sag * s * 4 * t * (1 - t);
          parts.crystal.push(loose(new THREE.OctahedronGeometry(1.2 * s).translate(drop.x, drop.y, drop.z)));
        }
      }
    });
    for (let k = 0; k < tier.arms * 2; k++) {
      const a = ((k + 0.25) / (tier.arms * 2)) * Math.PI * 2;
      const hang = radius * 0.55;
      for (let d = 0; d < 6; d++) parts.crystal.push(loose(new THREE.OctahedronGeometry((d === 5 ? 1.8 : 1.1) * s).scale(1, d === 5 ? 2.6 : 1.4, 1).translate(x + sin(a) * hang, y + 2 * s - d * 4 * s, z + cos(a) * hang)));
    }
  }
}

/** A gold torchère before a window at `angle` round the hall: a stand turned on the lathe on three feet, five lamps under frosted globes on its arms. */
function torchere(angle: number, parts: Parts) {
  const x = sin(angle) * TORCHERE_AT;
  const z = cos(angle) * TORCHERE_AT;
  parts.gold.push(placed(turned([[0, 0], [22, 0], [20, 4], [10, 8], [8, 20], [12, 34], [5, 46], [4, 120], [7, 130], [4, 140], [4, 180], [9, 190], [6, TORCHERE_HEIGHT]], 20, GOLD_TILE), angle, x, 0, z));
  for (let k = 0; k < 3; k++) {
    const a = angle + (k / 3) * Math.PI * 2;
    parts.gold.push(placed(boxUv(new THREE.BoxGeometry(5, 4, 22).translate(0, 2, 22), GOLD_TILE), a, x, 0, z));
  }
  const lamps = [new THREE.Vector3(x, TORCHERE_HEIGHT + 30, z)];
  for (let k = 0; k < 4; k++) {
    const a = angle + ((k + 0.5) / 4) * Math.PI * 2;
    const out = new THREE.Vector3(sin(a), 0, cos(a));
    const from = new THREE.Vector3(x, TORCHERE_HEIGHT - 4, z);
    const tip = from.clone().addScaledVector(out, 28).setY(TORCHERE_HEIGHT + 14);
    parts.gold.push(loose(tiledUv(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, from.clone().addScaledVector(out, 22).setY(TORCHERE_HEIGHT - 12), tip), 8, 1.6, 5), 30, 10, GOLD_TILE)));
    lamps.push(tip.setY(tip.y + 10));
  }
  for (const lamp of lamps) {
    parts.gold.push(loose(turned([[0, 0], [5, 0], [6, 3], [4, 6]], 10, GOLD_TILE).translate(lamp.x, lamp.y - 12, lamp.z)));
    parts.glow.push(loose(new THREE.SphereGeometry(7, 14, 10).translate(lamp.x, lamp.y, lamp.z)));
  }
}

/** A Chiavari chair, gold, its cushion in the linen (its seat `seat` units over the floor, the cushion on it): built facing +z, standing at its middle on the floor. */
export function chair(seat = 9): { gold: THREE.BufferGeometry[]; linen: THREE.BufferGeometry[] } {
  const rod = (radius: number, length: number) => tiledUv(new THREE.CylinderGeometry(radius, radius, length, 6, 1, true), 2 * Math.PI * radius, length, GOLD_TILE);
  const gold: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-4.2, 4.2], [4.2, 4.2]] as const) gold.push(rod(0.55, seat).translate(x, seat / 2, z));
  for (const x of [-4.2, 4.2]) gold.push(rod(0.55, seat + 18).translate(x, (seat + 18) / 2, -4.2));
  for (const y of [seat + 6, seat + 11, seat + 17.5]) gold.push(rod(0.45, 8.4).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1))).translate(0, y, -4.2));
  for (const [x, z, along] of [[0, 4.2, 'x'], [0, -4.2, 'x'], [-4.2, 0, 'z'], [4.2, 0, 'z']] as const) {
    const turn = along === 'x' ? new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)) : new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0));
    gold.push(rod(0.5, 8.4).applyMatrix4(turn).translate(x, seat - 0.5, z), rod(0.35, 8.4).applyMatrix4(turn).translate(x, 2.5, z));
  }
  const linen = [boxUv(new THREE.BoxGeometry(8.6, 1.4, 8.6), 20).translate(0, seat + 0.7, 0)];
  return { gold, linen };
}

/** How many petals a blossom has in its outer and its inner whorl; how far out and how high their tips stand (units), the inner ones steeper. */
const WHORLS = [{ petals: 7, out: 1.9, up: 0.5, wide: 0.75 }, { petals: 5, out: 1.1, up: 1.3, wide: 0.6 }] as const;

/** The `f`-th blossom of a table: two whorls of cupped petals, each two halves folded along its middle, leaning its own way out of the heap. */
function blossomAt(f: number): THREE.BufferGeometry {
  const at: number[] = [];
  for (const [w, { petals, out, up, wide }] of WHORLS.entries()) {
    for (let k = 0; k < petals; k++) {
      const a = ((k + w * 0.5) / petals) * Math.PI * 2 + f;
      const [s, c] = [sin(a), cos(a)];
      const tip = [s * out, up, c * out];
      const sides = [-1, 1].map((side) => [s * out * 0.6 + c * wide * side, up * 0.75, c * out * 0.6 - s * wide * side]);
      const keel = [s * out * 0.6, up * 0.35, c * out * 0.6];
      at.push(0, 0, 0, ...sides[0], ...keel, 0, 0, 0, ...keel, ...sides[1], ...keel, ...sides[0], ...tip, ...keel, ...tip, ...sides[1]);
    }
  }
  const blossom = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  blossom.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2));
  blossom.computeVertexNormals();
  return rotateY(rotateX(blossom, 0.5), f * 2.4);
}

/** A tablecloth: smooth over the top, falling to the floor in folds that open towards its hem. */
function tablecloth(): THREE.BufferGeometry[] {
  const falls = tiledUv(new THREE.CylinderGeometry(TABLE_RADIUS, TABLE_RADIUS + 3, TABLE_HEIGHT, 120, 5, true), 2 * Math.PI * TABLE_RADIUS, TABLE_HEIGHT, 20).translate(0, TABLE_HEIGHT / 2, 0);
  const at = falls.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [px, py, pz] = [at.getX(i), at.getY(i), at.getZ(i)];
    const angle = atan2(px, pz);
    const out = 1 + ((1 - py / TABLE_HEIGHT) * (1.5 * sin(angle * 20) + 0.6 * sin(angle * 11 + 1))) / TABLE_RADIUS;
    at.setXYZ(i, px * out, py, pz * out);
  }
  falls.computeVertexNormals();
  return [falls, boxUv(new THREE.CircleGeometry(TABLE_RADIUS, 72).applyMatrix4(FLAT), 20).translate(0, TABLE_HEIGHT, 0)];
}

/** How high the flames burn on a table's candlestick (units), on candles a hand long. */
export const TABLE_FLAME = TABLE_HEIGHT + 21.2;

/**
 * The banquet's tables in their rings, none on the carpet's way: each round in white damask to the
 * floor, its places set (a porcelain plate with a gold rim), lilac flowers round a gold
 * candlestick in its middle, its candles lit, SEATS chairs round it.
 */
function banquet(parts: Parts) {
  const { gold: chairGold, linen: chairLinen } = chair();
  for (const [ring, { count }] of TABLE_RINGS.entries()) {
    for (let k = 0; k < count; k++) {
      const a = ((k + 0.5) / count) * Math.PI * 2;
      const { x, z } = tableAt(ring, k);
      if (z > 0 && Math.abs(x) < AISLE) continue;
      parts.linen.push(...tablecloth().map((part) => loose(part.translate(x, 0, z))));
      parts.gold.push(loose(turned([[0, 0], [5, 0], [3, 2], [1.5, 6], [1.5, 14], [3, 16]], 10, GOLD_TILE).translate(x, TABLE_HEIGHT, z)));
      for (let c = 0; c < 3; c++) {
        const ca = a + (c / 3) * Math.PI * 2;
        parts.ivory.push(loose(tiledUv(new THREE.CylinderGeometry(0.5, 0.55, 5, 12), 4, 5, IVORY_TILE).translate(x + sin(ca) * 2, TABLE_HEIGHT + 18, z + cos(ca) * 2)));
        parts.glow.push(candleFlame(2.4, x + sin(ca) * 2, TABLE_FLAME, z + cos(ca) * 2));
      }
      // the flowers: blossoms heaped round the candlestick's foot, lilac and white
      for (let f = 0; f < 26; f++) {
        const fa = (f / 26) * Math.PI * 2 * 3.1;
        const fr = 3 + ((f * 7) % 6);
        const white = f % 5 === 0;
        const blossom = blossomAt(f);
        // deep in the cup, pale towards the petals' tips
        const petal = blossom.attributes.position;
        const tone = new Float32Array(petal.count * 3).map((_, i) => {
          const k = (i / 3) | 0;
          const out = 0.35 + 0.65 * Math.min(1, hypot(petal.getX(k), petal.getY(k), petal.getZ(k)) / 1.9);
          return out * (white ? 0.95 : [0.66, 0.5, 0.8][i % 3]);
        });
        blossom.translate(x + sin(fa) * fr, TABLE_HEIGHT + 2 + ((f * 5) % 4), z + cos(fa) * fr);
        blossom.setAttribute('color', new THREE.BufferAttribute(tone, 3));
        parts.flowers.push(loose(blossom));
      }
      for (let s = 0; s < SEATS; s++) {
        const sa = ((s + 0.5) / SEATS) * Math.PI * 2;
        const px = x + sin(sa) * PLATES_AT;
        const pz = z + cos(sa) * PLATES_AT;
        parts.porcelain.push(loose(turned([[0, 0], [3.2, 0], [5, 0.9], [5, 1], [3.5, 0.75], [3, 0.6], [0, 0.6]], 32, 20).translate(px, TABLE_HEIGHT, pz)));
        parts.gold.push(loose(flatRing(4.95, 0.12, TABLE_HEIGHT + 1, 48).translate(px, 0, pz)), loose(flatRing(3.4, 0.06, TABLE_HEIGHT + 0.74, 40).translate(px, 0, pz)));
        // the chair faces the table (its +z towards the middle)
        const cx = x + sin(sa) * (TABLE_RADIUS + 9);
        const cz = z + cos(sa) * (TABLE_RADIUS + 9);
        for (const part of chairGold) parts.rods.push(placed(part.clone(), sa + Math.PI, cx, 0, cz));
        for (const part of chairLinen) parts.linen.push(placed(part.clone(), sa + Math.PI, cx, 0, cz));
      }
    }
  }
}

/** The quartet's chairs, each with a music stand before it in gold: a pole on three feet and a tilted desk. */
function quartet(parts: Parts) {
  for (const { at, facing, seat } of QUARTET) {
    const { gold: chairGold, linen: chairLinen } = chair(seat - 1.4);
    for (const part of chairGold) parts.rods.push(placed(part.clone(), facing, at.x, 0, at.z));
    for (const part of chairLinen) parts.linen.push(placed(part.clone(), facing, at.x, 0, at.z));
    const sx = at.x + sin(facing) * 22;
    const sz = at.z + cos(facing) * 22;
    parts.gold.push(placed(goldCylinder(0.5, 0.5, 22, 6).translate(0, 11, 0), facing, sx, 0, sz));
    for (let k = 0; k < 3; k++) parts.gold.push(placed(rotateZ(goldCylinder(0.35, 0.35, 6, 5), Math.PI / 2.6).translate(2.4, 1, 0), facing + (k * Math.PI * 2) / 3, sx, 0, sz));
    parts.gold.push(placed(rotateX(tiledUv(new THREE.BoxGeometry(10, 7, 0.4), 10, 7, GOLD_TILE), -0.5).translate(0, 24, 0), facing, sx, 0, sz));
  }
}

/** The President's dais: three round steps of marble, each with a rim of gold; the carpet up to it; his flags behind it on gold poles. */
function dais(parts: Parts, marble: THREE.BufferGeometry[]) {
  STEPS.forEach((radius, k) => {
    marble.push(loose(boxUv(new THREE.CircleGeometry(radius, DAIS_ROUND).applyMatrix4(FLAT).translate(0, STEP_HEIGHT * (k + 1), 0), MARBLE_TILE)));
    // the riser is one course of ivory: the floor's inlay would run down it as bars
    parts.ivory.push(loose(boxUv(new THREE.CylinderGeometry(radius, radius, STEP_HEIGHT, DAIS_ROUND, 1, true).translate(0, STEP_HEIGHT * (k + 0.5), 0), IVORY_TILE)));
    parts.gold.push(loose(flatRing(radius, 0.8, STEP_HEIGHT * (k + 1), DAIS_ROUND)));
  });
  for (const side of [-1, 1]) {
    const x = side * FLAG_SIDE;
    parts.gold.push(loose(goldCylinder(1.6, 1.6, POLE, 8).translate(x, POLE / 2, FLAG_BACK)));
    parts.gold.push(loose(turned([[0, 0], [12, 0], [10, 3], [4, 6], [3, 10]], 16, GOLD_TILE).translate(x, 0, FLAG_BACK)));
    parts.gold.push(loose(turned([[0, 0], [3, 0], [4, 4], [3, 10], [0, 20]], 8, GOLD_TILE).translate(x, POLE, FLAG_BACK)));
  }
}

/** A flag hanging from its pole's top on the `side` towards the dais's middle, its cloth in folds, a gold fringe along its foot. */
function flag(side: number): THREE.BufferGeometry {
  const width = 70;
  const height = 110;
  const cloth = new THREE.PlaneGeometry(width, height, 16, 2);
  const position = cloth.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) + width / 2;
    position.setXYZ(i, side * -(u + 2), position.getY(i), 4 * sin(u * 0.32));
  }
  cloth.computeVertexNormals();
  return cloth.translate(side * FLAG_SIDE, POLE - 8 - height / 2, FLAG_BACK);
}

/** The hall, built once. */
let built: THREE.Group | null = null;

/** What of the hall is drawn in sectors round its middle, so that behind the clone's back none of it is: its gold, its marble and its crystals, nine in ten of its faces. */
const IN_SECTORS: ReadonlySet<keyof Parts> = new Set<keyof Parts>(['gold', 'ivory', 'crystal']);
const SECTORS = 8;
/** A part wider than this (units, 25 m: a cornice, the ceiling) goes round the hall and belongs to no sector. */
const ROUND_THE_HALL = 500;

/** `parts` by the sector round the hall's middle each stands in, and last those that go all round it. */
function sectors(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry[][] {
  const by = Array.from({ length: SECTORS + 1 }, (): THREE.BufferGeometry[] => []);
  const middle = new THREE.Vector3();
  const size = new THREE.Vector3();
  for (const part of parts) {
    part.computeBoundingBox();
    part.boundingBox!.getCenter(middle);
    part.boundingBox!.getSize(size);
    const sector = Math.floor((atan2(middle.x, middle.z) / (2 * Math.PI) + 0.5) * SECTORS) % SECTORS;
    by[Math.max(size.x, size.z) > ROUND_THE_HALL ? SECTORS : sector].push(part);
  }
  return by.filter((some) => some.length);
}

/** What dims with the hall's light: each lamp with its full strength, and the bulbs' glass. */
const dims: { light: THREE.Light; full: number }[] = [];
let bulbs: THREE.MeshBasicMaterial | null = null;
const BULB = new THREE.Color(1, 0.86, 0.6);
/** The chandeliers and torchères at `share` of their light: full for a ball, low while the tables are laid (see world/cover). */
export function dimHall(share: number) {
  for (const { light, full } of dims) light.intensity = full * share;
  bulbs?.color.copy(BULB).multiplyScalar(0.35 + 2.15 * share);
}

export function hall(): THREE.Group {
  if (built) {
    dimHall(1);
    return built;
  }
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.y = FLOOR;
  root.add(inner);
  const gold = polishedGold();
  gold.side = THREE.DoubleSide;
  const ivory = new THREE.MeshStandardMaterial({ ...surfaced(ivoryMarbleSurface(), 0.2), side: THREE.DoubleSide });
  const marble = new THREE.MeshStandardMaterial({ ...surfaced(marbleSurface(), 0.3), color: 0xc4bdb2, envMapIntensity: 1 });
  const parts: Parts = { ivory: [], night: [], gold: [], rods: [], crystal: [], glow: [], glass: [], linen: [], porcelain: [], flowers: [] };
  const floor: THREE.BufferGeometry[] = [loose(boxUv(new THREE.CircleGeometry(DOME_RADIUS, 96).applyMatrix4(FLAT), MARBLE_TILE))];

  for (let i = 0; i < BAYS; i++) {
    column((i / BAYS) * Math.PI * 2, parts);
    bay(((i + 0.5) / BAYS) * Math.PI * 2, parts);
    torchere(((i + 0.5) / BAYS) * Math.PI * 2, parts);
  }
  entablature(parts);
  ceiling(parts);
  chandelier(0, 0, GREAT_FOOT, 1.4, parts);
  for (let k = 0; k < CHANDELIERS; k++) {
    const a = ((k + 0.5) / CHANDELIERS) * Math.PI * 2;
    chandelier(sin(a) * CHANDELIER_RING, cos(a) * CHANDELIER_RING, CHANDELIER_FOOT, 1, parts);
  }
  banquet(parts);
  dais(parts, floor);
  quartet(parts);

  const glow = (bulbs = new THREE.MeshBasicMaterial({ color: BULB.clone().multiplyScalar(2.5), toneMapped: false }));
  const materials: Record<keyof Parts, THREE.Material> = {
    ivory,
    night: coat(4711, 0x16264a),
    gold,
    rods: plainGold(),
    crystal: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, envMap: shine(), envMapIntensity: 3, clearcoat: 1, clearcoatRoughness: 0.02 }),
    glow,
    glass: new THREE.MeshPhysicalMaterial({ color: 0xf4e2b8, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.18, envMap: shine(), envMapIntensity: 1.2, side: THREE.DoubleSide, depthWrite: false }),
    linen: new THREE.MeshStandardMaterial({ map: linenTexture(), roughness: 0.85, metalness: 0 }),
    porcelain: new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 0.15, metalness: 0, envMap: shine(), envMapIntensity: 0.8 }),
    flowers: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }),
  };
  for (const key of Object.keys(parts) as (keyof Parts)[]) {
    for (const some of IN_SECTORS.has(key) ? sectors(parts[key]) : [parts[key]]) inner.add(new THREE.Mesh(mergeGeometries(some.map((part) => (key === 'glow' ? part.deleteAttribute('uv') : part))), materials[key]));
  }
  inner.add(new THREE.Mesh(mergeGeometries(floor), marble));

  // the red carpet from the clone's spot up to the dais's foot
  const carpetMap = carpetTexture();
  carpetMap.repeat.set(1, CARPET_LENGTH / CARPET_WIDTH);
  inner.add(new THREE.Mesh(new THREE.BoxGeometry(CARPET_WIDTH, 0.6, CARPET_LENGTH).translate(0, 0.3, STEPS[0] + CARPET_LENGTH / 2 - 20), new THREE.MeshStandardMaterial({ map: carpetMap, roughness: 0.95, metalness: 0 })));
  const flags = new THREE.MeshStandardMaterial({ map: flagTexture(), roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  inner.add(new THREE.Mesh(mergeGeometries([flag(-1), flag(1)]), flags));

  // the light: the chandeliers' (see hallLamps)
  hangLamps(inner, hallLamps());
  inner.traverse((part) => (part as THREE.Light).isLight && dims.push({ light: part as THREE.Light, full: (part as THREE.Light).intensity }));
  root.userData.surfaces = HALL_SURFACES.map(({ y, rect }) => ({ y: y + FLOOR, rect }));

  // the dome's glass over it all, seen from under it
  root.add(domeGlass(0, true));
  root.position.set(0, PLAIN, 0);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** The hall's floor at its middle in the world. */
const HALL_FLOOR = new THREE.Vector3(0, PLAIN + FLOOR, 0);
/** A point of the hall (in its frame, on its floor) in the world. */
export const inHall = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(HALL_FLOOR);
