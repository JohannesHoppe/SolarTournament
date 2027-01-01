import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import type { CabinThing } from '../campaign/cabin';
import { MEMORIES, MEMORY_IDS, type MemoryId } from '../campaign/memories';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import type { Surface } from '../view/contact';
import { DECK_TILE, screenTexture } from '../view/surfaces';
import { canvas, hangPicture, toTexture } from '../view/textures';
import { clothOver, mattress } from './bedding';
import { cladUv, type Paint, painted } from './cladding';
import { drape, wool } from './clinic';
import { cans, Clutter, coatOnHook, crate, extinguisher, looseSheets, mugs, paperStack, tools } from './clutter';
import { box, deckPlate, FURNITURE_TILE, joined, laid, lampshade, paintedSteel, pipeRun, placed, roomSteel, roomWalls, tube, type Wall, wallTrim } from './fittings';
import { fit, Fixtures } from './fixtures';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { mementoOf, shelf, tagRail } from './shelf';
import { Noise } from './noise';
import { tickingTexture } from '../view/paper';

/**
 * The Host's own cabin aboard Patience (docs/campaign/STORY.md, "The cabin"; what is touched there
 * is campaign/cabin): the hauler's old paint locker, 4.2 by 2.7 m, no window. A narrow bunk with a
 * lumpy mattress along one wall, over it the instant photographs of the good memories, a pencilled
 * frame where one is missing; a desk across the end with an old laptop, a lamp and what he never
 * clears away; along the other wall the shelf of souvenirs with the logbook and the death album,
 * and by the door the rail of tags (both world/shelf). One bulb behind its guard under the middle of
 * the ceiling lights the room; a lamp clipped over the bunk throws its pool on the photographs, the
 * desk has its lamp and its screen, the souvenirs a spot and the tags a bulb of their own; what none of them reaches is dark.
 */

/** Where the cabin hangs (units), beside the galley 2 km over Rheasilvia's claims. */
export const BUNK = new THREE.Vector3(4000, 40000, 0);
/** The room's inner half extents (units). */
export const BUNK_HALF = new THREE.Vector3(42, 25, 27);
/** Where the clone stands, a step in from the door, its eyes' height, and how near they see (units). */
export const BUNK_DOOR = new THREE.Vector3(31, 0, 2);
export const BUNK_EYE = 34;
export const BUNK_NEAR = 2;
const SEED = 9100;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The bunk: its middle, its length along x and its width, and its mattress's top (units). */
const BED = { x: -21, z: -18.5, length: 40, width: 16, top: 9.5 } as const;
/** The desk across the end wall: how deep, from where to where along z, and its top. */
const DESK = { deep: 13, from: -9, to: 23, top: 15 } as const;
/** The laptop's hinge on the desk, and how far its lid leans back (rad). */
const LAPTOP = { x: -37, z: 6, lean: 0.3 } as const;

/** An instant photograph (units, 17 by 20 cm) with its picture's side, and how they hang: five in a row over the bunk. */
const PHOTO = { width: 3.4, height: 4, picture: 2.9 } as const;
const ACROSS = 5;
const PITCH = { x: 5, y: 5.6 } as const;
const WALL_MIDDLE = v(-20, 31, -BUNK_HALF.z);
/** The middle of a photograph's place on the wall (the room's frame), each stuck up in passing: off its row, crooked, no two alike, and its tilt (rad, never quite straight). */
export function photoSpot(id: MemoryId): { at: THREE.Vector3; tilt: number } {
  const k = MEMORY_IDS.indexOf(id);
  const rows = Math.ceil(MEMORY_IDS.length / ACROSS);
  const [column, row] = [k % ACROSS, Math.floor(k / ACROSS)];
  const at = v((column - (ACROSS - 1) / 2) * PITCH.x + 0.4 * sin(k * 5.1), ((rows - 1) / 2 - row) * PITCH.y + 0.45 * cos(k * 3.7), 0.15).add(WALL_MIDDLE);
  const lean = sin(k * 2.3 + 1);
  return { at, tilt: (lean < 0 ? -1 : 1) * 0.06 + 0.14 * lean };
}

/** The boards' and the rail's stretch of the wall opposite (x), as world/shelf's frame is laid there. */
const BOARDS_AT = 21;
const RAIL_AT = -18;

const LAMPS: readonly Lamp[] = [
  // clipped to the pipe over the bunk, on the photographs
  { at: [-10, 45, -7], aim: [-20, 30, -27], color: 0xffc98e, level: 2.6, angle: 0.62, penumbra: 0.9, reach: 90, rank: 1 },
  // the desk's
  { at: [-35.5, 23, -3], aim: [-34, 15, 3], color: 0xffb870, level: 1.3, angle: 1.05, penumbra: 0.7, reach: 60, rank: 2 },
  // a caged bulb by the door, on the tags
  { at: [24, 48, 8], aim: [21, 28, 27], color: 0xffcf98, level: 0.9, angle: 0.8, penumbra: 0.9, reach: 70 },
  // the room's own, behind its guard under the ceiling
  { at: [2, 45, 3], aim: [0, 0, 3], color: 0xffbf80, level: 1.1, angle: 1.35, penumbra: 0.9, soft: 6, reach: 120, rank: 0, air: 1.4e-4, housing: { look: 'cage', off: 5 } },
  // a spot screwed under the ceiling, on the souvenirs: low enough to reach under the upper board
  { at: [-18, 46, 3], aim: [-18, 28, 26], color: 0xffd2a0, level: 1.7, angle: 0.72, penumbra: 0.95, reach: 80, housing: { look: 'spot', off: 4 } },
];
const SPILLS: readonly Spill[] = [{ at: [LAPTOP.x + 7, 20, LAPTOP.z], color: 0x86b8ff, level: 0.6, reach: 34 }];
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-BUNK_HALF.x, -BUNK_HALF.z, BUNK_HALF.x, BUNK_HALF.z] },
  { y: DESK.top, rect: [-BUNK_HALF.x, DESK.from, -BUNK_HALF.x + DESK.deep, DESK.to] },
];
/** Two paints of what was left in the locker: a warm grey over a tired red. */
const WALLS: Paint = { seed: SEED, upper: [146, 136, 118], lower: [98, 58, 46], under: [104, 100, 88], line: 0.36, smoke: 0.5, damp: 0.5 };
const CEILING: Paint = { ...WALLS, seed: SEED + 9, lower: WALLS.upper, line: 0, damp: 0.2, ceiling: true };

/** The room, built once: the photographs' prints and pictures by their memory, the laptop's screen, and the box around each thing (the room's frame). */
let built: { root: THREE.Group; photos: Map<MemoryId, { print: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; picture: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; missing: THREE.Object3D }>; screen: THREE.MeshBasicMaterial } | null = null;

/** The paper of an instant photograph: white gone a little yellow, its name written at the foot by hand. */
function printTexture(name: string): THREE.Texture {
  const [element, g] = canvas(340, 400);
  g.fillStyle = '#c9c0a8';
  g.fillRect(0, 0, 340, 400);
  // yellowed from its edges in, thumbed, creased where it was carried in a pocket
  const r = new Randomizer(SEED + name.length * 7);
  for (let k = 0; k < 26; k++) {
    const edge = k % 4;
    const [x, y, size] = [edge === 0 ? 0 : edge === 1 ? 340 : r.range(0, 340), edge === 2 ? 0 : edge === 3 ? 400 : r.range(0, 400), r.range(30, 90)];
    const stain = g.createRadialGradient(x, y, 0, x, y, size);
    stain.addColorStop(0, `rgba(92, 66, 30, ${r.range(0.12, 0.34).toFixed(3)})`);
    stain.addColorStop(1, 'rgba(92, 66, 30, 0)');
    g.fillStyle = stain;
    g.fillRect(0, 0, 340, 400);
  }
  g.strokeStyle = 'rgba(60, 46, 26, 0.35)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(r.range(200, 300), 0);
  g.lineTo(340, r.range(40, 120));
  g.stroke();
  g.fillStyle = '#24305a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '34px "Bradley Hand", "Segoe Print", "Marker Felt", cursive';
  g.fillText(name, 170, 358, 310);
  return toTexture(element);
}

/** Where a photograph is still to come: its corners chalked on the wall by a quick hand, a question mark between them, half rubbed off. */
function missingTexture(): THREE.Texture {
  const [element, g] = canvas(170, 200);
  const r = new Randomizer(SEED + 31);
  g.strokeStyle = 'rgba(214, 206, 186, 0.3)';
  for (const [x, y, sx, sy] of [[10, 10, 1, 1], [160, 12, -1, 1], [8, 190, 1, -1], [162, 188, -1, -1]]) {
    for (let stroke = 0; stroke < 3; stroke++) {
      const [dx, dy] = [r.range(-2, 2), r.range(-2, 2)];
      g.lineWidth = r.range(1, 3);
      g.beginPath();
      g.moveTo(x + dx + sx * r.range(26, 40), y + dy + r.range(-2, 2));
      g.lineTo(x + dx, y + dy);
      g.lineTo(x + dx + r.range(-2, 2), y + dy + sy * r.range(26, 40));
      g.stroke();
    }
  }
  g.fillStyle = 'rgba(214, 206, 186, 0.26)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '70px "Bradley Hand", "Segoe Print", "Marker Felt", cursive';
  g.fillText('?', 85, 104, 100);
  return toTexture(element);
}

/** The soft dark behind a sheet that stands a little off its wall. */
function shadeTexture(): THREE.Texture {
  const [element, g] = canvas(130, 150);
  g.filter = 'blur(9px)';
  g.fillStyle = 'rgba(10, 7, 4, 0.72)';
  g.fillRect(17, 16, 96, 118);
  return toTexture(element);
}

/** How far print `k` stands off the wall at a point of it (units from its middle): it hangs by its tape alone, and old paper bends, its foot and one corner more than the other. */
function curl(k: number, px: number, py: number): number {
  const [x, y] = [px / PHOTO.width, 0.5 - py / PHOTO.height];
  return y * y * (0.34 + 0.12 * sin(k * 4.7)) * (1 + 1.3 * x * sin(k * 2.9 + 0.6)) + 0.28 * x * x;
}
function curled(sheet: THREE.BufferGeometry, k: number): THREE.BufferGeometry {
  const at = sheet.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) + curl(k, at.getX(i), at.getY(i)));
  sheet.computeVertexNormals();
  return sheet;
}

/** A strip of tape (units, 9 by 3 cm). */
const TAPE = { long: 1.8, high: 0.62 } as const;
/** The strips that hold print `k`, whatever was at hand: one across its top, one over each upper corner, or one over a corner and one askew beside it; each half on the paper, half on the wall. */
function strips(k: number): THREE.BufferGeometry {
  const [x, y] = [PHOTO.width / 2 - 0.12, PHOTO.height / 2 - 0.12];
  const off = 0.16 * sin(k * 3.3);
  const laid: (readonly [x: number, y: number, turn: number])[] = [
    [[0.5 * off, y + 0.1, off]],
    [[-x, y, 0.75 + off], [x, y, -0.8 + off]],
    [[-x, y, 0.7 - off], [0.7, y + 0.14, off * 1.4]],
  ][k % 3] as [number, number, number][];
  return joined(laid.map(([tx, ty, turn]) => {
    const strip = rotateZ(new THREE.PlaneGeometry(TAPE.long, TAPE.high, 12, 4), turn).translate(tx, ty, 0);
    const at = strip.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const [px, py] = [at.getX(i), at.getY(i)];
      const on = Math.abs(px) < PHOTO.width / 2 && py < PHOTO.height / 2;
      at.setZ(i, on ? curl(k, px, py) + 0.05 : -0.08);
    }
    strip.computeVertexNormals();
    return strip;
  }));
}
/** Old tape: yellowed, see-through, its ends torn off by hand, with the blisters and creases of being pressed on with a thumb. */
function tapeTexture(): THREE.Texture {
  const [element, g] = canvas(256, 88);
  const r = new Randomizer(SEED + 41);
  g.beginPath();
  g.moveTo(r.range(2, 12), 0);
  g.lineTo(256 - r.range(2, 12), 0);
  for (let y = 8; y <= 88; y += 8) g.lineTo(256 - r.range(1, 16), y);
  for (let y = 88; y >= 0; y -= 8) g.lineTo(r.range(1, 16), y);
  g.closePath();
  g.clip();
  g.fillStyle = 'rgba(196, 170, 104, 0.74)';
  g.fillRect(0, 0, 256, 88);
  for (let k = 0; k < 34; k++) {
    g.fillStyle = k % 3 ? `rgba(226, 208, 156, ${r.range(0.1, 0.3).toFixed(3)})` : `rgba(96, 70, 30, ${r.range(0.08, 0.24).toFixed(3)})`;
    g.beginPath();
    g.ellipse(r.range(0, 256), r.range(0, 88), r.range(3, 22), r.range(2, 9), r.range(0, 3), 0, 6.3);
    g.fill();
  }
  g.strokeStyle = 'rgba(84, 62, 28, 0.4)';
  for (let k = 0; k < 6; k++) {
    g.lineWidth = r.range(0.8, 2.2);
    const x = r.range(20, 236);
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + r.range(-14, 14), 88);
    g.stroke();
  }
  return toTexture(element);
}

/** The cabin, built the first time. */
export function bunk(): THREE.Group {
  if (built) return built.root;
  const root = new THREE.Group();
  const { x: hx, y: hy, z: hz } = BUNK_HALF;
  const top = hy * 2;
  const steel = roomSteel(SEED, 0x625c52);
  const lined = (parts: THREE.BufferGeometry[], look: Paint) => root.add(new THREE.Mesh(joined(parts.map((part) => cladUv(part, top, hz))), painted(look)));

  root.add(laid([box(hx * 2, 4, hz * 2, 0, -2, 0)], deckPlate(SEED, 0x9a9184), DECK_TILE));
  lined([box(hx * 2, 4, hz * 2, 0, top + 2, 0)], CEILING);
  lined(roomWalls(BUNK_HALF), WALLS);
  const walls: Wall[] = [
    // no rib behind the photographs, none behind the shelf and the tags
    { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: top, open: [[-36, -3]] },
    { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: top, open: [[-40, 41]] },
    { along: 'z', at: -hx, inward: 1, from: -hz, to: hz, height: top },
    { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: top, open: [[-14, 14]] },
  ];
  const metal: THREE.BufferGeometry[] = [...walls.flatMap(wallTrim), ...pipeRun(walls[0], 4, [1.4, 0.8])];
  const services = new Fixtures();
  // the door in its frame, shut
  const door: Wall = { along: 'z', at: hx, inward: -1, from: 0, to: 0, height: top };
  services.door(door, 0, 1, 20, 39, 1);
  metal.push(box(2, 2.4, 25, hx - 1, 41.5, 0), box(2, 42, 2, hx - 1, 21, -11.5), box(2, 42, 2, hx - 1, 21, 11.5));
  services.box(walls[3], -20, 30);
  services.run(walls[3], [[-20, 30], [-20, top - 3]]);

  // the bunk: a tray of sheet steel on four legs with a rail at its open side, two drawers under it
  const [foot, head] = [BED.x + BED.length / 2, BED.x - BED.length / 2];
  const front = BED.z + BED.width / 2;
  const tray = [box(BED.length + 1.5, 0.8, BED.width + 1, BED.x, BED.top - 3.1, BED.z), box(BED.length + 1.5, 2.6, 0.6, BED.x, BED.top - 2.2, front + 0.4), box(0.8, 7, BED.width + 1, foot + 0.6, BED.top, BED.z)];
  const drawers = new Fixtures();
  tray.push(box(BED.length, 5.6, BED.width - 2, BED.x, 3.2, BED.z));
  const under: Wall = { along: 'x', at: front - 1, inward: 1, from: 0, to: 0, height: top };
  for (const s of [-10, 10]) drawers.drawer(under, BED.x + s, 0.8, 18, 4.6);
  const alongX = (g: THREE.BufferGeometry) => rotateY(g, Math.PI / 2);
  root.add(laid(
    [
      alongX(mattress(BED.width - 0.6, -BED.length / 2 + 0.4, BED.length / 2 - 0.4, SEED + 1)).translate(BED.x, BED.top, BED.z),
      alongX(mattress(BED.width - 5, -4, 4, SEED + 2)).translate(head + 6, BED.top + 1.5, BED.z),
    ],
    new THREE.MeshStandardMaterial({ map: tickingTexture(), roughness: 0.95 }),
    40,
  ));
  // the blanket kicked to the foot: it lies over its own heap, thrown together in folds
  const crease = new Noise(SEED + 8);
  const fold = (x: number, z: number) => Math.max(0, cos(0.95 * z + 0.4 * x + 3.2 * crease.fractal(x * 0.11, z * 0.11, 2.3, 2)));
  const heap = clothOver((x, z) => {
    const mound = Math.max(0, 1 - ((x - 1.5) * (x - 1.5)) / 46 - ((z - 1) * (z - 1)) / 70);
    return mound * (2.2 + 1.9 * fold(x, z)) + 0.7 * fold(x, z) * Math.max(0, 1 - Math.abs(z) / 9);
  }, BED.width / 2 - 1, -9, 9, SEED + 3);
  root.add(new THREE.Mesh(alongX(drape(BED.width - 2, 18, (x, z) => heap(x, z) + 0.15, 0.4)).translate(foot - 11, BED.top, BED.z), wool(SEED + 4, 0x55603f, 0.05)));

  // the desk: a slab on a cupboard and two legs, a stool before it
  const middle = (DESK.from + DESK.to) / 2;
  const long = DESK.to - DESK.from;
  const deskFront = -hx + DESK.deep;
  const wood = [box(DESK.deep, 1.2, long, -hx + DESK.deep / 2, DESK.top - 0.6, middle), box(DESK.deep - 2, DESK.top - 1.4, 11, -hx + (DESK.deep - 2) / 2, (DESK.top - 1.4) / 2, DESK.to - 6)];
  for (const x of [-hx + 1.5, deskFront - 1.5]) metal.push(box(1, DESK.top - 1.2, 1, x, (DESK.top - 1.2) / 2, DESK.from + 1.5));
  const desk = new Fixtures();
  const face: Wall = { along: 'z', at: deskFront - 2, inward: 1, from: 0, to: 0, height: top };
  for (const [y, h] of [[0.8, 5], [6, 3.6], [9.8, 3.6]]) desk.drawer(face, DESK.to - 6, y, 10.4, h);
  desk.edge({ ...face, at: deskFront }, DESK.from, DESK.to, DESK.top - 0.6, 1.3);
  metal.push(new THREE.CylinderGeometry(3.6, 3.6, 0.8, 24).translate(-23, 9, 5).toNonIndexed(), tube(v(-23, 0.4, 5), v(-23, 8.6, 5), 0.6), new THREE.CylinderGeometry(3.2, 3.4, 0.5, 24).translate(-23, 0.25, 5).toNonIndexed());

  // the laptop, thick and old: its base with the keys, its lid leant back, its cable down behind the desk
  const lid = (g: THREE.BufferGeometry) => rotateY(rotateX(g, -LAPTOP.lean), Math.PI / 2).translate(LAPTOP.x, DESK.top + 0.7, LAPTOP.z);
  const shell = paintedSteel(SEED + 6, 0x3c4038);
  root.add(laid([box(6, 0.7, 8.4, LAPTOP.x + 3, DESK.top + 0.35, LAPTOP.z), lid(new THREE.BoxGeometry(8.4, 6, 0.4).translate(0, 3, -0.2))], shell, FURNITURE_TILE));
  const keys = Array.from({ length: 4 }, (_, row) => Array.from({ length: 11 }, (_, k) => box(0.55, 0.12, 0.55, LAPTOP.x + 1.2 + row * 0.72, DESK.top + 0.76, LAPTOP.z - 3.6 + k * 0.72))).flat();
  root.add(new THREE.Mesh(joined([...keys, tube(v(LAPTOP.x, DESK.top + 0.3, LAPTOP.z + 4), v(-hx + 0.6, DESK.top + 0.2, LAPTOP.z + 7), 0.16)]), new THREE.MeshStandardMaterial({ color: 0x191a18, roughness: 0.7 })));
  const screen = new THREE.MeshBasicMaterial({ toneMapped: false });
  root.add(new THREE.Mesh(lid(new THREE.PlaneGeometry(7.6, 5).translate(0, 3.1, 0.03)), screen));

  // the desk's lamp: a foot, two arms, its shade over the desk; the one clipped to the pipe over the bunk
  const joint = v(-39.5, DESK.top + 6, -6);
  const bulb = v(...(LAMPS[1].at as [number, number, number]));
  metal.push(new THREE.CylinderGeometry(1.8, 2, 0.6, 20).translate(-39.5, DESK.top + 0.3, -6.5).toNonIndexed(), tube(v(-39.5, DESK.top + 0.4, -6.5), joint, 0.22), tube(joint, bulb.clone().add(v(-0.4, 1.4, 0)), 0.22));
  const clip = v(...(LAMPS[0].at as [number, number, number]));
  metal.push(tube(clip.clone().add(v(0, 1, 0.8)), v(clip.x, top, clip.z + 1.5), 0.25));
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.52).multiplyScalar(2), toneMapped: false });
  for (const [at, lamp, size] of [[bulb, LAMPS[1], 1.7], [clip, LAMPS[0], 1.9]] as const) {
    const down = v(...(lamp.aim as [number, number, number])).sub(at).normalize();
    const shade = lampshade(size, size * 1.3, lamp.color);
    shade.position.copy(at).addScaledVector(down, -0.5);
    shade.quaternion.setFromUnitVectors(v(0, -1, 0), down);
    root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8).translate(at.x, at.y, at.z), glow));
  }
  const caged = v(...(LAMPS[2].at as [number, number, number]));
  metal.push(rotateX(new THREE.TorusGeometry(1.2, 0.12, 5, 16), Math.PI / 2).translate(caged.x, caged.y - 0.4, caged.z).toNonIndexed(), tube(caged.clone().setY(top), caged.clone().setY(caged.y + 0.6), 0.7));
  root.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8).translate(caged.x, caged.y, caged.z), glow));

  root.add(laid(wood, paintedSteel(SEED + 7, 0x6a5a44), FURNITURE_TILE), laid(tray, paintedSteel(SEED + 8, 0x4e5650), FURNITURE_TILE));
  fit(root, steel, [[services, paintedSteel(SEED + 10, 0x6c4438)], [drawers, paintedSteel(SEED + 8, 0x4e5650)], [desk, paintedSteel(SEED + 7, 0x6a5a44)]]);
  root.add(laid(metal, steel, 40));

  // the shelf and the tags on the wall opposite the bunk
  const opposite = new THREE.Quaternion(0, Math.SQRT1_2, 0, Math.SQRT1_2);
  for (const [part, along] of [[shelf(), BOARDS_AT], [tagRail(), RAIL_AT]] as const) {
    part.quaternion.copy(opposite);
    part.position.set(along, 0, hz - 90);
    root.add(part);
  }

  // the photographs, each a print with its picture on it, taped to the wall; where one is missing, its pencilled place
  const outline = new THREE.MeshStandardMaterial({ map: missingTexture(), transparent: true, roughness: 0.95, depthWrite: false });
  const behind = new THREE.MeshBasicMaterial({ map: shadeTexture(), transparent: true, depthWrite: false });
  const tape = new THREE.MeshStandardMaterial({ map: tapeTexture(), roughness: 0.42, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const photos = new Map(MEMORY_IDS.map((id) => {
    const { at, tilt } = photoSpot(id);
    const hung = (g: THREE.BufferGeometry) => rotateZ(g, tilt).translate(at.x, at.y, at.z);
    const paper = (side: number, high: number, up: number, off: number) => {
      const sheet = curled(new THREE.PlaneGeometry(side, high, 10, 12).translate(0, up, off), MEMORY_IDS.indexOf(id));
      return hung(sheet);
    };
    const print = new THREE.Mesh(paper(PHOTO.width, PHOTO.height, 0, 0), new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }));
    const picture = new THREE.Mesh(paper(PHOTO.picture, PHOTO.picture, 0.33, 0.03), new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.28 }));
    const missing = new THREE.Mesh(hung(new THREE.PlaneGeometry(PHOTO.width, PHOTO.height).translate(0, 0, -0.08)), outline);
    // the dark it throws on the wall right behind it, away from the lamp over it
    print.add(new THREE.Mesh(hung(new THREE.PlaneGeometry(PHOTO.width * 1.3, PHOTO.height * 1.25).translate(-0.18, -0.34, -0.1)), behind));
    print.add(new THREE.Mesh(hung(strips(MEMORY_IDS.indexOf(id))), tape));
    root.add(print, picture, missing);
    return [id, { print, picture, missing }] as const;
  }));

  // what lies about: he lives here
  const clutter = new Clutter();
  coatOnHook(clutter, v(12, 41, -hz), 0);
  crate(clutter, v(33, 0, -20), 0.15, 12, 8, 10, 'grey', ['PAINT', 'EMPTY']);
  crate(clutter, v(32, 8.2, -20.5), -0.2, 9, 5, 8, 'olive', ['BRUSHES']);
  extinguisher(clutter, v(hx - 2.6, 8, 18), -Math.PI / 2);
  mugs(clutter, [[-31.5, DESK.top, 13], [-39, DESK.top, 15]]);
  paperStack(clutter, v(-36, DESK.top, 19), 1.4);
  cans(clutter, [[-32, DESK.top, -4, false], [-26, 0, 14, true], [4, 0, -8, true]]);
  looseSheets(clutter, v(-14, 0, 4), 7, 3, SEED + 11);
  tools(clutter, v(24, 0, -14), 5, 3, SEED + 12);
  clutter.build(root);

  hangLamps(root, LAMPS, SPILLS);
  placed(root, BUNK, SURFACES);
  built = { root, photos, screen };
  return root;
}

/** What of the campaign the cabin shows besides world/shelf's: the photographs won, and how much is played through (percent). */
export function showBunk(won: readonly MemoryId[], through: number) {
  bunk();
  const { photos, screen } = built!;
  for (const [id, { print, picture, missing }] of photos) {
    const there = won.includes(id);
    print.visible = picture.visible = there;
    missing.visible = !there;
    if (!there || print.material.map) continue;
    print.material.map = printTexture(t(MEMORIES[id].name));
    print.material.needsUpdate = true;
    // fetched only once it hangs there
    hangPicture(picture.material, photoOf(id));
  }
  screen.map?.dispose();
  screen.map = screenTexture(['HULL 7731 · HOST', `PLAYED  ${through} %`, `PHOTOS  ${won.length}/${MEMORY_IDS.length}`, 'NO NEW MAIL', 'NO OLD MAIL EITHER'], '#86b8ff');
  screen.needsUpdate = true;
}

/** A photograph's picture on the site (public/assets/memories, taken in the game's own places). */
export const photoOf = (id: MemoryId) => `/assets/memories/${id}.jpg`;

/** The boxes round what does not say its own size (the room's frame). */
const BOXES: Partial<Record<CabinThing, THREE.Box3>> = {
  photos: new THREE.Box3(WALL_MIDDLE.clone().add(v(-12.5, -8.5, 0)), WALL_MIDDLE.clone().add(v(12.5, 8.5, 0.4))),
  bed: new THREE.Box3(v(-41, 5, -27), v(-1, 13, -10)),
  laptop: new THREE.Box3(v(-39.5, DESK.top, LAPTOP.z - 4.2), v(-31, DESK.top + 6.8, LAPTOP.z + 4.2)),
};

/** The box round a thing of the cabin, or round one photograph or souvenir of it, in the world: what is touched on the screen. */
export function bunkBox(thing: CabinThing, item: string | null = null, out = new THREE.Box3()): THREE.Box3 {
  bunk();
  if (item && thing === 'photos') {
    const { at, tilt } = photoSpot(item as MemoryId);
    const [straight, across] = [cos(tilt), Math.abs(sin(tilt))];
    return out.setFromCenterAndSize(at, v(PHOTO.width * straight + PHOTO.height * across, PHOTO.height * straight + PHOTO.width * across, 0.2)).translate(BUNK);
  }
  if (item) return out.setFromObject(mementoOf(item)!);
  const own = BOXES[thing];
  if (own) return out.copy(own).translate(BUNK);
  if (thing === 'tags') return out.setFromObject(tagRail());
  if (thing === 'shelf') return out.set(v(-36, 24, 15), v(0, 48, 27)).translate(BUNK);
  return out.setFromObject(mementoOf(thing)!);
}

/** Where the eyes go to look at a thing, or at one photograph or souvenir, and at which point (the world). */
export function bunkView(thing: CabinThing, item: string | null = null): { eye: THREE.Vector3; at: THREE.Vector3 } {
  const local = (eye: THREE.Vector3, at: THREE.Vector3) => ({ eye: eye.add(BUNK), at: at.add(BUNK) });
  if (!item) {
    if (thing === 'photos') return local(WALL_MIDDLE.clone().setZ(-1), WALL_MIDDLE.clone());
    if (thing === 'shelf') return local(v(-18, 34, -7), v(-18, 34, 27));
    if (thing === 'laptop') return local(v(-25, 21, LAPTOP.z), v(-38, DESK.top + 3.6, LAPTOP.z));
    // on his back, his head on the pillow, looking up at the photographs and the pipes over them
    if (thing === 'bed') return local(v(-35, 13, -15), v(-14, 34, -24));
  }
  const around = bunkBox(thing, item);
  const at = around.getCenter(v(0, 0, 0));
  const size = around.getSize(v(0, 0, 0));
  // as far off as it takes to see all of it, on the side the room lies
  const off = Math.max(size.y, size.x * 0.62) * 1.15 + 4;
  return { eye: at.clone().add(v(0, 0, thing === 'photos' ? off : -off - size.z / 2)), at };
}

/** A point of the cabin (in its frame, on its floor) in the world. */
export const inBunk = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(BUNK);
