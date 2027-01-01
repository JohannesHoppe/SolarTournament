import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ, setFromEuler } from '../detthree';
import { t } from '../i18n/i18n';
import { between } from '../view/film';
import { printedLine, printedSheet } from '../view/paper';
import { screenTexture } from '../view/surfaces';
import { cladUv, painted } from './cladding';
import { coat } from './clinic';
import { Clutter, crateStack, jerrycan } from './clutter';
import { box, deckPlate, FACING_X, FURNITURE_TILE, joined, laid, lampshade, mug, pad, pipeRun, placed, RIB_DEPTH, roomSteel, roomWalls, tube, tubeRun, type Wall, wallTrim } from './fittings';
import { hangLamps, type Lamp } from './lamps';

/**
 * The change of shift at the depot in Haumea's ring, where chapter 16 begins (docs/campaign/
 * STORY.md, "How a chapter begins"): the keeper gives the next one the key and the cup. The next
 * one is himself, thirty years younger, printed an hour ago. There is one load of fuel left, and
 * whoever wins tonight's race gets it. Then the old one lies down on the bed the young one came
 * from, and the ring passes over it.
 *
 * In a frame of its own (the floor at y 0, the two facing each other along x); what moves is a
 * function of the film's time.
 */
const SEED = 16160;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const AT = v(9000, 26000, -9000);
export const inDepot = (at: THREE.Vector3) => at.clone().add(AT);
/** Half the room's width, height and depth (units: 6 m by 3 m by 4.8 m). */
export const HALF = v(60, 30, 48);

/** Where the keeper stands, and the one who takes over; where that one stands behind the bed later. */
export const KEEPER_AT = v(-6, 0, 0);
export const RELIEF_AT = v(9.5, 0, 0);
export const BESIDE = v(-24, 0, -33);
/** The print bed: its middle, its half length and half width, how high it is. The ring runs along it from its foot, at +x, to its head. */
export const BED = { x: -31, z: -19, long: 23, wide: 8, top: 13 } as const;
const TABLE = { x: -3, z: 13.5, wide: 15, deep: 8, top: 17.5 } as const;

/** What happens when (s of the film): the key given, hung at his belt; the cup taken and given; he asks for the fuel, is told; the old one lies there; is asked, and answers; the ring runs over him; the young one alone; he drinks; the end. */
export const GIVES_KEY = 2.4;
export const BELTED = 3.8;
export const TAKES_CUP = 4.7;
export const GIVES_CUP = 6;
export const ASKS_FUEL = 7.2;
export const ONE_LOAD = 8.8;
export const LIES_DOWN = 12.2;
export const HOW_LONG = 12.8;
export const THIRTY = 14.4;
export const RING_RUNS = 17.2;
export const ALONE = 20.2;
export const DRINKS = 21.2;
export const SHIFT_SECONDS = 23.2;

type Reach = { at: THREE.Vector3; share: number };
/** The wrist eased from one place to the next, `keys` in the order of their times. */
function along(keys: readonly (readonly [number, THREE.Vector3])[], time: number): THREE.Vector3 {
  let k = 0;
  while (k < keys.length - 2 && time >= keys[k + 1][0]) k++;
  return keys[k][1].clone().lerp(keys[k + 1][1], between(time, keys[k][0], keys[k + 1][0]));
}

/** The keeper's right wrist (units): the key held out, the cup off the table and held out, down again. */
export function keeperHand(time: number): Reach {
  const [low, out, cup] = [v(-3.6, 20.4, 4.6), v(-1.6, 23.6, 1.4), v(-3.6, 20.6, 8.6)];
  const keys = [[0, low], [GIVES_KEY - 1, low], [GIVES_KEY, out], [GIVES_KEY + 0.6, out], [TAKES_CUP, cup], [TAKES_CUP + 0.2, cup], [GIVES_CUP, out], [GIVES_CUP + 0.6, out], [GIVES_CUP + 1.5, low]] as const;
  return { at: along(keys, time), share: time < LIES_DOWN ? 1 : 0 };
}

/** Where a wrist is `ahead`, to the `right` and `up` of whoever stands at `at` facing `yaw`. */
const before = (at: THREE.Vector3, yaw: number, right: number, up: number, ahead: number) => v(at.x + ahead * sin(yaw) - right * cos(yaw), up, at.z + ahead * cos(yaw) + right * sin(yaw));

/** Where the young one stands and which way he faces: before the old one; behind the bed; at last where the old one stood. */
export function reliefStands(time: number): { at: THREE.Vector3; yaw: number } {
  if (time < LIES_DOWN) return { at: RELIEF_AT, yaw: -Math.PI / 2 };
  if (time < ALONE) return { at: BESIDE, yaw: 0 };
  return { at: KEEPER_AT, yaw: Math.PI / 2 };
}

/** The young one's right wrist (units): taking the key, at his belt, taking the cup, the cup before his chest and at his mouth. */
export function reliefHand(time: number): Reach {
  const { at, yaw } = reliefStands(time);
  const [chest, belt, mouth] = [before(at, yaw, 1.6, 24.2, 6), before(at, yaw, 5.6, 19.8, 1.6), before(at, yaw, 0.8, 28.4, 4.4)];
  if (time >= ALONE) return { at: along([[ALONE, chest], [DRINKS - 0.7, chest], [DRINKS, mouth], [DRINKS + 0.7, mouth], [SHIFT_SECONDS, chest]], time), share: 1 };
  if (time >= LIES_DOWN) return { at: chest, share: 1 };
  const takes = v(5.2, 23.8, -0.2);
  return { at: along([[0, belt], [GIVES_KEY - 0.9, belt], [GIVES_KEY, takes], [GIVES_KEY + 0.6, takes], [BELTED, belt], [GIVES_CUP - 0.9, belt], [GIVES_CUP, takes], [GIVES_CUP + 0.6, takes], [GIVES_CUP + 1.3, chest]], time), share: 1 };
}

/** The old one's heels and how he is turned: standing before the young one, then flat on his back on the bed, his head at -x; gone once the ring has passed. */
export function keeperLies(time: number): { at: THREE.Vector3; turn: THREE.Quaternion } {
  const turn = new THREE.Quaternion();
  if (time < LIES_DOWN) return { at: KEEPER_AT, turn: setFromEuler(turn, 0, Math.PI / 2, 0) };
  // his front up, his head to -x
  turn.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(0, 0, -1), v(-1, 0, 0), v(0, 1, 0)));
  return { at: time < ALONE ? v(BED.x + 17, BED.top + 3, BED.z) : v(0, -4000, 0), turn };
}

/** Where they look. */
const GAUGE = v(6, 38, -HALF.z + 1);
const faceOf = (at: THREE.Vector3) => v(at.x, 32, at.z);
export function keeperGaze(time: number): THREE.Vector3 {
  if (time >= LIES_DOWN) return time > HOW_LONG + 0.8 && time < RING_RUNS - 0.6 ? faceOf(BESIDE) : v(BED.x - 8, 90, BED.z);
  if (time > TAKES_CUP - 0.7 && time < TAKES_CUP + 0.4) return v(TABLE.x, TABLE.top, TABLE.z - 2);
  return time > ONE_LOAD - 0.3 ? GAUGE.clone() : faceOf(RELIEF_AT);
}
export function reliefGaze(time: number): THREE.Vector3 {
  if (time >= ALONE) return time > DRINKS - 0.6 && time < DRINKS + 0.9 ? v(40, 31, 4) : v(60, 32, 6);
  if (time >= LIES_DOWN) return v(BED.x - 13, BED.top + 4, BED.z);
  if (time > GIVES_KEY - 0.4 && time < BELTED - 0.4) return v(2, 23, 0);
  return time > ONE_LOAD ? GAUGE.clone() : faceOf(KEEPER_AT);
}

/** Where the bed's ring stands at `time` (x, units): at the foot, and along him to the head. */
export const ringAt = (time: number) => BED.x + BED.long - 1 - (2 * BED.long - 4) * between(time, RING_RUNS, ALONE - 0.2);

/** The film's cameras, each standing still: the board of the keepers; the two of them; their hands and the cup; past the old one at the young one's face; the gauge; the bed; the young one alone. */
export const SHIFT_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: 1.5, from: v(16, 37, -17), at: v(17.5, 37.2, -HALF.z) },
  { seconds: 2.6, from: v(4, 32, 40), at: v(1, 26.5, 0) },
  { seconds: 2.7, from: v(8, 32, 26), at: v(0.4, 25.5, 2.4) },
  { seconds: ONE_LOAD - 0.2 - 6.8, from: v(-17, 34, 15), at: v(8, 31, -1) },
  { seconds: LIES_DOWN - ONE_LOAD + 0.2, from: v(3, 36, -13), at: v(11, 37.5, -HALF.z) },
  { seconds: ALONE - LIES_DOWN, from: v(-2, 37, 12), at: v(-31, 20, -21) },
  { seconds: SHIFT_SECONDS - ALONE, from: v(20, 34, 31), at: v(-12, 22, -7) },
];

/** The bulb of the lamp that hangs over the two of them (units). */
const PENDANT = v(1, 44, 3);
const LAMPS: readonly Lamp[] = [
  // the one hung over the two of them; a cold one over the bed; what is left of the third
  { at: [PENDANT.x, PENDANT.y, PENDANT.z], aim: [1, 14, 5], color: 0xffd6a0, level: 1.9, angle: 1, penumbra: 0.85, soft: 6, reach: 130, rank: 0, air: 1.4e-4, wide: 0.45 },
  { at: [-26, 57, -10], aim: [-31, 12, -21], color: 0xcfe2ff, level: 1.7, angle: 0.62, penumbra: 0.9, soft: 6, reach: 110, rank: 1, housing: { look: 'cage', off: 3 } },
  { at: [14, 57, -24], aim: [12, 37, -47], color: 0xffcf94, level: 1.2, angle: 0.75, penumbra: 0.95, reach: 80, housing: { look: 'spot', off: 3 } },
];

/** Light and nothing else, `by` times as bright as its color. */
const alight = (color: number, by: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(by), toneMapped: false });

/** The gauge's face: a third of a turn from empty to full, a red field at the empty end. */
const SWEEP = Math.PI * 0.75;
const gaugeFace = () =>
  printedSheet(512, 512, '#ded6c2', (g) => {
    g.translate(256, 256);
    g.lineWidth = 26;
    g.strokeStyle = '#a3241a';
    g.beginPath();
    g.arc(0, 0, 196, -Math.PI / 2 - SWEEP, -Math.PI / 2 - SWEEP + 0.42);
    g.stroke();
    g.fillStyle = g.strokeStyle = '#26221e';
    for (let k = 0; k <= 20; k++) {
      const a = -Math.PI / 2 - SWEEP + (k / 20) * 2 * SWEEP;
      const inner = k % 5 ? 184 : 160;
      g.lineWidth = k % 5 ? 5 : 10;
      g.beginPath();
      g.moveTo(cos(a) * inner, sin(a) * inner);
      g.lineTo(cos(a) * 214, sin(a) * 214);
      g.stroke();
    }
    g.font = '700 40px Michroma, sans-serif';
    g.textAlign = 'center';
    // over the pin, where the needle of an empty depot never lies; the figures in the gap below
    g.fillText(t('FUEL'), 0, -84, 230);
    g.font = '500 26px Michroma, sans-serif';
    g.fillText(t('loads'), 0, -44, 200);
    g.font = '700 30px Michroma, sans-serif';
    g.fillText('0', -62, 166);
    g.fillText('200', 62, 166);
  });

/** The board of who has kept this place, and how long; the last line is not closed. */
const keepers = () =>
  printedSheet(512, 640, '#2b3136', (g) => {
    g.fillStyle = '#d8cfb8';
    g.font = '700 38px Michroma, sans-serif';
    g.fillText(t('KEEPERS'), 40, 62, 430);
    g.fillRect(40, 96, 432, 3);
    g.font = '500 40px monospace';
    ['1   2494–2524', '2   2524–2554', '3   2554–'].forEach((row, k) => g.fillText(row, 48, 156 + k * 82, 420));
  });

/** Which hand has what: null, where it lies or hangs by itself. */
const keyWith = (now: number) => (now < GIVES_KEY + 0.35 ? 'keeper' : now < BELTED ? 'relief' : null);
const cupWith = (now: number) => (now < TAKES_CUP ? null : now < GIVES_CUP + 0.35 ? 'keeper' : 'relief');
/** Whether that hand has the cup at `now`: it closes round it, and takes the key between two fingers. */
export const hasCup = (who: 'keeper' | 'relief', now: number) => cupWith(now) === who;

/** How a hand has the cup: the fingers ahead round it, the palm to its side, the cup upright in the hollow; `yaw` which way whoever holds it faces. */
export const cupGrip = (yaw: number) => ({ how: 'fist', thick: 0.5, points: v(sin(yaw), 0.05, cos(yaw)), palm: v(cos(yaw), 0, -sin(yaw)) }) as const;
/** How it has the key: by its ring, the bit hanging. */
export const keyGrip = (yaw: number) => ({ how: 'pinch', thick: 0.2, points: v(sin(yaw), -0.25, cos(yaw)), palm: v(cos(yaw), -0.4, -sin(yaw)) }) as const;
/** The young one's mouth (see view/stage, Act.mouth): the cup's spout at his lips as he drinks. */
export function reliefMouth(time: number) {
  if (time < ALONE) return null;
  const near = between(time, DRINKS - 0.7, DRINKS) * (1 - between(time, DRINKS + 0.7, DRINKS + 1.4));
  return { open: 0.05 * near, near, held: v(0, -2.3, 0.5) };
}

let built: THREE.Group | null = null;

/** The depot's room, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` puts the key and the cup into the hand that has them. */
export function shift(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const top = HALF.y * 2;
  const steel = roomSteel(SEED + 1, 0x7f7a70);
  const bare = coat(SEED + 2, 0x9a9a94);

  root.add(laid([box(HALF.x * 2, 4, HALF.z * 2, 0, -2, 0)], deckPlate(SEED, 0x5c564c), 60));
  root.add(new THREE.Mesh(joined(roomWalls(HALF).map((part) => cladUv(part, top))), painted({ seed: SEED, upper: [134, 132, 124], lower: [128, 74, 38], under: [92, 94, 96], line: 20 / top, smoke: 0.45, damp: 0.35 })));
  root.add(new THREE.Mesh(cladUv(box(HALF.x * 2, 4, HALF.z * 2, 0, top + 2, 0), top), painted({ seed: SEED + 1, upper: [112, 110, 104], lower: [112, 110, 104], under: [84, 86, 88], line: 0, smoke: 0.6, damp: 0.4, ceiling: true })));
  const back: Wall = { along: 'x', at: -HALF.z, inward: 1, from: -HALF.x, to: HALF.x, height: top };
  const side: Wall = { along: 'z', at: -HALF.x, inward: 1, from: -HALF.z, to: HALF.z, height: top };
  root.add(laid([...wallTrim(back), ...wallTrim(side), ...pipeRun(back, 5, [2, 1.2, 0.7]), ...pipeRun(side, 6, [1.6, 0.9])], steel, FURNITURE_TILE));

  // the gauge at the end of its pipe, the needle on its pin; the board beside it
  // both on a sheet of steel screwed across the wall's ribs
  const wall = -HALF.z + RIB_DEPTH + 0.5;
  const radius = 6.4;
  root.add(laid([box(32, 20, 0.5, 13, 37.5, wall - 0.25)], bare, FURNITURE_TILE));
  root.add(laid([rotateX(new THREE.CylinderGeometry(radius + 0.7, radius + 0.7, 1.6, 64), Math.PI / 2).translate(GAUGE.x, GAUGE.y, wall + 0.8), ...tubeRun([v(GAUGE.x, GAUGE.y + radius, wall + 1), v(GAUGE.x, top - 5, wall + 1)], 0.8, 12)], steel, FURNITURE_TILE));
  root.add(new THREE.Mesh(new THREE.CircleGeometry(radius, 64).translate(GAUGE.x, GAUGE.y, wall + 1.66), new THREE.MeshStandardMaterial({ map: gaugeFace(), roughness: 0.55 })));
  const needle = laid([rotateZ(box(0.34, radius * 0.92, 0.16, 0, radius * 0.36, 0), 0), rotateX(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 24), Math.PI / 2)], coat(SEED + 3, 0x8c1c14), 12);
  needle.position.set(GAUGE.x, GAUGE.y, wall + 1.9);
  root.add(needle);
  const board = v(20.5, 37, wall + 0.8);
  root.add(laid([box(12.8, 15.8, 0.8, board.x, board.y, board.z)], steel, FURNITURE_TILE));
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(12, 15).translate(board.x, board.y, board.z + 0.44), new THREE.MeshStandardMaterial({ map: keepers(), roughness: 0.8 })));

  // the print bed: a padded slab on its machine, the rails, the ring on them, what it does on its side
  const white = coat(SEED + 4, 0xb9bcb8);
  root.add(laid([pad(BED.long * 2, 1.6, BED.wide * 2, 0.6).translate(BED.x, BED.top - 0.8, BED.z), pad(5.6, 2.1, 9, 0.9).translate(BED.x - 15.6, BED.top + 0.9, BED.z)], coat(SEED + 5, 0x4c5a60), 24));
  root.add(laid([box(BED.long * 2 - 3, BED.top - 3, BED.wide * 2 - 3, BED.x, (BED.top - 1.6) / 2, BED.z), box(5, BED.top + 7, BED.wide * 2 + 5, BED.x - BED.long - 1.4, (BED.top + 7) / 2, BED.z)], white, FURNITURE_TILE));
  root.add(laid([-1, 1].map((s) => tube(v(BED.x - BED.long, BED.top - 2, BED.z + s * (BED.wide + 1)), v(BED.x + BED.long, BED.top - 2, BED.z + s * (BED.wide + 1)), 0.5, 10)), bare, FURNITURE_TILE));
  const says = new THREE.Mesh(new THREE.PlaneGeometry(17, 3), new THREE.MeshStandardMaterial({ map: printedLine(t('PRINT / TAKE BACK'), { ink: '#d8cfb8', ground: '#2b3136', wide: 1020, high: 180, size: 0.36 }), roughness: 0.7 }));
  says.position.set(BED.x + 10, 7, BED.z + BED.wide - 1.4);
  root.add(says);
  const ring = new THREE.Group();
  // its nozzles, row by row along the inside of the arch
  const nozzles = Array.from({ length: 13 }, (_, k) => {
    const a = ((k + 1) / 14) * Math.PI;
    const [out, inn] = [BED.wide + 0.6, BED.wide - 1.2];
    return tube(v(0, sin(a) * out, cos(a) * out), v(0, sin(a) * inn, cos(a) * inn), 0.32, 8);
  });
  ring.add(laid(nozzles, bare, 10));
  const round = (tubeRadius: number, inward: number) => rotateY(new THREE.TorusGeometry(BED.wide + 1.4 - inward, tubeRadius, 12, 64, Math.PI), Math.PI / 2);
  ring.add(laid([round(1.1, 0), ...[-1, 1].map((s) => box(2.6, 3.2, 1.8, 0, -1, s * (BED.wide + 1.2)))], white, FURNITURE_TILE));
  // the light on either side of the nozzles, clear of them
  const glow = new THREE.Mesh(joined([-0.8, 0.8].map((x) => round(0.22, 1).translate(x, 0, 0))), alight(0xbfe6f2, 1));
  ring.add(glow);
  ring.position.set(0, BED.top - 0.6, BED.z);
  root.add(ring);

  // what the printer runs on: hoses from its ring's shoe into the head block, the bottles of gas and of what bodies are made of, its panel
  const hose = (from: THREE.Vector3, to: THREE.Vector3, drop: number) => tubeRun(Array.from({ length: 9 }, (_, k) => from.clone().lerp(to, k / 8).add(v(0, -drop * sin((k / 8) * Math.PI), 0))), 0.42, 10);
  const headBlock = BED.x - BED.long - 1.4;
  root.add(laid([-3, 0, 3].flatMap((z, k) => hose(v(headBlock - 2.4, BED.top + 3, BED.z + z), v(headBlock - 1.4 + k * 1.2, 21, BED.z - 16 - k * 3), 5 + k)), coat(SEED + 9, 0x23211f), 10));
  [0x7a2f22, 0x54605a, 0x8a7a48].forEach((paint, k) => {
    const [x, z] = [headBlock - 1 + k * 1.2, BED.z - 13 - k * 5.4];
    root.add(laid([new THREE.LatheGeometry([[0, 0], [2.3, 0], [2.4, 0.4], [2.4, 18], [1.9, 20.2], [0.8, 21.2], [0.8, 22.4], [0, 22.4]].map(([a, b]) => new THREE.Vector2(a, b)), 32).translate(x, 0, z).toNonIndexed()], coat(SEED + 10 + k, paint), 16));
  });
  root.add(laid([box(1.2, 5.4, 7.4, headBlock + 3.1, BED.top + 3.6, BED.z)], steel, FURNITURE_TILE));
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.4).applyMatrix4(FACING_X).translate(headBlock + 4.1, BED.top + 3.7, BED.z), new THREE.MeshBasicMaterial({ map: screenTexture(['KEEPER 4', '100 %', 'NEXT: 2614'], '#7fd6ff'), color: 0x8a8a8a })));

  // the lamp over the two of them, on its cord
  const shade = lampshade(4.8, 3.6, 0xffd6a0);
  shade.position.copy(PENDANT).add(v(0, 1.2, 0));
  root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).translate(PENDANT.x, PENDANT.y, PENDANT.z), alight(0xffd6a0, 1.6)), laid([tube(v(PENDANT.x, PENDANT.y + 2.8, PENDANT.z), v(PENDANT.x, top, PENDANT.z), 0.2, 8)], coat(SEED + 9, 0x23211f), 10));

  // the table with the kettle's ring and the cup's place, the heater that sticks, what stands about in a depot
  const wood = coat(SEED + 6, 0x5e4a34);
  root.add(laid([box(TABLE.wide, 1, TABLE.deep, TABLE.x, TABLE.top - 0.5, TABLE.z)], wood, 30));
  root.add(laid([-1, 1].flatMap((sx) => [-1, 1].map((sz) => tube(v(TABLE.x + sx * (TABLE.wide / 2 - 1), 0, TABLE.z + sz * (TABLE.deep / 2 - 1)), v(TABLE.x + sx * (TABLE.wide / 2 - 1), TABLE.top - 1, TABLE.z + sz * (TABLE.deep / 2 - 1)), 0.45, 8))), bare, FURNITURE_TILE));
  const clutter = new Clutter();
  crateStack(clutter, v(44, 0, -34), 0.05, 2, 3, SEED + 7);
  jerrycan(clutter, v(30, 0, -40), 0.4);
  jerrycan(clutter, v(35, 0, -38), -0.3);
  clutter.build(root);

  // the key on its ring with a brass tag and the hook it hangs from a belt by, and the only cup
  const key = laid([
    rotateX(new THREE.TorusGeometry(1.1, 0.14, 8, 32), 0), tube(v(0, -1.1, 0), v(0, -4.6, 0), 0.24, 10), box(1.1, 0.4, 0.2, 0.5, -4.4, 0), box(0.8, 0.4, 0.2, 0.4, -3.7, 0), box(1.3, 1.9, 0.12, -1, -2.2, 0.2),
    ...tubeRun([v(0, 1, 0.3), v(0.5, 1.9, 0), v(0, 3, -0.6), v(-0.5, 1.9, -0.4), v(0, 1, -0.3)], 0.16),
  ], bare, 12);
  key.scale.setScalar(0.62);
  const cup = laid(mug(v(0, 0, 0)), coat(SEED + 8, 0xb8412c), 12);
  cup.name = 'cup';
  root.add(key, cup);
  hangLamps(root, LAMPS);

  const fingers = new THREE.Vector3();
  /** Puts what `who` has into the fingers at `grip`. */
  const give = (now: number, who: 'keeper' | 'relief', grip: THREE.Vector3) => {
    if (keyWith(now) === who) key.position.copy(grip).add(v(0, -0.68, 0));
    if (cupWith(now) === who) {
      cup.position.copy(grip).add(v(0, -1, 0));
      // its handle away from the palm
      setFromEuler(cup.quaternion, 0, (who === 'keeper' ? Math.PI / 2 : reliefStands(now).yaw) + 0.6, 0);
    }
  };
  const ahead = (who: 'keeper' | 'relief', now: number) => {
    const { at, yaw } = who === 'keeper' ? { at: keeperHand(now).at, yaw: Math.PI / 2 } : { at: reliefHand(now).at, yaw: reliefStands(now).yaw };
    return at.clone().add(v(3 * sin(yaw), 0, 3 * cos(yaw)));
  };
  root.userData.play = (now: number) => {
    setFromEuler(needle.quaternion, 0, 0, SWEEP - 0.03 - 0.012 * sin(now * 7) * sin(now * 2.3));
    ring.position.x = ringAt(now);
    glow.visible = now >= RING_RUNS - 0.5 && now < ALONE;
    // in his pocket from then on
    key.visible = keyWith(now) !== null;
    cup.quaternion.identity();
    cup.position.set(TABLE.x + 0.4, TABLE.top + 0.1, TABLE.z - 2);
    for (const who of ['keeper', 'relief'] as const) give(now, who, ahead(who, now));
  };
  root.userData.hold = (now: number, wrist: THREE.Object3D) => {
    root.worldToLocal(gripOf(wrist, fingers));
    // told apart by which of the two the hand is nearer to where it was sent
    const nearer = fingers.distanceTo(ahead('keeper', now)) < fingers.distanceTo(ahead('relief', now));
    // once he lies there the old one's hand has nothing left to hold
    if (now >= LIES_DOWN && fingers.distanceTo(ahead('relief', now)) > 7) return;
    give(now, now < LIES_DOWN && nearer ? 'keeper' : 'relief', fingers);
  };
  root.userData.play(0);
  return (built = placed(root, AT, [{ y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] }]));
}
