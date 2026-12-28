import * as THREE from 'three';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { bodyTop, clothOver, type Lying, reclined, reclinedGeometry, SINK } from './bedding';
import { joined, laid, tube } from './fittings';
import { coat, cushion, drape, enamel, lidGlass, PANEL_TILE, FLOOR_TILE, resin, stainless, wool } from './clinic';
import { polishedGold, screenTexture, signTexture } from '../view/surfaces';
import type { Surface } from '../view/contact';
import { ward } from './ward';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * The Host deck of the Ministry's tournament ship (docs/campaign/STORY.md, "The ending"): where
 * the Games keep their Hosts' bodies close, so a round's deaths are lived as they happen; the last
 * scene in person (see campaign/scenes, 'couch'), and the only one seen through the Host's own
 * eyes. The state's own, built to be shown and run at full load since, on too few hands (see world/clinic, world/ward): a long, low ward in white enamel
 * with the Ministry's navy along its foot and at the height of a hand, a gold line in it, a floor
 * of polished resin; two rows of link couches along its walls, each under a lid of glass on its
 * hinge at the head, an aisle between them. In every couch but the Host's a Host lies asleep on
 * its back, under the Ministry's blanket from the hips down, its arms along its sides, its eyes
 * shut: the link's band round its brow, the leads of its heart on its chest, a line in its arm
 * from the bags on the rack at its head, its vitals on the monitor over it. Couch 14's lid stands
 * open over the Host waking in it. Every couch has its lamp, a pool of light on it with the ward
 * dim between them; cable trays under the ceiling feed the couches, the nurses' station stands at
 * the far end under the Ministry's name in gold neon. Built in its own frame (the floor's middle at
 * the origin, y up, the rows along x, couch 14 at the -z wall) and set at COUCHES in the world.
 */

/** Where the Host deck hangs in the Moon's place (units): the Ministry's ship holding 4 km over the Ballroom. */
export const COUCHES = new THREE.Vector3(0, 80000, 0);
/** The room's inner half extents (units: 16 m long, 8 m wide, 2.8 m high). */
const HALF = new THREE.Vector3(160, 28, 80);
/** The couches along each wall (units): their middles along x, 3 m apart; their length (2.2 m) out from the wall, their width (0.9 m), the pad's height over the deck (0.7 m). */
const ALONG = [-120, -60, 0, 60, 120] as const;
const COUCH = { length: 44, width: 18, top: 14 } as const;
/** The pad's top over the deck (units): the frame's top and the pad's 12 cm on it. */
const PAD_TOP = COUCH.top + 2.4;
/** Couch 14, the Host's own: the middle of the -z row. */
const OWN = 2;
/** Where the Host's own hips lie on couch 14 (units, room frame): so far down the pad that its raised back ends at the couch's head. */
const OWN_HIPS = new THREE.Vector3(ALONG[OWN], PAD_TOP, -HALF.z + 24);
/** A point of the Host's own body (units: x across, y over the pad, z from its hips towards its head, as if it lay flat) where its raised back holds it, in the room's frame. */
const ownAt = (x: number, y: number, z: number) => {
  const p = reclined(new THREE.Vector3(x, y, z));
  return new THREE.Vector3(OWN_HIPS.x - p.x, OWN_HIPS.y + p.y, OWN_HIPS.z - p.z);
};
/** Its eyes: at the head of its body, its head lifted off the pillow to look down itself. */
const OWN_EYE = ownAt(0, 8.5, 14.5);
export const COUCH_HEAD = new THREE.Vector3(OWN_EYE.x, 0, OWN_EYE.z);
export const COUCH_EYE = OWN_EYE.y;
/**
 * How near the Host's eyes see (units, 10 cm): its head lies half a meter from the wall behind
 * it, its lid over it, and turned back it sees the wall from closer than a clone's eyes, which
 * stand in a room, are ever asked to.
 */
export const COUCH_NEAR = 2;
/** Where Pim stands (units, in the room's frame): in the aisle beside couch 14, off to the Host's right, out of its first look. */
export const COUCH_SPOTS = { pim: new THREE.Vector3(54, 0, -22) } as const;
const SEED = 9140;

/** The Hosts asleep (see tools/people/extras.py, 'host' and 'hostess'): the figures and where on them the couch reaches (units, the figure's frame, y over the pad it lies on, z towards its head from its hips). */
const BODIES = {
  host: { band: 16.2, head: 3.4, brow: 2.6, chest: 6.2 },
  hostess: { band: 14.6, head: 3.7, brow: 2.4, chest: 6.2 },
} as const;
type Body = Lying;

/** A sleeper: its couch (side -1 the Host's row, 1 the far row; its index along it), its figure. */
interface Sleeper {
  side: -1 | 1;
  k: number;
  figure: Body;
}
const SLEEPING: readonly Sleeper[] = [
  ...ALONG.map((_, k): Sleeper => ({ side: 1, k, figure: k % 2 ? 'hostess' : 'host' })),
  ...ALONG.flatMap((_, k): Sleeper[] => (k === OWN ? [] : [{ side: -1, k, figure: k % 2 ? 'host' : 'hostess' }])),
];
/** A couch's pad's middle along z (units): the pad 40 units long from 2 units off its head end, the head end 6 units off the wall. */
const middleOf = (side: number) => side * (HALF.z - 6 - 2 - (COUCH.length - 4) / 2);
/** Where a sleeper's hips lie on its pad (units, room frame): its head on the pillow at the pad's head end. */
const hipsOf = ({ side, k }: Sleeper) => new THREE.Vector3(ALONG[k], PAD_TOP - SINK, middleOf(side));

/** The Hosts asleep in their couches (see campaign/scenes, couchPlan): where each lies (its hips, on its pad), which way (its head towards the wall behind it: turned half round on the far row), its figure. */
export const SLEEPERS: readonly { at: THREE.Vector3; facing: number; figure: Body }[] = SLEEPING.map((sleeper) => ({ at: hipsOf(sleeper), facing: sleeper.side > 0 ? Math.PI : 0, figure: sleeper.figure }));

/** The Host's own body in couch 14, headless for its own eyes (see world/bedding, ownBody; view/stage builds it as the figure 'own'). */
export const OWN_BODY: { at: THREE.Vector3; facing: number; figure: string } = { at: OWN_HIPS.clone().setY(PAD_TOP - SINK), facing: 0, figure: 'own' };

/** The couches' frames in the Ministry's white, their pads its navy, the blankets a washed-out blue-grey; the band at the dado and the skirting in navy, the gold line in it. */
const FRAME = 0xeef0f2;
const PAD = 0x26344f;
const BLANKET = 0x858c96;
const NAVY = 0x1f2c4c;

/**
 * The deck's light (see world/lamps): the ward dim, every couch in a pool of its own lamp's light,
 * warm white and soft at its edge; the one over the far row's middle couch, straight across from
 * the Host, casts its sleeper's shadow first, then the Host's own (far too bright for eyes that
 * never opened). Pim's face lit from the aisle's downlight before her. Two strips along the aisle,
 * turned down to a cool night light, fill the room low and even, thrown back off the floor and the
 * white walls; the vitals' green
 * spilling at each couch's head.
 */
const COUCH_LAMP = (side: number, k: number, rank?: number): Lamp => ({ at: [ALONG[k], HALF.y * 2 - 3, middleOf(side) - side * 6], aim: [ALONG[k], COUCH.top, middleOf(side)], color: 0xffe8cc, level: 2.2, angle: 0.56, penumbra: 0.8, reach: 110, rank, bounce: 0.02 });
const LAMPS: readonly Lamp[] = [
  COUCH_LAMP(1, OWN, 0),
  { at: [34, HALF.y * 2 - 3, -46], aim: [56, 30, -22], color: 0xffe8cc, level: 1.4, angle: 0.32, penumbra: 0.9, reach: 90, rank: 1 },
  COUCH_LAMP(-1, OWN, 2),
  ...ALONG.flatMap((_, k) => (k === OWN ? [] : [COUCH_LAMP(1, k), COUCH_LAMP(-1, k)])),
  { at: [-80, HALF.y * 2 - 2, 0], aim: [-80, 0, 0], color: 0xb4c8ff, level: 0.17, angle: 1.2, penumbra: 0.7, reach: 200, bounce: 0.3, bounceAt: [-80, HALF.y, 0] },
  { at: [80, HALF.y * 2 - 2, 0], aim: [80, 0, 0], color: 0xb4c8ff, level: 0.17, angle: 1.2, penumbra: 0.7, reach: 200, bounce: 0.3, bounceAt: [80, HALF.y, 0] },
];
const SPILLS: readonly Spill[] = [
  ...ALONG.flatMap((x): Spill[] => [
    { at: [x, 44, -HALF.z + 12], color: 0x7fe0b0, level: 0.25, reach: 34 },
    { at: [x, 44, HALF.z - 12], color: 0x7fe0b0, level: 0.25, reach: 34 },
  ]),
  // the Ministry's name in gold neon over the nurses' station
  { at: [-HALF.x + 6, 44, 0], color: 0xffd34d, level: 0.6, reach: 70 },
];

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
/** A run of tube through `points` (units), each stretch its own tube. */
const line = (points: readonly THREE.Vector3[], radius: number, sides = 6) => points.slice(1).map((p, i) => tube(points[i], p, radius, sides));
/** A line hanging between two points (units), sagging `sag` at its middle, in `steps` stretches. */
const sagging = (a: THREE.Vector3, b: THREE.Vector3, sag: number, steps = 8) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - 4 * sag * t * (1 - t));
  });

/** A pad's half length (units), and how far up the Host's own blanket is drawn: over its arms to its chest. */
const PAD_HALF = (COUCH.length - 4) / 2;
const OWN_HEM = 8.4;
/** The sleepers' hems: over their hips. */
const HEM_AT = 3.6;
/** The blankets' width (units, 72 cm): on the pad with all of it, a hand's breadth of the pad's navy to be seen on either side; and how far from the pad's foot they end. */
const CLOTH = COUCH.width - 3.6;
const FOOT_FREE = 0.4;

/** A blanket over a body of the figure `figure`, from the pad's foot (`foot` units from the hips) to `head`, all of it on the pad: in the body's frame, over the flat pad. */
function blanket(figure: Lying, foot: number, head: number, seed: number, step: number): THREE.BufferGeometry {
  const from = foot + FOOT_FREE;
  const lie = clothOver((x, z) => bodyTop(figure, x, z), CLOTH / 2, from, head, seed);
  const middle = (from + head) / 2;
  return drape(CLOTH, head - from, (x, z) => lie(x, z + middle), step).translate(0, 0, middle);
}

let built: THREE.Group | null = null;

/** The Host deck, built the first time. */
export function couches(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { x: hx, y: hy, z: hz } = HALF;
  const wall = 4;
  const steel = stainless(SEED);
  const light = (parts: THREE.BufferGeometry[], color: THREE.Color) => root.add(new THREE.Mesh(joined(parts), new THREE.MeshBasicMaterial({ color, toneMapped: false })));

  // the deck, the ceiling and the four walls, shut all round: no window on the Host deck
  root.add(laid([box(hx * 2, wall, hz * 2, 0, -wall / 2, 0)], resin(SEED), FLOOR_TILE));
  root.add(
    laid(
      [box(hx * 2, hy * 2, wall, 0, hy, -hz - wall / 2), box(hx * 2, hy * 2, wall, 0, hy, hz + wall / 2), box(wall, hy * 2, hz * 2, hx + wall / 2, hy, 0), box(wall, hy * 2, hz * 2, -hx - wall / 2, hy, 0)],
      enamel(SEED, 0xf2eee6),
      PANEL_TILE,
    ),
  );
  // the ceiling in the same enamel, a shade darker and bluer, its panels larger
  root.add(laid([box(hx * 2, wall, hz * 2, 0, hy * 2 + wall / 2, 0)], enamel(SEED + 6, 0xbcc4d0), PANEL_TILE * 1.5));
  // the Ministry's navy along the walls' foot and as a band at the height of a hand, a gold line along its top; a cornice of steel under the ceiling
  const bands: THREE.BufferGeometry[] = [];
  const gold: THREE.BufferGeometry[] = [];
  const cornice: THREE.BufferGeometry[] = [];
  for (const [y, h, d] of [[3, 6, 0.8], [21, 4, 0.6]] as const) {
    for (const s of [-1, 1]) bands.push(box(hx * 2, h, d, 0, y, s * (hz - d / 2)), box(d, h, hz * 2, s * (hx - d / 2), y, 0));
  }
  for (const s of [-1, 1]) {
    gold.push(box(hx * 2, 0.4, 0.8, 0, 23.2, s * (hz - 0.4)), box(0.8, 0.4, hz * 2, s * (hx - 0.4), 23.2, 0));
    cornice.push(box(hx * 2, 2, 2, 0, hy * 2 - 1, s * (hz - 1)), box(2, 2, hz * 2, s * (hx - 1), hy * 2 - 1, 0));
  }
  root.add(laid(bands, enamel(SEED + 1, NAVY), PANEL_TILE / 2));
  root.add(laid(gold, polishedGold(), 20));
  root.add(laid(cornice, steel, 20));
  // the hatch at the aisle's end, shut in its frame: a navy door in a steel frame
  root.add(laid([box(3, 44, 4, hx - 1.5, 22, -14), box(3, 44, 4, hx - 1.5, 22, 14), box(3, 4, 32, hx - 1.5, 44, 0)], steel, 20));
  root.add(laid([box(1.5, 42, 24, hx - 0.75, 21, 0)], enamel(SEED + 1, NAVY), PANEL_TILE / 2));

  // the couches: a pedestal on the deck, a frame, a padded bed with its pillow at the head, a lid
  // of glass on a hinge at the head (couch 14's swung up, the others shut) with a steel rail round
  // its rim; the monitor of vitals on its arm over each head, the rack of bags beside it, the line
  // from the bags into the sleeper's arm, the leads from its chest and the link's cable from the
  // band round its brow to the head of the couch
  const frames: THREE.BufferGeometry[] = [];
  const pads: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const lids: THREE.BufferGeometry[] = [];
  const glows: THREE.BufferGeometry[] = [];
  const cables: THREE.BufferGeometry[] = [];
  const bags: THREE.BufferGeometry[] = [];
  const leads: THREE.BufferGeometry[] = [];
  const blankets: THREE.BufferGeometry[] = [];
  /** The blankets of each figure, laid once. */
  const covers: Partial<Record<Body, THREE.BufferGeometry>> = {};
  const screens: THREE.Mesh[] = [];
  const lidRadius = COUCH.width / 2 + 1;
  const lidLength = COUCH.length - 4;
  for (const side of [-1, 1] as const) {
    for (const [k, x] of ALONG.entries()) {
      const own = side < 0 && k === OWN;
      const head = side * (hz - 6);
      const middle = middleOf(side);
      frames.push(box(COUCH.width - 6, COUCH.top - 3, COUCH.length - 14, x, (COUCH.top - 3) / 2, middle));
      frames.push(box(COUCH.width + 2, 2, COUCH.length, x, COUCH.top - 2, middle));
      frames.push(box(COUCH.width + 2, 5, 3, x, COUCH.top + 1.5, head));
      if (!own) pads.push(box(COUCH.width, 2.4, lidLength, x, COUCH.top + 1.2, middle));
      // the pillow at a sleeper's head
      if (!own) pads.push(box(COUCH.width - 6, 1.4, 9, x, PAD_TOP + 0.5, head - side * 6.5));
      // the lid: a half shell of glass hinged at the head; shut, it lies over the pad, convex up;
      // couch 14's raised 60° on its hinge, standing over the Host's head and chest
      const shell = rotateX(new THREE.CylinderGeometry(lidRadius, lidRadius, lidLength, 24, 1, true, -Math.PI / 2, Math.PI), -Math.PI / 2);
      const rim = [
        ...[-1, 1].map((s) => rotateX(new THREE.CylinderGeometry(0.22, 0.22, lidLength, 6), Math.PI / 2).translate(s * lidRadius, 0, 0)),
        ...[-1, 1].map((s) => new THREE.TorusGeometry(lidRadius, 0.22, 6, 24, Math.PI).translate(0, 0, (s * lidLength) / 2)),
      ];
      const placeLid = (g: THREE.BufferGeometry) =>
        own ? rotateX(g.translate(0, 0, lidLength / 2), -Math.PI / 3).translate(x, COUCH.top + 3, head + 2) : g.translate(x, COUCH.top + 3, middle);
      lids.push(placeLid(shell).toNonIndexed());
      metal.push(...rim.map((g) => placeLid(g).toNonIndexed()));
      // the monitor on its arm from the wall over the head, turned down to the aisle
      const arm = new THREE.Vector3(x + 9, 50, side * (hz - 0.5));
      const screenAt = new THREE.Vector3(x + 9, 43, side * (hz - 9));
      metal.push(...line([arm, new THREE.Vector3(arm.x, 50, side * (hz - 6)), screenAt.clone().setY(46)], 0.5));
      const tilt = (g: THREE.BufferGeometry) => rotateY(rotateX(g, 0.35), side > 0 ? Math.PI : 0).translate(screenAt.x, screenAt.y, screenAt.z);
      frames.push(tilt(new THREE.BoxGeometry(11, 7, 1.2)).toNonIndexed());
      const screen = new THREE.Mesh(tilt(new THREE.PlaneGeometry(10, 6).translate(0, 0, 0.61)), new THREE.MeshBasicMaterial({ map: vitals(side, k), toneMapped: false }));
      screens.push(screen);
      glows.push(tilt(new THREE.BoxGeometry(0.8, 0.8, 0.2).translate(4.6, -3, 0.62)));
      // the rack beside the head on the side the sleeper's line goes in: a pole, its hooks, two bags of feed and the pump under them
      const rackX = x - side * 13;
      const rackZ = side * (hz - 9);
      metal.push(tube(new THREE.Vector3(rackX, 0, rackZ), new THREE.Vector3(rackX, 48, rackZ), 0.45, 8), box(6, 0.6, 0.6, rackX, 47, rackZ), box(8, 0.8, 8, rackX, 0.4, rackZ));
      for (const dx of [-2, 2]) bags.push(new THREE.CapsuleGeometry(1.4, 4, 4, 8).scale(1, 1, 0.45).translate(rackX + dx, 42, rackZ).toNonIndexed());
      frames.push(box(5, 4, 4, rackX, 30, rackZ));
      glows.push(box(2.4, 1.2, 0.2, rackX, 30.6, rackZ + side * -2.1));
      // the couch's head unit fed from the trays under the ceiling: a trunk of cables down the wall into it
      cables.push(...line([new THREE.Vector3(x - 4, hy * 2 - 4, side * (hz - 3)), new THREE.Vector3(x - 4, COUCH.top + 4, side * (hz - 3)), new THREE.Vector3(x - 4, COUCH.top + 3, head)], 0.7));
      cables.push(...line([new THREE.Vector3(x - 2.4, hy * 2 - 4, side * (hz - 3)), new THREE.Vector3(x - 2.4, COUCH.top + 4, side * (hz - 3)), new THREE.Vector3(x - 2.4, COUCH.top + 3, head)], 0.5));
      if (own) {
        // the raised back: the pad bent up at the hips on its plate, a pillow at its head, two struts under it
        const foot = -(PAD_HALF * 2 + 8 - 24);
        const bent = (w: number, h: number, y: number, from: number, to: number) => rotateY(reclinedGeometry(new THREE.BoxGeometry(w, h, to - from, 1, 1, 48).translate(0, y, (from + to) / 2)), Math.PI).translate(OWN_HIPS.x, OWN_HIPS.y, OWN_HIPS.z).toNonIndexed();
        pads.push(bent(COUCH.width, 2.4, -1.2, foot, 17.5), bent(COUCH.width - 6, 2.2, 1.1, 11.5, 17));
        frames.push(bent(COUCH.width + 1, 0.8, -2.8, -1, 17.8));
        for (const s of [-1, 1]) metal.push(tube(ownAt(s * 7, -3, 13), new THREE.Vector3(x - s * 7, COUCH.top - 1, OWN_HIPS.z - 5), 0.5, 10));
        // its own line, from the bags down onto the pad and in under the blanket's hem to its arm
        const down = sagging(new THREE.Vector3(rackX, 38.5, rackZ), ownAt(-7, 0.3, 10.8), 3, 14);
        cables.push(...line([...down, ownAt(-6.6, 0.25, 9.8), ownAt(-6, 0.3, 8.8), ownAt(-5.6, 0.4, 7.4)], 0.08, 6));
        blankets.push(rotateY(reclinedGeometry(blanket('host', foot, OWN_HEM, SEED + 8, 0.4)), Math.PI).translate(OWN_HIPS.x, OWN_HIPS.y, OWN_HIPS.z));
        continue;
      }
      // the sleeper: what reaches it, in its own frame (x across as it lies, z towards its head from its hips), turned into the room's
      const sleeper = SLEEPING.find((s) => s.side === side && s.k === k)!;
      const body = BODIES[sleeper.figure];
      const hips = hipsOf(sleeper);
      const at = (bx: number, by: number, bz: number) => new THREE.Vector3(hips.x + side * bx, hips.y + by, hips.z + side * bz);
      // the band round its brow and the link's cable from its crown to the head unit
      const band = new THREE.TorusGeometry(1, 0.14, 6, 24).scale(1.9, body.brow, 1.6);
      leads.push(rotateY(band, side > 0 ? Math.PI : 0).translate(...at(0, body.head, body.band).toArray()).toNonIndexed());
      cables.push(...line(sagging(at(0, body.head + 0.5, body.band + 1.6), new THREE.Vector3(x - 1, COUCH.top + 3.5, head), -0.2, 4), 0.3));
      glows.push(box(0.5, 0.5, 0.5, ...at(0, body.head + body.brow, body.band).toArray()));
      // the leads of its heart: three pads on its chest, their wires to the head unit
      for (const [bx, bz] of [[-1.7, 9.2], [1.7, 9.2], [1.4, 6.2]] as const) {
        const pad = at(bx, body.chest, bz);
        leads.push(new THREE.CylinderGeometry(0.55, 0.55, 0.15, 10).translate(pad.x, pad.y, pad.z).toNonIndexed());
        cables.push(...line(sagging(pad, new THREE.Vector3(x + side * 2, COUCH.top + 3.5, head), -1.2, 6), 0.1, 4));
      }
      // the line from the bags down into its arm, by the wrist just above the blanket
      const cannula = at(-4.3, 2.2, 4.6);
      cables.push(...line(sagging(new THREE.Vector3(rackX, 38.5, rackZ), cannula, 6, 10), 0.14, 4));
      leads.push(box(1, 0.4, 1.6, cannula.x, cannula.y, cannula.z));
      // the blanket from its hips down to the pad's foot
      const cloth = (covers[sleeper.figure] ??= blanket(sleeper.figure, -PAD_HALF, HEM_AT, SEED + 7, 0.6)).clone();
      blankets.push(rotateY(cloth, side > 0 ? 0 : Math.PI).translate(hips.x, PAD_TOP, hips.z));
    }
  }
  root.add(laid(frames, coat(SEED + 2, FRAME), PANEL_TILE / 2));
  root.add(laid(pads, cushion(SEED + 3, PAD), 8));
  root.add(laid(metal, steel, 10));
  root.add(new THREE.Mesh(joined(cables), new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.55, metalness: 0 })));
  root.add(new THREE.Mesh(joined(leads), new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: 0.4, metalness: 0.1 })));
  root.add(new THREE.Mesh(joined(bags), new THREE.MeshPhysicalMaterial({ color: 0xf4f0e4, roughness: 0.25, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1 })));
  for (const screen of screens) root.add(screen);
  light(glows, new THREE.Color(0.35, 1, 0.6).multiplyScalar(1.4));

  root.add(new THREE.Mesh(joined(blankets), wool(SEED + 4, BLANKET)));
  // the lids' glass, the last drawn
  const glass = new THREE.Mesh(joined(lids), lidGlass(SEED + 5));
  glass.renderOrder = 1;
  root.add(glass);

  // the couches' numbers hung from the cable tray over each head, 11 to 20; 14 the Host's
  for (const side of [-1, 1])
    for (const [k, x] of ALONG.entries()) {
      const number = numberOf(side, k);
      const plate = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(10, 3.5), side < 0 ? 0 : Math.PI).translate(x - 2, 48.5, side * (hz - 9.4)), new THREE.MeshBasicMaterial({ map: signTexture(`COUCH ${number}`, '#4d91ff'), transparent: true, toneMapped: false }));
      root.add(plate);
    }

  // the ceiling: a cable tray along each wall over the couches' heads, the cables in it; a lamp
  // housing over every couch, its round face alight; the two strips along the aisle
  const trays: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    trays.push(box(hx * 2 - 8, 0.6, 8, 0, hy * 2 - 5, s * (hz - 5)), box(hx * 2 - 8, 2.4, 0.4, 0, hy * 2 - 4, s * (hz - 9)));
    for (let x = -hx + 12; x < hx; x += 24) trays.push(box(0.6, 4, 0.6, x, hy * 2 - 2.5, s * (hz - 9)));
    for (const dz of [2, 3.6, 5.2, 6.8]) cables.push(rotateZ(new THREE.CylinderGeometry(0.6, 0.6, hx * 2 - 10, 6), Math.PI / 2).translate(0, hy * 2 - 4, s * (hz - dz)));
  }
  root.add(laid(trays, steel, 10));
  const housings: THREE.BufferGeometry[] = [];
  const faces: THREE.BufferGeometry[] = [];
  for (const lamp of LAMPS.slice(0, ALONG.length * 2 + 1)) {
    if (lamp.angle > 0.5) {
      housings.push(new THREE.CylinderGeometry(4, 5, 2.4, 20).translate(lamp.at[0], hy * 2 - 1.2, lamp.at[2]));
      faces.push(rotateX(new THREE.CircleGeometry(3.8, 20), Math.PI / 2).translate(lamp.at[0], hy * 2 - 2.45, lamp.at[2]));
    } else {
      housings.push(new THREE.CylinderGeometry(1.6, 2, 2, 12).translate(lamp.at[0], hy * 2 - 1, lamp.at[2]));
      faces.push(rotateX(new THREE.CircleGeometry(1.4, 12), Math.PI / 2).translate(lamp.at[0], hy * 2 - 2.05, lamp.at[2]));
    }
  }
  root.add(laid(housings, steel, 10));
  light(faces, new THREE.Color(1, 0.95, 0.86).multiplyScalar(3));
  root.add(laid([box(hx * 2 - 40, 1.4, 4, 0, hy * 2 - 0.7, -26), box(hx * 2 - 40, 1.4, 4, 0, hy * 2 - 0.7, 26)], steel, 10));
  light([box(hx * 2 - 44, 0.3, 1.6, 0, hy * 2 - 1.5, -26), box(hx * 2 - 44, 0.3, 1.6, 0, hy * 2 - 1.5, 26)], new THREE.Color(0.55, 0.68, 1).multiplyScalar(0.7));
  hangLamps(root, LAMPS, SPILLS);
  root.userData.surfaces = SURFACES;

  // the nurses' station at the -x end: a counter of white enamel with a navy front and a steel
  // top, the deck's screens on it, a chart; over it the Ministry's name in gold neon
  root.add(laid([box(14, 18, 70, -hx + 7, 9, 0)], enamel(SEED + 1, NAVY), PANEL_TILE / 2));
  root.add(laid([box(16, 1.2, 72, -hx + 8, 18.6, 0)], steel, 10));
  const deckScreens = [
    screenTexture(['HOST DECK B · VITALS', 'COUCH 14  WAKING', 'COUCH 15  STABLE', 'COUCH 17  STABLE', 'TRANSFER: ADMITTED'], '#58c090'),
    screenTexture(['LINK · ROUND 1', 'HOSTS ON LINK  9', 'BANDWIDTH  NOMINAL', 'SEDATION  DEEP', 'NEXT ROUND  12:00'], '#4d91ff'),
  ];
  deckScreens.forEach((map, i) => {
    const z = i ? 16 : -16;
    root.add(laid([box(2, 12, 18, -hx + 4, 26.5, z), box(3, 1, 6, -hx + 4, 19.7, z)], steel, 10));
    root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(17, 10.6), Math.PI / 2).translate(-hx + 5.05, 26.5, z), new THREE.MeshBasicMaterial({ map, toneMapped: false })));
  });
  root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(60, 15), Math.PI / 2).translate(-hx + 0.6, 42, 0), new THREE.MeshBasicMaterial({ map: signTexture('MINISTRY OF WAR', '#ffd34d'), transparent: true, toneMapped: false })));

  // the trolley of medical supplies by couch 14: a steel tray with its syringes and a dressing
  // pack, the cases beside it and on the shelf under it are the ward's (see world/ward)
  root.add(laid([box(24, 1.5, 14, -30, 18, -16), box(24, 1.2, 14, -30, 6, -16)], coat(SEED + 2, FRAME), PANEL_TILE / 2));
  root.add(laid([box(1.2, 18, 1.2, -41, 9, -22), box(1.2, 18, 1.2, -19, 9, -22), box(1.2, 18, 1.2, -41, 9, -10), box(1.2, 18, 1.2, -19, 9, -10), box(10, 0.5, 6, -33, 19, -15)], steel, 10));
  root.add(
    new THREE.Mesh(
      joined([...[0, 1, 2].map((k) => rotateZ(new THREE.CylinderGeometry(0.3, 0.3, 4, 8), Math.PI / 2).translate(-33, 19.6, -17 + k * 1.4)), box(3, 0.4, 3, -30, 19.45, -13)]),
      new THREE.MeshPhysicalMaterial({ color: 0xf4f6f8, roughness: 0.2, metalness: 0, clearcoat: 1 }),
    ),
  );

  // the deck's plumbing and what running it leaves behind (see world/ward)
  ward(root, { half: HALF, along: ALONG, reach: COUCH.length + 6, own: OWN }, SEED + 10);

  root.position.copy(COUCHES);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** A couch's number, 12 to 21 round the ward: along the Host's row from -x (couch 14 its middle), back along the far one. */
const numberOf = (side: number, k: number) => (side < 0 ? 12 + k : 21 - k);

/** A couch's vitals on its monitor: its number, a heart's rate, the blood's oxygen, the link and the sedation; the Host's own waking. */
function vitals(side: number, k: number): THREE.Texture {
  const number = numberOf(side, k);
  if (side < 0 && k === OWN) return screenTexture([`COUCH ${number} · HOST`, 'HR 96  SPO2 99', 'LINK  RELEASED', 'SEDATION  OFF', 'WAKING'], '#ffb347');
  const rate = 48 + ((number * 7) % 13);
  return screenTexture([`COUCH ${number} · HOST`, `HR ${rate}  SPO2 ${96 + (number % 3)}`, 'LINK  ACTIVE', 'SEDATION  DEEP', `TEMP ${(35.6 + (number % 5) / 10).toFixed(1)}`], '#58c090');
}

/** What stands on the deck, and the trolley it sits on (see view/contact). */
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] },
  { y: 18.75, rect: [-42, -23, -18, -9] },
];

/** A point of the Host deck (in its frame, on its floor) in the world. */
export const inCouches = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(COUCHES);
