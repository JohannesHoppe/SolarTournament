import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { cos, sin } from '../detmath';
import { rotateX, rotateZ } from '../detthree';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { soft } from '../view/film';
import { boxUv, GOLD_TILE, logoSign } from '../view/surfaces';
import { canvas, hangPicture, toTexture } from '../view/textures';
import { coat, resin, stainless } from './clinic';
import { box, joined, laid, paintedSteel, placed, tube } from './fittings';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { brandFinish } from './yacht';

/**
 * The wall of drivers at Colateral Cola's Circuit over Titan, where chapter 9 begins
 * (docs/campaign/STORY.md, "How a chapter begins"): a sign painter rolls white over a driver's face
 * and letters VACANT under it. Beside it hangs a new one, its name still wet: LOT 7731. She takes
 * the lid of the pot of white, looks at the new portrait, and leaves the pot open.
 *
 * In a frame of its own (the wall at z 0, facing +z, the floor at y 0); what moves is a function of
 * the film's time.
 */
const SEED = 9900;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const AT = v(0, 60000, -60000);
export const atWall = (at: THREE.Vector3) => at.clone().add(AT);
/** The hall before the wall: half its length, its depth and its height (units: 12 m by 4.4 m, 3.2 m high). */
const HALL = { half: 120, deep: 88, high: 64 } as const;

/** A portrait's size (units: 1.7 m by 2.13 m), its foot over the floor, how far the next one hangs from it. */
const PRINT = { wide: 34, high: 42.5, foot: 12, step: 39 } as const;
/** Who hangs there, from the left: the place each has among the prints (public/assets/people/drivers.jpg). */
export const DRIVERS = ['PERIHELION', 'VASQUEZ', 'DANE', 'LOT 7731', 'FIZZ', 'VEGA'] as const;
export const GONE = DRIVERS.indexOf('DANE');
export const NEW = DRIVERS.indexOf('LOT 7731');
export const printX = (place: number) => (place - (DRIVERS.length - 1) / 2) * PRINT.step;

/** Where the painter stands on her trestle, facing the wall, and how high its board lies. */
const BOARD = 9;
export const PAINTER = v(printX(GONE) + 0.5, BOARD, 13);
/** The pot of white on its stand at her right hand, and where its lid is laid. */
const STAND = { x: printX(GONE) + 13, z: 17, top: 24 } as const;
export const POT = v(STAND.x, STAND.top, STAND.z);
const POT_HIGH = 5;

/** The strokes the face goes under: where each runs (from the portrait's middle), from which height down to which; the eyes last. */
const STROKES = [-8.6, 8.2, -3.6, 2.2] as const;
const STROKE_WIDE = 6.4;
const STROKE = { from: 47, to: 25.5 } as const;
/** How long one takes, the roller going back up included (s), and when the first begins. */
const EACH = 1.35;
const BEGINS = 0.5;
/** What happens when (s of the film): the face gone; the word's last letter; the camera at the new portrait; the lid taken; over the pot; laid aside. */
export const COVERED = BEGINS + STROKES.length * EACH;
export const LETTERS = 7;
export const LETTERED = 8.7;
export const NEXT_TO_IT = 9.7;
export const TAKES = 14.2;
export const OVER = 15.4;
export const DOUBTS = 17;
export const ASIDE = 18.4;
export const VACANT_SECONDS = 21;

/** How far each stroke is down at `t` (0 not begun, 1 done). */
export const strokeAt = (k: number, t: number) => soft((t - BEGINS - k * EACH) / (EACH * 0.72));

/** Where the roller touches the wall at `t` (units): down each stroke, and back up to the next. */
export function rollerAt(t: number): THREE.Vector3 {
  const own = Math.min(STROKES.length - 1e-6, Math.max(0, (t - BEGINS) / EACH));
  const k = Math.floor(own);
  const back = soft((own - k - 0.74) / 0.26);
  const next = STROKES[Math.min(STROKES.length - 1, k + 1)];
  const down = STROKE.from + (STROKE.to - STROKE.from) * strokeAt(k, t);
  const last = k === STROKES.length - 1;
  return v(printX(GONE) + (last ? STROKES[k] : STROKES[k] + (next - STROKES[k]) * back), last ? down : down + (STROKE.from - down) * back, 1.2 + (last ? 0 : 2 * sin(Math.PI * back)));
}

/** The word, on the white where the face was: its middle's height, its letters' size, and where the brush is at its last letter. */
const WORD = { y: 33, wide: 29, high: 7.2 } as const;
export const brushAt = (t: number) => {
  const done = Math.min(1, Math.max(0, (t - LETTERS) / (LETTERED - LETTERS)));
  // the bar of the T from left to right, then its stem down
  const bar = Math.min(1, done / 0.42);
  const stem = Math.max(0, (done - 0.55) / 0.45);
  const [left, right] = [WORD.wide * 0.36, WORD.wide * 0.49];
  return v(printX(GONE) + (stem ? (left + right) / 2 : left + (right - left) * bar), WORD.y + WORD.high * (0.38 - 0.76 * stem), 0.9);
};

/** The lid at `t`: on the stand beside the pot, over the pot as she hesitates, on the stand again. */
const LID_LIES = POT.clone().add(v(-2.6, 0.2, 5.6));
export function lidAt(t: number): THREE.Vector3 {
  const above = POT.clone().add(v(0, POT_HIGH + 2.2, 0));
  // up first and then across, and the same way back: never through the pot
  const between = (share: number) => {
    const at = LID_LIES.clone().lerp(above, soft((share - 0.4) / 0.6));
    at.y = LID_LIES.y + (above.y - LID_LIES.y) * soft(share / 0.45);
    return at;
  };
  if (t < OVER) return between((t - TAKES) / (OVER - TAKES));
  // it comes down a little towards the pot, and stops
  const low = 1.2 * soft((t - OVER) / 0.7) * (1 - soft((t - DOUBTS) / 0.5));
  const at = between(1 - (t - DOUBTS - 0.2) / (ASIDE - DOUBTS - 0.2));
  at.y -= low;
  return at;
}

/** Which way she stands (rad about y): at the wall, and from NEXT_TO_IT on round to the pot at her right hand and the new portrait. */
export const painterFacing = (t: number) => Math.PI - 0.75 * soft((t - NEXT_TO_IT) / 1.4);

const HANDLE = 11;
/** Her right wrist at `t` (units): where her work wants it, never farther out than her arm is long. */
export function painterHand(t: number): THREE.Vector3 {
  const turn = painterFacing(t);
  const arm = PAINTER.clone().add(v(-3.4 * cos(turn), 28, 3.4 * sin(turn)));
  return wanted(t).sub(arm).clampLength(0, 11.9).add(arm);
}
/** Where her work wants it: behind the roller's handle, behind the brush, on the lid's knob; in between at rest before her. */
function wanted(t: number): THREE.Vector3 {
  const shoulder = 38;
  if (t < LETTERS - 0.6) {
    const at = rollerAt(t);
    const wrist = Math.min(at.y + 9, Math.max(at.y - 9, shoulder - 5 + (at.y - shoulder) * 0.4));
    const drop = at.y - wrist;
    // the hand goes half as far across as the roller does
    const aside = 2 - 0.45 * (at.x - printX(GONE));
    return v(at.x + aside, wrist, at.z + Math.sqrt(HANDLE * HANDLE - drop * drop - aside * aside));
  }
  if (t < NEXT_TO_IT) {
    const wrist = brushAt(t).add(v(-1.4, -2.4, 6.6));
    wrist.y = Math.max(30, wrist.y);
    return wrist;
  }
  const rest = v(printX(GONE) + 7, 28, 13);
  // the fingers over the knob, the wrist behind them on the way to her shoulder
  const hold = lidAt(t);
  hold.add(v(PAINTER.x - hold.x, 0, PAINTER.z - hold.z).setLength(3.4)).add(v(0, 1.7, 0));
  return rest.lerp(hold, soft((t - TAKES + 1.1) / 1) * (1 - soft((t - ASIDE - 0.2) / 0.9)));
}

/** The film's cameras: along the wall; the face going under; the word; from it to the new portrait beside it, its name still running; the lid over the pot, the new portrait behind. */
export const VACANT_EYES: readonly { seconds: number; from: THREE.Vector3; to?: THREE.Vector3; at: THREE.Vector3; atTo?: THREE.Vector3 }[] = [
  { seconds: 2.4, from: v(-78, 34, 62), at: v(6, 31, 0) },
  { seconds: LETTERS - 0.5 - 2.4, from: v(printX(GONE) + 21, 42, 29), at: v(printX(GONE) - 0.5, 36.5, 0) },
  { seconds: NEXT_TO_IT - LETTERS + 0.5, from: v(printX(GONE) + 26, 38, 33), at: v(printX(GONE) + 4, 33, 2) },
  // what the wall has beside it
  { seconds: TAKES - 0.7 - NEXT_TO_IT, from: v(printX(GONE) + 8, 34, 60), to: v(printX(NEW) + 1, 31, 46), at: v(printX(GONE) + 6, 32, 0), atTo: v(printX(NEW), 28, 0) },
  { seconds: VACANT_SECONDS - TAKES + 0.7, from: v(POT.x - 15, 37, 46), at: v(POT.x + 3, 30, 12) },
];

const LAMPS: readonly Lamp[] = [
  // picture lamps on the wall: one over who goes, one over who comes, the others dimmer
  { at: [printX(GONE) + 4, 61, 46], aim: [printX(GONE) + 4, 28, 0], color: 0xffe0b4, level: 1.1, angle: 0.5, penumbra: 0.8, soft: 6, reach: 130, rank: 0, housing: { look: 'spot', off: 3 } },
  { at: [printX(NEW) + 4, 61, 46], aim: [printX(NEW), 28, 0], color: 0xffe0b4, level: 1.1, angle: 0.48, penumbra: 0.8, soft: 6, reach: 130, rank: 1, housing: { look: 'spot', off: 3 } },
  { at: [printX(0) + 18, 61, 46], aim: [printX(0) + 18, 26, 0], color: 0xffd09a, level: 0.8, angle: 0.62, penumbra: 0.9, reach: 130, housing: { look: 'spot', off: 3 } },
  { at: [printX(5) - 18, 61, 46], aim: [printX(5) - 18, 26, 0], color: 0xffd09a, level: 0.7, angle: 0.62, penumbra: 0.9, reach: 130, housing: { look: 'spot', off: 3 } },
];
const SPILLS: readonly Spill[] = [{ at: [HALL.half - 6, 44, 40], color: 0xff3a3a, level: 0.5, reach: 90 }];

/** `name` in the wall's lettering, `ink`; `wet`: painted a minute ago, a little uneven at its edges. */
function nameTexture(name: string, ink: string, wide = 1024, high = 160): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(wide, high);
  g.font = `700 ${high * 0.62}px Michroma, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = ink;
  g.fillText(name, wide / 2, high * 0.54, wide * 0.94);
  return toTexture(element);
}

/** A stroke of white as a roller leaves it: full in the middle, dry and streaky along both edges. */
function strokeTexture(seed: number): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(128, 512);
  const r = new Randomizer(seed);
  g.fillStyle = '#e6e2d8';
  g.fillRect(9, 0, 110, 512);
  for (let k = 0; k < 420; k++) {
    const side = r.nextFloat() < 0.5 ? r.range(0, 18) : r.range(110, 128);
    g.fillStyle = `rgba(230, 226, 216, ${r.range(0.2, 0.9)})`;
    g.fillRect(side, r.range(0, 500), r.range(1, 4), r.range(10, 90));
  }
  for (let k = 0; k < 60; k++) {
    g.fillStyle = `rgba(176, 170, 158, ${r.range(0.05, 0.22)})`;
    g.fillRect(r.range(12, 114), r.range(0, 420), r.range(1, 3), r.range(40, 200));
  }
  return toTexture(element);
}

/** The white rolled on before the film begins: all of the print but a window round the face, ragged at its edge. */
function aroundTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(512, 640);
  const r = new Randomizer(SEED + 1);
  g.fillStyle = '#e2ded4';
  g.fillRect(0, 0, 512, 640);
  for (let k = 0; k < 120; k++) {
    g.fillStyle = `rgba(172, 166, 154, ${r.range(0.04, 0.16)})`;
    g.fillRect(r.range(0, 512), r.range(0, 560), r.range(2, 5), r.range(60, 300));
  }
  g.globalCompositeOperation = 'destination-out';
  const y = (units: number) => ((PRINT.foot + PRINT.high - units) / PRINT.high) * 640;
  g.fillRect(256 - 170, y(STROKE.from - 1), 340, y(STROKE.to + 1.5) - y(STROKE.from - 1));
  for (let k = 0; k < 90; k++) {
    // the strokes of the roller end at different heights
    const x = 86 + r.range(0, 330);
    g.fillRect(x, y(STROKE.from - 1) - r.range(0, 16), 10, 20);
    g.fillRect(x, y(STROKE.to + 1.5) - 6, 10, r.range(4, 18));
  }
  return toTexture(element);
}

let built: THREE.Group | null = null;

/** The wall, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` puts roller, brush and lid into the painter's hand. */
export function vacant(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { half, deep, high } = HALL;
  const { paint, trim: gold } = brandFinish(SEED);
  const flat = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => geometry.translate(x, y, z);
  const matte = (map: THREE.Texture, clear = true) => new THREE.MeshStandardMaterial({ map, roughness: 0.6, transparent: clear, depthWrite: !clear });

  // the hall: wine lacquer in tall panels between gold beads, a dark polished floor
  const panels = DRIVERS.map((_, k) => box(PRINT.step - 1.2, high, 2, printX(k), high / 2, -1.4));
  const ends = [-1, 1].map((side) => box(half - PRINT.step * 3, high, 2, side * (half + PRINT.step * 3) / 2, high / 2, -1.4));
  root.add(new THREE.Mesh(joined([...panels, ...ends, box(half * 2, 3, deep, 0, high + 1.5, deep / 2), box(2, high, deep, -half - 1, high / 2, deep / 2), box(2, high, deep, half + 1, high / 2, deep / 2), box(half * 2, high, 2, 0, high / 2, deep + 1)].map((part) => boxUv(part, 60))), paint(0x3a0a12, 0.4)));
  root.add(laid([box(half * 2, 2, deep, 0, -1, deep / 2)], resin(SEED + 2), 60));
  const beads = [...Array.from({ length: DRIVERS.length + 1 }, (_, k) => tube(v(printX(k - 0.5), 0, -0.3), v(printX(k - 0.5), high, -0.3), 0.55, 12)), box(half * 2, 1.6, 0.8, 0, 5, 0), box(half * 2, 0.8, 0.8, 0, high - 4, 0)];
  // a frame round every print, a plate under it
  const frames = DRIVERS.flatMap((_, k) => {
    const [x, y] = [printX(k), PRINT.foot + PRINT.high / 2];
    return [...[-1, 1].map((side) => box(0.8, PRINT.high + 1.6, 0.9, x + side * (PRINT.wide / 2 + 0.4), y, 0.2)), ...[-1, 1].map((side) => box(PRINT.wide + 1.6, 0.8, 0.9, x, y + side * (PRINT.high / 2 + 0.4), 0.2))];
  });
  root.add(new THREE.Mesh(joined([...beads, ...frames].map((part) => boxUv(part, GOLD_TILE))), gold));

  // the prints, each its share of one picture
  const prints = DRIVERS.map((_, k) => {
    const print = new THREE.PlaneGeometry(PRINT.wide, PRINT.high);
    const uv = print.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / DRIVERS.length);
    return flat(print, printX(k), PRINT.foot + PRINT.high / 2, 0.12).toNonIndexed();
  });
  const printed = new THREE.MeshStandardMaterial({ color: 0x221a1a, roughness: 0.55 });
  hangPicture(printed, '/assets/people/drivers.jpg');
  root.add(new THREE.Mesh(joined(prints), printed));
  DRIVERS.forEach((name, k) => {
    if (k === GONE) return;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(PRINT.wide * 0.92, 5.3), matte(nameTexture(name, k === NEW ? '#fff8ea' : '#e8c878')));
    plate.position.set(printX(k), PRINT.foot + 5, 0.3);
    if (k === NEW) (plate.material as THREE.MeshStandardMaterial).roughness = 0.12;
    root.add(plate);
  });
  // the new name still runs: a few drops on their way down
  const drops = [-11.4, -6.1, 0.8, 5.3, 12.2].map((x, k) => {
    const drop = new THREE.Mesh(joined([flat(new THREE.CylinderGeometry(0.24 + 0.05 * (k % 3), 0.07, 0.3, 10), 0, -0.15, 0).toNonIndexed(), flat(new THREE.CylinderGeometry(0.07, 0.09, 0.7, 10), 0, -0.65, 0).toNonIndexed()]), new THREE.MeshStandardMaterial({ color: 0xfff8ea, roughness: 0.12 }));
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.13 + 0.03 * (k % 2), 14, 10).scale(1, 1.7, 0.5), drop.material);
    root.add(drop, bead);
    return { drop, bead, x: printX(NEW) + x, reach: 2.2 + 1.1 * ((k * 2) % 3), pace: 0.16 + 0.05 * ((k * 3) % 4) };
  });

  // the white over the one who is gone: what was there before, the strokes, the word
  const around = new THREE.Mesh(new THREE.PlaneGeometry(PRINT.wide, PRINT.high), matte(aroundTexture()));
  around.position.set(printX(GONE), PRINT.foot + PRINT.high / 2, 0.2);
  root.add(around);
  const long = STROKE.from - STROKE.to + 3;
  const strokes = STROKES.map((x, k) => {
    // hung from its upper edge, so it grows downwards
    const stroke = new THREE.Mesh(new THREE.PlaneGeometry(STROKE_WIDE, long).translate(0, -long / 2, 0), matte(strokeTexture(SEED + 10 + k)));
    stroke.position.set(printX(GONE) + x, STROKE.from + 1.5, 0.26 + k * 0.03);
    stroke.renderOrder = 1 + k;
    root.add(stroke);
    return stroke;
  });
  const word = t('VACANT');
  const letters = matte(nameTexture(word, '#1a1416', 1024, 256));
  // the last letter grows out of the brush: the rest stands, a second plane shows it from its left edge on
  const share = 1 - 1 / Math.max(4, word.length) - 0.03;
  const piece = (from: number, to: number) => {
    const plane = new THREE.PlaneGeometry(WORD.wide * (to - from), WORD.high).translate((WORD.wide * (to - from)) / 2, 0, 0);
    const uv = plane.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, from + uv.getX(i) * (to - from));
    const mesh = new THREE.Mesh(plane, letters);
    mesh.position.set(printX(GONE) - WORD.wide / 2 + from * WORD.wide, WORD.y, 0.45);
    mesh.renderOrder = 8;
    root.add(mesh);
    return mesh;
  };
  const [standing, last] = [piece(0, share), piece(share, 1)];

  // her trestle, the stand with the pot, its lid, sheets on the floor
  const steel = stainless(SEED + 3);
  const [px, pz] = [PAINTER.x, PAINTER.z];
  const legs = [-1, 1].flatMap((side) => [-1, 1].map((end) => tube(v(px + side * 17, 0, pz + end * 6.5), v(px + side * 15, BOARD - 1, pz + end * 3.5), 0.55, 10)));
  const post = [tube(v(STAND.x, 0, STAND.z + 2), v(STAND.x, STAND.top - 0.6, STAND.z + 2), 0.7, 12), ...[0, 1, 2].map((k) => tube(v(STAND.x, 2, STAND.z + 2), v(STAND.x + 7 * cos(k * 2.1), 0, STAND.z + 2 + 7 * sin(k * 2.1)), 0.45, 8))];
  root.add(laid([...legs, ...post], steel, 10));
  root.add(laid([box(37, 1.2, 10, px, BOARD - 0.6, pz), box(9.5, 0.7, 15, STAND.x, STAND.top - 0.35, STAND.z + 2.4)], paintedSteel(SEED + 4, 0x8c8678), 24));
  const white = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.16 });
  const pot = [new THREE.CylinderGeometry(2.9, 2.9, POT_HIGH, 36, 1, true).translate(POT.x, POT.y + POT_HIGH / 2, POT.z).toNonIndexed(), rotateX(new THREE.TorusGeometry(2.9, 0.2, 8, 36), Math.PI / 2).translate(POT.x, POT.y + POT_HIGH, POT.z).toNonIndexed()];
  const tinned = coat(SEED + 6, 0x8f8d85);
  tinned.side = THREE.DoubleSide;
  root.add(laid(pot, tinned, 10), new THREE.Mesh(rotateX(new THREE.CircleGeometry(2.85, 32), -Math.PI / 2).translate(POT.x, POT.y + POT_HIGH - 0.9, POT.z), white));
  // what ran down its side
  root.add(new THREE.Mesh(joined([-0.5, 0.3, 0.42, 0.9, 1.7, 2.6].flatMap((a, k) => {
    const [out, long, broad] = [v(sin(a), 0, cos(a)), [2.1, 3.4, 1.2, 2.7, 0.8, 1.9][k], [0.34, 0.2, 0.5, 0.26, 0.6, 0.3][k]];
    const at = (down: number) => v(POT.x, POT.y + POT_HIGH + 0.1 - down, POT.z).addScaledVector(out, 2.87);
    // over the rim in a broad lip, thin down the side, its foot flat on the tin
    return [tube(at(long * 0.3), at(0), 0.1, 10, broad), tube(at(long), at(long * 0.3), 0.11, 10, 0.1), new THREE.SphereGeometry(0.13, 12, 8).scale(1, 1.6, 0.8).translate(at(long).x, at(long).y, at(long).z).toNonIndexed()];
  })), white));
  const lid = laid([new THREE.CylinderGeometry(3.1, 3.1, 0.35, 36).toNonIndexed(), new THREE.CylinderGeometry(0.5, 0.65, 0.8, 16).translate(0, 0.5, 0).toNonIndexed()], tinned, 10);
  root.add(lid);

  // the roller on its handle, and the brush
  const roller = new THREE.Group();
  const nap = rotateZ(new THREE.CylinderGeometry(0.95, 0.95, STROKE_WIDE - 0.8, 24), Math.PI / 2);
  roller.add(new THREE.Mesh(nap, new THREE.MeshStandardMaterial({ color: 0xd8d4ca, roughness: 0.9 })), laid([tube(v(3.2, 0, 0), v(3.2, 0, 2.2), 0.18, 8), tube(v(3.2, 0, 2.2), v(0, 0, 3.4), 0.18, 8), tube(v(0, 0, 3.4), v(0, 0, 6), 0.18, 8), tube(v(0, 0, 6), v(0, 0, HANDLE + 1.8), 0.5, 12)], steel, 10));
  // a sign painter's flat brush: a turned handle, a crimped ferrule, bristles spread on the wall and full of paint at their ends
  const brush = new THREE.Group();
  const along = (outline: readonly (readonly [number, number])[], flat: number) => rotateX(new THREE.LatheGeometry(outline.map(([a, b]) => new THREE.Vector2(a, b)), 20), Math.PI / 2).scale(1, flat, 1).toNonIndexed();
  brush.add(
    laid([along([[0.24, 2.9], [0.34, 3.6], [0.2, 5], [0.17, 7.4], [0.24, 8.2], [0, 8.4]], 0.7)], coat(SEED + 5, 0x8a4a24), 10),
    laid([along([[0.5, 1.5], [0.47, 1.9], [0.51, 2], [0.47, 2.1], [0.3, 3]], 0.55)], coat(SEED + 15, 0xb8964a), 10),
    laid([along([[0.5, 0.35], [0.56, 0.9], [0.48, 1.6]], 0.5)], coat(SEED + 16, 0x4a3524), 10),
    laid([along([[0, -0.75], [0.3, -0.6], [0.46, -0.1], [0.51, 0.4]], 0.5)], coat(SEED + 17, 0x1f3a6a), 10),
  );
  root.add(roller, brush);

  // a picture lamp over every portrait: a brass trough on two arms, its tube shining down on the print
  const [troughs, tubes]: THREE.BufferGeometry[][] = [[], []];
  DRIVERS.forEach((_, k) => {
    const [x, y] = [printX(k), PRINT.foot + PRINT.high + 3.6];
    troughs.push(rotateZ(new THREE.CylinderGeometry(1, 1, 20, 20, 1, false, 0, Math.PI), Math.PI / 2).translate(x, y, 5.2).toNonIndexed(), ...[-7, 7].map((dx) => tube(v(x + dx, y + 0.3, 0), v(x + dx, y + 0.3, 5), 0.25, 10)));
    tubes.push(tube(v(x - 9.4, y - 0.2, 5.2), v(x + 9.4, y - 0.2, 5.2), 0.4, 12));
  });
  const trough = new THREE.Mesh(joined(troughs), gold.clone());
  trough.material.side = THREE.DoubleSide;
  root.add(trough, new THREE.Mesh(joined(tubes), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd09a).multiplyScalar(1.4), toneMapped: false })));

  // the brand at the hall's end
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(52, 13).applyMatrix4(new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)).translate(half - 0.4, 44, deep / 2), new THREE.MeshBasicMaterial({ map: logoSign('cola'), transparent: true, toneMapped: false }));
  root.add(sign);
  hangLamps(root, LAMPS, SPILLS);

  const [from, way, forward] = [new THREE.Vector3(), new THREE.Vector3(), v(0, 0, 1)];
  /** Points a tool whose tip lies at `tip` back towards `grip`. */
  const point = (tool: THREE.Object3D, tip: THREE.Vector3, grip: THREE.Vector3) => {
    tool.position.copy(tip);
    tool.quaternion.setFromUnitVectors(forward, way.subVectors(grip, tip).normalize());
  };
  root.userData.play = (t: number) => {
    strokes.forEach((stroke, k) => {
      const down = strokeAt(k, t);
      stroke.visible = down > 0.01;
      stroke.scale.y = Math.max(0.01, down);
    });
    standing.visible = t >= LETTERS - 0.6;
    const done = Math.min(1, Math.max(0, (t - LETTERS) / (LETTERED - LETTERS)));
    last.visible = done > 0;
    last.scale.x = Math.max(0.01, Math.min(1, done * 1.4));
    roller.visible = t < LETTERS - 0.6;
    brush.visible = !roller.visible && t < NEXT_TO_IT;
    lid.position.copy(lidAt(t));
    for (const { drop, bead, x, reach, pace } of drops) {
      const run = Math.min(reach, 0.6 + pace * t);
      drop.position.set(x, PRINT.foot + 3.6, 0.36);
      drop.scale.y = run;
      bead.position.set(x, PRINT.foot + 3.6 - run, 0.38);
    }
    const hand = painterHand(t);
    if (roller.visible) point(roller, rollerAt(t), hand);
    if (brush.visible) point(brush, brushAt(t), hand);
  };
  root.userData.hold = (t: number, grip: THREE.Object3D) => {
    const palm = root.worldToLocal(gripOf(grip, from));
    if (roller.visible) point(roller, rollerAt(t), palm);
    if (brush.visible) point(brush, brushAt(t), palm);
    // the lid hangs from her fingers while it is off the stand
    const held = soft((t - TAKES) / 0.3) * (1 - soft((t - ASIDE + 0.3) / 0.3));
    if (held === 0) return;
    // by its knob
    lid.position.lerp(palm.setY(palm.y - 0.75), held);
  };
  root.userData.play(0);
  return (built = placed(root, AT, [{ y: 0, rect: [-half, 0, half, deep] }, { y: BOARD, rect: [px - 18.5, pz - 5, px + 18.5, pz + 5] }]));
}
