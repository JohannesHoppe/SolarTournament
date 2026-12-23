import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sin, pow } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import type { HullBox } from './boxes';
import { sleeveSign } from './fittings';
import { COLA_RED } from '../game/satire-ads';
import { litWindows, type Pane } from '../view/windows';
import { armorSurface, ARMOR_TILE, GOLD_TILE, lacquer, logoSign, polishedGold, shine, tiledUv } from '../view/surfaces';

/**
 * The Victory Cola yacht of Bellamy Crisp (chapter 10's Plume Yacht), fresh from the dock as only
 * what the rich own is: one long body of revolution, YACHT_HALF long on each side of its middle,
 * in the brand's red lacquer over polished plates with no rivet or scratch on them, a white band
 * and a gold ring at its waist, a glazed lounge on its back, dark glass between gold ribs with its lit rooms behind, two swept fins, twin drive
 * bells and the brand's neon on both flanks. Built along x, the bow at -x, as the working hulls of
 * world/barge are; solid as the boxes it is built of.
 */

/** The body's half length (units, 60 m) and its widest radius (units, 9 m). */
export const YACHT_HALF = 1200;
const YACHT_RADIUS = 180;
/** The body's profile: its radius at `t` along it (0 the bow's tip, 1 the stern), a long fine bow swelling to its widest past the middle, tapering to the stern. */
const profile = (t: number) => YACHT_RADIUS * pow(sin(Math.PI * Math.min(1, t * 0.9 + 0.05)), 0.6) * (t < 0.3 ? pow(t / 0.3, 0.35) : 1);
/** The lacquer: Victory Cola's red, the band white, the trim gold. */
const RED = COLA_RED;
const WHITE = 0xf2efe8;
const GOLD = 0xe2aa3e;
/** The lounge: a long low dome of glass, its middle along the body and over it, its half axes (units), how high up the dome its windows sit (rad), and where along it they stand, seven a side, a gold rib between two of them. */
const LOUNGE = { x: -0.35 * YACHT_HALF, y: YACHT_RADIUS * 0.82, long: 420, high: 70, wide: 110, rise: 0.42, step: 92 };

/** The lounge's windows, each flat against the dome where it stands, every one lit: the party never ends. */
function loungePanes(): Pane[] {
  const { x, y, long, high, wide, rise, step } = LOUNGE;
  return [-1, 1].flatMap((side) =>
    [-3, -2, -1, 0, 1, 2, 3].map((k): Pane => {
      const at = new THREE.Vector3(k * step, high * sin(rise), 0);
      at.z = side * wide * Math.sqrt(1 - (at.x / long) * (at.x / long) - (at.y / high) * (at.y / high));
      const facing = new THREE.Vector3(at.x / (long * long), at.y / (high * high), at.z / (wide * wide)).normalize();
      return { at: at.add(new THREE.Vector3(x, y, 0)).addScaledVector(facing, 4), half: [36, 21], facing, lit: true, cold: false };
    }),
  );
}
/** The plates' seed (see armorSurface). */
const PLATES = 10101;

let built: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/**
 * Victory Cola's finish, on its yacht and its city over Venus (see world/highball): lacquer in a
 * color over polished plates of seed `plates` (see armorSurface), with no rivet or scratch on
 * them, and the elite's polished gold, engraved (see polishedGold; its parts take it at GOLD_TILE).
 */
export function brandFinish(plates: number): { paint: (color: number) => THREE.MeshPhysicalMaterial; gold: THREE.MeshPhysicalMaterial } {
  const plating = armorSurface(plates);
  const paint = (color: number) =>
    lacquer(new THREE.MeshPhysicalMaterial({ color, map: plating.map, roughnessMap: plating.orm, metalnessMap: plating.orm, roughness: 0.8, metalness: 0.5, normalMap: plating.normal, envMap: shine(), envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.06 }));
  return { paint, gold: polishedGold(GOLD, 0.3) };
}

/** The yacht's model and its boxes, built at its first use (a drill takes the model and poses it). */
export function yacht(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const root = new THREE.Group();
  const { paint, gold } = brandFinish(PLATES);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1a0f0a, roughness: 0.08, metalness: 0.2, envMap: shine(), envMapIntensity: 1.6, emissive: 0x2a1608 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.35, 0.3).multiplyScalar(2.2), toneMapped: false });

  // the body: a lathe along x, its plates laid on at their true size
  const points: THREE.Vector2[] = [];
  const STEPS = 48;
  for (let i = 0; i <= STEPS; i++) points.push(new THREE.Vector2(Math.max(1, profile(i / STEPS)), (i / STEPS) * 2 * YACHT_HALF - YACHT_HALF));
  // the lathe's axis turned from y to x, its first point (the bow's tip) at -x
  const body = rotateZ(new THREE.LatheGeometry(points, 48), -Math.PI / 2);
  const uv = body.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * YACHT_RADIUS) / ARMOR_TILE, (uv.getY(i) * 2 * YACHT_HALF) / ARMOR_TILE);
  root.add(new THREE.Mesh(body, paint(RED)));

  // the white band at the waist and the gold ring at its stern edge
  const waist = 0.15 * YACHT_HALF;
  const band = rotateZ(new THREE.CylinderGeometry(YACHT_RADIUS * 1.01, YACHT_RADIUS * 1.01, 260, 48, 1, true), Math.PI / 2).translate(waist, 0, 0);
  root.add(new THREE.Mesh(band, paint(WHITE)));
  const ring = rotateZ(tiledUv(new THREE.TorusGeometry(YACHT_RADIUS * 1.02, 10, 8, 48), 2 * Math.PI * YACHT_RADIUS * 1.02, 2 * Math.PI * 10, GOLD_TILE), Math.PI / 2);
  rotateY(ring, Math.PI / 2).translate(waist + 140, 0, 0);
  root.add(new THREE.Mesh(ring, gold));

  // the lounge on its back: a long dome of dark, polished glass behind the bow, its rooms lit behind the panes, ribbed and framed in gold
  const lounge = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(LOUNGE.long, LOUNGE.high, LOUNGE.wide).translate(LOUNGE.x, LOUNGE.y, 0);
  root.add(new THREE.Mesh(lounge, glass), litWindows(loungePanes(), 1.8));
  const ribs = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].map((k) => {
    const x = k * LOUNGE.step;
    const round = Math.sqrt(1 - (x / LOUNGE.long) * (x / LOUNGE.long));
    const arch = tiledUv(new THREE.TorusGeometry(1, 0.05, 6, 24, Math.PI), Math.PI * LOUNGE.wide * round, 30, GOLD_TILE);
    return rotateY(arch, Math.PI / 2).scale(100, LOUNGE.high * round, LOUNGE.wide * round).translate(LOUNGE.x + x, LOUNGE.y, 0);
  });
  root.add(new THREE.Mesh(mergeGeometries(ribs), gold));
  // its gold along the rim (about the round of the 425 by 115 oval) and round its tube
  const rim = rotateX(tiledUv(new THREE.TorusGeometry(1, 0.06, 6, 48), Math.PI * (425 + 115), 2 * Math.PI * 0.06 * 200, GOLD_TILE), Math.PI / 2).scale(425, 200, 115).translate(LOUNGE.x, LOUNGE.y, 0);
  root.add(new THREE.Mesh(rim, gold));

  // two fins swept back from the waist, white, edged in gold
  const fin = new THREE.Shape();
  fin.moveTo(0, 0);
  fin.lineTo(520, 0);
  fin.lineTo(700, 340);
  fin.lineTo(560, 340);
  fin.closePath();
  for (const side of [-1, 1]) {
    const blade = new THREE.ExtrudeGeometry(fin, { depth: 16, bevelEnabled: false }).translate(0, 0, -8);
    rotateX(blade, (side * Math.PI) / 2).translate(waist - 200, 0, side * YACHT_RADIUS * 0.7);
    root.add(new THREE.Mesh(blade, paint(WHITE)));
  }

  // twin drive bells at the stern, glowing in their throats
  const bellAt = (side: number) => new THREE.Vector3(YACHT_HALF + 40, 0, side * 80);
  for (const side of [-1, 1]) {
    const at = bellAt(side);
    const bell = rotateZ(tiledUv(new THREE.CylinderGeometry(50, 85, 160, 16, 1, true), Math.PI * (50 + 85), 160, GOLD_TILE), Math.PI / 2).translate(at.x, at.y, at.z);
    root.add(new THREE.Mesh(bell, gold));
    const throat = rotateY(new THREE.CircleGeometry(70, 16), Math.PI / 2).translate(at.x + 60, at.y, at.z);
    root.add(new THREE.Mesh(throat, glow));
  }

  // the brand's neon on both flanks, laid on the lacquer along the body's swell, a hair off it, turned
  // up round the body so its lower edge clears the fins that stand out from the middle of the flanks, and set aft of the gold ring
  const sign = new THREE.MeshBasicMaterial({ map: logoSign('cola'), toneMapped: false });
  const signAt = 0.51 * YACHT_HALF;
  const lift = (130 / 2 + 25) / profile((signAt + YACHT_HALF) / (2 * YACHT_HALF));
  for (const side of [-1, 1]) {
    const band = sleeveSign(520, 130, (x) => profile((signAt + side * x + YACHT_HALF) / (2 * YACHT_HALF)) + 3, 0.11);
    if (side < 0) rotateY(band, Math.PI);
    root.add(new THREE.Mesh(rotateX(band, -side * lift).translate(signAt, 0, 0), sign));
  }

  // what collides: the body in three boxes, the fins, the bells
  const boxes: HullBox[] = [];
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => boxes.push({ center: new THREE.Vector3(x, y, z), half: new THREE.Vector3(hx, hy, hz), turn: new THREE.Quaternion() });
  box(-0.65 * YACHT_HALF, 0, 0, 0.35 * YACHT_HALF, YACHT_RADIUS * 0.7, YACHT_RADIUS * 0.7);
  box(0.1 * YACHT_HALF, 20, 0, 0.4 * YACHT_HALF, YACHT_RADIUS, YACHT_RADIUS);
  box(0.75 * YACHT_HALF, 0, 0, 0.25 * YACHT_HALF, YACHT_RADIUS * 0.8, YACHT_RADIUS * 0.8);
  box(waist + 150, 0, 0, 350, 16, YACHT_RADIUS + 340);
  box(YACHT_HALF + 40, 0, 0, 80, 85, 170);
  built = { root, boxes };
  return built;
}

/** Crisp's billboard's half extents (units: 30 m wide, 10 m high, 1.5 m thick), on its pylon BILLBOARD_POST below it (units, 25 m). */
export const BILLBOARD_HALF = new THREE.Vector3(600, 200, 30);
const BILLBOARD_POST = 500;
/** The neon sign on its face (units). */
const BILLBOARD_SIGN = { x: 1100, y: 330 } as const;

let board: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/**
 * Victory Cola's billboard for Bellamy Crisp's stunt shoot (see campaign/missions, Stunt Double):
 * new, as only what the rich own is: a board of red lacquer over polished plates in a frame of
 * engraved gold, the brand's logo in neon across its face, TASTE THE WIN under it, lamps along its
 * foot, on a gold-trimmed pylon. Built in its own frame (the board's middle at the origin, its face
 * towards +z), solid as boxes (see world/boxes).
 */
export function colaBillboard(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (board) return board;
  const root = new THREE.Group();
  const { paint, gold } = brandFinish(PLATES);
  const { x, y, z } = BILLBOARD_HALF;
  const boxes: HullBox[] = [
    { center: new THREE.Vector3(), half: BILLBOARD_HALF.clone(), turn: new THREE.Quaternion() },
    { center: new THREE.Vector3(0, -y - BILLBOARD_POST / 2, 0), half: new THREE.Vector3(25, BILLBOARD_POST / 2, 25), turn: new THREE.Quaternion() },
  ];
  root.add(new THREE.Mesh(tiledUv(new THREE.BoxGeometry(x * 2, y * 2, z * 2), x * 2, y * 2, ARMOR_TILE), paint(RED)));
  const frame = [
    new THREE.BoxGeometry(x * 2 + 30, 15, z * 2 + 10).translate(0, y + 7, 0),
    new THREE.BoxGeometry(x * 2 + 30, 15, z * 2 + 10).translate(0, -y - 7, 0),
    new THREE.BoxGeometry(15, y * 2, z * 2 + 10).translate(x + 7, 0, 0),
    new THREE.BoxGeometry(15, y * 2, z * 2 + 10).translate(-x - 7, 0, 0),
    new THREE.BoxGeometry(50, BILLBOARD_POST, 50).translate(0, -y - BILLBOARD_POST / 2, 0),
  ].map((piece) => tiledUv(piece.toNonIndexed(), 60, 60, GOLD_TILE));
  root.add(new THREE.Mesh(mergeGeometries(frame), gold));
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(BILLBOARD_SIGN.x, BILLBOARD_SIGN.y), new THREE.MeshBasicMaterial({ map: logoSign('cola', { aspect: BILLBOARD_SIGN.x / BILLBOARD_SIGN.y, under: 'TASTE THE WIN' }), transparent: true, toneMapped: false }));
  neon.position.set(0, 0, z + 1);
  root.add(neon);
  const lamps = new THREE.Mesh(new THREE.BoxGeometry(x * 2, 6, 10).translate(0, -y - 20, z + 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.9, 0.75).multiplyScalar(2), toneMapped: false }));
  root.add(lamps);
  board = { root, boxes };
  return board;
}

