import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import { laid, tube } from './fittings';
import { coat, enamel, PANEL_TILE, stainless } from './clinic';
import { cableCoils, cans, Clutter, crate, crateStack, extinguisher, fileStack, firstAid, jerrycan, looseSheets, mop, mugs, toolbox, tools } from './clutter';
import { puddles } from './puddles';
import { hazardSurface, surfaced } from '../view/surfaces';

/**
 * What the Host deck is run with and what running it leaves behind (see world/couches): a ward
 * of ten bodies kept alive by machines is plumbing before it is anything else. Ribs of the ship's
 * frame stand out of the enamel between the couches; along the wall over their heads runs the
 * rail of the mains, oxygen, suction, feed and coolant, each couch's outlets in it, over it an
 * air duct with its grilles; at the deck in front of each row a gutter under a grating takes what
 * drips. A pump box stands under each couch's foot, its hoses to the gutter, and since nobody has
 * changed a seal in years its coolant stands in puddles on the resin. The crew's shift lies where
 * it was put down: used feed bags in and beside the bin, the crates the next ones came in, tools
 * at an opened hatch, a mop before the worst of it.
 */

/** The deck as couches builds it, as far as what stands here has to know: its half extents, the couches' middles along x, how far a couch reaches from its wall, the Host's own couch. */
export interface Deck {
  half: THREE.Vector3;
  along: readonly number[];
  reach: number;
  own: number;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A quarter turn about y, a bag's flat side to the bed it hangs on. */
const QUARTER = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);

/** The mains on the rail over the heads: how high (units), how thick, their color. */
const MAINS = [
  { y: 37.5, radius: 0.55, color: 0xdfe3e6 },
  { y: 36, radius: 0.55, color: 0xd9a53a },
  { y: 34.4, radius: 0.7, color: 0x8a5a3a },
  { y: 32.6, radius: 0.9, color: 0x2f7f86 },
] as const;

export function ward(root: THREE.Group, { half, along, reach, own }: Deck, seed: number) {
  const r = new Randomizer(seed);
  const steel = stainless(seed);
  const metal: THREE.BufferGeometry[] = [];
  const ribs: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const top = half.y * 2;
  const edge = half.z - reach - 5;
  const drains: THREE.BufferGeometry[] = [];
  const coolant: { x: number; z: number; radius: number }[] = [];
  const pipes = MAINS.map((): THREE.BufferGeometry[] => []);
  for (const side of [-1, 1]) {
    const wall = side * half.z;
    // the ship's frames between the couches, lightened by holes, a foot bolted to the deck
    const spans = [-half.x + 6, ...along.slice(1).map((x, i) => (x + along[i]) / 2), half.x - 6];
    for (const x of spans) {
      ribs.push(box(5, top, 5, x, half.y, wall - side * 2.5), box(9, 1.6, 8, x, 0.8, wall - side * 4), box(5, 5, 16, x, top - 2.5, wall - side * 8));
      ribs.push(rotateX(new THREE.BoxGeometry(5, 14, 4), side * 0.8).translate(x, top - 9, wall - side * 8).toNonIndexed());
      for (const y of [12, 28, 44]) dark.push(rotateX(new THREE.CircleGeometry(1.3, 14), side > 0 ? Math.PI : 0).translate(x, y, wall - side * 5.03).toNonIndexed());
    }
    // the rail of the mains with its clamps, and a panel of outlets with their valves at every head
    MAINS.forEach(({ y, radius }, k) => pipes[k].push(rotateZ(new THREE.CylinderGeometry(radius, radius, half.x * 2, 8), Math.PI / 2).translate(0, y, wall - side * 1.6).toNonIndexed()));
    for (let x = -half.x + 14; x < half.x; x += 20) metal.push(box(1, 8, 2.6, x, 35, wall - side * 1.3));
    along.forEach((x, couch) => {
      ribs.push(box(17, 7, 2.4, x - 1, 28.6, wall - side * 1.2));
      MAINS.forEach((_, k) => {
        const at = x - 7 + k * 4;
        pipes[k].push(tube(v(at, 32, wall - side * 1.4), v(at, 30, wall - side * 2.6), 0.4, 6));
        metal.push(rotateX(new THREE.CylinderGeometry(0.9, 0.9, 0.8, 10), Math.PI / 2).translate(at, 28.6, wall - side * 2.8).toNonIndexed(), box(2.4, 0.4, 0.4, at, 28.6, wall - side * 3.4));
      });
      // the pump box at the couch's foot, louvred, its hoses to the gutter
      const foot = wall - side * (reach + 1);
      const px = x + (couch % 2 ? 5 : -5);
      ribs.push(box(8, 7, 5, px, 3.5, foot + side * 1.5));
      for (let k = 0; k < 4; k++) dark.push(box(6, 0.35, 0.1, px, 2.2 + k * 1.1, foot - side * 1.05));
      for (const off of [-2, 0.5]) pipes[3].push(tube(v(px + off, 1.4, foot - side * 1), v(px + off + 1, 0.5, foot - side * 3.4), 0.5, 6), tube(v(px + off + 1, 0.5, foot - side * 3.4), v(px + off + 0.4, 0.2, side * edge), 0.5, 6));
      if (r.nextFloat() < 0.7 || (side > 0 && couch === own)) coolant.push({ x: px + r.range(-6, 6), z: side * (edge - r.range(3, 7)), radius: r.range(5, 11) });
      // the pedestal's sides: a louvred service panel in its frame, screwed on, a kick strip of steel at the deck, a handle; its back end's vents
      const middle = wall - side * (reach - 6) / 2 - side * 6;
      for (const s of [-1, 1]) {
        const face = x + s * 6;
        ribs.push(box(0.5, 7.4, 15, face + s * 0.25, 6.2, middle + 5), box(0.5, 7.4, 9, face + s * 0.25, 6.2, middle - 8.5));
        for (let q = 0; q < 6; q++) dark.push(box(0.1, 0.4, 7, face + s * 0.54, 4 + q * 0.95, middle - 8.5));
        for (const dz of [-1.7, 11.7]) for (const dy of [3.2, 9.2]) metal.push(rotateZ(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 8), Math.PI / 2).translate(face + s * 0.6, dy, middle + dz).toNonIndexed());
        metal.push(box(0.3, 1.6, 30, face + s * 0.15, 0.8, middle), box(0.5, 0.5, 5, face + s * 1.2, 8.4, middle + 5), box(1, 0.5, 0.5, face + s * 0.8, 8.4, middle + 2.7), box(1, 0.5, 0.5, face + s * 0.8, 8.4, middle + 7.3));
        // the rail along the frame the bed is pushed by, and a bag hung on it, half full
        metal.push(box(0.5, 0.5, 26, x + s * 10.6, 11.4, middle));
        for (const dz of [-12, 0, 12]) metal.push(box(1.2, 0.5, 0.5, x + s * 10, 11.4, middle + dz));
      }
      drains.push(new THREE.CapsuleGeometry(1.7, 3.4, 4, 10).scale(1, 1, 0.4).translate(0, 0, 0).applyMatrix4(QUARTER).translate(x + (couch % 2 ? 11 : -11), 7.6, middle + 4).toNonIndexed());
      pipes[0].push(tube(v(x + (couch % 2 ? 11 : -11), 10.4, middle + 4), v(x + (couch % 2 ? 9.5 : -9.5), 14, middle + 1), 0.16, 5));
      // the back of the monitor over the head: slots, a sticker's plate, the plug and its cable to the wall
      const back = wall - side * 8.35;
      for (let q = 0; q < 5; q++) dark.push(box(6, 0.3, 0.12, x + 8, 41 + q * 0.75, back + side * 0.12 + side * 0.36 * (43 - 41 - q * 0.75) * -1));
      metal.push(box(2, 1.4, 1, x + 12.4, 42.6, back + side * 0.4));
      dark.push(tube(v(x + 12.4, 42.6, back + side * 0.8), v(x + 14, 37, wall - side * 3), 0.25, 5), tube(v(x + 14, 37, wall - side * 3), v(x + 13, 31, wall - side * 1), 0.25, 5));
      // a hatch in the wall beside each head, low down
      ribs.push(box(12, 11, 0.7, x + 17, 13, wall - side * 0.35));
      for (const [dx, dy] of [[-5, -4.5], [5, -4.5], [-5, 4.5], [5, 4.5]] as const) metal.push(rotateX(new THREE.CylinderGeometry(0.4, 0.4, 0.4, 8), Math.PI / 2).translate(x + 17 + dx, 13 + dy, wall - side * 0.8).toNonIndexed());
    });
    // the gutter: a dark channel in the deck under a grating
    dark.push(box(half.x * 2 - 24, 0.06, 4, 0, 0.03, side * edge));
    for (let x = -half.x + 13; x < half.x - 12; x += 1.5) metal.push(box(0.35, 0.16, 4, x, 0.12, side * edge));
    for (const off of [-2.1, 2.1]) metal.push(box(half.x * 2 - 24, 0.3, 0.4, 0, 0.15, side * (edge + off)));
    // the air duct along the ceiling over the aisle's edge, riveted in lengths, its grilles looking down
    const duct = side * (half.z - 33);
    ribs.push(box(half.x * 2, 5, 8, 0, top - 2.7, duct));
    for (let x = -half.x + 20; x < half.x; x += 40) {
      metal.push(box(1.2, 5.6, 8.6, x, top - 2.7, duct));
      for (let k = 0; k < 6; k++) dark.push(box(10, 0.1, 0.5, x + 20, top - 5.25, duct - 2.6 + k * 1.05));
    }
  }
  root.add(laid(ribs, enamel(seed + 7, 0xb9bec2), PANEL_TILE), laid(metal, steel, 10));
  pipes.forEach((parts, k) => root.add(laid(parts, coat(seed + 8, MAINS[k].color), 12)));
  root.add(laid(dark, new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.9, metalness: 0 }), 10));
  // the lane for the trolleys marked on the deck, worn
  const lane = [-1, 1].map((side) => box(half.x * 2 - 60, 0.04, 1.6, 0, 0.03, side * (edge - 12)));
  root.add(laid(lane, new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1) }), 12));

  const clutter = new Clutter();
  // the bin of used feed bags, full, more of them beside it; the crates the next came in
  const bags: THREE.BufferGeometry[] = [];
  const bin = v(92, 0, -38);
  clutter.add(steel, [new THREE.CylinderGeometry(5.4, 4.6, 14, 18, 1, true).translate(bin.x, 7, bin.z), new THREE.TorusGeometry(5.4, 0.3, 6, 18).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1)).translate(bin.x, 14, bin.z)], 8);
  for (let k = 0; k < 17; k++) {
    const a = r.range(0, Math.PI * 2);
    const heaped = k < 9;
    const d = heaped ? r.range(0, 3.6) : r.range(7, 15);
    bags.push(rotateY(rotateX(new THREE.CapsuleGeometry(1.5, 3.6, 4, 8).scale(1, 1, 0.3), Math.PI / 2 + (heaped ? r.range(-0.7, 0.7) : 0)), a * 3).translate(bin.x + cos(a) * d, heaped ? r.range(13, 16.5) : 0.5, bin.z + sin(a) * d));
  }
  clutter.add(new THREE.MeshPhysicalMaterial({ color: 0xb9a878, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.15 }), bags, 6);
  crateStack(clutter, v(134, 0, -34), -Math.PI / 2, 2, 3, seed + 20);
  crate(clutter, v(120, 0, -14), 0.5, 12, 8, 10, 'grey', ['FEED 40', 'KEEP COLD']);
  // a hatch opened across the aisle and left, the tools before it
  toolbox(clutter, v(-42, 0, 28), 0.4);
  tools(clutter, v(-30, 0, 25), 7, 7, seed + 21);
  cableCoils(clutter, v(-50, 0, 24), 3);
  jerrycan(clutter, v(28, 0, 29), 0.5);
  mop(clutter, v(14, 0, 24), 0.8);
  fileStack(clutter, v(-138, 19.2, 6), 0.2, 4, seed + 22);
  looseSheets(clutter, v(-110, 0, -12), 12, 5, seed + 23);
  mugs(clutter, [[-150, 19.2, 26], [-149, 19.2, -28], [-24, 18.8, -11]]);
  cans(clutter, [[-151, 19.2, 30, false], [-104, 0, 18, true]]);
  extinguisher(clutter, v(half.x - 2.6, 8, -30), -Math.PI / 2);
  firstAid(clutter, v(half.x - 1.4, 22, 34), -Math.PI / 2);
  // the trolley by couch 14: dishes of used swabs, vials, a roll of tape, gloves dropped over its edge
  const [tx, ty, tz] = [-30, 18.75, -16];
  clutter.add(steel, [new THREE.CylinderGeometry(2.6, 2, 1.1, 18, 1, true).translate(tx + 1, ty + 0.55, tz + 4), new THREE.CylinderGeometry(2, 2, 0.1, 18).translate(tx + 1, ty + 0.1, tz + 4)], 6);
  clutter.add(new THREE.MeshStandardMaterial({ color: 0xb8b2a4, roughness: 0.95 }), Array.from({ length: 7 }, (_, k) => new THREE.IcosahedronGeometry(0.55, 1).translate(tx + 1 + r.range(-1.2, 1.2), ty + 0.5, tz + 4 + r.range(-1.2, 1.2) + k * 0.01)), 3);
  clutter.add(new THREE.MeshPhysicalMaterial({ color: 0x8a4a22, roughness: 0.12, metalness: 0, clearcoat: 1 }), [0, 1, 2, 3].map((k) => new THREE.CylinderGeometry(0.45, 0.45, 1.7, 10).translate(tx + 6 + k * 1.2, ty + 0.85, tz + 5 - (k % 2) * 0.7)), 3);
  clutter.add(new THREE.MeshStandardMaterial({ color: 0x3d6f9a, roughness: 0.6 }), [0, 1].map((k) => rotateY(rotateX(new THREE.CapsuleGeometry(1.1, 2.6, 3, 8).scale(1, 1, 0.25), Math.PI / 2 - 0.2), k * 0.8).translate(tx - 9 + k * 2.4, ty + 0.35, tz + 5)), 3);
  // its cases of supplies, on it and on the shelf under it, and a carton cut open
  crate(clutter, v(-23, 18.75, -19), 0.1, 6, 3, 4.5, 'white', ['SEDATIVE', '20 × 5']);
  crate(clutter, v(-36, 6.6, -16), -0.15, 7, 3.6, 5, 'grey', ['LINK GEL', 'LOT 88-1']);
  crate(clutter, v(-26, 6.6, -14), 0.3, 6, 3, 5, 'rust', ['SHARPS']);
  clutter.add(new THREE.MeshPhysicalMaterial({ color: 0xb48a2e, roughness: 0.25, metalness: 0, clearcoat: 1 }), drains, 6);
  clutter.build(root);

  root.add(puddles(coolant, 'coolant', () => 0, 0.05));
  root.add(puddles([{ x: 18, z: 6, radius: 15 }, { x: -66, z: 2, radius: 12 }, { x: 74, z: 20, radius: 9 }], 'water', () => 0, 0.05));
}
