import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import { type HullBox, type Pose, rayHull, touchHull } from './boxes';
import { lattice, macroUv, noUv, patchedPlating, PLATING_TILE } from './boneyard';
import { boxUv, industrialSurface, surfaced, tiledUv } from '../view/surfaces';
import { litWindows, type Pane } from '../view/windows';

/**
 * The working hulls the campaign meets, spaceships that never saw a ground: no deck, no top, no
 * bottom, everything strung along the line their drive pushes. An open girder for a spine, built
 * along x; the crew's can in line with it at the bow (-x); the cargo lashed round it on all four
 * sides, so the hull stays balanced; radiators standing off it; a cluster of propellant tanks,
 * the drive and its bells at the stern. Each has a silhouette of its own by what it carries: a
 * Rockborn ore barge (the escorts, chapter 3 on), its spine 240 m long, cages full of ore; an ice
 * tug of the Jupiter lanes, blocks of ice in straps; Io's sulfur freighter, long tanks; the
 * Tallymen's tug (Repo Men), short, four arms to grab with at its bow and the winch drum of its
 * harpoon's cable on its stern. In the yards' patched plating, solid as the boxes round their parts.
 */

/** The winch's cable: the seed of its steel's wear and its tile (units, 2 m). */
const CABLE_SEED = 7620;
const CABLE_TILE = 40;

/** A kind of working hull: its spine's half length (units), how many bays of cargo along it (each four loads round the spine) and what is in them, its radiators round the spine, the bells of its drive (their middles, y and z), arms and a winch or not, whether it lies dead (dark, half its cargo gone), its seed and its yards' paints. */
interface HullKind {
  spine: number;
  bays: number;
  cargo: 'ore' | 'ice' | 'sulfur' | 'fuel';
  radiators: 2 | 4;
  bells: readonly (readonly [number, number])[];
  winch: boolean;
  dead?: boolean;
  seed: number;
  paints: readonly { key: string; seed: number; tint: number; texts: readonly string[] }[];
}

/** The spine's girder: half its width, and how far apart its braces are (units). */
const GIRDER = 110;
const GIRDER_STEP = 260;
/** A load round the spine: its half extents (along, out, across), how far its middle lies off the spine's, and how far apart the bays are; the first bay's middle this far behind the spine's front end (units). */
const LOAD = new THREE.Vector3(420, 150, 155);
const LOAD_OFF = 325;
const BAY_STEP = 1000;
const FIRST_BAY = 520;
/** The four sides of the spine loads, arms and radiators are set round. */
const ROUND: readonly (readonly [number, number])[] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
/** A radiator: half its length along the spine, how far it reaches out from the girder, half its thickness, and its middle this far before the spine's stern end (units). */
const RADIATOR = { long: 190, reach: 620, thick: 7, before: 240 };
/** The crew's can at the bow and the block of the drive with its tanks at the stern (half extents, units). */
const CAB_HALF = new THREE.Vector3(260, 215, 215);
const POD_HALF = new THREE.Vector3(360, 330, 330);
const CAN_RADIUS = 200;
const BELL_RADIUS = 140;
const BELL_LENGTH = 320;
const FOUR_BELLS = [[150, 150], [150, -150], [-150, 150], [-150, -150]] as const;
/** The ore barge: a spine of 120 m half length (units), four bays of ore, in a Rockborn yard's paints. */
const BARGE: HullKind = {
  spine: 2400,
  bays: 4,
  cargo: 'ore',
  radiators: 4,
  bells: FOUR_BELLS,
  winch: false,
  seed: 3301,
  paints: [
    { key: 'barge-ochre', seed: 3302, tint: 0xb08a5c, texts: ['ORE', 'OCCATOR 7', 'NO STEP', 'MAX 6 KT'] },
    { key: 'barge-green', seed: 3303, tint: 0x8c9a80, texts: ['ROCKBORN', 'BARGE 7', 'CERES', 'AIRLOCK'] },
  ],
};
/** The Tallymen's tug: a spine of 45 m half length, more propellant than hull, its winch, in the firm's dark paint and its stencils. */
const TUG: HullKind = {
  spine: 900,
  bays: 1,
  cargo: 'fuel',
  radiators: 4,
  bells: FOUR_BELLS,
  winch: true,
  seed: 3401,
  paints: [
    { key: 'tug-black', seed: 3402, tint: 0x55524e, texts: ['TALLYMEN', 'REPOSSESSION', 'KEEP CLEAR', 'LICENSED'] },
    { key: 'tug-violet', seed: 3403, tint: 0x6e6280, texts: ['TALLYMEN & CO', 'ALL DEBTS COLLECTED', 'WINCH'] },
  ],
};

/** What the loads lie open with: dark ore, or blocks of dirty ice glinting where they were cut (sulfur and propellant ride in tanks). */
export const CARGO = {
  ore: { color: 0x4a443e, roughness: 1, metalness: 0.15 },
  ice: { color: 0x7d929e, roughness: 0.3, metalness: 0 },
} as const;
/** A sulfur freighter of Io's miners (Blackout): three bays of tanks full of molten sulfur, in the miners' paints. */
const SULFUR_FREIGHTER: HullKind = {
  spine: 1700,
  bays: 3,
  cargo: 'sulfur',
  radiators: 2,
  bells: [[190, 0], [-95, 165], [-95, -165]],
  winch: false,
  seed: 3601,
  paints: [
    { key: 'freighter-ochre', seed: 3602, tint: 0xd0ac48, texts: ['SULFUR', 'IO MINERS', 'NO SPARKS', 'FREIGHT 3'] },
    { key: 'freighter-grey', seed: 3603, tint: 0x8a8c88, texts: ['TORUS LINE', 'IO', 'AIRLOCK', 'SHIELDED'] },
  ],
};
/** An ice tug of the Jupiter lanes (Ice Run): a spine of 60 m half length, two bays of blocks of Callisto's ice, in a tug yard's paints. */
const ICE_TUG: HullKind = {
  spine: 1200,
  bays: 2,
  cargo: 'ice',
  radiators: 2,
  bells: [[0, 160], [0, -160]],
  winch: false,
  seed: 3501,
  paints: [
    { key: 'icetug-blue', seed: 3502, tint: 0x7d93a6, texts: ['ICE', 'GANYMEDE RUN', 'NO STEP', 'TUG 12'] },
    { key: 'icetug-orange', seed: 3503, tint: 0xc28a52, texts: ['LANES TUG CO', 'CALLISTO', 'AIRLOCK', 'MAX 2 KT'] },
  ],
};

/** The same tug wrecked long ago: dark, most of its ice gone. */
const DEAD_TUG: HullKind = { ...ICE_TUG, dead: true };

/** From the barge's middle to its bow, the can's front, and to its stern, the bells' ends (units, 146 m and 172 m). */
export const BARGE_BOW = BARGE.spine + 2 * CAB_HALF.x;
export const BARGE_STERN = BARGE.spine + 2 * POD_HALF.x + BELL_LENGTH;
/** The barge's length (units, 318 m): the crew's can at the bow, the drive and its bells at the stern. */
export const BARGE_LENGTH = BARGE_BOW + BARGE_STERN;
/** The tug's winch: its drum's middle on the stern (in the tug's frame) and how far round it a beam strikes it (units, 25 m). */
export const WINCH = new THREE.Vector3(TUG.spine + POD_HALF.x, 440, 0);
export const WINCH_REACH = 500;

const built = new Map<HullKind, { root: THREE.Group; boxes: HullBox[] }>();

/** The ore barge's model and its boxes, built at its first use (a drill takes the model and poses it). */
export const barge = () => working(BARGE);
/** The Tallymen's tug, built as barge is. */
export const tug = () => working(TUG);
/** An ice tug, built as barge is; a convoy poses a clone of it for each tug. */
export const iceTug = () => working(ICE_TUG);
/** A wrecked ice tug (the Throat's), built as barge is. */
export const deadTug = () => working(DEAD_TUG);
/** A sulfur freighter, built as barge is. */
export const sulfurFreighter = () => working(SULFUR_FREIGHTER);

/** A geometry's points pushed about by up to `by` of their distance from the middle, corners faces share moved alike, so it stays closed: a lump, a block broken off. */
export function lumpy(geometry: THREE.BufferGeometry, r: Randomizer, by: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const moved = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 100)).join();
    let share = moved.get(key);
    if (share === undefined) moved.set(key, (share = 1 - by * r.nextFloat()));
    position.setXYZ(i, position.getX(i) * share, position.getY(i) * share, position.getZ(i) * share);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A drive's bell along x, its throat at the origin, its mouth `radius` wide at +`long`. */
export function bell(radius: number, long: number): THREE.BufferGeometry {
  const profile = [[0.34, -0.3], [0.36, 0], [0.62, 0.22], [0.84, 0.55], [0.96, 0.85], [1, 1]].map(([wide, along]) => new THREE.Vector2(wide * radius, along * long));
  return rotateZ(new THREE.LatheGeometry(profile, 28), -Math.PI / 2);
}

/** A beam of the square section `thick` from `a` to `b`. */
export function beam(a: THREE.Vector3, b: THREE.Vector3, thick: number): THREE.BufferGeometry {
  const reach = a.distanceTo(b);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.clone().sub(a).divideScalar(reach));
  return new THREE.BoxGeometry(reach, thick, thick).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

function working(kind: HullKind): { root: THREE.Group; boxes: readonly HullBox[] } {
  const kept = built.get(kind);
  if (kept) return kept;
  const S = kind.spine;
  const r = new Randomizer(kind.seed);
  const root = new THREE.Group();
  const boxes: HullBox[] = [];
  const box = (center: THREE.Vector3, half: THREE.Vector3) => boxes.push({ center, half, turn: new THREE.Quaternion() });
  // the hull's parts by their paint, each paint one mesh in the end; the bare cargo and the frames beside them
  const painted: THREE.BufferGeometry[][] = kind.paints.map(() => []);
  const paint = (index: number, ...parts: THREE.BufferGeometry[]) => {
    for (const part of parts) painted[index % painted.length].push(macroUv(boxUv(part.index ? part.toNonIndexed() : part, PLATING_TILE), r.range(0, 1)));
  };
  const steel: THREE.BufferGeometry[] = [];
  const frame = (...parts: THREE.BufferGeometry[]) => steel.push(...parts.map((part) => noUv(part.index ? part.toNonIndexed() : part)));
  const bare: THREE.BufferGeometry[] = [];
  /** A cylinder of `radius` and `long` along the spine, its middle at (x, y, z). */
  const drum = (radius: number, long: number, x: number, y = 0, z = 0, fore = radius) => rotateZ(new THREE.CylinderGeometry(radius, fore, long, 28), -Math.PI / 2).translate(x, y, z);

  // the spine: an open girder with the feed line running through it
  frame(...lattice(new THREE.Vector3(S, GIRDER, GIRDER), GIRDER_STEP));
  paint(1, drum(34, S * 2, 0));
  box(new THREE.Vector3(), new THREE.Vector3(S, GIRDER, GIRDER));

  // the cargo: four loads round the spine in every bay, a collar on the girder at either end of it
  for (let bay = 0; bay < kind.bays; bay++) {
    const x = -S + FIRST_BAY + bay * BAY_STEP;
    for (const end of [-1, 1]) paint(0, new THREE.BoxGeometry(40, GIRDER * 2 + 70, GIRDER * 2 + 70).translate(x + end * (LOAD.x - 60), 0, 0));
    for (const [k, [up, side]] of ROUND.entries()) {
      if (kind.dead && (bay * 4 + k) % 3) continue;
      const at = new THREE.Vector3(x, up * LOAD_OFF, side * LOAD_OFF);
      const half = up ? LOAD : new THREE.Vector3(LOAD.x, LOAD.z, LOAD.y);
      box(at, half.clone());
      const hoops = (stations: readonly number[], thick: number) => {
        for (const s of stations) for (const e of [-1, 1]) {
          frame(new THREE.BoxGeometry(thick, thick, half.z * 2).translate(at.x + s * half.x, at.y + e * half.y, at.z));
          frame(new THREE.BoxGeometry(thick, half.y * 2, thick).translate(at.x + s * half.x, at.y, at.z + e * half.z));
        }
      };
      if (kind.cargo === 'ore') {
        // a cage of rails and hoops, ore heaped in it as it fell, bulging between them
        bare.push(noUv(lumpy(new THREE.IcosahedronGeometry(1, 4), r, 0.16).scale(half.x * 1.02, half.y * 1.08, half.z * 1.08).translate(at.x, at.y, at.z)));
        hoops([-0.97, -0.5, 0, 0.5, 0.97], 18);
        for (const a of [-1, 1]) for (const b of [-1, 1]) frame(new THREE.BoxGeometry(half.x * 2, 18, 18).translate(at.x, at.y + a * half.y, at.z + b * half.z));
      } else if (kind.cargo === 'ice') {
        // two blocks as they were sawn and chipped, strapped down
        for (const e of [-1, 1]) {
          const long = r.range(0.42, 0.48) * half.x;
          const block = lumpy(new THREE.DodecahedronGeometry(1.25, 1), r, 0.2).scale(long, half.y * r.range(0.9, 1.04), half.z * r.range(0.9, 1.04));
          bare.push(noUv(block.translate(at.x + e * half.x * 0.5, at.y, at.z)));
        }
        hoops([-0.68, -0.32, 0.32, 0.68], 12);
      } else {
        // a long tank with domed ends, banded, a valve box on its outside
        const radius = Math.min(half.y, half.z) - 6;
        paint(kind.cargo === 'fuel' ? k : k >> 1, rotateZ(new THREE.CapsuleGeometry(radius, half.x * 2 - radius * 2, 8, 24), Math.PI / 2).translate(at.x, at.y, at.z));
        for (const s of [-0.5, 0, 0.5]) frame(drum(radius + 9, 26, at.x + s * half.x, at.y, at.z));
        paint(1, new THREE.BoxGeometry(110, up ? 50 : 70, up ? 70 : 50).translate(at.x + half.x * 0.25, at.y + up * radius, at.z + side * radius));
      }
      // what holds the load off the girder
      for (const e of [-0.6, 0.6]) frame(beam(new THREE.Vector3(x + e * half.x, up * GIRDER, side * GIRDER), new THREE.Vector3(x + e * half.x, up * (LOAD_OFF - LOAD.y * 0.6), side * (LOAD_OFF - LOAD.y * 0.6)), 34));
    }
  }

  // the crew's can: a pressure drum with a domed nose, a collar to dock at, an airlock on one flank, a dish on its boom
  const can = -S - 40;
  paint(0, drum(CAN_RADIUS, 330, can - 175, 0, 0));
  const dome = rotateZ(new THREE.SphereGeometry(CAN_RADIUS, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), Math.PI / 2);
  paint(1, dome.translate(can - 340, 0, 0), drum(CAN_RADIUS + 10, 36, can - 60), drum(CAN_RADIUS + 10, 36, can - 300), drum(70, 40, -S - CAB_HALF.x * 2 + 20), drum(130, 60, -S - 20, 0, 0, 170));
  paint(0, new THREE.BoxGeometry(120, 110, 60).translate(can - 175, -40, CAN_RADIUS + 10));
  const elbow = new THREE.Vector3(can - 90, -260, -260);
  frame(beam(new THREE.Vector3(can - 90, -130, -130), elbow, 22));
  const dish = new THREE.ConeGeometry(120, 46, 24, 1, true);
  paint(1, rotateZ(dish, -Math.PI / 2).translate(elbow.x - 30, elbow.y, elbow.z));
  box(new THREE.Vector3(-S - CAB_HALF.x, 0, 0), CAB_HALF.clone());
  const panes: Pane[] = [];
  for (let k = 0; k < 14; k++) {
    // a ring of portholes, none straight up or down
    const angle = ((k % 7) / 6 - 0.5) * 2 + (k < 7 ? 0 : Math.PI);
    const facing = new THREE.Vector3(0, sin(angle), cos(angle));
    // none behind the airlock
    if (k < 7 && Math.abs(angle) < 0.5) continue;
    panes.push({ at: facing.clone().multiplyScalar(CAN_RADIUS + 3).setX(can - 175), half: [26, 20], facing, lit: !kind.dead && r.nextFloat() < 0.75 });
  }
  root.add(litWindows(panes, 1.8));

  // the drive: four tanks round the girder's end, the engine's drum, its bells on a thrust frame
  const engine = S + 520;
  for (const [a, b] of FOUR_BELLS) {
    paint(a > 0 === b > 0 ? 0 : 1, new THREE.SphereGeometry(165, 24, 16).translate(S + 170, a * 1.1, b * 1.1));
    frame(beam(new THREE.Vector3(S - 60, a * 0.6, b * 0.6), new THREE.Vector3(engine - 150, a, b), 26));
  }
  paint(1, drum(250, 260, engine, 0, 0, 200), drum(262, 30, engine + 90));
  const throats: THREE.BufferGeometry[] = [];
  for (const [y, z] of kind.bells) {
    paint(1, bell(BELL_RADIUS, BELL_LENGTH).translate(S + POD_HALF.x * 2, y, z));
    frame(drum(BELL_RADIUS * 0.7, 18, S + POD_HALF.x * 2 + 80, y, z));
    throats.push(noUv(rotateY(new THREE.CircleGeometry(BELL_RADIUS * 0.4, 20), Math.PI / 2).translate(S + POD_HALF.x * 2 + 30, y, z)));
    box(new THREE.Vector3(S + POD_HALF.x * 2 + BELL_LENGTH / 2, y, z), new THREE.Vector3(BELL_LENGTH / 2, BELL_RADIUS, BELL_RADIUS));
  }
  root.add(new THREE.Mesh(mergeGeometries(throats), new THREE.MeshBasicMaterial({ color: kind.dead ? 0x050404 : new THREE.Color(1, 0.5, 0.2).multiplyScalar(0.8) })));
  box(new THREE.Vector3(S + POD_HALF.x, 0, 0), POD_HALF.clone());

  // the radiators, edge on to the drive's heat: dark panels in frames, glowing a dull red while the reactor runs
  const panels: THREE.BufferGeometry[] = [];
  for (const [up, side] of ROUND.slice(4 - kind.radiators)) {
    const out = GIRDER + 30 + RADIATOR.reach / 2;
    const at = new THREE.Vector3(S - RADIATOR.before, up * out, side * out);
    const half = new THREE.Vector3(RADIATOR.long, up ? RADIATOR.reach / 2 : RADIATOR.thick, up ? RADIATOR.thick : RADIATOR.reach / 2);
    box(at, half.clone());
    panels.push(noUv(new THREE.BoxGeometry(half.x * 2 - 20, half.y * 2, half.z * 2).translate(at.x, at.y, at.z)));
    for (const e of [-1, 1]) frame(new THREE.BoxGeometry(20, up ? half.y * 2 + 60 : 24, up ? 24 : half.z * 2 + 60).translate(at.x + e * half.x, at.y - up * 30, at.z - side * 30));
    for (const e of [-1, 0, 1]) frame(new THREE.BoxGeometry(half.x * 2, up ? 14 : 22, up ? 22 : 14).translate(at.x, at.y + up * e * half.y, at.z + side * e * half.z));
  }
  const worn = surfaced(industrialSurface(CABLE_SEED), 0.8);
  root.add(new THREE.Mesh(boxUv(mergeGeometries(panels), 200), new THREE.MeshStandardMaterial({ ...worn, color: 0x3a302c, emissive: kind.dead ? 0x000000 : 0x1c0502 })));

  // lamps along the girder, a red beacon at each end
  const lamps: THREE.BufferGeometry[] = [];
  for (let x = -S + 60; x < S; x += BAY_STEP / 2) for (const [a, b] of [[1, 1], [-1, -1]]) lamps.push(noUv(new THREE.BoxGeometry(30, 20, 20).translate(x, a * (GIRDER + 8), b * (GIRDER + 8))));
  const beacons = [-S - 60, S + 380].flatMap((x) => [-1, 1].map((e) => noUv(new THREE.SphereGeometry(22, 8, 6).translate(x, e * (x < 0 ? CAN_RADIUS + 10 : 255), 0))));

  if (kind.winch) {
    // four arms round the can, bent in at the tips, to hold what is not theirs by right
    for (const [a, b] of FOUR_BELLS) {
      const [y, z] = [Math.sign(a), Math.sign(b)];
      const points = [[-S + 60, 100], [-S - 160, 330], [-S - 760, 300], [-S - 900, 170]].map(([x, out]) => new THREE.Vector3(x, y * out, z * out));
      for (let k = 0; k + 1 < points.length; k++) paint(k, beam(points[k], points[k + 1], 54 - k * 10));
      frame(new THREE.SphereGeometry(44, 12, 8).translate(points[1].x, points[1].y, points[1].z), new THREE.SphereGeometry(36, 12, 8).translate(points[2].x, points[2].y, points[2].z));
      box(new THREE.Vector3(-S - 480, y * 300, z * 300), new THREE.Vector3(420, 50, 50));
    }
    // the winch on the stern: a drum across the hull in its frame, wound with cable, hazard lamps on its cheeks
    paint(0, rotateX(new THREE.CylinderGeometry(160, 160, 500, 16), Math.PI / 2).translate(WINCH.x, WINCH.y, WINCH.z));
    const wound = rotateX(new THREE.CylinderGeometry(170, 170, 380, 24, 1, true), Math.PI / 2).translate(WINCH.x, WINCH.y, WINCH.z);
    // the cable in oily, scuffed steel (see industrialSurface), laid round the drum and along it
    tiledUv(wound, 2 * Math.PI * 170, 380, CABLE_TILE);
    root.add(new THREE.Mesh(wound, new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(CABLE_SEED), 0.6), color: 0x2a2826 })));
    for (const side of [-1, 1]) {
      paint(0, new THREE.BoxGeometry(260, 360, 30).translate(WINCH.x, WINCH.y - 60, side * 270));
      lamps.push(noUv(new THREE.SphereGeometry(26, 8, 6).translate(WINCH.x, WINCH.y + 140, side * 270)));
    }
    box(WINCH.clone(), new THREE.Vector3(160, 160, 250));
  }

  for (const [k, parts] of painted.entries()) root.add(new THREE.Mesh(mergeGeometries(parts), patchedPlating(kind.paints[k].key, { ...kind.paints[k], even: 0.7 })));
  root.add(new THREE.Mesh(boxUv(mergeGeometries(steel), 200), new THREE.MeshStandardMaterial({ ...worn, color: 0x8a8680 })));
  if (kind.cargo === 'ore' || kind.cargo === 'ice') root.add(new THREE.Mesh(boxUv(mergeGeometries(bare), 300), new THREE.MeshStandardMaterial({ ...CARGO[kind.cargo], flatShading: true })));
  const light = (parts: THREE.BufferGeometry[], red: number, green: number, blue: number) => root.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color: new THREE.Color(red, green, blue).multiplyScalar(kind.dead ? 0.03 : 3), toneMapped: false })));
  light(lamps, 1, 0.62, 0.15);
  light(beacons, 1, 0.12, 0.08);
  const made = { root, boxes };
  built.set(kind, made);
  return made;
}

/** Whether a sphere touches the tug posed by `pose` (see touchBarge). */
export function touchTug(pose: Pose, position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
  return touchHull(tug().boxes, pose, position, radius, normal);
}

/** How far along a beam the tug posed by `pose` stops it (see rayBarge). */
export function rayTug(pose: Pose, origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
  return rayHull(tug().boxes, pose, origin, direction, max);
}

/** Whether a sphere touches the barge posed by `pose`: moves it out and sets the outward `normal` (see world/boxes). */
export function touchBarge(pose: Pose, position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
  return touchHull(barge().boxes, pose, position, radius, normal);
}

/** How far along a beam the barge posed by `pose` stops it, nearer than `max`; null when it does not. */
export function rayBarge(pose: Pose, origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
  return rayHull(barge().boxes, pose, origin, direction, max);
}
