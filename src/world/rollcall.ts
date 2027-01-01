import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { atan2, cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { between } from '../view/film';
import { paneGlass } from '../view/glass';
import { printedLine, printedSheet } from '../view/paper';
import { boxUv, GOLD_TILE } from '../view/surfaces';
import { canvas, toTexture } from '../view/textures';
import { coat, PANEL_TILE, resin } from './clinic';
import { box, FACING_X, joined, laid, lampshade, placed, tube } from './fittings';
import { hangLamps, type Lamp } from './lamps';
import { STATION_AT } from './triton';
import { brandFinish } from './yacht';

/**
 * The roll call in the hall of the Memorial Station, where chapter 14 begins (docs/campaign/STORY.md,
 * "How a chapter begins"): an old admiral in dress uniform before forty chairs. He calls a name,
 * waits, nods, ticks it off, and calls the next. On every chair stands a card with his own name on
 * it and a number: they are the bodies he has had. The fortieth is the one he has now, and he answers.
 *
 * In a frame of its own (the floor at y 0, he at +x facing his chairs); what moves is a function
 * of the film's time.
 */
const SEED = 14400;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const AT = v(STATION_AT.x, STATION_AT.y + 24000, STATION_AT.z + 9000);
export const inRollcall = (at: THREE.Vector3) => at.clone().add(AT);
/** The hall: its end walls' x, half its width, its height (units: 8.5 m by 5.2 m, 3.1 m high). */
export const HALL = { from: -106, to: 64, half: 52, high: 62 } as const;
/** The chairs: eight rows of five; the first row's x, the next one's step, the places' distance. */
export const CHAIRS = { rows: 8, seats: 5, first: 14, step: 14.5, apart: 13 } as const;
/** The fortieth, taken out of the first row and set by the lectern: the chair of the one still living, no card on it. */
export const HIS_CHAIR = v(30, 0, -25);

/** The admiral behind his lectern; the open book's middle on it, how far it leans. */
export const ADMIRAL = v(48, 0, 0);
const BOOK = v(39.6, 21.6, 0);
const LEAN = 0.32;

/** What happens when (s of the film): the first name, ticked off; the second; the cards; ticked off; the last; he answers; ticked off; the end. */
export const CALLS_FIRST = 1.6;
export const TICK = 4.6;
export const CALLS_SECOND = 6.4;
export const TICKS_ON = 11.4;
export const CALLS_LAST = 14.4;
export const ANSWERS = 17.2;
export const LAST_TICK = 19.4;
export const ROLL_SECONDS = 21.6;

/** Where on the page he ticks at `t`: line by line down its right side. */
const line = (k: number) => {
  // how far down the leaf the row lies from its middle, towards him (see page)
  const down = ((130 + 72 * k) / 720 - 0.5) * 8.6;
  return BOOK.clone().add(v(down * cos(LEAN), 0.06 - down * sin(LEAN), -4.2));
};
export const tickAt = (t: number) => line(t < CALLS_SECOND ? 3 : t < CALLS_LAST ? 4 : 5);

/** His right wrist (units): resting on the lectern's edge, the pen at the page for each tick. */
export function admiralHand(t: number): THREE.Vector3 {
  const rest = v(42.8, 21.7, -6.4);
  const writes = Math.max(...[TICK, TICKS_ON, LAST_TICK].map((when) => between(t, when - 0.7, when - 0.1) * (1 - between(t, when + 0.5, when + 1.2))));
  // the tick itself: a little down and up again
  const stroke = [TICK, TICKS_ON, LAST_TICK].reduce((sum, when) => sum + sin(Math.PI * between(t, when - 0.1, when + 0.4)), 0);
  return rest.lerp(tickAt(t).add(v(3, 2.1 - 0.25 * stroke, -1 + 0.3 * stroke)), writes);
}

/** Where on the pen his fingers are, from its point; and where they have it. */
const PEN_HELD = v(0.6, 0.81, -0.32);
export const admiralHolds = (t: number) => admiralHand(t).add(v(-3, -1.4, 1)).add(PEN_HELD);

/** Where he looks: at the chair he calls, down at the page, along the rows, at his own chair, at nobody. */
export function admiralGaze(t: number): THREE.Vector3 {
  const chair = (row: number, seat: number) => v(CHAIRS.first - row * CHAIRS.step, 21, (seat - 2) * CHAIRS.apart);
  const page = BOOK.clone();
  for (const when of [TICK, TICKS_ON, LAST_TICK]) if (t > when - 0.9 && t < when + 0.6) return page;
  if (t < CALLS_FIRST - 0.3) return page;
  if (t < CALLS_SECOND - 0.6) return chair(0, 2);
  if (t < CALLS_LAST - 0.9) return chair(0, 1);
  if (t < ANSWERS - 0.5) return HIS_CHAIR.clone().setY(21);
  return chair(3, 2).setY(30);
}

/** The film's cameras: the cards on the first chairs; the hall and he before it; his face; along the first row's cards, the camera going from one to the next as he goes on; the book; his own chair and he behind it. */
export const ROLL_EYES: readonly { seconds: number; from: THREE.Vector3; to?: THREE.Vector3; at: THREE.Vector3; atTo?: THREE.Vector3 }[] = [
  { seconds: 2.4, from: v(31, 20.5, -4), at: v(CHAIRS.first, 12, -4) },
  { seconds: 2, from: v(-60, 43, 26), at: v(34, 24, -4) },
  { seconds: CALLS_SECOND + 0.6 - 4.4, from: v(17, 33, 9), at: v(48, 30.5, -1) },
  // what stands on the chairs, one after the other
  { seconds: TICKS_ON - 1 - CALLS_SECOND - 0.6, from: v(33, 22, 23), to: v(33, 22, -9), at: v(CHAIRS.first, 12.5, 25), atTo: v(CHAIRS.first, 12.5, -11) },
  { seconds: CALLS_LAST - 0.6 - TICKS_ON + 1, from: v(43.5, 37, 7.5), at: v(39.2, 21.8, -1.6) },
  { seconds: ROLL_SECONDS - CALLS_LAST + 0.6, from: v(17, 23.5, -35), at: v(40.5, 22.5, -9) },
];

/** The bulb of the lamp that hangs over his lectern (units). */
const PENDANT = v(34, 45, 5);
const LAMPS: readonly Lamp[] = [
  // the lamp hung over the lectern, two weak ones over the rows
  { at: [PENDANT.x, PENDANT.y, PENDANT.z], aim: [45, 24, -2], color: 0xffe2b4, level: 2.4, angle: 0.85, penumbra: 0.85, soft: 6, reach: 110, rank: 0, air: 0.6e-4 },
  { at: [6, 60, 0], aim: [8, 8, 0], color: 0xe8ecf4, level: 2.9, angle: 0.8, penumbra: 0.9, soft: 6, reach: 110, rank: 1, housing: { look: 'cage', off: 2 } },
  { at: [-58, 60, 0], aim: [-58, 8, 0], color: 0xdfe6f2, level: 0.9, angle: 0.9, penumbra: 0.95, reach: 110, housing: { look: 'cage', off: 2 } },
];

const INK = '#22202a';
const PAPER = '#efe9da';

/** A chair of steel tube with a wooden seat and back, facing +x, its feet on the origin. */
function chair(): { steel: THREE.BufferGeometry[]; wood: THREE.BufferGeometry[] } {
  const steel = [-1, 1].flatMap((side) => [
    tube(v(4, 0, side * 4.2), v(3.4, 9, side * 4.2), 0.32, 8), tube(v(-4.6, 0, side * 4.2), v(-3.6, 9, side * 4.2), 0.32, 8),
    tube(v(-3.6, 9, side * 4.2), v(-5.2, 19, side * 4.2), 0.32, 8), tube(v(3.4, 8.9, side * 4.2), v(-3.6, 8.9, side * 4.2), 0.32, 8),
  ]);
  return { steel, wood: [box(8.6, 0.5, 9, 0, 9.4, 0), rotateZ(box(0.45, 5, 8.6, 0, 0, 0), 0.16).translate(-4.6, 16, 0)] };
}

/** The open book's right page: his name down it, line for line, ticked but for the last three. */
function page(): THREE.Texture {
  return printedSheet(512, 720, PAPER, (g) => {
    g.fillStyle = INK;
    g.font = '600 26px Michroma, sans-serif';
    g.fillText(t('ROLL CALL'), 40, 56, 430);
    g.fillRect(40, 84, 432, 2);
    for (let k = 0; k < 6; k++) {
      const y = 130 + k * 72;
      g.fillStyle = '#1b2a6b';
      g.font = 'italic 500 40px Georgia, serif';
      g.fillText(`Vey, C.   ${35 + k}`, 48, y, 330);
      g.fillStyle = 'rgba(34, 32, 42, 0.35)';
      g.fillRect(40, y + 28, 432, 1.5);
    }
  });
}

/** A slab of the wall of names: rank upon rank of them, too many to read. */
function theDead(slab: number): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(660, 960);
  const r = new Randomizer(SEED + 20 + slab);
  const pick = (from: string) => from[Math.floor(r.range(0, from.length))];
  g.font = '500 17px Michroma, sans-serif';
  g.fillStyle = 'rgba(196, 188, 166, 0.8)';
  for (let column = 0; column < 4; column++) for (let row = 0; row < 38; row++) {
    const name = `${pick('ABCDEFGHJKLMNOPRSTVW')}. ${pick('BDFGHKLMNPRSTVW')}${pick('AEIOU')}${pick('LMNRST')}${pick('AEIO')}${pick('KLNRSTX')}`;
    g.fillText(name, 14 + column * 162, 34 + row * 24.4, 146);
  }
  return toTexture(element);
}

/** The Navy's colors: navy blue under a stripe of old gold, the eight planets' rings in it, washed out. */
const colors = () =>
  printedSheet(340, 560, '#1c2940', (g) => {
    g.fillStyle = '#8f7440';
    g.fillRect(0, 392, 340, 34);
    g.strokeStyle = '#a89468';
    g.lineWidth = 4;
    for (let k = 1; k <= 8; k++) {
      g.beginPath();
      g.arc(170, 196, 14 + k * 14, 0, 2 * Math.PI);
      g.stroke();
    }
    g.fillStyle = '#b0702c';
    g.beginPath();
    g.arc(170, 196, 13, 0, 2 * Math.PI);
    g.fill();
  });

let built: THREE.Group | null = null;

/** The hall, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` the pen into his hand. */
export function rollcall(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { from, to, half, high } = HALL;
  const long = to - from;
  const mid = (to + from) / 2;
  const { trim: gold } = brandFinish(SEED);
  const grey = coat(SEED + 1, 0x6d747c);
  const navy = coat(SEED + 2, 0x1b2638);
  const wood = coat(SEED + 3, 0x5a3a22);

  // the hall: grey walls over a navy skirting, ribs, a polished floor, windows on the plain along one side
  root.add(laid([box(long, 2, half * 2, mid, -1, 0)], resin(SEED + 4), 60));
  const panes = [-78, -44, -10, 24];
  const wall = [box(2, high, half * 2, from - 1, high / 2, 0), box(2, high, half * 2, to + 1, high / 2, 0), box(long, 2, half * 2, mid, high + 1, 0), box(long, high, 2, mid, high / 2, half + 1), box(long, 24, 2, mid, 12, -half - 1), box(long, high - 50, 2, mid, 50 + (high - 50) / 2, -half - 1)];
  const edges = [from, ...panes.flatMap((x) => [x - 11, x + 11]), to];
  for (let k = 0; k < edges.length; k += 2) wall.push(box(edges[k + 1] - edges[k], 26, 2, (edges[k] + edges[k + 1]) / 2, 37, -half - 1));
  root.add(laid(wall, grey, PANEL_TILE));
  root.add(laid([...[-1, 1].map((side) => box(long, 9, 0.8, mid, 4.5, side * (half - 0.4))), box(0.8, 9, half * 2, to - 0.4, 4.5, 0), ...[-95, -61, -27, 7, 41].flatMap((x) => [-1, 1].map((side) => box(3, high, 1.8, x, high / 2, side * (half - 0.9))))], navy, PANEL_TILE));
  for (const x of panes) root.add(new THREE.Mesh(new THREE.PlaneGeometry(22, 26).translate(x, 37, -half - 0.6), paneGlass({ color: 0x0c1016, opacity: 0.12, side: THREE.DoubleSide })));
  // what it is for, over his head
  const motto = new THREE.Mesh(new THREE.PlaneGeometry(62, 7.6).applyMatrix4(FACING_X), new THREE.MeshStandardMaterial({ map: printedLine('MEMORIAL STATION', { ink: '#d8b25a', ground: '#1b2638', wide: 1024, high: 126, size: 0.42 }), roughness: 0.5 }));
  rotateY(motto.geometry, Math.PI).translate(to - 0.2, 49, 0);
  root.add(motto);

  // the chairs, a card on every one but his: his name, and which of his bodies it stands for, the first at the back
  const made = chair();
  const [steel, seats]: THREE.BufferGeometry[][] = [[], []];
  const spots: { spot: THREE.Vector3; body: number }[] = [];
  for (let row = 0; row < CHAIRS.rows; row++) for (let seat = 0; seat < CHAIRS.seats; seat++) {
    const body = CHAIRS.rows * CHAIRS.seats - row * CHAIRS.seats - seat;
    spots.push({ body, spot: body === CHAIRS.rows * CHAIRS.seats ? HIS_CHAIR : v(CHAIRS.first - row * CHAIRS.step, 0, (seat - (CHAIRS.seats - 1) / 2) * CHAIRS.apart) });
  }
  for (const { spot, body } of spots) {
    steel.push(...made.steel.map((part) => part.clone().translate(spot.x, 0, spot.z)));
    seats.push(...made.wood.map((part) => part.clone().translate(spot.x, 0, spot.z)));
    if (spot === HIS_CHAIR) continue;
    const card = rotateZ(new THREE.PlaneGeometry(6.8, 3.7).applyMatrix4(FACING_X), 0.2).translate(spot.x - 1.6, 11.6, spot.z);
    root.add(new THREE.Mesh(card, new THREE.MeshStandardMaterial({ map: printedLine(`C. VEY  ${body}`, { ink: INK, ground: PAPER, wide: 340, high: 185, size: 0.27 }), color: 0xa8a296, roughness: 0.95, side: THREE.DoubleSide })));
  }
  root.add(laid(steel, coat(SEED + 5, 0x8a8f94), 10), laid(seats, wood, 24));

  // the lamp over the lectern, on its cord
  const shade = lampshade(5.4, 4, 0xffe2b4);
  shade.position.copy(PENDANT).add(v(0, 1.3, 0));
  root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 14).translate(PENDANT.x, PENDANT.y, PENDANT.z), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2b4).multiplyScalar(1.6), toneMapped: false })));
  root.add(laid([tube(v(PENDANT.x, PENDANT.y + 3, PENDANT.z), v(PENDANT.x, high, PENDANT.z), 0.22, 8)], navy, 10));

  // the dead: the wall across from the windows full of their names, engraved in slabs between the ribs
  const slabs = [-78, -44, -10, 24];
  root.add(laid(slabs.map((x) => box(28, 40, 1, x, 32, half - 0.4)), coat(SEED + 8, 0x23272c), 40));
  slabs.forEach((x, k) => root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(26.4, 38.4), Math.PI).translate(x, 32, half - 0.94), new THREE.MeshStandardMaterial({ map: theDead(k), transparent: true, roughness: 0.6, depthWrite: false }))));
  // the Navy's flag at his back, hanging as cloth hangs where little pulls at it, and a wreath before the lectern's end
  const flag = new THREE.PlaneGeometry(17, 28, 34, 6);
  const { position: on } = flag.attributes;
  for (let i = 0; i < on.count; i++) on.setZ(i, 0.9 * sin(on.getX(i) * 1.15) * (0.55 - on.getY(i) / 62));
  flag.computeVertexNormals();
  root.add(new THREE.Mesh(rotateY(flag, -Math.PI / 2).translate(to - 4, 28, 27), new THREE.MeshStandardMaterial({ map: colors(), roughness: 0.95, side: THREE.DoubleSide })));
  root.add(laid([tube(v(to - 4, 0, 36.4), v(to - 4, 45, 36.4), 0.45, 12), tube(v(to - 4, 42.4, 37), v(to - 4, 42.4, 18), 0.35, 10), rotateX(new THREE.CylinderGeometry(4, 4.4, 1, 28), 0).translate(to - 4, 0.5, 36.4).toNonIndexed()], coat(SEED + 9, 0x4a4238), 10));
  const r = new Randomizer(SEED + 10);
  const leaves: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 260; k++) {
    const [round, out, turn] = [r.range(0, 2 * Math.PI), r.range(-1, 1), r.range(-0.7, 0.7)];
    const one = new THREE.PlaneGeometry(0.9, 2.6, 2, 3);
    const { position: p } = one.attributes;
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [p.getX(i), p.getY(i) / 1.3];
      p.setX(i, x * (1 - 0.85 * y * y));
      p.setZ(i, 0.35 * Math.abs(x) - 0.3 * y * y);
    }
    one.computeVertexNormals();
    leaves.push(rotateZ(rotateX(one, r.range(-0.5, 0.5)), turn).translate(5.2 + out * 1.1, 0, r.range(0.2, 1.3)).applyMatrix4(new THREE.Matrix4().makeBasis(v(cos(round), sin(round), 0), v(-sin(round), cos(round), 0), v(0, 0, 1))).toNonIndexed());
  }
  const wreath = new THREE.Mesh(joined(leaves), new THREE.MeshStandardMaterial({ color: 0x2c3a20, roughness: 0.7, side: THREE.DoubleSide }));
  wreath.applyMatrix4(new THREE.Matrix4().lookAt(v(-1, 0.28, 0), v(0, 0, 0), v(0, 1, 0)).setPosition(33.4, 7.4, 17));
  root.add(wreath, laid([tube(v(35.4, 13, 17), v(37.5, 0, 17), 0.3, 8), tube(v(35, 13, 17), v(32.2, 0, 13.6), 0.3, 8), tube(v(35, 13, 17), v(32.2, 0, 20.4), 0.3, 8)], navy, 10));

  // the lectern, its gold emblem, the open book
  const top = rotateZ(box(11, 0.8, 21, 0, 0, 0), -LEAN).translate(BOOK.x + 0.4, BOOK.y - 0.75, 0);
  root.add(laid([top, box(6.4, BOOK.y - 1.6, 15, BOOK.x + 0.6, (BOOK.y - 1.6) / 2, 0), box(9, 1.2, 18, BOOK.x + 0.6, 0.6, 0)], wood, 24));
  const emblem = rotateZ(new THREE.CylinderGeometry(3.6, 3.6, 0.35, 48), Math.PI / 2).translate(BOOK.x - 2.75, 13, 0);
  root.add(new THREE.Mesh(boxUv(emblem.toNonIndexed(), GOLD_TILE), gold));
  // read from +x: its lines run from +z to -z, down the page towards him
  const leaf = (side: number, map: THREE.Texture | null) => {
    const plane = rotateY(rotateX(new THREE.PlaneGeometry(6.6, 8.6), -Math.PI / 2), Math.PI / 2);
    return new THREE.Mesh(rotateZ(plane, -LEAN).translate(BOOK.x, BOOK.y + 0.3, side * 3.4), new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0xefe9da, roughness: 0.85 }));
  };
  root.add(leaf(-1, page()), leaf(1, null));
  root.add(laid([rotateZ(box(9, 0.45, 14.4, 0, 0, 0), -LEAN).translate(BOOK.x, BOOK.y, 0)], coat(SEED + 6, 0x6b1f22), 14));
  // the ticks: two strokes each, those of the names before already there
  const red = new THREE.MeshStandardMaterial({ color: 0xa3161c, roughness: 0.6 });
  const tick = (k: number) => {
    const at = line(k).add(v(0, 0.36, -1.4));
    return new THREE.Mesh(joined([tube(at.clone().add(v(-0.1, 0.05, 0.4)), at.clone().add(v(0.25, -0.08, 0.15)), 0.05, 6), tube(at.clone().add(v(0.25, -0.08, 0.15)), at.clone().add(v(-0.4, 0.13, -0.45)), 0.05, 6)]), red);
  };
  const ticks = [3, 4, 5].map(tick);
  root.add(...ticks, ...[0, 1, 2].map(tick));
  const pen = laid([tube(v(0, 0, 0), v(1.7, 2.3, -0.9), 0.16, 10)], coat(SEED + 7, 0x15161c), 10);
  root.add(pen);
  hangLamps(root, LAMPS);

  root.userData.play = (now: number) => {
    [TICK, TICKS_ON, LAST_TICK].forEach((when, k) => (ticks[k].visible = now >= when + 0.2));
    pen.position.copy(admiralHolds(now)).sub(PEN_HELD);
  };
  const at = new THREE.Vector3();
  root.userData.hold = (_: number, grip: THREE.Object3D) => {
    pen.position.copy(root.worldToLocal(gripOf(grip, at))).sub(PEN_HELD);
  };
  root.userData.play(0);
  return (built = placed(root, AT, [{ y: 0, rect: [from, -half, to, half] }]));
}

/** Which way he stands (rad about y): at his chairs. */
export const ADMIRAL_FACES = atan2(-1, 0);
