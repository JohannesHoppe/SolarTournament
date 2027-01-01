import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { cos, exp, sin } from '../detmath';
import { rotateX, rotateY, setFromAxisAngle, setFromEuler } from '../detthree';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { between } from '../view/film';
import { GLYPHS, stencilable, textWidth } from '../view/lettering';
import { boxUv } from '../view/surfaces';
import { canvas, pixelTexture, smokeTexture, toTexture } from '../view/textures';
import { hewn, hewnFace, sheetSteel } from './cladding';
import { Clutter, crate } from './clutter';
import { box, joined, laid, placed, roomSteel, tube } from './fittings';
import { IO_FALL, PATERA, PIT_FLOOR } from './io';
import { hangLamps, type Lamp } from './lamps';
import { Noise } from './noise';
import { createRock } from './rocks';

/**
 * The shore of the lava lake in Io's patera, where chapter 7 begins (docs/campaign/STORY.md, "How a
 * chapter begins"): a sulfur miner in his suit holds a tin over the lava on a long pole. He draws it
 * in and opens it: black. It lands on a heap of black tins. Behind him stands the board of the
 * miners' race with the bets on it; he lays his last coin beside LOT 7731, and hangs the next tin out.
 *
 * In a frame of its own (the shore's ground at the origin, the world's axes, the lake towards -x);
 * everything that moves is a function of the film's time.
 */
const SEED = 7707;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** How high the shore's rock lies over the patera's floor (units, 1.7 m), and the lava below it (units, in the scene's frame; the lake lies 1 m over the floor, see world/flux). */
const SHELF = 34;
export const LAVA = -13;
/** The shore, just beyond the lake's rim (it reaches 850 m from the patera's middle). */
export const SHORE = v(PATERA.x + 17090, PIT_FLOOR + SHELF, PATERA.z);
export const onShore = (at: THREE.Vector3) => at.clone().add(SHORE);

/** How wide the lava before the shore reaches (units, its radius): from under the shelf across the whole lake. */
const POOL = 17500;

/** Where the miner stands, facing the lake; the crate at his right hand; the board and the heap behind his right shoulder (units). */
export const MINER = v(0, 0, 0);
const CRATE = { x: -8, z: -8.5, long: 10, deep: 9, top: 15.5 } as const;
export const TIN_ON_CRATE = v(-7, CRATE.top, -7);
const BOARD = { x: 11, z: -11.5, wide: 25, low: 18, high: 25 } as const;
export const HEAP = v(31, 0, -9);
/** The pole: the top of the forked post it lies on, its length, and how far of it lies behind the fork. */
const FORK = v(-20, 18, 2);
const POLE = 86;
const BUTT = 17.2;

/**
 * What happens when (s of the film): he lifts the tin off the lava; it is opened on the crate;
 * thrown away; it lands; the coin is laid down; the next tin hangs out there.
 */
export const LIFTS = 2.4;
export const ON_CRATE = 4.2;
export const OPENS = 5.4;
export const THROWN = 8.4;
export const LANDS = 9.6;
export const TURNS_ROUND = 10.4;
export const LAID = 13.6;
export const NEXT_TIN = 16;
export const DINNER_SECONDS = 20.5;

/** Who is bet on in the miners' race, and how many coins lie by each name (the race's own field, see campaign/missions, fluxTubeRace). */
export const BETS = [
  { name: 'PERIHELION', odds: '2:1', coins: 11 },
  { name: 'BRIMSTONE', odds: '4:1', coins: 6 },
  { name: 'CINDER', odds: '5:1', coins: 5 },
  { name: 'KADE', odds: '9:1', coins: 3 },
  { name: 'MOTH', odds: '9:1', coins: 2 },
  { name: 'LOT 7731', odds: '40:1', coins: 0 },
] as const;
const ROW = 3.15;
/** Where a name's coins lie, on the little shelf before its row (units). */
export const betSpot = (row: number) => v(BOARD.x - BOARD.wide / 2 + 3, BOARD.low + 2.1 + (BETS.length - 1 - row) * ROW, BOARD.z + 1.4);

/** The pole at `t`: where its butt is in his hand, and where its tip is over the lava. */
export function poleAt(t: number): { butt: THREE.Vector3; tip: THREE.Vector3 } {
  // the butt pressed down lifts the tin; hung out again it dips and settles
  const lifted = t < NEXT_TIN ? between(t, LIFTS, LIFTS + 1.2) : 1 - between(t, NEXT_TIN + 0.6, NEXT_TIN + 2.2);
  const lean = 0.32 - 0.26 * lifted + 0.008 * sin(t * 1.9);
  const way = v(-cos(lean), -sin(lean), 0);
  return { butt: FORK.clone().addScaledVector(way, -BUTT), tip: FORK.clone().addScaledVector(way, POLE - BUTT) };
}

/** Where the open tin is at `t` once it is thrown (units), on the heap from LANDS on: thrown the way Io lets things fall. */
export function thrownAt(t: number): THREE.Vector3 {
  const rest = HEAP.clone().add(v(-1, 9.4, 1.5));
  const [flight, own] = [LANDS - THROWN, Math.min(LANDS, t) - THROWN];
  const from = TIN_ON_CRATE.clone().add(v(2, 6, 1));
  const at = from.clone().lerp(rest, own / flight);
  at.y += (IO_FALL / 2) * own * (flight - own);
  return at;
}

/** His right wrist (units), and how much of the arm goes there: on the pole's butt, at the tin's ring, the throw, the coin. */
const RING = TIN_ON_CRATE.clone().add(v(1.4, 5.4, 2));
const PULLED = v(-3.5, 25.5, -8);
const FLUNG = v(8, 26, -8);
const POCKET = v(5, 20, -4);
const COIN = betSpot(5).add(v(1.1, 1.6, 3.4));
export function wristOf(t: number): { at: THREE.Vector3; share: number } {
  const keys: readonly (readonly [number, THREE.Vector3])[] = [[OPENS - 0.8, RING], [OPENS, RING], [OPENS + 0.6, PULLED], [THROWN - 0.7, RING], [THROWN, FLUNG], [TURNS_ROUND, POCKET], [LAID - 1.1, POCKET], [LAID - 0.1, COIN], [LAID + 0.25, COIN], [LAID + 1.2, POCKET]];
  if (t < ON_CRATE || t >= NEXT_TIN) return { at: poleAt(t).butt.add(v(0.6, 1.4, -1.2)), share: 1 };
  let k = 0;
  while (k < keys.length - 2 && t >= keys[k + 1][0]) k++;
  return { at: keys[k][1].clone().lerp(keys[k + 1][1], between(t, keys[k][0], keys[k + 1][0])), share: 1 };
}

/** Which way he stands (rad about y): at the lake, and at the board from TURNS_ROUND on. */
export const minerFacing = (t: number) => (t < TURNS_ROUND - 0.6 || t >= NEXT_TIN ? -Math.PI / 2 : -Math.PI / 2 - (Math.PI / 2) * between(t, TURNS_ROUND - 0.6, TURNS_ROUND + 0.5));

/** The film's cameras, in the scene's frame, each standing still: low along the shore; into the tin; the heap and the board; the coin; and the shore again. */
const ALONG = { from: v(-52, 22, -76), at: v(-20, 15, 0) } as const;
export const DINNER_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: ON_CRATE, ...ALONG },
  { seconds: THROWN - 0.3 - ON_CRATE, from: v(-19, 33, -17), at: v(-6.4, 17, -6.6) },
  { seconds: LAID - 1.4 - THROWN + 0.3, from: v(43, 30, 15), at: v(12, 23, -10) },
  { seconds: NEXT_TIN - LAID + 1.4, from: v(14, 30, 8), at: v(5.5, 25, -11) },
  { seconds: DINNER_SECONDS - NEXT_TIN, ...ALONG },
];

/** The signs a hand writes with slanting strokes, where the stencils build them of upright bars alone (from x, y to x, y in a box 4 wide and 6 high, y down). */
const BY_HAND: Readonly<Record<string, readonly (readonly [number, number, number, number])[]>> = {
  '0': [[2, 0, 0.6, 1.8], [0.6, 1.8, 0.6, 4.2], [0.6, 4.2, 2, 6], [2, 6, 3.4, 4.2], [3.4, 4.2, 3.4, 1.8], [3.4, 1.8, 2, 0]],
  '1': [[2.1, 0, 2.1, 6]],
  '5': [[3.4, 0.2, 0.7, 0.2], [0.7, 0.2, 0.6, 2.7], [0.6, 2.7, 2.4, 2.4], [2.4, 2.4, 3.5, 4], [3.5, 4, 2.4, 5.8], [2.4, 5.8, 0.5, 5.6]],
  '7': [[0.4, 0.2, 3.5, 0.2], [3.5, 0.2, 1.4, 6]],
  '9': [[3.4, 1.6, 2, 0.1], [2, 0.1, 0.6, 1.6], [0.6, 1.6, 2, 3.2], [2, 3.2, 3.4, 1.6], [3.4, 1.6, 2.2, 6]],
  A: [[0.3, 6, 2, 0], [2, 0, 3.7, 6], [0.9, 4, 3.1, 4]],
  D: [[0.5, 0, 0.5, 6], [0.5, 0.1, 2.4, 0.5], [2.4, 0.5, 3.5, 2], [3.5, 2, 3.5, 4], [3.5, 4, 2.4, 5.6], [2.4, 5.6, 0.5, 6]],
  K: [[0.5, 0, 0.5, 6], [3.5, 0, 0.5, 3.3], [1.4, 2.5, 3.6, 6]],
  M: [[0.4, 6, 0.4, 0], [0.4, 0, 2, 3], [2, 3, 3.6, 0], [3.6, 0, 3.6, 6]],
  N: [[0.5, 6, 0.5, 0], [0.5, 0, 3.5, 6], [3.5, 6, 3.5, 0]],
  R: [[0.5, 0, 0.5, 6], [0.5, 0.3, 2.6, 0.3], [2.6, 0.3, 3.5, 1.6], [3.5, 1.6, 2.6, 3.1], [2.6, 3.1, 0.5, 3.1], [1.6, 3.1, 3.6, 6]],
};

const LAMPS: readonly Lamp[] = [
  // his work lamp, on the board's own post
  { at: [BOARD.x + 6, BOARD.low + BOARD.high + 9, BOARD.z + 17], aim: [BOARD.x - 2, 24, BOARD.z], color: 0xffe2b8, level: 1.5, angle: 0.8, penumbra: 0.8, soft: 6, reach: 120, rank: 0 },
  // one clamped low beside the board for the names and the coins by them, one over the crate for his hands
  { at: [BOARD.x + 17, BOARD.low + 20, BOARD.z + 26], aim: [BOARD.x - 9, 21, BOARD.z], color: 0xffd9a4, level: 1.5, angle: 0.5, penumbra: 0.9, soft: 6, reach: 90, rank: 1, housing: { look: 'stand', off: BOARD.low + 20 } },
  { at: [-18, 44, -17], aim: [CRATE.x + 2, CRATE.top + 5, CRATE.z + 2], color: 0xffe2b8, level: 2, angle: 0.55, penumbra: 0.9, soft: 6, reach: 90, rank: 2, housing: { look: 'stand', off: 44 } },
];

/** The crust before the shore: dark plates, the lava showing through the cracks between them, as fine as one sees it from a few meters off. Wraps every way. */
function crust(): THREE.Texture {
  const [veins, fine] = [new Noise(SEED), new Noise(SEED + 1)];
  const size = 512;
  const map = pixelTexture(size, (x, y, rgb) => {
    // laid round two circles, so its edges meet
    const [a, b] = [(x / size) * Math.PI * 2, (y / size) * Math.PI * 2];
    const [p, q, r, s] = [cos(a), sin(a), cos(b), sin(b)];
    const ridge = veins.fractal(p * 2.2 + r * 1.3, q * 2.2 - s * 1.3, r * 2.2 + s * 0.7 + q, 4, true);
    const glow = Math.min(1, Math.max(0, (ridge - 0.66) * 6));
    const plate = 0.035 + 0.05 * Math.max(0, fine.fractal(p * 6 + s, q * 6 + r, s * 6, 3));
    rgb[0] = plate + glow * 1;
    rgb[1] = plate * 0.6 + glow * glow * 0.42;
    rgb[2] = plate * 0.5 + glow * glow * glow * 0.12;
  });
  map.anisotropy = 8;
  return map;
}

/** The board: names, odds and the miners' chalk on a sheet painted black. */
function boardTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(800, 800);
  const r = new Randomizer(SEED + 4);
  g.fillStyle = '#17191a';
  g.fillRect(0, 0, 800, 800);
  // chalk wiped off many times over
  for (let k = 0; k < 60; k++) {
    g.fillStyle = `rgba(200, 200, 190, ${r.range(0.01, 0.035)})`;
    g.save();
    g.translate(r.range(0, 800), r.range(0, 800));
    g.rotate(r.range(-0.4, 0.4));
    g.fillRect(-140, -22, r.range(120, 300), r.range(20, 50));
    g.restore();
  }
  // written by hand in capitals, every stroke of them drawn twice and none of them straight
  const chalk = (text: string, x: number, y: number, size: number, tint: string, wide = 800) => {
    const said = stencilable(text) ? text : text.normalize('NFD').replace(/[^A-Z0-9: -]/g, '');
    const unit = Math.min(size / 6, wide / textWidth(said));
    g.save();
    g.translate(x, y - unit * 3);
    g.rotate(r.range(-0.025, 0.025));
    g.strokeStyle = tint;
    g.lineCap = 'round';
    let at = 0;
    for (const char of said) {
      const drop = r.range(-0.35, 0.35);
      const strokes = BY_HAND[char] ?? (GLYPHS[char] ?? []).map(([gx, gy, w, h]) => (w > h ? [gx, gy + h / 2, gx + w, gy + h / 2] : [gx + w / 2, gy, gx + w / 2, gy + h]) as [number, number, number, number]);
      for (const [ax, ay, bx, by] of strokes) {
        for (const way of [0, 1]) {
          const off = () => r.range(-0.28, 0.28);
          g.lineWidth = unit * r.range(0.35, 0.6);
          g.globalAlpha = way ? 0.5 : 0.9;
          g.beginPath();
          g.moveTo((at + ax + off()) * unit, (ay + drop + off()) * unit);
          g.quadraticCurveTo((at + (ax + bx) / 2 + off()) * unit, ((ay + by) / 2 + drop + off()) * unit, (at + bx + off()) * unit, (by + drop + off()) * unit);
          g.stroke();
        }
      }
      at += textWidth(char) + 1;
    }
    g.restore();
  };
  g.textBaseline = 'middle';
  chalk(t('RACE TODAY'), 60, 62, 78, '#ffc04a', 680);
  const per = 800 / BOARD.high;
  BETS.forEach(({ name, odds }, row) => {
    const y = 800 - (betSpot(row).y - BOARD.low + 0.9) * per;
    chalk(name, 190, y, 60, '#e8e6da', 400);
    chalk(odds, 640, y, 56, '#e8e6da', 140);
  });
  // the chalk rubbed thin again
  for (let k = 0; k < 9000; k++) {
    g.fillStyle = `rgba(23, 25, 26, ${r.range(0.2, 0.7)})`;
    g.fillRect(r.range(0, 800), r.range(0, 800), 2, 2);
  }
  return toTexture(element);
}

const TIN = { radius: 1.9, high: 2.6 } as const;
/** A tin's wall with its two rims, standing on the origin, open on top. */
const can = () => [
  new THREE.CylinderGeometry(TIN.radius, TIN.radius, TIN.high, 28, 1, true).translate(0, TIN.high / 2, 0).toNonIndexed(),
  ...[0, TIN.high].map((y) => rotateX(new THREE.TorusGeometry(TIN.radius, 0.12, 6, 28), Math.PI / 2).translate(0, y, 0).toNonIndexed()),
  rotateX(new THREE.CircleGeometry(TIN.radius, 28), -Math.PI / 2).translate(0, 0.1, 0).toNonIndexed(),
];
/** Its lid with the ring to pull it by, its middle at the origin. */
const lid = () => [new THREE.CylinderGeometry(TIN.radius - 0.05, TIN.radius - 0.05, 0.08, 28).toNonIndexed(), rotateX(new THREE.TorusGeometry(0.55, 0.09, 6, 18), Math.PI / 2 - 0.4).translate(0.7, 0.3, 0).toNonIndexed()];

/** What is left of the dinner: a crust burnt hard, cracked into lumps. */
function burnt(): THREE.BufferGeometry {
  const r = new Randomizer(SEED + 6);
  const lumps = Array.from({ length: 13 }, (_, k) => {
    const a = k * 2.4;
    const out = 0.42 * Math.sqrt(k);
    const lump = rotateY(new THREE.IcosahedronGeometry(r.range(0.42, 0.62), 1), r.range(0, 6)).scale(1, 0.55, 1.25);
    return lump.translate(cos(a) * Math.min(1.35, out), TIN.high - 0.75 + r.range(-0.08, 0.1), sin(a) * Math.min(1.35, out));
  });
  return joined([...lumps, rotateX(new THREE.CircleGeometry(TIN.radius - 0.1, 24), -Math.PI / 2).translate(0, TIN.high - 0.85, 0).toNonIndexed()]);
}

/** The last of it that burns: a few specks between the lumps. */
function embers(): THREE.BufferGeometry {
  const r = new Randomizer(SEED + 8);
  return joined(Array.from({ length: 9 }, (_, k) => new THREE.IcosahedronGeometry(r.range(0.1, 0.2), 1).translate(cos(k * 2.1 + 0.6) * r.range(0.3, 1.4), TIN.high - 0.52, sin(k * 2.1 + 0.6) * r.range(0.3, 1.4))));
}

let built: THREE.Group | null = null;

/** The shore, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` puts the lid and the coin into the miner's hand. */
export function dinner(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const r = new Randomizer(SEED + 2);
  const steel = roomSteel(SEED, 0x6d6256);
  const soot = new THREE.MeshStandardMaterial({ color: 0x4e443a, roughness: 0.62, metalness: 0.55, side: THREE.DoubleSide });

  // the shore: broken rock down to the lava, and blocks of it lying along the edge
  const ground = rotateX(hewnFace(260, 460, 5, SEED, 5), -Math.PI / 2).translate(102, 0, 0);
  const cliff = rotateY(hewnFace(460, 44, 7, SEED + 1, 5), -Math.PI / 2).translate(-30, -22, 0);
  root.add(new THREE.Mesh(joined([ground, cliff]), hewn(SEED, 0x57483a)));
  for (let k = 0; k < 46; k++) {
    const rock = createRock(k % 6, 3, true);
    const z = -210 + k * 9.4 + r.range(-4, 4);
    const size = r.range(5, 13) * (Math.abs(z) < 34 ? 0.45 : 1);
    rock.geometry.computeBoundingSphere();
    rock.scale.setScalar(size / rock.geometry.boundingSphere!.radius);
    rock.position.set(-31 + r.range(-7, 7), -size * 0.35 + r.range(-5, 0), z);
    setFromEuler(rock.quaternion, r.range(0, 6), r.range(0, 6), r.range(0, 6));
    root.add(rock);
  }
  // the lava before it, out to the far shore: the lake's own crust is drawn to be flown over, and seen flat across it is one glowing bar
  const pool = new THREE.CircleGeometry(POOL, 160).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1));
  const spots = pool.attributes.position;
  const uv = pool.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, spots.getX(k) / 260, spots.getZ(k) / 260);
  const lava = new THREE.MeshBasicMaterial({ map: crust(), color: new THREE.Color(0xffffff).multiplyScalar(2.1), toneMapped: false });
  const lake = new THREE.Mesh(pool, lava);
  lake.position.set(1240 - POOL, LAVA, 0);
  root.add(lake);

  // the forked post, the pole and what hangs from it
  const post = [tube(v(FORK.x, -4, FORK.z), v(FORK.x, FORK.y - 2, FORK.z), 0.7, 12), ...[-1, 1].map((side) => tube(v(FORK.x, FORK.y - 2.2, FORK.z), v(FORK.x, FORK.y + 1.6, FORK.z + side * 1.8), 0.45, 10))];
  const legs = [-1, 1].flatMap((side) => [tube(v(BOARD.x + (side * BOARD.wide) / 2.3, -2, BOARD.z - 1), v(BOARD.x + (side * BOARD.wide) / 2.3, BOARD.low + BOARD.high, BOARD.z - 1), 0.6, 10), tube(v(BOARD.x + (side * BOARD.wide) / 2.3, 0, BOARD.z - 13), v(BOARD.x + (side * BOARD.wide) / 2.3, BOARD.low + 14, BOARD.z - 1), 0.45, 10)]);
  const mast = [tube(v(BOARD.x + 6, BOARD.low + BOARD.high - 4, BOARD.z - 1), v(BOARD.x + 6, BOARD.low + BOARD.high + 9, BOARD.z - 1), 0.5, 10), tube(v(BOARD.x + 6, BOARD.low + BOARD.high + 9, BOARD.z - 1), v(BOARD.x + 6, BOARD.low + BOARD.high + 9.6, BOARD.z + 16), 0.4, 10)];
  const shelves = BETS.map((_, row) => box(4.4, 0.25, 2.4, betSpot(row).x, betSpot(row).y - 0.12, BOARD.z + 1.4));
  root.add(new THREE.Mesh(joined([...post, ...legs, ...mast, ...shelves, box(BOARD.wide + 1, BOARD.high + 1, 0.5, BOARD.x, BOARD.low + BOARD.high / 2, BOARD.z - 0.3)].map((part) => boxUv(part, 30))), steel));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.wide, BOARD.high), new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.92 }));
  board.position.set(BOARD.x, BOARD.low + BOARD.high / 2, BOARD.z);
  root.add(board, new THREE.Mesh(box(3, 0.6, 5, BOARD.x + 6, BOARD.low + BOARD.high + 8.8, BOARD.z + 17), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2b8).multiplyScalar(1.5), toneMapped: false })));

  const pole = new THREE.Mesh(boxUv(rotateX(new THREE.CylinderGeometry(0.42, 0.62, POLE, 14, 8), Math.PI / 2), 30), steel);
  // its chain, hanging straight down whatever the pole does
  const links = Array.from({ length: 6 }, (_, k) => rotateY(new THREE.TorusGeometry(0.34, 0.09, 6, 12), k % 2 ? Math.PI / 2 : 0).translate(0, -0.4 - k * 0.56, 0).toNonIndexed());
  const hanging = new THREE.Group();
  hanging.add(new THREE.Mesh(joined(links), soot), new THREE.Mesh(joined([...can(), ...lid().map((part) => part.translate(0, TIN.high, 0))].map((part) => part.translate(0, -3.6 - TIN.high, 0))), soot));
  root.add(pole, hanging);

  // the crate the tins come in, two of them left; the one on it, its lid, what is inside, and its breath
  const clutter = new Clutter();
  crate(clutter, v(CRATE.x, 0, CRATE.z), 0, CRATE.long, CRATE.top, CRATE.deep, 'olive', ['DINNER', '24 TINS']);
  clutter.build(root);
  const printed = sheetSteel(SEED + 5, 0x6a3325);
  root.add(laid([[-10.6, -11], [-6.2, -11.2]].flatMap(([x, z]) => [...can(), ...lid().map((part) => part.translate(0, TIN.high, 0))].map((part) => part.translate(x, CRATE.top, z))), printed, 12));
  // what still glows in it, out by the time it lies on the heap
  const alight = new THREE.MeshBasicMaterial({ toneMapped: false });
  const tin = new THREE.Group();
  tin.add(new THREE.Mesh(joined(can()), soot), new THREE.Mesh(burnt(), new THREE.MeshStandardMaterial({ color: 0x17110d, roughness: 0.95 })), new THREE.Mesh(embers(), alight));
  const top = new THREE.Mesh(joined(lid()), soot);
  root.add(tin, top);
  const puffs = Array.from({ length: 7 }, (_, k) => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture(), color: 0x4a4038, transparent: true, depthWrite: false }));
    root.add(puff);
    return { puff, way: v(cos(k * 2.4) * 0.5, 1, sin(k * 2.4) * 0.5) };
  });

  // the heap: every dinner that went the same way
  const heap: THREE.BufferGeometry[] = [];
  const [turn, at] = [new THREE.Quaternion(), new THREE.Matrix4()];
  for (let k = 0; k < 64; k++) {
    const layer = k < 34 ? 0 : k < 53 ? 1 : k < 61 ? 2 : 3;
    const reach = [12, 8, 4.5, 2][layer];
    const [a, out] = [r.range(0, Math.PI * 2), Math.sqrt(r.nextFloat()) * reach];
    setFromEuler(turn, r.range(1, 2.2), r.range(0, Math.PI * 2), r.range(-0.6, 0.6));
    at.compose(v(HEAP.x + cos(a) * out, 1.6 + layer * 2.5, HEAP.z + sin(a) * out), turn, v(1, 1, 1));
    heap.push(...can().map((part) => part.applyMatrix4(at)));
  }
  root.add(new THREE.Mesh(joined(heap), soot));

  // the bets
  const brass = new THREE.MeshStandardMaterial({ color: 0xd6a548, roughness: 0.3, metalness: 0.9 });
  const coin = () => new THREE.CylinderGeometry(0.72, 0.72, 0.17, 28).toNonIndexed();
  const stacks = BETS.flatMap(({ coins }, row) => Array.from({ length: coins }, (_, k) => coin().translate(betSpot(row).x - 1.1 + 1.5 * (k % 2) + r.range(-0.1, 0.1), betSpot(row).y + 0.1 + Math.floor(k / 2) * 0.18, BOARD.z + 1.5 + r.range(-0.1, 0.1))));
  const last = new THREE.Mesh(coin(), brass);
  root.add(new THREE.Mesh(joined(stacks), brass), last);

  // the lake's light, from below
  const glow = new THREE.PointLight(0xff6a1e, 0, 900, 1.6);
  glow.position.set(-62, -5, -14);
  root.add(glow);
  hangLamps(root, LAMPS);

  const way = new THREE.Vector3();
  root.userData.play = (t: number) => {
    const { butt, tip } = poleAt(t);
    pole.position.copy(butt).add(tip).multiplyScalar(0.5);
    pole.quaternion.setFromUnitVectors(v(0, 0, 1), way.subVectors(butt, tip).normalize());
    hanging.position.copy(tip).x += 1;
    setFromAxisAngle(hanging.quaternion, v(0, 0, 1), 0.05 * sin(t * 2.3));
    // the tin on the crate is the one that hung there, until it lies on the heap
    hanging.visible = t < ON_CRATE || t >= NEXT_TIN;
    tin.visible = !hanging.visible || t >= NEXT_TIN;
    top.visible = t >= ON_CRATE && t < THROWN;
    tin.position.copy(t < THROWN ? TIN_ON_CRATE : thrownAt(t));
    setFromEuler(tin.quaternion, t < THROWN ? 0 : 7.6 * Math.min(1, (t - THROWN) / (LANDS - THROWN)), 0.6, 0);
    top.position.copy(TIN_ON_CRATE).y += TIN.high;
    alight.color.setRGB(1, 0.22, 0.04).multiplyScalar(0.03 + 0.85 * exp(-0.55 * Math.max(0, t - OPENS)));
    top.quaternion.identity();
    last.visible = t >= LAID - 1.2;
    last.position.copy(betSpot(5)).y += 0.1;
    last.quaternion.identity();
    for (const { puff, way: out } of puffs) {
      // nothing holds it together out here: a breath, thinner at once
      const age = t - OPENS;
      puff.visible = age > 0 && age < 1.6;
      puff.position.copy(TIN_ON_CRATE).addScaledVector(out, 2 + 9 * age);
      puff.scale.setScalar(3 + 13 * Math.max(0, age));
      puff.material.opacity = 0.5 * exp(-2.8 * Math.max(0, age));
    }
    glow.intensity = 5200 * (1 + 0.05 * sin(t * 2.1) + 0.03 * sin(t * 5.3));
  };
  const [thumb, finger] = [new THREE.Vector3(), new THREE.Vector3()];
  root.userData.hold = (t: number, grip: THREE.Object3D) => {
    const pinch = root.worldToLocal(gripOf(grip, finger));
    if (t >= OPENS && t < THROWN) {
      // by the ring it was pulled open with
      setFromEuler(top.quaternion, 1.1, 0.4, 0.3);
      top.position.copy(pinch).sub(thumb.set(0.9, 0.45, 0).applyQuaternion(top.quaternion));
    }
    if (last.visible && t < LAID) last.position.copy(pinch);
  };
  return (built = placed(root, SHORE, [{ y: 0, rect: [-20, -40, 60, 30] }]));
}
