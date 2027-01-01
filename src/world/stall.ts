import * as THREE from 'three';
import { cos, pow, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import type { Surface } from '../view/contact';
import type { Habit, Hold } from '../view/habits';
import { signTexture } from '../view/surfaces';
import { canvas, toTexture } from '../view/textures';
import { t } from '../i18n/i18n';
import { CLIFF_X, onPlace, TERRACE } from './ceres';
import { FACING, hewn, hewnFace } from './cladding';
import { cableCoils, Clutter, crateStack, jerrycan, toolbox, tools } from './clutter';
import { box, deckPlate, FURNITURE_TILE, joined, laid, lampshade, paintedSteel, placed, roomSteel, sagging, tube, tubeRun, wallTrim } from './fittings';
import { hangLamps, intensityAt, type Lamp, type Spill } from './lamps';

/**
 * A stall in Occator's market gallery, where chapter 3 begins (docs/campaign/STORY.md, "How a chapter
 * begins"): on the counter lies a ship's laser, and its dealer files the Navy's number off it. An
 * officer of the Navy steps up, sees the word that is left, and asks whether it is one of theirs. The
 * rack behind the dealer holds a dozen more, each with a bright place where a number was.
 * In its own frame: the floor's middle under the counter at the origin, y up, the dealer towards -z
 * and the gallery towards +z; what moves is a function of the film's time.
 */
export const STALL = onPlace(CLIFF_X + 4000, TERRACE + 2400, 1600);
export const inStall = (at: THREE.Vector3) => at.clone().add(STALL);

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SEED = 7391;
/** The rock's inner half extents (units: 9 m long, 2.8 m high, 9.5 m from the rack's wall to the gallery's far side), and where the middle lies along z. */
const HALF = v(90, 28, 95);
const MIDDLE = 33;
const HOLLOW = 3.5;

/** What happens when (s of the film): somebody steps into the light, the file stops; the officer asks; the dealer shakes his head; the officer is content, and names the matter; the file goes on. */
export const SHADED = 2.9;
export const STOPPED = 3.4;
export const ASKS = 4.7;
export const SHAKES = 7.8;
export const CONTENT = 10.2;
export const PRICE = 13;
export const RESUMED = 14.6;
export const STALL_SECONDS = 17.2;

/** The counter's top over the floor (units, 80 cm), and the laser lying on it: its tube's axis and its radius. */
const TOP = 16;
const TUBE = { y: 20.9, z: -2, radius: 3.4 } as const;
/** The number's strip on the tube: how long (units), how far round from level towards the dealer its middle lies (rad), where along x the file still leaves the paint as the film begins and as it stops: the digits go, the word stays. */
const NUMBERED = 'NAVY 4471';
const NUMBER = { long: 26, high: 3.6, round: 1.13 } as const;
const FILED_FROM = -4.6;
const FILED_TO = -1;
/** The dealer and the officer (their feet), and the height of their eyes. */
export const STALL_SPOTS = { dealer: v(-2, 0, -17), officer: v(5, 0, 21) } as const;
export const STALL_EYES = 32.5;
/** What is left of the number, for whoever looks at it. */
export const WORD = v(4, TUBE.y + 3, TUBE.z - 1.5);

export const filing = (t: number) => t < STOPPED || t > RESUMED;
/** Up to where along x the paint is gone at `t` (from -x on). */
export const filedTo = (t: number) => FILED_FROM + (FILED_TO - FILED_FROM) * Math.min(1, t / STOPPED) + 0.25 * Math.max(0, t - RESUMED);

/** The dealer's hands: the left holds on to the counter's edge, the right draws the file across the tube while he works, and holds it still while he does not. */
const steady: Hold = { at: [0.33, -0.1, 0.36], fingers: [-0.1, -0.1, 1], elbow: [1, -0.5, -0.3], palm: [0, -1, 0.1], grip: 0.3, talking: 1 };
const fileHand = (t: number): Hold => ({
  // his right hand is on -x
  at: [(STALL_SPOTS.dealer.x - filedTo(t)) / 20 + 0.04, 0.15, 0.4],
  // square to the file, so they close round its handle
  fingers: [-0.92, -0.34, 0.15],
  elbow: [1, -0.4, -0.3],
  palm: [0.37, -0.84, 0.38],
  grip: 0.9,
  talking: 1,
  ...(filing(t) && { draws: { by: [0, 0.045, 0.1] as const, rate: 1.5, always: true } }),
});
export const DEALER_HABIT: Habit = { L: steady, R: fileHand(0), thing: { what: 'file', side: 'R', round: 0.014, under: 0.045, lean: -1.15 } };
export const dealerHands = (t: number) => ({ L: steady, R: fileHand(t) });

/** The gallery's light on the counter (0 to 1): gone while somebody stands in it. */
export const galleryLight = (t: number) => 1 - 0.9 * THREE.MathUtils.smoothstep(t, SHADED, SHADED + 0.45);

const LAMPS: readonly Lamp[] = [
  // the shade over the counter
  { at: [6, 47, -3], aim: [0, TOP, -2], color: 0xffbe7c, level: 2.6, angle: 1.05, penumbra: 0.7, reach: 130, rank: 0, air: 2.5e-4 },
  // a tube over the rack, turned to the wall
  { at: [0, 53, -34], aim: [0, 26, -60], color: 0xcfdcff, level: 1.5, angle: 1.2, penumbra: 0.8, reach: 130, rank: 1 },
  // the gallery's lamp, over the officer's shoulder
  { at: [40, 54, 74], aim: [4, 30, 14], color: 0xd8e4ff, level: 2.4, angle: 0.95, penumbra: 0.8, reach: 200, rank: 2, air: 2e-4 },
];
const SPILLS: readonly Spill[] = [
  // the market's neon on the floor and the crates before it
  { at: [-44, 40, 112], color: 0x4dffc8, level: 0.5, reach: 90 },
];

/** One of the Navy's ship lasers, its tube along x about the origin, 3 m long, muzzle towards +x: the tube with its cooling fins and its muzzle, the breech with the coil's housing, the feed lines cut off short. */
function laser(): { painted: THREE.BufferGeometry[]; bare: THREE.BufferGeometry[] } {
  const r = TUBE.radius;
  const along = (g: THREE.BufferGeometry, x: number) => rotateZ(g, Math.PI / 2).translate(x, 0, 0).toNonIndexed();
  const ring = (radius: number, long: number, x: number) => along(new THREE.CylinderGeometry(radius, radius, long, 28), x);
  const painted = [ring(r, 40, 0), ring(r + 1.4, 9, -24), box(13, 8.4, 8, -25, -0.4, 0), ring(r + 0.5, 2, -17), ring(r + 0.5, 1.6, 17)];
  const bare = [
    ...Array.from({ length: 7 }, (_, k) => ring(r + 1, 0.5, 20.4 + k * 1.4)),
    ring(r - 0.6, 14, 25),
    along(new THREE.CylinderGeometry(r * 0.72, r * 0.95, 3, 28, 1, true), 33),
    ring(r * 0.62, 1.2, 31.8),
    ring(1.3, 3, -30),
    ...tubeRun([v(-19, 3.8, 2.6), v(-10, 4.4, 1.8), v(8, 4.1, 2.2), v(19, 3.4, 2.4)], 0.42, 14),
    ...[-14, 0, 13].map((x) => box(1.6, 0.8, 2, x, 3.9, 2.2)),
  ];
  return { painted, bare };
}

/** The Navy's number as its yards paint it, in solid letters that read from across a counter: the whole joke hangs on the word. */
function numbered(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [wide, high] = [1024, Math.round((1024 * NUMBER.high) / NUMBER.long)];
  const [element, g] = canvas(wide, high);
  g.font = `700 ${high * 0.86}px Michroma, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#8d8262';
  g.fillText(NUMBERED, wide / 2, high * 0.53, wide * 0.97);
  // chipped where years of hands and straps went over it, never so far that a letter is lost
  g.globalCompositeOperation = 'destination-out';
  const r = new Randomizer(SEED + 21);
  for (let k = 0; k < 150; k++) g.fillRect(r.range(0, wide), r.range(0, high), r.range(1, 7), r.range(1, 3));
  return toTexture(element);
}

/** A patch of the tube `from` to `to` along x, bent over its paint, `round` (rad) its middle up from level towards -z, `arc` wide. */
function patch(from: number, to: number, round: number, arc: number, over: number): THREE.BufferGeometry {
  const steps = 5;
  const [at, normals, uvs]: number[][] = [[], [], []];
  const radius = TUBE.radius + over;
  for (let k = 0; k < steps; k++) {
    const corner = (x: number, step: number) => {
      const angle = round + arc * (step / steps - 0.5);
      at.push(x, radius * sin(angle), -radius * cos(angle));
      normals.push(0, sin(angle), -cos(angle));
      uvs.push((to - x) / (to - from), step / steps);
    };
    for (const [x, step] of [[from, k], [from, k + 1], [to, k + 1], [from, k], [to, k + 1], [to, k]]) corner(x, step);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

/** A place the paint is filed off, from -x on, in slices of STROKE so it can be drawn up to where he has come: bare steel shining through (see scraped), its middle where the number was. */
const STROKE = 0.3;
const STROKES_FROM = -9.6;
function strokes(to: number): THREE.BufferGeometry[] {
  const count = Math.round((to - STROKES_FROM) / STROKE);
  return Array.from({ length: count }, (_, k) => {
    const slice = patch(STROKES_FROM + k * STROKE, STROKES_FROM + (k + 1) * STROKE, NUMBER.round, 1.5, 0.05);
    const uv = slice.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (k + 1 - uv.getX(i)) / count);
    return slice;
  });
}

/** What a file leaves of paint: an oval worn through to the bright steel, the strokes crossing in it, thinning out into the paint at its edge. */
function scraped(seed: number): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [wide, high] = [1024, 384];
  const [picture, g] = canvas(wide, high);
  const r = new Randomizer(seed);
  const reach = (x: number) => Math.sqrt(Math.max(0, 1 - pow(Math.abs((2 * x) / wide - 1), 5))) * high * 0.4;
  for (let k = 0; k < 2600; k++) {
    const x = r.range(12, wide - 12);
    const far = reach(x);
    // most strokes keep to the middle, a few slip over the edge
    const y = high / 2 + far * (r.range(-1, 1) * 0.92);
    const long = r.range(18, 70);
    const slant = (k % 3 === 0 ? -0.5 : 0.32) + r.range(-0.1, 0.1);
    const tone = Math.round(r.range(150, 238));
    g.strokeStyle = `rgba(${tone},${tone},${tone - 6},${r.range(0.25, 0.9).toFixed(2)})`;
    g.lineWidth = r.range(1, 3.2);
    g.beginPath();
    g.moveTo(x - long * slant, Math.max(high / 2 - far, y - long / 2));
    g.lineTo(x + long * slant, Math.min(high / 2 + far, y + long / 2));
    g.stroke();
  }
  return toTexture(picture);
}

/** The rack on the wall: two bays of five lasers each, on arms welded to posts, every one with the bright place where its number was, turned to the room. */
const RACK = { z: -55, bays: [-42, 36], rows: [8, 17.5, 27, 36.5, 46] } as const;
/** A place on the rack to look at from close by: its bright patch. */
export const FILED_ONE = v(RACK.bays[1], RACK.rows[3] + 2, RACK.z + 3);

function rack(root: THREE.Group, paint: THREE.Material, bare: THREE.Material, filed: THREE.Material) {
  const [tubes, metal, patches, frame]: THREE.BufferGeometry[][] = [[], [], [], []];
  const r = new Randomizer(SEED + 20);
  for (const bay of RACK.bays) {
    for (const row of RACK.rows) {
      const x = bay + r.range(-3, 3);
      // turned about, so the patch that faced its dealer faces the room
      const turned = (g: THREE.BufferGeometry) => g.applyMatrix4(FACING['-z']).translate(x, row, RACK.z);
      const one = laser();
      tubes.push(...one.painted.map(turned));
      metal.push(...one.bare.map(turned));
      patches.push(...strokes(9 + r.range(-1, 1)).map(turned));
    }
    for (const side of [-19, 15]) {
      frame.push(box(3, 54, 3, bay + side, 27, RACK.z - 5.5));
      for (const row of RACK.rows) frame.push(box(1.8, 1.4, 9, bay + side, row - 4.2, RACK.z), box(1.8, 3, 1, bay + side, row - 3, RACK.z + 4.6));
    }
  }
  root.add(laid(tubes, paint, 34), laid(metal, bare, 20), new THREE.Mesh(joined(patches), filed), laid(frame, paintedSteel(SEED + 3, 0x6a4a3c), FURNITURE_TILE));
}

let built: THREE.Group | null = null;

/** The stall, built the first time; its `userData.play` sets it to a moment of the film. */
export function stall(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const [hx, hy, hz] = [HALF.x, HALF.y, HALF.z];
  const rock = (length: number, facing: keyof typeof FACING, x: number, z: number) => hewnFace(length, hy * 2, HOLLOW, SEED + x + 3 * z, 4).applyMatrix4(FACING[facing]).translate(x, hy, MIDDLE + z);
  root.add(
    new THREE.Mesh(joined([rotateX(hewnFace(hx * 2, hz * 2, HOLLOW, SEED, 4), Math.PI / 2).translate(0, hy * 2, MIDDLE), rock(hx * 2, 'z', 0, -hz), rock(hx * 2, '-z', 0, hz), rock(hz * 2, 'x', -hx, 0), rock(hz * 2, '-x', hx, 0)]), hewn(SEED, 0xb8aea0)),
    laid([box(hx * 2, 1, hz * 2, 0, -0.5, MIDDLE)], deckPlate(SEED + 1), 40),
  );
  const frame = roomSteel(SEED + 2, 0x77736a);
  root.add(laid([-1, 1].flatMap((side) => wallTrim({ along: 'z', at: side * hx, inward: side < 0 ? 1 : -1, from: MIDDLE - hz, to: MIDDLE + hz, height: hy * 2 })), frame, 60));

  // the counter: a hull plate on two crates' worth of frame, its edge bent over
  const plate = roomSteel(SEED + 4, 0x8a8378, ['HULL 1180', 'NAVY SURPLUS']);
  root.add(laid([box(104, 1.4, 17, 0, TOP - 0.7, 0), box(104, 3, 0.7, 0, TOP - 1.6, 8.6)], plate, 46));
  root.add(laid([-48, -16, 16, 48].flatMap((x) => [box(3, TOP - 1.4, 3, x, (TOP - 1.4) / 2, 6), box(3, TOP - 1.4, 3, x, (TOP - 1.4) / 2, -6), box(2, 2, 11, x, 4, 0)]).concat([box(98, 9, 0.6, 0, 8.5, 6.6)]), paintedSteel(SEED + 3, 0x6a4a3c, ['NO CREDIT']), FURNITURE_TILE));

  // the laser on its two rests, half its number gone
  const navy = paintedSteel(SEED + 5, 0x5d6b7c, ['UEN', 'CLASS 4']);
  const bare = roomSteel(SEED + 6, 0x8b8f92);
  const filed = new THREE.MeshStandardMaterial({ map: scraped(SEED + 7), transparent: true, depthWrite: false, roughness: 0.38, metalness: 0.45 });
  const gun = laser();
  const onTop = (part: THREE.Object3D) => {
    part.position.set(0, TUBE.y, TUBE.z);
    root.add(part);
  };
  onTop(laid(gun.painted, navy, 34));
  onTop(laid(gun.bare, bare, 20));
  root.add(laid([-13, 14].flatMap((x) => [box(2.4, 1.2, 9, x, TOP + 0.6, TUBE.z), box(2.4, 3.4, 1.8, x, TOP + 2, TUBE.z + 3.6), box(2.4, 3.4, 1.8, x, TOP + 2, TUBE.z - 3.6)]), paintedSteel(SEED + 8, 0x3a2c22), 20));
  const number = patch(-NUMBER.long / 2, NUMBER.long / 2, NUMBER.round, NUMBER.high / TUBE.radius, 0.03);
  onTop(new THREE.Mesh(number, new THREE.MeshStandardMaterial({ map: numbered(), transparent: true, roughness: 0.8, metalness: 0.05, depthWrite: false })));
  const marks = strokes(FILED_TO + 1.6);
  const work = new THREE.Mesh(joined(marks), filed);
  const each = marks[0].attributes.position.count;
  onTop(work);

  rack(root, navy, bare, filed);

  const clutter = new Clutter();
  toolbox(clutter, v(38, TOP, -1), 0.3);
  tools(clutter, v(25, TOP, -5), 5, 4, SEED);
  cableCoils(clutter, v(-62, 0, -28), 4);
  jerrycan(clutter, v(66, 0, -30), 0.4);
  // the gallery's far side: a dealer who has shut for the shift
  crateStack(clutter, v(-34, 0, 112), Math.PI, 3, 4, SEED + 11);
  crateStack(clutter, v(58, 0, 116), Math.PI + 0.1, 2, 3, SEED + 12);
  clutter.build(root);
  const slats = Array.from({ length: 24 }, (_, k) => box(44, 1.7, 0.8, 14, 1 + k * 2, 121 + (k % 2) * 0.3));
  root.add(laid(slats, paintedSteel(SEED + 13, 0x4a5a52, ['CLOSED', 'BAY 14']), 60), laid([box(3, 52, 4, -9.5, 26, 121), box(3, 52, 4, 37.5, 26, 121), box(50, 5, 5, 14, 51, 121)], frame, 60));

  // the lamps: the shade over the counter on its cord, the tube over the rack, the gallery's
  const shade = lampshade(8, 6);
  shade.position.set(6, 49, -3);
  const lit = new THREE.MeshBasicMaterial({ color: 0xffd9a8, toneMapped: false });
  const cold = new THREE.MeshBasicMaterial({ color: 0xdfe8ff, toneMapped: false });
  root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12).translate(6, 47.6, -3), lit));
  root.add(new THREE.Mesh(tube(v(-24, 53.4, -34), v(24, 53.4, -34), 0.5), cold), laid([box(52, 1, 3, 0, 54.6, -34)], frame, 40));
  root.add(new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 5).translate(40, 54.4, 74), cold), laid([box(14, 1.2, 7, 40, 55.4, 74)], frame, 40));
  root.add(laid([...tubeRun(sagging(v(6, 56, -3), v(6, 52, -3), 0), 0.2, 2), ...tubeRun(sagging(v(-88, 52, 20), v(6, 55, -3), 7), 0.35, 12), ...tubeRun(sagging(v(6, 55, -3), v(88, 51, 30), 8), 0.35, 12)], paintedSteel(SEED + 14, 0x1c1c1c), 20));
  // the market's sign over the shutter opposite, the one light here somebody paid for
  root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(38, 9.5), Math.PI).translate(-44, 43, 119), new THREE.MeshBasicMaterial({ map: signTexture(t('MARKET'), '#4dffc8'), transparent: true, toneMapped: false })), laid([box(40, 0.8, 0.8, -44, 48.2, 120.4), ...[-60, -28].map((x) => box(0.8, 8, 0.8, x, 52, 120.4))], frame, 40));
  hangLamps(root, LAMPS, SPILLS);
  // what the gallery's lamp throws on the counter: gone the moment somebody stands before it
  const from = v(38, 53, 72);
  const across = new THREE.SpotLight(0xd8e4ff, 0, 190, 0.26, 0.6, 2);
  const full = intensityAt(2.2, from.distanceTo(v(0, 22, -2)));
  across.position.copy(from);
  across.target.position.set(0, 22, -2);
  root.add(across, across.target);

  root.userData.play = (t: number) => {
    across.intensity = full * galleryLight(t);
    work.geometry.setDrawRange(0, each * Math.max(0, Math.min(marks.length, Math.round((filedTo(t) - STROKES_FROM) / STROKE))));
  };
  const surfaces: Surface[] = [
    { y: 0, rect: [-hx, MIDDLE - hz, hx, MIDDLE + hz] },
    { y: TOP, rect: [-52, -8.5, 52, 8.5] },
  ];
  return (built = placed(root, STALL, surfaces));
}
