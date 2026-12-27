import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ, setRotation } from '../detthree';
import { cladUv, type Paint, painted } from './cladding';
import { deckPlate, FURNITURE_TILE, joined, lampshade, laid, mug, paintedSteel, pipeRun, tube, upholstery, type Wall, wallTrim } from './fittings';
import { fit, Fixtures } from './fixtures';
import { puddles } from './puddles';
import { DEPOT_LAYOUT } from './yard';
import { ashtrayParts, binder, cableCoils, calendar, cans, Clutter, coatOnHook, coffeeRing, crate, deadPlant, deadRat, extinguisher, fileStack, looseSheets, monitor, paperStack, shelfFill } from './clutter';
import { glintHeld } from '../view/skylight';
import { boxUv, DECK_TILE, industrialSurface, screenTexture, shine, signTexture, surfaced } from '../view/surfaces';
import { smokeTexture } from '../view/textures';
import type { Surface } from '../view/contact';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * Rask's office (docs/campaign/STORY.md, section 3): a room in the round, glazed cab on top of the
 * depot's tower, where the clone climbs out for the scenes that count (see campaign/scenes). A
 * room of patched plating on the cab's floor, ROOM wide, its front a window of mullioned glass
 * looking out on the yard as it is, its back wall the lift's door with his neon sign over it.
 * Inside: the desk, his chair and two for visitors, a row of filing cabinets along one wall and a
 * safe in the corner, the crane's console under the window, a tube lamp swinging on its cords, the
 * ashtray with a cigar still burning. Everything worn, some of it patched; only the lamp, the
 * console's screens, the ember and the neon are light (see OFFICE_LAMPS). Built in the cab's frame (its middle, the
 * floor at FLOOR), y up, the yard towards -x.
 */

/** The cab's middle in the world, and how far below it its floor lies (units: the floor's top, see world/boneyard, 'cab'). */
export const CAB = DEPOT_LAYOUT.cab.center;
export const FLOOR = -80;
/** The room inside its walls (units, in the cab's frame): 7.4 m from the window to the lift's wall, 5.6 m across, 2.9 m high: room is a luxury out here, and a scrap dealer has none of it to spare. */
export const ROOM = { front: -495, back: -347, side: 56, height: 58 } as const;
/** Where the clone stands, two steps before the desk (units), and its eyes' height over the floor (units, 1.7 m). */
export const DOOR = new THREE.Vector3(-372, 0, 0);
export const EYE = 34;
/** Where the desk stands, near the window over the yard, and its size (units: 1.1 m by 2 m, 0.8 m high). */
const DESK = new THREE.Vector3(-427, 0, 0);
const DESK_SIZE = new THREE.Vector3(22, 16, 40);
/** Where the people stand in the office (units, in the cab's frame): Rask behind his desk, a visitor by the window. */
export const SPOTS = { desk: new THREE.Vector3(-460, 0, 0), window: new THREE.Vector3(-446, 0, -34) } as const;
/**
 * Where his chair stands (units, in the cab's frame): pushed back behind him towards the window,
 * since he stands to receive the clone in his magnetic boots (see view/stage), its seat clear of
 * him; the chair 16 units across.
 */
const RASK_CHAIR = new THREE.Vector3(-480, 0, 0);
/**
 * Where the office's lamp hangs: a workshop's trough of two fluorescent tubes on two cords over the
 * desk, one tube long dead, the other a cold, greenish white. The cords' tops, how far down the
 * trough hangs (units, 60 cm) and how long it is (units, 1.2 m).
 */
const HOOKS = new THREE.Vector3(DESK.x + 3, ROOM.height, DESK.z);
const CORD = 12;
const TROUGH = 24;
/**
 * The office's light (see world/lamps): the tube over the desk, bright on the desk and on Rask and
 * Hedda at it, the floor round it falling off into the dim corners, the room's walls bounce faint;
 * the low sun comes in through the window behind him (the sun's own light, its shadows round the
 * room sharp, see Render.stage), striping the floor with the mullions' shadows. The lamp's reach
 * (units, 15 m) hardly leaves the office, so the yard outside the glass stays as the low sun lights it.
 */
const TUBE_LIGHT = 0xdcecd4;
/** The lamp on his desk, without which he could not read a line under that tube: its foot, its elbow, its head over the papers and where it points (units); a warm cone in the smoke. */
const DESK_LAMP = {
  foot: [DESK.x - 6, DESK_SIZE.y + 0.8, 16],
  elbow: [DESK.x - 8.5, DESK_SIZE.y + 10, 18],
  head: [DESK.x - 1.5, DESK_SIZE.y + 14.5, 10],
  aim: [DESK.x + 4, DESK_SIZE.y + 0.8, -2],
} as const;
const OFFICE_LAMPS: readonly Lamp[] = [
  { at: [HOOKS.x, HOOKS.y - CORD - 1.4, HOOKS.z], aim: [HOOKS.x, 0, HOOKS.z], color: TUBE_LIGHT, level: 0.6, angle: 1.25, penumbra: 0.6, soft: 7, reach: 300, rank: 0, bounce: 0.7, bounceAt: [(ROOM.front + ROOM.back) / 2, ROOM.height / 2, 0] },
  { at: DESK_LAMP.head, aim: DESK_LAMP.aim, color: 0xffb870, level: 3.2, angle: 0.62, penumbra: 0.45, reach: 90, rank: 1, air: 1.6e-3 },
];
/**
 * The spill round the office's lights: the crane console's screens' green and amber behind Hedda
 * (a kicker drawing her outline off the window wall), the neon sign's orange on the lift's wall
 * under it; and the lamp's light thrown back up off the desk's top and its papers into his face and Hedda's,
 * soft keys from below the eyes, so the faces read under the lamp overhead.
 */
const OFFICE_SPILLS: readonly Spill[] = [
  { at: [ROOM.front + 28, 26, -35], color: 0x9fd8a0, level: 0.6, reach: 70 },
  { at: [ROOM.back - 10, 46, 0], color: 0xff9d00, level: 0.8, reach: 90 },
  { at: [DESK.x - 6, DESK_SIZE.y + 8, 0], color: 0xffc88a, level: 1.2, reach: 60 },
  { at: [DESK.x + 4, DESK_SIZE.y + 6, -24], color: 0xffc88a, level: 0.8, reach: 55 },
];
/** What stands on the floor and on the desk sits on them (see view/contact). */
const OFFICE_SURFACES: readonly Surface[] = [
  { y: 0.8, rect: [ROOM.front, -ROOM.side, ROOM.back, ROOM.side] },
  { y: DESK_SIZE.y + 0.8, rect: [DESK.x - DESK_SIZE.x / 2, DESK.z - DESK_SIZE.z / 2, DESK.x + DESK_SIZE.x / 2, DESK.z + DESK_SIZE.z / 2] },
];
/** The window's sill and header (units over the floor: 0.9 m and 2.5 m), and into how many panes its mullions part it: an odd number, so none stands behind his head. */
const SILL = 18;
const HEADER = 50;
const PANES = 3;
/** The filing cabinets along the wall. */
const CABINETS = 5;
/** The seed of the office's wear. */
const OFFICE_SEED = 7340;

/** The walls' paint, oxblood below and a cream gone brown with his cigars above, and the ceiling's. */
const WALLS: Paint = { seed: OFFICE_SEED, upper: [168, 152, 120], lower: [92, 44, 34], under: [112, 108, 92], line: 0.36, smoke: 1, damp: 0.35 };
const CEILING: Paint = { ...WALLS, seed: OFFICE_SEED + 9, lower: WALLS.upper, line: 0, damp: 0.05, ceiling: true };
/** The furniture's paint: the desk's old Navy green, the cabinets' and the console's grey. */
const DESK_PAINT = 0x5d6450;
const CABINET_PAINT = 0x6c6c66;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();

/** The office, built once. */
let built: THREE.Group | null = null;

export function office(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const lined = (parts: THREE.BufferGeometry[], look: Paint) => root.add(new THREE.Mesh(joined(parts.map((part) => cladUv(part, ROOM.height, ROOM.side + 4))), painted(look)));
  const steel = glintHeld(new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(OFFICE_SEED, ['RASK SALVAGE', 'YARD 3', 'NO REFUNDS']), 0.6), color: 0x6f6a62 }), 0.5);
  const metal = (parts: THREE.BufferGeometry[]) => root.add(new THREE.Mesh(mergeGeometries(parts.map((part) => boxUv(part, 40))), steel));
  const furniture = (parts: THREE.BufferGeometry[], color: number) => root.add(laid(parts, paintedSteel(OFFICE_SEED + color, color), FURNITURE_TILE));
  const light = (parts: THREE.BufferGeometry[], color: THREE.Color) => root.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color, toneMapped: false })));
  const { front, back, side, height } = ROOM;
  const [length, middle] = [back - front, (front + back) / 2];
  const wall = 4;

  // the floor over the cab's: a deck of tread plate, a fresh plate welded in where he and his chair have worn it through
  root.add(laid([box(length, 0.4, side * 2, middle, 0.2, 0)], deckPlate(OFFICE_SEED), DECK_TILE));
  root.add(laid([box(40, 0.8, 50, (SPOTS.desk.x + RASK_CHAIR.x) / 2, 0.4, 0)], deckPlate(OFFICE_SEED + 1, 0xc8c2b4), DECK_TILE));
  // the ceiling; the side walls, the lift's wall, the window's sill and header
  lined([box(length + wall * 2, wall, side * 2 + wall * 2, middle, height + wall / 2, 0)], CEILING);
  lined([
    box(length, height, wall, middle, height / 2, -side - wall / 2),
    box(length, height, wall, middle, height / 2, side + wall / 2),
    box(wall, height, side * 2 + wall * 2, back + wall / 2, height / 2, 0),
    box(wall, SILL, side * 2, front - wall / 2, SILL / 2, 0),
    box(wall, height - HEADER, side * 2, front - wall / 2, (height + HEADER) / 2, 0),
  ], WALLS);
  // the walls' ribs and rails, the lift's wall open round its door and the sign over it; a run of
  // pipes along the wall where the console stands
  const walls: Wall[] = [
    { along: 'x', at: -side, inward: 1, from: front, to: back, height },
    { along: 'x', at: side, inward: -1, from: front, to: back, height },
    { along: 'z', at: back, inward: -1, from: -side, to: side, height, open: [[-32, 32]] },
  ];
  metal([...walls.flatMap(wallTrim), ...pipeRun(walls[0], 6, [1.6, 1, 1])]);
  // the window's mullions and its glass, grimy, the yard beyond it
  const mullions: THREE.BufferGeometry[] = [];
  for (let k = 0; k <= PANES; k++) mullions.push(box(5, HEADER - SILL, 3, front - wall / 2, (SILL + HEADER) / 2, side * ((2 * k) / PANES - 1)));
  mullions.push(box(6, 2, side * 2, front - wall / 2, SILL + 1, 0));
  metal(mullions);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(side * 2, HEADER - SILL).applyMatrix4(FACING_X).translate(front - wall / 2, (SILL + HEADER) / 2, 0),
    new THREE.MeshStandardMaterial({ color: 0x8fa3ad, roughness: 0.08, metalness: 0.2, envMap: shine(), envMapIntensity: 0.35, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
  );
  root.add(glass);
  // the lift's door in the back wall, its frame and its two leaves shut
  metal([box(2, 42, 40, back - 1, 21, 0), box(3, 3, 47, back - 1.5, 43.5, 0), box(3, 42, 3.5, back - 1.5, 21, -21.7), box(3, 42, 3.5, back - 1.5, 21, 21.7)]);

  // the desk: a heavy top on two pedestals of drawers, a dent and a burn in it
  const { x, z } = DESK;
  const [dw, dh, dd] = [DESK_SIZE.x, DESK_SIZE.y, DESK_SIZE.z];
  furniture([box(dw, 1.6, dd, x, dh, z), box(dw - 2, dh - 1.6, 12, x, (dh - 1.6) / 2, z - dd / 2 + 7), box(dw - 2, dh - 1.6, 12, x, (dh - 1.6) / 2, z + dd / 2 - 7), box(1, dh - 3, dd - 26, x + dw / 2 - 1, (dh - 3) / 2 + 1, z)], DESK_PAINT);
  // his chair behind him, a swivel armchair gone shiny, and two of steel tube for whoever stands
  // before him, each turned to the desk
  const place = (parts: readonly THREE.BufferGeometry[], cx: number, cz: number, turn: number) => parts.map((part) => rotateY(part.clone(), turn).translate(cx, 0, cz));
  const [his, visitor] = [swivelChair(), tubeChair()];
  metal([...place(his.frame, RASK_CHAIR.x, RASK_CHAIR.z, Math.PI / 2), ...[-11, 11].flatMap((cz) => place(visitor.frame, x + 26, cz, -Math.PI / 2))]);
  root.add(laid(place(his.pads, RASK_CHAIR.x, RASK_CHAIR.z, Math.PI / 2), upholstery(OFFICE_SEED + 2, 0x4a2e22), FURNITURE_TILE / 4));
  root.add(laid([-11, 11].flatMap((cz) => place(visitor.pads, x + 26, cz, -Math.PI / 2)), upholstery(OFFICE_SEED + 3, 0x3c4a3c), FURNITURE_TILE / 4));
  // filing cabinets along the wall, one drawer hanging open, and the safe in the corner by the lift
  const cabinets: THREE.BufferGeometry[] = [];
  for (let k = 0; k < CABINETS; k++) {
    cabinets.push(box(12, 26, 10, front + 40 + k * 13, 13, side - 5));
    if (k === 3) cabinets.push(box(11, 5.6, 8, front + 40 + k * 13, 16.3, side - 14));
  }
  cabinets.push(box(20, 26, 22, back - 12, 13, -side + 13));
  furniture(cabinets, CABINET_PAINT);
  const [files, desk, services] = [new Fixtures(), new Fixtures(), new Fixtures()];
  const face = (along: 'x' | 'z', at: number, inward: 1 | -1): Wall => ({ along, at, inward, from: 0, to: 0, height });
  // four drawers to a cabinet, the open one's front on the drawer pulled out
  for (let k = 0; k < CABINETS; k++) for (let j = 0; j < 4; j++) files.drawer(face('x', side - (k === 3 && j === 2 ? 18 : 10), -1), front + 40 + k * 13, 0.8 + j * 6.2, 11.4, 6);
  files.dark.push(box(10, 0.1, 7, front + 40 + 3 * 13, 19.15, side - 14));
  files.door(face('z', back - 22, -1), -side + 13, 2, 19, 22.5);
  files.valve(face('z', back - 22, -1), -side + 13, 16, 3.2);
  // the desk: drawers on his side, pressed panels and a steel edge on the clone's
  for (const s of [z - dd / 2 + 7, z + dd / 2 - 7]) {
    for (let j = 0; j < 3; j++) desk.drawer(face('z', x - dw / 2 + 1, -1), s, 0.8 + j * 4.5, 11, 4.3);
    desk.sheet.push(box(0.5, 10, 9, x + dw / 2 - 0.8, 7.2, s));
  }
  desk.sheet.push(box(0.4, 9, dd - 30, x + dw / 2 - 0.4, 7.5, z));
  desk.kick(face('z', x + dw / 2 - 0.6, 1), z - dd / 2 + 1, z + dd / 2 - 1, 1.2);
  for (const [at, inward] of [[x + dw / 2, 1], [x - dw / 2, -1]] as const) desk.edge(face('z', at, inward), z - dd / 2, z + dd / 2, dh, 1.7);
  for (const [at, inward] of [[z + dd / 2, 1], [z - dd / 2, -1]] as const) desk.edge(face('x', at, inward), x - dw / 2, x + dw / 2, dh, 1.7);
  // the walls' services: a duct over the cabinets, the lift's switch cabinet, junction boxes on
  // their conduits, a riser with its valve down from the pipes
  services.duct(walls[1], height - 6, 7, 7);
  services.cabinet(walls[2], 45, 30, 14, 22);
  services.run(walls[2], [[45, 41], [45, height - 3]]);
  services.box(walls[0], back - 60, 40);
  services.run(walls[0], [[back - 60, height - 8], [back - 60, 40], [back - 90, 40], [back - 90, 6]]);
  services.run(walls[0], [[back - 38, height - 8], [back - 38, 4]], 1.2);
  services.valve(walls[0], back - 38, 30, 5.4);
  // a rack of spares for the crane along the wall behind the clone's right hand
  const rack = { from: back - 46, to: back - 6, deep: 14, shelves: [4, 18, 32] } as const;
  metal([
    ...rack.shelves.map((y) => box(rack.to - rack.from, 0.8, rack.deep, (rack.from + rack.to) / 2, y, side - 2 - rack.deep / 2)),
    ...[rack.from, (rack.from + rack.to) / 2, rack.to].flatMap((px) => [side - 2.6, side - 1.4 - rack.deep].map((pz) => box(1, 41, 1, px, 20.5, pz))),
  ]);
  // the crane's console under the window over the yard, its screens and lamps the room's light
  const console_ = new THREE.Vector3(front + 13, 0, -35);
  furniture([box(14, 18, 40, console_.x, 9, console_.z), rotateZ(box(10, 2, 40, 0, 0, 0), 0.25).translate(console_.x + 4, 18.5, console_.z)], CABINET_PAINT);
  for (const dz of [-13, 0, 13]) files.door(face('z', console_.x + 7, 1), console_.z + dz, 1.8, 12.4, 14.5, dz ? 1 : -1, 4);
  files.kick(face('z', console_.x + 7, 1), console_.z - 20, console_.z + 20, 1.6);
  const greyPaint = paintedSteel(OFFICE_SEED + 6, CABINET_PAINT);
  fit(root, steel, [[files, greyPaint], [desk, paintedSteel(OFFICE_SEED + 7, DESK_PAINT)], [services, paintedSteel(OFFICE_SEED + 8, 0x7a7466)]]);
  // what drips from the riser's valve, and the oil the spares stand in
  root.add(puddles([{ x: back - 42, z: -side + 16, radius: 9 }, { x: back - 64, z: -side + 24, radius: 4 }], 'water', () => 0.4, 0.05), puddles([{ x: back - 26, z: side - 21, radius: 6 }], 'oil', () => 0.4, 0.05));
  // its three old screens in their frames on the console, the crane's camera and its readouts
  metal(CONSOLE_SCREENS.map((_, k) => box(1.2, 8.2, 12.6, console_.x + 6.6, 23, console_.z + (k - 1) * 13)));
  CONSOLE_SCREENS.forEach((lines, k) => {
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 7).applyMatrix4(FACING_X).translate(console_.x + 7.3, 23, console_.z + (k - 1) * 13), new THREE.MeshBasicMaterial({ map: screenTexture(lines, k === 1 ? '#e0a040' : '#58c090'), toneMapped: false }));
    root.add(screen);
  });
  light([box(1.2, 1.2, 1.2, console_.x + 5, 19.5, console_.z - 18), box(1.2, 1.2, 1.2, console_.x + 5, 19.5, console_.z + 18)], new THREE.Color(1, 0.3, 0.1).multiplyScalar(2));
  // the lamp over the desk with its light (see OFFICE_LAMPS), the console's screens' and the sign's spill
  root.add(tubeLamp(hangLamps(root, OFFICE_LAMPS, OFFICE_SPILLS)[0], root));
  root.add(deskLamp());
  root.userData.surfaces = OFFICE_SURFACES;
  // the ashtray on the desk, pressed steel with three rests in its rim, his cigar in one, still
  // glowing; and his mug, lidded
  const top = dh + 0.8;
  const tray = new THREE.Vector3(x + 2, top, z + 11);
  metal([...ashtrayParts(tray), ...mug(new THREE.Vector3(x - 4, top, z - 12))]);
  const cigar = cigarIn(tray);
  root.add(laid(cigar.leaf, upholstery(OFFICE_SEED + 4, 0x6a4128), FURNITURE_TILE / 8));
  root.add(laid(cigar.ash, upholstery(OFFICE_SEED + 5, 0x9a958c), FURNITURE_TILE / 8));
  light(cigar.ember, new THREE.Color(1, 0.35, 0.05).multiplyScalar(3));
  // and its smoke: at Psyche's 0.013 g warm smoke hardly rises (its lift a seventieth of
  // Earth's), so it hangs as a slow, spreading ball round the tip instead of curling up in a
  // plume; grey over the room's light, as thick as the puff's blobs are bright (its texture,
  // light on black, read as the smoke's alpha), fading out before the sprite's edge
  const smoke = smokeTexture();
  for (const [dy, size] of [[0.8, 4], [1.8, 7]] as const) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ alphaMap: smoke, color: 0xb8b0a4, opacity: 0.85, depthWrite: false }));
    puff.position.copy(cigar.tip).setY(cigar.tip.y + dy);
    puff.scale.setScalar(size);
    root.add(puff);
  }
  // his sign over the lift's door, in neon gone a little dim (flat: either face, never both, so one pass)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), new THREE.MeshBasicMaterial({ map: signTexture('RASK SALVAGE', '#ff9d00'), transparent: true, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true }));
  sign.position.set(back - 1, 51, 0);
  setRotation(sign, 0, -Math.PI / 2, 0);
  root.add(sign);

  // what a salvage dealer's office gathers: paper that never dies (the ledger on his screen and
  // a fat file of debts beside it, more files on the cabinets, a stack of paper held down by a
  // wrench), a coffee ring, his coat on its hook, a houseplant long dead, the calendar a sponsor
  // gave him, a crate of parts, an extinguisher in its bracket, a can, and under the safe's
  // corner a rat nobody has taken away
  const clutter = new Clutter();
  const v = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
  monitor(clutter, v(x - 7, top, -15), -0.7, screenTexture(['LEDGER · LOT 7731', 'BOND     25 000', 'PAID          0', 'DUE   EVERY DAY'], '#58c090'));
  binder(clutter, v(x - 4, top, -5), Math.PI / 2, 0x2f4a6a, 'DEBTS', 1);
  binder(clutter, v(x - 6, top, -2.6), Math.PI / 2 + 0.08, 0x6a2a24, 'LOTS', 2, true);
  paperStack(clutter, v(x + 5, top, -6), 0.3);
  coffeeRing(clutter, v(x + 6, top, 8));
  for (let k = 0; k < 7; k++) binder(clutter, v(front + 46 + k * 1.75, 26, side - 6), Math.PI + (k === 4 ? 0.25 : 0), [0x2f4a6a, 0x6a2a24, 0x3a5a3a, 0x8a7a3a][k % 4], ['A-F', 'G-K', 'L-P', 'Q-Z', 'NAVY', '2583', '2584'][k], 10 + k);
  // more paper than the desk holds: files stacked on the floor round the desk and by the
  // cabinets, binders lying on the desk and on the floor, another coffee ring; the dead plant on a crate between the clone and the window, where nobody can miss it
  binder(clutter, v(x - 2, top, 4.4), Math.PI / 2 - 0.1, 0x3a5a3a, 'L-P', 12, true);
  binder(clutter, v(x - 2.4, top + 1.6, 5), Math.PI / 2 + 0.2, 0x8a7a3a, 'Q-Z', 13, true);
  coffeeRing(clutter, v(x + 3, top, -16));
  fileStack(clutter, v(x + 30, 0, -40), 0.3, 8, 1);
  fileStack(clutter, v(x + 36, 0, -33), -0.2, 5, 2);
  fileStack(clutter, v(x + 12, 0, 33), 0.1, 10, 3);
  fileStack(clutter, v(x + 44, 0, 33), 0.6, 6, 4);
  fileStack(clutter, v(front + 52, 0, side - 20), 0.2, 12, 5);
  fileStack(clutter, v(front + 60, 0, side - 22), -0.3, 7, 6);
  fileStack(clutter, v(front + 72, 26, side - 6), 0.1, 6, 7);
  binder(clutter, v(x + 43, 0, -38), 0.9, 0x2f4a6a, 'A-F', 10, true);
  binder(clutter, v(x + 41, 0, 24), -0.5, 0x6a2a24, 'G-K', 11, true);
  fileStack(clutter, v(front + 84, 0, side - 18), 0.4, 9, 8);
  fileStack(clutter, v(front + 96, 0, side - 20), -0.1, 4, 9);
  for (const [k, [along, shelf, w, h]] of ([[8, 0, 11, 8], [30, 0, 12, 9], [12, 1, 9, 9], [32, 1, 11, 8], [9, 2, 12, 7], [32, 2, 10, 6]] as const).entries())
    crate(clutter, v(rack.from + along, rack.shelves[shelf] + 0.4, side - 2 - rack.deep / 2), (k % 3 - 1) * 0.06, w, h, 10, (['grey', 'olive', 'red', 'blue'] as const)[k % 4]);
  cableCoils(clutter, v(rack.from + 21, rack.shelves[2] + 0.4, side - 9), 2);
  looseSheets(clutter, v(x + 24, 0, -20), 14, 6, 1);
  looseSheets(clutter, v(front + 70, 0, side - 30), 10, 4, 2);
  looseSheets(clutter, v(x + 2, top + 0.1, -2), 4, 3, 3);
  for (let k = 0; k < 6; k++) binder(clutter, v(front + 60 + k * 1.75, 26, side - 6), Math.PI + (k === 2 ? -0.3 : 0), [0x2f4a6a, 0x6a2a24, 0x3a5a3a, 0x8a7a3a][k % 4], ['A-F', 'G-K', 'L-P', 'Q-Z'][k % 4], 10 + (k % 4));
  crate(clutter, v(x + 28, 0, 34), 0.3, 12, 8, 10, 'grey', ['LOT 7731', 'AS IS']);
  deadPlant(clutter, v(x + 28, 8.4, 34));
  coatOnHook(clutter, v(back - 1, 50, -40), -Math.PI / 2);
  calendar(clutter, v(front + 48, 40, side - 2), Math.PI);
  for (const [k, y] of rack.shelves.entries()) shelfFill(clutter, rack.from + 1, rack.to - 1, y + 0.4, side - 2, rack.deep, -1, OFFICE_SEED + 20 + k);
  extinguisher(clutter, v(back - 2.6, 6, 31), -Math.PI / 2);
  cans(clutter, [[front + 60, 26, side - 6, false], [console_.x + 2, 19.4, console_.z + 17, true]]);
  deadRat(clutter, v(back - 27, 0, -side + 8), 0.4);
  clutter.build(root);

  root.position.set(CAB.x, CAB.y + FLOOR, CAB.z);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** The lamp on his desk: a heavy foot, two arms with a joint at the elbow, and an enamelled shade over its bulb, turned down onto the papers. */
function deskLamp(): THREE.Group {
  const group = new THREE.Group();
  const [foot, elbow, head, aim] = [DESK_LAMP.foot, DESK_LAMP.elbow, DESK_LAMP.head, DESK_LAMP.aim].map((at) => new THREE.Vector3(...at));
  const down = aim.clone().sub(head).normalize();
  const neck = head.clone().addScaledVector(down, -3.6);
  const joint = (at: THREE.Vector3, r: number) => new THREE.SphereGeometry(r, 12, 8).translate(at.x, at.y, at.z).toNonIndexed();
  const enamel = 0x2f4a3a;
  group.add(laid([new THREE.CylinderGeometry(2.6, 3, 0.9, 28).translate(foot.x, foot.y + 0.45, foot.z).toNonIndexed(), tube(foot, elbow, 0.28), tube(elbow, neck, 0.24), joint(elbow, 0.6), joint(neck, 0.6)], paintedSteel(OFFICE_SEED + 11, enamel), FURNITURE_TILE));
  const shade = lampshade(3, 4.6);
  shade.position.copy(head).addScaledVector(down, -1);
  shade.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), down);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10).translate(head.x, head.y, head.z), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.48).multiplyScalar(2), toneMapped: false }));
  return group.add(shade, bulb);
}

/** How the lamp swings (rad): never far, and never at rest, since the air in a station never is: where the ventilation stops, whoever breathes there suffocates in their own breath. */
const SWING = 0.045;
/** A pendulum of the cords' length at Psyche's 0.013 g takes some 14 s to and fro (rad/s); the trough turns about its middle a little faster, and the stiff supply cable shivers in the draft. */
const SWING_RATE = 0.46;
const TWIST_RATE = 0.71;
const SHIVER_RATE = 2.9;
/** The tube blinks as an old one does: twice in quick succession, every so often (s). */
const BLINK_EVERY = 17;
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The lamp's swing `t` seconds on: how far it leans out of its hang along x and along z, and how far it is turned (rad). */
export function lampSway(t: number): { lean: number; along: number; turn: number } {
  return {
    lean: SWING * (sin(t * SWING_RATE) + 0.35 * sin(t * SWING_RATE * 1.63 + 1) + 0.08 * sin(t * SHIVER_RATE)),
    along: 0.3 * SWING * sin(t * SWING_RATE * 1.21 + 2),
    turn: 0.9 * SWING * sin(t * TWIST_RATE + 0.6),
  };
}

/** The lamp hung on its two cords, one a hand shorter where it was knotted, with its light `spot`, which swings along with it (`root.userData.animate`, see view/stage). */
function tubeLamp(spot: THREE.SpotLight, root: THREE.Group): THREE.Group {
  const lamp = new THREE.Group();
  lamp.position.copy(HOOKS);
  const steel = (parts: THREE.BufferGeometry[], color: number) => lamp.add(laid(parts, paintedSteel(OFFICE_SEED + 10 + color, color), FURNITURE_TILE));
  // the trough, its sides folded out under the tubes, hanging a little crooked with its tubes
  const hung = new THREE.Group();
  hung.position.y = -CORD;
  setRotation(hung, 0.035, 0, 0);
  const trough = [box(3.4, 1.4, TROUGH, 0, 0.7, 0), ...[-1, 1].map((s) => rotateZ(box(2.6, 0.2, TROUGH, 0, 0, 0), -s * 0.45).translate(s * 2.7, -0.4, 0)), ...[-1, 1].map((s) => box(4, 1.5, 0.5, 0, -0.7, s * (TROUGH / 2 - 0.25)))];
  hung.add(laid(trough, paintedSteel(OFFICE_SEED + 10, 0x9a9a8c), FURNITURE_TILE));
  const glass = (x: number) => rotateX(new THREE.CylinderGeometry(0.62, 0.62, TROUGH - 1.4, 14, 1, true), Math.PI / 2).translate(x, -0.9, 0);
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1.08, 0.94).multiplyScalar(1.7), toneMapped: false });
  hung.add(new THREE.Mesh(glass(-1), lit), new THREE.Mesh(glass(1), new THREE.MeshStandardMaterial({ color: 0x77776e, roughness: 0.35 })));
  // the ends of both tubes blackened by their years
  hung.add(new THREE.Mesh(mergeGeometries([-1, 1].flatMap((x) => [-1, 1].map((s) => rotateX(new THREE.CylinderGeometry(0.65, 0.65, 1.5, 14, 1, true), Math.PI / 2).translate(x, -0.9, s * (TROUGH / 2 - 1.4))))), new THREE.MeshStandardMaterial({ color: 0x1c1a17, roughness: 0.6 })));
  lamp.add(hung);
  // the cords, the knot in one of them, and the supply cable sagging from the ceiling to the trough
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const end = TROUGH / 2 - 3;
  steel([
    tube(v(0, 0, -end), v(0, -CORD + 1.7, -end), 0.12, 6),
    tube(v(0, 0, end), v(0, -CORD + 1.1, end), 0.12, 6),
    new THREE.SphereGeometry(0.42, 8, 6).translate(0, -CORD * 0.45, -end).toNonIndexed(),
    tube(v(0.4, 0, 1), v(1.2, -CORD * 0.55, 3.4), 0.2, 6),
    tube(v(1.2, -CORD * 0.55, 3.4), v(0.4, -CORD + 1.3, 4.6), 0.2, 6),
  ], 0x24221f);
  for (const part of [spot, spot.target]) lamp.add(part.translateX(-HOOKS.x).translateY(-HOOKS.y).translateZ(-HOOKS.z));
  // no contact shadow is baked of what swings
  lamp.userData.moving = true;
  const full = spot.intensity;
  let t = 0;
  root.userData.animate = (dt: number) => {
    if (still) return;
    t += dt;
    const { lean, along, turn } = lampSway(t);
    setRotation(lamp, along, turn, lean);
    const beat = t % BLINK_EVERY;
    const dark = (beat > 0.4 && beat < 0.46) || (beat > 0.58 && beat < 0.7);
    spot.intensity = dark ? full * 0.25 : full;
    lit.color.setRGB(1, 1.08, 0.94).multiplyScalar(dark ? 0.5 : 1.7);
  };
  return lamp;
}

/** What the crane console's screens show: its hook's camera over the lane, its load, the yard's watch. */
const CONSOLE_SCREENS: readonly (readonly string[])[] = [
  ['CRANE 2 · HOOK CAM', 'RACK 7 ROW 3', 'CLEAR', 'WIND 0  DUST 4'],
  ['LOAD', 'HOOK   18.4 T', 'BOOM   62 DEG', 'LIMIT  40.0 T'],
  ['YARD WATCH', 'BAY 3   PAD FREE', 'LANE    2 HULLS', 'TOWER   RASK'],
];

/** A chair's parts: its frame of steel and its padding. */
interface Chair {
  frame: THREE.BufferGeometry[];
  pads: THREE.BufferGeometry[];
}

/**
 * A visitor's chair of steel tube (units, in its own frame, facing +z, its back at -z): four legs
 * and the seat's rails, the back's posts rising from the hind legs, a padded seat 45 cm up and a
 * padded back.
 */
function tubeChair(): Chair {
  const [w, d, seat, top] = [4.2, 4, 9, 17];
  const v = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
  const frame = [
    ...[-w, w].flatMap((px) => [tube(v(px, 0, d), v(px, seat, d), 0.35), tube(v(px, 0, -d), v(px, seat, -d), 0.35), tube(v(px, seat, -d), v(px, top, -d - 0.8), 0.35), tube(v(px, seat - 0.6, -d), v(px, seat - 0.6, d), 0.3)]),
    tube(v(-w, seat - 0.6, d), v(w, seat - 0.6, d), 0.3),
    tube(v(-w, 3, -d), v(w, 3, -d), 0.25),
  ];
  const pads = [box(w * 2 + 0.8, 1.2, d * 2 + 0.8, 0, seat + 0.6, 0), rotateX(box(w * 2, 5.4, 0.9, 0, 0, 0), -0.1).translate(0, top - 3.2, -d - 0.7)];
  return { frame, pads };
}

/**
 * Rask's swivel armchair (units, in its own frame, facing +z): five legs on casters round a
 * column, a wide padded seat, a high padded back, armrests on their posts.
 */
function swivelChair(): Chair {
  const v = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
  const frame: THREE.BufferGeometry[] = [tube(v(0, 1, 0), v(0, 8.4, 0), 0.7, 10)];
  for (let k = 0; k < 5; k++) {
    const [c, s] = [cos((k * 2 * Math.PI) / 5), sin((k * 2 * Math.PI) / 5)];
    frame.push(tube(v(0, 1.2, 0), v(6 * c, 0.9, 6 * s), 0.45), new THREE.SphereGeometry(0.55, 8, 6).translate(6 * c, 0.55, 6 * s).toNonIndexed());
  }
  for (const px of [-5.6, 5.6]) frame.push(tube(v(px, 9.4, 2), v(px, 14, 2), 0.35), tube(v(px, 9.4, -3), v(px, 14, -2), 0.35));
  const pads = [box(11, 2.2, 10, 0, 9.6, 0), rotateX(box(10.4, 12, 2.2, 0, 0, 0), -0.12).translate(0, 17.4, -5.4), box(1.6, 1, 7, -5.6, 14.4, 0), box(1.6, 1, 7, 5.6, 14.4, 0)];
  return { frame, pads };
}

/**
 * Rask's cigar lying in the ashtray at `at`: a fat one, 18 cm long and 2.4 cm across, its foot
 * resting in a rest over the bowl, its long grey ash and the ember under it; the tip where its
 * smoke hangs.
 */
function cigarIn(at: THREE.Vector3) {
  const foot = new THREE.Vector3(at.x + 0.1, at.y + 0.62, at.z + 0.2);
  const ashEnd = new THREE.Vector3(at.x + 1.3, at.y + 0.7, at.z + 0.2);
  const end = new THREE.Vector3(at.x + 4.4, at.y + 0.86, at.z + 0.2);
  const ember = ashEnd.clone().lerp(end, 0.03);
  return {
    leaf: [tube(ember, end, 0.3, 10), tube(end.clone().lerp(ember, 0.12), end.clone().lerp(ember, 0.2), 0.32, 10)],
    ash: [tube(foot, ashEnd, 0.27, 10)],
    ember: [tube(ashEnd, ember, 0.31, 10)],
    tip: foot,
  };
}

/** A plane facing +z turned to face +x (a quarter turn about y, no trigonometry). */
const FACING_X = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);

/** A point of the office (in the cab's frame, on its floor) in the world. */
export const inOffice = (local: THREE.Vector3, out = new THREE.Vector3()) => out.set(CAB.x + local.x, CAB.y + FLOOR + local.y, CAB.z + local.z);
