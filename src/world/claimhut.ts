import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateX, rotateZ, setFromAxisAngle } from '../detthree';
import { Randomizer } from '../random';
import { deadInterceptor, TILE } from '../ship/models';
import type { Surface } from '../view/contact';
import { paneGlass } from '../view/glass';
import { boxUv, surfaced, type Wear, wornSurface } from '../view/surfaces';
import { radialTexture } from '../view/textures';
import { lattice, macroUv, noUv, patchedPlating, PLATING_TILE } from './boneyard';
import { cladUv, painted } from './cladding';
import { Clutter, coatOnHook, crate, jerrycan, mugs, plates, shelfFill, toolbox } from './clutter';
import { box, deckPlate, FURNITURE_TILE, joined, laid, lampshade, paintedSteel, pipeRun, placed, roomSteel, tube, tubeRun, type Wall, wallTrim } from './fittings';
import { fit, Fixtures } from './fixtures';
import { hangLamps, type Lamp } from './lamps';
import { sparks } from './sparks';
import { RISE, VESTA_FALL, VESTA_GROUND } from './vesta';

/**
 * Osk's claim on Vesta, where chapter 2 begins (docs/campaign/STORY.md, "How a chapter begins"):
 * a miner's hut on stilts on the flank of the peak, his derrick eighty meters before its window,
 * and over the derrick somebody's ship, which cuts its four legs one after the other and lifts it
 * away on two cables. He stands at the window with his coffee and his back to it.
 *
 * Built in the hut's own frame (its floor's middle at the origin, y up, the window's wall at -z),
 * turned so the window looks down along the flank and the low sun lights what stands before it;
 * everything that moves a function of the film's time, so it plays alike every time.
 */
const SEED = 5311;

/** Where the hut stands: on the flank beside the claims, past their last boulder, its floor STILTS over the ground. */
const AT = { x: -30000, z: 70000 } as const;
const STILTS = 56;
export const CLAIM_HUT = new THREE.Vector3(AT.x, VESTA_GROUND + RISE * AT.x + STILTS, AT.z);
/** How the hut is turned about y (rad). */
const TURN = (5 * Math.PI) / 6;
const turned = setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), TURN);
/** A point of the hut's frame in the world. */
export const inClaimHut = (at: THREE.Vector3) => at.clone().applyQuaternion(turned).add(CLAIM_HUT);
/** A turn about y in the hut's frame, in the world. */
export const facingInHut = (angle: number) => angle + TURN;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The ground under (x, z) of the hut's frame (units, in its frame). */
export const groundAt = (x: number, z: number) => RISE * (x * cos(TURN) + z * sin(TURN)) - STILTS;

/** The hut's inner half extents (units: 5.6 m long, 4 m deep, 2.5 m high). */
const HALF = v(56, 25, 40);
/** The window in its far wall: from edge to edge, from sill to head. */
export const WINDOW = { from: -26, to: 40, sill: 13, head: 43 } as const;

/** Where he stands, and where his head is. */
export const OSK_SPOT = v(-13, 0, -14);
export const OSK_HEAD = v(OSK_SPOT.x, 33.5, OSK_SPOT.z);

/** The derrick: its middle on the ground before the window, half as wide at its feet as `foot`, its legs joining the mast at `knee` over the ground, `high` all over (units, 17 m). */
const DERRICK = { x: 300, z: -1600, foot: 62, top: 24, knee: 120, high: 345 } as const;
export const RIG = v(DERRICK.x, groundAt(DERRICK.x, DERRICK.z), DERRICK.z);
/** How far the ship hangs over it, and how long the cables are to its belly (units). */
const OVER = 430;
const CABLE = 405;
/** How high over the ground its legs are cut (units, 1.6 m). */
const CUT = 32;

/** What happens when (s of the film): one leg after the other is cut through, then it goes. */
export const CUTS = [1.9, 3.5, 5.6, 7.3] as const;
const CUTTING = 1.5;
export const LIFTED = 7.9;
/** The film's cuts: from the derrick's foot into the hut, back to the foot as the rig goes, and to his face. */
export const OUTSIDE = 3.6;
export const TORN = 7.4;
export const TURNS = 10.4;

/**
 * The film's cameras in the hut's frame. They stand still while things happen, and the one that
 * moves tells something: low at the derrick's foot, the leg cut through in front and the ship
 * hanging over it all; inside, from the strokes on the wall, a rig each, to him and his coffee, the
 * cuts flashing in the window behind his back; at the foot again, the rig torn up out of the picture
 * and its stumps left; and before the window, his face, as he calls for the Host.
 */
export const CLAIM_HUT_EYES: readonly { seconds: number; from: Triple; to?: Triple; at: Triple; atTo?: Triple }[] = [
  { seconds: OUTSIDE, from: [RIG.x + 150, groundAt(RIG.x + 150, RIG.z + 330) + 9, RIG.z + 330], at: [RIG.x + 10, RIG.y + 270, RIG.z] },
  { seconds: TORN - OUTSIDE, from: [-36, 27, 2], to: [4, 33, 13], at: [-43, 25, -40], atTo: [-1, 31, -20] },
  { seconds: TURNS - TORN, from: [RIG.x - 60, groundAt(RIG.x - 60, RIG.z + 270) + 8, RIG.z + 270], at: [RIG.x, RIG.y + 150, RIG.z] },
  { seconds: 9.2, from: [-6, 33.5, -34], at: [-13, 32, -14] },
];
type Triple = [number, number, number];
/** Whether he is at his coffee. */
export const sipping = (t: number) => (t > 4 && t < 5.8) || (t > TURNS + 3.2 && t < TURNS + 4.8);

/** How far up the derrick is at `t` (units): drawn up by the ship's drive, faster and faster (a third of a g over Vesta's pull). */
export const liftAt = (t: number) => 32 * Math.max(0, t - LIFTED) * Math.max(0, t - LIFTED);
/** How far it leans on what legs it has left (rad): it gives with every leg, and swings on its cables once it is free. */
export function leanAt(t: number): number {
  const gone = CUTS.filter((cut) => t > cut).length;
  const free = t - LIFTED;
  if (free > 0) return 0.05 * cos(free * 1.9) * (1 / (1 + 0.3 * free));
  return gone < 2 ? 0 : 0.012 * (gone - 1);
}
/** How hot a leg cut at `cut` glows at `t` (0 cold to 1 white-hot). */
export const heatAt = (t: number, cut: number) => (t < cut - CUTTING ? 0 : t < cut ? 1 : Math.max(0, 1 / (1 + 1.3 * (t - cut)) - 0.12));
/** Whether the lamp of the rig on his wall still burns: the rig's cable goes with it. */
export const rigLampAt = (t: number) => t < LIFTED + 0.35;

/** The table lamp's, warm over his breakfast. */
const LAMP = v(6, 41, 8);
const COUNTER_LAMP = v(-3, 47, -35);
const LAMPS: readonly Lamp[] = [{ at: [LAMP.x, LAMP.y - 1.5, LAMP.z], aim: [LAMP.x - 8, 0, LAMP.z - 9], color: 0xffc78c, level: 2.7, angle: 1.2, penumbra: 0.75, soft: 6, reach: 130, rank: 1, air: 1e-4 },
  // the tube over the counter, before the window's head: on his face once he turns round
  { at: [COUNTER_LAMP.x, COUNTER_LAMP.y - 1, COUNTER_LAMP.z], aim: [-12, 29, -14], color: 0xffe2b8, level: 2.8, angle: 1.15, penumbra: 0.8, soft: 6, reach: 90, rank: 0 },
];
const SURFACES: readonly Surface[] = [{ y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] }];

/** A wall `thick` at the depth `z` (its middle) with the window's hole in it, `x` half as wide, from `low` to `high`. */
const windowed = (x: number, low: number, high: number, z: number, thick: number): THREE.BufferGeometry[] => {
  const { from, to, sill, head } = WINDOW;
  return [
    box(from + x, high - low, thick, (from - x) / 2, (low + high) / 2, z),
    box(x - to, high - low, thick, (to + x) / 2, (low + high) / 2, z),
    box(to - from, sill - low, thick, (from + to) / 2, (low + sill) / 2, z),
    box(to - from, high - head, thick, (from + to) / 2, (head + high) / 2, z),
  ];
};

/** The hut from inside: a miner's one room, everything within reach, a stroke on the wall for every rig he lost. */
function inside(root: THREE.Group, steel: THREE.Material) {
  const { x: hx, y: hy, z: hz } = HALF;
  const top = hy * 2;
  root.add(laid([box(hx * 2, 3, hz * 2, 0, -1.5, 0)], deckPlate(SEED, 0x77736a), 60));
  const walls = [...windowed(hx, 0, top, -hz - 1.5, 3), box(hx * 2, top, 3, 0, hy, hz + 1.5), box(3, top, hz * 2 + 6, -hx - 1.5, hy, 0), box(3, top, hz * 2 + 6, hx + 1.5, hy, 0)];
  root.add(new THREE.Mesh(joined(walls.map((part) => cladUv(part, top))), painted({ seed: SEED, upper: [148, 132, 104], lower: [96, 62, 44], under: [104, 98, 88], line: 18 / top, smoke: 0.55, damp: 0.45 })));
  root.add(new THREE.Mesh(cladUv(box(hx * 2, 3, hz * 2, 0, top + 1.5, 0), top), painted({ seed: SEED + 1, upper: [132, 120, 98], lower: [132, 120, 98], under: [92, 88, 80], line: 0, smoke: 0.7, damp: 0.4, ceiling: true })));
  const left: Wall = { along: 'z', at: -hx, inward: 1, from: -hz, to: hz, height: top };
  const far: Wall = { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: top };
  const right: Wall = { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: top };
  const metal: THREE.BufferGeometry[] = [...wallTrim(left), ...wallTrim(right), ...pipeRun(left, 5, [1.1, 0.7])];

  // the window's frame, bolted on, and its middle bar
  const { from, to, sill, head } = WINDOW;
  const [cx, cy] = [(from + to) / 2, (sill + head) / 2];
  for (const y of [sill, head]) metal.push(box(to - from + 5, 2, 5, cx, y, -hz + 0.5));
  for (const x of [from, to]) metal.push(box(2, head - sill + 4, 5, x, cy, -hz + 0.5));
  for (let x = from + 4; x < to; x += 6.4) for (const y of [sill, head]) metal.push(rotateX(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 8), Math.PI / 2).translate(x, y, -hz + 3.2).toNonIndexed());

  // the counter under it: his stove, his pot, what he has to eat
  const wood = paintedSteel(SEED + 2, 0x6a4a34);
  root.add(laid([box(60, 11, 11, 18, 5.5, -hz + 6), box(62, 0.8, 12.4, 18, 11.4, -hz + 6.4)], wood, FURNITURE_TILE));
  const front: Wall = { along: 'x', at: -hz + 11.5, inward: 1, from: -12, to: 48, height: 11 };
  const fixtures = new Fixtures();
  for (const s of [-4, 10, 24, 38]) fixtures.door(front, s, 1.5, 12, 9, 1, 2);
  fixtures.cabinet(left, -8, 18, 13, 20);
  fixtures.run(left, [[-8, 38], [-8, top - 5]]);
  // the lock, in the wall towards the ladder
  fixtures.door(right, LOCK, 0.5, 20, 40, -1);
  fixtures.valve(right, LOCK, 22, 2.4);
  fixtures.box(far, -42, 33);
  fixtures.run(far, [[-42, 35], [-42, top - 4]]);
  fit(root, steel, [[fixtures, paintedSteel(SEED + 3, 0x6b5640)]]);
  // the pot on its plate, enamel, chipped
  const pot = new THREE.LatheGeometry([[0, 0], [1.9, 0], [2, 0.3], [1.6, 3.4], [1.2, 4.3], [1.3, 4.5], [0.4, 5], [0.35, 5.5], [0, 5.6]].map(([r, h]) => new THREE.Vector2(r, h)), 26).translate(30, 12.6, -hz + 6);
  root.add(laid([pot, tube(v(31.5, 14, -hz + 6), v(33.6, 16.4, -hz + 6), 0.32), ...tubeRun([v(28.4, 16, -hz + 6), v(26.6, 15.6, -hz + 6), v(26.7, 13.8, -hz + 6), v(28, 13.4, -hz + 6)], 0.22)], paintedSteel(SEED + 4, 0x39566b), 14));
  metal.push(box(7, 0.8, 7, 30, 12.2, -hz + 6));

  // the table behind him under the lamp, one plate, one stool
  root.add(laid([box(30, 1, 18, 8, 14.6, 12)], wood, FURNITURE_TILE));
  for (const x of [-5, 21]) for (const z of [5, 19]) metal.push(tube(v(x, 0, z), v(x, 14, z), 0.5));
  metal.push(tube(v(30, 0, 14), v(30, 8.6, 14), 0.8), new THREE.CylinderGeometry(4, 4.2, 0.5, 20).translate(30, 0.3, 14).toNonIndexed());
  root.add(laid([new THREE.CylinderGeometry(3.7, 3.7, 1.2, 24).translate(30, 9.2, 14)], paintedSteel(SEED + 5, 0x7c3a28), 12));

  const clutter = new Clutter();
  plates(clutter, [[4, 15.1, 12, 1]]);
  mugs(clutter, [[-2, 12, -hz + 6]], 'white');
  metal.push(box(34, 0.7, 7, -hx + 3.8, 31, 20), box(34, 0.7, 7, -hx + 3.8, 39, 20));
  shelfFill(clutter, 4, 36, 31.4, -hx, 7, 1, SEED + 6, true);
  coatOnHook(clutter, v(-hx, 38, -26), Math.PI / 2);
  toolbox(clutter, v(46, 0, 22), 0.4);
  jerrycan(clutter, v(48, 0, 6), -0.5);
  crate(clutter, v(-45, 0, 28), 0.15, 14, 11, 12, 'olive', ['OSK']);
  clutter.build(root);

  // the rigs he lost, a stroke of chalk each in fives, on the wall beside the window
  const chalk: THREE.BufferGeometry[] = [];
  const r = new Randomizer(SEED + 7);
  for (let k = 0; k < 13; k++) {
    const five = Math.floor(k / 5);
    const crossing = k % 5 === 4;
    // clear of where he stands before the wall
    const x = -53.5 + five * 5.9 + (crossing ? 1.6 : (k % 5) * 1.05) + r.range(-0.1, 0.1);
    chalk.push(rotateZ(new THREE.PlaneGeometry(0.28, crossing ? 6.4 : 5 + r.range(-0.4, 0.4)), crossing ? 1.05 : r.range(-0.08, 0.08)).translate(x, 24 + r.range(-0.2, 0.2), -hz + 0.12).toNonIndexed());
  }
  root.add(new THREE.Mesh(joined(chalk), new THREE.MeshStandardMaterial({ color: 0xb8b2a4, roughness: 1, metalness: 0 })));

  metal.push(tube(v(LAMP.x, LAMP.y + 2, LAMP.z), v(LAMP.x, top, LAMP.z), 0.14, 6));
  // the tube over the counter in its trough
  metal.push(box(26, 1.6, 4, COUNTER_LAMP.x, COUNTER_LAMP.y + 1.6, COUNTER_LAMP.z), box(1, 3, 1, COUNTER_LAMP.x - 9, top - 1, COUNTER_LAMP.z), box(1, 3, 1, COUNTER_LAMP.x + 9, top - 1, COUNTER_LAMP.z));
  root.add(new THREE.Mesh(tube(v(COUNTER_LAMP.x - 11, COUNTER_LAMP.y, COUNTER_LAMP.z), v(COUNTER_LAMP.x + 11, COUNTER_LAMP.y, COUNTER_LAMP.z), 0.6, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2b8).multiplyScalar(1.5), toneMapped: false })));
  const shade = lampshade(5, 3.6);
  shade.position.copy(LAMP);
  root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).translate(LAMP.x, LAMP.y - 0.9, LAMP.z), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(2), toneMapped: false })));
  root.add(new THREE.Mesh(joined(metal.map((part) => boxUv(part, 30))), steel));
}

/** Where the lock lies along the hut's side (units). */
const LOCK = 14;

/** The hut from outside: a module of patched plating on six stilts, a lock's steps at its side, a tank and a mast on its roof. */
function outside(root: THREE.Group, steel: THREE.Material) {
  const { x, z } = HALF;
  const top = HALF.y * 2;
  const [ox, oz] = [x + 6, z + 6];
  const shell = [...windowed(ox, -7, top + 6, -oz + 1.5, 3), box(ox * 2, top + 13, 3, 0, HALF.y - 0.5, oz - 1.5), box(3, top + 13, oz * 2 - 6, -ox + 1.5, HALF.y - 0.5, 0), box(3, top + 13, oz * 2 - 6, ox - 1.5, HALF.y - 0.5, 0), box(ox * 2 + 4, 3, oz * 2 + 4, 0, top + 7, 0), box(ox * 2, 3, oz * 2, 0, -7, 0)];
  const paint = { seed: SEED + 10, tint: 0xb08a5c, texts: ['CLAIM 11', 'OSK', 'KEEP OFF'], even: 0.6 };
  root.add(new THREE.Mesh(macroUv(joined(shell.map((part) => boxUv(part, PLATING_TILE / 4))), 0.3), patchedPlating('claim-hut', paint)));
  const legs: THREE.BufferGeometry[] = [];
  for (const px of [-ox + 5, 0, ox - 5])
    for (const pz of [-oz + 5, oz - 5]) {
      const foot = groundAt(px, pz);
      legs.push(tube(v(px, -6, pz), v(px, foot - 4, pz), 2.2, 10), new THREE.CylinderGeometry(6, 7, 3, 16).translate(px, foot + 0.5, pz).toNonIndexed());
    }
  for (const pz of [-oz + 5, oz - 5]) legs.push(tube(v(-ox + 5, -8, pz), v(0, groundAt(0, pz) + 6, pz), 0.9), tube(v(ox - 5, -8, pz), v(0, groundAt(0, pz) + 6, pz), 0.9));
  // the ladder down from the lock, his air on the roof, the mast with its lamp
  const lock = new Fixtures();
  const wall: Wall = { along: 'z', at: ox, inward: 1, from: -oz, to: oz, height: top };
  lock.door(wall, LOCK, 0.5, 20, 40, 1);
  lock.valve(wall, LOCK, 22, 2.4);
  fit(root, steel, [[lock, paintedSteel(SEED + 3, 0x6b5640)]]);
  // its lamp, on the sill and the ladder
  legs.push(box(2.4, 1.4, 9, ox + 1.2, 46, LOCK));
  root.add(new THREE.Mesh(box(1.6, 1, 7, ox + 1.4, 44.8, LOCK), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(1.8), toneMapped: false })));
  const porch = new THREE.PointLight(0xffc070, 900, 160, 2);
  porch.position.set(ox + 8, 42, LOCK);
  root.add(porch);
  const rung = groundAt(ox + 6, LOCK);
  for (const s of [-4, 4]) legs.push(tube(v(ox + 2, 4, 14 + s), v(ox + 16, rung, 14 + s), 0.7));
  for (let k = 1; k < 9; k++) legs.push(tube(v(ox + 2 + (14 * k) / 9, 4 + ((rung - 4) * k) / 9, 10), v(ox + 2 + (14 * k) / 9, 4 + ((rung - 4) * k) / 9, 18), 0.4, 6));
  legs.push(tube(v(-40, top + 8, 20), v(-40, top + 70, 20), 0.8), tube(v(-52, top + 56, 20), v(-28, top + 56, 20), 0.4));
  for (const pz of [-14, 6]) legs.push(rotateZ(new THREE.CapsuleGeometry(9, 40, 8, 20), Math.PI / 2).translate(18, top + 18, pz).toNonIndexed());
  root.add(new THREE.Mesh(joined(legs.map((part) => boxUv(part, 40))), steel));
}

/** The derrick over its cuts, everything the ship takes: the mast in a miner's yellow, its crown and wheel, the platform with the drill's drive, the upper halves of its legs. */
function derrick(steel: THREE.Material): THREE.Group {
  const rig = new THREE.Group();
  const yellow = paintedSteel(SEED + 20, 0x7a6236, ['OSK', 'CLAIM 11']);
  const { top, knee, high } = DERRICK;
  const mast = lattice(v(top, (high - knee) / 2, top), 48).map((part) => noUv(part).translate(0, (high + knee) / 2, 0));
  const legs = CORNERS.map(([sx, sz]) => tube(legAt(sx, sz, CUT + 1), legAt(sx, sz, knee + 6), 4, 10));
  const braces = CORNERS.map(([sx, sz], k) => {
    const [nx, nz] = CORNERS[(k + 1) % 4];
    return tube(legAt(sx, sz, 78), legAt(nx, nz, 78), 2);
  });
  rig.add(new THREE.Mesh(joined([...mast, ...legs, ...braces].map((part) => boxUv(noUv(part), FURNITURE_TILE))), yellow));
  const drive = [box(74, 5, 74, 0, knee, 0), box(30, 26, 24, -14, knee + 16, 0), new THREE.CylinderGeometry(12, 12, 22, 20).translate(16, knee + 14, 0).toNonIndexed(), tube(v(0, CUT + 6, 0), v(0, high - 14, 0), 3.4, 12), box(60, 8, 60, 0, high, 0), rotateX(new THREE.TorusGeometry(15, 2.4, 10, 28), 0).translate(0, high + 20, 0).toNonIndexed(), box(5, 24, 5, 0, high + 12, 8), box(5, 24, 5, 0, high + 12, -8)];
  for (const s of [-1, 1]) drive.push(tube(v(s * 37, knee + 2, -37), v(s * 37, knee + 20, -37), 0.9), tube(v(s * 37, knee + 2, 37), v(s * 37, knee + 20, 37), 0.9), tube(v(s * 37, knee + 20, -37), v(s * 37, knee + 20, 37), 0.9));
  rig.add(new THREE.Mesh(joined(drive.map((part) => boxUv(noUv(part), 40))), steel));
  // its work lamps under the platform and on the crown
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd6a0).multiplyScalar(1.7), toneMapped: false });
  rig.add(new THREE.Mesh(joined([box(6, 4, 2, 24, knee - 6, 37), box(6, 4, 2, -24, knee - 6, 37), box(5, 4, 5, 26, high + 6, 26)]), lit));
  // the two cables up to the ship
  rig.add(laid([tube(v(-22, high, 0), v(-60, high + CABLE, 0), 1.2, 6), tube(v(22, high, 0), v(60, high + CABLE, 0), 1.2, 6)], steel, 40));
  return rig;
}

/** How worn the ship over the derrick is. */
const HULL: Wear = { rust: 14, chips: 40, grime: 14, scratches: 60, seams: 0.5, stencils: ['NO STEP'], roughness: 0.75, metalness: 0.2 };

/** Its legs in the order they are cut: the one before the camera first. */
const CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
/** A leg's middle, `up` over the ground under the derrick's middle. */
const legAt = (sx: number, sz: number, up: number) => {
  const wide = DERRICK.foot + ((DERRICK.top - DERRICK.foot) * up) / DERRICK.knee;
  return v(sx * wide, up, sz * wide);
};

let built: THREE.Group | null = null;

/** Osk's claim, built the first time; its `userData.play` sets it to a moment of the film. */
export function claimHut(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const steel = roomSteel(SEED, 0x837a6c);
  inside(root, steel);
  outside(root, steel);
  const { from, to, sill, head } = WINDOW;
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(to - from, head - sill).translate((from + to) / 2, (sill + head) / 2, -HALF.z - 1), paneGlass({ color: 0x20262a, opacity: 0.08, reflection: 0.5, glint: 0.05 }));
  root.add(pane);

  // the lamp beside the window that says his rig is running
  // a small domed lens in its bezel, its light on the wall round it
  const running = new THREE.MeshBasicMaterial({ color: 0x2fc05a });
  root.add(new THREE.Mesh(rotateX(new THREE.SphereGeometry(0.55, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1), Math.PI / 2).translate(-42, 33, -HALF.z + 2.5), running));
  root.add(laid([rotateX(new THREE.CylinderGeometry(0.85, 0.95, 0.5, 28), Math.PI / 2).translate(-42, 33, -HALF.z + 2.3)], steel, 12));
  const says = new THREE.PointLight(0x2fc05a, 0, 14, 2);
  says.position.set(-42, 33, -HALF.z + 4.2);
  root.add(says);

  const rig = derrick(steel);
  rig.position.copy(RIG);
  root.add(rig);
  // what stays: four stumps and the pipe in its hole
  const stumps = CORNERS.map(([sx, sz]) => {
    const foot = groundAt(RIG.x + sx * DERRICK.foot, RIG.z + sz * DERRICK.foot) - RIG.y;
    return joined([tube(legAt(sx, sz, foot - 6), legAt(sx, sz, CUT), 4, 10), new THREE.CylinderGeometry(11, 13, 5, 16).translate(sx * DERRICK.foot, foot + 1, sz * DERRICK.foot)]);
  });
  root.add(laid([...stumps, tube(v(0, -10, 0), v(0, CUT - 6, 0), 3.4, 12)].map((part) => part.translate(RIG.x, RIG.y, RIG.z)), paintedSteel(SEED + 20, 0x7a6236, ['OSK', 'CLAIM 11']), FURNITURE_TILE));

  // each leg's cut: both its ends hot, the sparks off it, the light they throw
  const star = radialTexture([[0, 'rgba(255,250,235,1)'], [0.08, 'rgba(255,214,150,0.9)'], [0.25, 'rgba(255,140,50,0.28)'], [1, 'rgba(255,80,10,0)']]);
  const cuts = CORNERS.map(([sx, sz], k) => {
    const at = legAt(sx, sz, CUT).add(RIG);
    const metal = new THREE.MeshBasicMaterial({ toneMapped: false });
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(4.08, 4.08, 0.9, 24), metal);
    stub.position.copy(at).y -= 0.1;
    const end = new THREE.Mesh(new THREE.CylinderGeometry(4.08, 4.08, 0.9, 24), metal);
    end.position.copy(legAt(sx, sz, CUT + 1.1));
    rig.add(end);
    const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    glare.position.copy(at);
    const fan = sparks({ seed: SEED + 30 + k, fall: VESTA_FALL, starts: CUTS[k] - CUTTING, stops: CUTS[k] });
    fan.position.copy(at);
    root.add(stub, glare, fan);
    return { at, metal, stub, end, glare, fan, cut: CUTS[k] };
  });
  const flash = new THREE.PointLight(0xffb066, 0, 1200, 2);
  root.add(flash);

  // the ship over it, nose down the slope, its flood on the derrick
  const ship = laid([deadInterceptor('whole')], new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(SEED + 40, HULL), 2), vertexColors: true }), TILE / 2);
  ship.position.set(RIG.x, RIG.y + DERRICK.high + OVER, RIG.z);
  setFromAxisAngle(ship.quaternion, new THREE.Vector3(0, 1, 0), 0.7);
  root.add(ship);
  const flood = new THREE.SpotLight(0xdfe9ff, 0, 2600, 0.2, 0.7, 2);
  flood.position.set(RIG.x, RIG.y + DERRICK.high + 700, RIG.z);
  flood.target.position.copy(RIG);
  const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture([[0, 'rgba(255,255,255,1)'], [0.1, 'rgba(220,232,255,0.8)'], [0.35, 'rgba(150,185,255,0.18)'], [1, 'rgba(90,130,255,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  eye.position.copy(flood.position);
  eye.scale.setScalar(90);
  root.add(flood, flood.target, eye);
  hangLamps(root, LAMPS);

  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hot = [new THREE.Color(0.02, 0.015, 0.012), new THREE.Color(1.2, 0.16, 0.02), new THREE.Color(3, 1.9, 0.9)];
  root.userData.play = (t: number) => {
    const up = liftAt(t);
    rig.position.copy(RIG).y += up;
    setFromAxisAngle(rig.quaternion, UP_FLANK, leanAt(t));
    ship.position.y = RIG.y + DERRICK.high + OVER + up;
    flood.position.y = eye.position.y = ship.position.y - 60;
    flood.intensity = 1.5e6;
    flash.intensity = 0;
    for (const { at, metal, stub, end, glare, fan, cut } of cuts) {
      const heat = heatAt(t, cut);
      metal.color.copy(hot[0]).lerp(hot[1], Math.min(1, heat * 2)).lerp(hot[2], Math.max(0, heat * 2 - 1));
      stub.visible = end.visible = heat > 0;
      fan.material.uniforms.time.value = t;
      const burning = t > cut - CUTTING && t < cut;
      const flicker = still ? 0.8 : 0.65 + 0.35 * new Randomizer(SEED + Math.floor(t * 24)).nextFloat();
      // a glare while it is cut; after it the cut faces alone glow
      glare.visible = burning;
      glare.scale.setScalar(80 * flicker);
      if (!burning) continue;
      flash.position.copy(at).setZ(at.z + 12);
      flash.intensity = 60000 * flicker;
    }
    running.color.set(rigLampAt(t) ? 0x2fc05a : 0x140604);
    says.intensity = rigLampAt(t) ? 5 : 0;
  };
  placed(root, CLAIM_HUT, SURFACES);
  root.quaternion.copy(turned);
  root.updateMatrixWorld(true);
  return (built = root);
}

/** What the derrick tips about: across the way the window looks, so it leans to a side as he would see it. */
const UP_FLANK = new THREE.Vector3(0.35, 0, 1).normalize();
