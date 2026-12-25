import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ, setFromAxisAngle } from '../detthree';
import { Randomizer } from '../random';
import { type HullBox, type Pose, rayHull, touchHull } from './boxes';
import { beam, bell } from './barge';
import { lattice, macroUv, noUv, patchedPlating, PLATING_TILE, wrapped } from './boneyard';
import { tube } from './fittings';
import { load, type LoadSpot } from './load';
import { paint } from './worldship';
import { boxUv, industrialSurface, surfaced, unindexed } from '../view/surfaces';
import { litWindows, type Pane } from '../view/windows';

/**
 * Patience, Captain Hedda Kroll's ore hauler (docs/campaign/STORY.md, section 7): a spaceship
 * strung along her drive's line: the bridge at the bow under its nose of windows, the ring
 * habitat turning on its hub, 600 m of ore bins in their saddles on both sides of an open girder,
 * their mouths heaped with ore under bars, the workshop under it with the clamp the Magpie docks
 * in, and at the stern the fuel's spheres, the radiators and the drive's three bells. Old and
 * worked hard: every part in the yards' patched plating (see world/boneyard, patchedPlating), the
 * bins each in the paint of the yard that last mended them, one of them gone, its saddle empty. Built in code in its own frame (the bow towards
 * -x, up +y), drawn as one group, solid as boxes (see touchPatience).
 */

/** Its parts' sizes (units; 1 m is 20): the spine's half length and radius, the bins' radius, half length and spacing along the spine, how many stand on each side. */
const SPINE_HALF = 5600;
const SPINE_RADIUS = 120;
const BIN_RADIUS = 440;
const BIN_HALF = 600;
const BIN_STEP = 1500;
const BINS = 7;
const BIN_FIRST = -4200;
/** The bin left out on the port side (its yard had nothing to mend it with). */
const BIN_GONE = 4;
const BIN_Z = SPINE_RADIUS + BIN_RADIUS;
/** The ring habitat: where it stands on the spine, its radius and its tube's. */
const RING_X = -5200;
const RING_RADIUS = 1100;
const RING_TUBE = 160;
/** The bridge at the bow: its radius, half length and middle. */
const BRIDGE_RADIUS = 360;
const BRIDGE_HALF = 400;
const BRIDGE_X = -6000;
/** The workshop under the spine, and the clamp beneath it. */
const SHOP_RADIUS = 300;
const SHOP_HALF = 800;
const SHOP_X = -1500;
const SHOP_Y = -BIN_RADIUS - SHOP_RADIUS - 20;
/** Where the Magpie's clamp holds a hull, under the workshop (in Patience's frame). */
export const CLAMP = new THREE.Vector3(SHOP_X, SHOP_Y - SHOP_RADIUS - 420, 0);
/** The drive section at the stern and its three bells. */
const DRIVE_RADIUS = 600;
const DRIVE_HALF = 700;
const DRIVE_X = SPINE_HALF + DRIVE_HALF - 200;
const BELL_RADIUS = 260;
const BELL_LENGTH = 500;
/** The radiators at the stern, edge on to the drive: how far along the spine from their middle, from where to where out from it, half their thickness. */
const RADIATOR = { x: 5950, long: 420, from: 640, to: 1500, thick: 14 };
/** A bin's mouth, through which the ore is loaded and let out: its middle's angle over the level and half its width (rad). */
const MOUTH = 1.15;
const MOUTH_HALF = 0.5;
/** Patience's own seed: the bins' paints, its windows, its name's weathering. */
const PATIENCE_SEED = 921;

/** The paints of the yards that mended its parts: a seed of their plating, a tint, their stencils. */
const PAINTS = [
  { key: 'patience-ochre', seed: PATIENCE_SEED + 1, tint: 0xb39462, texts: ['ORE', 'BIN', 'NO STEP', 'PATIENCE', 'VESTA DRYDOCK'], even: 0.6 },
  { key: 'patience-rust', seed: PATIENCE_SEED + 2, tint: 0x9b6d50, texts: ['ORE', 'MAX 40 KT', 'PATIENCE', 'CERES YARD 4'], even: 0.6 },
  { key: 'patience-blue', seed: PATIENCE_SEED + 3, tint: 0x8291a0, texts: ['ORE', 'BIN', 'HYGIEA', 'PATIENCE'], even: 0.6 },
  { key: 'patience-grey', seed: PATIENCE_SEED + 4, tint: 0xb5b2aa, texts: ['PATIENCE', 'CREW 9', 'AIRLOCK', 'CLAMP', 'NO SMOKING'], even: 0.6 },
] as const;

/** A collider: a box of its hull (see world/boxes), in Patience's frame. */
type Collider = HullBox;

const X_AXIS = new THREE.Vector3(1, 0, 0);

/** The two flat planes of a flank's lettering (see world/worldship, paint) bent round the bins they lie on: `radius` out from the bins' lines at ±`z`, each plane in strips up its height. */
function bentLettering(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, radius: number, z: number): THREE.BufferGeometry {
  const strips = [0, 1].map((flank) => {
    const strip = new THREE.PlaneGeometry(1, 1, 1, 12);
    const [to, print] = [strip.getAttribute('position'), strip.getAttribute('uv')];
    // three.js's plane: its corners top left, top right, bottom left
    const [a, b, c] = [flank * 4, flank * 4 + 1, flank * 4 + 2];
    for (let i = 0; i < to.count; i++) {
      const [across, down] = [to.getX(i) + 0.5, 0.5 - to.getY(i)];
      const angle = (position.getY(a) + (position.getY(c) - position.getY(a)) * down) / radius;
      to.setXYZ(i, position.getX(a) + (position.getX(b) - position.getX(a)) * across, radius * sin(angle), (flank ? -1 : 1) * (z + radius * cos(angle)));
      print.setXY(i, uv.getX(a) + (uv.getX(b) - uv.getX(a)) * across, uv.getY(a) + (uv.getY(c) - uv.getY(a)) * down);
    }
    strip.computeVertexNormals();
    return strip;
  });
  return mergeGeometries(strips);
}

/** Patience as built once: the group drawn, the boxes it collides as. */
let built: { root: THREE.Group; colliders: Collider[] } | null = null;

/** Patience's model and colliders, built at its first use. */
export function patience(): { root: THREE.Group; colliders: readonly Collider[] } {
  if (built) return built;
  const r = new Randomizer(PATIENCE_SEED);
  const root = new THREE.Group();
  const colliders: Collider[] = [];
  const box = (center: THREE.Vector3, half: THREE.Vector3, turn = new THREE.Quaternion()) => colliders.push({ center, half, turn });
  // the hull's parts by their paint and the bare steel between them, each one mesh in the end
  const painted: THREE.BufferGeometry[][] = PAINTS.map(() => []);
  const plated = (look: number, ...parts: THREE.BufferGeometry[]) => painted[look].push(...parts.map((part) => macroUv(boxUv(unindexed(part), PLATING_TILE), r.range(0, 1))));
  const round = (look: number, part: THREE.BufferGeometry, radius: number, along: number) => macroUv(painted[look][painted[look].push(wrapped(part, radius, along)) - 1], r.range(0, 1));
  const steel: THREE.BufferGeometry[] = [];
  const frame = (...parts: THREE.BufferGeometry[]) => steel.push(...parts.map((part) => noUv(unindexed(part))));
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /** A point round the spine's line (or a line beside it, `y`, `z`): `radius` out at `angle` over the level. */
  const about = (x: number, radius: number, angle: number, y = 0, z = 0) => at(x, y + radius * sin(angle), z + radius * cos(angle));
  /** An open drum along x, tapering to `fore` at its end towards the bow; its plates laid round it. */
  const shell = (look: number, radius: number, half: number, x: number, y: number, z: number, fore = radius) => round(look, rotateZ(new THREE.CylinderGeometry(fore, radius, half * 2, 32, 1, true), Math.PI / 2).translate(x, y, z), radius, half * 2);
  /** A disc across x: a drum's end, facing the bow (-1) or the stern (1). */
  const cap = (look: number, radius: number, x: number, y: number, z: number, end: number) => plated(look, rotateY(new THREE.CircleGeometry(radius, 32), (end * Math.PI) / 2).translate(x, y, z));
  /** A hoop of steel round a drum. */
  const hoop = (radius: number, thick: number, x: number, y = 0, z = 0) => frame(rotateY(new THREE.TorusGeometry(radius, thick, 6, 36), Math.PI / 2).translate(x, y, z));
  const solid = (radius: number, half: number, x: number, y: number, z: number) => box(at(x, y, z), at(half, radius, radius));
  const lamps: THREE.BufferGeometry[] = [];
  const lamp = (where: THREE.Vector3, size = 26) => lamps.push(noUv(new THREE.BoxGeometry(size, size, size).translate(where.x, where.y, where.z)));

  // the spine: an open girder, the feed lines and a walkway's tube inside it
  frame(...lattice(at(SPINE_HALF, SPINE_RADIUS, SPINE_RADIUS), 300));
  shell(3, 46, SPINE_HALF, 0, 0, 0);
  for (const [y, z] of [[62, 50], [62, -50], [-66, 0]]) frame(tube(at(-SPINE_HALF, y, z), at(SPINE_HALF, y, z), 16, 8));
  solid(SPINE_RADIUS, SPINE_HALF, 0, 0, 0);

  // the bins on both flanks, each a drum open along its mouth, the ore heaped in it under bars; the gone one's saddle left empty
  const ore: LoadSpot[] = [];
  for (let i = 0; i < BINS; i++) {
    const x = BIN_FIRST + i * BIN_STEP;
    plated(3, new THREE.BoxGeometry(120, SPINE_RADIUS * 2 + 70, SPINE_RADIUS * 2 + 70).translate(x - 380, 0, 0), new THREE.BoxGeometry(120, SPINE_RADIUS * 2 + 70, SPINE_RADIUS * 2 + 70).translate(x + 380, 0, 0));
    for (const side of [-1, 1]) {
      const z = side * BIN_Z;
      // the angle over the level, outward from the spine
      const out = (radius: number, angle: number, along: number) => at(along, radius * sin(angle), z + side * radius * cos(angle));
      for (const along of [x - 380, x + 380]) for (const up of [-1, 1]) frame(beam(at(along, up * SPINE_RADIUS, side * SPINE_RADIUS), out(BIN_RADIUS + 14, up * 2.3, along), 44), beam(out(BIN_RADIUS + 14, up * 2.3, along), out(BIN_RADIUS + 14, up * 1.75, along), 40));
      if (side < 0 && i === BIN_GONE) continue;
      const look = Math.floor(r.range(0, 3));
      // three.js counts a cylinder's angle from +z towards +x; turned along x it counts from +z upwards
      const mouth = side > 0 ? MOUTH : Math.PI - MOUTH;
      const wall = new THREE.CylinderGeometry(BIN_RADIUS - 24, BIN_RADIUS - 24, BIN_HALF * 2 - 120, 40, 1, true, mouth + MOUTH_HALF, Math.PI * 2 - MOUTH_HALF * 2);
      round(look, rotateZ(wall, Math.PI / 2).translate(x, 0, z), BIN_RADIUS, BIN_HALF * 2);
      for (const end of [-1, 1]) {
        const edge = x + end * (BIN_HALF - 60);
        // the end: a shallow cone to a hatch, ribs across it
        const cone = rotateZ(new THREE.CylinderGeometry(end < 0 ? 200 : BIN_RADIUS - 24, end < 0 ? BIN_RADIUS - 24 : 200, 60, 32, 1, true), Math.PI / 2);
        plated(look, cone.translate(edge + end * 30, 0, z));
        cap(3, 200, edge + end * 60, 0, z, end);
        hoop(200, 14, edge + end * 60, 0, z);
        for (let k = 0; k < 8; k++) frame(beam(about(edge + end * 8, BIN_RADIUS - 30, (k * Math.PI) / 4, 0, z), about(edge + end * 66, 190, (k * Math.PI) / 4, 0, z), 22));
      }
      for (const along of [-540, -270, 0, 270, 540]) hoop(BIN_RADIUS - 14, 14, x + along, 0, z);
      // the mouth's coaming, its bars, the ore under them
      for (const edge of [-1, 1]) frame(beam(out(BIN_RADIUS - 8, MOUTH + edge * MOUTH_HALF, x - BIN_HALF + 60), out(BIN_RADIUS - 8, MOUTH + edge * MOUTH_HALF, x + BIN_HALF - 60), 40));
      for (const share of [-0.33, 0.33]) frame(beam(out(BIN_RADIUS - 12, MOUTH + share * MOUTH_HALF, x - BIN_HALF + 60), out(BIN_RADIUS - 12, MOUTH + share * MOUTH_HALF, x + BIN_HALF - 60), 14));
      for (let k = 0; k < 3; k++) ore.push({ at: at(x + (k - 1) * 360, 0, z), half: at(270, BIN_RADIUS - 40, BIN_RADIUS - 40) });
      // smaller ones over them, up to the bars
      for (let k = 0; k < 8; k++) ore.push({ at: out(BIN_RADIUS * 0.62, MOUTH + (k % 2 ? 0.28 : -0.28), x + (k - 3.5) * 135), half: at(150, 130, 130) });
      solid(BIN_RADIUS, BIN_HALF, x, 0, z);
      lamp(out(BIN_RADIUS + 6, 0.35, x - BIN_HALF + 60), 22);
    }
  }

  // the ring habitat: sixteen modules collared to each other, on a hub and four spokes a lift runs in, stayed by cables
  const panes: Pane[] = [];
  const window = (where: THREE.Vector3, facing: THREE.Vector3, half: readonly [number, number], share: number) => panes.push({ at: where, half, facing, lit: r.nextFloat() < share });
  round(3, rotateY(new THREE.TorusGeometry(RING_RADIUS, RING_TUBE - 12, 20, 96), Math.PI / 2).translate(RING_X, 0, 0), RING_RADIUS, 2 * Math.PI * RING_TUBE);
  const segments = 16;
  for (let k = 0; k < segments; k++) {
    const angle = (k / segments) * Math.PI * 2;
    const turn = setFromAxisAngle(new THREE.Quaternion(), X_AXIS, angle);
    box(at(RING_X, RING_RADIUS * cos(angle), RING_RADIUS * sin(angle)), at(RING_TUBE, RING_TUBE, (Math.PI * RING_RADIUS) / segments + RING_TUBE / 2), turn);
    // a collar between two modules
    const seam = setFromAxisAngle(new THREE.Quaternion(), X_AXIS, angle + Math.PI / segments);
    plated(k % 3 ? 3 : k % 2, rotateX(new THREE.CylinderGeometry(RING_TUBE + 2, RING_TUBE + 2, 46, 20), Math.PI / 2).translate(0, RING_RADIUS, 0).applyQuaternion(seam).translate(RING_X, 0, 0));
    // the storeys' windows, towards the bow and the stern
    for (const face of [-1, 1]) for (const along of [-0.55, 0, 0.55]) {
      const where = angle + (along * Math.PI) / segments;
      window(at(RING_X + face * (RING_TUBE - 9), RING_RADIUS * cos(where), RING_RADIUS * sin(where)), at(face, 0, 0), [30, 17], 0.55);
    }
  }
  shell(3, 210, 170, RING_X, 0, 0);
  for (const end of [-1, 1]) {
    cap(3, 210, RING_X + end * 170, 0, 0, end);
    hoop(212, 16, RING_X + end * 150);
  }
  for (let k = 0; k < 4; k++) {
    const angle = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const [inner, outer] = [about(RING_X, 190, angle), about(RING_X, RING_RADIUS - RING_TUBE + 30, angle)];
    round(3, tube(inner, outer, 54, 14), 54, outer.distanceTo(inner));
    frame(tube(about(RING_X, 860, angle), about(RING_X, 940, angle), 86, 14), tube(about(RING_X, 200, angle), about(RING_X, 270, angle), 86, 14));
    for (const end of [-1, 1]) frame(tube(at(RING_X + end * 170, 0, 0), about(RING_X + end * 60, RING_RADIUS - RING_TUBE + 10, angle + Math.PI / 4), 9, 5));
  }

  // the bridge at the bow: a drum of two decks, a nose of ribs with the bridge's band of windows round it, a mast and a dish
  shell(3, BRIDGE_RADIUS - 10, BRIDGE_HALF, BRIDGE_X, 0, 0);
  const nose = BRIDGE_X - BRIDGE_HALF;
  shell(3, BRIDGE_RADIUS - 10, 70, nose - 70, 0, 0, 300);
  shell(0, 300, 40, nose - 180, 0, 0, 290);
  round(3, rotateZ(new THREE.SphereGeometry(290, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), Math.PI / 2).translate(nose - 220, 0, 0), 290, 200);
  cap(3, BRIDGE_RADIUS - 10, BRIDGE_X + BRIDGE_HALF, 0, 0, 1);
  for (const along of [nose, nose + 260, nose + 540, BRIDGE_X + BRIDGE_HALF - 10]) hoop(BRIDGE_RADIUS - 6, 13, along);
  frame(rotateZ(new THREE.CylinderGeometry(100, 120, 60, 20), Math.PI / 2).translate(nose - 340, 0, 0));
  for (let k = 0; k < 20; k++) {
    // none straight up or down, where a pane has no level edge
    const angle = ((k + 0.5) / 20) * Math.PI * 2;
    const facing = about(0, 1, angle);
    window(about(nose - 70, 330, angle), at(-0.38, facing.y, facing.z).normalize(), [58, 34], 0.85);
    if (k % 2) for (const along of [nose + 130, nose + 400]) window(about(along, BRIDGE_RADIUS - 7, angle), facing, [30, 18], 0.5);
  }
  solid(BRIDGE_RADIUS, BRIDGE_HALF, BRIDGE_X, 0, 0);
  box(at(nose - BRIDGE_RADIUS / 2, 0, 0), at(BRIDGE_RADIUS / 2, BRIDGE_RADIUS, BRIDGE_RADIUS));
  frame(tube(at(BRIDGE_X + 260, 340, 0), at(BRIDGE_X + 260, 760, 0), 12, 6), tube(at(BRIDGE_X + 260, 620, -90), at(BRIDGE_X + 260, 620, 90), 7, 5), tube(at(BRIDGE_X + 200, -330, 0), at(BRIDGE_X + 200, -520, 0), 20, 8));
  plated(3, rotateZ(new THREE.SphereGeometry(190, 24, 6, 0, Math.PI * 2, 0, 0.9), 2.2).translate(BRIDGE_X + 330, -480, 0));
  // an airlock on each flank
  for (const side of [-1, 1]) plated(0, new THREE.BoxGeometry(150, 170, 50).translate(BRIDGE_X + 190, 0, side * (BRIDGE_RADIUS - 6)));

  // the workshop under the spine, hung in frames, its door over the clamp lit from inside
  shell(1, SHOP_RADIUS - 8, SHOP_HALF - 40, SHOP_X, SHOP_Y, 0);
  for (const end of [-1, 1]) {
    const edge = SHOP_X + end * (SHOP_HALF - 40);
    plated(1, rotateZ(new THREE.CylinderGeometry(end < 0 ? 170 : SHOP_RADIUS - 8, end < 0 ? SHOP_RADIUS - 8 : 170, 40, 32, 1, true), Math.PI / 2).translate(edge + end * 20, SHOP_Y, 0));
    cap(3, 170, edge + end * 40, SHOP_Y, 0, end);
    for (const side of [-1, 1]) frame(beam(at(SHOP_X + end * 500, SHOP_Y + 200, side * 180), at(SHOP_X + end * 500, -SPINE_RADIUS, side * 100), 46));
  }
  for (const along of [-740, -370, 0, 370, 740]) hoop(SHOP_RADIUS - 2, 12, SHOP_X + along, SHOP_Y);
  for (const side of [-1, 1]) for (const along of [-560, -180, 180, 560]) window(about(SHOP_X + along, SHOP_RADIUS - 5, side > 0 ? 0.15 : Math.PI - 0.15, SHOP_Y), about(0, 1, side > 0 ? 0.15 : Math.PI - 0.15), [46, 26], 0.7);
  solid(SHOP_RADIUS, SHOP_HALF, SHOP_X, SHOP_Y, 0);
  // the clamp: two arms down from the workshop, a jaw at the foot of each, floods on the cradle between them
  for (const side of [-1, 1]) {
    const arm = at(CLAMP.x + side * 500, SHOP_Y - SHOP_RADIUS - 210, 0);
    frame(...lattice(at(38, 214, 38), 90).map((part) => part.translate(arm.x, arm.y, arm.z)));
    plated(0, new THREE.BoxGeometry(76, 90, 150).translate(arm.x, arm.y - 165, 0), new THREE.BoxGeometry(110, 60, 130).translate(arm.x, arm.y + 190, 0));
    frame(tube(at(arm.x - side * 30, arm.y + 150, 0), at(arm.x - side * 36, arm.y - 120, 0), 15, 8));
    box(arm, at(40, 210, 40));
    lamp(at(arm.x - side * 70, arm.y + 150, 40), 30);
    lamp(at(arm.x - side * 70, arm.y + 150, -40), 30);
  }

  // the drive: the fuel's spheres round the girder's end, the engine's drum on its thrust frame, three bells
  const engine = DRIVE_X + DRIVE_HALF;
  for (let k = 0; k < 4; k++) {
    const angle = (k / 4) * Math.PI * 2 + Math.PI / 4;
    for (const along of [DRIVE_X - 470, DRIVE_X + 20]) {
      const middle = about(along, 350, angle);
      round(k % 2 ? 3 : 0, new THREE.SphereGeometry(235, 28, 18).translate(middle.x, middle.y, middle.z), 235, Math.PI * 235);
      hoop(238, 10, along, middle.y, middle.z);
      frame(beam(about(along, 60, angle), middle, 50));
    }
    frame(beam(about(DRIVE_X - DRIVE_HALF, 150, angle), about(engine - 420, 540, angle), 40));
  }
  shell(1, 560, 170, engine - 250, 0, 0);
  shell(3, 470, 40, engine - 40, 0, 0, 560);
  cap(1, 560, engine - 420, 0, 0, -1);
  cap(3, 470, engine, 0, 0, 1);
  for (const along of [engine - 420, engine - 250, engine - 80]) hoop(562, 18, along);
  const throats: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * Math.PI * 2;
    const [y, z] = [300 * cos(angle), 300 * sin(angle)];
    round(1, bell(BELL_RADIUS, BELL_LENGTH).translate(engine, y, z), BELL_RADIUS, BELL_LENGTH);
    hoop(BELL_RADIUS * 0.86, 14, engine + BELL_LENGTH * 0.55, y, z);
    hoop(BELL_RADIUS, 10, engine + BELL_LENGTH - 8, y, z);
    throats.push(noUv(rotateY(new THREE.CircleGeometry(BELL_RADIUS * 0.4, 20), Math.PI / 2).translate(engine + 40, y, z)));
    box(at(engine + BELL_LENGTH / 2, y, z), at(BELL_LENGTH / 2, BELL_RADIUS, BELL_RADIUS));
  }
  solid(DRIVE_RADIUS, DRIVE_HALF, DRIVE_X, 0, 0);
  // the radiators over and under the drive: dark panels in frames, glowing a dull red while the reactor runs
  const panels: THREE.BufferGeometry[] = [];
  for (const up of [-1, 1]) {
    const middle = (up * (RADIATOR.from + RADIATOR.to)) / 2;
    const reach = (RADIATOR.to - RADIATOR.from) / 2;
    box(at(RADIATOR.x, middle, 0), at(RADIATOR.long, reach, RADIATOR.thick));
    for (let k = 0; k < 4; k++) panels.push(noUv(new THREE.BoxGeometry(RADIATOR.long / 2 - 22, reach * 2 - 30, RADIATOR.thick).translate(RADIATOR.x + ((k - 1.5) * RADIATOR.long) / 2, middle, 0)));
    for (let k = 0; k < 5; k++) frame(new THREE.BoxGeometry(20, reach * 2 + 420, 26).translate(RADIATOR.x + ((k - 2) * RADIATOR.long) / 2, middle - up * 210, 0));
    for (const e of [-1, 0, 1]) frame(new THREE.BoxGeometry(RADIATOR.long * 2, 18, 30).translate(RADIATOR.x, middle + e * reach, 0));
  }

  // each paint one mesh, the bare steel, the ore, the panels
  painted.forEach((parts, look) => root.add(new THREE.Mesh(mergeGeometries(parts), patchedPlating(PAINTS[look].key, PAINTS[look]))));
  const worn = surfaced(industrialSurface(PATIENCE_SEED), 0.8);
  root.add(new THREE.Mesh(boxUv(mergeGeometries(steel), 200), new THREE.MeshStandardMaterial({ ...worn, color: 0x8a8680 })));
  root.add(...load('ore', ore, r));
  root.add(new THREE.Mesh(boxUv(mergeGeometries(panels.map(unindexed)), 200), new THREE.MeshStandardMaterial({ ...worn, color: 0x3a302c, emissive: 0x1c0502 })));
  root.add(new THREE.Mesh(mergeGeometries(throats), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.5, 0.2).multiplyScalar(0.8) })));
  // its name and registry on the foremost bins' flanks (see view/lettering), bent round them
  const name = paint({ name: 'PATIENCE', registry: 'MV 0921' }, PATIENCE_SEED, BIN_FIRST, 0, 0, BIN_HALF * 1.8);
  const letters = bentLettering(name.geometry.getAttribute('position'), name.geometry.getAttribute('uv'), BIN_RADIUS + 2, BIN_Z);
  name.geometry = letters;
  root.add(name, litWindows(panes, 1.8));
  // work lamps along the girder, red beacons at bow and stern
  for (let x = -SPINE_HALF + 900; x < SPINE_HALF; x += BIN_STEP) for (const up of [-1, 1]) lamp(at(x, up * (SPINE_RADIUS + 10), 0));
  const light = (parts: THREE.BufferGeometry[], color: THREE.Color) => root.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color: color.multiplyScalar(3), toneMapped: false })));
  light(lamps, new THREE.Color(1, 0.62, 0.15));
  light([at(BRIDGE_X + 260, 770, 0), at(RADIATOR.x, RADIATOR.to + 20, 0), at(RADIATOR.x, -RADIATOR.to - 20, 0)].map((where) => new THREE.SphereGeometry(24, 8, 6).translate(where.x, where.y, where.z)), new THREE.Color(1, 0.12, 0.08));
  built = { root, colliders };
  return built;
}

/**
 * Whether a sphere of `radius` at `position` touches Patience, posed by `pose` (its world
 * matrix's position and turn): moves the sphere out of the box it touches and sets the outward
 * `normal` (both in the world), as the rings' housings do (see touchRing).
 */
export function touchPatience(pose: Pose, position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
  return touchHull(patience().colliders, pose, position, radius, normal);
}

/** How far along a beam Patience, posed by `pose`, stops it, nearer than `max`; null when it does not. */
export function rayPatience(pose: Pose, origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
  return rayHull(patience().colliders, pose, origin, direction, max);
}
