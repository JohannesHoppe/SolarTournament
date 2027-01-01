import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import { blanketOver, type Lying, mattress, raisedPad, reclined, reclinedGeometry, SINK } from './bedding';
import { hewn, hewnFace } from './cladding';
import { wool } from './clinic';
import { bottles, cableCoils, cans, Clutter, crate, crateStack, dataBricks, deadRat, jerrycan, looseSheets, mop, sparkClock, sparkingCable, toolbox, tools } from './clutter';
import { box, deckPlate, FURNITURE_TILE, joined, laid, lampshade, paintedSteel, pipeRun, sagging, tube, tubeRun, upholstery, type Wall, wallTrim } from './fittings';
import { fit, Fixtures } from './fixtures';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { puddles } from './puddles';
import { type Hung, TUBE_LIGHT, tubeLamp } from './tubelamp';
import { DEPOT_LAYOUT } from './yard';
import type { Surface } from '../view/contact';
import { numberAspect, numberTexture } from '../view/lettering';
import { glintHeld } from '../view/skylight';
import { tickingTexture } from '../view/paper';
import { DECK_TILE, hazardSurface, industrialSurface, screenTexture, surfaced } from '../view/surfaces';

/**
 * Rask's couch cellar under the depot (docs/campaign/STORY.md, "The opening"): where he keeps the
 * bodies of the Hosts who owe him, and where the campaign begins, seen through the Host's own eyes
 * (see campaign/scenes, 'cellar'). What the Ministry's Host deck (world/couches) is in white
 * enamel, this is in scrap: a low hole hewn into Psyche's rock, propped with ribs of old hull, a
 * floor of tread plate with water standing on it, pipes along the walls that drip, two rows of
 * bunks welded of angle steel with an old vinyl mattress on each and a depot's blanket, a Host
 * asleep on every one but two: the Host's own, couch 14, its back raised, and the one across the
 * aisle, stripped since the last who lay there stopped paying. A bag on a hook feeds each of them,
 * an old screen says they live, their link's cables hang in bundles from the ceiling. One tube
 * lights the aisle, swaying. At the foot of couch 14 stands the box with the lever that throws a
 * Host onto the link. Built in its own frame (the floor's middle at the origin, y up, the rows
 * along x, couch 14 at the -z wall) and set at CELLAR in the world.
 */

/** Where the cellar lies: in the rock 200 m under the depot's tower. */
export const CELLAR = new THREE.Vector3(DEPOT_LAYOUT.cab.center.x, DEPOT_LAYOUT.cab.center.y - 8000, DEPOT_LAYOUT.cab.center.z);
/** The room's inner half extents (units: 9 m long, 6.2 m wide, 2.3 m high): room is a luxury, and nobody who pays for it is awake. */
const HALF = new THREE.Vector3(90, 23, 62);
/** The bunks along each wall: their middles along x (units, 2.2 m apart), their length out from the wall, width, and the mattress's top over the floor. */
const ALONG = [-66, -22, 22, 66] as const;
const BUNK = { length: 42, width: 17 } as const;
const PAD_TOP = 15.5;
/** Couch 14, the Host's own, in the -z row, and the stripped one right across from it. */
const OWN = 1;
/** A bunk's number, 13 to 20 round the room. */
const numberOf = (side: number, k: number) => (side < 0 ? 13 + k : 20 - k);
const SEED = 9310;

/** Where the Host's own hips lie, its head towards the wall. */
const OWN_HIPS = new THREE.Vector3(ALONG[OWN], PAD_TOP, -HALF.z + 23);
/** A point of the Host's own body (units: x across, y over the mattress, z from its hips towards its head, as if it lay flat) where its raised back holds it, in the room's frame. */
const ownAt = (x: number, y: number, z: number) => {
  const p = reclined(new THREE.Vector3(x, y, z));
  return new THREE.Vector3(OWN_HIPS.x - p.x, OWN_HIPS.y + p.y, OWN_HIPS.z - p.z);
};
const OWN_EYE = ownAt(0, 8.5, 14.5);
/** The Host's own eyes: where over the floor, and how high (units). */
export const CELLAR_HEAD = new THREE.Vector3(OWN_EYE.x, 0, OWN_EYE.z);
export const CELLAR_EYE = OWN_EYE.y;
/** How near they see (units, 10 cm): the wall is at the back of its head. */
export const CELLAR_NEAR = 2;
/** Where the people stand (units, the room's frame): Rask in the gap beside couch 14, bent over nobody, only far too close; Pim at its foot by the box with the lever. */
export const CELLAR_SPOTS = { rask: new THREE.Vector3(-5, 0, -26), pim: new THREE.Vector3(-37, 0, -3) } as const;
/** The box with the lever at the foot of couch 14, between the two (units: its middle, on its post). */
export const LEVER = new THREE.Vector3(-16, 25, -6);

/** The Hosts asleep: which side, which bunk, which figure; one lies on every bunk but the Host's own and the stripped one. */
const SLEEPING = ([-1, 1] as const).flatMap((side) => ALONG.flatMap((_, k) => (k === OWN ? [] : [{ side, k, figure: ((k + (side > 0 ? 1 : 0)) % 2 ? 'hostess' : 'host') as Lying }])));
/** Where a sleeper's hips lie (units, room frame), its head at the wall. */
const hipsOf = (side: number, k: number) => new THREE.Vector3(ALONG[k], PAD_TOP - SINK, side * (HALF.z - 23));
export const CELLAR_SLEEPERS: readonly { at: THREE.Vector3; facing: number; figure: string }[] = SLEEPING.map(({ side, k, figure }) => ({ at: hipsOf(side, k), facing: side > 0 ? Math.PI : 0, figure }));
/** The Host's own body on couch 14 (see world/bedding, ownBody). */
export const CELLAR_BODY = { at: OWN_HIPS.clone().setY(PAD_TOP - SINK), facing: 0, figure: 'own' };

/**
 * The cellar's light: the tube over the aisle, dead cold on whoever stands under it, its light
 * gone before it reaches the far bunks; a hand lamp hooked up over couch 14; a caged bulb by the door. The rest is what the old
 * screens over the heads throw, green, and the lever's box its amber.
 */
const TUBE: Hung = { hooks: new THREE.Vector3(-14, HALF.y * 2, 4), cord: 4, trough: 24, seed: SEED + 60 };
/** The hand lamp somebody hooked to the pipe over couch 14 to see what is wrong with whoever lies there: over the Host's right shoulder, down its body and into the faces of the two before it. */
const HAND_LAMP = { at: [ALONG[OWN] - 7, 39, -HALF.z + 9], aim: [ALONG[OWN] + 8, 22, -26] } as const;
const LAMPS: readonly Lamp[] = [
  { at: [TUBE.hooks.x, TUBE.hooks.y - TUBE.cord - 1.4, TUBE.hooks.z], aim: [TUBE.hooks.x, 0, TUBE.hooks.z - 8], color: TUBE_LIGHT, level: 1.7, angle: 1.3, penumbra: 0.6, soft: 7, reach: 220, rank: 1, air: 0.9e-4, wide: 0.35 },
  { at: HAND_LAMP.at, aim: HAND_LAMP.aim, color: 0xffc080, level: 1.9, angle: 0.85, penumbra: 0.7, reach: 150, rank: 0, air: 0.9e-4, wide: 0.3 },
  // the caged bulb in the ceiling before the lever, on whoever stands by it
  { at: [-26, HALF.y * 2 - 5, -27], aim: [-37, 31, -4], color: 0xffc080, level: 1.1, angle: 0.5, penumbra: 0.9, reach: 80, housing: { look: 'cage', off: 5 } },
  { at: [HALF.x - 6, 40, 0], aim: [HALF.x - 32, 16, 0], color: 0xff9a50, level: 1.9, angle: 1.0, penumbra: 0.8, reach: 110, rank: 2, housing: { look: 'cage', off: 6 } },
];
const SPILLS: readonly Spill[] = [
  ...([-1, 1] as const).flatMap((side) => ALONG.map((x): Spill => ({ at: [x + 3, 33, side * (HALF.z - 7)], color: 0x6fd8a0, level: 0.6, reach: 40 }))),
  // the lever's lamp, on the two beside it
  { at: [LEVER.x, LEVER.y + 4, LEVER.z - 6], color: 0xffa040, level: 0.5, reach: 42 },
];
const SURFACES: readonly Surface[] = [{ y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] }];

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

let built: THREE.Group | null = null;

/** The cellar, built the first time. */
export function cellar(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const r = new Randomizer(SEED);
  const { x: hx, y: hy, z: hz } = HALF;
  const top = hy * 2;
  const steel = glintHeld(new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(SEED), 0.6), color: 0x5a554c }), 0.5);

  // the hole: tread plate on the floor, the rock everywhere else, propped with ribs of old hull
  root.add(laid([box(hx * 2, 4, hz * 2, 0, -2, 0)], deckPlate(SEED, 0x8a857a), DECK_TILE));
  const rock = (length: number, height: number, turn: number, x: number, y: number, z: number) => rotateY(hewnFace(length, height, 3, SEED + Math.round(x + 3 * z + y), 4), turn).translate(x, y, z);
  root.add(new THREE.Mesh(joined([
    rotateX(hewnFace(hx * 2, hz * 2, 3, SEED + 1, 4), Math.PI / 2).translate(0, top, 0),
    rock(hx * 2, top, 0, 0, hy, -hz),
    rock(hx * 2, top, Math.PI, 0, hy, hz),
    rock(hz * 2, top, Math.PI / 2, -hx, hy, 0),
    rock(hz * 2, top, -Math.PI / 2, hx, hy, 0),
  ]), hewn(SEED, 0xb4a998)));
  const walls: Wall[] = [
    { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: top },
    { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: top },
    { along: 'z', at: -hx, inward: 1, from: -hz, to: hz, height: top },
    { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: top, open: [[-16, 16]] },
  ];
  const metal: THREE.BufferGeometry[] = [...walls.flatMap(wallTrim), ...pipeRun(walls[0], 5, [1.8, 1.1, 0.8]), ...pipeRun(walls[1], 5, [1.1, 1.8])];
  // beams across the ceiling, an I each
  for (const x of [-44, 0, 44]) metal.push(box(5, 0.8, hz * 2, x, top - 3.6, 0), box(1, 3.4, hz * 2, x, top - 1.8, 0));

  const pads: THREE.BufferGeometry[] = [];
  const cables: THREE.BufferGeometry[] = [];
  const housings: THREE.BufferGeometry[] = [];
  const bags: THREE.BufferGeometry[] = [];
  const lines: THREE.BufferGeometry[] = [];
  const blankets: THREE.BufferGeometry[] = [];
  const bent = raisedPad(OWN_HIPS);
  const width = BUNK.width - 2.4;
  /** A feed line hanging from a bag to where it goes in. */
  const feed = (from: THREE.Vector3, to: THREE.Vector3, on: THREE.Vector3[] = []) => lines.push(...tubeRun([...sagging(from, to, 3, 12), ...on], 0.12, 6));
  for (const side of [-1, 1] as const) {
    for (const [k, x] of ALONG.entries()) {
      const own = side < 0 && k === OWN;
      const stripped = side > 0 && k === OWN;
      const [head, foot] = [side * (hz - 4), side * (hz - 4 - BUNK.length)];
      const middle = (head + foot) / 2;
      // the frame: four legs, two rails and slats of angle steel, a headboard of pipe
      for (const s of [-1, 1]) {
        const rail = x + s * (BUNK.width / 2 + 0.3);
        metal.push(box(0.5, 2, BUNK.length, rail, PAD_TOP - 3.4, middle), box(1.6, 0.4, BUNK.length, rail - s * 0.6, PAD_TOP - 4.2, middle));
        for (const z of [head, foot]) metal.push(box(1.2, z === head ? 24 : PAD_TOP + 3, 1.2, rail, z === head ? 12 : (PAD_TOP + 3) / 2, z), box(2.6, 0.4, 2.6, rail, 0.2, z));
        metal.push(tube(v(rail, 1.5, head), v(rail, PAD_TOP - 4.4, middle), 0.3, 6));
      }
      for (const [y, z] of [[23.4, head], [18, head], [PAD_TOP + 2.6, foot]] as const) metal.push(tube(v(x - BUNK.width / 2, y, z), v(x + BUNK.width / 2, y, z), 0.45));
      for (let z = -BUNK.length / 2 + 3; z < BUNK.length / 2; z += 5) metal.push(box(BUNK.width, 0.3, 1.6, x, PAD_TOP - 3.4, middle + z));
      if (own) {
        // its back raised on a prop, the mattress bent up with it, a rolled jacket for a pillow
        const end = -(BUNK.length + 4 - 23);
        const lie = (g: THREE.BufferGeometry) => rotateY(reclinedGeometry(g), Math.PI).translate(OWN_HIPS.x, OWN_HIPS.y, OWN_HIPS.z);
        pads.push(lie(mattress(BUNK.width - 1, end + 0.6, 17.4, SEED + 30)), lie(mattress(BUNK.width - 6, 11.5, 17, SEED + 31).translate(0, 2.2, 0)));
        housings.push(bent(BUNK.width - 0.6, 0.6, -2.8, -1, 17.6));
        for (const s of [-1, 1]) metal.push(tube(ownAt(s * 6, -3, 13), v(x - s * 6, PAD_TOP - 3.6, OWN_HIPS.z - 5), 0.4));
        blankets.push(lie(blanketOver('host', width, end + 1, 7.6, SEED + 8, 0.4, true)));
      } else {
        pads.push(mattress(BUNK.width - 1, -BUNK.length / 2 + 0.5, BUNK.length / 2 - 0.5, SEED + 40 + k * side).translate(x, PAD_TOP, middle));
        if (!stripped) {
          pads.push(mattress(BUNK.width - 5, -4, 4, SEED + 50 + k * side).translate(x, PAD_TOP + 2, head - side * 5.5));
          const { figure } = SLEEPING.find((s) => s.side === side && s.k === k)!;
          const hips = hipsOf(side, k);
          blankets.push(rotateY(blanketOver(figure, width, -(BUNK.length - 19.6), 3.6, SEED + 10 + k + side, 0.4, true), side > 0 ? 0 : Math.PI).translate(hips.x, PAD_TOP, hips.z));
        }
      }
      // the bag on its hook off the ceiling, its line down into the arm (none on the stripped bunk, its hook empty)
      const hook = v(x - side * 9, top - 7, side * (hz - 9));
      metal.push(tube(hook, v(hook.x, top - 0.5, hook.z), 0.3, 6), box(4, 0.5, 0.5, hook.x, hook.y, hook.z));
      if (!stripped) {
        bags.push(new THREE.CapsuleGeometry(1.7, 4.4, 4, 10).scale(1, 1, 0.45).translate(hook.x, hook.y - 4.4, hook.z).toNonIndexed());
        const out = v(hook.x, hook.y - 8.2, hook.z);
        if (own) feed(out, ownAt(-6.8, 0.6, 10), [ownAt(-6.3, 0.5, 9), ownAt(-5.8, 0.6, 7.2)]);
        else feed(out, hipsOf(side, k).add(v(-side * 4.3, 2.2, side * 4.6)));
      }
      // the old screen on its bracket over the head, the numbers of whoever lies under it
      const at = v(x + side * 6, 33, side * (hz - 7));
      const tilted = (g: THREE.BufferGeometry) => rotateY(rotateX(g, 0.3), side > 0 ? Math.PI : 0).translate(at.x, at.y, at.z);
      housings.push(tilted(new THREE.BoxGeometry(9, 7, 6).translate(0, 0, -3)).toNonIndexed(), tilted(new THREE.BoxGeometry(6.4, 5, 3).translate(0, 0, -7)).toNonIndexed());
      metal.push(tube(v(at.x, at.y + 3, at.z), v(at.x, top - 3, side * (hz - 3)), 0.5));
      root.add(new THREE.Mesh(tilted(new THREE.PlaneGeometry(7.6, 5.4).translate(0, 0, 0.03)), new THREE.MeshBasicMaterial({ map: screenOf(numberOf(side, k), own, stripped), color: own || stripped ? 0xffffff : 0xb0b0b0, toneMapped: false })));
      // the link's cables: a bundle slung from the ceiling down to the head
      for (let c = 0; c < 4; c++) {
        // the Host's own come down the wall behind its head, out of its eyes
        const from = v(x + r.range(-9, 9), top - 4, side * (hz - (own ? r.range(2.5, 4) : r.range(14, 30))));
        const to = own ? ownAt(r.range(-2, 2), 1, 17.5) : stripped ? v(x + r.range(-6, 6), PAD_TOP + 0.4, head - side * r.range(4, 14)) : v(x + r.range(-1.6, 1.6), PAD_TOP + 2.6, head - side * 3.4);
        cables.push(...tubeRun(sagging(from, to, r.range(2, 6), 12), r.range(0.22, 0.45), 6));
      }
      // its number sprayed on the rock over its head
      const digits = numberTexture(String(numberOf(side, k)), '#a8a08c', '#5a554a');
      const aspect = numberAspect(String(numberOf(side, k)));
      const paint = new THREE.MeshStandardMaterial({ map: digits, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide, forceSinglePass: true });
      root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(6 * aspect, 6), side > 0 ? Math.PI : 0).translate(x - side * 1.5, 27.5, side * (hz - 1.2)), paint));
    }
  }
  root.add(laid(pads, new THREE.MeshStandardMaterial({ map: tickingTexture(), roughness: 0.95 }), 40), laid(housings, paintedSteel(SEED + 4, 0x6a6a5e), FURNITURE_TILE));
  root.add(new THREE.Mesh(joined(cables), new THREE.MeshStandardMaterial({ color: 0x1a1917, roughness: 0.6 })));
  root.add(new THREE.Mesh(joined(blankets), wool(SEED + 5, 0x434d3e, 0.05)));
  root.add(new THREE.Mesh(joined(bags), new THREE.MeshPhysicalMaterial({ color: 0xa8956a, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2 })));
  root.add(new THREE.Mesh(joined(lines), new THREE.MeshStandardMaterial({ color: 0xb8a878, roughness: 0.35 })));

  // the box with the lever on its post at the foot of couch 14: a breaker off a dead cruiser
  const post = paintedSteel(SEED + 6, 0x7a3a24);
  root.add(laid([box(9, 13, 6, LEVER.x, LEVER.y, LEVER.z), box(2.4, LEVER.y - 6, 2.4, LEVER.x, (LEVER.y - 6) / 2, LEVER.z), box(8, 0.8, 8, LEVER.x, 0.4, LEVER.z)], post, FURNITURE_TILE));
  // its door in a steel frame, screwed on, a worn warning band under it, the copper jaws the blades close into, what it does stenciled on it
  const front = LEVER.z - 3;
  metal.push(box(9.6, 0.7, 1, LEVER.x, LEVER.y + 6.4, front), box(9.6, 0.7, 1, LEVER.x, LEVER.y - 6.4, front), box(0.7, 13, 1, LEVER.x - 4.6, LEVER.y, front), box(0.7, 13, 1, LEVER.x + 4.6, LEVER.y, front));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) metal.push(rotateX(new THREE.CylinderGeometry(0.35, 0.35, 0.4, 8), Math.PI / 2).translate(LEVER.x + sx * 4.6, LEVER.y + sy * 6.4, front - 0.6).toNonIndexed());
  for (const sx of [-2.4, 2.4]) metal.push(box(1.6, 1.6, 1.4, LEVER.x + sx, LEVER.y - 2, front - 0.3));
  root.add(laid([-2.4, 2.4].flatMap((sx) => [-0.5, 0.5].map((dx) => box(0.25, 1.8, 1.4, LEVER.x + sx + dx, LEVER.y + 3.6, front - 0.6))), new THREE.MeshStandardMaterial({ color: 0xa8683a, roughness: 0.35, metalness: 1, envMapIntensity: 0.6 }), 8));
  root.add(laid([box(8.4, 1.8, 0.1, LEVER.x, LEVER.y - 4.8, front - 0.05)], new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1) }), 12));
  const word = numberTexture('LINK', '#c8bfa4', '#4a2418');
  root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(1.6 * numberAspect('LINK'), 1.6), Math.PI).translate(LEVER.x - 0.6, LEVER.y + 5.1, front - 0.06), new THREE.MeshStandardMaterial({ map: word, transparent: true, roughness: 0.9 })));
  root.add(leverArm());
  root.add(new THREE.Mesh(joined([-1.5, 0, 1.5].flatMap((dx) => tubeRun([v(LEVER.x + dx, LEVER.y - 6, LEVER.z + 2.6), v(LEVER.x + dx * 1.2, 5, LEVER.z + 3.4), v(LEVER.x + 3 + dx, 0.5, LEVER.z + 7), v(LEVER.x + 14 + dx * 2, 0.4, LEVER.z + 16), v(LEVER.x + 20 + dx * 3, 0.4, LEVER.z + 26)], 0.3))), new THREE.MeshStandardMaterial({ color: 0x1a1917, roughness: 0.6 })));
  root.add(new THREE.Mesh(joined([new THREE.SphereGeometry(0.8, 12, 8).translate(LEVER.x + 3.2, LEVER.y + 5.1, LEVER.z - 3)]), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.5, 0.1).multiplyScalar(2), toneMapped: false })));

  // the door at the aisle's end, and what the walls carry
  const services = new Fixtures();
  metal.push(box(2, 40, 28, hx - 1, 20, 0), box(4, 2.6, 34, hx - 2, 41, 0), box(4, 41, 3, hx - 2, 20.5, -15.5), box(4, 41, 3, hx - 2, 20.5, 15.5));
  services.valve({ along: 'z', at: hx - 2, inward: -1, from: 0, to: 0, height: top }, 0, 21, 4);
  services.cabinet(walls[2], -30, 26, 16, 20);
  services.run(walls[2], [[-30, 36], [-30, top - 3]]);
  services.box(walls[2], 24, 30);
  services.run(walls[2], [[24, 30], [24, 8], [44, 8]]);
  fit(root, steel, [[services, paintedSteel(SEED + 7, 0x5c6050)]]);
  root.add(laid(metal, steel, 40));

  // what lies about: the feed's crates, the water that drips, whoever mops it, and Rask's empties
  const clutter = new Clutter();
  crateStack(clutter, v(-78, 0, 6), Math.PI / 2, 2, 2, SEED + 20);
  crate(clutter, v(44, 0, 24), 0.4, 13, 8, 10, 'grey', ['FEED 12', 'EXPIRED 2581']);
  crate(clutter, v(46, 8.2, 24), -0.1, 11, 7, 9, 'olive', ['TUBING', 'USED']);
  toolbox(clutter, v(-32, 0, 9), 0.5);
  tools(clutter, v(-24, 0, 10), 6, 6, SEED + 21);
  mop(clutter, v(70, 0, 12), 0.7);
  jerrycan(clutter, v(2, 0, 22), 0.6);
  cableCoils(clutter, v(-56, 0, -4), 3);
  dataBricks(clutter, v(56, 0, -8), 0.3, 5, SEED + 22);
  looseSheets(clutter, v(8, 0, 4), 12, 5, SEED + 23);
  bottles(clutter, [[ALONG[OWN] + 11.5, 0, 34, false, 1], [ALONG[OWN] + 14, 0, 31, false, 0]]);
  cans(clutter, [[6, 0, -20, true], [-40, 0, 24, true], [44, 15.4, 22, false]]);
  deadRat(clutter, v(28, 0, 8), 2.2);
  sparkingCable(clutter, root, v(34, top - 4, 14), v(35, 31, 15));
  root.add(sparkClock());
  clutter.build(root);
  root.add(puddles([{ x: 14, z: -6, radius: 13 }, { x: -48, z: 12, radius: 9 }, { x: 58, z: 6, radius: 11 }], 'water', () => 0, 0.05));

  // the hand lamp on its hook: a grip, a cage round its bulb, its cable up to the pipes
  const [bulb, aim] = [v(...HAND_LAMP.at), v(...HAND_LAMP.aim)];
  const down = aim.sub(bulb).normalize();
  const back = bulb.clone().addScaledVector(down, -5);
  root.add(laid([tube(bulb.clone().addScaledVector(down, -1.4), back, 0.8, 12), ...tubeRun([back, v(back.x, top - 3, back.z - 1)], 0.2)], upholstery(SEED + 11, 0x2a2622), 6));
  const shade = lampshade(2, 2.6);
  shade.position.copy(bulb).addScaledVector(down, -0.6);
  shade.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), down);
  root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8).translate(bulb.x, bulb.y, bulb.z), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.45).multiplyScalar(2), toneMapped: false })));

  root.add(tubeLamp(hangLamps(root, LAMPS, SPILLS)[0], root, TUBE));
  root.userData.surfaces = SURFACES;
  root.position.copy(CELLAR);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** How far the lever is thrown (rad about its pivot): from up to down into the lower jaws. */
const THROW = -2.0;
/** Throws the lever by `share` (0 up, 1 down). */
export function throwLever(share: number) {
  const arm = cellar().getObjectByName('lever')!;
  arm.quaternion.set(sin((THROW * share) / 2), 0, 0, cos((THROW * share) / 2));
}

/** The lever on its box: two arms of flat bar on a pivot, a grip of worn red across them, thrown up. */
function leverArm(): THREE.Group {
  const arm = new THREE.Group();
  arm.name = 'lever';
  arm.position.set(LEVER.x, LEVER.y - 2, LEVER.z - 3.4);
  const up = (g: THREE.BufferGeometry) => rotateX(g, -0.7);
  arm.add(laid([-2.4, 2.4].map((x) => up(box(0.8, 9, 0.4, x, 4.5, 0))), paintedSteel(SEED + 9, 0x8a8a80), FURNITURE_TILE));
  arm.add(laid([up(rotateZ(new THREE.CylinderGeometry(0.75, 0.75, 6.6, 14), Math.PI / 2).translate(0, 9, 0).toNonIndexed())], upholstery(SEED + 9, 0xa02418), 8));
  return arm;
}

/** What a bunk's screen says of whoever lies under it: the Host's that its link was lost, the stripped one's that it is to let. */
function screenOf(number: number, own: boolean, stripped: boolean): THREE.Texture {
  if (own) return screenTexture([`COUCH ${number}`, 'LINK LOST', 'HR 118', 'OWES 25 000'], '#ffb347');
  if (stripped) return screenTexture([`COUCH ${number}`, 'VACANT', 'WIPE DOWN', 'TO LET'], '#c05040');
  return screenTexture([`COUCH ${number}`, 'LINK  ACTIVE', `HR ${46 + ((number * 7) % 15)}`, `OWES ${11 + ((number * 5) % 23)} 400`], '#58c090');
}

/** A point of the cellar (in its frame, on its floor) in the world. */
export const inCellar = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(CELLAR);
