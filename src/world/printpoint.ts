import * as THREE from 'three';
import { sin } from '../detmath';
import { rotateX, rotateZ } from '../detthree';
import type { Surface } from '../view/contact';
import { berthTexture, marksTexture } from '../view/homespun';
import { LOGO_LIGHT, logoSign, screenTexture } from '../view/surfaces';
import { coat, cushion, deckMirror, enamel, FLOOR_TILE, lidGlass, PANEL_TILE, resin, stainless, wool } from './clinic';
import { box, casing, FACING_X, joined, laid, pad, pipeRun, placed, roomWalls, sagging, tube, tubeRun, type Wall, wallTrim } from './fittings';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * BodyPress's print point over Miranda (docs/campaign/STORY.md, "Automatic Renewal"), a scene in
 * person (see campaign/scenes, 'printpoint'): one printer, one berth, one chair, kept clean by
 * nobody but the clone of the day. White enamel, a shelf of the same suit folded a hundred times,
 * a basin, a towel, a window on the ship nobody has flown for three years; and beside the chair
 * 1,107 marks, one a morning, each made by a clone who took himself for the first (`marksTexture`).
 * Built in its own frame (the floor's middle at the origin, y up, the printer at -x, the window at
 * -z).
 */

/** Where the room hangs: far under the field of its place, out of every view. */
export const PRINTPOINT = new THREE.Vector3(26000, -16000, 9000);
/** The room's inner half extents (units: 5.2 m long, 3.2 m wide, 2.5 m high). */
const HALF = new THREE.Vector3(52, 25, 32);
const SEED = 1108;
/** The board under the window he sits at (units, 75 cm high), and his seat's height, on which his figure sits. */
const BOARD = { from: -20, to: 0, z: -22, half: 10, top: 15 } as const;
export const PRINT_SPOTS = { host: new THREE.Vector3(18, 0, -10), clone: new THREE.Vector3(-28.5, 9.6, -21) } as const;
export const PRINT_EYE = 34;
const WINDOW = { x: -8, y: 29, radius: 10 } as const;
export const PRINTER = { z: 6, half: 11, top: 44 } as const;

/** The light: one cold lamp in the ceiling over the board, the printer's own pale one behind its glass; everything else falls off into grey. */
const LAMPS: readonly Lamp[] = [
  { at: [-12, HALF.y * 2 - 2.5, -14], aim: [-16, 0, -18], color: 0xdfe8f2, level: 1.35, angle: 1.05, penumbra: 0.85, soft: 7, reach: 140, rank: 0, air: 0.5e-4, wide: 0.45 },
];
const SPILLS: readonly Spill[] = [
  { at: [-49, 24, PRINTER.z - 5], color: 0x9fd4e6, level: 0.55, reach: 46 },
  { at: [WINDOW.x, WINDOW.y, -26], color: 0x86b4c0, level: 0.35, reach: 34 },
];
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] },
  { y: BOARD.top, rect: [BOARD.from, BOARD.z - BOARD.half, BOARD.to, BOARD.z + BOARD.half] },
];

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lathe = (points: readonly (readonly [number, number])[], sides = 32) => new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), sides).toNonIndexed();
/** Light and nothing else, `by` times as bright as its color. */
const alight = (color: number, by: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(by), toneMapped: false });

/** One of a printer's rings, half round whoever lies in its cradle, `y` over the floor. */
export const printingRing = (y: number) => rotateX(new THREE.TorusGeometry(8.2, 0.55, 8, 40, Math.PI), Math.PI / 2).applyMatrix4(FACING_X).translate(2.4, y, 0).toNonIndexed();

/**
 * A clone printer: an upright cabinet with a round-shouldered door of glass, behind it the cradle a
 * body is printed in, leaning back, and the rings that run up and down over it (at `rings`, over the
 * floor), a grate in the floor before it. In its own frame: its back's foot at the origin, its
 * door towards +x; its parts by what they are made of, `lit` its light.
 */
function printer(rings: readonly number[]) {
  const { half: ph, top: pt } = PRINTER;
  const white = [...[-1, 1].map((s) => pad(13, pt, 5, 1.2).translate(6.5, pt / 2, s * (ph + 2.2))), pad(13, 5, ph * 2 + 9, 1.2).translate(6.5, pt - 1.5, 0), pad(14, 4, ph * 2 + 9, 1).translate(7, 2, 0)];
  const lit = joined([box(0.4, 0.5, ph * 2 - 2, 9, pt - 4.3, 0), ...[-1, 1].map((s) => box(0.4, pt - 12, 0.5, 3, pt / 2, s * (ph - 0.6)))]);
  const grey = [rotateZ(pad(1.4, 34, 9, 0.6), 0.09).translate(4.4, 21, 0)];
  const metal = [...rings.map(printingRing), ...[-1, 1].map((s) => tube(v(3, 4, s * 8.8), v(3, pt - 4, s * 8.8), 0.4, 10)), tube(v(14.4, 18, 6.4), v(14.4, 27, 6.4), 0.35, 10)];
  const dark = [box(0.6, pt - 7, ph * 2 + 2, 0.8, pt / 2, 0), pad(11, 0.5, 15, 0.2).translate(21, 0.25, 0)];
  const door = new THREE.CylinderGeometry(ph + 1.6, ph + 1.6, pt - 8, 40, 1, true, 0.42, Math.PI - 0.84).scale(0.42, 1, 1).translate(9.4, pt / 2, 0).toNonIndexed();
  return { white, metal, grey, dark, lit, door };
}

/** A printer stood at `x` and `z` on a room's floor, its parts among the room's own of each material: its light and its door, for the room to lay in theirs. */
export function standPrinter(rings: readonly number[], x: number, z: number, into: Record<'white' | 'metal' | 'grey' | 'dark', THREE.BufferGeometry[]>) {
  const machine = printer(rings);
  for (const part of ['white', 'metal', 'grey', 'dark'] as const) into[part].push(...machine[part].map((g) => g.translate(x, 0, z)));
  return { lit: machine.lit.translate(x, 0, z), door: machine.door.translate(x, 0, z) };
}

let built: THREE.Group | null = null;

/** The room, built the first time. */
export function printpoint(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { x: hx, y: hy, z: hz } = HALF;
  const high = hy * 2;
  const mirror = deckMirror();
  const polished = stainless(SEED);
  polished.envMap = mirror;
  const [metal, white, grey, dark]: THREE.BufferGeometry[][] = [[], [], [], []];

  // floor, walls and ceiling in the company's white
  root.add(laid([box(hx * 2, 4, hz * 2, 0, -2, 0)], resin(SEED), FLOOR_TILE));
  root.add(laid([...roomWalls(HALF), box(hx * 2, 4, hz * 2, 0, high + 2, 0)], enamel(SEED + 1, 0xc4c8c8), PANEL_TILE));
  const window: Wall = { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: high, bare: [[WINDOW.x - WINDOW.radius - 2.4, WINDOW.x + WINDOW.radius + 2.4]] };
  const shelves: Wall = { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: high };
  grey.push(...wallTrim(window), ...wallTrim(shelves));
  metal.push(...pipeRun(shelves, 4, [1, 0.6]));

  // the window: a thick round frame with its bolts, and the berth behind it
  const ring = (radius: number, thick: number, out: number) => new THREE.TorusGeometry(radius, thick, 12, 64).translate(WINDOW.x, WINDOW.y, -hz + out).toNonIndexed();
  metal.push(ring(WINDOW.radius + 1.1, 1.3, 0.5));
  for (let k = 0; k < 12; k++) metal.push(rotateZ(rotateX(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 6), Math.PI / 2).translate(WINDOW.radius + 1.1, 0, 0), (k / 12) * Math.PI * 2).translate(WINDOW.x, WINDOW.y, -hz + 1.9).toNonIndexed());
  root.add(new THREE.Mesh(new THREE.CircleGeometry(WINDOW.radius, 64).translate(WINDOW.x, WINDOW.y, -hz + 0.2), new THREE.MeshBasicMaterial({ map: berthTexture(), color: new THREE.Color().setScalar(0.8), toneMapped: false })));

  // the marks beside his chair, where the hand of whoever sits there reaches
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(24, 16).translate(-34, 21.5, -hz + 0.12), new THREE.MeshStandardMaterial({ map: marksTexture(), transparent: true, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 })));

  // the board under the window on its two brackets: the link's band on its stand, not lit; a cup; the screw the marks are made with
  const [middle, long] = [(BOARD.from + BOARD.to) / 2, BOARD.to - BOARD.from];
  white.push(pad(long, 1, BOARD.half * 2, 0.35).translate(middle, BOARD.top - 0.5, BOARD.z));
  for (const x of [BOARD.from + 3, BOARD.to - 3]) metal.push(tube(v(x, BOARD.top - 1, BOARD.z + 7), v(x, BOARD.top - 11, -hz + 0.4), 0.45), tube(v(x, BOARD.top - 1.2, -hz + 0.4), v(x, BOARD.top - 1.2, BOARD.z + 8), 0.45));
  const band = v(-7, BOARD.top, -25);
  metal.push(lathe([[0, 0], [1.7, 0], [1.7, 0.25], [0.3, 0.45], [0.25, 3.2], [0, 3.2]]).translate(band.x, band.y, band.z));
  dark.push(rotateX(new THREE.TorusGeometry(1.75, 0.3, 10, 40), Math.PI / 2 - 0.2).translate(band.x, band.y + 3.3, band.z).toNonIndexed(), pad(1, 0.9, 0.6, 0.2).translate(band.x, band.y + 3, band.z + 1.8));
  dark.push(...tubeRun(sagging(v(band.x, band.y + 3.4, band.z - 1.8), v(band.x + 3, band.y + 0.2, -hz + 0.5), 1.6, 12), 0.12));
  root.add(new THREE.Mesh(lathe([[0, 0], [1.05, 0], [1.35, 0.3], [1.4, 2.5], [1.3, 2.55], [1.22, 0.4], [0, 0.3]]).translate(-15, BOARD.top, -27), coat(SEED + 2, 0xb8bcbc)));
  metal.push(rotateZ(new THREE.CylinderGeometry(0.13, 0.09, 1.6, 10), Math.PI / 2 - 0.05).translate(-18, BOARD.top + 0.14, -29).toNonIndexed(), rotateZ(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 6), Math.PI / 2 - 0.05).translate(-17.2, BOARD.top + 0.28, -29).toNonIndexed());

  // breakfast, the same as every morning's: a tray with three wells, two of them empty, and the tube it came out of, rolled up from its end
  white.push(pad(8, 0.4, 5.4, 0.18).translate(-13.6, BOARD.top + 0.2, -19));
  root.add(new THREE.Mesh(joined([-2.5, 0, 2.5].map((dx) => lathe([[0, 0.05], [0.95, 0.05], [1.1, 0.3], [1.02, 0.3], [0.9, 0.12], [0, 0.12]], 24).translate(-13.6 + dx, BOARD.top + 0.4, -19.3))), new THREE.MeshStandardMaterial({ color: 0x6a7276, roughness: 0.5, metalness: 0 })));
  root.add(new THREE.Mesh(joined([rotateZ(new THREE.CylinderGeometry(0.45, 0.62, 3.4, 16), Math.PI / 2).scale(1, 0.6, 1).translate(-4.6, BOARD.top + 0.4, -17.4), rotateX(new THREE.CylinderGeometry(0.36, 0.36, 1.3, 12), Math.PI / 2).translate(-6.4, BOARD.top + 0.36, -17.4)]), new THREE.MeshStandardMaterial({ color: 0xa04a10, roughness: 0.55, metalness: 0 })));

  // his chair, bolted down: a pilot's seat, so that he is used to one
  const { x: cx, y: cy, z: cz } = PRINT_SPOTS.clone;
  const pads = [pad(9.6, 1.8, 9.6, 0.8).translate(0, -0.9, 0), ...[[9.2, 9.6, 5.6], [6.4, 3.6, 13]].map(([wide, tall, y]) => rotateX(pad(wide, tall, 1.7, 0.8).translate(0, y, 0), -0.12).translate(0, 0.4, -5.6))].map((g) => g.applyMatrix4(FACING_X).translate(cx, cy, cz));
  root.add(laid(pads, cushion(SEED + 3, 0x7a3c1e), 12));
  metal.push(tube(v(cx, 0, cz), v(cx, cy - 1.8, cz), 1.3, 20), lathe([[0, 0], [4.6, 0], [4.6, 0.5], [1.6, 1], [0, 1]]).translate(cx, 0, cz), ...[-1, 1].map((s) => tube(v(cx - 4, cy - 2, cz + s * 3.6), v(cx - 7.6, cy + 13, cz + s * 3.2), 0.4)));

  // the printer, wet and empty again, a grate in the floor before it where he stood dripping
  const { z: pz, top: pt } = PRINTER;
  const machine = standPrinter([11, 34, 36.6], -hx, pz, { white, metal, grey, dark });
  root.add(new THREE.Mesh(machine.lit, alight(0xa8dcec, 0.9)));
  const door = new THREE.Mesh(machine.door, lidGlass(SEED + 4));
  door.renderOrder = 1;
  root.add(door);
  // the brand on the lintel over its door
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.75).applyMatrix4(FACING_X).translate(-hx + 13.5, pt - 1.5, pz), new THREE.MeshBasicMaterial({ map: logoSign('bodypress'), color: new THREE.Color().setScalar(LOGO_LIGHT * 0.8), toneMapped: false }));
  root.add(logo);

  // the contract on its screen beside the printer: in good standing
  metal.push(casing(1.4, 10, 15, 0.4).translate(-hx + 0.8, 29, pz + 21.5));
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(13.4, 8.4).applyMatrix4(FACING_X).translate(-hx + 1.6, 29, pz + 21.5), new THREE.MeshBasicMaterial({ map: screenTexture(['CONTRACT 7-4401', 'STATUS  RENEWED', 'ACCOUNT  GOOD', 'LAST CALL  -1108 D', 'NEXT PRINT  06:00'], '#4d91ff'), color: new THREE.Color().setScalar(0.8), toneMapped: false })));

  // the open lockers on the other long wall: the same suit, folded, over and over, one stack begun; the basin, its mirror and the towel
  const locker = { from: -30, to: 6, deep: 10 } as const;
  const face = hz - locker.deep / 2;
  for (const y of [6, 16, 26, 36]) white.push(box(locker.to - locker.from, 0.7, locker.deep, (locker.from + locker.to) / 2, y, face));
  for (const x of [locker.from, -12, locker.to]) white.push(box(0.8, 31, locker.deep, x, 21, face));
  const [suits, trims]: THREE.BufferGeometry[][] = [[], []];
  for (const [shelf, y] of [6, 16, 26].entries())
    for (const [column, x] of [-25, -17, -7, 1].entries()) {
      const count = shelf === 2 && column === 3 ? 2 : 5;
      for (let k = 0; k < count; k++) {
        const off = 0.12 * sin(k * 5 + column * 3 + shelf);
        suits.push(pad(6.8, 1.35, 7.6, 0.6).translate(x + off, y + 1.05 + k * 1.36, face + off));
        trims.push(box(5.2, 0.24, 0.14, x + off, y + 1.05 + k * 1.36, face - 4.02 + off));
      }
    }
  root.add(laid(suits, wool(SEED + 5, 0x7c8080, 0.3), 8), new THREE.Mesh(joined(trims), new THREE.MeshStandardMaterial({ color: 0xa04a10, roughness: 0.8, metalness: 0 })));
  const basin = 26;
  white.push(pad(13, 5, 9, 1.4).translate(basin, 16, hz - 4.6), tube(v(basin, 0, hz - 3), v(basin, 14, hz - 3), 1.1, 16));
  dark.push(lathe([[0, 0], [0.5, 0], [0.5, 0.1], [0, 0.1]]).translate(basin, 18.75, hz - 5));
  metal.push(lathe([[3.8, 0], [4.2, 0.1], [4.1, 0.24], [3.7, 0.12]]).translate(basin, 18.6, hz - 5), ...tubeRun([v(basin, 18, hz - 1.4), v(basin, 23, hz - 1.4), v(basin, 24, hz - 2.2), v(basin, 24, hz - 3.8), v(basin, 23.2, hz - 4.4)], 0.32, 12));
  const glass = new THREE.MeshStandardMaterial({ color: 0xb8c0c4, metalness: 1, roughness: 0.06, envMap: mirror });
  root.add(new THREE.Mesh(box(11, 15, 0.3, basin, 34, hz - 0.4), glass));
  metal.push(box(12, 0.5, 0.7, basin, 41.8, hz - 0.4), box(12, 0.5, 0.7, basin, 26.3, hz - 0.4), tube(v(basin + 10, 26, hz - 2), v(basin + 18, 26, hz - 2), 0.3, 10));
  root.add(laid([pad(6, 11, 0.9, 0.35).translate(basin + 14, 20.7, hz - 2)], wool(SEED + 6, 0xa8a8a0), 8));

  // the door behind the visitor
  grey.push(pad(1.6, 40, 19, 0.6).translate(hx - 0.5, 20, 4));
  metal.push(pad(1, 6, 1.4, 0.3).translate(hx - 1.6, 20, -2));

  // the lamp: a flat housing let into the ceiling, its face alight
  metal.push(pad(22, 1.4, 9, 0.4).translate(-12, high - 0.7, -14));
  root.add(new THREE.Mesh(box(19, 0.3, 6.4, -12, high - 1.5, -14), alight(0xe4ecf4, 1.7)));

  root.add(laid(metal, polished, 10), laid(white, coat(SEED + 7, 0xa6acac), PANEL_TILE / 2), laid(grey, coat(SEED + 8, 0x6a7276), PANEL_TILE / 2), new THREE.Mesh(joined(dark), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.6, metalness: 0.1 })));
  hangLamps(root, LAMPS, SPILLS);
  built = placed(root, PRINTPOINT, SURFACES);
  return built;
}

/** A point of the room (in its frame, on its floor) in the world. */
export const inPrintpoint = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(PRINTPOINT);
