import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rotateX } from '../detthree';
import { Randomizer } from '../random';
import { CLIFF_X, onPlace, TERRACE } from './ceres';
import { ashtrays, bottles as strewnBottles, cans, Clutter, crate, deadRat, empties, glasses, mop } from './clutter';
import { FACING, hewn, hewnFace, HEWN_TILE } from './cladding';
import { box, deckPlate, FURNITURE_TILE, joined, laid, lampshade, type Lining, mug, onWall, paintedSteel, tube, upholstery, type Wall, WALL_TILE, wallPlating, wallTrim } from './fittings';
import { fit, Fixtures } from './fixtures';
import { puddles } from './puddles';
import { glintHeld } from '../view/skylight';
import { boxUv, DECK_TILE, hazardSurface, industrialSurface, logoSign, propagandaTexture, signTexture, surfaced } from '../view/surfaces';
import { smokeTexture } from '../view/textures';
import type { Surface } from '../view/contact';
import { hazeUniforms } from '../view/haze';
import type { ThingId } from '../campaign/parlor';
import { type Knock, Loose } from './loose';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { broken } from './load';

/**
 * The Gullet (docs/campaign/STORY.md, "The Gullet"): Kesh's dive in the market gallery of
 * Occator, a scene in person (see campaign/scenes). A low cave cut into the rock behind the
 * market's mouth, its walls and ceiling the bare hewn rock between steel ribs: the long
 * counter of welded hull plate with its scratched top, stools before it, shelves of bottles
 * behind it lit from below, the bar's name in sickly green neon over them, a Rockborn slogan and
 * a Colateral Cola sign, every tube lit as the brand keeps all its signs, on the side walls, two old screens running the Ministry's
 * propaganda, a few tables, cables hanging from the ceiling, smoke hanging in the light, and in
 * the floor past the counter's end a stair going down to a heavy door under a hazard-striped
 * frame: the Pit; and opposite the counter, once it is blown, Kesh's cave (see digCave). Worn and lived in; only the neon, the screens, the bottles' glow and the lamps
 * are light, and the sun's never reaches in (see ScenePlan.indoors). Built in its own frame (the floor's middle at
 * the origin, y up, the counter towards -x) and set at GULLET in the world.
 */

/** Where the Gullet lies at Occator: in the rock of the wall's first cliff, 200 m behind the market's mouth, level with it. */
export const GULLET = onPlace(CLIFF_X + 4000, TERRACE + 2400, 0);
/** The room's inner half extents (units: 14 m long, 9 m wide, 2.8 m high, a low cave). */
export const GULLET_HALF = new THREE.Vector3(140, 28, 90);
/** Where the clone stands, on the guests' side a step behind the stools, and its eyes' height over the floor (units, 1.7 m). */
export const GULLET_EYE_AT = new THREE.Vector3(-36, 0, -6);
export const GULLET_EYE = 34;
/** Where the people stand (units, in the Gullet's frame): Kesh behind her counter. */
export const GULLET_SPOTS = { keeper: new THREE.Vector3(-88, 0, -6) } as const;
/** The stools at the counter (units): how far out from its middle they stand (x) and the top of their seats; the top of the tables' stools' seats. */
export const GULLET_STOOL = { x: -48, seat: 16.2 } as const;
export const GULLET_TABLE_SEAT = 14.7;
/** Where the man at the wall stands once he has come off it with his gun in his hand (units). */
export const GULLET_GUNMAN = new THREE.Vector3(-4, 0, -76);
/** The counter: its middle along x, how deep, how high (units: 0.8 m, 1 m), and from where to where along z. */
const COUNTER_X = -70;
const COUNTER_DEPTH = 16;
const COUNTER_HEIGHT = 20;
const COUNTER_FROM = -64;
const COUNTER_TO = 52;
/**
 * The stairwell down to the Pit, cut into the floor along the wall at +z past the counter's end,
 * where the clone sees it over its shoulder: from where its stair begins (x) and its inner side
 * (z) to its far end at WELL_END, where the door is, and how deep it goes (units, 2.8 m).
 */
const WELL_FROM = new THREE.Vector2(-40, 50);
const WELL_END = 10;
const WELL_DEPTH = 56;
const WELL_STEPS = 8;
/** How much of the shelf's light comes through the bottles' glass, and how much light it throws back like paint (shares of its color): dark and rich, never milky. */
const THROUGH_GLASS = 0.5;
const GLASS_PAINT = 0.12;

/** The bottles' glass: glossy, catching the room's lamps, and in its vertex colors what the strip under the shelf sends through it; where their alpha is 1, a paper label, dull and lit by the room alone. */
function litGlass(): THREE.MeshStandardMaterial {
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0 });
  glass.onBeforeCompile = (shader) => {
    hazeUniforms(shader, glass);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.rgb *= mix( ${GLASS_PAINT.toFixed(2)}, 1.0, vColor.a );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, 0.85, vColor.a );')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * ${THROUGH_GLASS.toFixed(2)} * ( 1.0 - vColor.a );`);
  };
  glass.customProgramCacheKey = () => 'lit-glass';
  return glass;
}

/**
 * The bottles' outlines, turned on a lathe (radius and height as shares of a bottle's own, from
 * its foot): a wine bottle's long neck, a spirit's high shoulder and short neck with its cap, a
 * squat jug.
 */
const BOTTLES: readonly (readonly [number, number])[][] = [
  [[0, 0], [1, 0], [1, 0.6], [0.8, 0.7], [0.32, 0.8], [0.3, 0.97], [0.36, 1], [0, 1]],
  [[0, 0], [1.05, 0], [1.05, 0.62], [0.95, 0.7], [0.4, 0.76], [0.36, 0.9], [0.42, 0.92], [0.42, 1], [0, 1]],
  [[0, 0], [1.25, 0], [1.4, 0.3], [1.15, 0.55], [0.35, 0.68], [0.3, 0.8], [0, 0.8]],
];
/** A label's lower and upper edge up a bottle (shares of its height). */
const LABEL = [0.18, 0.42] as const;

/** A bottle's outline with a ring on either side of each edge of its label, so the paper ends sharply there instead of running out into the glass up to the outline's next point. */
function ringed(shape: readonly (readonly [number, number])[]): (readonly [number, number])[] {
  const rings = LABEL.flatMap((edge) => [edge - 0.004, edge + 0.004]);
  return shape.flatMap((from, k) => {
    const to = shape[k + 1];
    if (!to) return [from];
    const between = rings.filter((up) => up > from[1] && up < to[1]).map((up) => [from[0] + ((to[0] - from[0]) * (up - from[1])) / (to[1] - from[1]), up] as const);
    return [from, ...between];
  });
}
/** The labels' papers, faded: cream, a dull red, a grimy white. */
const LABELS = [new THREE.Color(0.2, 0.17, 0.11), new THREE.Color(0.2, 0.06, 0.045), new THREE.Color(0.17, 0.175, 0.16)];

/** The bulb over the counter (units). */
const COUNTER_BULB = { x: -77, y: 49, z: 6 } as const;
/**
 * The Gullet's light (see world/lamps), a dim green dive: bare bulbs on their cables throwing
 * pools of warm light on the counter and on Kesh behind it, on the stools before it and on the
 * tables, and dark between them; the bar's green neon washing the shelves' wall and the counter,
 * the slogan's magenta its wall, the Colateral Cola sign's red its own, the Pit's door its red. The
 * bulb over the counter hangs a step to Kesh's side, so one half of her face lies in its light and
 * the other in its own shade; a bulb hangs low over the drunk's table, so he and the hauler read in
 * their pools.
 */
const GULLET_LAMPS: readonly Lamp[] = [
  // the bulb over the counter, a step to Kesh's side: one side of her face in its light, the other in its own shade
  { at: [COUNTER_BULB.x, COUNTER_BULB.y - 2, COUNTER_BULB.z], aim: [-76, 0, 0], color: 0xffcf98, level: 1.5, angle: 1.0, penumbra: 0.8, reach: 150, rank: 0, air: 0.8e-4, wide: 0.35 },
  // the low bulb over the guests' side of the counter, on the stools, the glasses and the floor
  { at: [-54, 39.5, -12], aim: [-54, 0, -20], color: 0xffb070, level: 1.7, angle: 1.05, penumbra: 0.8, reach: 120, rank: 1, air: 1.1e-4, wide: 0.4 },
  // the bare bulb hanging low over the drunk's table, on him slumped over it
  { at: [62, 35.5, -14], aim: [62, 0, -14], color: 0xffc890, level: 1.5, angle: 0.95, penumbra: 0.85, reach: 110, rank: 2, air: 1.8e-4, wide: 0.4 },
  // the bulb over the middle of the room, its light slanting onto the hauler's table
  { at: [40, 48.5, 10], aim: [22, 0, -44], color: 0xffc890, level: 1.3, angle: 1.0, penumbra: 0.8, reach: 200, air: 0.9e-4, wide: 0.4 },
];
const GULLET_SPILLS: readonly Spill[] = [
  // the bar's green over the shelves and the counter, and round Kesh's outline
  { at: [-132, 46, -6], color: 0x4dff6a, level: 1.25, reach: 170 },
  // the slogan's magenta along its wall
  { at: [50, 38, -82], color: 0xff3cac, level: 1.0, reach: 90 },
  // the Colateral Cola sign's red along its wall
  { at: [-14, 40, 82], color: 0xff2a2a, level: 1.9, reach: 140 },
  // the red over the Pit's door
  { at: [0, -14, 69], color: 0xff3020, level: 1.2, reach: 70 },
];
/** What stands on the floor, the counter and the tables sits on them (see view/contact). */
const GULLET_SURFACES: readonly Surface[] = [
  { y: 0, rect: [-GULLET_HALF.x, -GULLET_HALF.z, GULLET_HALF.x, GULLET_HALF.z] },
  { y: COUNTER_HEIGHT, rect: [COUNTER_X - 9, COUNTER_FROM - 2, COUNTER_X + 13, COUNTER_TO + 2] },
  { y: 20.7, rect: [6, -64, 74, 64] },
];
const GULLET_SEED = 7360;

/** How deep the rock's hollows go behind the ribs (units, 18 cm). */
const HOLLOW = 3.5;
const hull: Lining = { key: 'gullet-counter', seed: GULLET_SEED + 1, tint: 0x8a4f3c, texts: ['HULL 2209', 'NAVY SURPLUS', 'DO NOT WELD', 'BAY 6'] };
/** The tables' paint, a Rockborn rust red gone brown. */
const TABLE_PAINT = 0x6a4a3c;

const cylinder = (top: number, bottom: number, height: number, sides: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(top, bottom, height, sides).translate(x, y, z).toNonIndexed();

/** A tube flickering as old neon does: off for a few frames now and then, held lit where motion is to be reduced. */
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function flicker(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, often: number) {
  if (still) return;
  let off = 0;
  mesh.onBeforeRender = () => {
    if (off > 0) off--;
    else if (Math.random() < often) off = 1 + Math.floor(Math.random() * 6);
    mesh.material.opacity = off > 0 ? 0.25 : 1;
  };
}

/** A stool's padded seat, its rim rounded, 1.6 high at its middle (units), standing on y 0. */
const cushion = () => new THREE.LatheGeometry([[0, 0], [3.7, 0], [4, 0.35], [4, 1], [3.7, 1.35], [2.4, 1.55], [0, 1.6]].map(([out, up]) => new THREE.Vector2(out, up)), 32).toNonIndexed();

/** The bottles on the counter the clone can reach, and where the drunk's full one stands (units, their feet; see world/loose). */
const COUNTER_BOTTLES = [-1, 2.2, 5.4].map((z) => new THREE.Vector3(COUNTER_X + 8, COUNTER_HEIGHT, z));
const FULL_BOTTLE = new THREE.Vector3(60.5, 20.7, -5.8);
/**
 * What the clone can look at or touch (see campaign/parlor): where it is, how far over that its
 * name stands on screen (`rise`, clear of the thing and close to it), and where the clone goes
 * to touch it, if it is out of reach from where it stands (units, the Gullet's frame).
 */
export const GULLET_THINGS: Record<ThingId, { at: THREE.Vector3; rise: number; from?: THREE.Vector3 }> = {
  bottle: { at: new THREE.Vector3(COUNTER_X + 8, COUNTER_HEIGHT + 4, 2.2), rise: 2.9, from: new THREE.Vector3(-41, 0, 2) },
  can: { at: new THREE.Vector3(COUNTER_X + 6, COUNTER_HEIGHT + 2, -4.5), rise: 0.8 },
  drunk: { at: new THREE.Vector3(62, 25, -10), rise: 3.6, from: new THREE.Vector3(40, 0, -3) },
  screen: { at: new THREE.Vector3(-28, 36, -86), rise: 12 },
};
/** The things the clone can knock over or take, in the room (see world/loose); told of every knock by `onKnock`. */
let loose: Loose | null = null;
export const gulletLoose = (onKnock: (what: Knock, hard: number) => void) => ((knocked = onKnock), gullet(), loose!);
let knocked: (what: Knock, hard: number) => void = () => undefined;

/** The Gullet, built once. */
let built: THREE.Group | null = null;

/**
 * Kesh's cave (see campaign/missions, keshsCave), blown into the rock opposite the counter: its
 * mouth's half width and height, how thick the wall is there, and the cave's length, width and
 * height (units: 2.2 by 2.3 m through 40 cm of rock into 6.5 by 7 m, 3.8 m high, room to dance and
 * to leap at a thirty-fifth of a g).
 */
const MOUTH = { half: 22, height: 46, thick: 8 } as const;
const CAVE = { long: 130, wide: 140, high: 76 } as const;
let whole: THREE.Mesh | null = null;
let dug: THREE.Group | null = null;
let caveDug = false;

/** The wall opposite the counter as the campaign has it: whole, or open into Kesh's cave (its lamps out while it is shut). */
export function digCave(open: boolean) {
  caveDug = open;
  if (whole) whole.visible = !open;
  if (dug) dug.visible = open;
}

/** The wall with its mouth and the cave behind it: fresh broken rock, its rubble swept to the sides, a string of bare bulbs, a floor left clear to dance on. */
function keshsCave(steel: THREE.Material): THREE.Group {
  const cave = new THREE.Group();
  const seed = GULLET_SEED + 40;
  const face = (length: number, height: number, facing: keyof typeof FACING, x: number, y: number, z: number) => hewnFace(length, height, HOLLOW, seed + Math.round(x + 3 * z + y), 4).applyMatrix4(FACING[facing]).translate(x, y, z);
  const flat = (long: number, wide: number, x: number, y: number, up: boolean) => rotateX(hewnFace(long, wide, up ? 1 : HOLLOW, seed + y, 4), up ? -Math.PI / 2 : Math.PI / 2).translate(x, y, 0);
  const { x: hx, y: hy, z: hz } = GULLET_HALF;
  const inner = hx + MOUTH.thick;
  const middle = inner + CAVE.long / 2;
  const side = hz - MOUTH.half;
  const beside = CAVE.wide / 2 - MOUTH.half;
  const r = new Randomizer(seed);
  const rubble: THREE.BufferGeometry[] = [];
  const stone = (size: number, x: number, y: number, z: number) => {
    const ball = new THREE.SphereGeometry(size, 9, 6);
    ball.computeBoundingBox();
    const chunk = broken(ball, r.nextInt());
    chunk.deleteAttribute('fracture');
    rubble.push(boxUv(chunk, HEWN_TILE).translate(x, y, z));
  };
  // the mouth's edge left as the blast broke it, stones still sitting in it
  for (let y = 2; y < MOUTH.height; y += 6) for (const end of [-1, 1]) stone(r.range(4, 6.5), hx + MOUTH.thick / 2 + r.range(-1, 2), y, end * (MOUTH.half + r.range(1, 4)));
  for (let z = -MOUTH.half; z <= MOUTH.half; z += 6) stone(r.range(4, 6.5), hx + MOUTH.thick / 2 + r.range(-1, 2), MOUTH.height + r.range(2, 5), z);
  // the rubble swept against the cave's walls, the biggest at the bottom
  for (let k = 0; k < 60; k++) {
    const size = r.range(1.2, 7);
    const out = r.range(0, 16 - size);
    const along = r.range(-0.5, 0.5);
    if (k % 3 === 0) stone(size, inner + CAVE.long - 3 - out, size * 0.35, along * CAVE.wide);
    else stone(size, middle + along * (CAVE.long - 10), size * 0.35, (k % 3 === 1 ? -1 : 1) * (CAVE.wide / 2 - 3 - out));
  }
  cave.add(
    new THREE.Mesh(
      joined([
        face(side, hy * 2, '-x', hx, hy, -(MOUTH.half + side / 2)),
        face(side, hy * 2, '-x', hx, hy, MOUTH.half + side / 2),
        face(MOUTH.half * 2, hy * 2 - MOUTH.height, '-x', hx, (hy * 2 + MOUTH.height) / 2, 0),
        face(beside, CAVE.high, 'x', inner, CAVE.high / 2, -(MOUTH.half + beside / 2)),
        face(beside, CAVE.high, 'x', inner, CAVE.high / 2, MOUTH.half + beside / 2),
        face(MOUTH.half * 2, CAVE.high - MOUTH.height, 'x', inner, (CAVE.high + MOUTH.height) / 2, 0),
        face(CAVE.wide, CAVE.high, '-x', inner + CAVE.long, CAVE.high / 2, 0),
        face(CAVE.long, CAVE.high, 'z', middle, CAVE.high / 2, -CAVE.wide / 2),
        face(CAVE.long, CAVE.high, '-z', middle, CAVE.high / 2, CAVE.wide / 2),
        flat(CAVE.long, CAVE.wide, middle, CAVE.high, false),
        flat(CAVE.long + MOUTH.thick, CAVE.wide, middle - MOUTH.thick / 2, -0.2, true),
        ...rubble,
      ]),
      hewn(seed, 0xc4bbae),
    ),
  );
  // a string of bulbs from wall to wall, hung on its cable
  const cable: THREE.BufferGeometry[] = [];
  const bulbs: THREE.BufferGeometry[] = [];
  const on = (t: number) => new THREE.Vector3(inner + 12 + (CAVE.long - 24) * t, 54 - 44 * t * (1 - t), -48 + 96 * t);
  for (let k = 0; k < 12; k++) {
    cable.push(tube(on(k / 12), on((k + 1) / 12), 0.3, 5));
    if (k) bulbs.push(new THREE.SphereGeometry(1.1, 10, 8).translate(...on(k / 12).add(new THREE.Vector3(0, -1.6, 0)).toArray()).toNonIndexed());
  }
  cave.add(new THREE.Mesh(joined(cable), steel), new THREE.Mesh(joined(bulbs), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.52).multiplyScalar(1.6), toneMapped: false })));
  hangLamps(cave, [{ at: [middle, 52, 0], aim: [middle, 0, 0], color: 0xffc080, level: 2.6, angle: 1.2, penumbra: 0.9, reach: 190, housing: { look: 'cage', off: CAVE.high - 53 } }]);
  return cave;
}

export function gullet(): THREE.Group {
  if (built) return built;
  const r = new Randomizer(GULLET_SEED);
  const root = new THREE.Group();
  const plated = (parts: THREE.BufferGeometry[], look: Lining) => root.add(laid(parts, wallPlating(look), WALL_TILE));
  const furniture = (parts: THREE.BufferGeometry[], color: number) => root.add(laid(parts, paintedSteel(GULLET_SEED + color, color), FURNITURE_TILE));
  const steel = glintHeld(new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(GULLET_SEED, ['KESH', 'GALLERY 1', 'ROCKBORN']), 0.6), color: 0x55524c }), 0.5);
  const metal = (parts: THREE.BufferGeometry[]) => root.add(new THREE.Mesh(mergeGeometries(parts.map((part) => boxUv(part, 40))), steel));
  const light = (parts: THREE.BufferGeometry[], color: THREE.Color) => root.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color, toneMapped: false })));
  const sign = (texture: THREE.Texture, width: number, height: number, facing: keyof typeof FACING, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height).applyMatrix4(FACING[facing]).translate(x, y, z), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
    root.add(mesh);
    return mesh;
  };
  const { x: hx, y: hy, z: hz } = GULLET_HALF;
  const wall = 4;
  const [wx, wz, ex] = [WELL_FROM.x, WELL_FROM.y, WELL_END];

  // the cave: the deck round the stairwell's hole and at its foot, the ceiling, the four walls;
  // the stairwell's own walls below, down to the Pit's door
  root.add(
    laid(
      [
        box(wx + hx, wall, hz * 2, (wx - hx) / 2, -wall / 2, 0),
        box(hx - ex, wall, hz * 2, (ex + hx) / 2, -wall / 2, 0),
        box(ex - wx, wall, wz + hz, (wx + ex) / 2, -wall / 2, (wz - hz) / 2),
        box(ex - wx, wall, hz - wz, (wx + ex) / 2, -WELL_DEPTH - wall / 2, (wz + hz) / 2),
      ],
      deckPlate(GULLET_SEED, 0x9c958a),
      DECK_TILE,
    ),
  );
  // (the stairwell's faces reach up to the floor's edge and no higher)
  const rock = (length: number, height: number, facing: keyof typeof FACING, x: number, y: number, z: number) => hewnFace(length, height, HOLLOW, GULLET_SEED + x + 3 * z + y, 4).applyMatrix4(FACING[facing]).translate(x, y, z);
  const down = -WELL_DEPTH / 2 - HOLLOW;
  root.add(
    new THREE.Mesh(
      joined([
        rotateX(hewnFace(hx * 2, hz * 2, HOLLOW, GULLET_SEED, 4), Math.PI / 2).translate(0, hy * 2, 0),
        rock(hx * 2, hy * 2, 'z', 0, hy, -hz),
        rock(hx * 2, hy * 2, '-z', 0, hy, hz),
        rock(hz * 2, hy * 2, 'x', -hx, hy, 0),
        rock(ex - wx, WELL_DEPTH, 'z', (wx + ex) / 2, down, wz),
        rock(hz - wz, WELL_DEPTH, 'x', wx, down, (wz + hz) / 2),
        rock(hz - wz, WELL_DEPTH, '-x', ex, down, (wz + hz) / 2),
        rock(ex - wx, WELL_DEPTH, '-z', (wx + ex) / 2, down, hz),
      ]),
      hewn(GULLET_SEED, 0xb8aea0),
    ),
  );
  // the wall opposite the counter, whole or with Kesh's cave blown through it (see digCave)
  whole = new THREE.Mesh(joined([rock(hz * 2, hy * 2, '-x', hx, hy, 0)]), hewn(GULLET_SEED, 0xb8aea0));
  dug = keshsCave(steel);
  root.add(whole, dug);
  digCave(caveDug);
  // the walls' ribs and rails, open round the screens and the neon (the shelves' wall bare behind them)
  const trim: Wall[] = [
    { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: hy * 2, open: [[-50, -6], [10, 90]] },
    { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: hy * 2, open: [[-42, 54]] },
    { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: hy * 2, open: [[-MOUTH.half - 6, MOUTH.half + 6]] },
  ];
  metal(trim.flatMap(wallTrim));
  // the steps down, from the floor at the stairwell's near edge to its foot before the door
  const run = (ex - wx - 16) / WELL_STEPS;
  const rise = WELL_DEPTH / WELL_STEPS;
  const steps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < WELL_STEPS; k++) {
    const top = -(k + 1) * rise;
    steps.push(box(run, top + WELL_DEPTH, hz - wz - 6, wx + (k + 0.5) * run, (top - WELL_DEPTH) / 2, (wz + hz) / 2));
  }
  metal(steps);
  // the Pit's heavy door at the stairwell's foot, in a frame of hazard paint, its sign over it
  const door = new THREE.Vector3(ex - 1.5, -WELL_DEPTH + 20, (wz + hz) / 2);
  metal([box(3, 40, 28, door.x, door.y, door.z), box(2, 3, 20, door.x - 2, door.y + 8, door.z), box(2, 3, 20, door.x - 2, door.y - 8, door.z), box(3, 6, 3, door.x - 2.5, door.y, door.z - 10)]);
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 0.4) });
  root.add(
    new THREE.Mesh(
      mergeGeometries([box(2, 4, 36, door.x - 1, door.y + 22, door.z), box(2, 44, 4, door.x - 1, door.y, door.z - 16), box(2, 44, 4, door.x - 1, door.y, door.z + 16)].map((part) => boxUv(part, 16))),
      hazard,
    ),
  );
  sign(signTexture('THE PIT', '#ff3b3b'), 30, 7.5, '-x', door.x - 2.5, door.y + 29, door.z);
  // a rail along the stairwell's open side, so nobody walks into it
  metal([box(ex - wx, 1.4, 1.4, (wx + ex) / 2, 20, wz + 1), box(1.4, 20, 1.4, wx + 2, 10, wz + 1), box(1.4, 20, 1.4, (wx + ex) / 2, 10, wz + 1), box(1.4, 20, 1.4, ex - 2, 10, wz + 1)]);

  // the counter of welded hull plate, its top of scratched steel overhanging the guests' side, a
  // foot rail along it, a plate welded over a hole in its front
  const length = COUNTER_TO - COUNTER_FROM;
  const middle = (COUNTER_TO + COUNTER_FROM) / 2;
  plated([box(COUNTER_DEPTH - 2, COUNTER_HEIGHT - 1.6, length, COUNTER_X, (COUNTER_HEIGHT - 1.6) / 2, middle), box(0.8, 8, 14, COUNTER_X + COUNTER_DEPTH / 2, 9, middle + 18)], hull);
  furniture([box(COUNTER_DEPTH + 4, 1.6, length + 2, COUNTER_X + 2, COUNTER_HEIGHT - 0.8, middle)], 0x565049);
  metal([new THREE.CylinderGeometry(0.8, 0.8, length, 8).applyMatrix4(ALONG_Z).translate(COUNTER_X + COUNTER_DEPTH / 2 + 4, 4, middle).toNonIndexed()]);
  // straps welded up its front, a steel edge, the dark of its foot; on the walls junction boxes
  // on their conduits, the pump's riser with its valve; what seeps from the rock and was spilt
  const [front, services] = [new Fixtures(), new Fixtures()];
  const guests: Wall = { along: 'z', at: COUNTER_X + COUNTER_DEPTH / 2 - 1, inward: 1, from: COUNTER_FROM, to: COUNTER_TO, height: COUNTER_HEIGHT };
  for (let z = COUNTER_FROM + 1.5; z <= COUNTER_TO; z += 18.8) {
    front.metal.push(onWall(guests, 2.4, COUNTER_HEIGHT - 1.6, 0.6, z, (COUNTER_HEIGHT - 1.6) / 2, 0.3));
    for (const y of [4, 9, 14]) front.metal.push(onWall(guests, 0.8, 0.8, 0.4, z, y, 0.8));
  }
  front.kick(guests, COUNTER_FROM, COUNTER_TO, 2);
  services.box(trim[0], -96, 36);
  services.run(trim[0], [[-96, hy * 2 - 4], [-96, 36], [-70, 36], [-70, 8]]);
  services.cabinet(trim[2], 54, 14, 20, 26);
  services.run(trim[1], [[92, hy * 2 - 4], [92, 4]], 1.3);
  services.valve(trim[1], 92, 26, 5.6);
  fit(root, steel, [[front, steel], [services, paintedSteel(GULLET_SEED + 8, 0x5e6a5a)]]);
  root.add(puddles([{ x: 92, z: 74, radius: 10 }, { x: -24, z: -76, radius: 8 }, { x: 31, z: -31, radius: 4.5 }, { x: -44, z: 22, radius: 5 }, { x: 74, z: 24, radius: 4 }], 'water', () => 0, 0.05));
  // glasses, a bottle and an ashtray on it
  metal([cylinder(1.3, 1.1, 3, 24, COUNTER_X + 3, COUNTER_HEIGHT + 1.5, -18), cylinder(1.3, 1.1, 3, 24, COUNTER_X + 4, COUNTER_HEIGHT + 1.5, 14), cylinder(3, 2.6, 0.8, 32, COUNTER_X + 2, COUNTER_HEIGHT + 0.4, 30)]);
  // stools before it, 75 cm high: a padded seat on a column, a ring for the feet, a heavy foot;
  // one knocked over on its side
  const stools: THREE.BufferGeometry[] = [];
  const seats: THREE.BufferGeometry[] = [];
  const stool = (x: number, z: number) => {
    stools.push(cylinder(0.7, 0.9, 13.6, 16, x, 7.6, z), cylinder(3.2, 3.6, 0.8, 28, x, 0.4, z), cylinder(3.6, 3.4, 0.6, 28, x, 14.3, z), rotateX(new THREE.TorusGeometry(3.4, 0.3, 8, 32), Math.PI / 2).translate(x, 6, z).toNonIndexed());
    for (const [dx, dz] of [[3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4]]) stools.push(tube(new THREE.Vector3(x, 6, z), new THREE.Vector3(x + dx, 6, z + dz), 0.2));
    seats.push(cushion().translate(x, 14.6, z));
  };
  for (const z of [-48, -28, -8, 12, 32]) stool(GULLET_STOOL.x, z);
  stools.push(new THREE.CylinderGeometry(0.7, 0.9, 13.6, 8).applyMatrix4(ALONG_X).translate(COUNTER_X + 40, 3.6, 42).toNonIndexed(), new THREE.CylinderGeometry(3.6, 3.2, 0.8, 14).applyMatrix4(ALONG_X).translate(COUNTER_X + 33, 3.6, 42).toNonIndexed());
  seats.push(cushion().applyMatrix4(ALONG_X).translate(COUNTER_X + 48.4, 4, 42));
  metal(stools);
  root.add(laid(seats, upholstery(GULLET_SEED + 2, 0x7a2a26), FURNITURE_TILE / 4));

  // the shelves behind the counter, the bottles on them lit from below by a strip under each
  const shelves: THREE.BufferGeometry[] = [];
  const strips: THREE.BufferGeometry[] = [];
  const bottles: THREE.BufferGeometry[] = [];
  const glass = [new THREE.Color(0.9, 0.55, 0.15), new THREE.Color(0.25, 0.75, 0.3), new THREE.Color(0.55, 0.3, 0.12), new THREE.Color(0.75, 0.8, 0.85), new THREE.Color(0.6, 0.15, 0.2)];
  for (const y of [14, 23, 32]) {
    // a rail across the bottles' fronts, as in a ship's galley: at 0.03 g a knock floats a bottle off an open shelf
    shelves.push(box(8, 1, length - 10, -hx + 4, y, middle), box(0.6, 0.6, length - 10, -hx + 8.4, y + 4, middle));
    // a lip hides the strip but for a thin line under it
    shelves.push(box(0.3, 0.5, length - 10, -hx + 8.2, y - 0.7, middle));
    strips.push(box(0.4, 0.5, length - 12, -hx + 7.7, y - 0.85, middle));
    for (let z = COUNTER_FROM + 8; z < COUNTER_TO - 6; z += r.range(2.6, 5)) {
      if (r.nextFloat() < 0.15) continue;
      const tall = r.range(5, 8);
      const shape = BOTTLES[Math.floor(r.range(0, BOTTLES.length))];
      const radius = r.range(1, 1.5);
      const bottle = new THREE.LatheGeometry(ringed(shape).map(([out, up]) => new THREE.Vector2(out * radius, up * tall)), 18).toNonIndexed().translate(-hx + r.range(3, 6), y + 0.5, z);
      // brighter at the foot, where the strip lights it; a label round the belly of most
      const tint = glass[Math.floor(r.range(0, glass.length))];
      const label = r.nextFloat() < 0.7 ? LABELS[Math.floor(r.range(0, LABELS.length))] : null;
      const position = bottle.getAttribute('position');
      const colors = new Float32Array(position.count * 4);
      const tone = new THREE.Color();
      for (let i = 0; i < position.count; i++) {
        const up = (position.getY(i) - y - 0.5) / tall;
        const paper = !!label && up > LABEL[0] && up < LABEL[1];
        // the light from below dies away up the glass
        tone.copy(paper ? label : tint);
        if (!paper) tone.multiply(tint).multiplyScalar(0.03 + 0.4 * Math.max(0, 1 - 1.7 * up));
        tone.toArray(colors, i * 4);
        colors[i * 4 + 3] = paper ? 1 : 0;
      }
      bottle.setAttribute('color', new THREE.BufferAttribute(colors, 4));
      bottle.deleteAttribute('uv');
      bottles.push(bottle);
    }
  }
  metal([...shelves, box(2, 34, 2, -hx + 4, 17, COUNTER_FROM + 4), box(2, 34, 2, -hx + 4, 17, COUNTER_TO - 4)]);
  light(strips, new THREE.Color(1, 0.66, 0.32).multiplyScalar(0.7));
  root.add(new THREE.Mesh(mergeGeometries(bottles), litGlass()));

  // the neon: the bar's name over the shelves, a slogan of the Rockborn on one side wall, a
  // Colateral Cola sign on the other, every tube lit (the rich keep their signs perfect)
  flicker(sign(signTexture('THE GULLET', '#4dff6a'), 64, 14, 'x', -hx + 1, hy * 2 - 7.5, middle), 0.004);
  sign(signTexture('THE ROCK REMEMBERS', '#ff3cac'), 76, 19, 'z', 50, 38, -hz + 1);
  sign(logoSign('cola'), 52, 13, '-z', -14, 40, hz - 1);
  // two old screens running the Ministry's propaganda, in their frames
  metal([box(40, 24, 2, -28, 36, -hz + 1.5), box(36, 22, 2, 34, 34, hz - 1.5)]);
  sign(propagandaTexture('A TREMENDOUS WAR', 'MINISTRY OF WAR · ENLIST · PRINT · WIN · '), 36, 20.25, 'z', -28, 36, -hz + 2.6);
  sign(propagandaTexture('PRINT. FLY. WIN.', 'THE PRESIDENTIAL GAMES · LIVE ON RADIO 2584 · ', 'radio'), 32, 18, '-z', 34, 34, hz - 2.6);

  // a few tables, each with its stools
  const tables: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[18, -52], [62, -14], [50, 52]] as const) {
    tables.push(cylinder(10, 10, 1.4, 48, x, 20, z), cylinder(1.4, 3.5, 20, 24, x, 10, z), cylinder(6, 6, 0.6, 40, x, 0.3, z));
    for (const [dx, dz] of [[14, 4], [-12, -8]] as const) tables.push(cylinder(4.5, 4.5, 1.4, 32, x + dx, 14, z + dz), cylinder(0.8, 1.4, 13, 16, x + dx, 6.5, z + dz));
  }
  furniture(tables, TABLE_PAINT);
  // every drink in the Gullet has a lid with a spout, the mugs on the tables and the glasses on
  // the counter too: at 0.03 g a drink sloshes up and out of an open cup at the first knock of
  // the table; and a deck of cards' worth of litter
  const lids: THREE.BufferGeometry[] = [];
  for (const [x, y, z] of [[COUNTER_X + 3, COUNTER_HEIGHT + 3, -18], [COUNTER_X + 4, COUNTER_HEIGHT + 3, 14]] as const) lids.push(cylinder(1.45, 1.45, 0.5, 24, x, y + 0.25, z), cylinder(0.25, 0.3, 1, 5, x + 0.6, y + 0.9, z));
  metal([...lids, ...[[16, -50], [62, -18], [66, -10]].flatMap(([x, z]) => mug(new THREE.Vector3(x, 20.7, z))), box(4, 0.3, 3, 48, 20.85, 54)]);

  // a long night's leavings: bottles on the counter and the tables, half of them empty, some
  // knocked over and rolled onto the floor, cans, crates of empties stacked in a corner with a
  // mop, and in that corner a rat
  const clutter = new Clutter();
  const v = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
  strewnBottles(clutter, [
    [14, 20.7, -48, false, 0], [22, 20.7, -56, true, 1], [58.5, 20.7, -11, false, 2], [54, 20.7, 46, true, 0],
    [COUNTER_X - 2, COUNTER_HEIGHT, -40, false, 1], [COUNTER_X + 2, COUNTER_HEIGHT, 24, false, 0], [COUNTER_X - 3, COUNTER_HEIGHT, 36, true, 2],
    [30, 0, -30, true, 0], [70, 0, 20, true, 1], [-20, 0, -60, true, 2], [96, 0, -40, true, 0],
  ]);
  // one can stands on the counter under the bulb, its logo towards the guests
  cans(clutter, [[40, 0, -20, true], [10, 0, 30, true], [52, 20.7, 56, false], [26, 0, -64, true], [COUNTER_X + 6, COUNTER_HEIGHT, -4.5, false, -Math.PI / 2]]);
  // the night's glasses: a row of them along the counter, four or five on every table, some
  // knocked over, a few rolled onto the floor; more bottles, full ashtrays on the counter and
  // the tables, and the empties back in their crates, stacked by the counter's end and in the corner
  const counter = (z: number, dx: number, down = false) => [COUNTER_X + dx, COUNTER_HEIGHT, z, down] as const;
  glasses(clutter, [
    counter(-58, 3), counter(-52, 5), counter(-45, 2), counter(-36, 4), counter(-30, 6, true), counter(-24, 3), counter(-13, 5), counter(-19, 2),
    counter(19, 3), counter(26, 6), counter(33, 2, true), counter(40, 4), counter(46, 3),
    ...[[18, -52], [50, 52]].flatMap(([x, z], k) => [[x + 4, 20.7, z + 3, false], [x - 5, 20.7, z + 2, false], [x + 1, 20.7, z - 6, false], [x - 3, 20.7, z - 3, false], [x + 6, 20.7, z - 2, k === 1]] as const),
    // the drunk's table: his glass knocked over by his right hand, the others pushed to the far side, clear of his arms and head
    [59.5, 20.7, -19.5, true], [55, 20.7, -12, false], [54, 20.7, -16, false],
    [34, 0, -40, true], [74, 0, 6, true], [-50, 0, 20, true], [60, 0, 66, true], [-30, 0, -40, true],
  ]);
  strewnBottles(clutter, [
    [COUNTER_X + 1, COUNTER_HEIGHT, -48, false, 2], [COUNTER_X, COUNTER_HEIGHT, 44, false, 0],
    [12, 20.7, -50, false, 2], [55.5, 20.7, -19.5, false, 1], [56.5, 20.7, -8.2, false, 0], [46, 20.7, 50, false, 2],
    [-52, 0, -30, true, 1], [-48, 0, 40, true, 0], [84, 0, 40, true, 2], [100, 0, 10, true, 1],
  ]);
  ashtrays(clutter, [[COUNTER_X + 3, COUNTER_HEIGHT, -8], [COUNTER_X + 4, COUNTER_HEIGHT, 36], [20, 20.7, -46], [58, 20.7, -16], [52, 20.7, 48]]);
  for (const [x, y, z, turn, shade] of [[hx - 16, 0, hz - 26, 0.1, 0], [hx - 16, 5.5, hz - 25, -0.08, 1], [hx - 30, 0, hz - 12, 1.4, 2], [-50, 0, COUNTER_TO + 10, 0.3, 1], [-50, 5.5, COUNTER_TO + 9, 0.2, 0], [hx - 14, 16, -hz + 14, 0.2, 2]] as const) empties(clutter, v(x, y, z), turn, shade);
  crate(clutter, v(hx - 14, 0, -hz + 14), 0.15, 14, 9, 11, 'grey');
  crate(clutter, v(hx - 15, 9, -hz + 14), -0.2, 12, 7, 10, 'olive');
  mop(clutter, v(hx - 10, 0, hz - 10), -2.2);
  deadRat(clutter, v(hx - 8, 0, -hz + 30), 1.1);
  clutter.build(root);

  // the ceiling's girders, a pipe along it, cables run between them and hanging slack
  const ceiling: THREE.BufferGeometry[] = [];
  for (let x = -hx + 30; x < hx; x += 50) ceiling.push(box(4, 3, hz * 2, x, hy * 2 - 1.5, 0));
  ceiling.push(new THREE.CylinderGeometry(1.4, 1.4, hx * 2, 10).applyMatrix4(ALONG_X).translate(0, hy * 2 - 4, hz - 8).toNonIndexed());
  for (let k = 0; k < 7; k++) {
    // a cable sagging between two girders, as a chain of short straight pieces
    const x0 = -hx + 30 + 50 * Math.floor(r.range(0, 5));
    const z0 = r.range(-hz + 10, hz - 10);
    const z1 = THREE.MathUtils.clamp(z0 + r.range(-30, 30), -hz + 4, hz - 4);
    const sag = r.range(4, 12);
    const pieces = 8;
    for (let i = 0; i < pieces; i++) {
      const a = i / pieces;
      const b = (i + 1) / pieces;
      const [xa, xb] = [x0 + 50 * a, x0 + 50 * b];
      const [za, zb] = [z0 + (z1 - z0) * a, z0 + (z1 - z0) * b];
      const [ya, yb] = [hy * 2 - 3 - sag * 4 * a * (1 - a), hy * 2 - 3 - sag * 4 * b * (1 - b)];
      const from = new THREE.Vector3(xa, ya, za);
      const to = new THREE.Vector3(xb, yb, zb);
      const piece = new THREE.CylinderGeometry(0.35, 0.35, from.distanceTo(to), 5);
      piece.applyMatrix4(new THREE.Matrix4().makeBasis(...basisAlong(to.clone().sub(from).normalize())));
      ceiling.push(piece.translate((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2).toNonIndexed());
    }
    // and now and then an end hanging loose
    if (k % 3 === 0) ceiling.push(box(0.7, sag + 6, 0.7, x0 + 50, hy * 2 - 3 - (sag + 6) / 2, z1));
  }
  metal(ceiling);
  // bare bulbs on their cables over the tables and the counter
  light([new THREE.SphereGeometry(1.6, 8, 6).translate(40, 50, 10), new THREE.SphereGeometry(1.6, 8, 6).translate(COUNTER_BULB.x, COUNTER_BULB.y, COUNTER_BULB.z)], new THREE.Color(1, 0.85, 0.6).multiplyScalar(3));
  // the two low bulbs dimmer, so they glow without blinding the guests round them
  light([new THREE.SphereGeometry(0.8, 8, 6).translate(-54, 41, -12), new THREE.SphereGeometry(0.8, 8, 6).translate(62, 37, -14)], new THREE.Color(1, 0.8, 0.55).multiplyScalar(1.3));
  metal([box(0.5, 4, 0.5, 40, 53.5, 10), box(0.5, 5, 0.5, COUNTER_BULB.x, COUNTER_BULB.y + 4, COUNTER_BULB.z), box(0.4, 14, 0.4, -54, 49, -12), box(0.4, 20, 0.4, 62, 46, -14)]);
  // the one over the counter under a tin shade, so it lights her and never blinds whoever looks at her sign
  const tin = lampshade(5.2, 3.8);
  tin.position.set(COUNTER_BULB.x, COUNTER_BULB.y + 1, COUNTER_BULB.z);
  root.add(tin);
  hangLamps(root, GULLET_LAMPS, GULLET_SPILLS);
  root.userData.surfaces = GULLET_SURFACES;

  // smoke hanging in the light where it was breathed out: in Ceres's 0.03 g warm air hardly rises
  // (its lift is a thirtieth of Earth's), so the smoke stays at the heads' height, over the tables
  // where the drinkers sit and along the counter, and spreads slowly instead of pooling under the
  // ceiling
  const smoke = smokeTexture();
  for (const [x, y, z, size, tint] of [[-56, 32, -10, 60, 0x9fffb4], [24, 26, -46, 70, 0xffd2a0], [62, 25, -10, 60, 0xff9fe0], [48, 27, 48, 60, 0xffffff]] as const) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, color: tint, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false }));
    puff.position.set(x, y, z);
    puff.scale.setScalar(size);
    root.add(puff);
  }

  loose = new Loose(COUNTER_BOTTLES, FULL_BOTTLE, (what, hard) => knocked(what, hard));
  root.add(loose.root);
  root.userData.animate = (dt: number) => loose!.step(dt);

  root.position.copy(GULLET);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** A cylinder built along y laid along x, or along z (a quarter turn about z or x, no trigonometry). */
const ALONG_X = new THREE.Matrix4().set(0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
const ALONG_Z = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);

/** Three axes whose second is `along` (unit): a cylinder built along y turned to lie along it. */
function basisAlong(along: THREE.Vector3): [THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  const side = new THREE.Vector3(0, 0, 1).cross(along);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  return [side, along.clone(), side.clone().cross(along)];
}

/** A point of the Gullet (in its frame, on its floor) in the world. */
export const inGullet = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(GULLET);
