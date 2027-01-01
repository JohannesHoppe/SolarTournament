import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ, setFromEuler } from '../detthree';
import { currentLocale, t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { soft } from '../view/film';
import { paneGlass } from '../view/glass';
import { boxUv } from '../view/surfaces';
import { printedLine } from '../view/paper';
import { canvas, toTexture } from '../view/textures';
import { cladUv, painted, sheetSteel } from './cladding';
import { bottles, cableCoils, Clutter, crate, mugs, tools } from './clutter';
import { box, casing, deckPlate, FURNITURE_TILE, joined, laid, pad, paintedSteel, placed, roomSteel, roomWalls, tube, tubeRun, upholstery } from './fittings';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * Hollow Jack's cabin in an old hull over Ganymede, where chapter 8 begins (docs/campaign/STORY.md,
 * "How a chapter begins"): an old man at a table before a screen with his own wanted notice, the
 * earlier ones on the wall behind him, each worth more than the last. The sum goes up. He looks
 * round for somebody to show it to; there is an empty chair. So he turns his helmet on the table
 * until its visor faces the screen, and tells that.
 *
 * In a frame of its own (the floor's middle at the origin); what moves is a function of the film's time.
 */
const SEED = 8800;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Where the cabin hangs over the yards, and its inner half size (units: 3.4 m by 3.6 m, 2.2 m high). */
const AT = v(0, 40000, 60000);
const HALF = v(34, 22, 36);
export const inCabin = (at: THREE.Vector3) => at.clone().add(AT);

/** Jack on his seat (its height), facing +z; the table's top; the screen and which way it is turned; the empty chair. */
export const JACK_SEAT = v(0, 11.2, -16);
const TABLE = { wide: 46, deep: 20, top: 15, z: 1 } as const;
const SCREEN = { x: 9, z: 5, turn: 3.6, wide: 12.4, high: 9 } as const;
export const SCREEN_AT = v(SCREEN.x, TABLE.top + 7, SCREEN.z);
export const CHAIR = v(-4, 9.6, 24);
/** The helmet's rim's middle on the table, by his right hand. */
export const HELMET = v(-9, TABLE.top, -1.5);

/** What happens when (s of the film): the sum goes up; he looks for somebody; his hand on the helmet; turned; what he says to it. */
export const RAISED = 3.6;
export const LOOKS = 7.2;
export const GRIPS = 11;
export const FACED = 13.2;
export const SAYS = 14.4;
export const NOTICE_SECONDS = 21.5;

/** The sums of the notices on the wall in the order they came out, the one on the screen, and what it goes up to: the bounty the Host flies for (see campaign/missions, hollowJack). */
export const EARLIER = [150, 400, 900, 1800, 3000] as const;
export const SUMS = [5000, 6000] as const;
/** Where along the wall each hangs, between its ribs (units). */
const HANGS = [-27, -17.6, 0, 17.6, 27] as const;

/** How the helmet is turned (rad about y, 0 with its visor towards +z): away from everything at first, at the screen from FACED on. */
const ASIDE = -1.9;
const AT_SCREEN = 1.22;
export const helmetTurn = (t: number) => ASIDE + (AT_SCREEN - ASIDE) * soft((t - GRIPS - 0.2) / (FACED - GRIPS - 0.2));

/** His right wrist (units) and how much of the arm goes there: over the helmet's crown while he turns it, then resting on it. */
export function noticeHand(t: number): { at: THREE.Vector3; share: number } {
  const turn = helmetTurn(t);
  // the hand goes a little round with it
  return { at: HELMET.clone().add(v(-1.6 * cos(turn) * 0.5 - 0.8, 7.6, -2.6 + 0.8 * sin(turn))), share: soft((t - GRIPS + 1.1) / 1.1) };
}

/** The film's cameras, all on the side of the table where the screen does not stand between them and him: the cabin from the door; the notice past his shoulder; his face; the empty chair as he sees it; the helmet; and the two of them over the empty chair's back, in the screen's light. */
export const NOTICE_EYES: readonly { seconds: number; from: THREE.Vector3; to?: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: 2.4, from: v(-27, 31, 31), at: v(2, 21, -10) },
  { seconds: 3, from: v(-14, 30, -19), at: v(7, 22, 4) },
  { seconds: 2.6, from: v(-7, 25.5, 15), at: v(0.5, 24, -13) },
  { seconds: 1.9, from: v(-8, 29, -12), at: v(-2, 17, 24) },
  { seconds: 3.7, from: v(-13, 24, 19), at: v(-5, 20.5, -6) },
  // closer, while he talks to it
  { seconds: NOTICE_SECONDS - 13.6, from: v(-15, 25.5, 29), to: v(-13, 24.5, 19), at: v(-3.5, 21.5, -9) },
];

/** The cage over the empty chair, along the ceiling (units). */
const OVER_CHAIR = { x: -3, z: 21 } as const;
const LAMPS: readonly Lamp[] = [
  // one bulb in a cage over the table, and what the screen throws on his face
  { at: [-15, 41, 4], aim: [-8, 12, -8], color: 0xffc489, level: 2.6, angle: 0.95, penumbra: 0.9, soft: 6, reach: 110, rank: 1, air: 1.6e-4 },
  { at: [SCREEN.x - 1, TABLE.top + 7, SCREEN.z - 2], aim: [-3, 22, -16], color: 0xffa24a, level: 1.9, angle: 0.9, penumbra: 0.95, soft: 7, reach: 80, rank: 0 },
  // the other bulb, over the chair nobody sits in
  { at: [OVER_CHAIR.x, 41, OVER_CHAIR.z], aim: [CHAIR.x, 9, CHAIR.z], color: 0xffc489, level: 2.1, angle: 0.62, penumbra: 0.9, soft: 6, reach: 90, rank: 2, air: 1.2e-4 },
];
const SPILLS: readonly Spill[] = [{ at: [SCREEN.x - 2, TABLE.top + 5, SCREEN.z - 5], color: 0xffa24a, level: 0.5, reach: 40 }];

/** The notices' ink. */
const INK = '#2a2320';

/** Whoever is wanted, as a patrol's camera got him: an old pilot's helmet, its visor down, over the collar of a suit, drawn in dots of `tint` on whatever lies under it. */
function mugshot(g: CanvasRenderingContext2D, x: number, y: number, size: number, tint: string) {
  const [shade, d] = canvas(size, size);
  const at = (share: number) => share * size;
  const lit = (from: string, to: string) => {
    const g2 = d.createLinearGradient(at(0.2), 0, at(0.85), at(0.9));
    g2.addColorStop(0, from);
    g2.addColorStop(1, to);
    return g2;
  };
  const oval = (cx: number, cy: number, rx: number, ry: number, fill: string | CanvasGradient) => {
    d.fillStyle = fill;
    d.beginPath();
    d.ellipse(at(cx), at(cy), at(rx), at(ry), 0, 0, Math.PI * 2);
    d.fill();
  };
  // the shoulders and the straps over them
  oval(0.5, 1.04, 0.47, 0.3, lit('#8a8a8a', '#2c2c2c'));
  d.fillStyle = '#1c1c1c';
  for (const side of [0.24, 0.7]) d.fillRect(at(side), at(0.72), at(0.06), at(0.3));
  // the neck's ring, the shell, the ears' housings, the visor in its frame
  oval(0.5, 0.74, 0.24, 0.07, lit('#c8c8c8', '#3a3a3a'));
  oval(0.5, 0.42, 0.33, 0.36, lit('#e8e8e8', '#3c3c3c'));
  for (const side of [0.17, 0.83]) oval(side, 0.45, 0.05, 0.09, lit('#b0b0b0', '#262626'));
  oval(0.5, 0.45, 0.265, 0.185, '#6e6e6e');
  oval(0.5, 0.45, 0.245, 0.165, '#0c0c0c');
  d.fillStyle = 'rgba(255, 255, 255, 0.5)';
  d.beginPath();
  d.ellipse(at(0.42), at(0.38), at(0.11), at(0.025), -0.25, 0, Math.PI * 2);
  d.fill();
  // the dent he is known by, over the left brow
  oval(0.67, 0.2, 0.05, 0.03, '#2a2a2a');
  // in dots, as presses print: the darker, the larger on paper; the lighter, the larger on a screen
  const { data } = d.getImageData(0, 0, size, size);
  const paper = tint === INK;
  const step = 5;
  g.fillStyle = tint;
  for (let py = 0; py < size; py += step) {
    for (let px = (py / step) % 2 ? step / 2 : 0; px < size; px += step) {
      const k = 4 * (Math.floor(py) * shade.width + Math.floor(px));
      if (data[k + 3] < 128) continue;
      const light = data[k] / 255;
      g.beginPath();
      g.arc(x - size / 2 + px, y - size / 2 + py, step * 0.72 * Math.sqrt(paper ? 1 - 0.92 * light : 0.06 + 0.94 * light), 0, Math.PI * 2);
      g.fill();
    }
  }
}

const coins = (sum: number) => `${sum.toLocaleString(currentLocale())} ☉`;

/** A wanted notice printed on paper, `sum` on it: yellowed, creased, the older the browner. */
function posterTexture(sum: number, age: number): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(384, 540);
  const [shape, draw] = canvas(384, 540);
  mugshot(draw, 192, 228, 270, INK);
  const r = new Randomizer(SEED + sum);
  g.fillStyle = `rgb(${206 - 50 * age}, ${190 - 58 * age}, ${152 - 62 * age})`;
  g.fillRect(0, 0, 384, 540);
  g.fillStyle = '#2a2320';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 62px Michroma, sans-serif';
  g.fillText(t('WANTED'), 192, 58, 340);
  g.drawImage(shape, 0, 0);
  g.font = '700 34px Michroma, sans-serif';
  g.fillText('HOLLOW JACK', 192, 400, 340);
  g.font = '700 56px Michroma, sans-serif';
  g.fillText(coins(sum), 192, 470, 340);
  for (let k = 0; k < 90; k++) {
    g.fillStyle = `rgba(70, 45, 20, ${r.range(0.02, 0.1)})`;
    g.beginPath();
    g.arc(r.range(0, 384), r.range(0, 540), r.range(2, 46), 0, Math.PI * 2);
    g.fill();
  }
  // folded once and kept in a pocket before it was hung up
  g.fillStyle = 'rgba(60, 40, 20, 0.3)';
  g.fillRect(0, 268, 384, 3);
  g.fillRect(190, 0, 3, 540);
  return toTexture(element);
}

/** The notice on the screen, `sum` on it. */
function screenNotice(sum: number): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(620, 450);
  const [shape, draw] = canvas(620, 450);
  mugshot(draw, 150, 235, 270, '#ff9d00');
  g.fillStyle = '#0d0703';
  g.fillRect(0, 0, 620, 450);
  g.fillStyle = '#ff9d00';
  g.fillRect(0, 0, 620, 74);
  g.drawImage(shape, 0, 0);
  g.textBaseline = 'middle';
  g.font = '700 44px Michroma, sans-serif';
  g.fillText('HOLLOW JACK', 290, 170, 310);
  g.font = '700 74px Michroma, sans-serif';
  g.fillText(coins(sum), 290, 280, 310);
  g.font = '700 26px Michroma, sans-serif';
  g.fillText('LANES WATCH', 24, 415, 400);
  g.fillStyle = '#0d0703';
  g.font = '700 46px Michroma, sans-serif';
  g.fillText(t('WANTED'), 24, 40, 560);
  g.fillStyle = 'rgba(0, 0, 0, 0.28)';
  for (let y = 0; y < 450; y += 4) g.fillRect(0, y, 620, 1.5);
  return toTexture(element);
}

/** The visor's opening in the helmet's shell: how far it reaches to either side of the front, and from how far under the crown to where (rad). */
const VISOR = { side: 1.02, from: 0.98, to: 1.95 } as const;
const SHELL = 3.1;
/** A point on the helmet `out` from its middle, `side` round from its front (+z) and `down` from its crown (rad). */
const onShell = (out: number, side: number, down: number) => v(out * sin(down) * sin(side), out * cos(down) * 1.06 + 3.1, out * sin(down) * cos(side) * 1.08);

/** An old pilot's helmet standing on its neck ring at the origin, its visor towards +z. */
function helmet(steel: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const shell = new THREE.SphereGeometry(SHELL, 48, 28, 0, Math.PI * 2, 0, 2.45).scale(1, 1.06, 1.08).translate(0, 3.1, 0).toNonIndexed();
  const frame = [...Array.from({ length: 13 }, (_, k) => onShell(SHELL + 0.1, -VISOR.side + (k / 12) * 2 * VISOR.side, VISOR.from)), ...Array.from({ length: 13 }, (_, k) => onShell(SHELL + 0.1, VISOR.side - (k / 12) * 2 * VISOR.side, VISOR.to))];
  const rim = tubeRun([...frame, frame[0]], 0.2);
  const ring = [new THREE.CylinderGeometry(2.3, 2.45, 0.7, 40, 1, true).translate(0, 0.35, 0).toNonIndexed(), rotateX(new THREE.TorusGeometry(2.4, 0.2, 8, 40), Math.PI / 2).translate(0, 0.2, 0).toNonIndexed()];
  // the ears' housings, a lamp bolted to one side
  const ears = [-1, 1].map((side) => rotateZ(new THREE.CylinderGeometry(0.9, 1.05, 0.6, 24), Math.PI / 2).translate(side * 3.15, 2.9, -0.2).toNonIndexed());
  group.add(laid([shell], sheetSteel(SEED + 3, 0x7a4a2c), 9), new THREE.Mesh(joined([...rim, ...ring, ...ears].map((part) => boxUv(part, 14))), steel));
  const pane = new THREE.SphereGeometry(SHELL + 0.06, 40, 20, Math.PI / 2 - VISOR.side, VISOR.side * 2, VISOR.from, VISOR.to - VISOR.from).scale(1, 1.06, 1.08).translate(0, 3.1, 0);
  group.add(new THREE.Mesh(pane, paneGlass({ color: 0x0c0d0f, opacity: 0.96, reflection: 0.9, glint: 0.2 })));
  return group;
}

let built: THREE.Group | null = null;

/** The cabin, built the first time; its `userData.play` sets it to a moment of the film. */
export function notice(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { x: hx, y: hy, z: hz } = HALF;
  const top = hy * 2;
  const steel = roomSteel(SEED, 0x6a5e52);

  // the hull: painted twice, never by the same hand, ribs, a deck
  root.add(new THREE.Mesh(joined(roomWalls(HALF).map((part) => cladUv(part, top))), painted({ seed: SEED, upper: [112, 100, 84], lower: [82, 48, 34], under: [92, 88, 80], line: 17 / top, smoke: 0.6, damp: 0.6 })));
  root.add(new THREE.Mesh(cladUv(box(hx * 2, 3, hz * 2, 0, top + 1.5, 0), top), painted({ seed: SEED + 1, upper: [98, 88, 74], lower: [98, 88, 74], under: [84, 80, 74], line: 0, smoke: 0.75, damp: 0.5, ceiling: true })));
  root.add(laid([box(hx * 2, 2, hz * 2, 0, -1, 0)], deckPlate(SEED + 2, 0x6c675e), 60));
  const ribs = [-hx + 1.2, -11.6, 11.6, hx - 1.2].flatMap((x) => [box(2, top, 2.4, x, hy, -hz + 1.2), box(2, 2.4, hz * 2, x, top - 1.2, 0)]);
  const pipes = [38, 35.6].flatMap((y, k) => tubeRun([v(-hx + 2, y, hz), v(-hx + 2, y, -hz + 3), v(hx, y, -hz + 3)], 0.9 - 0.25 * k));
  const legs = [-1, 1].flatMap((side) => [-1, 1].map((end) => tube(v(side * 20, 0, TABLE.z + end * 8), v(side * 20, TABLE.top - 1, TABLE.z + end * 8), 0.6, 10)));
  const chairs = [JACK_SEAT, CHAIR].flatMap((seat, k) => {
    const back = k ? 1 : -1;
    return [-1, 1].flatMap((side) => [tube(v(seat.x + side * 4.2, 0, seat.z - back * 4), v(seat.x + side * 4.2, seat.y - 1, seat.z - back * 4), 0.4, 10), tube(v(seat.x + side * 4.2, 0, seat.z + back * 5), v(seat.x + side * 4.2, 20, seat.z + back * 6), 0.4, 10)]);
  });
  // his harpoon on its hooks under the notices: the shaft, the barbed head, the coil of its cable's eye
  const spear = [tube(v(-29, 11.5, -hz + 4.5), v(20, 11.5, -hz + 4.5), 0.75, 14), tube(v(-31, 11.5, -hz + 4.5), v(-29, 11.5, -hz + 4.5), 1.05, 14), rotateZ(new THREE.ConeGeometry(1.5, 7, 12), -Math.PI / 2).translate(23.5, 11.5, -hz + 4.5).toNonIndexed(), ...[-1, 1].map((side) => rotateZ(new THREE.ConeGeometry(0.5, 5.4, 8), Math.PI / 2 + side * 0.42).translate(18.4, 11.5 + side * 2, -hz + 4.5).toNonIndexed()), ...[-20, 8].map((x) => box(1.4, 3, 4.5, x, 10.4, -hz + 2.2))];
  const bulbs = [{ x: -15, z: 4 }, OVER_CHAIR];
  const cage = bulbs.flatMap(({ x, z }) => [box(5, 1, 5, x, top - 0.6, z), ...[0, 1, 2, 3].map((k) => tube(v(x + 1.9 * cos(k * Math.PI / 2), top - 1, z + 1.9 * sin(k * Math.PI / 2)), v(x + 1.4 * cos(k * Math.PI / 2), top - 5.4, z + 1.4 * sin(k * Math.PI / 2)), 0.14, 6))]);
  root.add(new THREE.Mesh(joined([...ribs, ...pipes, ...legs, ...chairs, ...spear, ...cage].map((part) => boxUv(part, 30))), steel));
  root.add(laid([box(TABLE.wide, 1.2, TABLE.deep, 0, TABLE.top - 0.6, TABLE.z)], paintedSteel(SEED + 4, 0x4c4a40), FURNITURE_TILE));
  root.add(laid([JACK_SEAT, CHAIR].flatMap((seat, k) => [pad(10, 1.6, 10, 0.7).translate(seat.x, seat.y - 0.8, seat.z), pad(9.4, 7, 1.4, 0.6).translate(seat.x, 17, seat.z + (k ? 5.8 : -5.8))]), upholstery(SEED + 5, 0x5a3324), 20));
  root.add(new THREE.Mesh(joined(bulbs.map(({ x, z }) => new THREE.SphereGeometry(1.05, 20, 14).translate(x, top - 3.4, z).toNonIndexed())), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc489).multiplyScalar(1.6), toneMapped: false })));

  // the bunk along the wall, its blanket never folded; lockers; what a man keeps who lives in one room
  root.add(laid([box(16, 2, 54, hx - 9, 9, -6), box(1.2, 9, 54, hx - 17, 5, -6)], paintedSteel(SEED + 6, 0x51493c), FURNITURE_TILE), laid([pad(15, 2.6, 52, 1).translate(hx - 9, 11, -6), pad(13, 2.6, 9, 1.1).translate(hx - 9, 13, -26)], upholstery(SEED + 7, 0x6b6250), 24));
  const clutter = new Clutter();
  crate(clutter, v(-hx + 8, 0, 20), 0.1, 13, 12, 18, 'olive', ['TUG 40', 'SPARES']);
  cableCoils(clutter, v(-hx + 9, 12, 21), 2);
  mugs(clutter, [[-1.6, TABLE.top, -4.5]]);
  bottles(clutter, [[17, TABLE.top, -4, false, 1], [19.5, TABLE.top, 5, true, 2]]);
  tools(clutter, v(-17, TABLE.top, 6), 5, 5, SEED + 8);
  clutter.build(root);

  // the notices on the wall, and the screen
  EARLIER.forEach((sum, k) => {
    const paper = new THREE.Mesh(rotateZ(new THREE.PlaneGeometry(8.6, 12.1), [0.05, -0.03, 0.02, -0.05, 0.03][k]), new THREE.MeshStandardMaterial({ map: posterTexture(sum, 1 - k / (EARLIER.length - 1)), roughness: 0.9 }));
    paper.position.set(HANGS[k], 26 + (k % 2) * 1.3, -hz + 0.35);
    root.add(paper);
  });
  const stand = new THREE.Group();
  stand.position.copy(SCREEN_AT);
  setFromEuler(stand.quaternion, 0, SCREEN.turn, 0);
  stand.add(laid([box(SCREEN.wide + 1.4, SCREEN.high + 1.4, 1.6, 0, 0, -0.9), box(1.4, 3, 1.2, 0, -SCREEN.high / 2 - 1.4, -1), box(6, 0.5, 4.4, 0, -6.75, -0.8), casing(9, 6.4, 2, 0.4).translate(0, -0.4, -2.4), ...[-1.8, -1, -0.2, 0.6, 1.4].map((y) => box(6, 0.28, 0.3, 0, y, -3.4))], paintedSteel(SEED + 9, 0x55524a), FURNITURE_TILE));
  // slots down both edges of its back for the air, and a screw at every corner
  const slots = [-5.8, 5.8].flatMap((x) => Array.from({ length: 11 }, (_, k) => box(1.3, 0.22, 0.12, x, -3 + k * 0.6, -1.72)));
  const screws = [-1, 1].flatMap((x) => [-1, 1].map((y) => rotateX(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12), Math.PI / 2).translate(x * (SCREEN.wide / 2 + 0.3), y * (SCREEN.high / 2 + 0.3), -1.72).toNonIndexed()));
  stand.add(new THREE.Mesh(joined([...slots, ...screws]), new THREE.MeshStandardMaterial({ color: 0x12110f, roughness: 0.7, metalness: 0.3 })));
  // the depot's inventory sticker on its back
  stand.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(4.4, 1.3), Math.PI).translate(-1.4, 3.9, -1.74), new THREE.MeshStandardMaterial({ map: printedLine('7731-B', { ink: '#2a2620', ground: '#d8cfb4', wide: 256, high: 76, size: 0.6 }), roughness: 0.9 })));
  // its cable, out of its back and over the table's edge
  stand.add(new THREE.Mesh(joined(tubeRun([v(2.6, -3, -3.2), v(3.4, -5, -4.6), v(4.6, -6.8, -6), v(9, -6.8, -8.5)], 0.22, 8)), new THREE.MeshStandardMaterial({ color: 0x141312, roughness: 0.8 })));
  const shown = SUMS.map(screenNotice);
  const glass = new THREE.MeshBasicMaterial({ map: shown[0], toneMapped: false });
  stand.add(new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.wide, SCREEN.high), glass));
  root.add(stand);

  const worn = helmet(steel);
  worn.position.copy(HELMET);
  root.add(worn);
  hangLamps(root, LAMPS, SPILLS);

  root.userData.play = (t: number) => {
    glass.map = shown[t < RAISED ? 0 : 1];
    // it blinks twice as the new sum comes in, softly
    const since = t - RAISED;
    glass.color.setScalar(since > 0 && since < 1.2 ? 1 + 0.35 * Math.abs(sin((since * Math.PI) / 0.6)) : 1);
    setFromEuler(worn.quaternion, 0, helmetTurn(t), 0);
  };
  root.userData.play(0);
  return (built = placed(root, AT, [{ y: 0, rect: [-hx, -hz, hx, hz] }, { y: TABLE.top, rect: [-TABLE.wide / 2, TABLE.z - TABLE.deep / 2, TABLE.wide / 2, TABLE.z + TABLE.deep / 2] }]));
}
