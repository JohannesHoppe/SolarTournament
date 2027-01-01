import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import { portholeNightTexture, wrenNameTexture } from '../view/homespun';
import { boxUv, industrialSurface, surfaced } from '../view/surfaces';
import { bell, bellBore } from './barge';
import { lattice, macroUv, patchedPlating, PLATING_TILE } from './boneyard';
import type { HullBox } from './boxes';
import { tube } from './fittings';
import { frostOver } from './hoarfrost';
import { load, type LoadSpot } from './load';
import { bores } from './nozzle';

/**
 * The Wren (docs/campaign/STORY.md, "Good night, Ma"): a Rockborn prospector's ship of 28 m, one
 * man's, adrift for eleven years. Strung along her drive's line as every working hull is (see
 * world/barge), small and round: the cabin with its round screen at the bow, the stores' drum
 * behind it, a short girder with his samples in their baskets and the drill's arm folded along it,
 * two round tanks, the drive with its one bell. Painted by hand in cream and rust red, her name and
 * a small bird on her side, every plate of her kept up; one hole in the cabin, no bigger than a
 * nut, with the white bloom of what blew out round it. All of her lies under frost, and behind one
 * porthole a small amber lamp is lit. Built along x, the bow towards -x, solid as the boxes round
 * her parts; the cabin's inside is a scene of its own (world/wren).
 */

/** Her parts along her line (units): the cabin, the stores' drum, the girder's ends, the tanks' and the drive's middle. */
const CABIN = { x: -222, radius: 36, half: 36 } as const;
const STORES = { x: -118, radius: 30, half: 58 } as const;
const GIRDER = { from: -64, to: 116, half: 13 } as const;
const TANKS = { x: 142, radius: 34, off: 38 } as const;
const DRIVE = { x: 190, half: 24, radius: 28 } as const;
const BELL = { radius: 34, long: 74 } as const;
const PAINT = { key: 'wren-cream', seed: 9490, tint: 0xd8c49a, texts: ['WREN', 'OCCATOR 3', 'NO STEP'], even: 0.6, tone: 0.42, worn: 0.35 } as const;
const TRIM = { ...PAINT, key: 'wren-rust', seed: 9491, tint: 0xa04a30, tone: 0.3 } as const;

/** Where a visitor holds still to climb over (her frame): off the hatch on the cabin's side. */
export const WREN_HATCH = new THREE.Vector3(CABIN.x, 0, 420);

let built: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/** The ship, built once: her meshes and the boxes she collides as. */
export function wren(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const root = new THREE.Group();
  const r = new Randomizer(PAINT.seed);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const plated = (g: THREE.BufferGeometry) => boxUv(g.index ? g.toNonIndexed() : g, PLATING_TILE);
  const round = (radius: number, long: number, x: number, sides = 40) => rotateZ(new THREE.CylinderGeometry(radius, radius, long, sides, 1, true), Math.PI / 2).translate(x, 0, 0);
  const hoop = (radius: number, thick: number, x: number) => rotateY(new THREE.TorusGeometry(radius, thick, 8, 40), Math.PI / 2).translate(x, 0, 0);
  /** A turned end closing a round part: `deep` along x, towards the bow (-1) or the stern (1), left open `hole` wide in its middle (a share). */
  const dome = (radius: number, deep: number, x: number, way: 1 | -1, hole = 0) => {
    const profile = Array.from({ length: 13 }, (_, k) => {
      const a = (k / 12) * (1 - hole) * (Math.PI / 2);
      return new THREE.Vector2(radius * cos(a), deep * sin(a));
    });
    return rotateZ(new THREE.LatheGeometry(profile, 40), (-way * Math.PI) / 2).translate(x, 0, 0);
  };

  const screen = 0.36;
  const [cabinBow, storesStern] = [CABIN.x - CABIN.half, STORES.x + STORES.half];
  const cream = [
    round(CABIN.radius, CABIN.half * 2, CABIN.x), dome(CABIN.radius, 26, cabinBow, -1, screen), dome(CABIN.radius, 9, CABIN.x + CABIN.half, 1),
    round(STORES.radius, STORES.half * 2, STORES.x), dome(STORES.radius, 10, storesStern, 1), dome(STORES.radius, 8, STORES.x - STORES.half, -1),
    ...[-1, 1].map((s) => new THREE.SphereGeometry(TANKS.radius, 36, 24).translate(TANKS.x, 0, s * TANKS.off)),
  ];
  const rust = [
    ...[-34, 0, 34].map((x) => hoop(CABIN.radius + 0.4, 2, CABIN.x + x)), ...[-54, -18, 18, 54].map((x) => hoop(STORES.radius + 0.3, 1.6, STORES.x + x)),
    round(DRIVE.radius, DRIVE.half * 2, DRIVE.x, 24), dome(DRIVE.radius, 6, DRIVE.x - DRIVE.half, -1), dome(DRIVE.radius, 6, DRIVE.x + DRIVE.half, 1),
    ...[-1, 1].map((s) => rotateX(new THREE.TorusGeometry(TANKS.radius + 0.5, 2, 8, 40), Math.PI / 2).translate(TANKS.x, 0, s * TANKS.off)),
  ];
  root.add(new THREE.Mesh(macroUv(mergeGeometries(cream.map(plated)), r.range(0, 1)), patchedPlating(PAINT.key, PAINT)));
  root.add(new THREE.Mesh(macroUv(mergeGeometries(rust.map(plated)), r.range(0, 1)), patchedPlating(TRIM.key, TRIM)));

  // her steel: the girder, the hatch's collar on her side, the screen's and the portholes' rings, the
  // drill's arm folded along her, the baskets' hoops, rails, aerials, the bell
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(PAINT.seed + 2, ['WREN']), 0.6), color: 0x8a847a });
  const long = (GIRDER.to - GIRDER.from) / 2;
  const middle = (GIRDER.to + GIRDER.from) / 2;
  const bow = cabinBow - 26 * sin((1 - screen) * (Math.PI / 2));
  const wide = CABIN.radius * cos((1 - screen) * (Math.PI / 2));
  const parts: THREE.BufferGeometry[] = [
    ...lattice(new THREE.Vector3(long, GIRDER.half, GIRDER.half), 30).map((g) => g.translate(middle, 0, 0)),
    hoop(wide + 0.6, 1.8, bow),
    rotateX(new THREE.CylinderGeometry(19, 20, 12, 32, 1, true), Math.PI / 2).translate(CABIN.x, 0, CABIN.radius + 3), new THREE.TorusGeometry(19, 1.6, 8, 36).translate(CABIN.x, 0, CABIN.radius + 9), rotateX(new THREE.CylinderGeometry(17.5, 17.5, 2, 32), Math.PI / 2).translate(CABIN.x, 0, CABIN.radius + 5),
    // the drill's arm: shoulder, two booms, the bit
    new THREE.SphereGeometry(6, 16, 12).translate(GIRDER.from + 14, -22, 0), tube(v(GIRDER.from + 14, -22, 0), v(GIRDER.to - 10, -30, 0), 3.4, 12), new THREE.SphereGeometry(5, 16, 12).translate(GIRDER.to - 10, -30, 0), tube(v(GIRDER.to - 10, -30, 0), v(GIRDER.from + 40, -42, 0), 2.6, 12), rotateZ(new THREE.ConeGeometry(4.6, 22, 12), Math.PI / 2).translate(GIRDER.from + 28, -42.5, 0),
    tube(v(CABIN.x + 14, CABIN.radius, 0), v(CABIN.x + 22, CABIN.radius + 44, 0), 0.5, 6), tube(v(CABIN.x + 24, CABIN.radius, 6), v(CABIN.x + 30, CABIN.radius + 28, 8), 0.4, 6),
    ...[-1, 1].map((s) => tube(v(STORES.x - 46, STORES.radius + 4, s * 9), v(STORES.x + 46, STORES.radius + 4, s * 9), 0.7, 6)), ...[-1, 1].flatMap((s) => [-46, 0, 46].map((x) => tube(v(STORES.x + x, STORES.radius - 2, s * 8.5), v(STORES.x + x, STORES.radius + 4, s * 9), 0.6, 6))),
    ...[-1, 1].map((s) => tube(v(TANKS.x, 0, s * 8), v(TANKS.x + 34, 0, s * 20), 4, 12)),
    bell(BELL.radius, BELL.long).translate(DRIVE.x + DRIVE.half + 4, 0, 0),
  ];
  // his samples: four baskets of hoops round the girder, each full of ore
  const spots: LoadSpot[] = [];
  for (const x of [-20, 62]) {
    for (const s of [-1, 1]) {
      const z = s * 37;
      for (const dx of [-28, 0, 28]) parts.push(rotateY(new THREE.TorusGeometry(20, 0.9, 6, 24), Math.PI / 2).translate(x + dx, 0, z));
      for (let k = 0; k < 10; k++) parts.push(tube(v(x - 28, 20 * sin((k / 10) * Math.PI * 2), z + 20 * cos((k / 10) * Math.PI * 2)), v(x + 28, 20 * sin((k / 10) * Math.PI * 2), z + 20 * cos((k / 10) * Math.PI * 2)), 0.6, 6));
      for (const dx of [-17, 0, 17]) spots.push({ at: v(x + dx, r.range(-4, 2), z + r.range(-3, 3)), half: v(11, 13, 13) });
    }
  }
  root.add(...load('ore', spots, r));
  // two radiators standing off the girder's end, up and down, ribbed
  for (const s of [-1, 1]) {
    parts.push(new THREE.BoxGeometry(64, 74, 1.4).translate(82, s * 58, 0));
    for (let k = -3; k <= 3; k++) parts.push(new THREE.BoxGeometry(1.4, 74, 3).translate(82 + k * 10, s * 58, 0));
  }
  // portholes along the stores and one on the cabin beside the hatch
  const ports: [number, number, number, boolean][] = [[STORES.x - 34, STORES.radius, 1, false], [STORES.x, STORES.radius, 1, false], [STORES.x + 34, STORES.radius, 1, false], [CABIN.x - 27, CABIN.radius, 1, true]];
  const dark: THREE.BufferGeometry[] = [];
  for (const [x, out, side, lamp] of ports) {
    const at = (g: THREE.BufferGeometry, off: number) => rotateX(g, -0.42).translate(x, sin(0.42) * (out + off), side * cos(0.42) * (out + off));
    parts.push(at(new THREE.TorusGeometry(6, 1.3, 8, 28), 0.4));
    const pane = at(new THREE.CircleGeometry(5.6, 28), 0.9);
    // the lamp itself, small behind the frosted pane it tints
    const amber = (bright: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.5, 0.14).multiplyScalar(bright), toneMapped: false });
    if (lamp) root.add(new THREE.Mesh(pane, amber(0.22)), new THREE.Mesh(at(new THREE.CircleGeometry(1.1, 18), 1.1), amber(1.5)));
    else dark.push(pane);
  }
  root.add(new THREE.Mesh(mergeGeometries(dark), new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.2, metalness: 0 })));
  root.add(new THREE.Mesh(mergeGeometries(parts.map((g) => boxUv(g.index ? g.toNonIndexed() : g, 60))), steel));
  root.add(bores([bellBore(BELL.radius, BELL.long, 0.1, PAINT.seed).translate(DRIVE.x + DRIVE.half + 4, 0, 0)], 'cold'));

  // the screen, blind with frost
  root.add(new THREE.Mesh(rotateY(new THREE.CircleGeometry(wide, 40), -Math.PI / 2).translate(bow - 0.4, 0, 0), new THREE.MeshStandardMaterial({ map: portholeNightTexture(), roughness: 0.35, metalness: 0 })));
  frostOver(root, 0.04);

  // her name on her side, laid on the stores' drum; the hole and its bloom on the cabin's far flank
  const onDrum = (radius: number, high: number, from: number, x: number, across: number) => {
    const sheet = new THREE.PlaneGeometry(across, high, 1, 14);
    const at = sheet.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const a = from + at.getY(i) / radius;
      at.setXYZ(i, at.getX(i) + x, sin(a) * (radius + 0.5), cos(a) * (radius + 0.5));
    }
    sheet.computeVertexNormals();
    return sheet;
  };
  root.add(new THREE.Mesh(onDrum(STORES.radius + 0.4, 28, -0.45, STORES.x, 96), new THREE.MeshStandardMaterial({ map: wrenNameTexture(), transparent: true, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 })));

  const boxes: HullBox[] = [
    [CABIN.x - 12, 0, 0, CABIN.half + 16, CABIN.radius, CABIN.radius],
    [STORES.x, 0, 0, STORES.half + 8, STORES.radius, STORES.radius],
    [middle, 0, 0, long, 30, 57],
    [82, 0, 0, 33, 95, 3],
    [TANKS.x, 0, 0, TANKS.radius, TANKS.radius, TANKS.off + TANKS.radius],
    [DRIVE.x + 40, 0, 0, DRIVE.half + 40, BELL.radius, BELL.radius],
  ].map(([x, y, z, a, b, c]) => ({ center: v(x, y, z), half: v(a, b, c), turn: new THREE.Quaternion() }));
  built = { root, boxes };
  return built;
}
