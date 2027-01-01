import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atan2, cos, hypot, sin } from '../detmath';
import { CentripetalCurve, rotateX, rotateY, setFromAxisAngle } from '../detthree';
import { Randomizer } from '../random';
import { Noise } from './noise';
import { boxUv, hazardSurface, industrialSurface, shine, signTexture, STATION_TILE, surfaced } from '../view/surfaces';
import { radialTexture } from '../view/textures';
import { litWindows, type Pane } from '../view/windows';
import { macroUv, patchedPlating, reliefGround } from './boneyard';
import type { Stand } from './footing';
import { behindAll, moonBeyond } from './horizon';
import { CEREALIA, CLIFF_X, DOMES, GATE_FRONT, GATE_HALF, GATE_PLAN, GROUND_HALF, groundRelief, type HabitatDome, MARKET_HALF, MARKET_PLAN, onFace, onPlace, planHeight, saltAt, SUNK, SURFACE_REACH, surfaceHeight, type Village, VILLAGES, WORKS_PLAN } from './ceres';
import { puddles } from './puddles';
import type { TracePlan } from './traces';
import { mains, worksStand, worksYard } from './works';

/**
 * How Occator on Ceres looks (where things are in world/ceres): the crater's wall in its cliffs,
 * scree and benches as one ground, and the capital grown into it, village by village: domes sunk
 * into a bench and joined by tunnels under its dust, over them the oldest quarter, rooms of
 * plating stacked on the cliff's ledge and into its rock as swallows build, the mouths of the old
 * mine galleries at its foot; the market's gatehouse on the terrace; the Works that feed all of it
 * and the mains to every village (world/works); the Rockborn's neon on scaffolds; what leaks out of
 * the domes frozen to a glaze round them. Beyond it the crater's dark floor running out to the
 * bright salt of Cerealia Facula, the far rim, and the Ministry's launch ring over the crater.
 */

/** The ground's cells (units, 40 m): fine enough for the cliffs' ledges. */
const CELL = 800;
/** The middle of the ground's box: its relief is the surface less this. */
const MIDDLE = surfaceHeight(0, 0) - groundRelief(0, 0);
/** A point of the place's axes (u, y, w) in the ground's frame. */
const inGround = (u: number, y: number, w: number) => onPlace(u, y - MIDDLE, w);

/** The dust banked up against every dome (3 m high on average). */
const DOME_BANK = { high: 60 };
/** Where a dome's shell meets the ground: its radius there, a share of its own (its middle lies SUNK of it deep). */
const FOOT_SHARE = Math.sqrt(1 - SUNK * SUNK);

/** The domes of a village. */
const domesOf = (village: number) => DOMES.filter((dome) => dome.village === village);
/** A village's middle on its bench (u, w) and how far it reaches. */
function reachOf(village: number): { u: number; w: number; size: number } {
  const domes = domesOf(village);
  const u = domes.reduce((sum, { at }) => sum + at.x, 0) / domes.length;
  const w = domes.reduce((sum, { at }) => sum + at.z, 0) / domes.length;
  return { u, w, size: Math.max(...domes.map(({ at, radius }) => hypot(at.x - u, at.z - w) + radius)) };
}

/** The lamps stand round a dome's foot this far apart (units, 48 m) and this high (4 m). */
const LAMP_EVERY = 950;
const LAMP_HIGH = 80;
/** Where a dome's lamps stand: beside its foot, one out of five dead. */
function domeLamps({ at, radius }: HabitatDome, k: number): THREE.Vector3[] {
  const count = Math.max(5, Math.round((2 * Math.PI * radius) / LAMP_EVERY));
  return Array.from({ length: count }, (_, i) => {
    const a = ((i + k * 0.37) / count) * Math.PI * 2;
    const [u, w] = [at.x + radius * 1.0 * cos(a), at.z + radius * 1.0 * sin(a)];
    return new THREE.Vector3(u, planHeight(u, w) + LAMP_HIGH, w);
  }).filter((_, i) => (i * 7 + k * 3) % 5 !== 0);
}

/** Every village as it stands on the ground (see world/footing): its domes' feet, banks and lamps; the gatehouse with the light falling out of the market; the Works. */
function stands(): Stand[] {
  const light = new THREE.Color(34, 21, 8);
  const turn = new THREE.Quaternion();
  const towns = VILLAGES.map((_, village): Stand => {
    const { u, w } = reachOf(village);
    const base = planHeight(u, w);
    const domes = domesOf(village);
    return {
      // the world's x is -w, its z is u
      prints: domes.map(({ at, radius }) => [w - at.z, at.x - u, radius * FOOT_SHARE] as const),
      lamps: domes.flatMap((dome) => domeLamps(dome, DOMES.indexOf(dome)).map((at) => ({ at: new THREE.Vector3(w - at.z, at.y - base, at.x - u), light }))),
      x: -w,
      z: u,
      rise: 0,
      turn,
      bank: DOME_BANK,
    };
  });
  const gate: Stand = {
    prints: [[-GATE_HALF.x, GATE_FRONT, GATE_HALF.x, GATE_FRONT + GATE_HALF.z * 2]],
    lamps: [-1, 0, 1].map((side) => ({ at: new THREE.Vector3(side * MARKET_HALF.x * 0.8, MARKET_PLAN.y - MARKET_HALF.y - planHeight(0, 0), GATE_FRONT - 200), light: new THREE.Color(900, 640, 330) })),
    x: 0,
    z: 0,
    rise: 0,
    turn,
    bank: { high: 70, doors: [[-700, GATE_FRONT - 400, 700, GATE_FRONT]] },
  };
  return [...towns, gate, worksStand()];
}

/** The traffic of the capital (see world/traces): every village a busy site, the landing field before the market the busiest, the Works; and their rubbish round them. */
const OCCATOR_TRACES: TracePlan = {
  seed: 4310,
  sites: [
    { x: 0, z: CLIFF_X - 5200, size: 2600, busy: 1, pads: 4, town: true },
    { x: -WORKS_PLAN.z, z: WORKS_PLAN.x, size: 2600, busy: 0.9, pads: 1, town: true },
    ...VILLAGES.map(({ size }, k) => {
      const { u, w, size: reach } = reachOf(k);
      return { x: -w, z: u, size: reach, busy: Math.min(1, 0.4 + size * 0.6), town: true };
    }),
  ],
  wilds: 3,
};

/** The crater's wall as the field's ground (`half` the box whose top it is), with the capital on it. */
export function occatorGround(half: THREE.Vector3): THREE.Group {
  const ground = reliefGround(half, groundRelief, ceresTone, { cell: CELL, traces: OCCATOR_TRACES, stands: stands() });
  looks ??= townLooks();
  VILLAGES.forEach((village, k) => ground.add(town(village, k)));
  ground.add(gatehouse(), herWindow(), glaze(), worksYard(inGround), mains(inGround));
  return ground;
}

/** Yelka's window (world/hearth) in the first cliff, over the terrace: where on the cliff (w, the share of its rise), its radius, and how far its light is seen round it (units). */
const HER_WINDOW = { face: 1, w: -3000, share: 0.7, radius: 30, halo: 190 } as const;
/** Its light's two materials, shared by every copy of the ground: dark until the Host has been there for her (see lightHer). */
const herLight = {
  pane: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.66, 0.3).multiplyScalar(1.7), toneMapped: false, visible: false }),
  halo: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.5, 0.16).multiplyScalar(0.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, visible: false }),
};
/** Whether her light stands in the wall: from the errand Good Night, Ma on, whenever the Host flies past. */
export function lightHer(on: boolean) {
  if (on) herLight.halo.map ??= radialTexture([[0, 'rgba(255, 255, 255, 1)'], [0.18, 'rgba(255, 255, 255, 0.34)'], [0.5, 'rgba(255, 255, 255, 0.07)'], [1, 'rgba(255, 255, 255, 0)']]);
  herLight.pane.visible = herLight.halo.visible = on;
}
/** Her window: a small round pane in a worn collar, dark until it is lit. */
function herWindow(): THREE.Group {
  const { face, w, share, radius, halo } = HER_WINDOW;
  const { turn, out } = facing(face, w);
  const rock = onFace(face, w, share);
  const at = inGround(rock.x, rock.y, rock.z);
  const set = (part: THREE.BufferGeometry, off: number) => part.applyQuaternion(turn).translate(at.x + out.x * off, at.y, at.z + out.z * off);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(set(boxUv(rotateX(new THREE.CylinderGeometry(radius + 10, radius + 14, 90, 28), Math.PI / 2).toNonIndexed(), 60), 0), looks!.steel));
  group.add(new THREE.Mesh(set(new THREE.CircleGeometry(radius, 28), 46), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.3, metalness: 0 })));
  group.add(new THREE.Mesh(set(new THREE.CircleGeometry(radius, 28), 47), herLight.pane), new THREE.Mesh(set(new THREE.PlaneGeometry(halo * 2, halo * 2), 60), herLight.halo));
  return group;
}

/** The town's materials: the lamps, the domes' galleries, hazard paint, the scaffolds' steel. */
function townLooks() {
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.62, 0.2).multiplyScalar(1.5), toneMapped: false });
  const beacon = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(3), toneMapped: false });
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(3104), 1), color: 0x565b62 });
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1) });
  return { lamp, beacon, steel, hazard };
}
type TownLooks = ReturnType<typeof townLooks>;
let looks: TownLooks | null = null;

/** The Rockborn's paints of their domes: patched plating in their own colors, stencils of the capital. */
const DOME_PAINTS = [
  { seed: 3101, tint: 0xa99a84, texts: ['OCCATOR', 'RING 4', 'AIRLOCK', 'HAB 12', 'CERES FREE'], even: 0.6 },
  { seed: 3102, tint: 0x8b9891, texts: ['HAB 7', 'ROCKBORN', 'O2', 'NO WALL', 'MARKET'], even: 0.6 },
  { seed: 3103, tint: 0xa8866c, texts: ['HAB 31', 'CLINIC', 'WATER', 'DOCK 2'], even: 0.6 },
];
/** The paint of the rooms on the cliffs' ledges: old plating, dusted to the rock's own tone. */
const ROOM_PAINT = { seed: 3105, tint: 0x8a8075, texts: ['LEDGE 2', 'STAIR', 'O2', 'KEEP SHUT', 'ROCKBORN'], even: 0.5 };

/** The capital's neon: what stands written over which village (its index), how wide (units). */
const NEON: readonly { text: string; color: string; village: number; width: number }[] = [
  { text: 'NO WALL IN SPACE', color: '#ff3cac', village: 3, width: 5200 },
  { text: 'ROCKBORN', color: '#4d91ff', village: 6, width: 4200 },
  { text: 'OCCATOR', color: '#ff9d00', village: 8, width: 4400 },
];

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const joined = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));

/** The way cliff k faces at w: a turn about y taking +z to face out of it, level. */
function facing(k: number, w: number): { turn: THREE.Quaternion; out: THREE.Vector3 } {
  const [a, b] = [onFace(k, w - 400, 0.5), onFace(k, w + 400, 0.5)];
  // along the cliff in the world: -w is x, u is z; out of it towards the crater
  const along = onPlace(b.x - a.x, 0, b.z - a.z).normalize();
  const out = new THREE.Vector3(along.z, 0, -along.x);
  if (out.z > 0) out.negate();
  return { turn: setFromAxisAngle(new THREE.Quaternion(), THREE.Object3D.DEFAULT_UP, atan2(out.x, out.z)), out };
}

/** A strut's lean under a room: up and out from the rock. */
const STRUT = setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(1, 0, 0), -0.8);
const smoothShare = (t: number) => t * t * (3 - 2 * t);

/** What a village is built of, gathered for one draw call a material. */
interface Quarter {
  shells: THREE.BufferGeometry[][];
  rooms: THREE.BufferGeometry[];
  steel: THREE.BufferGeometry[];
  lamps: THREE.BufferGeometry[];
  beacons: THREE.BufferGeometry[];
  hazard: THREE.BufferGeometry[];
  panes: Pane[];
  tunnels: Pane[];
}

/** A dome: its shell, a gallery of windows round it on the large ones, only portholes in the small, its lamps, an antenna on some. */
function dome(one: HabitatDome, into: Quarter) {
  const index = DOMES.indexOf(one);
  const r = new Randomizer(3300 + index);
  const { at, radius } = one;
  const middle = inGround(at.x, at.y, at.z);
  const stand = <T extends THREE.BufferGeometry>(geometry: T): T => geometry.translate(middle.x, middle.y, middle.z);
  const shell = new THREE.SphereGeometry(radius, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const uv = shell.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * radius) / 400, (uv.getY(i) * Math.PI * radius * 0.5) / 400);
  into.shells[index % DOME_PAINTS.length].push(stand(macroUv(shell, index * 0.37)));
  // hoops over the shell where its segments are bolted together
  for (const share of [0.2, 0.39]) into.steel.push(stand(boxUv(new THREE.TorusGeometry(radius * sin(Math.PI * share) + 4, 14, 4, 40).applyMatrix4(FLAT_RING).translate(0, radius * cos(Math.PI * share), 0).toNonIndexed(), STATION_TILE)));
  const large = radius > 1000;
  const [out, up] = large ? [sin(Math.PI * 0.32), cos(Math.PI * 0.32)] : [sin(Math.PI * 0.36), cos(Math.PI * 0.36)];
  const count = large ? Math.floor((2 * Math.PI * radius * out) / 170) : 5 + (r.nextInt() % 4);
  const from = r.range(0, Math.PI * 2);
  for (let k = 0; k < count; k++) {
    if (large && r.nextFloat() < 0.18) continue;
    const a = from + (k / count) * Math.PI * 2;
    const way = new THREE.Vector3(out * cos(a), up, out * sin(a));
    into.panes.push({ at: way.clone().multiplyScalar(radius + 6).add(middle), half: large ? [44, 30] : [24, 24], facing: way, lit: r.nextFloat() < 0.45, cold: r.nextFloat() < 0.2 });
  }
  if (large) into.steel.push(stand(boxUv(new THREE.SphereGeometry(radius * 1.002, 40, 2, 0, Math.PI * 2, Math.PI * 0.32 - 90 / radius, 180 / radius).toNonIndexed(), STATION_TILE)));
  for (const lamp of domeLamps(one, index)) {
    const p = inGround(lamp.x, lamp.y, lamp.z);
    into.steel.push(boxUv(box(8, LAMP_HIGH, 8).translate(p.x, p.y - LAMP_HIGH / 2, p.z).toNonIndexed(), STATION_TILE));
    into.lamps.push(box(16, 9, 16).translate(p.x, p.y, p.z));
  }
  if (r.nextFloat() < 0.45) {
    into.steel.push(stand(boxUv(new THREE.CylinderGeometry(7, 12, 360, 6).translate(radius * 0.2, radius + 150, 0).toNonIndexed(), STATION_TILE)));
    into.beacons.push(stand(box(26, 26, 26).translate(radius * 0.2, radius + 340, 0)));
  }
}
/** A ring lying flat: its plane x and z. */
const FLAT_RING = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

/** The tunnels of a village: every dome joined to the nearest of those before it, a ribbed tube half under the dust, following the ground. */
function tunnels(domes: readonly HabitatDome[], into: Quarter) {
  domes.forEach((one, i) => {
    if (!i) return;
    const gap = (other: HabitatDome) => hypot(other.at.x - one.at.x, other.at.z - one.at.z) - other.radius;
    const other = domes.slice(0, i).reduce((best, next) => (gap(next) < gap(best) ? next : best));
    const [du, dw] = [other.at.x - one.at.x, other.at.z - one.at.z];
    const length = hypot(du, dw);
    const [from, to] = [one.radius * 0.85, length - other.radius * 0.85];
    const steps = Math.max(2, Math.ceil((to - from) / 220));
    const points = Array.from({ length: steps + 1 }, (_, k) => {
      const d = from + ((to - from) * k) / steps;
      const [u, w] = [one.at.x + (du * d) / length, one.at.z + (dw * d) / length];
      return inGround(u, planHeight(u, w) + 25, w);
    });
    const tube = new THREE.TubeGeometry(new CentripetalCurve(points), steps * 2, 90, 14);
    into.rooms.push(boxUv(tube.toNonIndexed(), STATION_TILE));
    const spine = new CentripetalCurve(points);
    for (let k = 0; k <= steps; k++) {
      const hoop = new THREE.TorusGeometry(93, 7, 4, 14).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), spine.getTangent(k / steps)));
      const p = spine.getPoint(k / steps);
      into.steel.push(boxUv(hoop.translate(p.x, p.y, p.z).toNonIndexed(), STATION_TILE));
    }
  });
}

/**
 * The oldest quarter, over the domes: rooms stacked on the cliff's ledge as swallows build, column
 * beside column and floor on floor, each following the rock behind it and stuck deep in it, high
 * over the village's middle and down to single rooms at its ends; a few hang under the ledge on
 * struts. A gangway runs along the ledge, ladders go down to the bench; the windows are small,
 * most of them dark.
 */
function ledge({ k, w, size }: Village, r: Randomizer, into: Quarter) {
  const wide = 900 + 2100 * size;
  const tall = 3 + 6 * size;
  for (let at = w - wide; at < w + wide; ) {
    const width = r.range(170, 360);
    const middle = at + width / 2;
    at += width + (r.nextFloat() < 0.25 ? r.range(60, 260) : r.range(0, 14));
    const share = 1 - Math.abs(middle - w) / wide;
    const floors = Math.round(tall * smoothShare(share) * r.range(0.45, 1.15));
    if (!floors) continue;
    const { turn, out } = facing(k, middle);
    // the rock's face over the ledge at this column, by its height
    const face = Array.from({ length: 24 }, (_, i) => onFace(k, middle, 0.36 + i * 0.027));
    const rockAt = (y: number) => face.find((p) => p.y >= y) ?? face[face.length - 1];
    let y = onFace(k, middle, 0.45).y - 20;
    const under = r.nextFloat() < 0.3;
    if (under) y -= 150;
    for (let floor = 0; floor < floors; floor++) {
      const high = r.range(118, 150);
      const [own, deep] = [width * r.range(0.82, 1.06), r.range(170, 330)];
      const rock = rockAt(y + high);
      // most of it in the rock behind it
      const p = inGround(rock.x, y + high / 2, rock.z).addScaledVector(out, deep * 0.5 - 170);
      const put = <T extends THREE.BufferGeometry>(geometry: T): T => geometry.applyQuaternion(turn).translate(p.x, p.y, p.z);
      into.rooms.push(put(boxUv(box(own, high, deep + 700).translate(0, 0, -350).toNonIndexed(), STATION_TILE)));
      into.steel.push(put(boxUv(box(own + 14, 9, 30).translate(0, high / 2, deep / 2).toNonIndexed(), STATION_TILE)));
      const count = Math.max(1, Math.floor(own / 105));
      for (let q = 0; q < count; q++) {
        if (r.nextFloat() < 0.35) continue;
        const pane = new THREE.Vector3(((q + 0.5) / count - 0.5) * (own - 30), r.range(-6, 14), deep / 2 + 3).applyQuaternion(turn).add(p);
        into.panes.push({ at: pane, half: [r.range(15, 24), r.range(14, 21)], facing: out, lit: r.nextFloat() < 0.42, cold: r.nextFloat() < 0.15 });
      }
      if (r.nextFloat() < 0.14) into.lamps.push(put(box(14, 9, 9).translate(0, high / 2 - 14, deep / 2 + 12)));
      if (floor === 0 && under) for (const leg of [-1, 1]) into.steel.push(put(boxUv(box(10, 10, 420).applyQuaternion(STRUT).translate(leg * (own / 2 - 14), -high / 2 - 130, deep / 2 - 150).toNonIndexed(), STATION_TILE)));
      if (floor === floors - 1) {
        // on the roof a tank, a flue, a mast
        if (r.nextFloat() < 0.4) into.rooms.push(put(boxUv(new THREE.CylinderGeometry(32, 32, 64, 12).translate(r.range(-0.25, 0.25) * own, high / 2 + 30, 0).toNonIndexed(), STATION_TILE)));
        if (r.nextFloat() < 0.5) into.steel.push(put(boxUv(new THREE.CylinderGeometry(6, 6, r.range(80, 240), 6).translate(r.range(-0.4, 0.4) * own, high / 2 + 60, deep / 2 - 40).toNonIndexed(), STATION_TILE)));
      }
      y += high;
    }
  }
  // the gangway along the ledge
  const [w0, w1] = [w - wide, w + wide];
  for (let at = w0; at < w1; at += 200) {
    const [a, b] = [at, Math.min(w1, at + 200)].map((x) => {
      const p = onFace(k, x, 0.45);
      return inGround(p.x, p.y + 6, p.z).addScaledVector(facing(k, x).out, 150);
    });
    into.steel.push(beam(a, b, 60, 8), beam(a.clone().setY(a.y + 26), b.clone().setY(b.y + 26), 3, 3));
  }
  // ladders and a lift's rails from the bench up to it
  for (const share of [0.25, 0.7]) {
    const at = w0 + (w1 - w0) * share;
    const { out } = facing(k, at);
    const [low, high] = [onFace(k, at, 0.02), onFace(k, at, 0.45)].map((p) => inGround(p.x, p.y, p.z).addScaledVector(out, 40));
    into.steel.push(beam(low, high, 14, 14), beam(low.clone().add(new THREE.Vector3(70, 0, 0)), high.clone().add(new THREE.Vector3(70, 0, 0)), 14, 14));
  }
}

/** A bar from a to b, `wide` across and `thick`. */
function beam(a: THREE.Vector3, b: THREE.Vector3, wide: number, thick: number): THREE.BufferGeometry {
  const way = b.clone().sub(a);
  const bar = boxUv(box(wide, thick, way.length()).toNonIndexed(), STATION_TILE);
  const matrix = new THREE.Matrix4().lookAt(b, a, Math.abs(way.y) > way.length() * 0.9 ? new THREE.Vector3(0, 0, 1) : THREE.Object3D.DEFAULT_UP);
  return bar.applyMatrix4(matrix).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** The mouth of an old mine gallery at the cliff's foot: a portal of plating built out of the scree, the gallery running back into the rock behind it. */
function gallery(k: number, w: number, wide: number, high: number, into: Quarter) {
  const { turn, out } = facing(k, w);
  const rock = onFace(k, w, 0.3);
  const middle = inGround(rock.x, rock.y + high * 0.75, rock.z).addScaledVector(out, 40);
  const put = <T extends THREE.BufferGeometry>(geometry: T): T => geometry.applyQuaternion(turn).translate(middle.x, middle.y, middle.z);
  const t = 90;
  into.rooms.push(...[
    box(wide * 2 + t * 2, t, 900).translate(0, high + t / 2, -300),
    box(wide * 2 + t * 2, high * 1.6, 900).translate(0, -high * 1.8, -300),
    ...[-1, 1].map((side) => box(t, high * 2, 900).translate(side * (wide + t / 2), 0, -300)),
  ].map((part) => put(boxUv(part.toNonIndexed(), STATION_TILE))));
  into.tunnels.push({ at: new THREE.Vector3(0, 0, 60).applyQuaternion(turn).add(middle), half: [wide, high], facing: out, lit: true, tunnel: true });
  for (const side of [-1, 1]) into.lamps.push(put(box(26, 20, 26).translate(side * wide * 0.8, high + t + 12, 130)));
}

/** A sign of neon on a scaffold: `middle` its place, `turn` the way it faces. */
function sign(group: THREE.Group, text: string, color: string, width: number, middle: THREE.Vector3, turn: THREE.Quaternion, legs: number) {
  const high = width / 4;
  const place = <T extends THREE.BufferGeometry>(geometry: T): T => geometry.applyQuaternion(turn).translate(middle.x, middle.y, middle.z);
  const posts: THREE.BufferGeometry[] = [box(width, 18, 18).translate(0, high * 0.42, -40), box(width, 18, 18).translate(0, -high * 0.42, -40)];
  for (let i = 0; i <= 8; i++) {
    const x = (i / 8 - 0.5) * width * 0.98;
    posts.push(box(16, high * 0.84 + legs, 16).translate(x, -legs / 2, -48));
    if (i % 2) posts.push(rotateY(box(12, 12, 420), 0.15).translate(x, 0, -250));
  }
  group.add(new THREE.Mesh(joined(posts.map((part) => place(boxUv(part.toNonIndexed(), STATION_TILE)))), looks!.steel));
  // flat: either face, never both, so one pass
  group.add(new THREE.Mesh(place(new THREE.PlaneGeometry(width, high)), new THREE.MeshBasicMaterial({ map: signTexture(text, color, [text.length - 3]), transparent: true, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true })));
}

/** One village (see VILLAGES), in the ground's frame. What a ship meets is each dome's own box, a piece of the field, and the rock the rooms stand in. */
function town(village: Village, index: number): THREE.Group {
  const r = new Randomizer(3400 + index);
  const group = new THREE.Group();
  const into: Quarter = { shells: DOME_PAINTS.map(() => []), rooms: [], steel: [], lamps: [], beacons: [], hazard: [], panes: [], tunnels: [] };
  const domes = domesOf(index);
  for (const one of domes) dome(one, into);
  tunnels(domes, into);
  ledge(village, r, into);
  const { k, w, size } = village;
  gallery(k, w + r.range(-0.4, 0.4) * 3000 * size, r.range(200, 320), r.range(150, 210), into);
  if (size > 0.7) gallery(k, w + 2600, 170, 140, into);
  into.shells.forEach((parts, paint) => parts.length && group.add(new THREE.Mesh(joined(parts), patchedPlating(`occator-dome-${paint}`, DOME_PAINTS[paint]))));
  group.add(new THREE.Mesh(macroUv(joined(into.rooms), index * 0.31), patchedPlating('occator-rooms', ROOM_PAINT)));
  group.add(new THREE.Mesh(joined(into.steel), looks!.steel), new THREE.Mesh(joined(into.lamps), looks!.lamp));
  if (into.beacons.length) group.add(new THREE.Mesh(joined(into.beacons), looks!.beacon));
  group.add(litWindows(into.panes, 0.9), litWindows(into.tunnels));
  for (const { text, color, width } of NEON.filter((one) => one.village === index)) {
    const { turn, out } = facing(k, w);
    const rock = onFace(k, w, 0.93);
    sign(group, text, color, width, inGround(rock.x, rock.y + width / 8 + 120, rock.z).addScaledVector(out, 160), turn, 300);
  }
  return group;
}

/**
 * The market's gatehouse: a block of patched plating on the terrace against the cliff, its front
 * raked back towards its top between two towers of tanks, the mouth of the gallery in it over a
 * dock's sill in hazard paint, the ramp the crawlers take down to the terrace, the market's sign on
 * its roof. A ship meets it as its box (GATE_HALF).
 */
function gatehouse(): THREE.Group {
  const group = new THREE.Group();
  const at = inGround(GATE_PLAN.x, GATE_PLAN.y, GATE_PLAN.z);
  const { x: wide, y: high, z: deep } = GATE_HALF;
  const [mw, mh] = [MARKET_HALF.x, MARKET_HALF.y];
  const mouthY = MARKET_PLAN.y - GATE_PLAN.y;
  const put = <T extends THREE.BufferGeometry>(geometry: T): T => geometry.translate(at.x, at.y, at.z);
  const hull: THREE.BufferGeometry[] = [
    // sill and lintel, the jambs, everything running back into the rock
    box(wide * 2, high + mouthY - mh, deep * 2).translate(0, -high + (high + mouthY - mh) / 2, 0),
    box(wide * 2, high - mouthY - mh, deep * 2).translate(0, high - (high - mouthY - mh) / 2, 0),
    ...[-1, 1].map((side) => box(wide - mw, high * 2, deep * 2).translate(side * (mw + (wide - mw) / 2), 0, 0)),
  ];
  const steel: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const r = new Randomizer(3450);
  // buttresses down the front, pipes, a cornice, housings stuck on over the years
  for (const x of [-wide + 60, -mw - 60, mw + 60, wide - 60]) steel.push(box(70, high * 2 - 60, 90).translate(x, 0, -deep - 30));
  for (const y of [mouthY + mh + 40, high - 40]) steel.push(box(wide * 2 + 60, 60, 110).translate(0, y, -deep - 30));
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) steel.push(new THREE.CylinderGeometry(26, 26, high * 2 - 200, 10).translate(side * (wide + 40 + k * 62), -60, -deep + 200));
    hull.push(new THREE.CylinderGeometry(260, 260, high * 1.5, 20).translate(side * (wide + 420), -high * 0.25, -deep + 500), new THREE.SphereGeometry(260, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(side * (wide + 420), high * 0.5, -deep + 500));
    for (const y of [-900, -300, 300]) steel.push(new THREE.TorusGeometry(264, 12, 4, 20).applyMatrix4(FLAT_RING).translate(side * (wide + 420), y, -deep + 500));
  }
  for (let k = 0; k < 9; k++) hull.push(box(r.range(120, 340), r.range(80, 200), 120).translate(r.range(-1, 1) * (wide - 200), (k % 2 ? -high + r.range(200, 700) : high - r.range(160, 380)), -deep - 30));
  // the ramp from the sill down to the terrace, in two flights
  steel.push(beam(new THREE.Vector3(-300, -high + 110, -deep - 1500), new THREE.Vector3(-300, mouthY - mh - 20, -deep), 420, 30));
  // its posts, from under it down into the ground
  const sill = mouthY - mh - 20;
  for (const z of [-300, -700, -1100]) {
    const [top, foot] = [sill + (z / -1500) * (-high + 110 - sill) - 10, -high - 400];
    steel.push(...[-480, -120].map((x) => box(26, top - foot, 26).translate(x, (top + foot) / 2, -deep + z)));
  }
  for (let k = -4; k <= 4; k++) if (k !== 2) lamps.push(box(30, 22, 30).translate((k / 4) * mw * 0.92, mouthY - mh + 20, -deep - 60));
  for (const side of [-1, 1]) lamps.push(box(60, 26, 40).translate(side * mw * 0.7, mouthY + mh + 90, -deep - 100));
  group.add(new THREE.Mesh(macroUv(joined(hull.map((part) => put(boxUv(part.toNonIndexed(), STATION_TILE)))), 0.2), patchedPlating('occator-dome-1', DOME_PAINTS[1])));
  group.add(new THREE.Mesh(joined(steel.map((part) => put(boxUv(part.toNonIndexed(), STATION_TILE)))), looks!.steel), new THREE.Mesh(joined(lamps.map(put)), looks!.lamp));
  group.add(new THREE.Mesh(put(boxUv(box(mw * 2, 60, 130).translate(0, mouthY - mh - 30, -deep - 30).toNonIndexed(), 200)), looks!.hazard));
  const out = new THREE.Vector3(0, 0, -1);
  const panes: Pane[] = [];
  for (let x = -wide + 160; x < wide - 100; x += 150) if (r.nextFloat() < 0.6) panes.push({ at: new THREE.Vector3(x, high - 130, -deep - 4).add(at), half: [38, 30], facing: out, lit: r.nextFloat() < 0.5 });
  group.add(litWindows(panes, 1.6), litWindows([{ at: new THREE.Vector3(at.x, at.y + mouthY, at.z - deep + 30), half: [mw, mh], facing: out, lit: true, tunnel: true }]));
  sign(group, 'MARKET · NAVY SURPLUS', '#ff9d00', 2700, new THREE.Vector3(at.x, at.y + high + 420, at.z - deep + 160), setFromAxisAngle(new THREE.Quaternion(), THREE.Object3D.DEFAULT_UP, Math.PI), 160);
  return group;
}

/** The glaze round the leaking domes: water that ran out of a seam and froze as it ran, flat pools of ice mirroring the lamps and the sky. */
function glaze(): THREE.Group {
  const r = new Randomizer(3460);
  const pools = DOMES.flatMap(({ at, radius }) => {
    if (r.nextFloat() < 0.35) return [];
    const a = r.range(0, Math.PI * 2);
    return Array.from({ length: 1 + (r.nextInt() % 3) }, (_, k) => {
      const size = r.range(90, 260);
      const [turn, out] = [a + k * 0.35, radius + 160 + size * r.range(0.4, 1.3)];
      return { x: -(at.z + out * sin(turn)), z: at.x + out * cos(turn), radius: size };
    });
  });
  return puddles(pools, 'glaze', groundRelief, 7);
}

/** Ceres's colors: dark grey dust, a little blue, in broad patches; the salt of the faculae bright, nearly white. */
const DUST = new THREE.Color(0.075, 0.078, 0.085);
const DARKER = new THREE.Color(0.055, 0.057, 0.062);
const SALT = new THREE.Color(0.55, 0.54, 0.5);
const tone = new Noise(3004);
/** Ceres's ground at the world's (x, z): the land beyond's paint, which the near ground takes too (see landTone in world/boneyard). */
function ceresTone(x: number, z: number, color: THREE.Color) {
  const patch = 0.5 + 0.5 * tone.fractal(x / 300000, 0.5, z / 300000, 4);
  color.copy(DUST).lerp(DARKER, patch * 0.8).lerp(SALT, saltAt(x, z));
}

/**
 * Ceres beyond the near ground, drawn behind everything (whatever flies is drawn over it): the
 * crater's floor and far rim and the land beyond (see surfaceHeight), the
 * faculae's salt bright on the dark floor; and the Ministry's launch ring hanging over the
 * crater. Scenery only.
 */
export function ceres(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, SURFACE_REACH, surfaceHeight, ceresTone).add(launchRing());
}

/** The Ministry's launch ring over Occator (units): 25 km over the crater's middle, 6 km across, its opening turned towards the town. */
const RING_AT = new THREE.Vector3(CEREALIA.x, 500000, CEREALIA.z);
const RING_RADIUS = 60000;

/**
 * The launch ring: a torus of the Ministry's polished armor, its coils lit in a row of blue
 * lamps round it; scenery only, drawn behind all that flies.
 */
function launchRing(): THREE.Group {
  const group = new THREE.Group();
  const armor = behindAll(new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.25, metalness: 0.9, envMap: shine(), envMapIntensity: 1.5, transparent: true, depthWrite: false }));
  const torus = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 3000, 16, 96), armor);
  const lamps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    lamps.push(new THREE.BoxGeometry(1400, 1400, 1400).translate((RING_RADIUS - 3000) * cos(a), (RING_RADIUS - 3000) * sin(a), 0));
  }
  const lit = new THREE.Mesh(mergeGeometries(lamps.map((g) => g.toNonIndexed())), behindAll(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.55, 1).multiplyScalar(2.5), toneMapped: false, transparent: true, depthWrite: false })));
  for (const mesh of [torus, lit]) {
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    mesh.userData.shadowless = true;
  }
  group.add(torus, lit);
  group.position.copy(RING_AT);
  // its opening (the torus's axis, z) turned towards the town
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), RING_AT.clone().negate().normalize());
  return group;
}
