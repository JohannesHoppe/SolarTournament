import * as THREE from 'three';
import { acos, atan, cos, hypot, sin } from '../detmath';
import { ROUND_SECONDS } from '../music/songs';
import { quaternionAngleTo, rotateTowards, rotateX, rotateY, setRotation, slerp } from '../detthree';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import { bore, bores, type WallPoint } from '../world/nozzle';
import { blowSpin, blowState, FIELD_RADIUS, outline, RAMMED, raySphere, type Asteroid, type AsteroidField, type Obstacle, type ShovedState } from '../world/asteroids';
import { contact, MASS, share } from '../world/bodies';
import { ARENA_LIMIT } from '../world/arena';
import { boxContact, rayBox } from '../world/boxes';
import { shelter, unshelter } from '../world/space';
import { ARMOR_TILE, armorSurface, boxUv, lacquer, polishedGold, shine } from '../view/surfaces';
import type { Homing } from './torpedoes';
import { bare, COURT_CUT, facing as turnedOut, Plating, SKIN, SMALL_CUT } from './fleetarmor';
import { litWindows, type Pane } from '../view/windows';
import { sides, storeyCorners, type Face } from '../world/plates';
import { Elevation, EMPHASES, machinery } from './machinery';
import { COMET_REACH, COMET_SPEED, cometEnd, cometStart, courseAt, PIECE_RADIUS, routeNearest, SHOWER_LENGTH, SHOWER_WIDE, type Comet } from './comet';
import { msg, t } from '../i18n/i18n';
import { NOVA_RADIUS } from './items';
import { JINK_SCATTER, JINK_SCATTER_MAX, SIEGE_DISTANCE } from '../ship/bots';
import { METERS_PER_UNIT, RCS_THRUST } from '../ship/flight';
import { AIR_BURN, type Air } from '../world/air';
import { MAX_HEAT, OVERHEAT_RESUME, RADIATE, SUN_ABSORB } from '../ship/ship';
import { deadInterceptor } from '../ship/models';
import { PlumeLook } from '../view/plume';
import { hazeUniforms } from '../view/haze';
import { glintHeld, mirrorPolished } from '../view/skylight';
/** The glow of its drives' plume, hotter than a fighter's. */
const PLUME_GLOW = new THREE.Color(1, 0.48, 0.18);

/**
 * The President's Fleet: every Host on one side against a battleship of the President, one in
 * every round. The President wants blood and sends battleships into the ring, because he can.
 * The Hosts win the round when it goes down; when the time runs out first, it got away, and
 * the President wins.
 *
 * A battleship, a carrier of dark armor plates with fine gold mouldings, 1,150 m long, circles the field along its outer rocks like a shark. It has
 * six laser batteries, two drives and a reactor under an armored dome; its hull itself takes
 * no harm. Every laser hit on a part counts; a part takes ZONE_HITS hits. Its phases follow
 * from what is left of it:
 *
 * - while more than half its batteries stand, it circles and its batteries fire;
 * - with half of them gone, it turns its stern on the nearest pilot and lights its drives: its
 *   drive plume, a kilometer and a half of plasma, burns whatever is in it;
 * - with every battery gone, the dome over the reactor opens; the reactor's end is the ship's.
 *
 * Without drives it only drifts: straight on as fast as it flew, or falling where something pulls
 * it (see Fleet.drift), its guns still firing. Once it is out of the arena, or in a massive body, it
 * has lost (see Fleet.strayed): nobody blows it up. Nor has it got away when the time runs out first
 * (see Fleet.lost). A battleship that goes down takes every ship within SINK_BLAST along.
 *
 * Its hull blocks the line of sight like a rock: a battery does not fire through it, and a pilot
 * on the far side is hidden from the others. Its hangar deck runs open through it from flank to
 * flank (see HANGARS): ships fly through, beams and sight pass along it. A torpedo locks on a part as on a ship and goes off
 * on it, or on the hull; it counts TORPEDO_HITS hits on every part it goes off near. A nova
 * core breaks the parts close to it outright and takes a share of the rest it reaches (see
 * novaShare).
 *
 * Everything collides with it, its turrets, bells and bared reactor included: it keeps clear of
 * the pieces of the field too heavy to ram aside (see DODGE_MASS) and rams the lighter ones aside
 * (see Fleet.ram); wreckage grinds to dust on it, probes bounce off it, a comet's head breaks up
 * on it and its shower bursts there.
 *
 * Online the lead browser flies the battleship and sends where it is with the round clock (see
 * Fleet.toState), and tells every browser how its hull shoved a piece of the field (see rams);
 * every laser hit on a part goes to every browser, so all count the same hits.
 * Each browser fires the batteries at the ships it runs, and burns them in the plume.
 */
export type ZoneKind = 'battery' | 'drive' | 'reactor';
/** What hits a part: a ship's laser, a torpedo, a nova core. */
export type FleetWeapon = 'laser' | 'torpedo' | 'nova';
/**
 * The battleship's size (a factor). Its hull, citadels and parts are laid out in design
 * units and grown by FLEET_SCALE into the world, while its hangar deck keeps its size in world
 * units, made for a fighter to fly through (see HANGAR_WIDTH): at 1.5 the hull is 1,065 m long
 * and a tunnel 75 m wide is a narrow slot in its flank, as a hangar is in a ship of that size.
 * What the battleship does (speeds, hits, ranges, the plume's reach, the blast) does not grow
 * with it.
 */
export const FLEET_SCALE = 1.5;
/** A length of the battleship's design in world units. */
const sized = (length: number) => length * FLEET_SCALE;
/** A geometry of the battleship's design grown into the world. */
const grow = <T extends THREE.BufferGeometry>(geometry: T): T => geometry.scale(FLEET_SCALE, FLEET_SCALE, FLEET_SCALE);
export const ZONE_NAMES: Record<ZoneKind, string> = { battery: msg('Battery'), drive: msg('Drive'), reactor: msg('Reactor') };
/**
 * How far a ship attacking a part turns its way there towards the side the part faces (see
 * siegeFrom): straight in from that side, at 27° from it coming from abeam, and from the other
 * side round to that side.
 */
const SIEGE_FACE = 2;
/** Hits a part takes. */
export const ZONE_HITS: Record<ZoneKind, number> = { battery: 64, drive: 188, reactor: 188 };
/** A torpedo counts this many hits on every part it goes off within TORPEDO_REACH of (units, 20 m beyond the part): about a sixth of a battery. */
export const TORPEDO_HITS = 10;
const TORPEDO_REACH = 400;
/**
 * A nova core going off is the end of whatever lies close: a part whose surface lies within
 * NOVA_SHATTER of it (units, 200 m) breaks outright. Farther out it takes a share of the hits
 * the part takes in all, falling evenly to NOVA_EDGE at the core's reach (NOVA_RADIUS, 800 m):
 * a third of a battery at the edge is two torpedoes' worth, at 500 m about four. Everything
 * within 800 m of it is gone, so the battleship's parts there take more than any torpedo, and
 * a core set off on its deck can take out several batteries at once; the reactor stays sealed
 * under its dome until the batteries are gone, as against every weapon.
 */
export const NOVA_SHATTER = 4000;
export const NOVA_EDGE = 1 / 3;
/** The share of a part's hits a nova core takes whose surface lies `distance` from it (units): 1 within NOVA_SHATTER, NOVA_EDGE at NOVA_RADIUS, nothing beyond. */
export function novaShare(distance: number): number {
  if (distance > NOVA_RADIUS) return 0;
  return 1 - (1 - NOVA_EDGE) * THREE.MathUtils.clamp((distance - NOVA_SHATTER) / (NOVA_RADIUS - NOVA_SHATTER), 0, 1);
}
/** Points for a hit on a part, for the hit that breaks one, and for every ship of the side when the battleship goes down. */
export const FLEET_HIT_POINTS = 10;
export const ZONE_POINTS: Record<ZoneKind, number> = { battery: 150, drive: 200, reactor: 1000 };
export const SINK_POINTS = 500;
/** The battleship comes this long after the round starts (s of field time). */
export const ARRIVAL = 12;
/** A battleship circles the center (see ORBIT) at FLEET_SPEED (units/s, 30 m/s); it turns at FLEET_TURN (rad/s). */
export const FLEET_SPEED = 600;
const FLEET_TURN = 0.12;
/** A battery fires every BATTERY_PERIOD seconds at the nearest ship within BATTERY_RANGE (units, 1.5 km) it sees. */
export const BATTERY_PERIOD = 1.6;
/** Each battery fires this much (s) before the one mounted after it, so they never fire as one. */
const BATTERY_STAGGER = 0.27;
/** Before its turn a battery's eyes and muzzles light up over BATTERY_CHARGE (s), and go out over BATTERY_COOL after it; between, its eyes only smolder. */
const BATTERY_CHARGE = 0.7;
const BATTERY_COOL = 0.25;
const BATTERY_SMOLDER = 0.12;
/** The light in the middle of an eye at its brightest, and the points of its disk (its middle, its rim's sixteen and the first again). */
const EYE_LIGHT = 7;
const EYE_POINTS = 18;
/** How brightly a battery's eyes burn at a field time (0 to 1): dark while it is too hot to fire. */
export function batteryEyes(zone: number, clock: number, overheated: boolean): number {
  if (overheated) return 0;
  const turn = (clock + zone * BATTERY_STAGGER) / BATTERY_PERIOD;
  const since = (turn - Math.floor(turn)) * BATTERY_PERIOD;
  const charge = Math.max(0, 1 - (BATTERY_PERIOD - since) / BATTERY_CHARGE);
  return Math.max(BATTERY_SMOLDER, charge * charge, 1 - since / BATTERY_COOL);
}
/** The field's clock pulled back by less than this (s) is the lead's word nudging it; by more, a field set anew. */
const CLOCK_NUDGE = 1;
export const BATTERY_RANGE = 30000;
/**
 * The parts' heat, by the fighters' rules (see ship/ship): each part's radiators shed RADIATE and
 * a sunlit part takes in the sunlight's SUN_ABSORB, both of a fighter's heat capacity per second
 * and both divided by the part's size against a fighter's (its radius over FIGHTER_SIZE, units,
 * 17.5 m: half a fighter's length), since sunlight and radiators go with a part's surface and its
 * heat capacity with its bulk: a battery (22.5 m) heats and cools 1.3 times slower than a fighter,
 * a drive (36 m) 2.1 times, the reactor (31.5 m) 1.8 times. A shot heats its battery by
 * BATTERY_SHOT_HEAT (of MAX_HEAT): in shade its radiators shed more than it fires in (9.4 against
 * 15.5 a second), in the Corona's sun the sunlight alone outdoes them (23 against 15.5). A battery
 * that reaches MAX_HEAT falls silent until it has cooled to OVERHEAT_RESUME, which only a shadow
 * lets it; a drive that full falters, its plume out; and every part full in the sun burns as a
 * fighter's hull does (AIR_BURN of its hits per hundred, per unit of heat beyond its radiators).
 * The lead browser reckons the sunlight every SUN_CHECK (s of field time) from SUN_PROBE (units,
 * 5 km) out along the sun, and sends the heat with the battleship (see toState).
 */
const FIGHTER_SIZE = 350;
const BATTERY_SHOT_HEAT = 15;
const SUN_CHECK = 0.25;
const SUN_PROBE = 100000;
/**
 * A battery's beam crosses its 1.5 km in 5 µs: no ship outruns it, however fast, and what it
 * misses by is its turret's aim. The turret aims where the target is going on the motion it
 * tracked, as a bot does (see ship/bots, senseJink): a target that changes its motion across the
 * line of sight scatters the aim, by a whole ship radius at half the thrusters' push (5 g), at
 * most JINK_SCATTER_MAX radii, and the beam hits as often as the hull covers the scatter's disc
 * (one over the scatter squared, all of it within a radius). It cannot follow a ship whose line
 * of sight swings faster than its mount slews (BATTERY_SLEW, rad/s, about 29°/s, a heavy naval
 * gun mount's): crossing speed over distance, 250 m/s within 500 m; such a ship it misses. Its
 * pointing jitter grows with the distance: close BATTERY_AIM, at the edge of its range half of
 * that. Steady flight is easy to hit; jinking, and flying close across the hull, save a pilot.
 */
export const BATTERY_AIM = 0.6;
export const BATTERY_SLEW = 0.5;
/** A battery's beam is heavier than a ship's laser: on top of what a laser does where it strikes, it takes this much hull. */
export const BATTERY_DAMAGE = 10;
/** The drive plume: PLUME_REACH long (units, 1.5 km), spreading by PLUME_SPREAD per unit; PLUME_HEAT heat and PLUME_BURN hull per second within PLUME_CORE (units, 300 m) of the nozzles, then falling off with the square of the distance, a twenty-fifth at its end. */
export const PLUME_REACH = 30000;
const PLUME_CORE = 6000;
const PLUME_SPREAD = 0.12;
export const PLUME_HEAT = 150;
export const PLUME_BURN = 40;
/** It lights its drives once its stern points within PLUME_AIM (rad) of its target, a pilot within PLUME_HUNT (units, 1.8 km). */
const PLUME_AIM = 0.25;
const PLUME_HUNT = 36000;
/** A battleship going down burns SINK_SECONDS with its reactor critical, then goes up and destroys every ship within SINK_BLAST of it (units, 1 km). */
export const SINK_SECONDS = 4;
export const SINK_BLAST = 20000;
/** Nothing of a battleship lies farther than this from its center (units, 640 m): its stern's nozzles at 580 m, and room. */
const REACH = sized(8500);
/** It comes in from this far out (units, 2.7 km), its whole hull inside the arena's edge. */
const ENTRY = ARENA_LIMIT - REACH;
/** How far out from the center's axis it comes in at a height (units): as far as its whole hull stays inside the arena's edge. */
const entryRadius = (height: number) => Math.sqrt(ENTRY * ENTRY - height * height);
/** The nozzles' plane behind the center (units, 580 m along the hull), and how far the plume reaches out from its axis there, around both drive bells (units, 105 m). */
const NOZZLES = sized(7700);
const PLUME_BASE = sized(1400);
/** The flight deck's height above the hull's center, and the keel's depth below it (design units). */
const DECK_TOP = 1300;
const KEEL = -1100;
/**
 * The battleship's sensors see a comet's route (see comet.ts) FLEET_LOOKOUT seconds before its
 * head passes nearest it; while that route runs within FLEET_CLEAR of its center (units, 1,424.5 m:
 * the shower's width of 700 m, a piece of 12 m, its own reach of 637.5 m and 75 m to spare) it leaves its orbit and burns
 * straight away from the route at EVADE_SPEED (units/s, 50 m/s), turning onto that course
 * EVADE_BURN times as hard as onto its orbit, until the shower has passed. Clear of the route
 * by FLEET_CLEAR from right on it takes it about 30 s (28.5 s at full speed, 1.7 s more while its
 * course turns over at STEER × EVADE_BURN). With its drives shot out it cannot get away.
 */
const FLEET_LOOKOUT = 40;
const FLEET_CLEAR = SHOWER_WIDE + PIECE_RADIUS + REACH + 1500;
const EVADE_SPEED = 1000;
const EVADE_BURN = 2;
/** How fast the battleship takes up its orbit's course (per s). */
const STEER = 0.3;
/**
 * Its orbit runs at a height of its own above or below the field's plane, its lane: of the
 * heights within LANE_MAX (units, 600 m) in steps of LANE_STEP (25 m), the one nearest the
 * plane whose band around the center (where its level hull reaches on the orbit, from its entry
 * in to the orbit) the fewest pieces of the field cross on their way, each with ROCK_CLEAR to
 * spare. It follows from the field as laid out, the same on every browser: over the Rings' sheet
 * of ice, say; over a planet's air no lower than HOLD_OVER_DECK asks, above LANE_MAX if need be.
 * It comes in at that height and holds it.
 */
const LANE_MAX = 12000;
const LANE_STEP = 500;
/**
 * In a planet's air its lane runs no lower than keeps the hold of a ship attacking any of its
 * parts this far over the cloud deck (units, 50 m, see deckFloor): every part shows itself in
 * the clear air over the deck, the batteries under its keel too.
 */
const HOLD_OVER_DECK = 1000;
/** How many points along a piece's orbit (or its way through a round) the lane is checked at. */
const LANE_SAMPLES = 120;
/** Its hull keeps this far from every piece of the field it dodges (units, 60 m, see DODGE_MASS), the piece's whole reach counted. */
const ROCK_CLEAR = 1200;
/**
 * Its sensors follow each piece of the field it dodges ROCK_LOOKOUT seconds ahead (in steps of
 * ROCK_STEP), where the field time puts it, against its own course straight on: a piece that
 * would come within ROCK_CLEAR of the hull pushes it aside, square to their closing while there
 * is time to pass it and, once it is close, straight away from it where the hull comes nearest
 * it, at up to ROCK_EVADE (units/s, 50 m/s) on top of its course, the harder the sooner the
 * contact, turning onto that course EVADE_BURN times as hard as onto its orbit. Its thrusters do
 * this, so it works with the drives shot out too. It turns its hull only where the turn stays
 * half ROCK_CLEAR clear of such a piece, and nearer already, never on towards it.
 */
const ROCK_LOOKOUT = 20;
const ROCK_STEP = 0.5;
const ROCK_EVADE = 1000;
/**
 * It keeps clear (see ROCK_LOOKOUT) only of pieces of at least a quarter of its own mass (MASS in
 * world/bodies), a piece welded into a structure weighed as the whole structure: a piece that heavy would slow it hard or throw it about. A lighter one it does
 * not dodge: its hull rams it aside (see Fleet.ram), the two trading momentum by their masses, so
 * a chunk of ice a tenth of its mass costs it a tenth of its speed into the chunk, one of a
 * quarter of its mass at most a quarter, which its drives win back within seconds.
 */
export const DODGE_MASS = MASS.battleship / 4;
/**
 * Rock, ice and junk meeting its armor at the speeds of the arena crush rather than bounce: they
 * part with RAM_RESTITUTION of the speed they met at, and sliding along the hull loses RAM_FRICTION
 * times the blow. A piece takes a tumble from where it was struck, at most RAM_SPIN (rad/s) more.
 */
const RAM_RESTITUTION = 0.2;
const RAM_FRICTION = 0.3;
const RAM_SPIN = 0.3;
/**
 * A contact that would change the speed of a piece heavier than the hull by less than
 * RAM_RESTING (units/s, 1 m/s) bounces the hull off it as off something that does not move, and
 * the piece keeps its course (a share that small is not worth a word to every browser). A lighter
 * piece leaves the hull at RAM_RESTING at least however gently it was touched, so a hull pressing
 * on it does not shove it again frame after frame. A piece shoved out of the hull is left
 * RAM_GAP clear of it (units, 5 cm).
 */
const RAM_RESTING = 20;
const RAM_GAP = 1;
/**
 * A ram costs a part it strikes (a battery, a drive, the reactor, within TORPEDO_REACH of where
 * the piece meets the hull) hits by its energy: the energy the two lose meeting (½ μ v² (1 − e²),
 * μ the reduced mass, v the speed they close at, e RAM_RESTITUTION), of which the softer rock,
 * ice or junk takes the most, crushing; RAM_ARMOR of it goes into the armor, a hit for every
 * RAM_HIT_JOULES (J), what a torpedo's warhead puts into a part for each of its TORPEDO_HITS (its
 * 42 MJ, see game/torpedoes). Less than a hit the armor takes without harm. A chunk of ice of 20 m
 * met at the cruising 30 m/s frees some 1.6 GJ, 38 hits: nearly as much as four torpedoes. The hull
 * itself, between its parts, the Games keep whole (see README).
 */
const RAM_ARMOR = 0.1;
const RAM_HIT_JOULES = 4.2e6;

/** The hits a part takes from a piece of `mass` (kg) meeting the hull there closing at `approach` (units/s; see RAM_ARMOR). */
export function ramHits(mass: number, approach: number): number {
  const speed = approach * METERS_PER_UNIT;
  const reduced = (mass * MASS.battleship) / (mass + MASS.battleship);
  return Math.floor((0.5 * reduced * speed * speed * (1 - RAM_RESTITUTION * RAM_RESTITUTION) * RAM_ARMOR) / RAM_HIT_JOULES);
}
/** A piece that reaches into the hull is pushed out again at most this many times a frame, for the colliders a push moves it into. */
const RAM_PASSES = 3;
/** Two crossed boxes hold a round body (see Fleet's `round`): each its full width one way and this share of it the other. */
const CROSS = 0.55;
/**
 * A cross section of the hull at `z` (in its frame; the bow points along -z): the flight
 * deck on top at DECK_TOP, `half` wide to each side; the armored belt drops straight from the
 * deck's edges to `belt`; below it the hull slopes in to the keel, `keelHalf` wide at `keel`.
 */
type Section = { z: number; half: number; top: number; belt: number; keelHalf: number; keel: number };
/**
 * The hull from bow to stern (design units), straight between its sections: a dagger 83 m wide
 * at the bow, its keel rising there, widening to 285 m 350 m aft and to 345 m at the
 * citadel's back, narrowing again over the drive section to the stern plate 1,065 m
 * from the bow.
 */
const SECTIONS: readonly Section[] = [
  { z: -7200, half: 550, top: DECK_TOP, belt: 900, keelHalf: 200, keel: 500 },
  { z: -2500, half: 1900, top: DECK_TOP, belt: -100, keelHalf: 1200, keel: KEEL },
  { z: 5400, half: 2300, top: DECK_TOP, belt: -200, keelHalf: 1200, keel: KEEL },
  { z: 7000, half: 1900, top: 1200, belt: -300, keelHalf: 1000, keel: -900 },
];
/**
 * A battleship circles the center this far out (units, 2.5 km), its inner flank along the outer
 * rocks and its outer one some 670 m inside the arena's edge, so a pilot can attack it from
 * every side.
 */
const ORBIT = FIELD_RADIUS * 1.05 + sized(Math.max(...SECTIONS.map((s) => s.half)));
/**
 * The citadels (design units, in its frame): low wedges of armor on the hull's back and, turned
 * over, on its belly, from their fore ends to the drive section: half their width at the foot and
 * their height at each station, their flanks leaning in by CITADEL_SLOPE of the width. The upper
 * one starts narrow enough to leave the batteries beside it their arcs, the lower one behind the
 * battery under the keel.
 */
const CITADEL_SLOPE = 0.45;
const CITADELS: readonly { side: 1 | -1; foot: number; lines: readonly { z: number; half: number; high: number }[] }[] = [
  { side: 1, foot: DECK_TOP, lines: [{ z: 500, half: 450, high: 90 }, { z: 2100, half: 1350, high: 560 }, { z: 4200, half: 1950, high: 820 }, { z: 5400, half: 1800, high: 760 }, { z: 6800, half: 1100, high: 260 }] },
  { side: -1, foot: KEEL, lines: [{ z: 3000, half: 250, high: 80 }, { z: 3900, half: 850, high: 480 }, { z: 5400, half: 1050, high: 620 }, { z: 6800, half: 700, high: 200 }] },
];
/** The radiators' roots and tips (design units, x out to a side and y): the upper pair's, the lower pair's. */
const RADIATOR_UP = [[1750, 1150], [2550, 2500]] as const;
const RADIATOR_DOWN = [[1550, -500], [2700, -1400]] as const;
/** Where the batteries sit (design units, in its frame): two on sponsons forward, two on the deck's edges beside the citadel, two under the keel. */
const BATTERY_MOUNTS: readonly (readonly [number, number, number])[] = [
  [1800, DECK_TOP + 150, -4000],
  [-1800, DECK_TOP + 150, -4000],
  [1800, DECK_TOP + 150, 1500],
  [-1800, DECK_TOP + 150, 1500],
  [0, KEEL - 350, -3000],
  [0, KEEL - 350, 2500],
];
/** The trench of windows under the deck's edge: how far its upper and lower edge lie under the deck (units), and its two decks of ports. */
const TRENCH = [120, 380] as const;
const TRENCH_DECKS = [185, 315] as const;
/** The strakes of a citadel's tall flanks (shares of their height), two strips between them left to its windows. */
const CITADEL_ROWS = [[0, 0.34], [0.42, 0.58], [0.66, 1]] as const;
/** The frames that show through the hull's armor (design units along it): round the whole hull, and on its flanks between the hangars. */
const FRAMES = [-5600, -2600, 5290] as const;
const PIERS = [-90, 1900, 3700] as const;
/** How far the armored casemate of the bow's hangar door stands out of the hull (design units). */
const DOOR_DEPTH = 220;
/**
 * The hangar deck, in world units whatever the battleship's size: three tunnels run straight
 * across the hull under the flight deck, from the belt of one flank to the other's (310 to
 * 340 m), centered at HANGARS along the hull (units, in its frame), HANGAR_PITCH of the design
 * apart. Each is HANGAR_WIDTH clear along the hull (75 m) between the machinery on its walls,
 * and runs from HANGAR_FLOOR to HANGAR_CEILING (53 m), the flight deck 49 m thick above it. A
 * fighter's hit sphere (34 m across) has 20 m to spare to either side and 9.5 m above and below:
 * room to fly through at fighting speed, little to wander. The walls between them are 60 m
 * thick, the machinery on both sides included. Nothing in them collides but floor, ceiling and
 * walls, so rays, sight and torpedoes pass through along a tunnel.
 */
export const HANGAR_WIDTH = 1500;
export const HANGAR_FLOOR = -80;
export const HANGAR_CEILING = 980;
const HANGAR_PITCH = 1800;
export const HANGARS: readonly number[] = [0, 1, 2].map((i) => sized(1000 + i * HANGAR_PITCH));
/** The mouths are cut this much wider than a tunnel's clear width on both sides (units, 3 m), showing the front layer of the machinery on its walls. */
const HANGAR_REVEAL = 60;
/**
 * The machinery on a hangar's walls (see game/machinery) reaches this deep behind the clear
 * width's edge (units, 6 m): all of it inside the wall's collider, so nothing in a tunnel stands
 * in the way, and deep enough to lie in layers, one thing in front of another.
 */
const HANGAR_MACHINERY = 120;
/**
 * A tunnel's machinery is drawn in full only while the camera is in the hangar deck or this close
 * to it (units, 100 m: two thirds of a second at 150 m/s, so it is there before a ship flies in),
 * and only the tunnel's nearest the camera along the hull: from inside one tunnel the others are
 * out of sight. Everywhere else each wall is a flat picture of it (see Elevation), a plate of
 * two triangles.
 */
const HANGAR_APPROACH = 2000;
/**
 * The walls' pictures share one texture with the hangar deck's baked colors: six walls one above
 * another, each in a slot of ELEVATION_SLOT rows, ELEVATION_WIDTH across (a picture of
 * ELEVATION_ROWS, a texel about 33 cm across the hull at the widest wall and 37 cm up), and a
 * white block above them that every other piece of the deck samples, so its vertex colors show as
 * they are and all of it stays one mesh. A slot is a multiple of 32 rows, so down to the mipmap
 * 32 times coarser no texel mixes two slots, and the picture's edge rows are repeated
 * ELEVATION_GUTTER times above and below it, so filtering at its edge, down to the mipmap 16 times
 * coarser, reads only its own wall: no neighbour's picture and no white bleeds into it.
 */
const ELEVATION_WIDTH = 1024;
export const ELEVATION_SLOT = 160;
export const ELEVATION_GUTTER = 8;
const ELEVATION_ROWS = ELEVATION_SLOT - 2 * ELEVATION_GUTTER;
const ELEVATION_HEIGHT = 1024;
/** Where the white block lies in the texture (its middle, above the slots of both walls of every tunnel), for every piece that is not a wall's picture. */
const WHITE_UV = [0.5, (ELEVATION_HEIGHT + HANGARS.length * 2 * ELEVATION_SLOT) / 2 / ELEVATION_HEIGHT] as const;
/** The hull's faces are laid in strips no longer than this along it (units, 50 m; see hullBetween). */
const HULL_STRIP = 1000;
/** Where the Ministry's seal sits on both flanks (design units along the hull). */
const SEAL_Z = -1000;
/** The lights along the deck's edges run forward this fast (lane lengths a second). */
const PROCESSION = 0.6;
const BATTERIES = BATTERY_MOUNTS.length;

/** A part: its kind, where it sits and how big it is (in the battleship's frame), the way it faces (from that side it shows itself) and its mesh. */
type Zone = { kind: ZoneKind; at: THREE.Vector3; radius: number; face: THREE.Vector3; mesh: THREE.Object3D };
/** A collider box in the battleship's frame, and the part it belongs to (-1: the hull's armor), which a beam or a torpedo striking it hits. */
type Box = { center: THREE.Vector3; half: THREE.Vector3; part: number };
/** A collider ball in the battleship's frame (the reactor's glowing core), and the part it belongs to. */
type Ball = { center: THREE.Vector3; radius: number; part: number };
/** A battery's shot (see Fleet.firing): the part that fires and the number of its shot. */
type Shot = { zone: number; shot: number };

/**
 * What the lead browser sends: whether the battleship went down, the hits on each part, where it
 * is, its motion and turn, whom its stern hunts and whether its drives burn, each part's heat and
 * whether it is overheated (see heatUp), the ship that broke each part (null for none, see
 * settle); the field time a comet's head broke up on its hull, once one did (see rammedAt); and
 * once it went down, the field time and the place it did (`s`, `w`: where and when it goes up on
 * every browser, see goesUp).
 */
export type FleetState = { d: number; h: number[]; p: number[]; v: number[]; q: number[]; t: string | null; u: number; k: number[]; o: number[]; x: (string | null)[]; c?: number; s?: number; w?: number[] };

/** Where and when (field time, s) the battleship goes up (see Fleet.goesUp). */
export type SinkBlast = { position: THREE.Vector3; at: number };

/** What the fleet needs to know of a ship. */
export interface Target {
  readonly id: string;
  readonly alive: boolean;
  readonly flight: { readonly position: THREE.Vector3 };
}

/** The lead's lower count of a part's hits stands once none was counted here for this long (s): by then every hit under way has reached both. */
const COUNT_GRACE = 2;

/** A part broke, or the ship went down, and where. */
export type FleetEvent = { kind: 'broken' | 'sunk'; zone: number; position: THREE.Vector3 };

const local = new THREE.Vector3();
const step = new THREE.Vector3();
const closest = new THREE.Vector3();
const toTarget = new THREE.Vector3();
const want = new THREE.Vector3();
const dodge = new THREE.Vector3();
const look = new THREE.Matrix4();
const sighted = new THREE.Vector3();
/** Scratch: a part, and the point out along the sun its sunlight is reckoned from (see Fleet.heatUp). */
const sunPart = new THREE.Vector3();
const sunProbe = new THREE.Vector3();
const sightLine = new THREE.Vector3();
const facing = new THREE.Vector3();
const turn = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const EYE = new THREE.Vector3();
const UNDO = new THREE.Matrix4();
const bulkPoint = new THREE.Vector3();
const bulkLocal = new THREE.Vector3();
const bulkNormal = new THREE.Vector3();
const bulkClosest = new THREE.Vector3();
const bulkTurn = new THREE.Quaternion();
const there = new THREE.Vector3();
const course = new THREE.Vector3();
const closing = new THREE.Vector3();
const away = new THREE.Vector3();
const clear = new THREE.Vector3();
const turned = new THREE.Quaternion();

/** A piece of the field the battleship keeps clear of rather than ramming it aside (see DODGE_MASS): one that heavy, or welded into a structure that heavy. */
const dodged = (field: AsteroidField, piece: Asteroid) => field.bodyMass(piece) >= DODGE_MASS;

/** A piece's outline in the battleship's frame (see Fleet.depthOf), its extent along the frame's axes, and the axes a push out of the hull is tried along. */
let hullPoints = new Float32Array(0);
const hullLow = new THREE.Vector3();
const hullHigh = new THREE.Vector3();
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
/** The colliders a piece reaches into (see Fleet.depthOf), with the way out from each one's nearest point to the piece's center (zero for a center inside it). */
const touching: { center: THREE.Vector3; half: THREE.Vector3 | null; radius: number; out: THREE.Vector3 }[] = [];
const outs = Array.from({ length: 64 }, () => new THREE.Vector3());
const toHull = new THREE.Matrix4();
const pieceCenter = new THREE.Vector3();
const offCenter = new THREE.Vector3();
const nearest = new THREE.Vector3();
const across = new THREE.Vector3();
const ramNormal = new THREE.Vector3();
const ramPoint = new THREE.Vector3();
const ramVelocity = new THREE.Vector3();
const ramBefore = new THREE.Vector3();
const ramSpin = new THREE.Vector3();
const ramArm = new THREE.Vector3();
const ramPiece = { position: new THREE.Vector3(), velocity: ramVelocity, mass: 0 };
/** The hull where it meets a piece: its velocity there, its turn included (see Fleet.shove). */
const ramHull = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), mass: MASS.battleship };
const sweep = new THREE.Vector3();
const before = new THREE.Quaternion();
const outward = new THREE.Vector3();
/** The smallest of the first `length` values of `points` (xyz, a flat list) along `axis`, and in `low` the point it is. */
function lowest(points: Float32Array, length: number, axis: THREE.Vector3, low: THREE.Vector3 | null = null): number {
  let least = Infinity;
  let at = 0;
  for (let k = 0; k < length; k += 3) {
    const along = points[k] * axis.x + points[k + 1] * axis.y + points[k + 2] * axis.z;
    if (along < least) {
      least = along;
      at = k;
    }
  }
  low?.set(points[at], points[at + 1], points[at + 2]);
  return least;
}
/**
 * Lists a collider of the hull (a box `half` its extents around `center`, or a ball of `radius`)
 * in `touching` at place `near` when a piece's bounding sphere (`reach` around pieceCenter)
 * reaches it, with the way out from its nearest point to the piece's center (zero for a center
 * inside a box); returns how many are listed (see Fleet.depthOf).
 */
function reached(near: number, center: THREE.Vector3, half: THREE.Vector3 | null, radius: number, reach: number): number {
  const out = (outs[near] ??= new THREE.Vector3());
  if (half) {
    if (!boxContact(offCenter.subVectors(pieceCenter, center), half, reach, out, nearest)) return near;
    if (Math.abs(offCenter.x) <= half.x && Math.abs(offCenter.y) <= half.y && Math.abs(offCenter.z) <= half.z) out.set(0, 0, 0);
  } else {
    out.subVectors(pieceCenter, center);
    if (out.length() >= radius + reach) return near;
    out.normalize();
  }
  const entry = (touching[near] ??= { center, half, radius, out });
  entry.center = center;
  entry.half = half;
  entry.radius = radius;
  entry.out = out;
  return near + 1;
}
/** A piece's outline (its extent hullLow to hullHigh in the hull's frame) lies wholly beside a box, along one of the hull's axes. */
function beside(center: THREE.Vector3, half: THREE.Vector3): boolean {
  return hullLow.x >= center.x + half.x || hullHigh.x <= center.x - half.x || hullLow.y >= center.y + half.y || hullHigh.y <= center.y - half.y || hullLow.z >= center.z + half.z || hullHigh.z <= center.z - half.z;
}
/** How far a box (`half` its extents) or a ball (`half` null, `radius`) around `center` reaches along a unit `axis`. */
function farthest(center: THREE.Vector3, half: THREE.Vector3 | null, radius: number, axis: THREE.Vector3): number {
  return center.dot(axis) + (half ? Math.abs(axis.x) * half.x + Math.abs(axis.y) * half.y + Math.abs(axis.z) * half.z : radius);
}

/** The hull's cross section at `z` (design units), between the two sections around it. */
function sectionAt(z: number): Section {
  let i = 0;
  while (i < SECTIONS.length - 2 && z > SECTIONS[i + 1].z) i++;
  const a = SECTIONS[i];
  const b = SECTIONS[i + 1];
  const t = THREE.MathUtils.clamp((z - a.z) / (b.z - a.z), 0, 1);
  const mix = (key: Exclude<keyof Section, 'z'>) => THREE.MathUtils.lerp(a[key], b[key], t);
  return { z, half: mix('half'), top: mix('top'), belt: mix('belt'), keelHalf: mix('keelHalf'), keel: mix('keel') };
}

/** A section of the design in the world. */
function grown(s: Section): Section {
  return { z: sized(s.z), half: sized(s.half), top: sized(s.top), belt: sized(s.belt), keelHalf: sized(s.keelHalf), keel: sized(s.keel) };
}

/** The hull's cross section at `z` in the world (units). */
function hullAt(z: number): Section {
  return grown(sectionAt(z / FLEET_SCALE));
}

/**
 * A point on a flank's slope below the belt at `z` (design units along the hull), `down` of the way
 * from the belt's lower edge (0) to the keel's (1), `lift` out from its face along its normal.
 */
function slopePoint(side: number, z: number, down: number, lift: number, target = new THREE.Vector3()): THREE.Vector3 {
  const s = sectionAt(z);
  const across = s.half - s.keelHalf;
  const fall = s.belt - s.keel;
  const length = hypot(across, fall);
  return target.set(side * (THREE.MathUtils.lerp(s.half, s.keelHalf, down) + (lift * fall) / length), THREE.MathUtils.lerp(s.belt, s.keel, down) - (lift * across) / length, z);
}

/** The spans along the hull a hangar's mouths take (its clear width and the reveal on both sides). */
const HANGAR_SPANS: readonly (readonly [number, number])[] = HANGARS.map((z) => [z - HANGAR_WIDTH / 2 - HANGAR_REVEAL, z + HANGAR_WIDTH / 2 + HANGAR_REVEAL]);

/** How far the hangar deck reaches out from the hull's middle at its widest: its flanks (units). */
const DECK_REACH = Math.max(...HANGAR_SPANS.flat().map((z) => hullAt(z).half));
/** How far the hangar deck reaches out from the hull's middle at its narrowest, where its mouths open: its flanks (units). */
const DECK_INSIDE = Math.min(...HANGAR_SPANS.flat().map((z) => hullAt(z).half));
/** How far each tunnel reaches out from the hull's middle at its middle (units). */
const HANGAR_HALVES = HANGARS.map((z) => hullAt(z).half);

/**
 * The hangar deck as the motes' shelter (see world/space): from the hull's frame into a box of
 * ±1 around all three tunnels and the machinery on their walls, flank to flank, floor to
 * ceiling. The walls between the tunnels lie in it too, where no mote shows anyway.
 */
const SHELTER_BOX = (() => {
  const [z0, z1] = [HANGARS[0] - HANGAR_WIDTH / 2 - HANGAR_MACHINERY, HANGARS[HANGARS.length - 1] + HANGAR_WIDTH / 2 + HANGAR_MACHINERY];
  return new THREE.Matrix4()
    .makeScale(1 / DECK_REACH, 2 / (HANGAR_CEILING - HANGAR_FLOOR), 2 / (z1 - z0))
    .multiply(new THREE.Matrix4().makeTranslation(0, -(HANGAR_FLOOR + HANGAR_CEILING) / 2, -(z0 + z1) / 2));
})();

/** How far the deck's edge moves out per unit along the hull at `z` (design units; the belt's slant in plan). */
function flare(z: number) {
  const a = sectionAt(z - 1);
  const b = sectionAt(z + 1);
  return (b.half - a.half) / 2;
}

/**
 * The hull between two sections in the world, flat-faced: deck, belts, the slopes to the keel and the keel,
 * each face with its own corners (so its normal is the face's), the ends closed where `caps` says,
 * the hangars' mouths cut out of both belts from HANGAR_FLOOR to HANGAR_CEILING over the spans
 * along the hull in `holes` (in order).
 */
function hullBetween(a: Section, b: Section, caps: { front: boolean; back: boolean }, holes: readonly (readonly [number, number])[] = []): THREE.BufferGeometry {
  const outline = (s: Section) => [
    [-s.half, s.top],
    [s.half, s.top],
    [s.half, s.belt],
    [s.keelHalf, s.keel],
    [-s.keelHalf, s.keel],
    [-s.half, s.belt],
  ];
  const front = outline(a);
  const back = outline(b);
  const positions: number[] = [];
  const index: number[] = [];
  const corner = new THREE.Vector3();
  const across = new THREE.Vector3();
  const along = new THREE.Vector3();
  const middle = new THREE.Vector3();
  // a face from its corners, turned so it faces away from `inside`
  const face = (corners: THREE.Vector3[], inside: THREE.Vector3) => {
    const first = positions.length / 3;
    across.subVectors(corners[1], corners[0]);
    along.subVectors(corners[corners.length - 1], corners[0]);
    middle.set(0, 0, 0);
    for (const c of corners) middle.add(c);
    middle.divideScalar(corners.length).sub(inside);
    const flip = across.cross(along).dot(middle) < 0;
    for (const c of flip ? [...corners].reverse() : corners) positions.push(c.x, c.y, c.z);
    for (let i = 1; i < corners.length - 1; i++) index.push(first, first + i, first + i + 1);
  };
  const axis = new THREE.Vector3(0, (a.top + a.keel + b.top + b.keel) / 4, (a.z + b.z) / 2);
  // a corner of the outline at `z`, between the two sections
  const at = (k: number, z: number, y?: number) => {
    const t = (z - a.z) / (b.z - a.z);
    return new THREE.Vector3(THREE.MathUtils.lerp(front[k][0], back[k][0], t), y ?? THREE.MathUtils.lerp(front[k][1], back[k][1], t), z);
  };
  // the faces in strips at most HULL_STRIP long: a slope is twisted between two sections, and
  // shorter strips keep it close to the surface the signs on it follow (see slopePoint)
  const strips = Math.ceil((b.z - a.z) / HULL_STRIP);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    // a belt (straight down from the deck's edge) with the hangars' mouths cut out of it
    const belt = (i === 1 || i === 5) && holes.length > 0;
    if (belt) {
      const [top, low] = i === 1 ? [i, j] : [j, i];
      face([at(top, a.z, HANGAR_CEILING), at(top, a.z), at(top, b.z), at(top, b.z, HANGAR_CEILING)], axis);
      face([at(low, a.z), at(low, a.z, HANGAR_FLOOR), at(low, b.z, HANGAR_FLOOR), at(low, b.z)], axis);
      let from = a.z;
      for (const [z0, z1] of [...holes, [b.z, b.z]]) {
        if (z0 > from) face([at(top, from, HANGAR_FLOOR), at(top, from, HANGAR_CEILING), at(top, z0, HANGAR_CEILING), at(top, z0, HANGAR_FLOOR)], axis);
        from = z1;
      }
      continue;
    }
    for (let k = 0; k < strips; k++) {
      const z0 = THREE.MathUtils.lerp(a.z, b.z, k / strips);
      const z1 = THREE.MathUtils.lerp(a.z, b.z, (k + 1) / strips);
      face([at(i, z0), at(j, z0), at(j, z1), at(i, z1)], axis);
    }
  }
  if (caps.front) face(front.map(([x, y]) => new THREE.Vector3(x, y, a.z)), corner.set(0, (a.top + a.keel) / 2, a.z + 1));
  if (caps.back) face(back.map(([x, y]) => new THREE.Vector3(x, y, b.z)), corner.set(0, (b.top + b.keel) / 2, b.z - 1));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((positions.length / 3) * 2).fill(0), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** The slogans the President's battleship carries in lights along its flanks. */
const SLOGANS = [msg('THE GREATEST SHIP EVER BUILT'), msg('PAID FOR WITH YOUR SACRIFICE'), msg('THE PRESIDENT IS WATCHING YOU')] as const;

/**
 * A sign in neon, `text` in the Host's language across a canvas of `width` by `height` pixels
 * (the regime's orange by default): on black with a frame, or `bare` on nothing, as letters
 * painted on a deck; null where nothing can be drawn (the unit tests).
 */
function signTexture(text: string, color = '#ffb347', width = 2048, height = 192, bare = false): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const g = canvas.getContext('2d')!;
  if (!bare) {
    g.fillStyle = '#120400';
    g.fillRect(0, 0, width, height);
    g.strokeStyle = color;
    g.lineWidth = 8;
    g.strokeRect(12, 12, width - 24, height - 24);
  }
  g.font = `400 ${Math.round(height * 0.48)}px Michroma, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // the tube's glow, then its white-hot core
  g.shadowColor = color;
  g.shadowBlur = 28;
  g.fillStyle = color;
  g.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 80);
  g.shadowBlur = 0;
  g.fillStyle = '#fff4dc';
  g.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 80);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * The seal of the Ministry of War (the game's own crest, public/crest.svg), gilded, drawn into
 * a canvas once it has loaded; null where nothing can be drawn.
 */
function crestTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const image = new Image();
  image.onload = () => {
    canvas.getContext('2d')!.drawImage(image, 0, 0, 1024, 1024);
    texture.needsUpdate = true;
  };
  image.src = new URL('crest.svg', document.baseURI).href;
  return texture;
}

/**
 * The chance a battery's beam hits a target that changes its motion across the line of sight by
 * `jink` (units/s², smoothed as a bot senses it), whose line of sight swings at `crossing`
 * (rad/s), `distance` (units) away (see BATTERY_AIM).
 */
export function batteryChance(jink: number, crossing: number, distance: number): number {
  if (crossing > BATTERY_SLEW) return 0;
  const scatter = Math.max(1, Math.min(JINK_SCATTER_MAX, jink / (RCS_THRUST * JINK_SCATTER)));
  return (BATTERY_AIM * (1 - 0.5 * Math.min(1, distance / BATTERY_RANGE))) / (scatter * scatter);
}

/** A part of the battleship as a torpedo homes on it: where it is, and whether it can still be hit. */
class Beacon implements Homing {
  readonly id: string;
  readonly name: string;
  readonly radius: number;
  readonly flight: { position: THREE.Vector3; velocity: THREE.Vector3 };

  constructor(
    private readonly fleet: Fleet,
    private readonly zone: number,
  ) {
    const part = fleet.zones[zone];
    this.id = `battleship.${zone}`;
    this.name = t(ZONE_NAMES[part.kind]);
    this.radius = part.radius;
    this.flight = { position: new THREE.Vector3(), velocity: fleet.velocity };
  }

  get alive() {
    return this.fleet.targetable(this.zone);
  }

  inSight(from: THREE.Vector3, field: AsteroidField) {
    return this.fleet.inSight(this.zone, from, field);
  }
}
/** Faces round the inside of each of the battleship's drive bells: six of them, within its share of triangles. */
const BELL_ROUND = 24;


export class Fleet implements Obstacle {
  readonly root = new THREE.Group();
  /** When the battleship comes (field time), and whether it went down. */
  arrivesAt = ARRIVAL;
  down = false;
  readonly hits: number[];
  readonly zones: Zone[] = [];
  /** Each part's heat (of MAX_HEAT), whether it is overheated (a battery silent, a drive faltering) and, on the lead browser, whether the sun shines on it (see heatUp). */
  readonly heat: number[];
  readonly overheated: boolean[];
  readonly sunlit: boolean[];
  /** The sunlight here (W/m²) and the way to the sun, as the arena has them (see setSun). */
  private sunlight = 0;
  private sunDirection = new THREE.Vector3(0, 0, -1);
  /** The field time the lead browser last reckoned the sunlight on the parts, and the share of a hit each part's burning has added up to. */
  private sunCheckedAt = -Infinity;
  private readonly scorch: number[];
  /** Each part, as a torpedo locks on it. */
  readonly beacons: Beacon[];
  readonly velocity = new THREE.Vector3();
  /** Its mass (kg), for what it rams (see ram) and what bounces off it. */
  readonly mass = MASS.battleship;
  /** How fast it turns (rad/s, about this axis), as the lead browser flies it (see lead). */
  private readonly spin = new THREE.Vector3();
  /**
   * The field time a comet's head broke up on its hull, as the lead browser decided it (see
   * CometPlay.play), or null: every browser breaks the head there, also one whose battleship,
   * gliding after the lead's, it only grazed or missed.
   */
  rammedAt: number | null = null;
  /** The ship its stern hunts in its second phase, and whether its drives burn. */
  target: string | null = null;
  burning = false;
  /** Where the lead browser last said it was, which the others glide towards. */
  private readonly heard = new THREE.Vector3();
  private readonly heardTurn = new THREE.Quaternion();
  private heardFresh = false;
  private readonly colliders: Box[] = [];
  /** The reactor's core above the deck, solid while it stands and its dome is open (see solidBall). */
  private readonly balls: Ball[] = [];
  /** The dome's collider: solid while it is closed. */
  private readonly domeBox: Box;
  private readonly dome: THREE.Mesh;
  /** The hangar walls' machinery in full, a mesh for each tunnel from the bow aft, each drawn only while the camera is in it or close to it (see view). */
  readonly machinery: THREE.Mesh[];
  /** Its drives' plume as the eye sees it (see view/plume), glowing while they burn. */
  private readonly flame: PlumeLook;
  private readonly materials: THREE.Material[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly reactorGlow: THREE.MeshBasicMaterial;
  private readonly driveGlow: THREE.MeshBasicMaterial;
  /** Each battery's eyes (its rangefinder's lenses) and muzzles, lighting up before it fires (see batteryEyes). */
  private readonly eyes: { zone: number; material: THREE.MeshBasicMaterial }[] = [];
  /** The lights running along the deck's edges, and the signs' textures. */
  private readonly procession: THREE.ShaderMaterial;
  private readonly textures: THREE.Texture[] = [];
  private lastClock = 0;
  /** The field time each part's hits were last counted here (see follow). */
  private readonly countedAt: number[] = [];
  /** The field time of the frame it was last shown in (see update). */
  private clock = 0;
  /** When the battleship went down (field time, to the millisecond as the lead sends it). */
  private sunkAt = -Infinity;
  /** Where it went down (units, whole as the lead sends it). */
  private readonly sunkWhere = new THREE.Vector3();
  /** When and where the lead's battleship went down, once its state said so (see follow, goesUp). */
  private told: { at: number; where: THREE.Vector3 } | null = null;
  /** This browser has heard the lead's battleship still in the fight (see follow). */
  private afloat = false;
  /**
   * Who broke each part: the ship whose hit broke it as this browser counted it (null for none:
   * not broken, or by the sun or a ram), and as the lead's state names it; and whether its
   * points are settled (see settle).
   */
  private readonly struck: (string | null)[];
  private readonly named: (string | null)[];
  private readonly settledZones: boolean[];
  /** The breaks settle hands back (reused). */
  private readonly breaks: { zone: number; by: string }[] = [];
  /** Everything of it a piece of the field it dodges keeps out of (see aside): its colliders whatever its phase and its broken parts, and the hangar tunnels. */
  private readonly bulk: Box[] = [];
  /** The height its orbit runs at (units, see LANE_MAX). */
  readonly lane: number;

  /**
   * A battleship from `seed`, flying clear of the pieces of `field` (none in a test without it),
   * its lane laid out from the field as it stands now, its hull ROCK_CLEAR clear of a `sheet`
   * that half thick drawn through the field's plane (the Rings of Saturn's, see RING_SHEET);
   * or at the `lane` an arena sets (the Corona's, see world/arenas SHADE_LANE).
   */
  constructor(
    private readonly seed: number,
    private readonly field: AsteroidField | null = null,
    sheet = 0,
    lane?: number,
  ) {
    // A carrier refitted for the President, fresh from the newest dock: a heavy hull of dark
    // armor plates with fine gold mouldings along its edges, its citadels in ivory; the runway in the
    // regime's deep red, warm light in its hangars and in rows of windows, the regime's orange
    // neon running along the deck's edges in a procession
    // The armor is graphite in a satin lacquer: the light runs along its plates' edges and
    // flashes in them, held low enough that a flank hundreds of meters long never turns white. The citadels are the President's
    // palace on a warship: the same plates in ivory. The gold is the elite's polished gold,
    // engraved (see polishedGold), in round mouldings that catch a line of light. The runway,
    // the barrels and gun mounts, the drive bells, the recesses and a burnt-out drive are the
    // same surface in their own colors and finishes.
    const plating = armorSurface(seed);
    const satin = (color: number, plates: boolean) =>
      this.material(
        glintHeld(mirrorPolished(lacquer(
          new THREE.MeshPhysicalMaterial({
            color,
            map: plating.map,
            roughnessMap: plating.orm,
            metalnessMap: plating.orm,
            roughness: 0.36,
            metalness: 0.65,
            normalMap: plating.normal,
            envMap: shine(),
            envMapIntensity: 1.5,
            clearcoat: 1,
            clearcoatRoughness: 0.08,
            vertexColors: plates,
          }),
        ), 0.2), 1.6),
      );
    const armor = satin(0x59606c, false);
    const plates = satin(0x59606c, true);
    const palace = satin(0xb3a68e, true);
    const gold = this.material(glintHeld(polishedGold(0xd9b25c, 0.42, ARMOR_TILE), 3));
    // the plates' maps (roughness and metalness scaled from the armor's own, see armorSurface) in another color and finish
    const plated = (color: number, roughness: number, metalness: number, more: THREE.MeshStandardMaterialParameters = {}) =>
      this.material(glintHeld(new THREE.MeshStandardMaterial({ color, map: plating.map, roughnessMap: plating.orm, metalnessMap: plating.orm, roughness, metalness, normalMap: plating.normal, ...more }), 1.2));
    const runway = plated(0x4a0b10, 2, 0.5);
    const recess = plated(0x07080a, 3, 0.4);
    const gunmetal = plated(0x3c414c, 1.1, 1, { flatShading: true, envMap: shine(), envMapIntensity: 0.8 });
    const bell = plated(0x5d5852, 1.1, 1, { side: THREE.DoubleSide, envMap: shine(), envMapIntensity: 0.9 });
    const light = (r: number, g: number, b: number, strength: number) => this.material(new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b).multiplyScalar(strength), toneMapped: false }));
    // warm light in the windows and hangars, white on the deck, the drives' plasma white-hot; the
    // hangars' lamps bright under their dark ceilings, so a tunnel reads lit without blooming into
    // one block from outside
    const lit = light(1, 0.8, 0.55, 1.2);
    // the hangar deck's inside, lit by its own lamps in the colors baked into its corners (see
    // lamplit), so its bulkheads read lit where neither the sun nor the sky reaches
    const hangar = this.material(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    const marking = light(1, 0.95, 0.85, 1.3);
    this.reactorGlow = light(1, 0.75, 0.4, 2.5);
    this.driveGlow = light(0.5, 0.7, 1, 1);
    // the plasma in a drive's throat: white-hot in its middle, blue and dimmer towards the bell
    this.driveGlow.onBeforeCompile = (shader) => {
      hazeUniforms(shader, this.driveGlow);
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vThroat;\nvoid main() {\n  vThroat = position.xy;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying vec2 vThroat;\nvoid main() {')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  float throat = clamp( length( vThroat ) / ${sized(520).toFixed(1)}, 0.0, 1.0 );
  diffuseColor.rgb = mix( vec3( 1.0, 0.96, 0.9 ) * 1.5, diffuseColor.rgb * 0.16, smoothstep( 0.05, 0.95, throat ) );`,
        );
    };
    // the procession: lights along the deck's edges that run forward in a wave towards the bow
    this.procession = this.material(
      new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float lane;
          varying float vLane;
          void main() {
            vLane = lane;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float time;
          varying float vLane;
          void main() {
            float wave = pow(max(0.0, sin(6.2831853 * (vLane * 6.0 + time * ${PROCESSION.toFixed(2)}))), 6.0);
            gl_FragColor = vec4(vec3(1.0, 0.55, 0.08) * (0.9 + 3.0 * wave), 1.0);
          }
        `,
        toneMapped: false,
      }),
    );

    // Everything that never changes is merged into one mesh per material; what collides is a
    // list of boxes in the ship's frame (the bow points along -z, as every ship's nose), in world
    // units. The hull and the hangar deck are laid out in the world (lay, layShaped, collide,
    // rail), everything else in design units and grown into the world (put, shaped, solid,
    // block, bar); the armor's texture coordinates are laid in the world, so its plates keep
    // their size
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const lay = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const list = parts.get(material) ?? [];
      list.push(geometry);
      parts.set(material, list);
    };
    const layShaped = (geometry: THREE.BufferGeometry, material: THREE.Material) => lay(boxUv(geometry, ARMOR_TILE, 'lengthwise'), material);
    const collide = (center: readonly number[], size: readonly number[], part = -1) => this.colliders.push({ center: new THREE.Vector3(center[0], center[1], center[2]), half: new THREE.Vector3(size[0], size[1], size[2]).multiplyScalar(0.5), part });
    const along = new THREE.Vector3(0, 0, 1);
    /** A bar `wide` by `high` from one point to another (trim, rails, recesses), not colliding, in the world. */
    const rail = (from: THREE.Vector3, to: THREE.Vector3, wide: number, high: number, material: THREE.Material) => {
      const span = to.clone().sub(from);
      const turned = new THREE.Quaternion().setFromUnitVectors(along, span.clone().normalize());
      const middle = from.clone().lerp(to, 0.5);
      layShaped(new THREE.BoxGeometry(wide, high, span.length()).applyQuaternion(turned).translate(middle.x, middle.y, middle.z), material);
    };
    /** A round moulding of gold from one point to another, `radius` thick, in the world. */
    const moulding = (from: THREE.Vector3, to: THREE.Vector3, radius: number) => {
      const span = to.clone().sub(from);
      const turned = new THREE.Quaternion().setFromUnitVectors(UP, span.clone().normalize());
      const middle = from.clone().lerp(to, 0.5);
      layShaped(new THREE.CylinderGeometry(radius, radius, span.length(), 10).applyQuaternion(turned).translate(middle.x, middle.y, middle.z), gold);
    };
    /** The same between two points of the design. */
    const trim = (from: THREE.Vector3, to: THREE.Vector3, radius: number) => moulding(from.clone().multiplyScalar(FLEET_SCALE), to.clone().multiplyScalar(FLEET_SCALE), radius);
    const hull = new Plating(seed);
    const court = new Plating(seed + 1);
    const panes: Pane[] = [];
    const rooms = new Randomizer(seed + 2);
    const pane = (at: THREE.Vector3, half: readonly [number, number], facing: THREE.Vector3) => panes.push({ at, half, facing, lit: rooms.nextFloat() < 0.82, cold: rooms.nextFloat() < 0.15 });
    const shaped = (geometry: THREE.BufferGeometry, material: THREE.Material) => layShaped(grow(geometry), material);
    const solid = (center: readonly number[], size: readonly number[], part = -1) => collide(center.map(sized), size.map(sized), part);
    /**
     * A round body of `radius` about the axis `axis` (0: x, 1: y, 2: z) from `from` to `to`
     * along it, around `center` (design units): a drive bell. It collides as two boxes crossed,
     * each its full width one way and CROSS of it the other: their outline lies at most 14 % of
     * the radius outside the round one, at most 22 % inside it where the two boxes meet (7 m and
     * 11 m on a great bell), so a ship's hit sphere (17 m) meets it about where it meets the bell.
     */
    const round = (center: readonly number[], radius: number, axis: number, from: number, to: number, part = -1) => {
      for (const wide of [0, 1]) {
        const size = [0, 1, 2].map((k) => (k === axis ? to - from : 2 * radius * (k === (axis + 1 + wide) % 3 ? 1 : CROSS)));
        solid(center.map((c, k) => (k === axis ? (from + to) / 2 : c)), size, part);
      }
    };
    const block = (center: [number, number, number], size: [number, number, number], material: THREE.Material, collides = true) => {
      shaped(new THREE.BoxGeometry(...size).translate(...center), material);
      if (collides) solid(center, size);
    };
    const bar = (from: THREE.Vector3, to: THREE.Vector3, wide: number, high: number, material: THREE.Material) =>
      rail(from.clone().multiplyScalar(FLEET_SCALE), to.clone().multiplyScalar(FLEET_SCALE), sized(wide), sized(high), material);
    /** A flat panel `width` long and `height` high on a flank's belt at `z`, lying on its slant. */
    const onBelt = (side: number, z: number, y: number, width: number, height: number, lift = 4) =>
      rotateY(new THREE.PlaneGeometry(width, height), side * (Math.PI / 2 + atan(flare(z)))).translate(side * (sectionAt(z).half + lift), y, z);
    /** A point on a flank's belt at `z`, `lift` out from it, in the world. */
    const hullFlank = (side: number, z: number, y: number, lift: number) => new THREE.Vector3(side * (hullAt(z).half + lift), y, z);
    /**
     * A sign `width` long at `z` on a flank's slope below the belt, `height` down the slope from
     * `down` of its way to the keel (design units), following its face in steps of 15 m and
     * reading from outside.
     */
    const onSlope = (side: number, z: number, width: number, height: number, down = 0.1) => {
      const steps = Math.ceil(width / 200);
      const positions: number[] = [];
      const uvs: number[] = [];
      const index: number[] = [];
      const point = new THREE.Vector3();
      for (let k = 0; k <= steps; k++) {
        // left to right as seen from outside: towards the bow on the right flank
        const u = k / steps;
        const at = z + side * (0.5 - u) * width;
        const length = hypot(sectionAt(at).half - sectionAt(at).keelHalf, sectionAt(at).belt - sectionAt(at).keel);
        for (const v of [0, 1]) {
          positions.push(...slopePoint(side, at, down + (1 - v) * (height / length), 25, point).toArray());
          uvs.push(u, v);
        }
        if (k > 0) index.push(2 * k - 2, 2 * k, 2 * k + 1, 2 * k - 2, 2 * k + 1, 2 * k - 1);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      return geometry;
    };

    // the hull, section by section. It collides first in its core, between the bow's taper and
    // the drive section, from the deck to the keel: a box for every stretch between the hangars
    // and two for each hangar, under its floor and over its ceiling (a ship pressed into it
    // leaves through the nearest of its faces, into a hangar where one is nearest, not between
    // two short boxes), then in boxes a hundred meters long or less: the belt's under the deck's
    // full width, the slopes' halfway out between belt and keel. Where a hangar runs through, the
    // belt's box leaves its clear width open: a box over it up to the deck and one under it down
    // to the belt's lower edge
    const [, waist, back] = SECTIONS.map(grown);
    const [keel, deck] = [sized(KEEL), sized(DECK_TOP)];
    const core = (z0: number, z1: number, bottom: number, top: number) => collide([0, (top + bottom) / 2, (z0 + z1) / 2], [2 * waist.keelHalf, top - bottom, z1 - z0]);
    let cored = waist.z;
    for (const z of HANGARS) {
      core(cored, z - HANGAR_WIDTH / 2, keel, deck);
      core(z - HANGAR_WIDTH / 2, z + HANGAR_WIDTH / 2, keel, HANGAR_FLOOR);
      core(z - HANGAR_WIDTH / 2, z + HANGAR_WIDTH / 2, HANGAR_CEILING, deck);
      cored = z + HANGAR_WIDTH / 2;
    }
    core(cored, back.z, keel, deck);
    SECTIONS.forEach((a, i) => {
      const b = SECTIONS[i + 1];
      if (!b) return;
      // the hull and its colliders in the world, around the hangars' mouths: a mouth reaching
      // past a section is cut out of both hull pieces, each its own share
      const [wa, wb] = [grown(a), grown(b)];
      const holes = HANGAR_SPANS.filter(([z0, z1]) => z1 > wa.z && z0 < wb.z).map(([z0, z1]) => [Math.max(z0, wa.z), Math.min(z1, wb.z)] as const);
      const [bowEnd, sternEnd] = [i === 0, i === SECTIONS.length - 2];
      const sunk = (s: Section, z: number): Section => ({ z, half: s.half - SKIN, top: s.top - SKIN, belt: s.belt, keelHalf: s.keelHalf - SKIN, keel: s.keel + SKIN });
      hull.plates.push(bare(hullBetween(sunk(wa, wa.z + (bowEnd ? SKIN : 0)), sunk(wb, wb.z - (sternEnd ? SKIN : 0)), { front: bowEnd, back: sternEnd }, holes)));
      this.armorOver(hull, wa, wb, holes, pane);
      // the stretches of hull between the hangars' clear widths, and those widths
      const stretches: { z0: number; z1: number; open: boolean }[] = [];
      const closed = (z0: number, z1: number) => {
        const pieces = Math.ceil((z1 - z0) / 2000);
        for (let k = 0; k < pieces; k++) stretches.push({ z0: THREE.MathUtils.lerp(z0, z1, k / pieces), z1: THREE.MathUtils.lerp(z0, z1, (k + 1) / pieces), open: false });
      };
      let from = wa.z;
      for (const z of HANGARS) {
        if (z < wa.z || z > wb.z) continue;
        closed(from, z - HANGAR_WIDTH / 2);
        stretches.push({ z0: z - HANGAR_WIDTH / 2, z1: z + HANGAR_WIDTH / 2, open: true });
        from = z + HANGAR_WIDTH / 2;
      }
      closed(from, wb.z);
      for (const { z0, z1, open } of stretches) {
        const s = hullAt((z0 + z1) / 2);
        const length = z1 - z0;
        if (open) {
          collide([0, (s.top + HANGAR_CEILING) / 2, s.z], [2 * s.half, s.top - HANGAR_CEILING, length]);
          collide([0, (HANGAR_FLOOR + s.belt) / 2, s.z], [2 * s.half, HANGAR_FLOOR - s.belt, length]);
        } else collide([0, (s.top + s.belt) / 2, s.z], [2 * s.half, s.top - s.belt, length]);
        collide([0, (s.belt + s.keel) / 2, s.z], [s.half + s.keelHalf, s.belt - s.keel, length]);
      }
      // gilded along the deck's edges, the belt's lower edge and the keel's, and along the trench of windows
      for (const side of [-1, 1]) {
        const edge = (s: Section, y: number, lift = 0) => new THREE.Vector3(side * (s.half + lift), y, s.z);
        moulding(edge(wa, wa.top), edge(wb, wb.top), 24);
        moulding(edge(wa, wa.belt), edge(wb, wb.belt), 18);
        moulding(new THREE.Vector3(side * wa.keelHalf, wa.keel, wa.z), new THREE.Vector3(side * wb.keelHalf, wb.keel, wb.z), 16);
        if (b.z <= SECTIONS[2].z) for (const y of TRENCH) moulding(edge(wa, wa.top - y), edge(wb, wb.top - y), 9);
      }
    });

    // the runway forward of the reactor in the regime's deep red, its centerline dashed, two
    // catapult rails at the bow, and lights along the deck's edges that run forward in a procession
    block([0, DECK_TOP + 4, -4700], [1000, 8, 4800], runway, false);
    for (const z of [-7000, -6400]) block([0, DECK_TOP + 10, z], [80, 10, 300], marking, false);
    for (const x of [-330, 330]) {
      block([x, DECK_TOP + 12, -6550], [90, 20, 1200], gold, false);
      block([x, DECK_TOP + 14, -6550], [30, 20, 1150], marking, false);
    }
    const lights: THREE.BufferGeometry[] = [];
    const bow = SECTIONS[0].z;
    const stern = SECTIONS[2].z;
    for (const side of [-1, 1]) {
      for (let z = bow + 150; z < stern; z += 260) {
        const lamp = grow(new THREE.BoxGeometry(26, 14, 80).translate(side * (sectionAt(z).half - 90), DECK_TOP + 20, z));
        lamp.setAttribute('lane', new THREE.BufferAttribute(new Float32Array(lamp.attributes.position.count).fill(1 - (z - bow) / (stern - bow)), 1));
        lights.push(lamp);
      }
    }
    // the bow's hangar, too low for a fighter (20 m), shut: an armored casemate standing
    // DOOR_DEPTH out of the hull, gilded around its mouth, its blast door just inside, a lit seam
    // down its middle and warning lamps over it. It collides as one box
    {
      const width = 860;
      const height = 260;
      const deep = DOOR_DEPTH;
      const rim = 60;
      const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), UP, new THREE.Vector3(0, 0, -1)).setPosition(0, DECK_TOP - 200, bow);
      const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => shaped(geometry.applyMatrix4(frame), material);
      add(new THREE.BoxGeometry(width, height, 40).translate(0, 0, deep - 60), armor);
      add(new THREE.BoxGeometry(12, height, 10).translate(0, 0, deep - 36), marking);
      for (let x = -width / 2 + 60; x < width / 2 - 30; x += 90) add(new THREE.BoxGeometry(40, 20, 20).translate(x, height / 2 - 20, deep - 30), lit);
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(width + 2 * rim, rim, deep).translate(0, s * (height / 2 + rim / 2), deep / 2), armor);
        add(new THREE.BoxGeometry(rim, height, deep).translate(s * (width / 2 + rim / 2), 0, deep / 2), armor);
        add(new THREE.BoxGeometry(width + 2 * rim + 14, 14, 14).translate(0, s * (height / 2 + rim), deep), gold);
        add(new THREE.BoxGeometry(14, height + 2 * rim, 14).translate(s * (width / 2 + rim), 0, deep), gold);
      }
      solid([0, DECK_TOP - 200, bow - deep / 2], [width + 2 * rim, height + 2 * rim, deep]);
    }

    // the hangar deck, in the world: each tunnel under a ceiling of dark steel girders, lit warm by rows of lamps between them, the deck dark
    // with lit markings along it (a dashed line down its middle, its edges, a bar at each mouth),
    // dense machinery on its walls (see game/machinery), a gilded frame and a lamp at each corner
    // of its mouths. All of it merged into the hull's meshes: no draw call of its own. The
    // machinery reaches HANGAR_MACHINERY into the walls, inside their colliders. Inside, the
    // hull's shadow keeps out the sun and the walls hide the sky, so the deck and the machinery
    // carry their light in their corners (see lamplit) instead of taking the scene's
    {
      const random = new Randomizer(seed * 7 + 3);
      /** The light band along each wall's top (linear RGB): warm, dim enough not to bloom into one block from outside. */
      const glow = new THREE.Color(1, 0.6, 0.28).multiplyScalar(0.32);
      /** The lamps' warm light on what faces them squarely. */
      const lamps = new THREE.Color(1, 0.74, 0.48);
      /**
       * `geometry` in `color` as the hangar's lamps light it, baked into its corners: a face
       * looking up at them in full, a face standing upright grazed, brighter towards the ceiling,
       * a face looking down only by what the deck throws back; with `glowing`, `color` as it is.
       * On a wall (its clear width's edge at `face`, the tunnel towards `facing` along the hull),
       * the deeper a corner lies in the wall the less light reaches it, and a face turned away
       * from the tunnel less than one turned towards it.
       */
      const baked = (geometry: THREE.BufferGeometry, color: THREE.Color, glowing = false, face = 0, facing = 0) => {
        const position = geometry.getAttribute('position');
        const normal = geometry.getAttribute('normal');
        const colors = new Float32Array(position.count * 3);
        const shown = new THREE.Color();
        for (let i = 0; i < position.count; i++) {
          const up = THREE.MathUtils.clamp((position.getY(i) - HANGAR_FLOOR) / (HANGAR_CEILING - HANGAR_FLOOR), 0, 1);
          const towards = normal.getY(i);
          let shade = towards > 0.5 ? 0.75 : towards < -0.5 ? 0.12 : 0.18 + 0.82 * up * up;
          if (facing !== 0) {
            const deep = THREE.MathUtils.clamp((facing * (face - position.getZ(i))) / HANGAR_MACHINERY, 0, 1);
            shade *= (1 - 0.72 * deep) * (0.8 + 0.3 * facing * normal.getZ(i));
          }
          if (glowing) shown.copy(color);
          else shown.copy(color).multiply(lamps).multiplyScalar(shade);
          shown.toArray(colors, i * 3);
        }
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const uv = new Float32Array(position.count * 2);
        for (let i = 0; i < uv.length; i += 2) [uv[i], uv[i + 1]] = WHITE_UV;
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        return geometry;
      };
      const lamplit = (geometry: THREE.BufferGeometry, color: THREE.Color, glowing = false) => lay(baked(geometry, color, glowing), hangar);
      // the walls' pictures, painted as their machinery is laid out, and the machinery itself
      const pictures = new Uint8Array(ELEVATION_WIDTH * ELEVATION_HEIGHT * 4).fill(255);
      const detail: THREE.BufferGeometry[][] = HANGARS.map(() => []);
      /** What shows where no machinery lies: the wall's dark back in the lamps' light. */
      const behind = new THREE.Color(0x0b0c0e);
      let walls = 0;
      const deck = new THREE.Color(0x2a2d33);
      /** The ceiling's plates and its girders: steel, dark where only the deck throws light up, lit on their flanks. */
      const steel = new THREE.Color(0x6b7280);
      const girder = new THREE.Color(0x565c66);
      /** A flat panel through four corners, facing `facing`. */
      const panel = (corners: THREE.Vector3[], facing: THREE.Vector3) => {
        const normal = new THREE.Vector3().subVectors(corners[1], corners[0]).cross(new THREE.Vector3().subVectors(corners[2], corners[0]));
        const ordered = normal.dot(facing) < 0 ? [...corners].reverse() : corners;
        const geometry = new THREE.BufferGeometry().setFromPoints(ordered);
        geometry.setIndex([0, 1, 2, 0, 2, 3]);
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
        geometry.computeVertexNormals();
        return geometry;
      };
      const across = (z: number, y: number, side: number) => new THREE.Vector3(side * hullAt(z).half, y, z);
      const v3 = (x: number, y: number) => new THREE.Vector3(x, y, 0);
      HANGARS.forEach((center, tunnel) => {
        const front = center - HANGAR_WIDTH / 2;
        const rear = center + HANGAR_WIDTH / 2;
        const [w0, w1] = [front - HANGAR_REVEAL, rear + HANGAR_REVEAL];
        const reach = Math.min(hullAt(w0).half, hullAt(w1).half);
        // floor and ceiling, under and over the machinery too
        const [m0, m1] = [front - HANGAR_MACHINERY, rear + HANGAR_MACHINERY];
        lamplit(panel([across(m0, HANGAR_FLOOR, -1), across(m0, HANGAR_FLOOR, 1), across(m1, HANGAR_FLOOR, 1), across(m1, HANGAR_FLOOR, -1)], UP), deck);
        lamplit(panel([across(m0, HANGAR_CEILING, -1), across(m0, HANGAR_CEILING, 1), across(m1, HANGAR_CEILING, 1), across(m1, HANGAR_CEILING, -1)], new THREE.Vector3(0, -1, 0)), steel);
        // the ceiling's girders, 2 m deep: four along the tunnel, the lamp rows in the bays between
        // them, and ribs across it between the lamps; well clear of a fighter's hull, which keeps
        // more than 9.5 m from the ceiling inside its hit sphere
        for (const z of [-600, -150, 150, 600]) lamplit(new THREE.BoxGeometry(2 * reach, 40, 40).translate(0, HANGAR_CEILING - 20, center + z), girder);
        for (let x = -reach + 300; x < reach - 150; x += 600) lamplit(new THREE.BoxGeometry(30, 30, HANGAR_WIDTH).translate(x, HANGAR_CEILING - 15, center), girder);
        // the machinery on both walls, in the wall's own frame (x across, z out into the tunnel)
        for (const [face, facing] of [
          [front, 1],
          [rear, -1],
        ] as const) {
          const edge = Math.min(hullAt(face).half, hullAt(face - facing * HANGAR_MACHINERY).half);
          const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(facing, 0, 0), UP, new THREE.Vector3(0, 0, facing)).setPosition(0, 0, face);
          const wall = { reach: edge - 30, edge, floor: HANGAR_FLOOR, ceiling: HANGAR_CEILING, depth: HANGAR_MACHINERY, frame };
          const row = ELEVATION_SLOT * walls++ + ELEVATION_GUTTER;
          const picture = new Elevation(wall, pictures, ELEVATION_WIDTH, row, ELEVATION_ROWS, behind);
          machinery(random, wall, EMPHASES[tunnel], (geometry, color, glowing) => {
            picture.draw(baked(geometry, color, glowing, face, facing));
            detail[tunnel].push(geometry);
          });
          // its edge rows repeated into the gutters above and below it
          const line = ELEVATION_WIDTH * 4;
          const top = row + ELEVATION_ROWS - 1;
          for (let k = 1; k <= ELEVATION_GUTTER; k++) {
            pictures.copyWithin((row - k) * line, row * line, (row + 1) * line);
            pictures.copyWithin((top + k) * line, top * line, (top + 1) * line);
          }
          // the picture on a plate just behind the machinery's back, facing the tunnel: hidden
          // behind the machinery up close, the wall itself from farther
          const plate = new THREE.BufferGeometry().setFromPoints([v3(-edge, HANGAR_FLOOR), v3(edge, HANGAR_FLOOR), v3(edge, HANGAR_CEILING), v3(-edge, HANGAR_CEILING)].map((p) => p.setZ(-HANGAR_MACHINERY - 2).applyMatrix4(frame)));
          plate.setIndex([0, 1, 2, 0, 2, 3]);
          plate.computeVertexNormals();
          const [low, high] = [row / ELEVATION_HEIGHT, (row + ELEVATION_ROWS) / ELEVATION_HEIGHT];
          plate.setAttribute('uv', new THREE.Float32BufferAttribute([0, low, 1, low, 1, high, 0, high], 2));
          plate.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3));
          lay(plate, hangar);
        }
        // two rows of lamps under the ceiling, a warm band along each wall's top
        for (const z of [center - HANGAR_WIDTH / 4, center + HANGAR_WIDTH / 4]) for (let x = -reach + 150; x < reach - 100; x += 300) lay(new THREE.BoxGeometry(160, 16, 60).translate(x, HANGAR_CEILING - 10, z), lit);
        for (const z of [front + 10, rear - 10]) lamplit(new THREE.BoxGeometry(2 * reach, 40, 20).translate(0, HANGAR_CEILING - 60, z), glow, true);
        // the deck's markings: a dashed line down the middle, its edges, and a bar at each mouth
        for (let x = -reach + 300; x < reach - 300; x += 400) lay(new THREE.BoxGeometry(200, 4, 30).translate(x, HANGAR_FLOOR + 2, center), marking);
        for (const z of [front + 120, rear - 120]) lay(new THREE.BoxGeometry(2 * reach - 200, 4, 24).translate(0, HANGAR_FLOOR + 2, z), marking);
        for (const side of [-1, 1]) {
          lay(new THREE.BoxGeometry(60, 4, HANGAR_WIDTH - 200).translate(side * (reach - 150), HANGAR_FLOOR + 2, center), marking);
          // the mouth on this flank: gilded around, over the reveals, a lamp at each corner
          const lift = 20;
          const corner = (z: number, y: number) => hullFlank(side, z, y, lift);
          for (const z of [front - HANGAR_REVEAL / 2, rear + HANGAR_REVEAL / 2]) rail(corner(z, HANGAR_FLOOR - HANGAR_REVEAL), corner(z, HANGAR_CEILING + HANGAR_REVEAL / 2), 60, 60, armor);
          rail(corner(w0 - 30, HANGAR_CEILING + 15), corner(w1 + 30, HANGAR_CEILING + 15), 30, 30, armor);
          rail(corner(w0 - 30, HANGAR_FLOOR - 40), corner(w1 + 30, HANGAR_FLOOR - 40), 40, 40, armor);
          // a moulding round the frame's outer edge
          const [high, low, fore, aft] = [HANGAR_CEILING + 36, HANGAR_FLOOR - 66, w0 - 34, w1 + 34];
          const edge = (z: number, y: number) => hullFlank(side, z, y, 40);
          moulding(edge(fore, high), edge(aft, high), 9);
          moulding(edge(fore, low), edge(aft, low), 9);
          for (const z of [fore, aft]) moulding(edge(z, low), edge(z, high), 9);
          for (const z of [w0, w1]) for (const y of [HANGAR_FLOOR + 40, HANGAR_CEILING - 40]) lay(new THREE.BoxGeometry(50, 50, 50).translate(...hullFlank(side, z + (z === w0 ? 50 : -50), y, 30).toArray()), lit);
        }
      });
      const texture = new THREE.DataTexture(pictures, ELEVATION_WIDTH, ELEVATION_HEIGHT, THREE.RGBAFormat);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      this.textures.push(texture);
      hangar.map = texture;
      // the machinery in full, each tunnel's shown only up close (see view)
      this.machinery = detail.map((list) => {
        const mesh = new THREE.Mesh(this.geometry(mergeGeometries(list)), hangar);
        mesh.visible = false;
        this.root.add(mesh);
        for (const geometry of list) geometry.dispose();
        return mesh;
      });
    }

    // the citadels: the command decks sunk into the hull's back as a low wedge of armor sloping
    // in from every side, and another out of its belly, since out here no side is up, in ivory plates (see game/fleetarmor); gold mouldings
    // along their edges, slits of windows round them. Each collides as boxes, one the width of
    // its foot and one narrower over it
    for (const { side, foot, lines } of CITADELS) {
      const at = (k: number, share: number, x: number) => new THREE.Vector3(x * lines[k].half * (1 - share * CITADEL_SLOPE), foot + side * lines[k].high * share, lines[k].z);
      const faces: THREE.Vector3[][] = [];
      for (let k = 0; k + 1 < lines.length; k++) {
        // the flanks from under the hull's skin up, and the roof between them
        for (const x of [-1, 1]) {
          const sunk = (index: number) => at(index, 0, x).setY(foot - side * 250);
          faces.push([sunk(k), sunk(k + 1), at(k + 1, 0, x), at(k, 0, x)], [at(k, 0, x), at(k + 1, 0, x), at(k + 1, 1, x), at(k, 1, x)]);
          for (const share of [0, 1]) trim(at(k, share, x), at(k + 1, share, x), 16);
          const long = lines[k + 1].z - lines[k].z;
          const leaning = new THREE.Vector3().subVectors(at(k + 1, 0, x), at(k, 0, x)).cross(new THREE.Vector3().subVectors(at(k, 1, x), at(k, 0, x))).normalize();
          if (leaning.x * x < 0) leaning.negate();
          for (const share of [0.38, 0.62]) {
            for (let z = 120; z < long - 80; z += 110) {
              const lamp = at(k, share, x).lerp(at(k + 1, share, x), z / long);
              const high = THREE.MathUtils.lerp(lines[k].high, lines[k + 1].high, z / long);
              if (high > 250) pane(lamp.multiplyScalar(FLEET_SCALE).addScaledVector(leaning, 3 - SMALL_CUT.lift), [58, 24], leaning);
            }
          }
        }
        faces.push([at(k, 1, -1), at(k + 1, 1, -1), at(k + 1, 1, 1), at(k, 1, 1)]);
        const pieces = Math.ceil((lines[k + 1].z - lines[k].z) / 700);
        for (let piece = 0; piece < pieces; piece++) {
          const t = (piece + 0.5) / pieces;
          const half = THREE.MathUtils.lerp(lines[k].half, lines[k + 1].half, t);
          const high = THREE.MathUtils.lerp(lines[k].high, lines[k + 1].high, t);
          const deep = (lines[k + 1].z - lines[k].z) / pieces;
          const z = lines[k].z + deep * (piece + 0.5);
          solid([0, foot + (side * high) / 4, z], [2 * half * (1 - CITADEL_SLOPE / 4), high / 2, deep]);
          solid([0, foot + (side * high) / 2, z], [2 * half * (1 - (CITADEL_SLOPE * 3) / 4), high, deep]);
        }
      }
      const last = lines.length - 1;
      for (const end of [0, last]) {
        const under = (x: number) => at(end, 0, x).setY(foot - side * 250);
        faces.push([under(-1), under(1), at(end, 0, 1), at(end, 0, -1)], [at(end, 0, -1), at(end, 0, 1), at(end, 1, 1), at(end, 1, -1)]);
      }
      // each face turned outwards, away from the citadel's middle
      const middle = new THREE.Vector3(0, foot, (lines[0].z + lines[last].z) / 2);
      for (const corners of faces) {
        const [a, b, c, d] = corners.map((p) => p.clone().multiplyScalar(FLEET_SCALE));
        const face = turnedOut([a, b, c, d], middle.clone().multiplyScalar(FLEET_SCALE));
        // a tall flank keeps two strips open between its strakes for its windows
        const tall = Math.abs(a.y - d.y) > 250 * FLEET_SCALE && Math.abs(b.y - c.y) > 80 * FLEET_SCALE && a.x * b.x > 0 && a.z !== b.z && a.x !== -d.x && Math.abs(corners[0].y - foot) < 1;
        court.wall(face, tall ? CITADEL_ROWS : 400, COURT_CUT);
        court.under(face, SMALL_CUT.lift);
      }
    }

    // the radiators: four great fins off the drive section, two up and two down, sheds of the
    // reactor's heat in dark panels glowing a dull red, coolest at their tips, framed in gold.
    // Each collides as a stair of boxes
    const radiator = plated(0x1c1210, 3, 0.5, { emissive: 0x160301 });
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const [root, tip] = y > 0 ? RADIATOR_UP : RADIATOR_DOWN;
      const edge = (out: number, z: number) => new THREE.Vector3(x * THREE.MathUtils.lerp(root[0], tip[0], out), THREE.MathUtils.lerp(root[1], tip[1], out), z);
      const [fore, aft] = [(out: number) => 5500 + 700 * out, (out: number) => 6850 + 150 * out];
      const PANELS = 5;
      for (let k = 0; k < PANELS; k++) {
        const [a, b] = [k / PANELS + 0.01, (k + 1) / PANELS - 0.01];
        for (const [from, to] of [[0, 0.49], [0.51, 1]]) {
          const z = (out: number, share: number) => THREE.MathUtils.lerp(fore(out), aft(out), share);
          const corners = [edge(a, z(a, from)), edge(a, z(a, to)), edge(b, z(b, to)), edge(b, z(b, from))];
          const thick = new THREE.Vector3().subVectors(corners[1], corners[0]).cross(new THREE.Vector3().subVectors(corners[3], corners[0])).setLength(14);
          const flat = new THREE.BufferGeometry().setFromPoints([1, -1].flatMap((face) => {
            const [p, q, r, s] = corners.map((corner) => corner.clone().addScaledVector(thick, face));
            return face > 0 ? [p, q, r, p, r, s] : [p, r, q, p, s, r];
          }));
          flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(24).fill(0), 2));
          flat.computeVertexNormals();
          flat.setIndex(Array.from({ length: 12 }, (_, i) => i));
          shaped(flat, radiator);
        }
        const [low, high] = [edge(k / PANELS, 0), edge((k + 1) / PANELS, 0)];
        const out = (k + 0.5) / PANELS;
        solid([(low.x + high.x) / 2, (low.y + high.y) / 2, (fore(out) + aft(out)) / 2], [Math.abs(high.x - low.x) + 40, Math.abs(high.y - low.y), aft(out) - fore(out)]);
      }
      const spar = (share: number) => (out: number) => edge(out, THREE.MathUtils.lerp(fore(out), aft(out), share));
      for (const share of [0, 1]) trim(spar(share)(-0.1), spar(share)(1), 18);
      bar(spar(0.5)(-0.1), spar(0.5)(1), 40, 60, gunmetal);
      trim(spar(0)(1), spar(1)(1), 18);
    }

    // parked on the deck: two fighters on the catapults, four beside the reactor's dome; each
    // collides as its body's rear half, its nose's taper and its wings
    const escort = boxUv(deadInterceptor('whole'), ARMOR_TILE / 4);
    {
      // the depots' olive and steel under the President's graphite, the fins' stripes his gold
      const paint = escort.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < paint.count; i++) {
        const [red, green, blue] = [paint.getX(i), paint.getY(i), paint.getZ(i)];
        if (red > green * 1.6 && green > blue * 1.6) continue;
        const tone = 0.03 + 0.6 * (red + green + blue) / 3;
        paint.setXYZ(i, tone, tone * 1.04, tone * 1.14);
      }
    }
    const escorts: THREE.BufferGeometry[] = [];
    const fighter = (x: number, z: number) => {
      escorts.push(escort.clone().scale(FLEET_SCALE, FLEET_SCALE, FLEET_SCALE).translate(sized(x), sized(DECK_TOP) + 110, sized(z + 60)));
      solid([x, DECK_TOP + 90, z + 175], [320, 320, 350]);
      solid([x, DECK_TOP + 90, z - 175], [160, 160, 350]);
      solid([x, DECK_TOP + 70, z + 150], [620, 30, 220]);
    };
    for (const x of [-330, 330]) fighter(x, -6600);
    for (const x of [-1300, 1300]) for (const z of [-2200, -200]) fighter(x, z);
    this.root.add(new THREE.Mesh(this.geometry(mergeGeometries(escorts)), plated(0xffffff, 1.6, 0.6, { vertexColors: true })));
    for (const geometry of [escort, ...escorts]) geometry.dispose();

    // the batteries' sponsons where the deck is too narrow for them, gilded along their edge,
    // and their pylons under the keel
    for (const at of BATTERY_MOUNTS) {
      const s = sectionAt(at[2]);
      if (at[1] < 0) block([0, (s.keel + 100 + KEEL - 200) / 2, at[2]], [600, s.keel + 100 - (KEEL - 200), 700], armor);
      else if (Math.abs(at[0]) + 300 > s.half) {
        const side = Math.sign(at[0]);
        const inner = s.half - 200;
        const outer = Math.abs(at[0]) + 340;
        solid([(side * (inner + outer)) / 2, DECK_TOP - 160, at[2]], [outer - inner, 320, 1000]);
        // a corbel growing out of the flank, faceted, wide at the deck and drawn in below, a moulding round its upper edge
        const [reach, along] = [sized(outer - inner), sized(500)];
        const [above, below] = [
          storeyCorners({ y: 0, wide: along, fore: -reach, aft: 0, nose: 260, heel: 0 }),
          storeyCorners({ y: -sized(320), wide: along - 220, fore: -reach * 0.35, aft: 0, nose: 120, heel: 0 }),
        ].map((ring) => ring.map((p) => new THREE.Vector3(side * (sized(inner) - p.z), sized(DECK_TOP) + p.y, sized(at[2]) + side * p.x)));
        const walls = sides(below, above).slice(0, 5);
        hull.body([...walls, [above[0], above[1], above[4], above[5]], [above[1], above[2], above[3], above[4]], [below[5], below[4], below[1], below[0]], [below[4], below[3], below[2], below[1]]], 250);
        for (let k = 0; k < 5; k++) moulding(above[k], above[k + 1], 12);
      }
    }
    // the stern: two great drive bells (they collide as their drives, see below) and four small
    // ones around them, the maneuvering thrusters, part of the hull
    const wall = (points: readonly WallPoint[]) => grow(rotateY(bore(points, 0, 1, BELL_ROUND), -Math.PI / 2));
    const great: THREE.BufferGeometry[] = [];
    const small: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      great.push(wall([[7300, 270], [7390, 440], [7550, 570], [7700, 635], [7846, 676]]).translate(sized(side * 700), 0, 0));
      shaped(rotateX(new THREE.CylinderGeometry(680, 520, 800, 48, 1, true), Math.PI / 2).translate(side * 700, 0, 7450), bell);
      // the coolant's hoops round the great bells, and a gilded lip
      for (const [z, radius] of [[7130, 548], [7290, 580], [7450, 612], [7610, 644]]) shaped(new THREE.TorusGeometry(radius, 14, 8, 48).translate(side * 700, 0, z), bell);
      shaped(new THREE.TorusGeometry(680, 13, 8, 48).translate(side * 700, 0, 7846), gold);
      for (const y of [800, -350]) {
        shaped(rotateX(new THREE.CylinderGeometry(260, 200, 350, 32, 1, true), Math.PI / 2).translate(side * 1450, y, 7175), bell);
        small.push(wall([[7150, 100], [7190, 165], [7260, 215], [7348, 256]]).translate(sized(side * 1450), sized(y), 0));
        shaped(new THREE.TorusGeometry(258, 8, 8, 32).translate(side * 1450, y, 7347), gold);
        round([side * 1450, y, 0], 260, 2, 7000, 7350);
      }
    }
    // what lies in the bells: seen in the great ones once their plasma is out, the small ones idling
    for (const mesh of [bores(great, 'cold'), bores(small, 'idle')]) {
      this.geometry(mesh.geometry);
      this.root.add(mesh);
    }

    this.root.add(new THREE.Mesh(this.geometry(hull.merged()), plates), new THREE.Mesh(this.geometry(court.merged()), palace));
    const windows = litWindows(panes);
    this.geometry(windows.geometry);
    this.root.add(windows);
    for (const [material, list] of parts) this.root.add(new THREE.Mesh(this.geometry(mergeGeometries(list)), material));
    this.root.add(new THREE.Mesh(this.geometry(mergeGeometries(lights)), this.procession));
    for (const geometry of [...[...parts.values()].flat(), ...lights]) geometry.dispose();

    // the Ministry of War's seal, large on both flanks and on the citadel's roof; the slogans along
    // the slopes under the hangars' mouths; the President's slogan painted along the runway in letters thirty meters high
    const seal = crestTexture();
    // gilding on the hull: it shines where the sun or the sky's light falls on it
    const sealed = this.material(new THREE.MeshStandardMaterial({ map: seal, transparent: true, depthWrite: false, roughness: 0.45, metalness: 0.45, envMap: shine(), envMapIntensity: 0.8 }));
    const sign = (texture: THREE.Texture | null, geometry: THREE.BufferGeometry, color = new THREE.Color(1.4, 1.4, 1.4)) => {
      if (texture) this.textures.push(texture);
      const material = this.material(new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, color }));
      this.root.add(new THREE.Mesh(this.geometry(grow(geometry)), material));
    };
    if (seal) this.textures.push(seal);
    for (const side of [-1, 1]) {
      this.root.add(new THREE.Mesh(this.geometry(grow(onBelt(side, SEAL_Z, 480, 1100, 1100, 8))), sealed));
      sign(signTexture(t(SLOGANS[side < 0 ? 1 : 2])), onSlope(side, 2800, 4400, 400));
    }
    this.root.add(new THREE.Mesh(this.geometry(grow(rotateY(rotateX(new THREE.PlaneGeometry(1300, 1300), -Math.PI / 2 + 0.05), Math.PI).translate(0, DECK_TOP + 830, 4750))), sealed));
    sign(signTexture(t(SLOGANS[0]), '#ffcf5a', 4096, 800, true), rotateY(rotateX(new THREE.PlaneGeometry(3600, 760), -Math.PI / 2), Math.PI / 2).translate(0, DECK_TOP + 10, -4200), new THREE.Color(1.2, 1, 0.7));

    // the dome over the reactor, an armored hatch on the deck: armor while it is closed (see
    // open, domeBox)
    this.dome = new THREE.Mesh(this.geometry(boxUv(grow(rotateY(new THREE.CylinderGeometry(450 * Math.SQRT2, 650 * Math.SQRT2, 500, 4), Math.PI / 4)), ARMOR_TILE, 'lengthwise')), armor);
    this.dome.position.set(0, sized(DECK_TOP + 250), sized(-1200));
    this.root.add(this.dome);

    // a battery: an armored turret sloping up from its front on the ring it turns on, a gilded
    // collar, three barrels in armored sleeves with muzzle rings, a rangefinder across its roof,
    // cooling vents in its back
    const turretArmor = new Plating(seed + 3);
    {
      const [lowRing, highRing] = [
        storeyCorners({ y: sized(-150), wide: sized(280), fore: sized(-280), aft: sized(280), nose: sized(110), heel: sized(60) }),
        storeyCorners({ y: sized(150), wide: sized(230), fore: sized(-90), aft: sized(250), nose: sized(110), heel: sized(70) }),
      ];
      turretArmor.body([...sides(lowRing, highRing), [highRing[0], highRing[1], highRing[2], highRing[7]], [highRing[7], highRing[2], highRing[3], highRing[6]], [highRing[6], highRing[3], highRing[4], highRing[5]]], 220);
    }
    const housing = this.geometry(turretArmor.merged());
    const collar = this.geometry(boxUv(grow(new THREE.CylinderGeometry(318, 318, 22, 40).translate(0, -152, 0)), ARMOR_TILE, 'lengthwise'));
    const barrels = this.geometry(
      boxUv(grow(mergeGeometries([
        ...[-130, 0, 130].flatMap((x) => [
          rotateX(new THREE.CylinderGeometry(40, 48, 1000, 8), Math.PI / 2).translate(x, 0, -720),
          rotateX(new THREE.CylinderGeometry(64, 64, 240, 8), Math.PI / 2).translate(x, 0, -380),
          rotateX(new THREE.CylinderGeometry(56, 56, 80, 8), Math.PI / 2).translate(x, 0, -1180),
        ]),
        new THREE.CylinderGeometry(300, 320, 60, 16).translate(0, -190, 0),
        new THREE.BoxGeometry(380, 50, 70).translate(0, 145, 120),
        ...[-1, 1].map((s) => rotateX(new THREE.CylinderGeometry(40, 40, 90, 8), Math.PI / 2).translate(s * 210, 145, 120)),
      ])), ARMOR_TILE, 'lengthwise'),
    );
    const vents = this.geometry(boxUv(grow(mergeGeometries([-195, -65, 65, 195].map((x) => new THREE.BoxGeometry(90, 170, 12).translate(x, 0, 282)))), ARMOR_TILE, 'lengthwise'));
    // the lenses at the rangefinder's ends and the bores of the barrels, facing forward
    // each hot in its middle and fading to nothing at its rim, a glow deep in the glass and the bore
    const lenses = this.geometry(grow(mergeGeometries([
      ...[-1, 1].map((s) => rotateY(new THREE.CircleGeometry(30, 16), Math.PI).translate(s * 210, 145, 73)),
      ...[-130, 0, 130].map((x) => rotateY(new THREE.CircleGeometry(34, 16), Math.PI).translate(x, 0, -1222)),
    ])));
    // a circle's first point is its middle
    const heat = new Float32Array(lenses.attributes.position.count * 3);
    for (let i = 0; i < heat.length; i += 3 * EYE_POINTS) heat.fill(1, i, i + 3);
    lenses.setAttribute('color', new THREE.BufferAttribute(heat, 3));
    for (const at of BATTERY_MOUNTS) {
      const turret = new THREE.Group();
      turret.position.set(...at).multiplyScalar(FLEET_SCALE);
      // under the keel it hangs upside down
      if (at[1] < 0) setRotation(turret, 0, 0, Math.PI);
      turret.add(new THREE.Mesh(housing, plates), new THREE.Mesh(collar, gold), new THREE.Mesh(barrels, gunmetal), new THREE.Mesh(vents, recess));
      const eyes = this.material(new THREE.MeshBasicMaterial({ toneMapped: false, vertexColors: true }));
      turret.add(new THREE.Mesh(lenses, eyes));
      this.eyes.push({ zone: this.zones.length, material: eyes });
      this.root.add(turret);
      // on deck it shows itself above the deck and over its edge, under the keel below it
      const face = at[1] < 0 ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(Math.sign(at[0]) * 0.5, 1, 0).normalize();
      // it collides as the battery while it stands: its ring, collar, housing and rangefinder in
      // one box, its barrels in another (upside down under the keel)
      const part = this.zones.length;
      const up = Math.sign(at[1]);
      solid([at[0], at[1] - up * 15, at[2]], [640, 410, 640], part);
      solid([at[0], at[1], at[2] - 740], [390, 130, 960], part);
      this.zones.push({ kind: 'battery', at: turret.position.clone(), radius: sized(300), face, mesh: turret });
    }
    // the plasma filling a drive's bell while it burns
    const nozzle = this.geometry(grow(rotateX(new THREE.CylinderGeometry(420, 520, 600, 48), Math.PI / 2)));
    for (const side of [-1, 1]) {
      const drive = new THREE.Mesh(nozzle, this.driveGlow);
      drive.position.set(sized(side * 700), 0, sized(7400));
      this.root.add(drive);
      // the great bell around it collides as the drive, burnt out or not
      round([side * 700, 0, 0], 680, 2, 7050, 7850, this.zones.length);
      // astern and out to its side, clear of the plume
      this.zones.push({ kind: 'drive', at: drive.position.clone(), radius: sized(480), face: new THREE.Vector3(side * 0.6, 0, 1).normalize(), mesh: drive });
    }
    const reactor = new THREE.Mesh(this.geometry(grow(new THREE.IcosahedronGeometry(420, 1))), this.reactorGlow);
    reactor.position.set(0, sized(DECK_TOP), sized(-1200));
    this.root.add(reactor);
    // its core collides as a ball where it bulges out of the deck once the dome is open
    this.balls.push({ center: reactor.position.clone(), radius: sized(420), part: this.zones.length });
    this.zones.push({ kind: 'reactor', at: reactor.position.clone(), radius: sized(450), face: new THREE.Vector3(0, 1, 0), mesh: reactor });
    solid([0, DECK_TOP + 250, -1200], [1300, 500, 1300]);
    this.domeBox = this.colliders[this.colliders.length - 1];
    // the plume behind the drives, while they burn
    this.flame = new PlumeLook(PLUME_REACH, PLUME_SPREAD, PLUME_CORE, PLUME_BASE, PLUME_GLOW);
    this.material(this.flame.mesh.material as THREE.Material);
    this.flame.mesh.position.z = NOZZLES;
    this.root.add(this.flame.mesh);
    // the hull throws its shadow and takes those of the rocks; glowing exhaust and glass do neither
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = !(o.material as THREE.Material).transparent;
    });
    // inside the hull, where the sun never reaches
    for (const mesh of this.machinery) mesh.castShadow = false;
    this.hits = this.zones.map(() => 0);
    this.struck = this.zones.map(() => null);
    this.named = this.zones.map(() => null);
    this.settledZones = this.zones.map(() => false);
    this.heat = this.zones.map(() => 0);
    this.overheated = this.zones.map(() => false);
    this.sunlit = this.zones.map(() => false);
    this.scorch = this.zones.map(() => 0);
    this.beacons = this.zones.map((_, i) => new Beacon(this, i));
    this.bulk.push(...this.colliders);
    for (const z of HANGARS) {
      this.bulk.push({ center: new THREE.Vector3(0, (HANGAR_FLOOR + HANGAR_CEILING) / 2, z), half: new THREE.Vector3(hullAt(z).half, (HANGAR_CEILING - HANGAR_FLOOR) / 2, HANGAR_WIDTH / 2), part: -1 });
    }
    this.lane = lane ?? (field ? this.laneOf(field, sheet) : 0);
    this.enter();
  }

  /**
   * The hull's armor between two sections (in the world): its deck, its flanks round the trench
   * of windows, the hangars' mouths (`holes`) and a smooth plate under the seal, its slopes, its
   * keel and the ends; the frames showing through; the trench's ports handed to `pane`.
   */
  private armorOver(hull: Plating, a: Section, b: Section, holes: readonly (readonly [number, number])[], pane: (at: THREE.Vector3, half: readonly [number, number], facing: THREE.Vector3) => void) {
    const HIGH = 420;
    const inside = new THREE.Vector3(0, (a.top + a.keel + b.top + b.keel) / 4, (a.z + b.z) / 2);
    const wall = (from: (s: Section) => readonly [number, number], to: (s: Section) => readonly [number, number]): Face => {
      const [p, q, r, s] = [from(a), from(b), to(b), to(a)];
      return turnedOut([new THREE.Vector3(p[0], p[1], a.z), new THREE.Vector3(q[0], q[1], b.z), new THREE.Vector3(r[0], r[1], b.z), new THREE.Vector3(s[0], s[1], a.z)], inside);
    };
    const has = (z: number) => sized(z) > a.z && sized(z) < b.z;
    const trench = b.z <= sized(SECTIONS[2].z);
    hull.wall(wall((s) => [-s.half, s.top], (s) => [s.half, s.top]), HIGH);
    const keel = wall((s) => [-s.keelHalf, s.keel], (s) => [s.keelHalf, s.keel]);
    hull.wall(keel, HIGH);
    for (const z of FRAMES) if (has(z)) hull.frame(keel, sized(z), 260, 40);
    const seal: [number, number] = [sized(SEAL_Z) - 880, sized(SEAL_Z) + 880];
    const sealed = seal[0] > a.z && seal[1] < b.z;
    for (const side of [-1, 1]) {
      const slope = wall((s) => [side * s.keelHalf, s.keel], (s) => [side * s.half, s.belt]);
      hull.wall(slope, HIGH);
      const lowest = (s: Section): readonly [number, number] => [side * s.half, s.belt];
      const at = (y: number) => (s: Section): readonly [number, number] => [side * s.half, y];
      const under = (deep: number) => (s: Section): readonly [number, number] => [side * s.half, s.top - deep];
      const upper = trench ? under(TRENCH[1]) : under(0);
      const flank = wall(lowest, upper);
      const free = sealed ? [seal] : [];
      if (holes.length) {
        const [low, high] = [HANGAR_FLOOR - 70, HANGAR_CEILING + 40];
        hull.wall(wall(lowest, at(low)), HIGH, undefined, free);
        hull.wall(wall(at(low), at(high)), HIGH, undefined, [...free, ...holes.map(([p, q]) => [p - 40, q + 40] as const)]);
        hull.wall(wall(at(high), upper), HIGH, undefined, free);
      } else hull.wall(flank, HIGH, undefined, free);
      if (sealed) hull.clear(flank, ...seal);
      for (const z of FRAMES) if (has(z)) for (const face of [slope, flank]) hull.frame(face, sized(z), 260, 40);
      for (const z of PIERS) if (has(z)) hull.frame(flank, sized(z), 150, 30);
      if (!trench) continue;
      hull.wall(wall(under(TRENCH[0]), under(0)), HIGH);
      const facing = new THREE.Vector3(side * (b.z - a.z), 0, a.half - b.half).normalize();
      for (let z = a.z + 160; z < b.z - 80; z += 130) {
        const s = hullAt(z);
        for (const deck of TRENCH_DECKS) pane(new THREE.Vector3(side * s.half, s.top - deck, z).addScaledVector(facing, 3 - SKIN), [44, 26], facing);
      }
    }
    // the ends: the bow's blunt face behind the casemate, the stern's wall round the bells
    for (const [s, at] of [[a, a.z === sized(SECTIONS[0].z)], [b, b.z === sized(SECTIONS[SECTIONS.length - 1].z)]] as const) {
      if (!at) continue;
      const row = (y: number, half: number) => [new THREE.Vector3(-half, y, s.z), new THREE.Vector3(half, y, s.z)] as const;
      for (const [[p, q], [r, t]] of [[row(s.keel, s.keelHalf), row(s.belt, s.half)], [row(s.belt, s.half), row(s.top, s.half)]] as const) hull.wall(turnedOut([p, q, t, r], inside), HIGH);
    }
  }

  /**
   * Whether a sphere reaches into the battleship's bulk (see bulk), with the battleship at
   * `position` turned by `quaternion` (by default where it is now), whether it is in the field or not.
   */
  reaches(center: THREE.Vector3, radius: number, position = this.position, quaternion = this.quaternion): boolean {
    if (center.distanceTo(position) > REACH + radius) return false;
    bulkPoint.copy(center).sub(position).applyQuaternion(bulkTurn.copy(quaternion).invert());
    for (const box of this.bulk) {
      if (!boxContact(bulkLocal.subVectors(bulkPoint, box.center), box.half, radius, bulkNormal, bulkClosest)) continue;
      // where it reaches the sphere, in its frame (the normal out towards the sphere in bulkNormal)
      bulkClosest.add(box.center);
      return true;
    }
    return false;
  }

  /** The lane its orbit runs at in `field` (see LANE_MAX), clear of a `sheet` that half thick through the field's plane. */
  private laneOf(field: AsteroidField, sheet: number): number {
    // a level hull on its orbit reaches out to its flanks across it, along it to bow and stern,
    // and from the batteries under its keel up to its radiators' tips
    let flank = 0;
    let length = 0;
    let low = 0;
    let high = 0;
    for (const box of this.bulk) {
      flank = Math.max(flank, Math.abs(box.center.x) + box.half.x);
      length = Math.max(length, Math.abs(box.center.z) + box.half.z);
      low = Math.min(low, box.center.y - box.half.y);
      high = Math.max(high, box.center.y + box.half.y);
    }
    // every piece where it goes: around its whole orbit, along its way through a round in a field
    // riding an orbit (see FieldLayout.hill), or where it stands
    const paths = [...field.asteroids.values()].map((piece) => {
      const turns = piece.orbitRate !== 0;
      const moves = turns || (piece.hill !== null && piece.velocity.lengthSq() > 0);
      const period = turns ? (Math.PI * 2) / Math.abs(piece.orbitRate) : moves ? ROUND_SECONDS : 0;
      const at = Array.from({ length: moves ? LANE_SAMPLES : 1 }, (_, k) => field.positionOf(piece, piece.born + (k / LANE_SAMPLES) * period, new THREE.Vector3()));
      return { at, reach: piece.radius + ROCK_CLEAR };
    });
    // the plane first, then up and down in turn; in a planet's air only those over its floor (see
    // deckFloor), else upwards from the floor
    const near = Array.from({ length: (LANE_MAX / LANE_STEP) * 2 + 1 }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil(k / 2) * LANE_STEP || 0);
    const floor = field.air ? this.deckFloor(field.air, ORBIT - flank) : -Infinity;
    const over = near.filter((height) => height >= floor);
    const heights = over.length ? over : near.map((_, k) => Math.ceil(floor / LANE_STEP) * LANE_STEP + k * LANE_STEP);
    let lane = heights[0];
    let fewest = Infinity;
    for (const height of heights) {
      // a sheet is flown over, never under
      if (sheet > 0 && height + low < sheet + ROCK_CLEAR) continue;
      const inner = ORBIT - flank;
      const outer = hypot(entryRadius(height) + flank, length);
      const crossing = paths.filter(({ at, reach }) =>
        at.some((point) => hypot(Math.max(0, inner - hypot(point.x, point.z), hypot(point.x, point.z) - outer), Math.max(0, height + low - point.y, point.y - height - high)) < reach),
      ).length;
      if (crossing < fewest) {
        fewest = crossing;
        lane = height;
      }
    }
    return lane;
  }

  /**
   * The lowest lane in a planet's `air` (units) at which a ship attacking any of its parts holds
   * over the cloud deck: a ship holds SIEGE_DISTANCE off a part, on the side it faces (see
   * siegeFrom), so off a battery under the keel that far below it; a hold under the deck sees the
   * part only through the deck, which no eye, laser or lock goes through (see world/air). So the
   * lowest such hold keeps HOLD_OVER_DECK over the deck where the orbit's hull comes nearest the
   * planet's axis, `inner` from it (the air's center lies on the arena's vertical axis).
   */
  private deckFloor(air: Air, inner: number): number {
    let under = 0;
    for (const zone of this.zones) under = Math.min(under, zone.at.y + SIEGE_DISTANCE * Math.min(0, zone.face.y));
    const reach = air.radius + HOLD_OVER_DECK;
    return air.center.y + Math.sqrt(Math.max(0, reach * reach - inner * inner)) - under;
  }

  /**
   * Which way its thrusters push it aside from the pieces of the field it keeps clear of (see
   * DODGE_MASS) it would come within ROCK_CLEAR of within ROCK_LOOKOUT on its course straight on
   * (into `target`, up to unit length, longer the sooner the first contact), or null when none
   * would.
   */
  private aside(clock: number, target: THREE.Vector3): THREE.Vector3 | null {
    const field = this.field;
    if (!field) return null;
    target.set(0, 0, 0);
    let pushed = false;
    const speed = this.velocity.length();
    for (const piece of field.asteroids.values()) {
      if (!dodged(field, piece)) continue;
      const reach = piece.radius + ROCK_CLEAR;
      const pace = piece.velocity.length() + Math.abs(piece.orbitRate) * piece.object.position.length();
      if (piece.object.position.distanceTo(this.position) > REACH + reach + (speed + pace) * ROCK_LOOKOUT) continue;
      for (let ahead = 0; ahead <= ROCK_LOOKOUT; ahead += ROCK_STEP) {
        field.positionOf(piece, clock + ahead, there);
        course.copy(this.position).addScaledVector(this.velocity, ahead);
        if (!this.reaches(there, reach, course)) continue;
        // the way out of its bulk from the part of it nearest the piece (the bulk's normal there, towards the hull)
        outward.copy(bulkNormal).applyQuaternion(this.quaternion).negate();
        // away from the piece: square to how the two close while there is time to pass it, straight away from it when it is close
        const soon = 1 - ahead / ROCK_LOOKOUT;
        field.positionOf(piece, clock + ahead + ROCK_STEP, closing).sub(there).divideScalar(ROCK_STEP).sub(this.velocity);
        away.subVectors(course, there);
        if (closing.lengthSq() > 1) away.addScaledVector(closing.normalize(), -away.dot(closing));
        // head on: across, or up
        if (away.lengthSq() < 1) away.crossVectors(closing, UP);
        if (away.lengthSq() < 1) away.copy(UP);
        away.normalize().multiplyScalar(1 - soon).addScaledVector(outward, soon);
        target.addScaledVector(away.normalize(), 0.5 + soon / 2);
        pushed = true;
        break;
      }
    }
    return pushed ? target.clampLength(0, 1) : null;
  }

  /** Whether its hull turned by `turned` would come within half ROCK_CLEAR of a piece of the field it dodges that it keeps clear of as it is turned now, or, within that already, swing on towards it. */
  private crowded(turned: THREE.Quaternion): boolean {
    const field = this.field;
    if (!field) return false;
    for (const piece of field.asteroids.values()) {
      if (!dodged(field, piece)) continue;
      const reach = piece.radius + ROCK_CLEAR / 2;
      if (!this.reaches(piece.object.position, reach, this.position, turned)) continue;
      if (!this.reaches(piece.object.position, reach)) return true;
      // within half its clearance already: no part of its bulk swings on towards the piece
      outward.copy(bulkNormal).applyQuaternion(this.quaternion);
      sweep.copy(bulkClosest).applyQuaternion(turned).sub(bulkClosest.applyQuaternion(this.quaternion));
      if (sweep.dot(outward) > 0) return true;
    }
    return false;
  }

  /**
   * How deep a piece of the field reaches into its solid colliders at field time `clock` (units,
   * 0 when it is clear), the piece taken as its outline (see world/asteroids, outline): the
   * shortest push that clears the piece of every collider it reaches into, tried along the hull's
   * axes and out from each collider's point nearest the piece's center. The push's direction (in
   * the world, from the hull to the piece) goes into `normal`, and the piece's point deepest in
   * the hull that way into `point`.
   */
  depthOf(piece: Asteroid, clock: number, normal: THREE.Vector3, point: THREE.Vector3): number {
    if (!this.inField(clock) || piece.object.position.distanceTo(this.position) > REACH + piece.radius) return 0;
    this.toLocal(piece.object.position, pieceCenter);
    // the colliders its bounding sphere reaches, with the way out from each one's nearest point
    let near = 0;
    for (const box of this.colliders) if (this.solid(box)) near = reached(near, box.center, box.half, 0, piece.radius);
    for (const ball of this.balls) if (this.solidBall(ball)) near = reached(near, ball.center, null, ball.radius, piece.radius);
    if (!near) return 0;
    // of those, the ones its outline reaches into: within a box's extent along the hull's axes,
    // and towards the collider from the piece's center
    const length = this.outlineInFrame(piece);
    const points = hullPoints;
    let count = 0;
    for (let i = 0; i < near; i++) {
      const { center, half, radius, out } = touching[i];
      if (half && beside(center, half)) continue;
      if (out.lengthSq() > 0 && lowest(points, length, out) >= farthest(center, half, radius, out)) continue;
      // kept in the first places of the list, in order
      const kept = touching[count];
      touching[count] = touching[i];
      touching[i] = kept;
      count++;
    }
    if (!count) return 0;
    // the push along each way out: as far as it takes to clear the collider reaching farthest that way
    let depth = Infinity;
    for (let k = 0; k < AXES.length + count; k++) {
      const axis = k < AXES.length ? AXES[k] : touching[k - AXES.length].out;
      if (axis.lengthSq() === 0) continue;
      const low = lowest(points, length, axis);
      let push = 0;
      for (let i = 0; i < count; i++) push = Math.max(push, farthest(touching[i].center, touching[i].half, touching[i].radius, axis) - low);
      if (push < depth) {
        depth = push;
        normal.copy(axis);
      }
    }
    if (depth <= 0) return 0;
    lowest(points, length, normal, point);
    point.applyMatrix4(this.root.matrixWorld);
    normal.applyQuaternion(this.quaternion);
    return depth;
  }

  /** A piece's outline in the battleship's frame (into the first places of hullPoints; returns how many it takes), with its extent along the frame's axes (hullLow, hullHigh). */
  private outlineInFrame(piece: Asteroid): number {
    const shape = outline(piece);
    if (hullPoints.length < shape.length) hullPoints = new Float32Array(shape.length);
    toHull.copy(this.root.matrixWorld).invert().multiply(piece.object.matrixWorld);
    hullLow.setScalar(Infinity);
    hullHigh.setScalar(-Infinity);
    for (let k = 0; k < shape.length; k += 3) {
      across.fromArray(shape, k).applyMatrix4(toHull).toArray(hullPoints, k);
      hullLow.min(across);
      hullHigh.max(across);
    }
    return shape.length;
  }

  /**
   * Its hull meets the pieces of the field at field time `clock` (the lead browser decides, see
   * lead): a piece it reaches into is pushed out, and the two trade momentum by their masses
   * (see world/bodies, contact), the piece taking a tumble from where it was struck. A piece far
   * lighter than the hull flies off ahead of it while the hull barely slows; one as heavy slows
   * it hard; against one far heavier the hull bounces off (see RAM_RESTING). Each shove is kept
   * in `rams` for the other browsers.
   */
  ram(clock: number) {
    const field = this.field;
    if (!field) return;
    for (const piece of field.asteroids.values()) {
      for (let pass = 0; pass < RAM_PASSES; pass++) {
        const depth = this.depthOf(piece, clock, ramNormal, ramPoint);
        if (depth <= 0) break;
        this.shove(field, piece, clock, depth, ramNormal, ramPoint);
      }
    }
  }

  /** The shoves of the field's pieces its hull made (see ram), for the lead browser to send; it empties the list. */
  readonly rams: ShovedState[] = [];

  /** One contact of the hull with a piece, `depth` deep along `normal` (from the hull to the piece) at `point` (see ram). */
  private shove(field: AsteroidField, piece: Asteroid, clock: number, depth: number, normal: THREE.Vector3, point: THREE.Vector3) {
    const center = piece.object.position;
    field.surfaceVelocity(piece, center, ramVelocity);
    ramBefore.copy(ramVelocity);
    ramPiece.position.copy(center);
    // a welded piece meets the hull as its whole structure
    ramPiece.mass = field.bodyMass(piece);
    const toPiece = share(ramPiece.mass, MASS.battleship);
    // the hull there: its drift, and the sweep of its turn
    ramHull.position.copy(point);
    ramHull.velocity.crossVectors(this.spin, sweep.subVectors(point, this.position)).add(this.velocity);
    sweep.copy(ramHull.velocity);
    const approach = ramHull.velocity.dot(normal) - ramVelocity.dot(normal);
    if (approach > 0) this.bruise(point, ramPiece.mass, approach);
    if (approach <= 0 || (toPiece < 0.5 && approach * (1 + RAM_RESTITUTION) * toPiece < RAM_RESTING)) {
      // parting already, or bouncing gently off a piece heavier than itself: the hull alone gives way
      if (approach > 0) this.velocity.addScaledVector(normal, -approach * (1 + RAM_RESTITUTION));
      this.position.addScaledVector(normal, -(depth + RAM_GAP));
      this.root.updateMatrixWorld();
      return;
    }
    // both take their share; the hull's turn is held by its gyros, so its share goes into its drift
    contact(ramPiece, ramHull, normal, RAM_RESTITUTION, RAM_FRICTION);
    this.velocity.add(sweep.subVectors(ramHull.velocity, sweep));
    // a lighter piece leaves at RAM_RESTING at least, each taking its share of the push
    const short = RAM_RESTING - (ramVelocity.dot(normal) - ramHull.velocity.dot(normal));
    if (short > 0) {
      ramVelocity.addScaledVector(normal, short * toPiece);
      this.velocity.addScaledVector(normal, -short * (1 - toPiece));
    }
    this.position.addScaledVector(normal, -depth * (1 - toPiece));
    this.root.updateMatrixWorld();
    // the change of its center's velocity; a welded piece's whole structure takes it alike,
    // without a tumble, as a comet's shove and the field's contacts move it (see world/contacts)
    const change = ramBefore.subVectors(ramVelocity, ramBefore);
    const push = depth * toPiece + RAM_GAP;
    if (piece.weld === null) this.budge(field, piece, clock, change, push, normal, point, RAM_SPIN);
    else for (const member of field.welded(piece)) this.budge(field, member, clock, change, push, normal, point, 0);
  }

  /**
   * A piece of `mass` (kg) met the hull at `point` closing at `approach` (units/s): the parts it
   * strikes take hits by the energy their armor takes (see RAM_ARMOR), kept in `rammed` for the
   * game to count; the lead's state tells the other browsers.
   */
  private bruise(point: THREE.Vector3, mass: number, approach: number) {
    const hits = ramHits(mass, approach);
    if (hits <= 0) return;
    for (const zone of this.blast(point)) this.rammed.push(zone, hits);
  }

  /** The hits rams dealt the parts since last asked (pairs of part and hits; see bruise), for the game to count as hits without a shooter (see FleetPlay.play). */
  readonly rammed: number[] = [];

  /** A piece takes a blow of the hull (see shove): its center's velocity changes by `change`, it is pushed `push` along `normal`, and it tumbles from `point` by at most `tumble` (rad/s); the lead tells the other browsers. */
  private budge(field: AsteroidField, piece: Asteroid, clock: number, change: THREE.Vector3, push: number, normal: THREE.Vector3, point: THREE.Vector3, tumble: number) {
    const center = piece.object.position;
    field.surfaceVelocity(piece, center, ramVelocity).add(change);
    // the tumble the blow gives it about its center, on top of its spin (see blowSpin)
    blowSpin(piece, ramArm.subVectors(point, center), change, tumble, ramSpin);
    // from where it stands, pushed out
    const at = ramPiece.position.copy(center).addScaledVector(normal, push);
    const state = blowState(piece, clock, at, ramVelocity, ramSpin, piece.shovedBy ?? RAMMED);
    field.move(state);
    this.rams.push(state);
  }

  get position() {
    return this.root.position;
  }

  /** How far anything of it reaches from its center (units). */
  get reach() {
    return REACH;
  }

  get quaternion() {
    return this.root.quaternion;
  }

  /** It drifted out of the arena, or into a massive body, without drives: out of the fight, its hull still drifting on. */
  strayed = false;

  /** The Hosts have beaten it, or will have when the time runs out: it is out of the fight, or without drives cannot get away. */
  get lost() {
    return this.down || this.drives === 0;
  }

  /** The battleship is in the fight: it has come, and has neither gone down nor strayed out of the arena. */
  present(clock: number) {
    return clock >= this.arrivesAt && !this.down;
  }

  /** It went down and has gone up, or strayed out of the arena: the Hosts have won the round. */
  sunk(clock: number) {
    return this.down && !this.dying(clock);
  }

  /** Hits a part takes. */
  hitsOf(zone: number) {
    return ZONE_HITS[this.zones[zone].kind];
  }

  broken(zone: number) {
    return this.hits[zone] >= this.hitsOf(zone);
  }

  /** Batteries still firing. */
  get batteries() {
    return this.standingParts('battery');
  }

  get drives() {
    return this.standingParts('drive');
  }

  /** The parts of a kind still standing (counted by hand: bots and lines of sight ask every frame). */
  private standingParts(kind: ZoneKind) {
    let count = 0;
    for (let i = 0; i < this.zones.length; i++) if (this.zones[i].kind === kind && !this.broken(i)) count++;
    return count;
  }

  /** The battleship's phase: 1 while more than half its batteries stand, 2 below, 3 with all of them gone (the reactor open). */
  get phase() {
    const left = this.batteries;
    return left === 0 ? 3 : left * 2 <= BATTERIES ? 2 : 1;
  }

  /** A part can be hit: it stands, and the reactor only once its dome is open. */
  open(zone: number) {
    return !this.broken(zone) && (this.zones[zone].kind !== 'reactor' || this.phase === 3);
  }

  /** A torpedo can lock on a part: the battleship is in the fight, and the part can be hit. */
  targetable(zone: number) {
    return this.present(this.clock) && this.open(zone);
  }

  /** A part in world space. */
  zoneAt(zone: number, target = new THREE.Vector3()) {
    return target.copy(this.zones[zone].at).applyMatrix4(this.root.matrixWorld);
  }

  /**
   * The part to go for from a point, or -1: the nearest battery while one stands (they fire,
   * and they open the reactor), then the reactor, the shortest way to its end. Bots aim at it, and the
   * HUD marks it. With `accept`, only a part it accepts (a bot keeping to the hull's shade, see
   * FleetPlay.siege).
   */
  nearestZone(from: THREE.Vector3, accept?: (zone: number) => boolean): number {
    let best = -1;
    let distance = Infinity;
    const batteries = this.batteries > 0;
    for (let i = 0; i < this.zones.length; i++) {
      if (!this.open(i) || this.zones[i].kind !== (batteries ? 'battery' : 'reactor') || (accept && !accept(i))) continue;
      const d = this.zoneAt(i, local).distanceTo(from);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    return best;
  }

  /** How many of `count` hits on a part it would count now: as many as it has left before it breaks, none while it is broken or sealed or the battleship is down. */
  counted(zone: number, count: number): number {
    return this.down || !this.open(zone) ? 0 : Math.min(count, this.hitsOf(zone) - this.hits[zone]);
  }

  /**
   * Hits on a part (one for a laser, TORPEDO_HITS for a torpedo, a nova core's by its distance), from here or another browser,
   * by the ship `by` (null: the sun, a ram); returns the events they set off: the part broken,
   * the ship gone down. A hit on a part already broken or still sealed, or on a battleship that
   * went down, counts nothing.
   */
  hit(zone: number, count = 1, by: string | null = null): FleetEvent[] {
    if (this.down || !this.open(zone)) return [];
    this.hits[zone] = Math.min(this.hits[zone] + count, this.hitsOf(zone));
    this.countedAt[zone] = this.lastClock;
    if (!this.broken(zone)) return [];
    this.struck[zone] = by;
    const broken: FleetEvent = { kind: 'broken', zone, position: this.zoneAt(zone) };
    return this.zones[zone].kind === 'reactor' ? [broken, ...this.sink()] : [broken];
  }

  /** Who broke a part, as the lead decides it: the lead's state's word, else (on the lead, or in a solo round) the hit this browser counted that broke it. */
  private breaker(zone: number, lead: boolean): string | null {
    return this.named[zone] ?? (lead ? this.struck[zone] : null);
  }

  /**
   * The parts broken whose breaker is decided now and was not before, each once (see breaker):
   * the lead browser (`lead`, or a solo round) decides by the order its hits came in, every
   * other browser takes the lead's word, so a part's points go to one ship, however two hits at
   * its last came in elsewhere. A part broken without a ship's hit is settled with nobody.
   */
  settle(lead: boolean): readonly { zone: number; by: string }[] {
    this.breaks.length = 0;
    for (let zone = 0; zone < this.zones.length; zone++) {
      if (this.settledZones[zone] || !this.broken(zone)) continue;
      const by = this.breaker(zone, lead);
      if (by === null && !lead) continue;
      this.settledZones[zone] = true;
      if (by !== null) this.breaks.push({ zone, by });
    }
    return this.breaks;
  }

  /** The arena's sunlight (W/m²) and the way to its sun (kept, the scene's own vector), which heat the parts (see heatUp). */
  setSun(sunlight: number, direction: THREE.Vector3) {
    this.sunlight = sunlight;
    this.sunDirection = direction;
  }

  /** A battery fired a shot: its heat, as a fighter's laser takes it. */
  shotHeat(zone: number) {
    this.heat[zone] = Math.min(MAX_HEAT, this.heat[zone] + BATTERY_SHOT_HEAT);
    if (this.heat[zone] >= MAX_HEAT) this.overheated[zone] = true;
  }

  /** Every standing drive is overheated: they falter, the plume goes out. */
  private drivesFaltering() {
    let standing = 0;
    for (let i = 0; i < this.zones.length; i++) {
      if (this.zones[i].kind !== 'drive' || this.broken(i)) continue;
      if (!this.overheated[i]) return false;
      standing++;
    }
    return standing > 0;
  }

  /**
   * The lead browser heats and cools the parts (see FIGHTER_SIZE): the sunlight on the parts it
   * shines on, out of the hull's shade and any rock's, what the radiators shed, and once a part is
   * full, the sunlight beyond its radiators burning it into hits.
   */
  private heatUp(dt: number, clock: number) {
    if (clock - this.sunCheckedAt >= SUN_CHECK) {
      this.sunCheckedAt = clock;
      for (let i = 0; i < this.zones.length; i++) {
        this.sunlit[i] = this.sunlight > 0 && !this.broken(i) && this.field !== null && this.inSight(i, sunProbe.copy(this.zoneAt(i, sunPart)).addScaledVector(this.sunDirection, SUN_PROBE), this.field);
      }
    }
    for (let i = 0; i < this.zones.length; i++) {
      if (this.broken(i)) continue;
      const size = Math.max(1, this.zones[i].radius / FIGHTER_SIZE);
      const sun = this.sunlit[i] ? (this.sunlight * SUN_ABSORB) / size : 0;
      const radiate = RADIATE / size;
      const heat = this.heat[i] + (sun - radiate) * dt;
      this.heat[i] = THREE.MathUtils.clamp(heat, 0, MAX_HEAT);
      if (this.heat[i] >= MAX_HEAT) this.overheated[i] = true;
      else if (this.heat[i] <= OVERHEAT_RESUME) this.overheated[i] = false;
      // full in the sun: what the radiators cannot shed burns the part, as a fighter's hull
      if (heat > MAX_HEAT && this.open(i)) {
        this.scorch[i] += (heat - MAX_HEAT) * AIR_BURN * 0.01 * this.hitsOf(i);
        const whole = Math.floor(this.scorch[i]);
        if (whole > 0) {
          this.scorch[i] -= whole;
          this.burns.push(i, whole);
        }
      }
    }
  }

  /** The hits the sun burnt into parts since last asked (pairs of part and hits), for the game to count as hits without a shooter (see FleetPlay.play). */
  readonly burns: number[] = [];

  /**
   * A part is in sight of a point: the line from there to the part meets that part before any
   * armor, and no rock or massive body lies between. A battery's turret shows over the deck's
   * edge though its center sits on its mount, the reactor only from above the deck.
   */
  inSight(zone: number, from: THREE.Vector3, field: AsteroidField): boolean {
    const at = this.zoneAt(zone, sighted);
    const distance = at.distanceTo(from);
    if (distance < 1) return true;
    sightLine.subVectors(at, from).divideScalar(distance);
    const hit = this.raycast(from, sightLine, distance, this.clock);
    return hit !== null && hit.zone === zone && field.raycast(from, sightLine, hit.distance) === null;
  }

  /**
   * A battery has a point in its sights: the battery is in sight of the point (see inSight), so
   * its own turret and barrels, the gun itself, never hide what it fires at, while the rest of
   * the hull and the field's rock do; and the arena's haze between them lets the eye through.
   */
  sees(zone: number, point: THREE.Vector3, field: AsteroidField): boolean {
    return this.inSight(zone, point, field) && field.clearAir(this.zoneAt(zone, sighted), point);
  }

  /**
   * Where a ship attacking a part holds, `distance` from it (into `target`): on the side the
   * part faces, where it shows itself. The way from the part to the ship (`from`) is turned
   * towards that side (SIEGE_FACE), so ships coming from everywhere spread over it, and none
   * holds beneath the hull firing into its armor.
   */
  siegeFrom(zone: number, from: THREE.Vector3, distance: number, target: THREE.Vector3): THREE.Vector3 {
    const at = this.zoneAt(zone, sighted);
    const face = facing.copy(this.zones[zone].face).applyQuaternion(this.quaternion);
    target.subVectors(from, at).normalize().addScaledVector(face, SIEGE_FACE).normalize();
    return target.multiplyScalar(distance).add(at);
  }

  /** The parts a torpedo going off at `point` hits (see TORPEDO_HITS): within TORPEDO_REACH of the part, or of its colliders (a battery's barrels, a drive's bell). */
  blast(point: THREE.Vector3): number[] {
    this.toLocal(point, sighted);
    const near = (box: Box, i: number) => box.part === i && boxContact(local.subVectors(sighted, box.center), box.half, TORPEDO_REACH, step, closest) !== null;
    return this.zones.flatMap((zone, i) => (this.targetable(i) && (zone.at.distanceTo(sighted) < zone.radius + TORPEDO_REACH || this.colliders.some((box) => near(box, i))) ? [i] : []));
  }

  /** The hits a nova core going off `distance` from a part's center (units) deals it (see novaShare); none beyond its reach. */
  novaHit(zone: number, distance: number): number {
    return Math.ceil(novaShare(Math.max(0, distance - this.zones[zone].radius)) * this.hitsOf(zone));
  }

  /**
   * The parts a nova core going off at `point` hits, and how many hits each takes (see
   * novaShare), up to what the part has left: those it can hit now, the reactor only once the
   * dome is open.
   */
  novaHits(point: THREE.Vector3): { zone: number; count: number }[] {
    return this.zones.flatMap((_, i) => {
      const count = this.novaCount(i, point);
      return count > 0 ? [{ zone: i, count }] : [];
    });
  }

  /** What a nova core going off at `point` would take of the battleship, in hits on its parts. A bot weighs a nova by it (see novaWorth), every frame it holds one: counted without building a list. */
  novaDamage(point: THREE.Vector3): number {
    let sum = 0;
    for (let i = 0; i < this.zones.length; i++) sum += this.novaCount(i, point);
    return sum;
  }

  /** The hits a nova core going off at `point` deals a part (see novaHits). */
  private novaCount(zone: number, point: THREE.Vector3): number {
    return this.targetable(zone) ? Math.min(this.novaHit(zone, this.zoneAt(zone, sighted).distanceTo(point)), this.hitsOf(zone) - this.hits[zone]) : 0;
  }

  /**
   * Where a ray (from `origin` along the normalized `direction`, up to `max`) meets the
   * battleship: the distance and the part it hits (-1: the armor; a part's colliders count as
   * the part while it can be hit); null when it misses. While it goes down its hull still stops
   * a ray, as armor only: no part takes a hit any more.
   */
  raycast(origin: THREE.Vector3, direction: THREE.Vector3, max: number, clock: number): { distance: number; zone: number } | null {
    if (!this.inField(clock) || raySphere(origin, direction, this.position, REACH) === null) return null;
    const fighting = this.present(clock);
    const armor = this.rayHull(origin, direction, max);
    let best = armor === null ? null : { distance: armor, zone: fighting && this.rayPart >= 0 && this.open(this.rayPart) ? this.rayPart : -1 };
    for (let i = 0; fighting && i < this.zones.length; i++) {
      if (!this.open(i)) continue;
      const zone = this.zones[i];
      const d = raySphere(local, step, zone.at, zone.radius);
      if (d !== null && d <= max && (!best || d <= best.distance)) best = { distance: d, zone: i };
    }
    return best;
  }

  /** How far along a ray its hull lies, while it is in the field (see Obstacle). */
  ray(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    return this.standing && raySphere(origin, direction, this.position, REACH) !== null ? this.rayHull(origin, direction, max) : null;
  }

  /** A sphere touches its hull, while it is in the field (see Obstacle). */
  touches(center: THREE.Vector3, radius: number): boolean {
    if (!this.standing || center.distanceTo(this.position) > REACH + radius) return false;
    this.toLocal(center, sighted);
    // plain loops: torpedoes, wreckage and the comet ask every frame
    for (const box of this.colliders) if (this.solid(box) && boxContact(local.subVectors(sighted, box.center), box.half, radius, step, closest) !== null) return true;
    for (const ball of this.balls) if (this.solidBall(ball) && ball.center.distanceTo(sighted) < ball.radius + radius) return true;
    return false;
  }

  /** A point lies in one of its hangars, between its flanks, while it is in the field (see Obstacle). */
  within(point: THREE.Vector3): boolean {
    if (!this.standing || point.distanceTo(this.position) > REACH) return false;
    this.toLocal(point, local);
    if (local.y < HANGAR_FLOOR || local.y > HANGAR_CEILING) return false;
    for (let i = 0; i < HANGARS.length; i++) if (Math.abs(local.z - HANGARS[i]) < HANGAR_WIDTH / 2) return Math.abs(local.x) < HANGAR_HALVES[i];
    return false;
  }

  /** Pushes a sphere out of the hull while it is in the field, sinking too, as rays and torpedoes find it; returns the outward normal when they touched (and moves `center` onto the hull), otherwise null. */
  resolve(center: THREE.Vector3, radius: number, clock: number, normal = new THREE.Vector3()): THREE.Vector3 | null {
    if (!this.inField(clock) || center.distanceTo(this.position) > REACH + radius) return null;
    for (const box of this.colliders) {
      if (!this.solid(box)) continue;
      this.toLocal(center, local).sub(box.center);
      if (!boxContact(local, box.half, radius, normal, closest)) continue;
      normal.applyQuaternion(this.quaternion);
      closest.add(box.center).applyMatrix4(this.root.matrixWorld);
      center.copy(closest).addScaledVector(normal, radius + 1);
      return normal;
    }
    for (const ball of this.balls) {
      if (!this.solidBall(ball)) continue;
      normal.subVectors(this.toLocal(center, local), ball.center);
      if (normal.length() >= ball.radius + radius) continue;
      if (normal.lengthSq() < 1e-6) normal.copy(UP);
      normal.normalize().applyQuaternion(this.quaternion);
      center.copy(ball.center).applyMatrix4(this.root.matrixWorld).addScaledVector(normal, ball.radius + radius + 1);
      return normal;
    }
    return null;
  }

  /** Pushes a sphere out of the hull as of the last frame shown (see resolve, Obstacle). */
  push(center: THREE.Vector3, radius: number, normal: THREE.Vector3): THREE.Vector3 | null {
    return this.resolve(center, radius, this.clock, normal);
  }

  /** How strongly a point lies in the drive plume, 0..1 (1 within PLUME_CORE of the nozzles, falling off with the square of the distance past it as the cone widens, as a ship's does: see ship/plume), while the drives burn. */
  plumeAt(point: THREE.Vector3, radius: number): number {
    if (!this.burning) return 0;
    const along = this.plume(point, radius);
    return along < 0 ? 0 : along <= PLUME_CORE ? 1 : (PLUME_CORE / along) * (PLUME_CORE / along);
  }

  /**
   * While its stern hunts a pilot, burning or turning to: the point on the plume's axis abreast
   * of `point` (into `target`) when `point` lies within `margin` of the plume, otherwise null.
   * Bots fly away from it, out to the side.
   */
  plumeNear(point: THREE.Vector3, margin: number, target: THREE.Vector3): THREE.Vector3 | null {
    if (this.target === null) return null;
    const along = this.plume(point, margin);
    return along < 0 ? null : target.copy(want).addScaledVector(toTarget, along);
  }

  /**
   * The batteries that fire this frame, each with the number of its shot: the same moments and
   * numbers on every browser, by the field time. The list and its entries are reused every
   * frame: read them before the next call.
   */
  firing(clock: number): readonly Readonly<Shot>[] {
    const fired = this.fired;
    fired.length = 0;
    if (this.present(clock) && clock > this.lastClock) {
      for (let i = 0; i < this.zones.length; i++) {
        if (this.zones[i].kind !== 'battery' || this.broken(i)) continue;
        const offset = i * BATTERY_STAGGER;
        const shot = Math.floor((clock + offset) / BATTERY_PERIOD);
        if (shot <= Math.floor((this.lastClock + offset) / BATTERY_PERIOD)) continue;
        // an overheated battery lets its turn go by, silent
        if (this.overheated[i]) {
          this.held++;
          continue;
        }
        const entry = (this.shots[fired.length] ??= { zone: 0, shot: 0 });
        entry.zone = i;
        entry.shot = shot;
        fired.push(entry);
      }
    }
    // the lead's word may pull the clock back a little: a shot fired is never fired again
    if (clock > this.lastClock || clock < this.lastClock - CLOCK_NUDGE) this.lastClock = clock;
    return fired;
  }
  /** The turns an overheated battery let go by, counted for the development log. */
  held = 0;
  /** What firing hands out, kept for the next frame. */
  private readonly fired: Shot[] = [];
  private readonly shots: Shot[] = [];

  /**
   * The lead browser flies the battleship: in on its orbit around the field, its stern turned on
   * the nearest pilot in its second phase, out of the way of the round's `comets` and of the
   * pieces of the field too heavy to ram aside; without drives, and while it goes down, it only drifts;
   * its hull rams aside whatever it meets (see ram).
   */
  lead(dt: number, clock: number, ships: readonly Target[], comets: readonly Comet[] = []) {
    if (this.strayed || (this.present(clock) && this.drives === 0)) {
      this.drift(dt, clock);
      return;
    }
    if (!this.present(clock)) {
      if (!this.dying(clock)) return;
      this.position.addScaledVector(this.velocity, dt);
      this.spin.set(0, 0, 0);
      this.root.updateMatrixWorld();
      this.ram(clock);
      return;
    }
    const position = this.position;
    before.copy(this.quaternion);
    const fleeing = this.evasion(clock, comets, dodge);
    const aside = this.aside(clock, clear);
    if (fleeing) want.copy(fleeing).multiplyScalar(EVADE_SPEED);
    else {
      // the orbit: along its circle around the center at its lane's height, back towards it when off
      const radial = local.copy(position).setY(0);
      const r = radial.length() || 1;
      want.crossVectors(UP, radial).divideScalar(r).multiplyScalar(FLEET_SPEED).addScaledVector(radial, ((ORBIT - r) / r) * 0.05);
      want.y = (this.lane - position.y) * 0.05;
    }
    if (aside) want.addScaledVector(aside, ROCK_EVADE);
    this.velocity.lerp(want, Math.min(1, dt * STEER * (fleeing || aside ? EVADE_BURN : 1)));
    position.addScaledVector(this.velocity, dt);
    // its bow along its course, or in its second phase its stern on the nearest pilot
    let prey: Target | null = null;
    if (this.phase >= 2) {
      let nearest = PLUME_HUNT;
      for (const ship of ships) {
        const d = ship.alive ? ship.flight.position.distanceTo(position) : Infinity;
        if (d < nearest) {
          nearest = d;
          prey = ship;
        }
      }
    }
    this.target = prey?.id ?? null;
    const bow = prey ? want.subVectors(position, prey.flight.position) : want.copy(this.velocity);
    if (bow.lengthSq() > 1) {
      turn.setFromRotationMatrix(look.lookAt(local.set(0, 0, 0), bow.normalize(), UP));
      rotateTowards(turned.copy(this.quaternion), turn, FLEET_TURN * dt);
      if (!this.crowded(turned)) this.quaternion.copy(turned);
    }
    this.burning = !!prey && quaternionAngleTo(this.quaternion, turn) < PLUME_AIM && !this.drivesFaltering();
    // how fast it turned this frame (rad/s), for the speed its hull sweeps what it meets at
    before.invert().premultiply(this.quaternion);
    const angle = 2 * acos(Math.min(1, Math.abs(before.w)));
    this.spin.set(before.x, before.y, before.z);
    if (this.spin.lengthSq() > 1e-18 && dt > 0) this.spin.setLength((angle / dt) * Math.sign(before.w || 1));
    else this.spin.set(0, 0, 0);
    this.root.updateMatrixWorld();
    this.ram(clock);
    this.heatUp(dt, clock);
  }

  /**
   * Without drives nothing steers it, slows it or turns it: it drifts on as it flew, falling where
   * the arena's gravity pulls it, ramming what lies in its way and thrown back by what is heavier
   * (see ram). Out of the arena, or in a massive body, it is out of the fight (see strayed) and
   * drifts on.
   */
  private drift(dt: number, clock: number) {
    const position = this.position;
    if (this.field) this.velocity.addScaledVector(this.field.gravity(position, want), dt);
    position.addScaledVector(this.velocity, dt);
    this.spin.set(0, 0, 0);
    this.target = null;
    this.burning = false;
    this.root.updateMatrixWorld();
    this.ram(clock);
    if (this.strayed) return;
    this.heatUp(dt, clock);
    if (position.length() > ARENA_LIMIT || this.field?.insideWell(position, 0)) this.down = this.strayed = true;
  }

  /** The way out of a comet's route the battleship sees coming within FLEET_CLEAR (unit length, into `target`), or null when none does. */
  private evasion(clock: number, comets: readonly Comet[], target: THREE.Vector3): THREE.Vector3 | null {
    for (const comet of comets) {
      if (clock < cometStart(comet) - FLEET_LOOKOUT || clock > cometEnd(comet)) continue;
      const when = routeNearest(comet, this.position, cometStart(comet), comet.at + COMET_REACH / COMET_SPEED, target);
      if (clock < when - FLEET_LOOKOUT || clock > when + SHOWER_LENGTH / COMET_SPEED) continue;
      target.subVectors(this.position, target);
      if (target.length() > FLEET_CLEAR) continue;
      // right on the route: up or down, square to it
      if (target.lengthSq() < 1) target.crossVectors(courseAt(comet, when, target), UP).cross(courseAt(comet, when, local));
      return target.normalize();
    }
    return null;
  }

  /** The lead's state, for the other browsers. */
  toState(): FleetState {
    const round = (v: number) => +v.toFixed(3);
    return {
      d: this.strayed ? 2 : this.down ? 1 : 0,
      h: [...this.hits],
      p: this.position.toArray().map(Math.round),
      v: this.velocity.toArray().map(Math.round),
      q: this.quaternion.toArray().map(round),
      t: this.target,
      u: this.burning ? 1 : 0,
      k: this.heat.map(Math.round),
      o: this.overheated.map((hot) => (hot ? 1 : 0)),
      x: this.zones.map((_, zone) => this.breaker(zone, true)),
      ...(this.rammedAt === null ? {} : { c: this.rammedAt }),
      // a lead before this one may have said where and when it went down
      ...(this.down && this.told ? { s: this.told.at, w: this.told.where.toArray() } : this.down && this.sunkAt > -Infinity ? { s: this.sunkAt, w: this.sunkWhere.toArray() } : {}),
    };
  }

  /** Takes the lead's state: the battleship went down there first, the hits it counts and who broke each part, where it is, when a comet broke up on it. */
  follow(state: FleetState): FleetEvent[] {
    if (state.c !== undefined) this.rammedAt = state.c;
    state.x.forEach((by, zone) => {
      if (by !== null && zone < this.named.length) this.named[zone] = by;
    });
    if (state.s !== undefined && state.w) this.told = { at: state.s, where: new THREE.Vector3().fromArray(state.w) };
    if (this.down && !this.strayed) return [];
    if (state.d === 2) this.down = this.strayed = true;
    // a browser that came after it went down saw no fight: it is gone, without a blast or points
    if (state.d === 1 && !this.afloat) {
      this.down = true;
      return [];
    }
    const first = !this.afloat;
    this.afloat = true;
    const events: FleetEvent[] = [];
    // the lead's count fills in hits not heard here, those that sank it too; a lower one stands
    // once nothing was counted here for a while: a hit the lead never took, or one counted twice
    // because its message came after the lead's count
    state.h.forEach((hits, zone) => {
      if (zone >= this.hits.length) return;
      if (hits < this.hits[zone] && this.lastClock - (this.countedAt[zone] ?? -Infinity) > COUNT_GRACE) this.hits[zone] = hits;
      if (hits <= this.hits[zone]) return;
      const was = this.broken(zone);
      this.hits[zone] = Math.min(hits, this.hitsOf(zone));
      if (!was && this.broken(zone)) events.push({ kind: 'broken', zone, position: this.zoneAt(zone) });
    });
    // a browser that comes into the fight (or comes back to it) finds these parts broken: no
    // blast is left to see, and their points were paid as they broke
    if (first) for (const { zone } of events.splice(0)) this.settledZones[zone] = true;
    if (state.d === 1) return [...events, ...this.sink()];
    this.heard.fromArray(state.p);
    this.heardTurn.fromArray(state.q).normalize();
    this.velocity.fromArray(state.v);
    if (!this.heardFresh) {
      this.position.copy(this.heard);
      this.quaternion.copy(this.heardTurn);
    }
    this.heardFresh = true;
    this.target = state.t;
    this.burning = state.u === 1;
    state.k.forEach((heat, zone) => {
      if (zone < this.heat.length) this.heat[zone] = heat;
    });
    state.o.forEach((hot, zone) => {
      if (zone < this.overheated.length) this.overheated[zone] = hot === 1;
    });
    return events;
  }

  /** A browser that does not lead glides towards the lead's battleship, moving it on with its velocity meanwhile. */
  glide(dt: number) {
    if (!this.heardFresh) return;
    this.heard.addScaledVector(this.velocity, dt);
    this.position.lerp(this.heard, Math.min(1, dt * 4));
    slerp(this.quaternion, this.heardTurn, Math.min(1, dt * 4));
    this.root.updateMatrixWorld();
  }

  /**
   * Where and when the battleship that went down goes up: SINK_SECONDS after the lead's went
   * down, where it did, once its state told it (so every browser breaks the same rock at the
   * same field time, see game/blasts); until then, after this browser's own.
   */
  goesUp(): SinkBlast {
    const at = this.told?.at ?? this.sunkAt;
    return { position: (this.told?.where ?? this.sunkWhere).clone(), at: at + SINK_SECONDS };
  }

  /** The battleship that went down burns this long before it goes up (s). */
  dying(clock: number) {
    return clock < this.sunkAt + SINK_SECONDS;
  }

  /**
   * Shows a tunnel's machinery in full only while `eye` (the camera) is in the hangar deck or
   * within HANGAR_APPROACH of it, and of the tunnel nearest it along the hull; from anywhere else
   * the walls' pictures stand in for it. Above or below the deck's height only a camera out
   * beyond a flank looks into a mouth: over the flight deck, or under the hull, the hull hides it.
   */
  view(eye: THREE.Vector3) {
    const local = EYE.copy(eye).applyMatrix4(UNDO.copy(this.root.matrixWorld).invert());
    const near =
      this.root.visible &&
      Math.abs(local.x) < DECK_REACH + HANGAR_APPROACH &&
      local.y > HANGAR_FLOOR - HANGAR_APPROACH &&
      local.y < HANGAR_CEILING + HANGAR_APPROACH &&
      local.z > HANGARS[0] - HANGAR_WIDTH / 2 - HANGAR_APPROACH &&
      local.z < HANGARS[HANGARS.length - 1] + HANGAR_WIDTH / 2 + HANGAR_APPROACH &&
      ((local.y >= HANGAR_FLOOR && local.y <= HANGAR_CEILING) || Math.abs(local.x) > DECK_INSIDE);
    let nearest = 0;
    for (let i = 1; i < HANGARS.length; i++) if (Math.abs(local.z - HANGARS[i]) < Math.abs(local.z - HANGARS[nearest])) nearest = i;
    for (let i = 0; i < this.machinery.length; i++) this.machinery[i].visible = near && i === nearest;
  }

  /**
   * The battleship as it looks this frame: broken parts burnt out, the dome open, the reactor
   * pulsing, the plume burning; once it went down it stays until it goes up.
   */
  update(clock: number, now: number) {
    this.clock = clock;
    const dying = this.dying(clock);
    this.root.visible = this.inField(clock);
    // the motes stay out of the hangar deck while the battleship is shown
    this.root.updateMatrix();
    if (this.root.visible) shelter.value.copy(this.root.matrix).invert().premultiply(SHELTER_BOX);
    else unshelter();
    for (let i = 0; i < this.beacons.length; i++) this.zoneAt(i, this.beacons[i].flight.position);
    for (let i = 0; i < this.zones.length; i++) {
      const zone = this.zones[i];
      // a broken drive's plasma is out: the cold inside of its bell is what is left
      zone.mesh.visible = !this.broken(i);
    }
    for (const { zone, material } of this.eyes) material.color.setRGB(1, 0.035, 0.04).multiplyScalar(dying ? 0 : EYE_LIGHT * batteryEyes(zone, clock, this.overheated[zone]));
    this.dome.visible = this.phase < 3 && !dying;
    this.reactorGlow.color.setRGB(1, 0.75, 0.4).multiplyScalar(dying ? 3 + 2 * sin(now * 30) : this.phase === 3 ? 2 + sin(now * 8) : 1.5);
    this.flame.set(this.burning ? 1 : 0, now);
    this.procession.uniforms.time.value = now;
  }

  dispose() {
    unshelter();
    for (const material of this.materials) material.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const texture of this.textures) texture.dispose();
  }

  /** The battleship went down (here, or on the lead browser first): its reactor goes critical, and SINK_SECONDS later it goes up. */
  sink(): FleetEvent[] {
    this.down = true;
    this.sunkAt = +this.lastClock.toFixed(3);
    this.sunkWhere.copy(this.position).round();
    this.target = null;
    this.burning = false;
    return [{ kind: 'sunk', zone: -1, position: this.position.clone() }];
  }

  /** Where the battleship comes in: near the arena's edge at its lane's height, from a side that follows from the arena, heading along its orbit. */
  private enter() {
    const r = new Randomizer(this.seed * 13 + 101);
    const angle = r.range(0, Math.PI * 2);
    const out = entryRadius(this.lane);
    this.position.set(cos(angle) * out, this.lane, sin(angle) * out);
    this.velocity.crossVectors(UP, this.position).setLength(FLEET_SPEED);
    this.quaternion.setFromRotationMatrix(look.lookAt(local.set(0, 0, 0), want.copy(this.velocity).normalize(), UP));
    this.target = null;
    this.burning = false;
    this.root.updateMatrixWorld();
  }

  private toLocal(point: THREE.Vector3, target: THREE.Vector3) {
    return target.copy(point).sub(this.position).applyQuaternion(turn.copy(this.quaternion).invert());
  }

  /** It is in the field as of the last frame shown: in the fight, or burning before it goes up. */
  private get standing() {
    return this.inField(this.clock);
  }

  /** Its hull is in the field at a field time: in the fight, burning before it goes up, or strayed and drifting on, until a massive body has it. */
  private inField(clock: number) {
    return this.present(clock) || this.dying(clock) || (this.strayed && !this.field?.insideWell(this.position, 0));
  }

  /** A collider is there: every box of the hull, a battery's while it stands (a broken one is gone), the dome's only while it is closed. */
  private solid(box: Box) {
    if (box === this.domeBox) return this.phase < 3;
    return box.part < 0 || this.zones[box.part].kind !== 'battery' || !this.broken(box.part);
  }

  /** The reactor's core collides while the dome over it is open and it stands. */
  private solidBall(ball: Ball) {
    return this.phase === 3 && !this.broken(ball.part);
  }

  /** The part whose collider the last ray met in rayHull (-1: the armor). */
  private rayPart = -1;

  /** Where a ray (up to `max`) meets the hull, or null, and whose collider it met (rayPart); leaves the ray in the battleship's frame in `local` and `step`. */
  private rayHull(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    this.toLocal(origin, local);
    step.copy(direction).applyQuaternion(turn.copy(this.quaternion).invert());
    let best: number | null = null;
    this.rayPart = -1;
    for (const box of this.colliders) {
      if (!this.solid(box)) continue;
      const d = rayBox(closest.subVectors(local, box.center), step, box.half);
      if (d === null || d > max || (best !== null && d >= best)) continue;
      best = d;
      this.rayPart = box.part;
    }
    for (const ball of this.balls) {
      if (!this.solidBall(ball)) continue;
      const d = raySphere(local, step, ball.center, ball.radius);
      if (d === null || d > max || (best !== null && d >= best)) continue;
      best = d;
      this.rayPart = ball.part;
    }
    return best;
  }

  /** How far behind the nozzles a sphere lies in the plume's cone, or -1 outside it; leaves the stern's direction in `toTarget` and the nozzles in `want`. */
  private plume(point: THREE.Vector3, radius: number): number {
    const back = toTarget.set(0, 0, 1).applyQuaternion(this.quaternion);
    const nozzle = want.set(0, 0, NOZZLES).applyMatrix4(this.root.matrixWorld);
    const away = local.subVectors(point, nozzle);
    const along = away.dot(back);
    if (along <= 0 || along > PLUME_REACH) return -1;
    const across = away.addScaledVector(back, -along).length();
    return across > radius + PLUME_BASE + along * PLUME_SPREAD ? -1 : along;
  }

  private material<T extends THREE.Material>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private geometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }
}
