import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sin, pow } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { bore, bores } from './nozzle';
import type { HullBox } from './boxes';
import { sleeveSign } from './fittings';
import { litWindows, type Pane } from '../view/windows';
import { paneGlass } from '../view/glass';
import { glintHeld } from '../view/skylight';
import { armorSurface, ARMOR_TILE, boxUv, GOLD_TILE, lacquer, logoSign, plainGold, polishedGold, shine, solarWing, tiledUv, unindexed, WING_CELLS_ACROSS, WING_CELLS_ALONG, WING_FRONT } from '../view/surfaces';

/**
 * The Colateral Cola yacht of Bellamy Crisp (chapter 10's Plume Yacht), fresh from the dock as only
 * what the rich own is: one long body of revolution, YACHT_HALF long on each side of its middle,
 * in lacquer as deep as old wine over polished plates with no rivet or scratch on them, a dark band
 * and a gold ring at its waist, a glazed lounge on its back, dark glass between gold ribs with its lit rooms behind, two swept fins, twin drive
 * bells and the brand's neon on both flanks. Built along x, the bow at -x, as the working hulls of
 * world/barge are; solid as the boxes it is built of.
 */

/** The body's half length (units, 60 m) and its widest radius (units, 9 m). */
export const YACHT_HALF = 1200;
const YACHT_RADIUS = 180;
/** The body's profile: its radius at `t` along it (0 the bow's tip, 1 the stern), a long fine bow swelling to its widest past the middle, tapering to the stern. */
const profile = (t: number) => YACHT_RADIUS * pow(sin(Math.PI * Math.min(1, t * 0.9 + 0.05)), 0.6) * (t < 0.3 ? pow(t / 0.3, 0.35) : 1);
/** The lacquer: Colateral Cola's red as deep as old wine (its bright red is the neon's), the band and the fins nearly black, the trim gold. */
const WINE = 0x4a0a13;
const NIGHT = 0x17100f;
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
 * Colateral Cola's finish, on its yacht and its city over Venus (see world/highball): lacquer in a
 * color over polished plates of seed `plates` (see armorSurface), with no rivet or scratch on
 * them, and the elite's polished gold, engraved (see polishedGold; its parts take it at GOLD_TILE), plain on `trim`, what is slender.
 */
export function brandFinish(plates: number): { paint: (color: number, glint?: number) => THREE.MeshPhysicalMaterial; gold: THREE.MeshPhysicalMaterial; trim: THREE.MeshPhysicalMaterial } {
  const plating = armorSurface(plates);
  const paint = (color: number, glint = 3) =>
    glintHeld(lacquer(new THREE.MeshPhysicalMaterial({ color, map: plating.map, roughnessMap: plating.orm, metalnessMap: plating.orm, roughness: 0.8, metalness: 0.5, normalMap: plating.normal, envMap: shine(), envMapIntensity: 1.1, clearcoat: 1, clearcoatRoughness: 0.12 })), glint);
  return { paint, gold: glintHeld(polishedGold(GOLD, 0.3), 3), trim: glintHeld(plainGold(), 1.5) };
}

/** The yacht's model and its boxes, built at its first use (a drill takes the model and poses it). */
export function yacht(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const root = new THREE.Group();
  const { paint, gold } = brandFinish(PLATES);
  const glass = paneGlass({ color: 0x1a0f0a });

  // the body: a lathe along x, its plates laid on at their true size
  const points: THREE.Vector2[] = [];
  const STEPS = 48;
  for (let i = 0; i <= STEPS; i++) points.push(new THREE.Vector2(Math.max(1, profile(i / STEPS)), (i / STEPS) * 2 * YACHT_HALF - YACHT_HALF));
  // the lathe's axis turned from y to x, its first point (the bow's tip) at -x
  const body = rotateZ(new THREE.LatheGeometry(points, 48), -Math.PI / 2);
  const uv = body.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * YACHT_RADIUS) / ARMOR_TILE, (uv.getY(i) * 2 * YACHT_HALF) / ARMOR_TILE);
  root.add(new THREE.Mesh(body, paint(WINE)));
  // its stern, closed round the bells' mounts
  const stern = profile(1);
  root.add(new THREE.Mesh(rotateY(new THREE.CircleGeometry(stern, 48), Math.PI / 2).translate(YACHT_HALF, 0, 0), paint(NIGHT)));

  // the white band at the waist and the gold ring at its stern edge
  const waist = 0.15 * YACHT_HALF;
  const band = rotateZ(new THREE.CylinderGeometry(YACHT_RADIUS * 1.01, YACHT_RADIUS * 1.01, 260, 48, 1, true), Math.PI / 2).translate(waist, 0, 0);
  root.add(new THREE.Mesh(band, paint(NIGHT)));
  const ring = rotateZ(tiledUv(new THREE.TorusGeometry(YACHT_RADIUS * 1.02, 10, 8, 48), 2 * Math.PI * YACHT_RADIUS * 1.02, 2 * Math.PI * 10, GOLD_TILE), Math.PI / 2);
  rotateY(ring, Math.PI / 2).translate(waist + 140, 0, 0);
  root.add(new THREE.Mesh(ring, gold));

  // the lounge on its back: a long dome of dark, polished glass behind the bow, its rooms lit behind the panes, ribbed and framed in gold
  const lounge = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(LOUNGE.long, LOUNGE.high, LOUNGE.wide).translate(LOUNGE.x, LOUNGE.y, 0);
  root.add(new THREE.Mesh(lounge, glass), litWindows(loungePanes(), 0.75));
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

  // two fins swept back from the waist, dark, edged in gold
  const fin = new THREE.Shape();
  fin.moveTo(0, 0);
  fin.lineTo(520, 0);
  fin.lineTo(700, 340);
  fin.lineTo(560, 340);
  fin.closePath();
  for (const side of [-1, 1]) {
    const blade = new THREE.ExtrudeGeometry(fin, { depth: 16, bevelEnabled: false }).translate(0, 0, -8);
    rotateX(blade, (side * Math.PI) / 2).translate(waist - 200, 0, side * YACHT_RADIUS * 0.7);
    root.add(new THREE.Mesh(blade, paint(NIGHT)));
  }

  // twin drive bells at the stern, glowing in their throats
  const throats: THREE.BufferGeometry[] = [];
  const bellAt = (side: number) => new THREE.Vector3(YACHT_HALF + 40, 0, side * 80);
  for (const side of [-1, 1]) {
    const at = bellAt(side);
    const bell = rotateZ(tiledUv(new THREE.CylinderGeometry(50, 85, 160, 16, 1, true), Math.PI * (50 + 85), 160, GOLD_TILE), Math.PI / 2).translate(at.x, at.y, at.z);
    root.add(new THREE.Mesh(bell, gold));
    throats.push(bore([[-20, 38], [15, 58], [80, 83]]).translate(at.x, at.y, at.z));
  }
  root.add(bores(throats, 'idle'));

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

/** Crisp's billboard's half extents (units: 60 m wide, 20 m high, 3 m thick). */
export const BILLBOARD_HALF = new THREE.Vector3(600, 200, 30);
/** The neon sign on its face (units). */
const BILLBOARD_SIGN = { x: 1080, y: 324 } as const;
/** The satellite's buses at the board's ends: their middles along x, their half extents (units); and a solar wing's length and width. */
const BUS = { x: BILLBOARD_HALF.x + 105, half: new THREE.Vector3(75, 120, 75) } as const;
const WING = { long: 760, wide: 190 } as const;

let board: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/**
 * Colateral Cola's billboard for Bellamy Crisp's stunt shoot (see campaign/missions, Stunt Double),
 * new, as only what the rich own is: a satellite that is nothing but a sign. A panel of wine lacquer
 * in a rounded frame of engraved gold with a chain of bulbs round it, the brand's logo in neon and TASTE THE
 * WIN on both faces; at either end a slim dark bus with its thrusters, which holds it still, and
 * a solar wing reaching out that feeds it; gold girders over its back edges. Built in its own frame
 * (the board's middle at the origin, a face towards +z), solid as boxes (see world/boxes).
 */
export function colaBillboard(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (board) return board;
  const root = new THREE.Group();
  const { paint, gold } = brandFinish(PLATES);
  const { x, y, z } = BILLBOARD_HALF;
  const level = () => new THREE.Quaternion();
  const boxes: HullBox[] = [
    { center: new THREE.Vector3(), half: BILLBOARD_HALF.clone(), turn: level() },
    ...[-1, 1].flatMap((side) => [
      { center: new THREE.Vector3(side * BUS.x, 0, 0), half: BUS.half.clone(), turn: level() },
      { center: new THREE.Vector3(side * (BUS.x + BUS.half.x + WING.long / 2 + 40), 0, 0), half: new THREE.Vector3(WING.long / 2, WING.wide / 2, 4), turn: level() },
    ]),
  ];
  // the panel, its corners rounded, a bevel round it
  const outline = (wide: number, high: number, round: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-wide + round, -high).lineTo(wide - round, -high).quadraticCurveTo(wide, -high, wide, -high + round).lineTo(wide, high - round).quadraticCurveTo(wide, high, wide - round, high).lineTo(-wide + round, high).quadraticCurveTo(-wide, high, -wide, high - round).lineTo(-wide, -high + round).quadraticCurveTo(-wide, -high, -wide + round, -high);
    return shape;
  };
  const panel = new THREE.ExtrudeGeometry(outline(x - 14, y - 14, 70), { depth: z * 2 - 16, bevelEnabled: true, bevelSize: 6, bevelThickness: 8, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -z + 8);
  root.add(new THREE.Mesh(boxUv(panel, ARMOR_TILE), paint(WINE)));
  // the frame: a rounded band of gold standing proud of both faces, and the chain of bulbs on it
  const rim = outline(x, y, 84);
  rim.holes.push(outline(x - 30, y - 30, 60));
  const trim: THREE.BufferGeometry[] = [boxUv(new THREE.ExtrudeGeometry(rim, { depth: z * 2, bevelEnabled: true, bevelSize: 4, bevelThickness: 6, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -z), GOLD_TILE)];
  const bulb = new THREE.SphereGeometry(5.5, 8, 6);
  const bulbs = outline(x - 15, y - 15, 70).getSpacedPoints(96).flatMap((p) => [-1, 1].map((face) => bulb.clone().translate(p.x, p.y, face * (z + 8))));
  root.add(new THREE.Mesh(mergeGeometries(bulbs), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.85, 0.6).multiplyScalar(2.2), toneMapped: false })));
  const face = new THREE.PlaneGeometry(BILLBOARD_SIGN.x, BILLBOARD_SIGN.y);
  const neon = mergeGeometries([face.clone().translate(0, 0, z + 3), rotateY(face, Math.PI).translate(0, 0, -z - 3)]);
  root.add(new THREE.Mesh(neon, new THREE.MeshBasicMaterial({ map: logoSign('cola', { aspect: BILLBOARD_SIGN.x / BILLBOARD_SIGN.y, under: 'TASTE THE WIN' }), transparent: true, toneMapped: false })));
  // the buses: dark capsules with gold bands, thruster clusters at both ends, the wing's boom and drive
  const white: THREE.BufferGeometry[] = [];
  const cells: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const at = side * BUS.x;
    white.push(tiledUv(new THREE.CapsuleGeometry(62, 116, 10, 28), 390, 240, ARMOR_TILE).translate(at, 0, 0));
    for (const h of [-46, 46]) trim.push(tiledUv(new THREE.TorusGeometry(62, 6, 8, 40), 390, 38, GOLD_TILE).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0))).translate(at, h, 0));
    for (const h of [-1, 1]) {
      trim.push(tiledUv(new THREE.BoxGeometry(60, 14, 14).toNonIndexed(), 60, 14, GOLD_TILE).translate(side * (x + 20), h * 40, 0));
      for (const face of [-1, 1]) trim.push(tiledUv(rotateX(new THREE.CylinderGeometry(9, 15, 26, 12, 1, true), (face * Math.PI) / 2), 60, 26, GOLD_TILE).translate(at, h * 88, face * 62));
    }
    const root0 = at + side * (BUS.half.x - 14);
    trim.push(tiledUv(rotateZ(new THREE.CylinderGeometry(8, 8, 70, 10), Math.PI / 2), 50, 70, GOLD_TILE).translate(root0 + side * 24, 0, 0));
    // the wing: cells on both sides, since the sign turns to its viewers and never to the sun, in a gold frame
    const middle = side * (BUS.x + BUS.half.x + WING.long / 2 + 40);
    for (const [turn, rows] of [[0, WING_FRONT], [Math.PI, WING_FRONT]] as const) {
      const sheet = new THREE.PlaneGeometry(WING.long, WING.wide);
      const uv = sheet.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (WING.long / WING.wide) * (WING_CELLS_ACROSS / WING_CELLS_ALONG), rows[0] + uv.getY(i) * (rows[1] - rows[0]));
      cells.push(rotateY(sheet.translate(0, 0, 2), turn).translate(middle, 0, 0));
    }
    for (const h of [-1, 1]) trim.push(tiledUv(new THREE.BoxGeometry(WING.long, 7, 9).toNonIndexed(), WING.long, 9, GOLD_TILE).translate(middle, (h * WING.wide) / 2, 0));
    for (let k = 0; k <= 4; k++) trim.push(tiledUv(new THREE.BoxGeometry(7, WING.wide, 9).toNonIndexed(), 9, WING.wide, GOLD_TILE).translate(middle + (k / 4 - 0.5) * WING.long, 0, 0));
  }
  const { map, orm } = solarWing();
  root.add(new THREE.Mesh(mergeGeometries(white), paint(NIGHT)), new THREE.Mesh(mergeGeometries(cells), new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, envMap: shine() })));
  root.add(new THREE.Mesh(mergeGeometries(trim.map(unindexed)), gold));
  board = { root, boxes };
  return board;
}

