import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rotateX } from '../detthree';
import { cladUv, type Paint, painted } from './cladding';
import { deckPlate, FURNITURE_TILE, joined, lampshade, laid, mug, paintedSteel, tube, type Wall, wallTrim } from './fittings';
import { fit, Fixtures } from './fixtures';
import { puddles } from './puddles';
import { glintHeld } from '../view/skylight';
import { boxUv, DECK_TILE, industrialSurface, screenTexture, signTexture, surfaced } from '../view/surfaces';
import { GALLEY_STENCILS, shelf } from './shelf';
import type { Surface } from '../view/contact';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { bottleDrink, cableCoils, cans, Clutter, corked, crate, crateStack, deadRat, extinguisher, firstAid, glasses, jerrycan, mop, mugs, plates, shelfFill, sparkClock, sparkingCable, suitForRepair, toolbox, tools, weldingSet } from './clutter';

/**
 * The galley of Patience (docs/campaign/STORY.md, section 7): a cramped room in her ring habitat
 * where the crew eats, the second scene in person (see campaign/scenes). A box of patched plating,
 * the long table bolted to the floor with its benches, the galley's counter with a hot plate and
 * dented pots, lockers, pipes and a cable tray under the ceiling, a lamp over the table, and a
 * round porthole looking out on Vesta below, where Patience holds over the claims. Everything worn
 * and mended; only the lamp, the hot plate's glow, a screen and the crew's hand-painted sign are
 * light. Built in its own frame (the floor's middle at the origin, y up, the porthole towards -x)
 * and set at GALLEY in the world.
 */

/** Where the galley hangs in Rheasilvia (units): Patience holding 2 km over the claims. */
export const GALLEY = new THREE.Vector3(0, 40000, 0);
/** The room's inner half extents (units: 9 m long, 6 m wide, 2.6 m high). */
const HALF = new THREE.Vector3(90, 26, 60);
/** Where the clone stands, by the door at the room's far end, and its eyes' height over the floor (units, 1.7 m). */
export const GALLEY_DOOR = new THREE.Vector3(60, 0, 0);
export const GALLEY_EYE = 34;
/**
 * The long table (units, in the galley's frame): its middle along x, its length (3.5 m) and width
 * (1.1 m), its head towards the porthole; the benches either side a little shorter.
 */
const TABLE = { x: -13, length: 70, width: 22 } as const;
/**
 * Where the people stand (units, in the galley's frame): Hedda at the head of the table, a step
 * off its end and within 6 m of the clone by the door, Pim before the counter, clear of its top.
 */
export const GALLEY_SPOTS = { head: new THREE.Vector3(TABLE.x - TABLE.length / 2 - 8, 0, 0), counter: new THREE.Vector3(-10, 0, 37) } as const;
/** The porthole's radius (units, 0.8 m), in the wall towards -x. */
const PORTHOLE = 16;
/**
 * The galley's light (see world/lamps): a working lamp over the table, its shade throwing a
 * bright pool on the table and the benches and on whoever sits or stands at its head, the deck
 * round it falling off, the walls' bounce enough to see the lockers and the counter by; the hot
 * plate's orange, the rota's green and the crew's blue sign spill a little round them. Patience's
 * hull lets no sunlight in but through the porthole (the sun's shadows round a room, see
 * Render.stage).
 */
const GALLEY_LAMPS: readonly Lamp[] = [{ at: [TABLE.x, HALF.y * 2 - 9, 0], aim: [TABLE.x, 0, 0], color: 0xffd2a0, level: 2.2, angle: 1.15, penumbra: 0.7, reach: 200, rank: 0, air: 2.4e-4, bounce: 0.9, bounceAt: [0, HALF.y, 0] }];
/**
 * The spill round the galley's lights: the hot plate's orange (a kicker on Pim's side at the
 * counter), the rota's green, the crew's blue sign; the lamp's light thrown back off the table
 * into Hedda's face at its head and off the counter into Pim's (soft keys from below the eyes, so
 * the faces read under the lamp overhead), and Vesta's grey light through the porthole behind
 * Hedda drawing her outline off the wall.
 */
const GALLEY_SPILLS: readonly Spill[] = [
  { at: [-2, 24, HALF.z - 10], color: 0xff6a20, level: 0.6, reach: 45 },
  { at: [HALF.x - 6, 30, -30], color: 0x9fe0b0, level: 0.3, reach: 45 },
  { at: [-20, HALF.y * 2 - 10, HALF.z - 8], color: 0x6f9fff, level: 0.55, reach: 70 },
  { at: [TABLE.x - TABLE.length / 2 + 6, 20, 0], color: 0xffd2a0, level: 1.2, reach: 55 },
  { at: [-4, 22, 24], color: 0xffd2a0, level: 0.9, reach: 50 },
  { at: [-HALF.x + 4, HALF.y, 0], color: 0xb8c4d8, level: 0.5, reach: 55 },
];
/** What stands on the deck, the table and the counter sits on them (see view/contact). */
const GALLEY_SURFACES: readonly Surface[] = [
  { y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] },
  { y: 15.75, rect: [TABLE.x - TABLE.length / 2, -TABLE.width / 2, TABLE.x + TABLE.length / 2, TABLE.width / 2] },
  { y: 19.45, rect: [-66, HALF.z - 15, 26, HALF.z] },
];
/** The hatch the crew comes in by, in the door's wall (units, in the galley's frame): where along it, and how high (1.9 m). */
const HATCH = { z: 32, height: 38 } as const;
const GALLEY_SEED = 7350;

/** The walls' paint, a hauler's green below and a grey-white above, damp behind it, and the ceiling's. */
const WALLS: Paint = { seed: GALLEY_SEED, upper: [150, 156, 140], lower: [62, 84, 74], under: [118, 116, 98], line: 0.42, smoke: 0.4, damp: 0.55 };
const CEILING: Paint = { ...WALLS, seed: GALLEY_SEED + 9, lower: WALLS.upper, line: 0, damp: 0.1, ceiling: true };
/** The furniture's paint: the table and benches a hauler's dull blue, the counter cream gone yellow, the lockers olive. */
const TABLE_PAINT = 0x4c5a68;
const COUNTER_PAINT = 0x8f886f;
const LOCKER_PAINT = 0x5f6648;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();

/** The galley, built once, and the rota's screen, whose last line says where Patience lies. */
let built: THREE.Group | null = null;
let rota: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;

/** Where Patience lies when the galley's scenes play (see campaign/scenes), and how the rota's last line says it. */
export type GalleyPlace = 'rheasilvia' | 'ganymede' | 'iapetus' | 'pluto';
const HOLDING: Record<GalleyPlace, string> = {
  rheasilvia: 'HOLD 2KM OVER CLAIMS',
  ganymede: 'HOLD OVER TUG YARDS',
  iapetus: 'HOLD OVER IAPETUS',
  pluto: 'MOORED · LAST DOCK',
};
/** The rota's screens drawn so far, one for each place. */
const rotas = new Map<GalleyPlace, THREE.Texture>();
const rotaOf = (place: GalleyPlace) => {
  let texture = rotas.get(place);
  if (!texture) rotas.set(place, (texture = screenTexture(['WATCH ROTA · RING 2', 'HEDDA     00-08', 'PIM       08-16', 'CLONE     16-24', HOLDING[place]], '#58c090')));
  return texture;
};

/** The galley as it is at `place`: built the first time, its rota's screen saying where Patience lies. */
/** What Hedda's evening leaves on the corner of the table by her: the good bottle, open, and two lidded glasses with a finger in each. */
let forTwo: THREE.Group | null = null;
function tableForTwo(): THREE.Group {
  const group = new THREE.Group();
  const [bottle, clutter] = [corked(2, 0.72, Math.PI, true), new Clutter()];
  bottle.position.set(-44.5, 15.75, 8);
  const spots = [[-46.6, 15.75, 4.6, false], [-46.2, 15.75, 10.6, false]] as const;
  glasses(clutter, spots);
  for (const [x, y, z] of spots) clutter.add(bottleDrink(2), [new THREE.CylinderGeometry(0.76, 0.7, 0.8, 20).translate(x, y + 0.65, z)], 0);
  clutter.build(group);
  group.add(bottle);
  return group;
}

/** `evening`: laid for Hedda's evening (see campaign/talks). */
export function galley(place: GalleyPlace = 'rheasilvia', evening = false): THREE.Group {
  if (built && rota && forTwo) {
    forTwo.visible = evening;
    rota.material.map = rotaOf(place);
    return built;
  }
  const root = new THREE.Group();
  forTwo = tableForTwo();
  forTwo.visible = evening;
  root.add(forTwo);
  const lined = (parts: THREE.BufferGeometry[], look: Paint) => root.add(new THREE.Mesh(joined(parts.map((part) => cladUv(part, HALF.y * 2, HALF.z))), painted(look)));
  const steel = glintHeld(new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(GALLEY_SEED, GALLEY_STENCILS), 0.6), color: 0x5f625f }), 0.5);
  const metal = (parts: THREE.BufferGeometry[]) => root.add(new THREE.Mesh(mergeGeometries(parts.map((part) => boxUv(part, 40))), steel));
  const furniture = (parts: THREE.BufferGeometry[], color: number) => root.add(laid(parts, paintedSteel(GALLEY_SEED + color, color), FURNITURE_TILE));
  const light = (parts: THREE.BufferGeometry[], color: THREE.Color) => root.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ color, toneMapped: false })));
  const { x: hx, y: hy, z: hz } = HALF;
  const wall = 4;

  // the deck of tread plate
  root.add(laid([box(hx * 2, wall, hz * 2, 0, -wall / 2, 0)], deckPlate(GALLEY_SEED), DECK_TILE));
  // the ceiling; the long walls, the door's wall; the porthole's wall in four pieces round its hole
  lined([box(hx * 2, wall, hz * 2, 0, hy * 2 + wall / 2, 0)], CEILING);
  lined([
    box(hx * 2, hy * 2, wall, 0, hy, -hz - wall / 2),
    box(hx * 2, hy * 2, wall, 0, hy, hz + wall / 2),
    box(wall, hy * 2, hz * 2, hx + wall / 2, hy, 0),
    box(wall, hy * 2, hz - PORTHOLE, -hx - wall / 2, hy, -(hz + PORTHOLE) / 2),
    box(wall, hy * 2, hz - PORTHOLE, -hx - wall / 2, hy, (hz + PORTHOLE) / 2),
    box(wall, hy - PORTHOLE, PORTHOLE * 2, -hx - wall / 2, (hy - PORTHOLE) / 2, 0),
    box(wall, hy - PORTHOLE, PORTHOLE * 2, -hx - wall / 2, hy * 2 - (hy - PORTHOLE) / 2, 0),
  ], WALLS);
  // the ribs and rails of the long walls and the door's wall (open round the rota's screen, the
  // crew's sign and the door); the hatch the crew comes in by, shut in its frame, its wheel in
  // the middle
  const walls: Wall[] = [
    { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: hy * 2 },
    { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: hy * 2, open: [[-52, 12]] },
    { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: hy * 2, open: [[-40, -20], [HATCH.z - 14, HATCH.z + 14]] },
  ];
  metal(walls.flatMap(wallTrim));
  metal([
    box(3, 4, 28, hx - 1.5, HATCH.height + 2, HATCH.z),
    box(3, HATCH.height + 4, 4, hx - 1.5, (HATCH.height + 4) / 2, HATCH.z - 12),
    box(3, HATCH.height + 4, 4, hx - 1.5, (HATCH.height + 4) / 2, HATCH.z + 12),
    box(1.5, HATCH.height, 20, hx - 0.75, HATCH.height / 2, HATCH.z),
    new THREE.TorusGeometry(4, 0.5, 6, 16).applyMatrix4(FACING_MINUS_X).translate(hx - 2.2, HATCH.height / 2, HATCH.z).toNonIndexed(),
    box(0.6, 8, 0.8, hx - 2.2, HATCH.height / 2, HATCH.z),
  ]);
  // the porthole's frame, bolted round its glass
  metal([box(3, 4, PORTHOLE * 2 + 8, -hx + 1, hy - PORTHOLE - 2, 0), box(3, 4, PORTHOLE * 2 + 8, -hx + 1, hy + PORTHOLE + 2, 0), box(3, PORTHOLE * 2, 4, -hx + 1, hy, -PORTHOLE - 2), box(3, PORTHOLE * 2, 4, -hx + 1, hy, PORTHOLE + 2)]);

  // the long table bolted to the floor, a bench either side
  const [tx, tl, tw] = [TABLE.x, TABLE.length, TABLE.width];
  const [legs, bench] = [tl / 2 - 5, tl - 4];
  furniture([box(tl, 1.5, tw, tx, 15, 0), box(4, 14, 4, tx - legs, 7, 0), box(4, 14, 4, tx + legs, 7, 0)], TABLE_PAINT);
  furniture([box(bench, 1.5, 9, tx, 9, -20), box(bench, 1.5, 9, tx, 9, 20), box(2, 9, 2, tx - legs, 4.5, -20), box(2, 9, 2, tx + legs, 4.5, -20), box(2, 9, 2, tx - legs, 4.5, 20), box(2, 9, 2, tx + legs, 4.5, 20)], TABLE_PAINT);
  // the counter along the wall: cupboards, its top, the hot plate, the shelf above
  furniture([box(90, 18, 14, -20, 9, hz - 7), box(90, 1.2, 8, -20, 34, hz - 4)], COUNTER_PAINT);
  metal([box(92, 1.5, 15, -20, 18.7, hz - 7.5)]);
  const [cupboards, stowage, mess, services] = [new Fixtures(), new Fixtures(), new Fixtures(), new Fixtures()];
  const face = (along: 'x' | 'z', at: number, inward: 1 | -1): Wall => ({ along, at, inward, from: 0, to: 0, height: hy * 2 });
  for (let k = 0; k < 6; k++) {
    const s = -57.5 + k * 15;
    cupboards.drawer(face('x', hz - 14, -1), s, 13.2, 14.4, 4.4);
    cupboards.door(face('x', hz - 14, -1), s, 2, 14.4, 11, k % 2 ? 1 : -1, k === 3 ? 3 : 0);
  }
  cupboards.kick(face('x', hz - 14, -1), -65, 25, 1.7);
  cupboards.edge(face('x', hz - 8, -1), -65, 25, 34, 1.3);
  // the table's and the benches' steel edges, and the plates their legs are bolted down by
  for (const [half, y, long] of [[tw / 2, 15, tl], [24.5, 9, bench], [-15.5, 9, bench]] as const) for (const side of [1, -1] as const) mess.edge(face('x', side * half, side), tx - long / 2, tx + long / 2, y, 1.6);
  for (const end of [1, -1] as const) mess.edge(face('z', tx + (end * tl) / 2, end), -tw / 2, tw / 2, 15, 1.6);
  for (const lx of [tx - legs, tx + legs]) for (const [lz, wide] of [[0, 9], [-20, 5], [20, 5]]) mess.metal.push(box(wide, 0.5, wide, lx, 0.25, lz), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(0.7, 0.5, 0.7, lx + a * (wide / 2 - 0.8), 0.7, lz + b * (wide / 2 - 0.8)))));
  // the sink let into the counter: a pressed rim round a dark basin, its tap bent over it
  const sink = new THREE.Vector3(-21, 19.45, hz - 8);
  mess.dark.push(box(9, 0.1, 8, sink.x, sink.y + 0.03, sink.z));
  mess.metal.push(
    ...[-1, 1].flatMap((side) => [box(11, 0.5, 1, sink.x, sink.y + 0.25, sink.z + side * 4.5), box(1, 0.5, 8, sink.x + side * 5, sink.y + 0.25, sink.z)]),
    ...[[0, 0, 5.4, 0, 6, 5.4], [0, 6, 5.4, 0, 7.4, 3.6], [0, 7.4, 3.6, 0, 7.2, 1.4], [0, 7.2, 1.4, 0, 6, 0.8], [-2, 1.4, 5.4, 2, 1.4, 5.4]].map(([ax, ay, az, bx, by, bz]) => tube(new THREE.Vector3(ax, ay, az).add(sink), new THREE.Vector3(bx, by, bz).add(sink), 0.4, 12)),
  );
  // a ship's galley floats whatever is not held: the crew's mugs lidded, each with its spout (two
  // on the table, a row on the shelf), the dented pot on the table with its lid strapped down, a
  // rail across the shelf that keeps what stands on it there
  const table = 15.75;
  metal([
    ...[[-36, 4], [-12, -5]].flatMap(([mx, mz]) => mug(new THREE.Vector3(mx, table, mz))),
    ...[-52, -46, -40, -28, -22, -16].flatMap((mx) => mug(new THREE.Vector3(mx, 34.6, hz - 4))),
    new THREE.CylinderGeometry(4, 3.6, 5, 32).translate(-25, table + 2.5, 2).toNonIndexed(),
    new THREE.CylinderGeometry(4.2, 4.2, 0.6, 32).translate(-25, table + 5.3, 2).toNonIndexed(),
    box(0.8, 6.2, 8.8, -25, table + 2.9, 2),
    box(90, 0.8, 0.8, -20, 37.4, hz - 8.2),
  ]);
  // the hot plate let into the counter's top: a frame of steel round a grill of bars, its
  // element glowing orange in coils under them
  const plate = new THREE.Vector3(-2, 19.45, hz - 8);
  metal([
    box(13, 0.8, 1, plate.x, plate.y + 0.4, plate.z - 5),
    box(13, 0.8, 1, plate.x, plate.y + 0.4, plate.z + 5),
    box(1, 0.8, 9, plate.x - 6, plate.y + 0.4, plate.z),
    box(1, 0.8, 9, plate.x + 6, plate.y + 0.4, plate.z),
    box(11, 0.1, 9, plate.x, plate.y + 0.05, plate.z),
    ...[-3.6, -1.8, 0, 1.8, 3.6].map((dz) => box(11, 0.3, 0.35, plate.x, plate.y + 0.65, plate.z + dz)),
  ]);
  light([2, 3.6].map((radius) => rotateX(new THREE.TorusGeometry(radius, 0.22, 4, 24), Math.PI / 2).translate(plate.x, plate.y + 0.3, plate.z).toNonIndexed()), new THREE.Color(1, 0.3, 0.08).multiplyScalar(1.6));
  // lockers on the other long wall, one door hanging open
  const lockers: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) lockers.push(box(12, 42, 10, -55 + k * 13, 21, -hz + 5));
  lockers.push(box(1, 38, 11, -55 + 4 * 13 + 6.5, 21, -hz + 15));
  furniture(lockers, LOCKER_PAINT);
  for (let k = 0; k < 6; k++) {
    if (k === 4) stowage.dark.push(box(11, 38, 0.1, -55 + k * 13, 21, -hz + 10.05));
    else stowage.door(face('x', -hz + 10, 1), -55 + k * 13, 2, 12, 38.5, 1, 5);
  }
  stowage.kick(face('x', -hz + 10, 1), -61, 16, 1.7);
  // the ring's switch cabinet by the hatch, a junction box on its conduits, a riser with its valve
  services.cabinet(walls[1], 58, 16, 18, 24);
  services.box(walls[1], 34, 38);
  services.run(walls[1], [[49, 30], [34, 30], [34, 38], [34, hy * 2 - 4]]);
  services.run(walls[0], [[-76, hy * 2 - 4], [-76, 4]], 1.2);
  services.valve(walls[0], -76, 28, 5.4);
  fit(root, steel, [[cupboards, paintedSteel(GALLEY_SEED + 6, COUNTER_PAINT)], [stowage, paintedSteel(GALLEY_SEED + 7, LOCKER_PAINT)], [mess, paintedSteel(GALLEY_SEED + 7, LOCKER_PAINT)], [services, paintedSteel(GALLEY_SEED + 8, 0x77786c)]]);
  // what the sink spills and the riser drips
  root.add(puddles([{ x: -34, z: 37, radius: 6 }, { x: 22, z: 28, radius: 3.5 }], 'water', () => 0, 0.05), puddles([{ x: -70, z: -36, radius: 8 }], 'coolant', () => 0, 0.05));
  // pipes and a cable tray under the ceiling, the length of the room
  metal([new THREE.CylinderGeometry(1.6, 1.6, hx * 2, 10).applyMatrix4(ALONG_X).translate(0, hy * 2 - 3, -hz + 10).toNonIndexed(), new THREE.CylinderGeometry(1, 1, hx * 2, 8).applyMatrix4(ALONG_X).translate(0, hy * 2 - 3, -hz + 16).toNonIndexed(), box(hx * 2, 1, 10, 0, hy * 2 - 6, hz - 14)]);
  // a screen by the door with the ring's watch rota, in its frame
  metal([box(1, 12, 18, hx - 0.5, 30, -30)]);
  rota = new THREE.Mesh(new THREE.PlaneGeometry(16, 10).applyMatrix4(FACING_MINUS_X).translate(hx - 1.1, 30, -30), new THREE.MeshBasicMaterial({ map: rotaOf(place), toneMapped: false }));
  root.add(rota);
  // a lamp over the table on its short cable, over the heads at the table's end as the door sees them, and its warm light
  metal([box(0.6, 5, 0.6, tx, hy * 2 - 2.5, 0)]);
  root.add(lampshade(7, 5).translateX(tx).translateY(hy * 2 - 6));
  light([new THREE.SphereGeometry(2.4, 10, 6).translate(tx, hy * 2 - 8, 0)], new THREE.Color(1, 0.85, 0.6).multiplyScalar(3));
  hangLamps(root, GALLEY_LAMPS, GALLEY_SPILLS);
  root.userData.surfaces = GALLEY_SURFACES;
  // the crew's sign over the counter, painted by hand (flat: either face, never both, so one pass)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(60, 12), new THREE.MeshBasicMaterial({ map: signTexture('EAT · SLEEP · HAUL', '#4d91ff'), transparent: true, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true }));
  sign.applyMatrix4(FACING_IN);
  sign.position.set(-20, hy * 2 - 8, hz - 1);
  root.add(sign);
  // the shelf of mementos and the rail of tags beside the porthole (see world/shelf)
  root.add(shelf());
  // Pim's domain as much as the crew's mess: a clone's pressure suit hung up for repair, taped
  // and patched, her welding set on its trolley, tools on the counter and on the deck, a toolbox
  // and coils of cable, crates of spares stacked high in the corner by the hatch and two more by
  // the porthole, jerrycans, an extinguisher in its bracket by the hatch and an empty one lying
  // dented with its tag, a first-aid kit on the wall and another lying open, its things spilled,
  // a cable torn loose from the ceiling that sparks now and then; the crew's plates and mugs left
  // on the table, every shelf and the lockers' tops full of tins, boxes, spray cans and tape,
  // cans, a mop, and behind the crates a rat
  const clutter = new Clutter();
  const v = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
  toolbox(clutter, v(36, 0, 48), 0.4);
  cableCoils(clutter, v(36, 0, -40), 4);
  cableCoils(clutter, v(-66, 0, 40), 3);
  crate(clutter, v(-79, 0, -38), 0.1, 12, 8, 10);
  crate(clutter, v(-78, 8, -38), -0.15, 10, 6, 8, 'grey');
  crateStack(clutter, v(64, 0, -50), 0, 2, 5, GALLEY_SEED + 10);
  suitForRepair(clutter, v(32, 46, -hz), 0);
  weldingSet(clutter, v(50, 0, -42), 0.6);
  tools(clutter, v(-50, 19.45, 53), 5, 7, 1);
  tools(clutter, v(16, 0, 36), 8, 6, 2);
  tools(clutter, v(-62, 0, -22), 6, 4, 3);
  plates(clutter, [[-40, 15.75, -6, 1], [-28, 15.75, 6, 1], [-6, 15.75, -5, 3], [8, 15.75, 6, 1], [-18, 15.75, -6, 1]]);
  mugs(clutter, [[-33, 15.75, -3], [2, 15.75, 4], [14, 15.75, -6], [-39, 15.75, 0]]);
  shelfFill(clutter, -64, -55, 34.6, hz, 8, -1, GALLEY_SEED + 11);
  shelfFill(clutter, -13, 24, 34.6, hz, 8, -1, GALLEY_SEED + 12);
  shelfFill(clutter, -61, 16, 42, -hz, 10, 1, GALLEY_SEED + 13);
  jerrycan(clutter, v(-80, 0, 42), 0.3);
  jerrycan(clutter, v(-84, 0, 30), -0.2);
  crateStack(clutter, v(-74, 0, -50), 0.1, 1, 2, GALLEY_SEED + 14);
  tools(clutter, v(-36, 19.45, 53), 4, 5, 4);
  tools(clutter, v(-40, 0, 30), 6, 4, 5);
  plates(clutter, [[-10, 19.45, 54, 4], [-60, 19.45, 52, 2]]);
  mugs(clutter, [[-14, 19.45, 50], [6, 19.45, 55], [-46, 19.45, 56]], 'blue');
  cans(clutter, [[12, 0, -20, true], [-50, 0, 20, true], [26, 19.45, 52, false], [-44, 15.75, -3, false]]);
  extinguisher(clutter, v(hx - 2.6, 8, -16), -Math.PI / 2);
  extinguisher(clutter, v(-30, 0, -40), 1.2, true);
  firstAid(clutter, v(hx - 1.4, 22, 54), -Math.PI / 2);
  firstAid(clutter, v(40, 0, -26), 2.2, true);
  sparkingCable(clutter, root, v(6, hy * 2, -34), v(7, 31, -32));
  cans(clutter, [[-20, 15.75, 7, false], [22, 0, 30, true], [-42, 19.45, 52, false], [-36, 34.6, 56, false]]);
  mop(clutter, v(82, 0, 54), -0.6);
  deadRat(clutter, v(-87, 0, -52), 2.6);
  clutter.build(root);
  root.add(sparkClock());

  root.position.copy(GALLEY);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** A cylinder built along y laid along x (a quarter turn about z, no trigonometry). */
const ALONG_X = new THREE.Matrix4().set(0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
/** A plane facing +z turned to face -x, into the room from the door's wall at +x (a quarter turn about y, no trigonometry). */
const FACING_MINUS_X = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
/** A plane facing +z turned to face -z, into the room from the wall at +z (a half turn about y). */
const FACING_IN = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1);

/** A point of the galley (in its frame, on its floor) in the world. */
export const inGalley = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(GALLEY);
