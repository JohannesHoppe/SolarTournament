import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { atan2, cos, sin } from '../detmath';
import { rotateX, rotateY, setFromEuler } from '../detthree';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { between } from '../view/film';
import { hazeUniforms } from '../view/haze';
import { printedLine, printedSheet } from '../view/paper';
import { OWN_NORMAL } from '../view/personlook';
import { signTexture } from '../view/surfaces';
import { cladUv, painted } from './cladding';
import { coat, resin } from './clinic';
import { box, FURNITURE_TILE, joined, laid, pipeRun, placed, roomSteel, roomWalls, tube, tubeRun, type Wall, wallTrim } from './fittings';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { PLUTO_FALL } from './pluto';

/**
 * The post counter of Last Light on Pluto, where chapter 15 begins (docs/campaign/STORY.md, "How a
 * chapter begins"): a clerk stamps a letter for the Ninth and drops it into the sack for the Ninth.
 * The sack has no bottom, and the heap it empties onto is as high as she is. Then she turns round
 * to the pigeonholes of what has come in, one for every settlement out here, feels in the one that
 * says it is from the Ninth, and looks at the dust on her fingers.
 *
 * In a frame of its own (the floor at y 0, she at its origin facing her counter at +z); what moves
 * is a function of the film's time.
 */
const SEED = 15150;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (t: number) => Math.min(1, t) * Math.min(1, t) * (3 - 2 * Math.min(1, t));

const AT = v(0, 26000, 9000);
export const inPost = (at: THREE.Vector3) => at.clone().add(AT);
/** Half the room's width, height and depth (units: 5 m by 3 m by 4.6 m). */
const HALF = v(50, 30, 46);

/** The clerk; the counter's top before her and the end of it at her right; the top of the cabinet behind her, the pigeonholes on its back half. */
export const POST_CLERK = v(0, 0, 0);
export const COUNTER = { left: -7, right: 30, from: 5.5, to: 14, top: 20 } as const;
const CABINET = { left: -5, right: 24, from: -16, to: -5.5, top: 20 } as const;
const HOLES = { left: -3.5, wide: 8.4, high: 7, cols: 3, rows: 2, front: -9, back: -16, foot: 22 } as const;
/** The middle of a pigeonhole's opening. */
const holeAt = (col: number, row: number) => v(HOLES.left + (col + 0.5) * HOLES.wide, HOLES.foot + (row + 0.5) * HOLES.high, HOLES.front);
/** Where the one from the Ninth is. */
export const NINTH = holeAt(1, 1);

/** The sack on its ring at the counter's end: the middle of its mouth, of where its bottom should be, its radius. */
export const MOUTH = v(-11, 18, 2);
const TORN = v(-12.4, 9.2, 1.4);
const SACK = 3.8;
/**
 * The heap: the room's corner it is piled into, how high it leans there (units, 1.7 m: as high as
 * she) and how far it has slid out, along the back wall and into the room. Paper slides off paper
 * at some 25 to 30 degrees: only the walls behind it hold a heap this high, and it runs out flat.
 */
export const HEAP = { at: v(-48, 0, -44), high: 35, along: 56, out: 66 } as const;
/** How high the heap lies over (x, z). */
export function heapHigh(x: number, z: number): number {
  const [dx, dz] = [Math.max(0, x - HEAP.at.x), Math.max(0, z - HEAP.at.z)];
  const round = dx + dz > 0 ? atan2(dz, dx) : 0;
  // farther out into the room than along the back wall, where the cabinet stands, in slumps
  const wide = (HEAP.along + (HEAP.out - HEAP.along) * smooth(round / 1.15)) * (1 + 0.012 * sin(round * 9 + 0.7));
  const out = Math.sqrt(dx * dx + dz * dz) / wide;
  const rise = Math.max(0, 1 - out);
  const slumps = 0.5 * sin(dx * 0.31 + 1.3) * sin(dz * 0.27 - 0.4) * Math.min(1, out * 3) * Math.min(1, rise * 4);
  return Math.max(0, (HEAP.high + 1) * rise - 1 + slumps);
}

/** What happens when (s of the film): stamped; the letter up; let go over the sack; it lies on the heap; she turns round; her hand is in the hole; out again; she looks at her fingers; back at the counter; the next stamp; the end. */
export const STAMPS = 2.4;
export const PUTS_DOWN = 3.7;
export const TAKES = 4.6;
export const DROPS = 6;
export const LIES = 8.4;
export const TURNS_ROUND = 10.6;
export const FEELS = 12.6;
export const DUST = 14.4;
export const TURNS_BACK = 16.4;
export const TAKES_STAMP = 18;
export const NEXT = 19.4;
export const POST_SECONDS = 21.2;

/** Where the letter lies on the counter, where the stamp's pad stands (units). */
const LETTER = v(1.2, COUNTER.top + 0.1, 9.4);
const PAD = v(-4.4, COUNTER.top, 8.6);
/** The stamp's height, and how far under her wrist and ahead of it what her fingers hold hangs. */
const STAMP = 3.2;
const GRIP = v(0.3, -2.4, 2.6);

/** Her right wrist (units), and which way she faces (rad about y). */
export function postHand(time: number): THREE.Vector3 {
  const over = (at: THREE.Vector3, up: number) => at.clone().sub(GRIP).add(v(0, up, 0));
  const keys: readonly (readonly [number, THREE.Vector3])[] = [
    [0, over(PAD, STAMP)], [0.7, over(PAD, STAMP)], [STAMPS - 0.5, over(LETTER, STAMP + 5)], [STAMPS, over(LETTER, STAMP)], [STAMPS + 0.4, over(LETTER, STAMP)], [PUTS_DOWN, over(PAD, STAMP)],
    [TAKES, over(LETTER, 0.4)], [DROPS - 0.4, v(-9.4, 24, 1.2)], [DROPS + 0.5, v(-9.4, 24, 1.2)], [LIES, v(-6, 21.6, 4.6)], [TURNS_ROUND - 0.6, v(-6, 21.6, 4.6)],
    [TURNS_ROUND + 0.5, v(6.4, 24, -3.4)], [FEELS - 0.4, NINTH.clone().add(v(0, -0.6, 2.4))], [FEELS, NINTH.clone().add(v(0, -0.8, -0.2))], [FEELS + 0.9, NINTH.clone().add(v(-0.8, -0.8, -0.2))], [DUST, v(2.6, 27, -7.4)],
    [TURNS_BACK, v(2.6, 27, -7.4)], [TURNS_BACK + 1, v(-4.6, 23, 5)], [TAKES_STAMP, over(PAD, STAMP)], [NEXT - 0.5, over(LETTER, STAMP + 5)], [NEXT, over(LETTER, STAMP)], [POST_SECONDS, over(LETTER, STAMP + 1)],
  ];
  let k = 0;
  while (k < keys.length - 2 && time >= keys[k + 1][0]) k++;
  return keys[k][1].clone().lerp(keys[k + 1][1], between(time, keys[k][0], keys[k + 1][0]));
}
/** Where her fingers have what they hold. */
export const postHolds = (time: number) => postHand(time).add(GRIP);
export const postFacing = (time: number) => Math.PI * (between(time, TURNS_ROUND - 0.5, TURNS_ROUND + 0.7) - between(time, TURNS_BACK - 0.1, TURNS_BACK + 1));

/** Where she looks. */
export function postGaze(time: number): THREE.Vector3 {
  if (time < TAKES) return LETTER.clone();
  if (time < DROPS + 0.3) return MOUTH.clone();
  // at nobody: she does not look after it
  if (time < TURNS_ROUND - 0.4) return v(4, 25, 60);
  if (time < FEELS + 1) return NINTH.clone();
  if (time < TURNS_BACK) return v(2.6, 26, -9.6);
  return LETTER.clone();
}

/** Where the letter is once she has let go, and how it lies (yaw, pitch): down through the sack as Pluto has it, out of it, down the heap's flank. */
export function letterFalls(time: number): { at: THREE.Vector3; yaw: number; pitch: number } {
  const down = time - DROPS;
  const from = MOUTH.clone().add(v(0, 3.4, 0));
  const fall = (PLUTO_FALL / 2) * down * down;
  const out = Math.min(1, fall / (from.y - TORN.y));
  if (out < 1) return { at: from.clone().lerp(TORN, out).setY(from.y - fall), yaw: 0.4 + down, pitch: 1.2 };
  const slid = between(time, DROPS + Math.sqrt((2 * (from.y - TORN.y)) / PLUTO_FALL), LIES);
  const x = TORN.x - 1.2 * slid;
  const z = TORN.z + 3.4 * slid;
  return { at: v(x, TORN.y + (heapHigh(x, z) + 0.5 - TORN.y) * slid * (2 - slid), z), yaw: 1.9 + 0.8 * slid, pitch: 1.2 * (1 - slid) + 0.12 };
}

/** The film's cameras: the counter; over her shoulder onto the letter; the sack; under it, the camera drawing back until the heap is all in it; the pigeonholes; the empty one; and she small beside the heap. */
export const POST_EYES: readonly { seconds: number; from: THREE.Vector3; to?: THREE.Vector3; at: THREE.Vector3; atTo?: THREE.Vector3 }[] = [
  { seconds: 1.4, from: v(-9, 31, 33), at: v(4, 24, -2) },
  { seconds: TAKES + 0.3 - 1.4, from: v(13, 37, -4), at: v(0.4, 20.4, 8.4) },
  { seconds: DROPS + 0.8 - TAKES - 0.3, from: v(-14, 25, 25), at: v(-10, 18.5, 1) },
  // under the sack, where the letter comes out again
  { seconds: TURNS_ROUND - 0.7 - DROPS - 0.8, from: v(-17, 9.5, 23), to: v(-2, 29, 43.5), at: v(-12, 9.6, 1), atTo: v(-25, 14, -14) },
  { seconds: FEELS - 0.7 - TURNS_ROUND + 0.7, from: v(21, 36, 14), at: v(4.6, 28.4, -8.4) },
  // the empty one, its name under it
  { seconds: TURNS_BACK + 0.2 - FEELS + 0.7, from: v(16, 32, 9), at: v(8.4, 31, -9) },
  { seconds: POST_SECONDS - TURNS_BACK - 0.2, from: v(21, 33, 32), at: v(-8, 20.5, -5) },
];

const LAMPS: readonly Lamp[] = [
  // the one hung over the counter; the other, over the heap, is not what it was
  { at: [6, 57, 12], aim: [2, 21, 2], color: 0xffe3b4, level: 1.6, angle: 1.08, penumbra: 0.8, soft: 6, reach: 110, rank: 0, air: 1.2e-4, housing: { look: 'cage', off: 3 } },
  { at: [-20, 57, 14], aim: [-32, 14, -20], color: 0xffcf94, level: 1.5, angle: 1.05, penumbra: 0.9, soft: 6, reach: 110, rank: 1, housing: { look: 'cage', off: 3 } },
];

/** The place's neon on the back wall, and the red lamp over the sack's stand that says the slot is open. */
const NEON = v(37, 45, -HALF.z + 2.4);
const SLOT_LAMP = v(COUNTER.left - 0.4, 24.5, 2);
const SPILLS: readonly Spill[] = [
  { at: [NEON.x, NEON.y, NEON.z + 6], color: 0x3f8cff, level: 0.7, reach: 70 },
  { at: [SLOT_LAMP.x, SLOT_LAMP.y + 0.6, SLOT_LAMP.z + 2], color: 0xff3a22, level: 0.12, reach: 22 },
];

const PAPER = '#e9e0cb';
const INK = '#2a2622';
/** An envelope's size (units). */
const ENVELOPE = [5.4, 3.7] as const;

/** An envelope's face: whom it is for, in somebody's hand, and what the counter has stamped on it. */
const envelope = (address: readonly string[], stamped: boolean) =>
  printedSheet(540, 370, PAPER, (g) => {
    g.fillStyle = INK;
    g.font = 'italic 500 46px Georgia, serif';
    address.forEach((row, k) => g.fillText(row, 150, 160 + k * 62, 360));
    g.strokeStyle = '#a99c80';
    g.lineWidth = 3;
    g.strokeRect(430, 24, 80, 96);
    if (!stamped) return;
    g.translate(150, 78);
    g.rotate(-0.12);
    g.strokeStyle = g.fillStyle = 'rgba(163, 28, 24, 0.85)';
    g.lineWidth = 7;
    g.strokeRect(-126, -48, 262, 96);
    g.font = '700 34px Michroma, sans-serif';
    g.fillText('LAST LIGHT', -108, 4, 226);
  });

/** How many letters of each kind lie on the heap, and how many of them lie as they were bundled, one on the other. */
const LETTERS_A_KIND = 1000;
const BUNDLED = 14;
const BUNDLES_A_KIND = 26;
const spun = new THREE.Quaternion();
/** A letter's paper on the heap: seen from behind it takes the light its front does, since that comes through. */
function heaped(map: THREE.Texture): THREE.Material {
  const paper = new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide });
  paper.onBeforeCompile = (shader) => {
    hazeUniforms(shader, paper);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `${OWN_NORMAL}
  // what falls on the heap from above wanders from sheet to sheet: a steep one takes it half as a flat one would
  normal = normalize(normal + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);`);
  };
  paper.customProgramCacheKey = () => 'heaped-letter';
  return paper;
}

/** The whole heap: its body under the letters, and the letters on it, one kind for each of `faces`. */
function heap(faces: readonly THREE.Material[]): THREE.Object3D[] {
  const body = rotateX(new THREE.PlaneGeometry(HEAP.out, HEAP.out, 48, 48), -Math.PI / 2).translate(HEAP.at.x + HEAP.out / 2, 0, HEAP.at.z + HEAP.out / 2);
  const points = body.getAttribute('position');
  for (let i = 0; i < points.count; i++) points.setY(i, heapHigh(points.getX(i), points.getZ(i)) - 0.9);
  body.computeVertexNormals();
  const r = new Randomizer(SEED + 9);
  const place = new THREE.Matrix4();
  const lies = new THREE.Quaternion();
  const paper = new THREE.Color();
  // paper bends: each kind of letter curls its own way
  const kinds = faces.map((face, kind) => {
    const sheet = rotateX(new THREE.PlaneGeometry(ENVELOPE[0], ENVELOPE[1], 6, 4), -Math.PI / 2);
    const bend = sheet.getAttribute('position');
    for (let i = 0; i < bend.count; i++) bend.setY(i, [0.045, -0.03, 0.02, 0.06][kind] * bend.getX(i) * bend.getX(i) + [0.03, 0.05, -0.05, 0][kind] * bend.getX(i) * bend.getZ(i));
    sheet.computeVertexNormals();
    // the light goes through paper and from sheet to sheet: each takes it half as the heap does, so none stands black at its rim
    const facing = sheet.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < facing.count; i++) facing.setXYZ(i, facing.getX(i) * 0.5, 1, facing.getZ(i) * 0.5);
    sheet.normalizeNormals();
    const letters = new THREE.InstancedMesh(sheet, face, LETTERS_A_KIND);
    const at = v(0, 0, 0);
    let yaw = 0;
    for (let k = 0; k < LETTERS_A_KIND; k++) {
      const bundled = k < BUNDLED * BUNDLES_A_KIND ? k % BUNDLED : 0;
      if (!bundled) {
        // anywhere on it but in the cabinet's side
        do {
          const [turn, out] = [r.range(0, Math.PI / 2), HEAP.out * Math.sqrt(r.nextFloat())];
          at.set(HEAP.at.x + out * cos(turn), 0, HEAP.at.z + out * sin(turn));
        } while (heapHigh(at.x, at.z) <= 0 || (at.x > CABINET.left - 3 && at.z < CABINET.to + 3));
        yaw = r.range(0, Math.PI * 2);
      }
      const [x, z] = [at.x, at.z];
      // each lies on those below it, close to level: far flatter than the flank, or it would slide off
      const lean = (up: number, down: number) => 0.4 * atan2(up - down, 2);
      const loose = k < BUNDLED * BUNDLES_A_KIND ? 0 : r.nextFloat() < 0.05 ? 0.3 : 0.07;
      setFromEuler(lies, -lean(heapHigh(x, z + 1), heapHigh(x, z - 1)) + r.range(-loose, loose), 0, lean(heapHigh(x + 1, z), heapHigh(x - 1, z)) + r.range(-loose, loose));
      lies.multiply(setFromEuler(spun, 0, yaw + (bundled ? r.range(-0.16, 0.16) : 0), 0));
      const high = heapHigh(x, z) + (k < BUNDLED * BUNDLES_A_KIND ? 0.13 * bundled : r.range(-0.5, 0.35));
      letters.setMatrixAt(k, place.compose(v(x + (bundled ? r.range(-0.25, 0.25) : 0), Math.max(0.05, high), z + (bundled ? r.range(-0.25, 0.25) : 0)), lies, v(1, 1, 1)));
      letters.setColorAt(k, paper.setHSL(r.nextFloat() < 0.12 ? 0.58 : 0.11 + r.range(-0.02, 0.03), r.range(0.04, 0.22), r.range(0.62, 0.86)));
    }
    letters.castShadow = letters.receiveShadow = true;
    return letters;
  });
  return [new THREE.Mesh(body, new THREE.MeshStandardMaterial({ map: printedSheet(64, 64, '#cfc6ac', () => {}), roughness: 0.95 })), ...kinds];
}

/** The sack: canvas hanging from its ring in folds, open below where it tore. */
function sack(): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 96, 18, true);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), 0.5 - at.getY(i), at.getZ(i)];
    // limp: deep folds from the ring down, slack to one side, nothing in it to fill it out
    const fold = 1 + (0.05 + 0.2 * y) * sin(x * 7 + z * 4 + y * 1.5) + 0.1 * y * sin(z * 11 - x * 3) + 0.03 * sin(y * 17 + x * 5);
    const wide = SACK * fold * (1 - 0.32 * y);
    // the torn hem hangs in rags
    const torn = y > 0.99 ? 2.4 * Math.max(-0.4, sin(x * 9 + 1) * sin(z * 7)) + 0.7 * sin(x * 23 + z * 19) : 0;
    const middle = MOUTH.clone().lerp(TORN, y);
    at.setXYZ(i, middle.x + x * wide, middle.y + torn, middle.z + z * wide);
  }
  geometry.computeVertexNormals();
  return geometry;
}

let built: THREE.Group | null = null;

/** The post counter, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` puts the stamp and the letter into her fingers. */
export function lastpost(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const top = HALF.y * 2;
  const steel = roomSteel(SEED + 1, 0x7c8078);
  const wood = coat(SEED + 2, 0x5b4027);

  root.add(laid([box(HALF.x * 2, 4, HALF.z * 2, 0, -2, 0)], resin(SEED), 60));
  root.add(new THREE.Mesh(joined(roomWalls(HALF).map((part) => cladUv(part, top))), painted({ seed: SEED, upper: [146, 140, 118], lower: [74, 62, 48], under: [100, 98, 92], line: 21 / top, smoke: 0.5, damp: 0.5 })));
  root.add(new THREE.Mesh(cladUv(box(HALF.x * 2, 4, HALF.z * 2, 0, top + 2, 0), top), painted({ seed: SEED + 1, upper: [126, 120, 102], lower: [126, 120, 102], under: [90, 88, 82], line: 0, smoke: 0.7, damp: 0.5, ceiling: true })));
  const back: Wall = { along: 'x', at: -HALF.z, inward: 1, from: -HALF.x, to: HALF.x, height: top };
  root.add(laid([...wallTrim(back), ...pipeRun(back, 5, [1.3, 0.8])], steel, FURNITURE_TILE));

  // the counter, worn along its front edge; the cabinet behind her and the pigeonholes on it
  const [cx, cw] = [(COUNTER.left + COUNTER.right) / 2, COUNTER.right - COUNTER.left];
  const [dz, dd] = [(COUNTER.from + COUNTER.to) / 2, COUNTER.to - COUNTER.from];
  const [kx, kw] = [(CABINET.left + CABINET.right) / 2, CABINET.right - CABINET.left];
  root.add(laid([box(cw, 1.2, dd, cx, COUNTER.top - 0.6, dz), box(kw, 1.2, CABINET.to - CABINET.from, kx, CABINET.top - 0.6, (CABINET.from + CABINET.to) / 2)], wood, 30));
  root.add(laid([box(cw - 1.4, COUNTER.top - 1.2, 1, cx, (COUNTER.top - 1.2) / 2, COUNTER.to - 1.4), ...[COUNTER.left + 1.2, COUNTER.right - 1.2].map((x) => box(1, COUNTER.top - 1.2, dd - 1.6, x, (COUNTER.top - 1.2) / 2, dz)), box(kw - 1.4, CABINET.top - 1.2, CABINET.to - CABINET.from - 1.4, kx, (CABINET.top - 1.2) / 2, (CABINET.from + CABINET.to) / 2)], steel, FURNITURE_TILE));
  const [wide, high] = [HOLES.cols * HOLES.wide, HOLES.rows * HOLES.high];
  const deep = HOLES.front - HOLES.back;
  const middle = v(HOLES.left + wide / 2, HOLES.foot + high / 2, (HOLES.front + HOLES.back) / 2);
  root.add(laid([
    ...Array.from({ length: HOLES.cols + 1 }, (_, k) => box(0.5, high + 0.5, deep, HOLES.left + k * HOLES.wide, middle.y, middle.z)),
    ...Array.from({ length: HOLES.rows + 1 }, (_, k) => box(wide, 0.5, deep, middle.x, HOLES.foot + k * HOLES.high, middle.z)),
    box(wide, high, 0.4, middle.x, middle.y, HOLES.back + 0.2), box(wide + 0.5, 1.75, deep, middle.x, HOLES.foot - 1.1, middle.z),
  ], wood, 30));
  // what has come in: letters from everywhere out here, none from the Ninth
  const plain = new THREE.MeshStandardMaterial({ map: envelope([], false), roughness: 0.9 });
  const r = new Randomizer(SEED + 3);
  const inside: THREE.BufferGeometry[] = [];
  const names = [t('Haumea'), t('Eris'), t('Triton'), t('Lantern'), t('The Ninth'), t('Granary')];
  names.forEach((name, k) => {
    const [col, row] = [k % HOLES.cols, Math.floor(k / HOLES.cols)];
    const hole = holeAt(col, row);
    const ours = hole.equals(NINTH);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.1).translate(hole.x, hole.y - HOLES.high / 2 + 0.1, HOLES.front + 0.34), new THREE.MeshStandardMaterial({ map: printedLine(name.toUpperCase(), { ink: INK, ground: '#d9cfb4', wide: 480, high: 80, size: 0.5 }), roughness: 0.8 }));
    root.add(label);
    if (!ours) for (let n = 0; n < 9 + 2 * k; n++) inside.push(rotateY(new THREE.BoxGeometry(ENVELOPE[0], 0.07, ENVELOPE[1]), r.range(-0.12, 0.12)).translate(hole.x + r.range(-0.6, 0.6), hole.y - HOLES.high / 2 + 0.4 + n * 0.12, HOLES.front - 2.6 + r.range(-0.3, 0.6)).toNonIndexed());
  });
  root.add(new THREE.Mesh(joined(inside), plain));

  // the sack on its stand, its sign, the heap
  root.add(laid([
    ...Array.from({ length: 24 }, (_, k) => tube(v(MOUTH.x + SACK * cos((k * Math.PI) / 12), MOUTH.y + 0.1, MOUTH.z + SACK * sin((k * Math.PI) / 12)), v(MOUTH.x + SACK * cos(((k + 1) * Math.PI) / 12), MOUTH.y + 0.1, MOUTH.z + SACK * sin(((k + 1) * Math.PI) / 12)), 0.28, 8)),
    ...tubeRun([v(MOUTH.x + SACK, MOUTH.y + 0.1, MOUTH.z), v(COUNTER.left - 0.4, MOUTH.y + 0.1, MOUTH.z), v(COUNTER.left - 0.4, 0, MOUTH.z)], 0.3, 8), tube(v(COUNTER.left - 0.4, MOUTH.y + 0.1, MOUTH.z), v(COUNTER.left + 0.4, MOUTH.y + 0.1, COUNTER.from + 1), 0.3, 8),
  ], steel, FURNITURE_TILE));
  const canvas = coat(SEED + 4, 0x8c7a58).clone();
  canvas.side = THREE.DoubleSide;
  canvas.roughness = 0.95;
  root.add(laid([sack()], canvas, 20));
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(6.8, 2.2).translate(MOUTH.x, MOUTH.y - 2.4, MOUTH.z + SACK + 0.95), new THREE.MeshStandardMaterial({ map: printedLine(t('The Ninth').toUpperCase(), { ink: '#efe6cf', ground: '#7a1f1a', wide: 480, high: 155, size: 0.36 }), roughness: 0.8 })));
  // letters of four kinds: two seen from the front, one from behind with its flap, one with a striped edge
  const behind = printedSheet(540, 370, PAPER, (g) => {
    g.strokeStyle = 'rgba(90, 78, 56, 0.55)';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(270, 215);
    g.lineTo(540, 0);
    g.stroke();
  });
  const striped = printedSheet(540, 370, PAPER, (g) => {
    for (let k = 0; k < 46; k++) {
      g.fillStyle = ['#a3322a', PAPER, '#2c4a86', PAPER][k % 4];
      g.fillRect(k * 12, 0, 12, 16);
      g.fillRect(k * 12, 354, 12, 16);
    }
    g.fillStyle = INK;
    g.font = 'italic 500 46px Georgia, serif';
    [t('For Mum'), t('The Ninth')].forEach((row, k) => g.fillText(row, 150, 170 + k * 62, 360));
  });
  root.add(...heap([envelope([t('For Grandpa'), t('The Ninth')], true), envelope([t('For Mum'), t('3 Lagoon Lane'), t('The Ninth')], true), behind, striped].map(heaped)));

  // the place's name in neon; the red lamp on the sack's stand
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5).translate(NEON.x, NEON.y, NEON.z), new THREE.MeshBasicMaterial({ map: signTexture('LAST LIGHT', '#4d91ff'), transparent: true, toneMapped: false }));
  root.add(sign, laid([box(25, 6, 1, NEON.x, NEON.y, NEON.z - 0.7)], steel, FURNITURE_TILE));
  root.add(laid([tube(v(SLOT_LAMP.x, MOUTH.y, SLOT_LAMP.z), v(SLOT_LAMP.x, SLOT_LAMP.y - 0.5, SLOT_LAMP.z), 0.25, 8), new THREE.CylinderGeometry(0.85, 0.85, 0.5, 24).translate(SLOT_LAMP.x, SLOT_LAMP.y - 0.4, SLOT_LAMP.z).toNonIndexed()], steel, 10));
  root.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(SLOT_LAMP.x, SLOT_LAMP.y - 0.15, SLOT_LAMP.z), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.09, 0.04) })));

  // on the counter: the pad, the stamp, the letter, the next one under it, a pile still to do
  const dark = coat(SEED + 5, 0x1d1b1a);
  root.add(laid([box(4.6, 0.7, 3.4, PAD.x, PAD.y + 0.35, PAD.z)], dark, 12));
  const stamp = laid([box(3, 0.6, 1.8, 0, 0.3, 0), tube(v(0, 0.5, 0), v(0, 2.2, 0), 0.42, 12), new THREE.SphereGeometry(0.72, 16, 12).translate(0, STAMP - 0.6, 0)], wood, 12);
  root.add(stamp);
  const letter = (address: readonly string[], stamped: boolean) => {
    // she reads it from -z: its lines run from +x to -x
    const face = rotateY(rotateX(new THREE.PlaneGeometry(...ENVELOPE), -Math.PI / 2), Math.PI);
    return new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map: envelope(address, stamped), roughness: 0.9, side: THREE.DoubleSide }));
  };
  const grandpa = [t('For Grandpa'), t('12 Beach Road'), t('The Ninth')];
  const [fresh, marked, next] = [letter(grandpa, false), letter(grandpa, true), letter([t('For Mum'), t('3 Lagoon Lane'), t('The Ninth')], false)];
  root.add(fresh, marked, next);
  next.position.copy(LETTER).setY(COUNTER.top + 0.03);
  root.add(new THREE.Mesh(joined(Array.from({ length: 16 }, (_, k) => rotateY(new THREE.BoxGeometry(ENVELOPE[0], 0.07, ENVELOPE[1]), r.range(-0.16, 0.16)).translate(9.4 + r.range(-0.3, 0.3), COUNTER.top + 0.08 + k * 0.1, 9.6).toNonIndexed())), plain));
  hangLamps(root, LAMPS, SPILLS);

  const mine = new THREE.Vector3();
  /** Everything at `now`, her fingers at `grip`. */
  const set = (now: number, grip: THREE.Vector3) => {
    const stamping = now < PUTS_DOWN || now >= TAKES_STAMP;
    if (stamping) stamp.position.set(grip.x, Math.max(COUNTER.top + 0.1, grip.y - STAMP + 0.6), grip.z);
    else stamp.position.copy(PAD).setY(PAD.y + 0.7);
    fresh.visible = now < STAMPS;
    marked.visible = now >= STAMPS;
    fresh.position.copy(LETTER);
    const lift = between(now, TAKES, TAKES + 0.3);
    if (now < DROPS) {
      // by its edge towards her, the rest of it hanging out before her
      setFromEuler(marked.quaternion, 0.9 * lift, -0.5 * lift, 0);
      marked.position.copy(LETTER).lerp(mine.set(0, 0, ENVELOPE[1] / 2 - 0.4).applyQuaternion(marked.quaternion).add(grip), lift);
    } else {
      const { at, yaw, pitch } = letterFalls(now);
      marked.position.copy(at);
      setFromEuler(marked.quaternion, pitch, yaw, 0);
    }
  };
  root.userData.play = (now: number) => set(now, postHolds(now));
  const fingers = new THREE.Vector3();
  root.userData.hold = (now: number, wrist: THREE.Object3D) => set(now, root.worldToLocal(gripOf(wrist, fingers)));
  root.userData.play(0);
  return (built = placed(root, AT, [{ y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] }]));
}
