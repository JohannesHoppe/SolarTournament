import * as THREE from 'three';
import { Randomizer } from '../random';
import type { Placement } from './asteroids';
import { SLOPE_HALF } from './vesta';
import { groundRelief as occatorRelief, OCCATOR_BOXES } from './ceres';
import { WALL_HALF } from './wall';
import { GROUND_HALF as PHOBOS_HALF, groundRelief } from './phobos';
import { GROUND_HALF as CALLISTO_HALF, groundRelief as callistoRelief, POST_HALF } from './callisto';
import { fightRelief as lineaeRelief, GROUND_HALF as EUROPA_HALF, groundRelief as europaRelief } from './europa';
import { GROUND_HALF as IO_HALF, groundRelief as ioRelief } from './io';
import { GROUND_HALF as GANYMEDE_HALF, groundRelief as ganymedeRelief } from './ganymede';
import { SEA_HALF, seaRelief } from './titan';
import { GROUND_HALF as ENCELADUS_HALF, groundRelief as enceladusRelief } from './enceladus';
import { GROUND_HALF as IAPETUS_HALF, groundRelief as iapetusRelief } from './iapetus';
import { GROUND_HALF as MIRANDA_HALF, groundRelief as mirandaRelief } from './miranda';
import { GROUND_HALF as TRITON_HALF, groundRelief as tritonRelief, MEMORIAL_BOX, MEMORIAL_PARTS } from './triton';
import { GROUND_HALF as PLUTO_HALF, groundRelief as plutoRelief } from './pluto';
import { DOME_HALF, GROUND_HALF as MOON_HALF, groundRelief as moonRelief } from './moon';
import { GROUND_HALF as MERCURY_HALF, groundRelief as mercuryRelief } from './mercury';
import { BODY_HALF, HALL_HALF, HULL_HALF as CITY_HULL_HALF, HULL_PARTS, NECK_HALF, PLATFORM_HALF } from './venus';
import { CRACK_GROUND_HALF, crackRelief, ICE_BOXES } from './crack';
import { BEACON_HALF, EROSION_BOXES, RIG_HALF, SIGN_HALF, SIGN_PARTS, THROAT_GROUND_HALF, throatRelief, WRECK_HALF } from './throat';
import { BATTLE_GROUND_HALF, battleRelief, FLOOR_HALF, PAD_HALF, ROOF_HALF, SPIRE_BOXES, TOWER_HALF, TOWER_PARTS, TURRET_HALF, TURRET_PARTS, WALL_HALF as HULL_WALL_HALF, type BattleTypes } from './battlefield';
import type { Relief } from './asteroids';

/**
 * Where the Boneyard on Psyche (the campaign's first place, see docs/campaign/) puts things: the
 * flat floor of a crater on Psyche, the racks of dead fighters standing on it in rows, the yard's
 * floodlight masts, and the depot at the end of the lane. Psyche's gravity (PSYCHE_FALL, about
 * 0.013 g) holds all of it on the ground over the years and lets a ship that does nothing sink
 * slowly towards the floor. Only the numbers, so the arenas and the tests take them without the looks
 * (see world/boneyard). Centers and half extents in units, the field's center 60 m above the
 * crater floor.
 */

/** The crater floor lies this far below the field's center (units, 60 m). */
export const GROUND = -1200;
/** A rack is this long (units, 240 m), this tall and deep: a frame of girders holding three tiers of fighters on their cradles. */
export const RACK_LENGTH = 4800;
export const RACK_HEIGHT = 900;
export const RACK_DEPTH = 700;
/** The yard's seed: the rack's own number. */
export const YARD_SEED = 7731;
/** Racks stand in rows this far apart (units, 260 m), with this gap between two racks of a row (80 m). */
export const ROW_SPACING = 5200;
export const RACK_GAP = 1600;
/** The far end of the lane through the yard (units, 1.08 km out): beside the last racks of the rows, where rack 7731 stands. */
export const YARD_END = 3 * (RACK_LENGTH + RACK_GAP) + RACK_LENGTH / 2;
/** A rack's middle stands this high: on the ground. */
export const RACK_Y = GROUND + RACK_HEIGHT / 2;

/**
 * The depot at the lane's far end, on the crater floor, sized for fighters up to 37 m long and built as
 * a station is in space, for Psyche's pull is next to nothing: round modules, no walls to stand
 * on, everything moored to the ground by cables and anchors so it never drifts off. The hangar
 * hall a vault (half a cylinder) open towards the lane, inside 80 m deep, 90 m wide and 45 m high
 * with the round landing pad on its floor; beside it the two habitation cylinders on their
 * saddles, the couches of the Hosts in debt inside; behind it Rask's office tower, a column 120 m
 * high with the round, glazed cab of his office on top and a crane's boom reaching out over the
 * yard; the printer hall a dome; the crusher with its hopper; three spherical tanks on legs; the
 * dish. And along the lane the yard's floodlight masts. Each part is a solid box of the field
 * (kind 'rack', types from DEPOT_TYPE on; a round part collides as the box inside its round), so
 * the hall stands open where the ship flies in; `shape` says how it is drawn.
 */
export type DepotPart =
  | 'ground'
  | 'hallLeft'
  | 'hallRight'
  | 'hallBack'
  | 'hallRoof'
  | 'habLeft'
  | 'habRight'
  | 'tower'
  | 'cab'
  | 'boom'
  | 'printer'
  | 'crusher'
  | 'tankA'
  | 'tankB'
  | 'tankC'
  | 'dish'
  | 'mast1'
  | 'mast2'
  | 'mast3'
  | 'mast4'
  | 'mast5'
  | 'mast6';
export type DepotShape = 'ground' | 'wall' | 'vault' | 'end' | 'hab' | 'tower' | 'cab' | 'lattice' | 'dome' | 'crusher' | 'tank' | 'dish' | 'mast';
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The hangar hall's door at BAY_MOUTH along x, its back wall at BAY_BACK; its inside half as wide and as high as these (units). */
export const BAY_MOUTH = YARD_END + 2400;
export const BAY_BACK = BAY_MOUTH + 1600;
export const BAY_HALF_WIDTH = 900;
export const BAY_HEIGHT = 900;
/** The tanks' radius (units, 15 m). */
export const TANK_RADIUS = 300;
/** The hall's vault: half a cylinder of this radius (units, 70 m) over the bay, its axis on the ground. */
export const VAULT_RADIUS = 1400;
/** The habitation cylinders' radius (units, 21 m) and how high their saddles lift them (6 m). */
export const HAB_RADIUS = 420;
export const HAB_LIFT = 120;
/** The office tower's and its cab's radii (units, 16 and 26 m), the printer dome's (55 m). */
export const TOWER_RADIUS = 320;
export const CAB_RADIUS = 520;
export const DOME_RADIUS = 1100;
const bayMiddle = (BAY_MOUTH + BAY_BACK) / 2;
const bayHalf = (BAY_BACK - BAY_MOUTH) / 2;
const TOWER_X = BAY_BACK + 1400;
const TOWER_HEIGHT = 2400;
const on = (height: number) => GROUND + height / 2;
const mast = (x: number, z: number) => ({ center: v(x, on(1600), z), half: v(60, 800, 60), shape: 'mast' as const });
export const DEPOT_LAYOUT: Readonly<Record<DepotPart, { center: THREE.Vector3; half: THREE.Vector3; shape: DepotShape }>> = {
  // the crater floor out to the crater's wall, 4.5 km all round
  ground: { center: v(0, GROUND - 4000, 0), half: v(90000, 4000, 90000), shape: 'ground' },
  // the hall is a vault, half a cylinder lying on the ground; its colliders lie inside its shell: side walls, a roof slab, its closed end
  hallLeft: { center: v(bayMiddle, GROUND + 430, -BAY_HALF_WIDTH - 100), half: v(bayHalf, 430, 100), shape: 'wall' },
  hallRight: { center: v(bayMiddle, GROUND + 430, BAY_HALF_WIDTH + 100), half: v(bayHalf, 430, 100), shape: 'wall' },
  hallBack: { center: v(BAY_BACK + 100, GROUND + 525, 0), half: v(100, 525, BAY_HALF_WIDTH), shape: 'end' },
  hallRoof: { center: v(bayMiddle + 100, GROUND + 980, 0), half: v(bayHalf + 100, 80, 850), shape: 'vault' },
  // the habitation cylinders lying on their saddles beside the hall, each colliding as the box inside its round
  habLeft: { center: v(bayMiddle + 200, GROUND + HAB_LIFT + HAB_RADIUS, -VAULT_RADIUS - 200 - HAB_RADIUS), half: v(750, HAB_RADIUS * 0.7, HAB_RADIUS * 0.7), shape: 'hab' },
  habRight: { center: v(bayMiddle + 200, GROUND + HAB_LIFT + HAB_RADIUS, VAULT_RADIUS + 200 + HAB_RADIUS), half: v(750, HAB_RADIUS * 0.7, HAB_RADIUS * 0.7), shape: 'hab' },
  tower: { center: v(TOWER_X, on(TOWER_HEIGHT), 0), half: v(TOWER_RADIUS * 0.7, TOWER_HEIGHT / 2, TOWER_RADIUS * 0.7), shape: 'tower' },
  cab: { center: v(TOWER_X, GROUND + TOWER_HEIGHT + 200, 0), half: v(CAB_RADIUS * 0.7, 200, CAB_RADIUS * 0.7), shape: 'cab' },
  // over the cab with Rask's signs, on a mast that stands on its roof
  boom: { center: v(TOWER_X - 1900, GROUND + TOWER_HEIGHT + 800, 0), half: v(2000, 60, 60), shape: 'lattice' },
  // the printer hall a dome on the ground, colliding as the box inside it
  printer: { center: v(TOWER_X + 2000, GROUND + 300, -1800), half: v(600, 300, 600), shape: 'dome' },
  crusher: { center: v(TOWER_X + 1600, on(1000), 1900), half: v(450, 500, 450), shape: 'crusher' },
  tankA: { center: v(BAY_BACK + 600, GROUND + 700, 2800), half: v(TANK_RADIUS * 0.82, TANK_RADIUS * 0.82, TANK_RADIUS * 0.82), shape: 'tank' },
  tankB: { center: v(BAY_BACK + 1300, GROUND + 700, 3100), half: v(TANK_RADIUS * 0.82, TANK_RADIUS * 0.82, TANK_RADIUS * 0.82), shape: 'tank' },
  tankC: { center: v(BAY_BACK + 600, GROUND + 700, 3500), half: v(TANK_RADIUS * 0.82, TANK_RADIUS * 0.82, TANK_RADIUS * 0.82), shape: 'tank' },
  dish: { center: v(TOWER_X + 3200, on(800), 600), half: v(80, 400, 80), shape: 'dish' },
  // floodlights along the lane, between it and the first rows, on both sides
  mast1: mast(-2 * (RACK_LENGTH + RACK_GAP) + RACK_LENGTH / 2 + RACK_GAP / 2, -2600),
  mast2: mast(RACK_GAP / 2 + RACK_LENGTH / 2, -2600),
  mast3: mast(2 * (RACK_LENGTH + RACK_GAP) + RACK_LENGTH / 2 + RACK_GAP / 2, -2600),
  mast4: mast(-(RACK_LENGTH + RACK_GAP) + RACK_LENGTH / 2 + RACK_GAP / 2, 2600),
  mast5: mast((RACK_LENGTH + RACK_GAP) + RACK_LENGTH / 2 + RACK_GAP / 2, 2600),
  mast6: mast(YARD_END + 900, 2600),
};
export const DEPOT_PARTS = Object.keys(DEPOT_LAYOUT) as DepotPart[];
/** The yard's templates of kind 'rack': the three racks, then the depot's parts in DEPOT_PARTS' order. */
export const DEPOT_TYPE = 3;
/** The landing pad in the hangar hall: its center on the floor, its radius (units, 15 m). */
export const PAD = v(bayMiddle, GROUND, 0);
export const PAD_RADIUS = 300;
/** Where the crusher swallows what is brought to it: over its hopper. */
export const HOPPER = v(DEPOT_LAYOUT.crusher.center.x, GROUND + 1000 + 300, DEPOT_LAYOUT.crusher.center.z);

/**
 * The half extents of each template's collider box (units): 0 a full rack, 1 a rack with gaps, 2
 * an empty frame, then the depot's parts, then the slope under Vesta's claims (VESTA_GROUND_TYPE,
 * see world/vesta), then Occator's ground, domes, gatehouse and reactor (from OCCATOR_TYPE, see world/ceres), then the places after them in PLACE_BOXES.
 */
/** The templates of the campaign's later places, in order: the Solar Wall (see world/wall), Phobos's ground at Stickney (see world/phobos), Callisto's at Valhalla and the Navy's listening post there (see world/callisto), Europa's at the Lineae and the science station in its Crack (see world/europa), Io's at Flux (see world/io), Ganymede's under the Tug Yards (see world/ganymede), the sea of Kraken Mare on Titan (see world/titan), Enceladus's polar plain at the Plumes (see world/enceladus), Iapetus's ridge at Two Faces (see world/iapetus), Miranda's cliff at Verona (see world/miranda), Triton's plain at Memorial and the Navy's Memorial Station on it (see world/triton), Pluto's heart at Last Light (see world/pluto), the Moon's plain at the Ballroom and the Ballroom's dome on it (see world/moon), Mercury's plain at Caloris and the sun miners' camp on it (see world/mercury), Highball's platform, a hall, the bottle's body and neck over Venus (see world/venus), the ground of Europa's Crack as a race world (see world/crack), the Throat of Kraken Mare's as another (see world/throat), Valhalla's as a world fought over with the cruiser Steadfast's parts, the spires of ice and the clones' pads (see world/battlefield). Then the Throat's landmarks (see world/throat): a drilling rig, a sign's pylon, an arch of rock, a beacon tower and an ice tug's wreck; a long block of the ice fallen across the Crack's rift (see world/crack), and the Lineae's ground as a world fought over, its chaos terrain on it (see world/europa); a slab of Highball's round deck and one of the hull under it (see world/venus); a short block of the Crack's ice. */
const PLACE_BOXES = [WALL_HALF, PHOBOS_HALF, CALLISTO_HALF, POST_HALF, EUROPA_HALF, POST_HALF, IO_HALF, GANYMEDE_HALF, SEA_HALF, ENCELADUS_HALF, IAPETUS_HALF, MIRANDA_HALF, TRITON_HALF, MEMORIAL_BOX, PLUTO_HALF, MOON_HALF, DOME_HALF, MERCURY_HALF, POST_HALF, PLATFORM_HALF, HALL_HALF, BODY_HALF, NECK_HALF, CRACK_GROUND_HALF, THROAT_GROUND_HALF, BATTLE_GROUND_HALF, FLOOR_HALF, FLOOR_HALF, ROOF_HALF, HULL_WALL_HALF, TOWER_HALF, TURRET_HALF, SPIRE_BOXES[0].half, PAD_HALF, RIG_HALF, SIGN_HALF, EROSION_BOXES[0].half, BEACON_HALF, WRECK_HALF, ICE_BOXES[0].half, EUROPA_HALF, PLATFORM_HALF, CITY_HULL_HALF, ICE_BOXES[1].half, SPIRE_BOXES[1].half, ...EROSION_BOXES.slice(1).map(({ half }) => half), ...ICE_BOXES.slice(2).map(({ half }) => half), ...SPIRE_BOXES.slice(2).map(({ half }) => half)];
export const RACK_BOXES: readonly THREE.Vector3[] = [...[0, 1, 2].map(() => v(RACK_LENGTH / 2, RACK_HEIGHT / 2, RACK_DEPTH / 2)), ...DEPOT_PARTS.map((part) => DEPOT_LAYOUT[part].half), SLOPE_HALF, ...OCCATOR_BOXES, ...PLACE_BOXES];
/** The template of the slope under Vesta's claims in the yards' set. */
export const VESTA_GROUND_TYPE = DEPOT_TYPE + DEPOT_PARTS.length;
/** The first of Occator's templates in the yards' set (see world/ceres, occatorGround). */
export const OCCATOR_TYPE = VESTA_GROUND_TYPE + 1;
/** The Solar Wall's template in the yards' set (see world/wall), the first of PLACE_BOXES. */
export const WALL_TYPE = RACK_BOXES.length - PLACE_BOXES.length;
/** Phobos's ground at Stickney (see world/phobos): a box whose top is the moon's relief. */
export const PHOBOS_TYPE = WALL_TYPE + 1;
/** Callisto's ground at Valhalla (see world/callisto): a box whose top is the moon's relief. */
export const CALLISTO_TYPE = WALL_TYPE + 2;
/** The Navy's old listening post at Valhalla (see world/callisto). */
export const POST_TYPE = WALL_TYPE + 3;
/** Europa's ground at the Lineae (see world/europa): a box whose top is the shell's relief, the Crack cut into it. */
export const EUROPA_TYPE = WALL_TYPE + 4;
/** The science station on the Crack's floor (see world/europa, world/outposts). */
export const STATION_TYPE = WALL_TYPE + 5;
/** Io's ground at Flux (see world/io): a box whose top is the moon's relief, the patera and the mesa on it. */
export const IO_TYPE = WALL_TYPE + 6;
/** Ganymede's ground under the Tug Yards (see world/ganymede): a box whose top is the moon's relief. */
export const GANYMEDE_TYPE = WALL_TYPE + 7;
/** Kraken Mare's sea on Titan (see world/titan): a box whose top is the sea's still surface. */
export const TITAN_TYPE = WALL_TYPE + 8;
/** Enceladus's ground at the Plumes (see world/enceladus): a box whose top is the moon's relief, the tiger stripes cut into it. */
export const ENCELADUS_TYPE = WALL_TYPE + 9;
/** Iapetus's ground at Two Faces (see world/iapetus): a box whose top is the moon's relief, the ridge along its equator. */
export const IAPETUS_TYPE = WALL_TYPE + 10;
/** Miranda's ground at Verona (see world/miranda): a box whose top is the moon's relief, the cliff across it. */
export const MIRANDA_TYPE = WALL_TYPE + 11;
/** Triton's ground at Memorial (see world/triton): a box whose top is the moon's relief. */
export const TRITON_TYPE = WALL_TYPE + 12;
/** The Navy's Memorial Station on Triton (see world/triton, world/geysers). */
export const MEMORIAL_TYPE = WALL_TYPE + 13;
/** Pluto's ground at Last Light (see world/pluto): a box whose top is its relief, the heart's cells and the mountains beside it. */
export const PLUTO_TYPE = WALL_TYPE + 14;
/** The Moon's ground at the Ballroom (see world/moon): a box whose top is its relief. */
export const MOON_TYPE = WALL_TYPE + 15;
/** The Ballroom's dome on the Moon (see world/moon). */
export const BALLROOM_TYPE = WALL_TYPE + 16;
/** Mercury's ground at Caloris (see world/mercury): a box whose top is its relief. */
export const MERCURY_TYPE = WALL_TYPE + 17;
/** The sun miners' camp at Caloris (see world/mercury, world/outposts). */
export const CAMP_TYPE = WALL_TYPE + 18;
/** Highball's pieces over Venus (see world/venus, cityPlacements): the platform, a hall, the bottle's body and its neck, a slab of the round deck and one of the hull. */
export const CITY_TYPES = { platform: WALL_TYPE + 19, hall: WALL_TYPE + 20, bottle: WALL_TYPE + 21, neck: WALL_TYPE + 22, slab: WALL_TYPE + 41, hull: WALL_TYPE + 42 };
/** The ground of Europa's Crack as a race world (see world/crack): a box whose top is the Lineae's relief, longer along the Crack. */
export const CRACK_TYPE = WALL_TYPE + 23;
/** The ground of the Throat of Kraken Mare as a race world (see world/throat): a box whose top is the strait's sea and banks. */
export const THROAT_TYPE = WALL_TYPE + 24;
/** Valhalla's spires of ice (see world/battlefield, SPIRE_FORMS), as the eroded rock is. */
export const SPIRE_TYPES: readonly number[] = SPIRE_BOXES.map((_, k) => WALL_TYPE + (k < 2 ? [32, 44][k] : 40 + EROSION_BOXES.length + ICE_BOXES.length + k));
/** Valhalla as a world fought over (see world/battlefield): its ground, the cruiser Steadfast's bow and stern halves (each its floor, with the half's looks), roof, walls, command citadel and turrets, the spires of ice and a clone's pad. */
export const BATTLE_TYPES: BattleTypes = { ground: WALL_TYPE + 25, bow: WALL_TYPE + 26, stern: WALL_TYPE + 27, roof: WALL_TYPE + 28, wall: WALL_TYPE + 29, tower: WALL_TYPE + 30, turret: WALL_TYPE + 31, spires: SPIRE_TYPES, pad: WALL_TYPE + 33 };
/** The Throat's landmarks (see world/throat, LANDMARKS): the drilling rig, the sign's pylon, the beacon tower, the ice tug's wreck. */
export const STRAIT_TYPES = { rig: WALL_TYPE + 34, sign: WALL_TYPE + 35, tower: WALL_TYPE + 37, wreck: WALL_TYPE + 38 } as const;
/** The rock washed out of the Throat's banks (see world/throat, EROSIONS), each piece its largest box, the others reaching out of it (RACK_PARTS). */
export const EROSION_TYPES: readonly number[] = EROSION_BOXES.map((_, k) => WALL_TYPE + (k ? 44 + k : 36));
/** The plates of ice fallen in the Crack's rift (see world/crack, ICE_FORMS), as the eroded rock is. */
export const ICE_TYPES: readonly number[] = ICE_BOXES.map((_, k) => WALL_TYPE + (k < 2 ? [39, 43][k] : 42 + EROSION_BOXES.length + k));
/** The boxes a template collides as besides its own (units, about its middle; see AsteroidField.attach), by its type. */
export const RACK_PARTS = new Map([...EROSION_TYPES.map((type, k) => [type, EROSION_BOXES[k].parts] as const), ...ICE_TYPES.map((type, k) => [type, ICE_BOXES[k].parts] as const), ...SPIRE_TYPES.map((type, k) => [type, SPIRE_BOXES[k].parts] as const), [MEMORIAL_TYPE, MEMORIAL_PARTS] as const, [CITY_TYPES.hull, HULL_PARTS] as const, [STRAIT_TYPES.sign, SIGN_PARTS] as const, [BATTLE_TYPES.tower, TOWER_PARTS] as const, [BATTLE_TYPES.turret, TURRET_PARTS] as const]);
/** The Lineae's ground as a world fought over (see world/europa, fightHeight): a box whose top is the shell's relief, the Crack cut into it and the chaos's rafts beside it. */
export const LINEAE_TYPE = WALL_TYPE + 40;
/** The templates whose top is a ground of hills and hollows (see Relief), by their index in RACK_BOXES: Occator's, Phobos's, Callisto's, Europa's, Io's, Ganymede's, Enceladus's, Iapetus's, Miranda's, Triton's, Pluto's, the Moon's and Mercury's, the Crack's and the Throat's as race worlds, Valhalla's and the Lineae's as worlds fought over, and Titan's sea. */
const RELIEFS = new Map<number, Relief>([
  [OCCATOR_TYPE, occatorRelief],
  [PHOBOS_TYPE, groundRelief],
  [CALLISTO_TYPE, callistoRelief],
  [EUROPA_TYPE, europaRelief],
  [IO_TYPE, ioRelief],
  [GANYMEDE_TYPE, ganymedeRelief],
  [TITAN_TYPE, seaRelief],
  [ENCELADUS_TYPE, enceladusRelief],
  [IAPETUS_TYPE, iapetusRelief],
  [MIRANDA_TYPE, mirandaRelief],
  [TRITON_TYPE, tritonRelief],
  [PLUTO_TYPE, plutoRelief],
  [MOON_TYPE, moonRelief],
  [MERCURY_TYPE, mercuryRelief],
  [CRACK_TYPE, crackRelief],
  [THROAT_TYPE, throatRelief],
  [BATTLE_TYPES.ground, battleRelief],
  [LINEAE_TYPE, lineaeRelief],
]);
export const RACK_RELIEFS: readonly (Relief | null)[] = RACK_BOXES.map((_, type) => RELIEFS.get(type) ?? null);

/**
 * Where the racks stand: on the ground in rows along the field's x axis; the row through the
 * middle stays open, the lane to the depot. A rack in four stands empty, one in three has gaps.
 * Solid pieces: they never break, never move.
 */
export function boneyardRacks(): Placement[] {
  const r = new Randomizer(YARD_SEED);
  const racks: Placement[] = [];
  const level = new THREE.Quaternion();
  for (let row = -4; row <= 4; row++) {
    for (let column = -3; column <= 3; column++) {
      const roll = r.nextFloat();
      if (row === 0) continue;
      racks.push({
        kind: 'rack',
        type: roll < 0.25 ? 2 : roll < 0.55 ? 1 : 0,
        scale: 1,
        position: new THREE.Vector3(column * (RACK_LENGTH + RACK_GAP), RACK_Y, row * ROW_SPACING),
        orientation: level,
        solid: true,
      });
    }
  }
  // the crater floor is a world's ground: flown over, never round (see Placement.ground)
  DEPOT_PARTS.forEach((part, k) => racks.push({ kind: 'rack', type: DEPOT_TYPE + k, scale: 1, position: DEPOT_LAYOUT[part].center.clone(), orientation: level, solid: true, ground: part === 'ground' }));
  return racks;
}

/**
 * Psyche's pull at its surface (units/s²): 0.130 m/s², about 0.013 g, its GM of 1.601 × 10⁹ m³/s²
 * (a mass of 2.40 × 10¹⁹ kg; Farnocchia et al. 2024, AJ 168, 21) over its mean radius of 111 km
 * squared (Shepard et al. 2021, PSJ 2, 125: 222 km across), both as JPL's Small-Body Database lists them.
 */
export const PSYCHE_FALL = 2.6;
/** Psyche's mean radius (units, 111 km); its surface beyond the crater's wall lies a little below the crater floor. */
export const PSYCHE_RADIUS = 2_220_000;
export const PSYCHE_BELOW = -GROUND + 1500;
export const PSYCHE_CENTER = new THREE.Vector3(0, -(PSYCHE_RADIUS + PSYCHE_BELOW), 0);
/** The crater's wall: rising from the floor at CRATER_RADIUS (units, 4.6 km) to its crest at CRATER_CREST (5.6 km), CRATER_HEIGHT high (400 m). */
export const CRATER_RADIUS = 92000;
export const CRATER_CREST = 112000;
export const CRATER_HEIGHT = 8000;
