import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rotateX, rotateY } from '../detthree';
import { deckPlate, FURNITURE_TILE, laid, type Lining, paintedSteel, tube, upholstery, type Wall, WALL_TILE, wallPlating, wallTrim } from './fittings';
import { boxUv, DECK_TILE, industrialSurface, screenTexture, signTexture, surfaced } from '../view/surfaces';
import type { Surface } from '../view/contact';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { cableCoils, cans, Clutter, crateStack, extinguisher, fileStack, firstAid, mop, monitor, paperStack, tools } from './clutter';

/**
 * The Host deck of the Ministry's tournament ship (docs/campaign/STORY.md, "The ending"): where
 * the Games keep their Hosts' bodies close, so a round's deaths are lived as they happen; the last
 * scene in person (see campaign/scenes, 'couch'), and the only one seen through the Host's own
 * eyes. A long, low room of the state's plating, two rows of link couches along its walls, each
 * under a lid of glass, an aisle between them; the lids of the far row shut and frosted over the
 * Hosts asleep in them, couch 14's swung up over the Host waking in it under a Ministry blanket;
 * feeding tubes and cables from the wall into every couch, a monitor of vitals at each head,
 * strip lamps over the aisle far too bright for eyes that never opened. Built in its own frame
 * (the floor's middle at the origin, y up, the rows along x, couch 14 at the -z wall) and set at
 * COUCHES in the world.
 */

/** Where the Host deck hangs in the Moon's place (units): the Ministry's ship holding 4 km over the Ballroom. */
export const COUCHES = new THREE.Vector3(0, 80000, 0);
/** The room's inner half extents (units: 16 m long, 8 m wide, 2.8 m high). */
const HALF = new THREE.Vector3(160, 28, 80);
/** The couches along each wall (units): their middles along x, 3 m apart; their length (2.2 m) out from the wall, their width (0.9 m), the pad's height over the deck (0.7 m). */
const ALONG = [-120, -60, 0, 60, 120] as const;
const COUCH = { length: 44, width: 18, top: 14 } as const;
/** Couch 14, the Host's own: the middle of the -z row. */
const OWN = 2;
/** Where the Host's eyes are: at couch 14's head, its back raised, and their height over the deck (units, 1.4 m). */
export const COUCH_HEAD = new THREE.Vector3(ALONG[OWN], 0, -HALF.z + 10);
export const COUCH_EYE = 28;
/** Where Pim stands (units, in the room's frame): in the aisle beside couch 14, off to the Host's right, out of its first look. */
export const COUCH_SPOTS = { pim: new THREE.Vector3(56, 0, -22) } as const;
/** The far row's Hosts asleep in their couches (see campaign/scenes, couchPlan): where each lies on its pad, its feet towards the aisle, its head at the wall. */
export const SLEEPERS: readonly THREE.Vector3[] = ALONG.map((x) => new THREE.Vector3(x, COUCH.top + 2.4, HALF.z - 4 - COUCH.length + 4));
const SEED = 9140;

const lining: Lining = { key: 'couches', seed: SEED, tint: 0xc9ccd0, texts: ['MINISTRY OF WAR', 'HOST DECK B', 'QUIET', 'COUCHES 11-20', 'NO PRINTS'] };
/** The couches' frames in the Ministry's white gone grey, their pads a cold blue, the blanket the Ministry's grey-green. */
const FRAME_PAINT = 0xd8d8d2;
const PAD = 0x40506a;
const BLANKET = 0x5c6a5e;

/**
 * The deck's light (see world/lamps): strip lamps over the aisle, cold and far too bright, their
 * light thrown back off the deck's pale plating so every corner reads; the one over couch 14
 * casts the first shadow. A face key for Pim from the strip beside her, and the vitals' green
 * spilling at each couch's head.
 */
const LAMPS: readonly Lamp[] = [
  { at: [0, HALF.y * 2 - 4, -20], aim: [0, 0, -50], color: 0xeaf2ff, level: 3.2, angle: 1.1, penumbra: 0.6, reach: 240, rank: 0, bounce: 1.1, bounceAt: [0, HALF.y, 0] },
  { at: [-100, HALF.y * 2 - 4, 0], aim: [-100, 0, 0], color: 0xeaf2ff, level: 2.6, angle: 1.1, penumbra: 0.6, reach: 220, rank: 1, bounce: 0.6 },
  { at: [100, HALF.y * 2 - 4, 0], aim: [100, 0, -10], color: 0xeaf2ff, level: 2.6, angle: 1.1, penumbra: 0.6, reach: 220, rank: 2, bounce: 0.6 },
];
const SPILLS: readonly Spill[] = [
  { at: [34, 36, -36], color: 0xeaf2ff, level: 1.2, reach: 50 },
  // the strip's light off the wall behind couch 14's head, onto the Host's own body before its eyes
  { at: [0, 44, -HALF.z + 6], color: 0xeaf2ff, level: 1.4, reach: 70 },
  ...ALONG.flatMap((x): Spill[] => [
    { at: [x + 14, 26, -HALF.z + 8], color: 0x8fe0a8, level: 0.35, reach: 30 },
    { at: [x + 14, 26, HALF.z - 8], color: 0x8fe0a8, level: 0.35, reach: 30 },
  ]),
];

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();

let built: THREE.Group | null = null;

/** The Host deck, built the first time. */
export function couches(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { x: hx, y: hy, z: hz } = HALF;
  const wall = 4;
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(SEED, ['MINISTRY', 'HOST FEED', 'DO NOT DISCONNECT']), 0.6), color: 0x6c7078 });
  const metal = (parts: THREE.BufferGeometry[]) => root.add(new THREE.Mesh(mergeGeometries(parts.map((part) => boxUv(part, 40))), steel));
  const light = (parts: THREE.BufferGeometry[], color: THREE.Color) => root.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color, toneMapped: false })));

  // the deck, the ceiling and the four walls, shut all round: no window on the Host deck
  root.add(laid([box(hx * 2, wall, hz * 2, 0, -wall / 2, 0)], deckPlate(SEED, 0xa8aaa6), DECK_TILE));
  root.add(
    laid(
      [box(hx * 2, wall, hz * 2, 0, hy * 2 + wall / 2, 0), box(hx * 2, hy * 2, wall, 0, hy, -hz - wall / 2), box(hx * 2, hy * 2, wall, 0, hy, hz + wall / 2), box(wall, hy * 2, hz * 2, hx + wall / 2, hy, 0), box(wall, hy * 2, hz * 2, -hx - wall / 2, hy, 0)],
      wallPlating(lining),
      WALL_TILE,
    ),
  );
  const walls: Wall[] = [
    { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: hy * 2 },
    { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: hy * 2 },
    { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: hy * 2, open: [[-16, 16]] },
    { along: 'z', at: -hx, inward: 1, from: -hz, to: hz, height: hy * 2 },
  ];
  metal(walls.flatMap(wallTrim));
  // the hatch at the aisle's end, shut in its frame
  metal([box(3, 44, 4, hx - 1.5, 22, -14), box(3, 44, 4, hx - 1.5, 22, 14), box(3, 4, 32, hx - 1.5, 44, 0), box(1.5, 42, 24, hx - 0.75, 21, 0)]);

  // the couches: a frame on its foot, a padded bed with its back raised at the head, a glass lid
  // on a hinge at the wall (couch 14's swung up, the far row's shut), feeding tubes and a bundle
  // of cables from the wall into the head, the vitals' monitor on the wall over it
  const frames: THREE.BufferGeometry[] = [];
  const pads: THREE.BufferGeometry[] = [];
  const feeds: THREE.BufferGeometry[] = [];
  const lids: THREE.BufferGeometry[] = [];
  const glows: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (const [k, x] of ALONG.entries()) {
      const head = side * (hz - 6);
      const middle = side * (hz - 4 - COUCH.length / 2);
      frames.push(box(COUCH.width - 4, COUCH.top - 3, COUCH.length - 10, x, (COUCH.top - 3) / 2, middle));
      frames.push(box(COUCH.width + 2, 2, COUCH.length, x, COUCH.top - 2, middle));
      pads.push(box(COUCH.width, 2.4, COUCH.length - 4, x, COUCH.top + 1.2, middle));
      // the pillow at the head, raised
      pads.push(box(COUCH.width - 4, 4, 8, x, COUCH.top + 4, head - side * 4));
      for (const dz of [-3, 0, 3]) feeds.push(tube(new THREE.Vector3(x + dz, 30, side * hz), new THREE.Vector3(x + dz * 0.5, COUCH.top + 4, head - side * 2), 0.5, 6));
      // the lid: a half shell of glass hinged at the head; shut, it lies over the pad, convex up;
      // couch 14's raised 60° on its hinge, standing over the Host's head and chest
      const shell = rotateX(new THREE.CylinderGeometry(COUCH.width / 2 + 1, COUCH.width / 2 + 1, COUCH.length - 4, 16, 1, true, -Math.PI / 2, Math.PI), -Math.PI / 2);
      if (side < 0 && k === OWN) lids.push(rotateX(shell.translate(0, 0, (COUCH.length - 4) / 2), -Math.PI / 3).translate(x, COUCH.top + 2, head + 2).toNonIndexed());
      else lids.push(shell.translate(x, COUCH.top + 2, middle).toNonIndexed());
      frames.push(box(COUCH.width + 2, 3, 3, x, COUCH.top + 2, head));
      glows.push(box(6, 3.2, 0.3, x + 14, 26, side * (hz - 0.4)));
    }
  }
  root.add(laid(frames, paintedSteel(SEED, FRAME_PAINT, ['COUCH', 'MINISTRY', 'HOST']), FURNITURE_TILE));
  root.add(laid(pads, upholstery(SEED + 1, PAD), FURNITURE_TILE));
  metal(feeds);
  // the lids' glass: thin and cold, the far row's frosted over by the cold the Hosts sleep in
  root.add(new THREE.Mesh(mergeGeometries(lids), new THREE.MeshPhysicalMaterial({ color: 0xdfeaf2, metalness: 0, roughness: 0.45, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide })));
  light(glows, new THREE.Color(0.4, 1, 0.6).multiplyScalar(1.3));

  // the Host's own body under the Ministry's blanket on couch 14, from its chest to its feet: the
  // shape of a body lying there, its face never in view
  const own = ALONG[OWN];
  const pad = COUCH.top + 2.4;
  // the blanket laid over the pad from the chest down, the shape of what lies under it rising through it: the chest, two legs, the feet
  const along = (radius: number, length: number, x: number, z: number) => rotateX(new THREE.CylinderGeometry(radius, radius, length, 12, 1, false, -Math.PI / 2, Math.PI), -Math.PI / 2).scale(1, 0.5, 1).translate(x, pad + 1, z).toNonIndexed();
  const blanket = [box(17, 1.2, 34, own, pad + 0.6, -48), along(7.5, 14, own, -56), along(3.4, 18, own - 3.6, -41), along(3.4, 18, own + 3.6, -41), box(4, 5, 3, own - 3.6, pad + 2.5, -33), box(4, 5, 3, own + 3.6, pad + 2.5, -33)];
  root.add(laid(blanket, upholstery(SEED + 2, BLANKET), FURNITURE_TILE));

  // the couches' numbers stencilled on the wall over each head, 11 to 20; 14 the Host's
  for (const side of [-1, 1])
    for (const [k, x] of ALONG.entries()) {
      const number = side < 0 ? 12 + k : 16 + k;
      const plate = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(14, 5), side < 0 ? 0 : Math.PI).translate(x, 44, side * (hz - 0.5)), new THREE.MeshBasicMaterial({ map: signTexture(`COUCH ${number}`, '#4d91ff'), transparent: true, toneMapped: false }));
      root.add(plate);
    }

  // the strip lamps along the aisle, and their light
  metal([box(hx * 2 - 20, 2, 6, 0, hy * 2 - 1, -20), box(hx * 2 - 20, 2, 6, 0, hy * 2 - 1, 20)]);
  light([box(hx * 2 - 24, 0.6, 4, 0, hy * 2 - 2.3, -20), box(hx * 2 - 24, 0.6, 4, 0, hy * 2 - 2.3, 20)], new THREE.Color(0.92, 0.96, 1).multiplyScalar(3.2));
  hangLamps(root, LAMPS, SPILLS);
  root.userData.surfaces = SURFACES;

  // what the deck's crew leaves about: a trolley of medical supplies by couch 14, a first-aid
  // case open on it, the duty officer's console by the hatch with its papers and a monitor of the
  // deck, crates of feed stacked in a corner, coils of feed line, a mop, cans, an extinguisher
  const clutter = new Clutter();
  const v = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
  root.add(laid([box(24, 1.5, 14, -30, 18, -16), box(2, 18, 2, -40, 9, -22), box(2, 18, 2, -20, 9, -22), box(2, 18, 2, -40, 9, -10), box(2, 18, 2, -20, 9, -10), box(24, 1.2, 14, -30, 6, -16)], paintedSteel(SEED + 3, 0xb8bab4, ['MEDICAL']), FURNITURE_TILE));
  firstAid(clutter, v(-34, 18.75, -16), 0.3, true);
  tools(clutter, v(-24, 18.75, -14), 3, 4, 7);
  root.add(laid([box(30, 16, 14, hx - 24, 8, 50), box(32, 1.4, 16, hx - 24, 16.7, 50)], paintedSteel(SEED + 4, 0x5a6270, ['DUTY', 'MINISTRY']), FURNITURE_TILE));
  monitor(clutter, v(hx - 24, 17.4, 48), -Math.PI / 2, screenTexture(['HOST DECK B · VITALS', 'COUCH 14  WAKING', 'COUCH 15  STABLE', 'COUCH 16  STABLE', 'TRANSFER: ADMITTED'], '#58c090'));
  paperStack(clutter, v(hx - 30, 17.4, 56), 0.2);
  fileStack(clutter, v(hx - 18, 17.4, 56), -0.1, 3, SEED);
  crateStack(clutter, v(-hx + 12, 0, -12), 0, 2, 3, SEED + 5);
  cableCoils(clutter, v(-hx + 14, 0, 16), 3);
  mop(clutter, v(hx - 6, 0, -40), 0.4);
  cans(clutter, [[-26, 18.75, -20, false], [hx - 34, 17.4, 44, false], [30, 0, 4, true]]);
  extinguisher(clutter, v(hx - 2.6, 8, 30), -Math.PI / 2);
  clutter.build(root);

  root.position.copy(COUCHES);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** What stands on the deck, and the couches' pads and the trolley it sits on (see view/contact). */
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] },
  { y: 18.75, rect: [-42, -23, -18, -9] },
  { y: 17.4, rect: [HALF.x - 40, 42, HALF.x - 8, 58] },
];

/** A point of the Host deck (in its frame, on its floor) in the world. */
export const inCouches = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(COUCHES);
