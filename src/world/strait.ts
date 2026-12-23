import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateY, setFromEuler } from '../detthree';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { block, groundMaterial, lattice, macroUv, noUv, patchedPlating, PLATING_TILE, withCollider, wrapped } from './boneyard';
import { deadTug } from './barge';
import { tube } from './fittings';
import { moonBeyond } from './horizon';
import { Noise } from './noise';
import { throatGround, throatSea } from './throat';
import { boxUv, industrialSurface, LOGO_LIGHT, logoSign, surfaced } from '../view/surfaces';
import { litWindows, type Pane } from '../view/windows';

/**
 * How the Throat's landmarks look (where they stand in world/throat, LANDMARKS), each built in its
 * box of the yards' set, x across the strait, y up, z along it, the box's middle at the origin:
 * the drilling rig on its stilts in the methane, the sponsor's sign on its pylon, an arch of rock,
 * the beacon tower on the Mesa's tip, the ice tug's wreck beached on the bank; and Titan's land
 * beyond the race world's ground out to the horizon, its basins opening into the sea.
 */

/** 1 m in units. */
const M = 20;

/** The gas company's rig in its yard's patched plating and stencils, and the steel of its derrick. */
const RIG_PAINT = { key: 'kraken-rig', seed: 9201, tint: 0x9a8a6a, texts: ['KRAKEN GAS', 'RIG 9', 'NO SPARKS', 'METHANE', 'KEEP CLEAR'] };
const STEEL_SEED = 9202;

/** Lamps of the landmarks: work lights in sodium orange, red beacons, the sign's neon red. */
const lamp = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.62, 0.15).multiplyScalar(3), toneMapped: false });
const beacon = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(4), toneMapped: false });
const steel = () => new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(STEEL_SEED), 2), color: 0x7b776e });

/** A point in meters, in a landmark's box. */
const m = (x: number, y: number, z: number) => new THREE.Vector3(x * M, y * M, z * M);
/** A box in meters: its size, then its middle. */
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => block(w * M, h * M, d * M, x * M, y * M, z * M);
/** A pipe or a strut in meters. */
const pipe = (a: THREE.Vector3, b: THREE.Vector3, radius: number, sides = 6) => tube(a, b, radius * M, sides);
/** An upright drum in meters on its foot at (x, y, z), its plates laid round it. */
const drum = (radius: number, high: number, x: number, y: number, z: number, top = radius) => wrapped(new THREE.CylinderGeometry(top * M, radius * M, high * M, 20), radius * M, high * M).translate(x * M, (y + high / 2) * M, z * M);

/** A girder of four rails of tube from `foot` to `head`, `wide` meters across half of it at its foot and `narrow` at its head, braced across and with a diagonal on every face in each of its bays; its rails `thick` meters in radius. Each bay by itself, so they can be painted in turn. */
function girder(foot: THREE.Vector3, head: THREE.Vector3, wide: number, narrow: number, bays: number, thick: number): THREE.BufferGeometry[][] {
  const along = head.clone().sub(foot).normalize();
  const side = Math.abs(along.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(along).normalize();
  const other = along.clone().cross(side);
  const corner = (k: number, share: number) => {
    const half = (wide + (narrow - wide) * share) * M;
    return foot.clone().lerp(head, share).addScaledVector(side, k % 4 < 2 ? half : -half).addScaledVector(other, k % 4 === 1 || k % 4 === 2 ? half : -half);
  };
  return Array.from({ length: bays }, (_, bay) => {
    const [from, to] = [bay / bays, (bay + 1) / bays];
    return [0, 1, 2, 3].flatMap((k) => [
      pipe(corner(k, from), corner(k, to), thick),
      pipe(corner(k, to), corner(k + 1, to), thick * 0.6, 5),
      pipe(corner(k + (bay % 2), from), corner(k + 1 - (bay % 2), to), thick * 0.6, 5),
    ]);
  });
}

/** A railing along the corners given (meters), closed: posts every 3 m and two rails, 1.2 m high. */
function railing(corners: readonly THREE.Vector3[]): THREE.BufferGeometry[] {
  return corners.flatMap((a, k) => {
    const b = corners[(k + 1) % corners.length];
    const posts = Math.max(1, Math.round(a.distanceTo(b) / (3 * M)));
    const up = (point: THREE.Vector3, high: number) => point.clone().add(m(0, high, 0));
    return [
      ...[0.6, 1.2].map((high) => pipe(up(a, high), up(b, high), 0.06, 4)),
      ...Array.from({ length: posts }, (_, i) => a.clone().lerp(b, i / posts)).map((post) => pipe(post, up(post, 1.2), 0.06, 4)),
    ];
  });
}
/** The corners of a level ring of `count` round (x, y, z), `radius` meters out. */
const round = (count: number, radius: number, x: number, y: number, z: number) => Array.from({ length: count }, (_, k) => m(x + cos(((k + 0.5) / count) * Math.PI * 2) * radius, y, z + sin(((k + 0.5) / count) * Math.PI * 2) * radius));

const inPlating = (parts: THREE.BufferGeometry[], shift: number) => new THREE.Mesh(macroUv(boxUv(mergeGeometries(parts.map(noUv)), PLATING_TILE), shift), patchedPlating(RIG_PAINT.key, RIG_PAINT));
const inRoundPlating = (parts: THREE.BufferGeometry[], shift: number) => new THREE.Mesh(macroUv(mergeGeometries(parts), shift), patchedPlating(RIG_PAINT.key, RIG_PAINT));
const inSteel = (parts: THREE.BufferGeometry[], color?: number) => {
  const material = steel();
  if (color !== undefined) material.color.set(color);
  return new THREE.Mesh(boxUv(mergeGeometries(parts.map(noUv)), 400), material);
};

/** The rig's levels (m over its box's middle): the methane's surface, the underside of its deck, the deck, the drill floor. */
const WATER = -65;
const KEEL = -6;
const DECK = 3;
const DRILL_FLOOR = 11;
/** Where the derrick stands on the deck, and where the flare burns at its boom's end (m). */
const DERRICK = [16, 2] as const;
const FLARE_FOOT = m(44, DECK, -28);
const FLARE = m(56, 54, -45);

/** The gas flare: a soft tongue of fire leaning with the wind, white-hot in its heart, fading at its tip and its edges into nothing. */
function flareFlame(): THREE.Mesh {
  const tongue = (wide: number, high: number, hot: THREE.Color) => {
    const profile = Array.from({ length: 13 }, (_, k) => new THREE.Vector2(sin(Math.sqrt(k / 12) * Math.PI) * wide * M + 0.01, (k / 12) * high * M));
    const flame = new THREE.LatheGeometry(profile, 12).toNonIndexed();
    const position = flame.attributes.position;
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const share = position.getY(i) / (high * M);
      hot.clone().multiplyScalar((1 - share) * (1 - share)).toArray(colors, i * 3);
      position.setX(i, position.getX(i) + share * share * 5 * M);
    }
    flame.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return flame;
  };
  const layers = [tongue(2.6, 17, new THREE.Color(0.8, 0.25, 0.04)), tongue(1.8, 12, new THREE.Color(1.4, 0.6, 0.12)), tongue(1, 7, new THREE.Color(2, 1.4, 0.6))];
  return new THREE.Mesh(mergeGeometries(layers).translate(FLARE.x, FLARE.y, FLARE.z), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
}

/** The rows of windows of the crew's quarters, four storeys of them, some rooms dark. */
function quartersPanes(): Pane[] {
  const panes: Pane[] = [];
  for (let storey = 0; storey < 4; storey++) {
    const y = DECK + 2.6 + storey * 4.2;
    for (let k = 0; k < 6; k++) panes.push({ at: m(-42 + k * 3.6, y, 36.06), half: [0.9 * M, 0.7 * M], facing: new THREE.Vector3(0, 0, 1), lit: (k * 5 + storey * 3) % 7 < 4, cold: (k + storey) % 5 === 0 });
    for (let k = 0; k < 5; k++) panes.push({ at: m(-46.06, y, 16 + k * 4), half: [0.9 * M, 0.7 * M], facing: new THREE.Vector3(-1, 0, 0), lit: (k * 3 + storey * 5) % 7 < 4, cold: (k + storey) % 5 === 1 });
  }
  return panes;
}

/**
 * The Rockborn's drilling rig: four plated legs braced crosswise in the methane, the drill string's
 * pipes between them, a deck on girders open to the sides, on it the tapering derrick over its
 * drill floor, the crew's quarters in four storeys under a landing deck, two cranes, gas tanks, a
 * rack of drill pipes, containers; a flare burning at the end of a boom out over the sea, strings
 * of lamps up the derrick and round the deck.
 */
export function drillingRig(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const bottom = -half.y / M;
  const metal: THREE.BufferGeometry[] = [];
  const plates: THREE.BufferGeometry[] = [];
  const drums: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  const light = (at: THREE.Vector3, size = 0.7) => lights.push(new THREE.BoxGeometry(size * M, size * M, size * M).translate(at.x, at.y, at.z).toNonIndexed());
  // the legs with a collar where the sea works on them, braced crosswise on every side
  const legs = [m(-42, 0, -32), m(42, 0, -32), m(42, 0, 32), m(-42, 0, 32)];
  const at = (k: number, y: number) => legs[k % 4].clone().setY(y * M);
  legs.forEach((leg, k) => {
    const [x, z] = [leg.x / M, leg.z / M];
    drums.push(drum(3.4, KEEL - bottom, x, bottom, z), drum(4.4, 7, x, WATER - 2, z), drum(4.2, 3, x, KEEL - 3, z, 5.4));
    metal.push(pipe(at(k, WATER + 8), at(k + 1, WATER + 8), 1.1, 8), pipe(at(k, KEEL - 8), at(k + 1, KEEL - 8), 1.1, 8));
    metal.push(pipe(at(k, WATER + 8), at(k + 1, KEEL - 8), 0.9, 8), pipe(at(k + 1, WATER + 8), at(k, KEEL - 8), 0.9, 8));
  });
  // the deck: two plates with girders open between them, beams under it
  plates.push(box(104, 1.4, 84, 0, DECK - 0.7, 0), box(98, 1, 78, 0, KEEL + 0.5, 0));
  for (const z of [-38, -13, 13, 38]) metal.push(...lattice(new THREE.Vector3(49 * M, 3.4 * M, 0.9 * M), 9 * M).map((part) => part.translate(0, (KEEL + 4.4) * M, z * M)));
  for (const x of [-48, -16, 16, 48]) metal.push(...lattice(new THREE.Vector3(0.9 * M, 3.4 * M, 38 * M), 9 * M).map((part) => part.translate(x * M, (KEEL + 4.4) * M, 0)));
  // machinery hung in the open deck
  for (const [x, z] of [[-30, 25], [2, 28], [30, 24], [-28, -26], [6, -27], [33, -25]]) drums.push(drum(3, 6.4, x, KEEL + 1, z));
  metal.push(...railing([m(-52, DECK, -42), m(52, DECK, -42), m(52, DECK, 42), m(-52, DECK, 42)]));
  // the derrick over its drill floor, the drill string's pipes down into the sea
  const [dx, dz] = DERRICK;
  plates.push(box(24, 1.2, 24, dx, DRILL_FLOOR - 0.6, dz), box(9, 5, 7, dx + 6, DRILL_FLOOR + 2.5, dz + 13));
  for (const x of [-10, 10]) for (const z of [-10, 10]) plates.push(box(2.4, DRILL_FLOOR - DECK - 1.2, 2.4, dx + x, (DRILL_FLOOR + DECK - 1.2) / 2, dz + z));
  metal.push(...railing([m(dx - 12, DRILL_FLOOR, dz - 12), m(dx + 12, DRILL_FLOOR, dz - 12), m(dx + 12, DRILL_FLOOR, dz + 12), m(dx - 12, DRILL_FLOOR, dz + 12)]));
  metal.push(...girder(m(dx, DRILL_FLOOR, dz), m(dx, 74, dz), 8.5, 2.4, 9, 0.45).flat());
  plates.push(box(7, 1, 7, dx, 74.5, dz), box(3, 4, 3, dx, 52, dz), box(1.6, 5, 1.6, dx, 77, dz));
  for (const x of [-0.8, 0.8]) metal.push(pipe(m(dx + x, 54, dz), m(dx + x, 74, dz), 0.1, 4));
  metal.push(pipe(m(dx, DRILL_FLOOR, dz), m(dx, 50, dz), 0.3));
  for (const [x, z] of [[0, 0], [-3, -3], [3, -3], [-3, 3], [3, 3]]) metal.push(pipe(m(dx + x, bottom, dz + z), m(dx + x, DRILL_FLOOR - 1, dz + z), 0.7, 8));
  // the monkey board halfway up, stands of drill pipe leaning at it
  metal.push(box(13, 0.4, 5, dx, 40, dz - 6));
  for (let k = 0; k < 9; k++) metal.push(pipe(m(dx - 4 + k, DRILL_FLOOR, dz - 7), m(dx - 3.2 + k * 0.8, 42, dz - 5.6), 0.25, 5));
  // the crew's quarters, the bridge on top, the landing deck cantilevered over the corner
  plates.push(box(24, 17, 22, -34, DECK + 8.5, 25), box(12, 4, 12, -26, DECK + 19, 21), box(1.2, 17.4, 5, -21.6, DECK + 8.7, 20));
  for (let storey = 1; storey < 4; storey++) metal.push(box(24.8, 0.35, 22.8, -34, DECK + storey * 4.2 + 0.3, 25));
  const pad = [-42, DECK + 22, 32] as const;
  plates.push(noUv(new THREE.CylinderGeometry(13 * M, 12.4 * M, 1.2 * M, 8).toNonIndexed()).translate(pad[0] * M, pad[1] * M, pad[2] * M));
  const [rim, under] = [round(8, 11.5, ...pad), round(8, 6, pad[0], DECK + 17, pad[2])];
  rim.forEach((edge, k) => metal.push(pipe(under[k].clamp(m(-45, -99, 15), m(-23, 99, 35)), edge, 0.35)));
  round(16, 12.4, pad[0], pad[1] + 0.8, pad[2]).forEach((edge) => light(edge, 0.4));
  // two cranes: a pedestal, a cab, a boom with its stay and its hook
  const cranes = [[-40, -30, -57, 40, -40], [40, 30, 20, 38, 46]] as const;
  for (const [x, z, tx, ty, tz] of cranes) {
    const [foot, tip] = [m(x, DECK + 14, z), m(tx, ty, tz)];
    drums.push(drum(1.8, 12, x, DECK, z));
    plates.push(box(6, 5, 5, x, DECK + 14.5, z));
    metal.push(...girder(foot, tip, 1.3, 0.6, 10, 0.18).flat(), pipe(m(x, DECK + 17, z), m(x, DECK + 26, z), 0.35), pipe(m(x, DECK + 26, z), tip, 0.1, 4), pipe(tip, m(tx, ty - 22, tz), 0.1, 4));
    plates.push(box(1.2, 2, 1.2, tx, ty - 23, tz));
    light(tip, 0.6);
  }
  // gas tanks, the pipes between them, a rack of drill pipe, containers
  for (let k = 0; k < 4; k++) {
    const x = -22 + k * 10;
    drums.push(drum(4, 13, x, DECK, -30), drum(4, 1.6, x, DECK + 13, -30, 1.4));
    metal.push(pipe(m(x, DECK + 14, -30), m(x, DECK + 17, -30), 0.35), pipe(m(x, DECK, -24.5), m(x, DECK + 17, -24.5), 0.35), pipe(m(x, DECK + 17, -30), m(x, DECK + 17, -24.5), 0.35));
  }
  for (const y of [15.6, 17]) metal.push(pipe(m(-24, DECK + y, -24.5), m(36, DECK + y, -24.5), 0.45));
  for (let row = 0; row < 4; row++) for (let k = 0; k < 10 - row; k++) metal.push(pipe(m(32 + k * 1.1 + row * 0.55, DECK + 0.6 + row * 0.95, -14), m(32 + k * 1.1 + row * 0.55, DECK + 0.6 + row * 0.95, 14), 0.5));
  group.add(inPlating(plates, 0.6), inRoundPlating(drums, 0.2), inSteel(metal));
  const crates = [[-6, 36, 0], [-6, 32.8, 0], [-6, 36, 2.8], [8, 35, 0], [8, 35, 2.8], [-34, -12, 0], [-34, -8.6, 0]] as const;
  const paints = [0x8a3a22, 0x3f5f6e, 0x9a7a2c];
  paints.forEach((paint, tone) => group.add(inSteel(crates.filter((_, k) => k % 3 === tone).map(([x, z, y]) => box(12, 2.7, 3, x, DECK + 1.35 + y, z)), paint)));
  // the flare's boom out over the sea
  group.add(inSteel(girder(FLARE_FOOT, FLARE, 3, 0.9, 11, 0.3).flat(), 0x5d564b), flareFlame());
  // strings of lamps up two of the derrick's rails and round the deck's edge, floods under it
  for (let k = 1; k < 10; k++) for (const side of [-1, 1]) light(m(dx + side * (8.9 - k * 0.61), DRILL_FLOOR + k * 7, dz + side * (8.9 - k * 0.61)), 0.6);
  for (let k = 0; k < 9; k++) for (const side of [-1, 1]) light(m(-48 + k * 12, DECK - 2, side * 42.3), 0.6);
  for (let k = 0; k < 7; k++) for (const side of [-1, 1]) light(m(side * 52.3, DECK - 2, -36 + k * 12), 0.6);
  group.add(new THREE.Mesh(mergeGeometries(lights), lamp()), litWindows(quartersPanes(), 1.8));
  const top = new THREE.Mesh(new THREE.SphereGeometry(1.2 * M, 10, 8), beacon());
  top.position.copy(m(dx, 80.6, dz));
  group.add(top);
  return withCollider(group, half);
}

/** The sponsor's sign: a lattice pylon on a plated foot, and on it a billboard, a dark board a side in a steel frame with the brand in neon on it, a catwalk and lamps under it. */
export function sponsorSign(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const plating = patchedPlating(RIG_PAINT.key, RIG_PAINT);
  const middle = half.y - 16 * M;
  const pylon = lattice(new THREE.Vector3(half.x * 0.7, half.y - 17 * M, half.z * 0.7), 14 * M).map((part) => part.translate(0, -17 * M, 0));
  const foot = block(half.x * 1.9, 9 * M, half.z * 1.9, 0, -half.y + 4.5 * M, 0);
  // two boards back to back, the pylon's head and the frame's braces between them
  const boards = [-1, 1].map((side) => block(134 * M, 32 * M, 0.6 * M, 0, middle, side * 2.6 * M));
  group.add(new THREE.Mesh(macroUv(boxUv(foot, PLATING_TILE), 0.4), plating));
  group.add(new THREE.Mesh(boxUv(mergeGeometries(boards), 400), new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(STEEL_SEED), 1), color: 0x2a2320 })));
  const neon = new THREE.MeshBasicMaterial({ map: logoSign('cola'), color: new THREE.Color(1, 1, 1).multiplyScalar(LOGO_LIGHT), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  // a panel each way, back to back, so the brand reads the right way round from both
  for (const turn of [0, Math.PI]) group.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(130 * M, 32 * M), turn).translate(0, middle, turn ? -3.1 * M : 3.1 * M), neon));
  const frame = [-1, 1].flatMap((side) => [block(137 * M, 1.6 * M, 7 * M, 0, middle + side * 16 * M, 0), block(1.6 * M, 32 * M, 7 * M, side * 67.7 * M, middle, 0)]);
  for (let x = -54; x <= 54; x += 18) frame.push(block(0.8 * M, 32 * M, 4.6 * M, x * M, middle, 0));
  // the catwalk under the boards, its rails, and the lamps that light them from below
  frame.push(block(134 * M, 0.5 * M, 12 * M, 0, middle - 18 * M, 0));
  for (const side of [-1, 1]) frame.push(block(134 * M, 0.3 * M, 0.3 * M, 0, middle - 16.4 * M, side * 6 * M));
  group.add(new THREE.Mesh(boxUv(mergeGeometries([...pylon, ...frame].map(noUv)), 400), steel()));
  const lights = [-1, 1].flatMap((side) => Array.from({ length: 7 }, (_, k) => block(2.4 * M, 0.6 * M, 0.6 * M, (k - 3) * 19 * M, middle - 17.4 * M, side * 5 * M)));
  group.add(new THREE.Mesh(mergeGeometries(lights), lamp()));
  return withCollider(group, half);
}

/** The rock of the arches: Titan's water ice, hard as rock at its cold, under a crust of the haze's dark sand. */
const ARCH_TINT = 0x8a6e52;
const ARCH_GLOW = 0x3a2410;
const archNoise = new Noise(9203);

/** The rock of an arch: its texture coordinates laid on with one unit every this far (units, 150 m), its dust and grain once each; the patches of dust and bare rock read at their own size on it (see groundMaterial). */
const ARCH_TILE = 3000;

/** An arch of rock across the strait: a slab spanning from bluff to bluff, its faces broken and its underside sagging into a curve. */
export function rockArch(half: THREE.Vector3): THREE.Group {
  const geometry = new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2, 48, 6, 8);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    // the underside rises towards the middle, the whole of it broken up by the noise
    const share = Math.abs(x) / half.x;
    const sag = y < 0 ? half.y * 0.8 * (1 - share * share) : 0;
    const rough = archNoise.fractal(x / 1200, y / 1200, z / 1200, 3) * 9 * M;
    position.setXYZ(i, x, y + sag * 0.6 + rough * 0.4, z + rough);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(boxUv(geometry.toNonIndexed(), ARCH_TILE), groundMaterial(ARCH_TINT, ARCH_GLOW, 0.02, ARCH_TILE, 'sand'));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return withCollider(new THREE.Group().add(mesh), half);
}

/** The beacon tower's levels (m over its box's middle): the top of its footing, its lamp's gallery. */
const FOOTING = -71;
const GALLERY = 50;
/** The tower's paint, bay by bay in turn: a warning red and a white, both bleached by the haze. */
const BANDS = [0x9c3a28, 0xb9ae9a];

/** The beacon tower on the Mesa's tip, where the canyon splits off: a tapering mast in worn bands of red and white on a plated footing, the keeper's hut between its legs, a ladder's shaft up its middle, and on top a gallery round the lantern, its red light in rings of cut glass under a tin roof, an antenna over it. */
export function beaconTower(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const bottom = -half.y / M;
  const bays = girder(m(0, FOOTING, 0), m(0, GALLERY, 0), 9.6, 3.2, 12, 0.5);
  BANDS.forEach((paint, turn) => group.add(inSteel(bays.filter((_, k) => (k >> 1) % 2 === turn).flat(), paint)));
  // the footing with its four shoes, the hut with its door, its stove's pipe and its fuel drums
  const plates = [box(23, FOOTING - bottom, 23, 0, (FOOTING + bottom) / 2, 0), box(10, 6, 9, 0, FOOTING + 3, 0), box(11.4, 0.5, 10.4, 0, FOOTING + 6.2, 0), box(1.6, 3, 0.3, 2.6, FOOTING + 1.6, 4.6)];
  for (const x of [-9.6, 9.6]) for (const z of [-9.6, 9.6]) plates.push(box(3, 2, 3, x, FOOTING + 1, z));
  const drums = [drum(1, 2.6, -8, FOOTING, 0), drum(1, 2.6, -8, FOOTING, 2.4), drum(1.1, GALLERY - FOOTING - 6, 0, FOOTING + 6, 0)];
  const metal = [pipe(m(-3.4, FOOTING + 6, -2), m(-3.4, FOOTING + 9.5, -2), 0.35), pipe(m(0, GALLERY + 12, 0), m(0, 78, 0), 0.22), pipe(m(-2.4, 70, 0), m(2.4, 70, 0), 0.12, 4), pipe(m(-1.6, 73, 0), m(1.6, 73, 0), 0.12, 4)];
  // a landing halfway up, the gallery on its brackets, both railed
  const landing = 6.4;
  plates.push(box(13.6, 0.5, 13.6, 0, -10, 0), noUv(new THREE.CylinderGeometry(7 * M, 7 * M, 0.7 * M, 12).toNonIndexed()).translate(0, GALLERY * M, 0));
  metal.push(...railing([m(-landing, -9.7, -landing), m(landing, -9.7, -landing), m(landing, -9.7, landing), m(-landing, -9.7, landing)]), ...railing(round(12, 6.7, 0, GALLERY + 0.3, 0)));
  round(12, 6.6, 0, GALLERY - 0.3, 0).forEach((edge) => metal.push(pipe(edge.clone().multiply(new THREE.Vector3(0.5, 1, 0.5)).setY((GALLERY - 5) * M), edge, 0.2, 5)));
  // the lantern: its bars, its roof with a vent on it
  drums.push(drum(3.6, 1.6, 0, GALLERY + 0.3, 0));
  round(10, 3.4, 0, GALLERY + 1.9, 0).forEach((foot) => metal.push(pipe(foot, foot.clone().setY((GALLERY + 8) * M), 0.16, 5)));
  drums.push(drum(4.4, 0.6, 0, GALLERY + 8, 0), drum(4.4, 2.6, 0, GALLERY + 8.6, 0, 0.9), drum(0.9, 1.4, 0, GALLERY + 11, 0));
  group.add(inPlating(plates, 0.1), inRoundPlating(drums, 0.3), inSteel(metal, 0x5d564b));
  // the light in its rings of cut glass
  const rings = Array.from({ length: 6 }, (_, k) => new THREE.TorusGeometry((2.4 - Math.abs(k - 2.5) * 0.25) * M, 0.22 * M, 6, 20).applyMatrix4(FLAT).translate(0, (GALLERY + 2.7 + k * 0.9) * M, 0));
  group.add(new THREE.Mesh(mergeGeometries(rings), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.16, 0.1), toneMapped: false })));
  const heart = new THREE.Mesh(new THREE.SphereGeometry(1.4 * M, 12, 10), beacon());
  heart.position.y = (GALLERY + 5) * M;
  group.add(heart);
  const lights = [m(landing, -8, landing), m(-landing, -8, -landing), m(2.6, FOOTING + 4, 5)].map((at) => new THREE.BoxGeometry(0.6 * M, 0.6 * M, 0.6 * M).translate(at.x, at.y, at.z));
  const panes: Pane[] = [[-2.4, 1], [2.4, -1], [-2.4, -1]].map(([x, face]) => ({ at: m(x, FOOTING + 3.4, face * 4.56), half: [1.1 * M, 0.8 * M], facing: new THREE.Vector3(0, 0, face), lit: true, cold: false }));
  group.add(new THREE.Mesh(mergeGeometries(lights), lamp()), litWindows(panes, 1.8));
  return withCollider(group, half);
}
/** A ring built in the xy plane laid flat: a quarter turn about x. */
const FLAT = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

/** The ice tug's wreck: one of the Jupiter lanes' tugs (see world/barge), dark, most of its ice gone, run aground long ago, half sunk in the sand, rolled over on its side and broken at the nose. */
export function tugWreck(half: THREE.Vector3): THREE.Group {
  const tug = deadTug().root.clone();
  // built along x, its bow at -x: turned to lie along z, rolled, its nose down, sunk to its girder
  const scale = (half.z * 2) / 4300;
  tug.scale.setScalar(scale);
  const turned = new THREE.Group().add(tug);
  // its nose 5° down (about its own z), rolled 20° onto its side (about its length, x), and a quarter turn about y laying its length along z
  setFromEuler(turned.quaternion, 0.35, Math.PI / 2, 0.09, 'YXZ');
  turned.position.y = -half.y * 0.35;
  return withCollider(new THREE.Group().add(turned), half);
}

/** Titan's dark land beyond the race world's ground and the methane where its basins open into the sea. */
const SAND = new THREE.Color(0.32, 0.24, 0.16);
const DUNE = new THREE.Color(0.42, 0.32, 0.21);
const METHANE = new THREE.Color(0.05, 0.035, 0.02);
const tone = new Noise(9204);

/** The land beyond the Throat's ground out to its horizon some 30 km away, drawn behind everything (see moonBeyond). */
export function throatBeyond(half: THREE.Vector3): THREE.Group {
  return moonBeyond(Math.min(half.x, half.z), 30 * 20000, throatGround, (x, z, color) => {
    if (throatGround(x, z) <= throatSea(x, z) + 1) color.copy(METHANE);
    else color.copy(SAND).lerp(DUNE, Math.max(0, tone.fractal(x / 30000, 0.5, z / 30000, 3)));
  }, 0x2a1a0c, 'sand');
}
