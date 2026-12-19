import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rotateY, rotateZ, setRotation } from '../detthree';
import { deckPlate, FURNITURE_TILE, laid, type Lining, paintedSteel, pipeRun, type Wall, WALL_TILE, wallPlating, wallTrim } from './fittings';
import { DEPOT_LAYOUT } from './yard';
import { boxUv, DECK_TILE, industrialSurface, shine, signTexture, surfaced } from '../view/surfaces';
import { smokeTexture } from '../view/textures';

/**
 * Rask's office (docs/campaign/STORY.md, section 3): a room in the round, glazed cab on top of the
 * depot's tower, where the clone climbs out for the scenes that count (see campaign/scenes). A
 * room of patched plating on the cab's floor, ROOM wide, its front a window of mullioned glass
 * looking out on the yard as it is, its back wall the lift's door with his neon sign over it.
 * Inside: the desk, his chair and two for visitors, a row of filing cabinets along one wall and a
 * safe in the corner, the crane's console under the window, a lamp hanging from the ceiling, the
 * ashtray with a cigar still burning. Everything worn, some of it patched; only the lamp, the
 * console's screens, the ember and the neon are light. Built in the cab's frame (its middle, the
 * floor at FLOOR), y up, the yard towards -x.
 */

/** The cab's middle in the world, and how far below it its floor lies (units: the floor's top, see world/boneyard, 'cab'). */
export const CAB = DEPOT_LAYOUT.cab.center;
export const FLOOR = -80;
/** The room inside its walls (units, in the cab's frame): some 12 m from the window to the lift's wall, 12 m across, 4.5 m high, its corners inside the cab's glass. */
export const ROOM = { front: -495, back: -250, side: 120, height: 90 } as const;
/** Where the clone stands, a few steps before the desk (units), and its eyes' height over the floor (units, 1.7 m). */
export const DOOR = new THREE.Vector3(-305, 0, 0);
export const EYE = 34;
/** Where the desk stands, near the window over the yard, and its size (units: 1.1 m by 2.4 m, 0.8 m high). */
const DESK = new THREE.Vector3(-380, 0, 0);
const DESK_SIZE = new THREE.Vector3(22, 16, 48);
/** Where the people stand in the office (units, in the cab's frame): Rask behind his desk, a visitor by the window. */
export const SPOTS = { desk: new THREE.Vector3(-415, 0, 0), window: new THREE.Vector3(-400, 0, -52) } as const;
/**
 * Where his chair stands (units, in the cab's frame): pushed back behind him towards the window,
 * since he stands to receive the clone in his magnetic boots (see view/stage), its seat clear of
 * him; the chair 16 units across.
 */
const RASK_CHAIR = new THREE.Vector3(-434, 0, 0);
/** How bright the lamp over the desk lights the room (three.js's intensity). */
const LAMP_LIGHT = 2.5;
/** How far the lamp's light reaches (units, 20 m): the office, not the yard. */
const LAMP_REACH = 400;
/** The window's sill and header (units over the floor: 1.1 m and 4 m), and its mullions' spacing (units, 2 m). */
const SILL = 22;
const HEADER = 80;
const MULLION_STEP = 40;
/** The seed of the office's wear. */
const OFFICE_SEED = 7340;

const paint: Lining = { key: 'office', seed: OFFICE_SEED, tint: 0xb9ab92, texts: ['RASK SALVAGE', 'PRIVATE', 'CASH ONLY', 'NO REFUNDS', 'MOW-2584'] };
/** The furniture's paint: the desk's old Navy green, the cabinets' and the console's grey. */
const DESK_PAINT = 0x5d6450;
const CABINET_PAINT = 0x6c6c66;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();

/** The office, built once. */
let built: THREE.Group | null = null;

export function office(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const plated = (parts: THREE.BufferGeometry[]) => root.add(laid(parts, wallPlating(paint), WALL_TILE));
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(OFFICE_SEED), 0.6), color: 0x6f6a62 });
  const metal = (parts: THREE.BufferGeometry[]) => root.add(new THREE.Mesh(mergeGeometries(parts.map((part) => boxUv(part, 40))), steel));
  const furniture = (parts: THREE.BufferGeometry[], color: number, stencils: readonly string[] = []) => root.add(laid(parts, paintedSteel(OFFICE_SEED + color, color, stencils), FURNITURE_TILE));
  const light = (parts: THREE.BufferGeometry[], color: THREE.Color) => root.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color, toneMapped: false })));
  const { front, back, side, height } = ROOM;
  const [length, middle] = [back - front, (front + back) / 2];
  const wall = 4;

  // the floor over the cab's: a deck of tread plate, a fresh plate welded in where he and his chair have worn it through
  root.add(laid([box(length, 0.4, side * 2, middle, 0.2, 0)], deckPlate(OFFICE_SEED), DECK_TILE));
  root.add(laid([box(40, 0.8, 50, (SPOTS.desk.x + RASK_CHAIR.x) / 2, 0.4, 0)], deckPlate(OFFICE_SEED + 1, 0xc8c2b4), DECK_TILE));
  // the ceiling, the side walls, the lift's wall; the window's sill and header
  plated([
    box(length + wall * 2, wall, side * 2 + wall * 2, middle, height + wall / 2, 0),
    box(length, height, wall, middle, height / 2, -side - wall / 2),
    box(length, height, wall, middle, height / 2, side + wall / 2),
    box(wall, height, side * 2 + wall * 2, back + wall / 2, height / 2, 0),
    box(wall, SILL, side * 2, front - wall / 2, SILL / 2, 0),
    box(wall, height - HEADER, side * 2, front - wall / 2, (height + HEADER) / 2, 0),
  ]);
  // the walls' ribs and rails, the lift's wall open round its door and the sign over it; a run of
  // pipes along the wall where the console stands
  const walls: Wall[] = [
    { along: 'x', at: -side, inward: 1, from: front, to: back, height },
    { along: 'x', at: side, inward: -1, from: front, to: back, height },
    { along: 'z', at: back, inward: -1, from: -side, to: side, height, open: [[-42, 42]] },
  ];
  metal([...walls.flatMap(wallTrim), ...pipeRun(walls[0], 6, [1.6, 1, 1])]);
  // the window's mullions and its glass, grimy, the yard beyond it
  const mullions: THREE.BufferGeometry[] = [];
  for (let z = -side; z <= side; z += MULLION_STEP) mullions.push(box(5, HEADER - SILL, 3, front - wall / 2, (SILL + HEADER) / 2, z));
  mullions.push(box(6, 2, side * 2, front - wall / 2, SILL + 1, 0));
  metal(mullions);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(side * 2, HEADER - SILL).applyMatrix4(FACING_X).translate(front - wall / 2, (SILL + HEADER) / 2, 0),
    new THREE.MeshStandardMaterial({ color: 0x8fa3ad, roughness: 0.08, metalness: 0.2, envMap: shine(), envMapIntensity: 0.35, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
  );
  root.add(glass);
  // the lift's door in the back wall, its frame and its two leaves shut
  metal([box(2, 56, 50, back - 1, 28, 0), box(3, 4, 58, back - 1.5, 58, 0), box(3, 58, 4, back - 1.5, 29, -27), box(3, 58, 4, back - 1.5, 29, 27)]);

  // the desk: a heavy top on two pedestals of drawers, a dent and a burn in it
  const { x, z } = DESK;
  const [dw, dh, dd] = [DESK_SIZE.x, DESK_SIZE.y, DESK_SIZE.z];
  furniture([box(dw, 1.6, dd, x, dh, z), box(dw - 2, dh - 1.6, 12, x, (dh - 1.6) / 2, z - dd / 2 + 7), box(dw - 2, dh - 1.6, 12, x, (dh - 1.6) / 2, z + dd / 2 - 7), box(1, dh - 3, dd - 26, x + dw / 2 - 1, (dh - 3) / 2 + 1, z)], DESK_PAINT, ['DESK 1', 'PROPERTY OF THE YARD']);
  // his chair behind him, wide and padded, and two thin ones for whoever stands before him
  const chair = (cx: number, cz: number, width: number, seat: number, turn: number) => {
    const parts = [box(width, 1.5, width, 0, 9, 0), box(width, seat, 1.5, 0, 9 + seat / 2, -width / 2), box(1.2, 9, 1.2, -width / 2 + 1, 4.5, -width / 2 + 1), box(1.2, 9, 1.2, width / 2 - 1, 4.5, -width / 2 + 1), box(1.2, 9, 1.2, -width / 2 + 1, 4.5, width / 2 - 1), box(1.2, 9, 1.2, width / 2 - 1, 4.5, width / 2 - 1)];
    return parts.map((part) => rotateY(part, turn).translate(cx, 0, cz));
  };
  metal([...chair(RASK_CHAIR.x, RASK_CHAIR.z, 16, 20, Math.PI / 2), ...chair(x + 26, -14, 10, 11, -Math.PI / 2), ...chair(x + 26, 14, 10, 11, -Math.PI / 2)]);
  // filing cabinets along the wall, one drawer hanging open, and the safe in the corner by the lift
  const cabinets: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    cabinets.push(box(12, 26, 10, front + 40 + k * 13, 13, side - 5));
    if (k === 3) cabinets.push(box(11, 5, 8, front + 40 + k * 13, 20, side - 14));
  }
  cabinets.push(box(20, 26, 22, back - 12, 13, -side + 13));
  furniture(cabinets, CABINET_PAINT, ['FILES', 'A-K', 'DEBTS', 'L-Z']);
  // the crane's console under the window over the yard, its screens and lamps the room's light
  const console_ = new THREE.Vector3(front + 20, 0, -70);
  furniture([box(14, 18, 60, console_.x, 9, console_.z), rotateZ(box(10, 2, 60, 0, 0, 0), 0.25).translate(console_.x + 4, 18.5, console_.z)], CABINET_PAINT, ['CRANE 2', 'NO DOCKING']);
  light([box(0.4, 7, 12, console_.x + 7.4, 23, console_.z - 16), box(0.4, 7, 12, console_.x + 7.4, 23, console_.z), box(0.4, 7, 12, console_.x + 7.4, 23, console_.z + 16)], new THREE.Color(0.35, 0.8, 0.55));
  light([box(1.2, 1.2, 1.2, console_.x + 5, 19.5, console_.z - 24), box(1.2, 1.2, 1.2, console_.x + 5, 19.5, console_.z + 24)], new THREE.Color(1, 0.3, 0.1).multiplyScalar(2));
  // a lamp hanging from the ceiling over the desk, on its short cable
  metal([box(0.6, 6, 0.6, x, height - 3, z), new THREE.ConeGeometry(9, 6, 12, 1, true).translate(x, height - 9, z).toNonIndexed()]);
  light([new THREE.SphereGeometry(3, 10, 6).translate(x, height - 11, z)], new THREE.Color(1, 0.85, 0.6).multiplyScalar(3));
  // and its light, warm, over the desk and whoever stands at it, even out to LAMP_REACH and gone
  // beyond it, so the yard outside the glass stays as the low sun lights it
  const lamp = new THREE.PointLight(0xffd9a8, LAMP_LIGHT, LAMP_REACH, 0);
  lamp.position.set(x, height - 15, z);
  root.add(lamp);
  // the ashtray on the desk, a cigar in it still glowing
  metal([new THREE.CylinderGeometry(3, 2.6, 0.8, 12).translate(x + 4, dh + 1.2, z + 14).toNonIndexed(), rotateZ(new THREE.CylinderGeometry(0.45, 0.4, 5, 8), Math.PI / 2).translate(x + 6, dh + 2, z + 14).toNonIndexed()]);
  light([new THREE.SphereGeometry(0.5, 6, 4).translate(x + 8.6, dh + 2, z + 14)], new THREE.Color(1, 0.35, 0.05).multiplyScalar(3));
  // its ash, grey and long, glowing at its foot; and its smoke: at Psyche's 0.013 g warm smoke
  // hardly rises (its lift a seventieth of Earth's), so it hangs as a slow, spreading ball round
  // the tip instead of curling up in a plume
  metal([rotateZ(new THREE.CylinderGeometry(0.42, 0.44, 1.6, 8), Math.PI / 2).translate(x + 9.4, dh + 2, z + 14).toNonIndexed()]);
  for (const [dx, dy, size] of [[10.5, 2.6, 9], [11.5, 3.6, 15]] as const) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture(), color: 0xb8b0a4, opacity: 0.22, depthWrite: false }));
    puff.position.set(x + dx, dh + dy, z + 14);
    puff.scale.setScalar(size);
    root.add(puff);
  }
  // his sign over the lift's door, in neon gone a little dim (flat: either face, never both, so one pass)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(80, 20), new THREE.MeshBasicMaterial({ map: signTexture('RASK SALVAGE', '#ff9d00'), transparent: true, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true }));
  sign.position.set(back - 1, 72, 0);
  setRotation(sign, 0, -Math.PI / 2, 0);
  root.add(sign);

  root.position.set(CAB.x, CAB.y + FLOOR, CAB.z);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** A plane facing +z turned to face +x (a quarter turn about y, no trigonometry). */
const FACING_X = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);

/** A point of the office (in the cab's frame, on its floor) in the world. */
export const inOffice = (local: THREE.Vector3, out = new THREE.Vector3()) => out.set(CAB.x + local.x, CAB.y + FLOOR + local.y, CAB.z + local.z);
