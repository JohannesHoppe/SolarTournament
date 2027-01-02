import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, setFromEuler, slerp } from '../detthree';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { between } from '../view/film';
import { printedLine, printedSheet } from '../view/paper';
import { paneGlass } from '../view/glass';
import { canvas, toTexture } from '../view/textures';
import { cladUv, painted } from './cladding';
import { coat } from './clinic';
import { cans, Clutter, looseSheets } from './clutter';
import { box, deckPlate, FURNITURE_TILE, joined, laid, lampshade, pad, pipeRun, placed, roomSteel, roomWalls, tube, tubeRun, type Wall, wallTrim } from './fittings';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * The settlers' waiting room at Lantern, where chapter 17 begins (docs/campaign/STORY.md, "How a
 * chapter begins"): an old couple sit before a window onto nothing. He holds their brochure up until
 * its printed sun lies in the ring somebody drew on the glass where the Ninth is; he throws a coin
 * into the heat lamp that is rented out as a sun; and she writes home on the brochure's back that it
 * is lovely here, and that they should come. Then the coin is used up.
 *
 * In a frame of its own (the floor at y 0, the window at -z, the two facing it); what moves is a
 * function of the film's time.
 */
const SEED = 17170;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const AT = v(-9000, 26000, 9000);
export const inSeaview = (at: THREE.Vector3) => at.clone().add(AT);
/** Half the room's width, height and depth (units: 7 m by 2.6 m by 6 m). */
export const HALF = v(35, 26, 30);

/** The seats under the two (units over the floor: their feet reach it), he on the left. */
const SEAT = 9.8;
export const WALT_SEAT = v(-7, SEAT, 0);
export const ADA_SEAT = v(7, SEAT, 0);
/** The window in the wall: its middle, half its width and height. */
const WINDOW = { y: 27, wide: 25, high: 13, z: -HALF.z + 0.4 } as const;
/** The book on her lap she writes on: the middle of its top. */
const LAP = v(6.6, 13.2, -5.6);
/** The slot of the lamp's box on its post between their knees, clear of his arm as he holds the brochure up. */
export const SLOT = v(0, 17.6, -10.5);

/** What happens when (s of the film): she directs him; the sun is where it belongs; he says so; the brochure on her lap; the coin in the slot, the lamp on; she asks, he tells her; she writes until; the coin used up; the end. */
export const HIGHER = 0.8;
export const FITS = 3.2;
export const THE_SUN = 3.6;
export const LAID_DOWN = 6.2;
export const COIN = 8.2;
export const TELL_THEM = 10.2;
export const IS_LOVELY = 12;
export const WRITES = [12.8, 17.4] as const;
export const COIN_USED = 19.6;
export const SEAVIEW_SECONDS = 22;

/** The brochure's size (units, 27 by 19 cm), and where on it its sun is printed and how large (units from its middle, as whoever looks at its front sees it). */
const CARD = [5.4, 3.8] as const;
const SUN = { x: 1.3, y: 0.7, radius: 0.5 } as const;
/** Where he holds it once it fits, and the eye behind the two that sees it fit. */
const HELD = v(0.2, 26.6, -9.4);
const BEHIND = v(1.2, 29.4, 21);
/** The ring on the glass: where that eye sees the printed sun, and as large. */
export const RING = (() => {
  const sun = v(HELD.x + SUN.x, HELD.y + SUN.y, HELD.z);
  const far = (WINDOW.z + 0.3 - BEHIND.z) / (sun.z - BEHIND.z);
  return { at: BEHIND.clone().lerp(sun, far), radius: SUN.radius * far * 1.25 };
})();

/** How far the brochure is from where it fits at `time` (units). */
export const offBy = (time: number, out = new THREE.Vector3()) => out.set(2.6 * (1 - between(time, HIGHER + 1, FITS)) + 0.05 * sin(time * 3), -3 * (1 - between(time, HIGHER + 0.3, FITS - 0.7)) + 0.05 * sin(time * 2.1), 0);

/** The brochure's middle under his fingers, which hold it at its lower edge (units), and his wrist behind them. */
const GRIP = v(0.8, -CARD[1] / 2 + 0.35, 0);
const WRIST = v(0, -1.4, 3);
/** Her pen's point from her wrist. */
const PEN = v(-0.9, -1.8, -2.8);
/** Where on the pen her fingers are, from its point. */
const PEN_HELD = v(0.42, 0.9, 0.45);

type Reach = { at: THREE.Vector3; share: number };

/** The brochure's middle while he has it. */
const cardAt = (time: number) => HELD.clone().add(offBy(time)).lerp(LAP.clone().add(v(-3.2, 2.2, 0.8)), between(time, LAID_DOWN - 1.2, LAID_DOWN));

/** His right wrist: the brochure held up, laid on her lap, the coin into the slot, back on his knee. */
export function waltHand(time: number): Reach {
  const slot = SLOT.clone().add(v(0, 1.8, 3));
  const knee = v(-3.4, 13.6, -4.4);
  if (time < LAID_DOWN) return { at: cardAt(time).add(GRIP).add(WRIST), share: 1 };
  const from = cardAt(LAID_DOWN).add(GRIP).add(WRIST);
  const at = from.lerp(slot, between(time, LAID_DOWN + 0.2, COIN - 0.3)).lerp(knee, between(time, COIN + 0.4, COIN + 1.4));
  return { at, share: 1 };
}

/** Where on the brochure's back her pen is: the row, and how far along it (0 to 1). */
export function writing(time: number): { row: number; share: number } {
  const all = Math.min(2.999, Math.max(0, ((time - WRITES[0]) / (WRITES[1] - WRITES[0])) * 3));
  return { row: Math.floor(all), share: time >= WRITES[1] ? 1 : all - Math.floor(all) };
}
const ROW = (row: number) => -0.7 + row * 0.95;
/** Her right wrist: in her lap beside the book, and writing. */
export function adaHand(time: number): Reach {
  const { row, share } = writing(time);
  const lift = time > WRITES[0] && time < WRITES[1] ? 0.09 * sin(time * 23) : 0.8;
  const point = LAP.clone().add(v(-2.1 + share * 4, 0.2 + lift, ROW(row)));
  return { at: v(10.6, 13.8, -4.2).lerp(point.sub(PEN), between(time, WRITES[0] - 1.2, WRITES[0]) - between(time, WRITES[1] + 0.3, WRITES[1] + 1.2)), share: 1 };
}

/** Where his fingers and hers have what they hold. */
export const waltHolds = (time: number) => (time < LAID_DOWN ? cardAt(time).add(GRIP) : waltHand(time).at.sub(WRIST));
export const adaHolds = (time: number) => adaHand(time).at.add(PEN).add(PEN_HELD);

/** Where they look. */
export function waltGaze(time: number): THREE.Vector3 {
  if (time < LAID_DOWN - 1) return RING.at.clone();
  if (time < LAID_DOWN) return LAP.clone();
  if (time < COIN + 0.3) return SLOT.clone();
  return time > TELL_THEM + 0.5 && time < IS_LOVELY + 1.4 ? v(7, 25, -2) : v(-1, 30, -60);
}
export function adaGaze(time: number): THREE.Vector3 {
  if (time < LAID_DOWN - 0.8) return cardAt(time);
  if (time < COIN - 0.6) return LAP.clone();
  if (time < TELL_THEM - 0.3) return LAMP_AT.clone();
  if (time < IS_LOVELY + 0.5) return v(-7, 25, -2);
  return time < WRITES[1] + 0.4 ? LAP.clone() : v(1, 30, -60);
}

/** The rented sun over the window, and whether it burns. */
const LAMP_AT = v(0, 43.4, -23);
export const sunBurns = (time: number) => time >= COIN && time < COIN_USED;

/** The film's cameras, each standing still: behind the two; before them, the lamp's light on their faces; over her shoulder; far behind them among the empty chairs. */
export const SEAVIEW_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: LAID_DOWN + 0.2, from: BEHIND, at: v(0.6, 25.5, -10) },
  { seconds: IS_LOVELY + 0.8 - LAID_DOWN - 0.2, from: v(3, 28, -27), at: v(0, 20.6, 0) },
  { seconds: WRITES[1] + 0.5 - IS_LOVELY - 0.8, from: v(13.4, 33.5, 6.5), at: v(6.4, 13, -6.2) },
  { seconds: SEAVIEW_SECONDS - WRITES[1] - 0.5, from: v(-9, 29.8, 28.5), at: v(-1, 20.5, -4) },
];

const LAMPS: readonly Lamp[] = [
  // the rented sun; what little light the room has of its own
  { at: [LAMP_AT.x, LAMP_AT.y, LAMP_AT.z], aim: [0, 17, 0], color: 0xffa24a, level: 2.6, angle: 0.8, penumbra: 0.8, soft: 6, reach: 110, rank: 0 },
  // over the tray for the post
  { at: [-15, 49, 19], aim: [-12.6, 15, 12.5], color: 0xffe2b8, level: 1.1, angle: 0.36, penumbra: 0.9, soft: 4, reach: 80, housing: { look: 'cage', off: 3 } },
  { at: [22, 49, 16], aim: [6, 14, -2], color: 0xb9cbe6, level: 1.7, angle: 0.95, penumbra: 0.95, soft: 6, reach: 110, rank: 1, housing: { look: 'cage', off: 3 } },
];

/** The strip of cold light along the window's upper edge, and the coin box's little lamp: never quite dark on their faces. */
const STRIP = v(0, WINDOW.y + WINDOW.high - 0.4, WINDOW.z + 1.9);
const BOX_LAMP = v(SLOT.x + 2, SLOT.y + 0.5, SLOT.z - 0.8);
const SPILLS: readonly Spill[] = [
  { at: [STRIP.x, STRIP.y - 3, STRIP.z + 3], color: 0x9fc0ee, level: 0.75, reach: 80 },
  { at: [BOX_LAMP.x, BOX_LAMP.y + 1, BOX_LAMP.z - 2], color: 0xffa24a, level: 0.14, reach: 26 },
];

/** What is outside: stars, and in the middle, where the ring is, none. */
function outside(): THREE.Texture {
  const [surface, g] = canvas(2048, 1064);
  g.fillStyle = '#010204';
  g.fillRect(0, 0, 2048, 1064);
  const r = new Randomizer(SEED + 1);
  for (let k = 0; k < 900; k++) {
    const [x, y, size] = [r.range(0, 2048), r.range(0, 1064), r.nextFloat()];
    g.fillStyle = `rgba(${size > 0.8 ? '255, 226, 190' : '205, 220, 255'}, ${(0.15 + 0.7 * size * size).toFixed(2)})`;
    g.beginPath();
    g.arc(x, y, 0.7 + 1.5 * size * size * size, 0, Math.PI * 2);
    g.fill();
  }
  return toTexture(surface);
}

/** The brochure's front: the sea, the beach, the sun, and what it costs nobody to promise. */
const front = () =>
  printedSheet(1080, 760, '#3f86a8', (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 420);
    sky.addColorStop(0, '#5fa6c4');
    sky.addColorStop(1, '#f0cf9a');
    g.fillStyle = sky;
    g.fillRect(0, 0, 1080, 420);
    g.fillStyle = '#ffd34a';
    g.beginPath();
    g.arc(540 + SUN.x * 200, 380 - SUN.y * 200, SUN.radius * 200, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1f6f93';
    g.fillRect(0, 420, 1080, 180);
    g.strokeStyle = 'rgba(255, 236, 190, 0.55)';
    g.lineWidth = 5;
    for (let k = 0; k < 16; k++) {
      const [x, y] = [540 + SUN.x * 200 + ((k * 83) % 190) - 95, 432 + k * 10];
      g.beginPath();
      g.moveTo(x - 34, y);
      g.lineTo(x + 34, y);
      g.stroke();
    }
    g.fillStyle = '#e2c88f';
    g.beginPath();
    g.moveTo(0, 560);
    g.quadraticCurveTo(420, 520, 1080, 610);
    g.lineTo(1080, 760);
    g.lineTo(0, 760);
    g.fill();
    g.fillStyle = '#fff6dd';
    g.font = '700 62px Michroma, sans-serif';
    g.fillText(t('THE NINTH'), 50, 110, 560);
    g.fillStyle = '#7a3a1c';
    g.font = '700 38px Michroma, sans-serif';
    g.fillText(t('YOUR PLOT BY THE SEA'), 50, 700, 980);
  });

/** Its back, with what she writes on it. */
const back = () =>
  printedSheet(1080, 760, '#e8ddc2', (g) => {
    g.strokeStyle = '#b6a47e';
    g.lineWidth = 4;
    g.strokeRect(910, 40, 120, 150);
    g.fillStyle = '#22335c';
    g.font = 'italic 500 92px Georgia, serif';
    [t('It is lovely here.'), t('The sun is out.'), t('Do come soon.')].forEach((row, k) => g.fillText(row, 120, 380 + (ROW(k) + 0.1) * 200, 860));
  });

/** How high a chair's back reaches (units over the floor): to the shoulders of whoever sits in it. */
const BACK = 20.6;
/** How far under the seat the front rail runs: under the thighs of whoever sits, never through them. */
const RAIL = SEAT - 1.1;
/** A folding chair without arms, its canvas sagging under whoever sits or sat there: steel, and cloth. */
function chair(at: THREE.Vector3): { steel: THREE.BufferGeometry[]; cloth: THREE.BufferGeometry } {
  const steel = [-1, 1].flatMap((s) => [
    tube(v(s * 5.4, 0, -4.4), v(s * 5.4, BACK + 0.4, 5), 0.24, 10), tube(v(s * 5.4, 0, 5), v(s * 5.4, RAIL, -4.6), 0.24, 10),
  ]);
  steel.push(tube(v(-5.4, BACK, 4.9), v(5.4, BACK, 4.9), 0.22, 10), tube(v(-5.4, RAIL, -4.6), v(5.4, RAIL, -4.6), 0.22, 10));
  const sheet = new THREE.PlaneGeometry(1, 1, 12, 24);
  const points = sheet.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const [across, along] = [points.getX(i) * 10.8, points.getY(i) + 0.5];
    // from the seat's front edge back to the hip, and up the back
    const seat = Math.min(1, along / 0.35);
    const up = Math.max(0, (along - 0.35) / 0.65);
    const sag = (1 - (across / 5.4) * (across / 5.4)) * 0.8;
    points.setXYZ(i, across, RAIL + 0.24 - (1 - up) * seat * 0.5 + up * (BACK - RAIL - 0.24) - (1 - up) * sag * seat, -4.6 + seat * 7 + up * 2.5 + up * sag);
  }
  sheet.computeVertexNormals();
  return { steel: steel.map((part) => part.translate(at.x, 0, at.z)), cloth: sheet.toNonIndexed().translate(at.x, 0, at.z) };
}
/** Where the empty chairs stand (units). */
const EMPTY = [[-24, 1], [24, 0], [-22, 17], [-7, 18], [8, 17], [23, 18]] as const;

let built: THREE.Group | null = null;

/** The waiting room, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` puts the brochure, the coin and the pen into the hand that has them. */
export function seaview(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const top = HALF.y * 2;
  const steel = roomSteel(SEED + 2, 0x74787a);
  const bare = coat(SEED + 3, 0x8e9092);

  root.add(laid([box(HALF.x * 2, 4, HALF.z * 2, 0, -2, 0)], deckPlate(SEED, 0x575a5a), 60));
  root.add(new THREE.Mesh(joined(roomWalls(HALF).map((part) => cladUv(part, top))), painted({ seed: SEED, upper: [122, 128, 126], lower: [58, 78, 84], under: [90, 92, 94], line: 19 / top, smoke: 0.35, damp: 0.5 })));
  root.add(new THREE.Mesh(cladUv(box(HALF.x * 2, 4, HALF.z * 2, 0, top + 2, 0), top), painted({ seed: SEED + 1, upper: [104, 108, 108], lower: [104, 108, 108], under: [84, 86, 88], line: 0, smoke: 0.5, damp: 0.5, ceiling: true })));
  const left: Wall = { along: 'z', at: -HALF.x, inward: 1, from: -HALF.z, to: HALF.z, height: top };
  const right: Wall = { along: 'z', at: HALF.x, inward: -1, from: -HALF.z, to: HALF.z, height: top };
  root.add(laid([...wallTrim(left), ...wallTrim(right), ...pipeRun(right, 6, [1.6, 0.9])], steel, FURNITURE_TILE));

  // the window, its frame bolted on, and the ring somebody drew on the glass
  const { y, wide, high, z } = WINDOW;
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(wide * 2, high * 2).translate(0, y, z), new THREE.MeshBasicMaterial({ map: outside() })));
  root.add(laid([...[-1, 1].flatMap((s) => [box(2.4, high * 2 + 4.8, 2, s * (wide + 1.2), y, z + 0.6), box(wide * 2, 2.4, 2, 0, y + s * (high + 1.2), z + 0.6)]), box(wide * 2 + 6, 1, 4.4, 0, y - high - 2.6, z + 1.8)], steel, FURNITURE_TILE));
  const chalk = coat(SEED + 4, 0xd8c79a);
  root.add(laid([new THREE.TorusGeometry(RING.radius, 0.07, 6, 48, 5.9).translate(RING.at.x, RING.at.y, RING.at.z)], chalk, 12));
  const says = (text: string, w: number, h: number, ink: string, ground: string, size = 0.5) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: printedLine(text, { ink, ground, wide: Math.round(w * 90), high: Math.round(h * 90), size }), roughness: 0.75 }));

  // the strip of light under the window's upper edge, and the lamp on the coin box
  root.add(new THREE.Mesh(tube(v(2 - wide, STRIP.y, STRIP.z), v(wide - 2, STRIP.y, STRIP.z), 0.35, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fc0ee).multiplyScalar(1.1), toneMapped: false })));
  root.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(BOX_LAMP.x, SLOT.y - 0.02, BOX_LAMP.z), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.5, 0.14) })));

  // the chairs, two of them taken
  const cloths: THREE.BufferGeometry[] = [];
  const frames: THREE.BufferGeometry[] = [];
  for (const [x, back] of [[WALT_SEAT.x, 0], [ADA_SEAT.x, 0], ...EMPTY]) {
    const { steel: frame, cloth } = chair(v(x, 0, back));
    frames.push(...frame);
    cloths.push(cloth);
  }
  root.add(laid(frames, bare, FURNITURE_TILE));
  const stripes = new THREE.MeshStandardMaterial({ map: printedSheet(512, 512, '#c9bb98', (g) => {
    g.fillStyle = '#9c4a34';
    for (let k = 0; k < 6; k++) g.fillRect(k * 86 + 20, 0, 38, 512);
  }), roughness: 0.95, side: THREE.DoubleSide });
  const canvases = new THREE.Mesh(joined(cloths), stripes);
  canvases.castShadow = canvases.receiveShadow = true;
  root.add(canvases);

  // the rented sun: its shade on a bracket over the window, its cable down to the box with the slot
  const shade = lampshade(4.4, 5, null);
  shade.position.copy(LAMP_AT);
  shade.quaternion.setFromUnitVectors(v(0, -1, 0), v(0, 17, 0).sub(LAMP_AT).normalize());
  root.add(shade);
  root.add(laid([tube(v(0, 49.4, HALF.z * -1 + 1), LAMP_AT.clone().add(v(0, 1.4, -0.8)), 0.6, 10), ...tubeRun([v(0.6, 48.6, -HALF.z + 1), v(28.4, 48.6, -HALF.z + 1), v(28.4, 0.4, -HALF.z + 1), v(0.8, 0.4, -HALF.z + 6), v(0, 0.4, SLOT.z)], 0.3, 8)], bare, FURNITURE_TILE));
  // its bulb: clear glass, in it a coiled filament on two wires, and the light that fills the glass while it burns
  const heart = v(LAMP_AT.x, LAMP_AT.y - 0.9, LAMP_AT.z + 0.9);
  const globe = new THREE.SphereGeometry(1.7, 24, 18).translate(heart.x, heart.y, heart.z);
  const bulb = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false });
  const wire = new THREE.MeshBasicMaterial({ toneMapped: false });
  const coil = Array.from({ length: 9 }, (_, k) => v(heart.x - 0.8 + k * 0.2, heart.y + (k % 2 ? 0.22 : -0.22), heart.z));
  root.add(new THREE.Mesh(joined(tubeRun(coil, 0.07, 5)), wire), new THREE.Mesh(globe, bulb), new THREE.Mesh(globe, paneGlass({ color: 0x8a8f90, opacity: 0.16 })));
  root.add(laid([-1, 1].map((s) => tube(v(heart.x + s * 0.8, heart.y, heart.z), v(heart.x + s * 0.3, heart.y + 1.6, heart.z - 0.3), 0.05, 5)), bare, FURNITURE_TILE));
  root.add(laid([tube(v(SLOT.x, 0, SLOT.z), v(SLOT.x, SLOT.y - 3, SLOT.z), 0.6, 12), pad(6, 5.4, 3, 0.5).translate(SLOT.x, SLOT.y - 2.7, SLOT.z), rotateX(new THREE.CylinderGeometry(3, 3, 0.5, 32), 0).translate(SLOT.x, 0.25, SLOT.z)], coat(SEED + 5, 0xa8642a), FURNITURE_TILE));
  root.add(laid([box(1.5, 0.2, 0.5, SLOT.x, SLOT.y + 0.05, SLOT.z)], coat(SEED + 6, 0x16120e), 12));
  for (const [away, turn] of [[-1.8, Math.PI], [1.8, 0]] as const) {
    const label = says(t('SUN 1 COIN'), 5.2, 1.5, '#f3e3bb', '#6d2d14', 0.44);
    setFromEuler(label.quaternion, 0, turn, 0);
    label.position.set(SLOT.x, SLOT.y - 2, SLOT.z + away);
    root.add(label);
  }

  // the tray for the post by the last row, with everybody's brochures in it
  const tray = v(-12.6, 15, 12.5);
  root.add(laid([box(9, 0.6, 7, tray.x, tray.y - 0.3, tray.z), ...[-1, 1].flatMap((s) => [box(0.4, 2.6, 7, tray.x + s * 4.4, tray.y + 1, tray.z), box(9, 2.6, 0.4, tray.x, tray.y + 1, tray.z + s * 3.4)]), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => tube(v(tray.x + a * 3.8, 0, tray.z + b * 2.8), v(tray.x + a * 3.8, tray.y - 0.5, tray.z + b * 2.8), 0.35, 8)))], steel, FURNITURE_TILE));
  const letters = says(t('LETTERS HOME'), 7.6, 1.7, '#efe6cf', '#2b3a44', 0.42);
  letters.position.set(tray.x, tray.y + 1, tray.z + 3.62);
  root.add(letters);
  const cardBack = new THREE.MeshStandardMaterial({ map: back(), roughness: 0.85 });
  const r = new Randomizer(SEED + 7);
  const pile = Array.from({ length: 26 }, (_, k) => rotateY(rotateX(new THREE.PlaneGeometry(...CARD), -Math.PI / 2), r.range(-0.14, 0.14)).translate(tray.x + r.range(-0.7, 0.7), tray.y + 0.1 + k * 0.06, tray.z + r.range(-0.5, 0.5)).toNonIndexed());
  root.add(new THREE.Mesh(joined(pile), cardBack));
  const clutter = new Clutter();
  cans(clutter, [[-14.6, 0, -4, false], [15.4, 0, 3, true]]);
  looseSheets(clutter, v(16, 0.1, 12), 9, 5, SEED + 11);
  clutter.build(root);

  // the book on her lap, the brochure, the coin, the pen
  root.add(laid([pad(8, 0.9, 6, 0.2).translate(LAP.x, LAP.y - 0.5, LAP.z)], coat(SEED + 8, 0x4a2c24), 12));
  const card = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(...CARD).translate(0, 0, 0.02), new THREE.MeshStandardMaterial({ map: front(), roughness: 0.6 }));
  const behind = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(...CARD), Math.PI).translate(0, 0, -0.02), cardBack);
  face.castShadow = true;
  card.add(face, behind);
  // the rows she has not come to yet, each under a strip of the card's own paper
  const paper = new THREE.MeshStandardMaterial({ map: printedSheet(64, 64, '#e8ddc2', () => {}), roughness: 0.85 });
  const strips = [0, 1, 2].map((row) => {
    const strip = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(1, 0.92), Math.PI).translate(-0.5, 0, 0), paper);
    strip.position.set(0, 0.1 - ROW(row), -0.05);
    card.add(strip);
    return strip;
  });
  const coin = laid([rotateX(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 32), Math.PI / 2)], coat(SEED + 9, 0xc99a3a), 12);
  const pen = laid([tube(v(0, 0, 0), v(1.2, 2.6, 1.3), 0.13, 10)], coat(SEED + 10, 0x1d2f5c), 12);
  root.add(card, coin, pen);

  const [sun] = hangLamps(root, LAMPS, SPILLS);
  const full = sun.intensity;
  const warm = new THREE.PointLight(0xffa24a, 0, 90, 0);
  warm.position.set(1, 25, -9);
  root.add(warm);

  const flat = setFromEuler(new THREE.Quaternion(), Math.PI / 2, 0, 0);
  const upright = new THREE.Quaternion();
  /** The brochure at `now`, held under his fingers at `grip`. */
  const holdCard = (now: number, grip: THREE.Vector3) => {
    if (now < LAID_DOWN) {
      card.position.copy(grip).sub(GRIP);
      slerp(card.quaternion.copy(upright), flat, between(now, LAID_DOWN - 0.9, LAID_DOWN));
    } else {
      card.position.copy(LAP);
      card.quaternion.copy(flat);
    }
  };
  const holdPen = (grip: THREE.Vector3) => pen.position.copy(grip).sub(PEN_HELD);
  root.userData.play = (now: number) => {
    const burns = sunBurns(now);
    // it catches with a flutter, and dies away red
    const glow = burns ? Math.min(1, 0.4 + (now - COIN) * 1.5) * (now < COIN + 0.5 ? 0.75 + 0.25 * cos(now * 60) : 1) : Math.max(0, 1 - (now - COIN_USED) / 0.7) * (now > COIN_USED ? 0.5 : 0);
    sun.intensity = full * glow;
    warm.intensity = 0.55 * glow;
    bulb.color.setRGB(1, 0.62, 0.28).multiplyScalar(1.7 * glow);
    bulb.opacity = Math.min(1, glow * 1.4);
    wire.color.setRGB(1, 0.62, 0.28).multiplyScalar(0.06 + 2.4 * glow);
    holdCard(now, cardAt(now).add(GRIP));
    coin.visible = now > LAID_DOWN + 0.5 && now < COIN;
    coin.position.copy(waltHolds(now));
    holdPen(adaHolds(now));
    const { row, share } = writing(now);
    strips.forEach((strip, k) => {
      const left = now < WRITES[0] || k > row ? 1 : k < row ? 0 : 1 - share;
      strip.visible = left > 0.01;
      // the card's back read from behind: its rows run towards -x
      strip.scale.x = 4.6 * left;
      strip.position.x = -2.5 + 4.6 * left;
    });
  };
  const fingers = new THREE.Vector3();
  root.userData.hold = (now: number, wrist: THREE.Object3D) => {
    root.worldToLocal(gripOf(wrist, fingers));
    const [hers, his] = [adaHolds(now), waltHolds(now)];
    // told apart by which of the two the hand is nearer to where it was sent
    if (fingers.distanceTo(hers) < fingers.distanceTo(his)) holdPen(fingers);
    else if (now < LAID_DOWN - 1.2) holdCard(now, fingers);
    else coin.position.copy(fingers);
  };
  root.userData.play(0);
  return (built = placed(root, AT, [{ y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] }]));
}
