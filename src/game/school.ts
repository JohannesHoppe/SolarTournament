import * as THREE from 'three';
import { cos, exp, sin } from '../detmath';
import { angleTo, rotateX, rotateY, setFromAxisAngle, slerp } from '../detthree';
import { boxUv, hazardSurface, industrialSurface, shine, STATION_TILE, surfaced } from '../view/surfaces';
import { radialTexture } from '../view/textures';
import { patience, rayPatience, touchPatience } from '../world/patience';
import { barge, iceTug, rayTug, touchTug, tug, WINCH, WINCH_REACH } from '../world/barge';
import { tube as rod } from '../world/fittings';
import { type HullBox, rayHull, touchHull } from '../world/boxes';
import type { Asteroid, AsteroidField, Well } from '../world/asteroids';
import type { Claim } from '../world/mining';
import { controlLabels, type Command, type Controls, type Device } from '../input/input';
import { keyboardLayout } from '../input/keys';
import type { Ship } from '../ship/ship';
import { throwsShadows } from '../world/shadows';
import { SUN_DIRECTION } from '../world/space';
import { type Cast, castOf, speakerOf, SCHOOL, SCHOOL_PRAISE } from '../music/lines';
import type { Mood } from '../music/radio';
import { RacingLine } from './racingline';
import { ARENA_LIMIT } from '../world/arena';
import { GateKit, touchRing, touchTube } from '../world/gates';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURSE_ROOM, GATE_RADIUS } from './race';
import { MAIN_THRUST, MAX_SPEED, METERS_PER_UNIT } from '../ship/flight';
import type { ItemKind } from './items';
import { HOOK_RANGE } from './hook';
import { msg, t } from '../i18n/i18n';
import { storageGet, storageSet } from '../storage';
import type { ArenaId } from '../world/arenas';
import type { OrbitState } from './orbit';
import type { AlarmRaise } from './alarms';
import type { SceneName } from '../campaign/scenes';
import type { VisitId } from '../campaign/talks';
import type { Choice, Module } from '../campaign/campaign';
import type { Ring, Skill, Skills } from '../ship/bots';
import type { Opening } from '../ship/computer';

/** What a flight school drill can see and do. */
export interface SchoolContext {
  me: Ship;
  controls: Controls;
  /** The pilot holds the brake (the flight computer flips and burns). */
  braking: boolean;
  /** The own hook holds on to something. */
  hooked: boolean;
  /** The ship the own hook holds on to (a drill's ship to tow), or null. */
  hookedShip: Ship | null;
  /** The piece of the field the own hook holds on to (the comet a drill asks to ride), or null. */
  hookedRock: Asteroid | null;
  /** The impact warning is on. */
  impactAhead: boolean;
  /** The orbit readout as the HUD shows it near the black hole (see game/orbit); null elsewhere. */
  orbit: OrbitState | null;
  /** The autopilot takes out the drift across the nose; off, the ship drifts freely. */
  autopilot: boolean;
  /** Switches the autopilot on or off, as the Host's key does. */
  setAutopilot(on: boolean): void;
  /** Set by the flight school: the autopilot leaves the drift across the nose alone this frame (see Drill.keepsDrift). */
  keepDrift: boolean;
  /** Set by the flight school: the hook bites the drill's drone this frame (see Drill.towsDrone). */
  towDrone: boolean;
  /** Set by the flight school: the drill's cruise this frame (units/s, 0 for none, see Drill.cruise). */
  cruise: number;
  /** The overdrive ready at once, whenever the Host last fired it. */
  readyOverdrive(): void;
  /** The camera sits in the cockpit instead of behind the ship. */
  cockpit: boolean;
  /** What the Host flies with; touch has no fine aim. */
  device: Device;
  field: AsteroidField;
  now: number;
  dt: number;
  /** The target drone, once a drill has spawned it. */
  drone: Ship | null;
  /** Places the target drone at a point, drifting with a velocity, its drive towards the pilot; `name` what the HUD calls it (a target drone unless named: Scout One), `mass` what it weighs on a cable or in a bump (an interceptor's unless given: Scout One's, see world/bodies MASS). */
  spawnDrone(position: THREE.Vector3, velocity: THREE.Vector3, name?: string, mass?: number): void;
  /** Takes the target drone out of the arena, alive or not. */
  removeDrone(): void;
  /**
   * Takes the wreckage of ships shot down out of the arena: a drill's leftovers (a drone's plates
   * flying on at its speed) never strike the clone in the attempt or the drill after it.
   */
  clearWreckage(): void;
  /** The sparring bot of the final exam. */
  bot: Ship | null;
  /** A bot at a point; an unarmed one only flees. Skill as in Bot (0..1). */
  spawnBot(position: THREE.Vector3, armed: boolean, skill: number): void;
  removeBot(): void;
  /** A laser shot from a point through a target point, for show: it costs no hull, a hit only sparks and shakes the link. Returns whether it hit. */
  fireAt(from: THREE.Vector3, through: THREE.Vector3): boolean;
  /** A mission of the campaign: its pay is cut by this many coins, as the attempt stands now (see campaign/campaign, complete). */
  fine(coins: number): void;
  /** Raises a danger of the drill's among the flight computer's alarms this frame (see game/alarms): leaving a job's zone. */
  alarm(report: AlarmRaise): void;
  /** The claims of a field dressed with the Rockborn's mining, in the order they were filed (see world/mining, Mining.claims); none elsewhere. */
  claims(): Claim[];
  /** The clone climbs out of the cockpit and stands in a scene in person (see campaign/scenes), or, with null, climbs back in. */
  stage(name: SceneName | null): void;
  /** What the clone feels in a scene in person reaches the Host over the link: a jolt of it, the picture flickering. */
  feel(): void;
  /** The Gullet's plate (see campaign/missions, the Gullet): shown while the clone stands in Kesh's bar, its offers and the way out on it, or put away. */
  gulletPlate(open: boolean): void;
  /** The Host has left the Gullet by its plate (Leave, Esc) since the plate was last shown. */
  readonly gulletLeft: boolean;
  /** The film the stage plays (see view/film) has run to its end, or none runs. */
  readonly filmOver: boolean;
  /** The talk of a scene in person whose guest wants an answer (see campaign/talks): begun, or put away with null; and whether it is over, its last word said. */
  talk(who: VisitId | null): void;
  readonly talkOver: boolean;
  /** The Host has been to the Gullet before (see Campaign.gullet); `visitGullet` keeps that it has. */
  readonly gulletRegular: boolean;
  visitGullet(): void;
  /** Yelka's evening call to her son's ship is on the radio again: the Host changed its battery (Good Night, Ma, see campaign/talks). */
  readonly eveningCall: boolean;
  /** A coil throws the pilot on along a direction (either way, as it flies), as a race's gate does. */
  boost(through: THREE.Vector3): void;
  /** Hands the pilot's clone DRILL_TORPEDOES torpedoes (see game/torpedoes), or a nova core. */
  arm(item: 'torpedo' | 'nova'): void;
  /** A torpedo from a ship (the drone), homing on the pilot. */
  torpedoAt(from: Ship): void;
  /** Torpedoes in flight, where the first of them is, and how many the pilot has shot down so far. */
  readonly torpedoes: number;
  readonly incoming: THREE.Vector3 | null;
  readonly torpedoesDown: number;
  /** Rocks the pilot broke so far. */
  readonly rocksBroken: number;
  /** Hands the pilot's clone `count` of the Rockborn's mining charges (see game/charges), none set: the mining jobs alone carry them. */
  mining(count: number): void;
  /** A mining charge's gel goes off at `at`, in a borehole of the drill's: the blast of a charge set on a rock, hurting and shoving a hull too close. */
  blast(at: THREE.Vector3): void;
  /** The mining charges the clone still carries. */
  readonly chargesLeft: number;
  /** The pilot's beams that struck what stands on a rock (a rig, a buoy) so far. */
  readonly rigBeams: number;
  /** Raiders at a target (see campaign/drillhost, DrillActors.jumpers): claim-jumpers at the rig of the rock `rock` (its middle `rig`), or with no rock at a hull of the drill's; `count` bots of `skill` (or each its own of `skill`, those past its end its last) named from `names`, holding `hold` off it, firing at it while no ship comes near; with `guard`, guarding it instead, fighting every ship they see; with `hooks`, their shots at a convoy of ice tugs are harpoons (see Markers.hook). */
  spawnJumpers(rock: string | null, rig: THREE.Vector3, count: number, skill: Skill | readonly Skill[], names?: readonly string[], hold?: number, guard?: boolean, hooks?: boolean): void;
  /** Moves the raiders' target (a hull of the drill's that flies) to `to`. */
  moveJumpers(to: THREE.Vector3): void;
  removeJumpers(): void;
  /** The raiders shot down so far, and their hits on their target. */
  readonly jumpersDown: number;
  readonly rigWear: number;
  /** A wingman on the Host's side (`name` of `skill`, at `at`): fights every ship not on it, gets no clone after its death (the Sweep's Spare). */
  wingman(name: string, skill: Skill, at: THREE.Vector3): void;
  removeWingman(): void;
  /** Spare's skills: the Host's own habits in the campaign's fights up to Io (see campaign/campaign, spareSkills). */
  readonly spare: Skills;
  /** A reclamation drone once snatched a body of the Host's in its boots (see campaign/remains, snatchDue): Spare wears them. */
  readonly bootsTaken: boolean;
  /** A flock of ships held at `positions` this frame, flying at `velocity`, named from `names` (the Parade's other new Hosts' clones); none for an empty list; `burning`, their drives lit, so the sensors find them from afar (see detectable in ship/ship). */
  flock(positions: readonly THREE.Vector3[], names: readonly string[], velocity: THREE.Vector3, burning?: boolean): void;
  /** The raider named first (a bounty's target) carries a bot's gear of the Games, the hook and the nanobots (see hangar, BOT_GEAR), and hooks and shoves as their bots do (Hollow Jack). */
  armLeader(): void;
  /** The announcer says `line` on the broadcast (Radio 2584's voice). */
  announce(line: string): void;
  /** The running time trial was flown within its gold time (see Drill.gold): the job's gold is won once the mission is done. */
  goldTime(): void;
  /** A piece of a comet's shower strikes a hull at `at`, flying along `direction` (the own unless `ship` names another, a drill's Scout One): as hard as a piece of the Games' shower (see CometPlay.strike). */
  pelt(at: THREE.Vector3, direction: THREE.Vector3, ship?: Ship): void;
  /** The raiders spawned last fight each other too, every ship for itself (the Pit Fight). */
  brawl(): void;
  /** The raiders spawned last are actors: their shots fly wide and hurt nothing, and their tubes are empty (the Plume Yacht's staged bandits). */
  blanks(): void;
  /** The raiders and rivals spawned last fly what the Rockborn's claim crews have (the Saw Brothers, the kids of the Peak Run): a mining cutter as the Host's (see campaign/campaign, CUTTER_REACH) and no torpedoes. */
  cutterGear(): void;
  /** New raiders at the same target (as spawnJumpers with no rock) shoot the ones there down and take their place (the Plume Yacht's real raiders and its actors). */
  ambush(count: number, skill: number, names: readonly string[], hold: number): void;
  /** Each raider's kills so far, in the order they were named. */
  readonly jumperKills: readonly number[];
  /** The hull left to the raider named first (of 100; 0 without raiders). */
  readonly leaderHull: number;
  /** The raiders and rivals spawned last never finish a clone: a hull or a drive they wore down only scorches (The Quiet Man, the kids of the Peak Run; see game/laser, SPARED_HULL). */
  spareClones(): void;
  /** The raiders stop fighting and fly off to `to`; a ship that comes near them they still fight. */
  standDown(to: THREE.Vector3): void;
  /** Whether a raider alive is within `reach` of `point`. */
  jumperNear(point: THREE.Vector3, reach: number): boolean;
  /** The Host made a choice the story remembers (see Campaign.choices). */
  choose(choice: Choice): void;
  /** Whether the Host made that choice in an earlier job. */
  chose(choice: Choice): boolean;
  /** Whether the raider named first (a bounty's target, see spawnJumpers) is shot down. */
  readonly leaderDown: boolean;
  /** A race against `count` rivals of `skill` (or each of its own `skills`) named from `names` through openings of `radius` at `rings` (facing `normals`), `laps` laps, from beside `start` (see campaign/drillhost, DrillActors.racers). */
  spawnRacers(rings: THREE.Vector3[], normals: THREE.Vector3[], radius: number, laps: number, count: number, skill: number, start: THREE.Vector3, names?: readonly string[], skills?: readonly number[]): void;
  removeRacers(): void;
  /** The rivals that have flown every lap. */
  readonly racersFinished: number;
  /** Where the pilot last broke a rock, and which piece it was (its pieces' ids are its own and a dot more, see world/fracture). */
  readonly brokenAt: THREE.Vector3;
  readonly brokenId: string;
  /** How far that rock reached from its center (units): all its pieces lie within it. */
  readonly brokenReach: number;
  /** How many of the pilot's torpedoes have hit a ship so far. */
  readonly torpedoesHit: number;
  /** A torpedo in flight still homes on the pilot. */
  readonly tracked: boolean;
  /** How many dodges the pilot has fired so far. */
  readonly dodges: number;
  /** A probe carrying an item at a point; returns where it drifts. */
  spawnProbe(position: THREE.Vector3, kind: ItemKind): THREE.Vector3;
  /** A number of a countdown, or (`start`) the start word, in big neon. */
  countdown(text: string, start: boolean): void;
  /** The drive lit on BURN!: a perfect start's shove; lit too early: the drive stalls. */
  perfectStart(): void;
  stall(): void;
  /** The flight computer is still talking. */
  speaking: boolean;
  /** The flight computer says lines, one after the other, after whatever it is saying; false when it could not speak yet (voice still loading, audio not yet allowed). */
  say(lines: string[]): boolean;
  /** The flight computer says a line now, cutting off anything but a drill's own line; false when it stayed silent. */
  urge(line: string): boolean;
  /** The flight computer crashes: the link's picture breaks up, its voice cuts off mid-word, and it boots again. */
  crash(): void;
  /** One of Nicole's aids goes dark for the rest of the mission (the Ministry's firmware taking them in the Parade, see campaign/campaign Module); null lights them all again. */
  dim(module: Module | null): void;
  /** The number Spare's clone was printed with (the Host's clone lost in Io's flux tube, see campaign/campaign cloneNumber); 0 before Io. */
  readonly spareNumber: number;
  /** A part just fitted was used in its shakedown in time (see campaign/missions, shakedown): a few ratings for the job. */
  shakedown(): void;
  /** A new print of the clone goes on the campaign's debt: this many coins more owed. */
  owe(coins: number): void;
  /** The self-destruct's button is held (B, the D-pad left, SELF-DESTRUCT on touch), whatever the hull carries. */
  readonly selfDestructing: boolean;
  /** The link to the clone cut for `seconds`: the picture white with LINK LOST on it, the voice gone, no rot of a death. */
  linkLost(seconds: number, wordless?: boolean): void;
  /** Static on the link this frame, `strength` from 0 (none) to 1: the picture breaking up as on a hit, the stronger the more (the flux tube at Io). */
  linkStatic(strength: number): void;
  /** What the clone suffers streams into the Host for `seconds`: the link's picture breaking up, the drone of it. */
  agony(seconds: number): void;
}

/** What the flight school's panel shows: the course and the step, the line, the keys (as markup, see controlLabels), and whether they are shown large (see Drill.bigKeys). */
export interface SchoolStatus {
  step: string;
  text: string;
  keys: string[];
  big?: boolean;
  /** The line is the Host's own thought (see Drill.own): alone in the middle of the picture. */
  thought?: boolean;
  /** The drill is a film (see Drill.film): its words stand under the picture. */
  film?: boolean;
}

/** The running state of one attempt at a drill. */
export interface Attempt {
  /** Repetition of the drill, from 0. */
  rep: number;
  /** The instruction has been said and the drill's props are out: from now on the attempt counts. */
  live: boolean;
  seconds: number;
  /** Seconds a condition has held without interruption (see holdFor). */
  held: number;
  /** The pilot's nose when the attempt began, for drills that forbid turning. */
  forward: THREE.Vector3;
  /** Points of the drill: markers, the ring course, the debris, a rock. */
  points: THREE.Vector3[];
  /** Facing of each ring of the course. */
  normals: THREE.Vector3[];
  /** Index of the next ring of the course. */
  next: number;
  /** The ideal line through the rings of the course (see layRings) or the markers of the curve drill, from where the pilot started. */
  track: RacingLine | null;
  /** Signed distance of the pilot to the plane of the next ring, the frame before (NaN: no frame yet for this ring). */
  side: number;
  /** The impact warning has come up in this attempt. */
  warned: boolean;
  /** The pilot used the S brake in this attempt; a brake still held from the drill before only counts once let go. */
  usedBrake: boolean;
  brakeLetGo: boolean;
  /** Distance the attempt started from its target (units). */
  reach: number;
  /** The side the pilot last pushed to with the thrusters (-1 left, 1 right, 0 not yet), and how often it changed. */
  jinkSide: number;
  jinks: number;
  /** When a drill's gunner fired last (attempt seconds). */
  lastShot: number;
  /** The start drill: the drive is lit and since when (attempt seconds), the number of the countdown shown, and a drive lit too early. */
  lit: boolean;
  litAt: number;
  count: number;
  early: boolean;
  /** When the drill was done in this attempt (attempt seconds; NaN: not yet), see SURVIVE. */
  doneAt: number;
  /** The angle flown about the black hole in a stable orbit so far (rad), see the orbit drill. */
  swept: number;
  /** Nicole has called the moment to act in this attempt (the hook drill's: let go now). */
  told: boolean;
  /** The attempt's course is of pipes (see Markers.pipe), not of rings: their walls are what is solid. */
  pipes: boolean;
  /** The attempt's course is of beacon buoys, a pair a mark, not of rings: nothing solid stands in its openings. */
  buoys: boolean;
  /** The attempt's course is a loop flown lap after lap (a mission's race): `next` counts on through every lap, and every ring stays standing. */
  loop: boolean;
  /** A place the drill keeps for the attempt: where the rock a mining job cuts stood. */
  site: THREE.Vector3;
  /** The pilot's beams on rigs as the attempt began (see SchoolContext.rigBeams). */
  rigBeams: number;
  /** The music the drill turned to in this attempt (see Drill.turn); undefined while it has not. */
  turned: Mood | null | undefined;
  /** When a drill's clock started in this attempt (attempt seconds; NaN: not yet), a sprint's at its first coil. */
  clockFrom: number;
  /** The share of a hazard the clone has taken in this attempt (a dose of radiation), 0 to 1. */
  taken: number;
  /** What of the drill's progress an attempt begun after the clone's death kept from the attempt before (see Drill.keep); empty otherwise. */
  kept: number[];
  /** The drill may count: false for an attempt begun after the clone's death until its condition has been false once (see FlightSchool.update). */
  armed: boolean;
}

/** A line said in flight while a drill counts (see Drill.asides): the first moment the voice is free and `when` holds (at once, without it). */
export interface Aside {
  line: string;
  when?(ctx: SchoolContext, attempt: Attempt): boolean;
}

export interface Drill {
  /** Said and shown when the drill begins. */
  line: string;
  /** Said once the drill is mastered: praise and the physics behind it. */
  praise?: string;
  /** What the pilot uses in this drill; the panel shows the keys of the Host's device. */
  keys: Command[];
  reps?: number;
  /** Said instead of `line` from the second repetition on. */
  repLine?: string;
  enter?(ctx: SchoolContext, attempt: Attempt, markers: Markers): void;
  done(ctx: SchoolContext, attempt: Attempt, markers: Markers): boolean;
  /** A line when the attempt failed; the attempt then starts over. */
  fail?(ctx: SchoolContext, attempt: Attempt): string | null;
  leave?(ctx: SchoolContext): void;
  /** A point the HUD marks for the pilot. */
  waypoint?(ctx: SchoolContext, attempt: Attempt): THREE.Vector3 | null;
  /** What the waypoint is, written under it. */
  mark?(ctx: SchoolContext, attempt: Attempt): string;
  /** With the autopilot, the ship keeps moving along the nose at least this fast without the drive's key (units/s, see Helm.cruising): a drill that wants the Host to turn and slide only. */
  cruise?: number;
  /** The drill's keys shown large on its panel while this holds (Live Target's slide, the moment it is needed). */
  bigKeys?(ctx: SchoolContext, attempt: Attempt): boolean;
  /** The mark is something the pilot has to act on now (too fast, too high over the pad): shown in orange. */
  warn?(ctx: SchoolContext, attempt: Attempt): boolean;
  /** The autopilot as every attempt of the drill begins: on, off, or (undefined) as the Host left it. */
  autopilot?: boolean;
  /** The autopilot setting the drill leaves behind, so a flight school resumed later starts with it. */
  autopilotAfter?: boolean;
  /** The scene in person the drill leaves the clone in (null: back in the cockpit), so a mission resumed after it starts in it. */
  sceneAfter?: SceneName | null;
  /** The drill is a film (see view/film): it can be skipped as long as it runs. */
  film?: boolean;
  /** The scene in person the drill itself plays in, so a mission begun at it opens there, never in the cockpit first. */
  scene?: SceneName;
  /** While true, the autopilot leaves the drift across the nose alone: the drill's drift is the point. */
  keepsDrift?(ctx: SchoolContext, attempt: Attempt): boolean;
  /** A time trial's gold time (s, from its first coil to its last): flown within it, the job's gold is won (see SchoolContext.goldTime). */
  gold?: number;
  /** The drill's ship (the drone, see SchoolContext.spawnDrone) is there to be towed: the hook bites it (it passes over a target drone otherwise). */
  towsDrone?: boolean;
  /** The drill does not apply to the Host's device: it is passed over without a word. */
  skip?(ctx: SchoolContext): boolean;
  /** No printer for the next clone (the Ninth's Orbit): the clone's death goes black for a few seconds, no clone's link booting, before the attempt starts over. */
  lastClone?: boolean;
  /** The arena the drill is flown in; without one, the school's home (the default arena). */
  arena?: ArenaId;
  /** The line is only shown, never said (a screen's message: the flight computer crashing). */
  silent?: boolean;
  /** The line is the Host's own and never spoken: said back to somebody, or thought. */
  own?: 'says' | 'thinks';
  /** A drill of words alone (see saying): passed over on a job flown again. */
  talk?: boolean;
  /**
   * The drill counts while its line is said: the Host flies while it is spoken (a job's brief, a
   * place's words over the approach), never with the hull held until the voice is done.
   */
  flying?: boolean;
  /** Said before the line as the drill begins, in flight with it (see flying): why the job is flown, in the words of whoever gives it (Rask, Hedda, Pim). */
  lead?: string;
  /**
   * Lines said while the drill counts, each once a run of the course or mission (see Aside): what
   * the story tells besides the job, in flight, never with the hull held; those not said by the
   * drill's end (and whose `when` holds then) are said while the next drill is flown.
   */
  asides?: readonly Aside[];
  /** The drill is over only once its words are said, its lead, line and asides (an approach whose words the job's brief follows). */
  talks?: boolean;
  /** The campaign's music while the drill runs (see Mood), null for silence; without it, the mission's. */
  music?: Mood | null;
  /** The music turning mid-drill (bandits arriving): the mood it turns to once this returns one, kept for the rest of the attempt. */
  turn?(ctx: SchoolContext, attempt: Attempt): Mood | null | undefined;
  /**
   * The clone dies in this drill: the mission goes back to the drill `to` (the first of a group
   * that only makes sense in one go: Cold Boot's approach, brake and dock), says its line again,
   * and Nicole says `line` first.
   */
  rewind?: { to: Drill; line?: string };
  /**
   * What of its progress the drill keeps when the clone dies in it (the beacons lit, the claims
   * logged, the barge's way): handed to the next attempt as Attempt.kept, which its `enter` takes
   * up; only the clock starts again.
   */
  keep?(ctx: SchoolContext, attempt: Attempt): number[];
}




/**
 * The keys a drill's panel shows: its own, and in a mission of the campaign (`campaign`) the
 * autopilot's beside a drill that switches it off (how to have it back, see Drill.autopilot), and
 * beside a fight's trigger whatever else of `carried` the hull has fitted (see carriedKeys).
 */
export function drillKeys(drill: Pick<Drill, 'keys' | 'autopilot'>, campaign: boolean, carried: readonly Command[]): Command[] {
  if (!campaign) return drill.keys;
  const keys = [...drill.keys];
  if (drill.autopilot === false && !keys.includes('autopilot')) keys.push('autopilot');
  if (keys.includes('fire')) for (const command of carried) if (!keys.includes(command)) keys.push(command);
  return keys;
}

/** What a ship has to fight with besides its laser, by its keys: torpedoes and decoys while it holds some, the hook and the overdrive once fitted. */
export function carriedKeys(ship: Pick<Ship, 'torpedoes' | 'decoys' | 'perks'>, keys: Command[] = []): Command[] {
  keys.length = 0;
  if (ship.torpedoes > 0) keys.push('torpedo');
  if (ship.decoys > 0) keys.push('decoy');
  if (ship.perks.hook) keys.push('hook');
  if (ship.perks.overdrive) keys.push('overdrive');
  return keys;
}

/** 50 m/s and 5 m/s in world units (1 unit = 5 cm). */
const FAST = 1000;
const STOPPED = 100;
/** The brake drill counts once the brake has taken the drift (60 m/s) down below this share of FAST (30 m/s) and is ended. */
const BRAKED_TO = 0.6;
/** Ring radius of the course: a race's gate (120 m), so the rings fly as a race does. */
export const RING_RADIUS = GATE_RADIUS;
/** Radius of the zone the stop drill wants the ship to rest in: 200 m, shown as a sphere around the marker. */
const STOP_RADIUS = 4000;
/** A marker of the turn drill counts as reached within this of it: 40 m, a ship's length past the diamond. */
const REACHED = 800;
/** At rest in the stop drill means slower than this: 10 m/s. */
const STOP_SPEED = 200;
/** Radius of the debris of the dodge drill: 15 m. */
const DEBRIS_RADIUS = 300;
/** The debris is an icosahedron as large as DEBRIS_RADIUS: its faces lie this share of it out from its center, as far as it meets rock. */
export const DEBRIS_FILL = 0.8;
/** The debris that burst on rock (see Markers.update), by its live position: it threatens nobody any more. */
const burst = new WeakSet<THREE.Vector3>();
/** Whether a chunk of debris (its live position, see Markers.debris) burst on rock. */
export const burstOnRock = (position: THREE.Vector3) => burst.has(position);
/** Speed of the debris: 60 m/s. */
const DEBRIS_SPEED = 1200;
/** Turning more than this (rad, about 45°) breaks a drill that forbids turning; a mouse pointer slightly off-center does not get there. */
const NO_TURN = 0.8;
/** The jinking drill's gunner fires every GUNNER_INTERVAL seconds at where the ship was GUNNER_LAG seconds ago (a smoothing time constant). */
const GUNNER_INTERVAL = 0.7;
const GUNNER_LAG = 0.35;
/** Changes of side the jinking drill wants: left, right, left, right, left. */
const JINKS = 4;
/** A drill done that asks for keys counts only once the clone has lived through it this long after (s): dying right after is no success. A drill of words alone counts at once. */
const SURVIVE = 1.5;
/** A drill waits this long for the voice to say its lines (s), then goes on without. */
const UNSAID_PATIENCE = 10;
/** How long a film's line stands on the panel at least, whether a voice says it or not (s). */
const FILM_LINE = 2.2;
/**
 * The rings of the ring drill, in the pilot's frame (units): a gentle slalom, the rings about
 * 830 m apart, close to a race's gates (about 1.1 km), so there is room to turn at race speed.
 */
export const RING_COURSE: readonly [number, number, number][] = [
  [0, 0, -8000],
  [3500, 1500, -24000],
  [1000, 4000, -40000],
  [-2500, 2000, -52000],
];
/** The rings of the coil drill: three in a long, almost straight line 1.1 km apart, so the speed a coil gives leaves time to line up for the next. */
export const COIL_COURSE: readonly [number, number, number][] = [
  [0, 0, -8000],
  [1000, 500, -30000],
  [-800, 1000, -52000],
];
/**
 * The markers of the curve drill, in the pilot's frame (units): 400 m straight ahead, a quarter
 * turn to the right on an arc of 1.3 km radius, and 600 m straight on after it, where centered
 * steering is all it takes.
 */
export const CURVE_COURSE: readonly [number, number, number][] = [
  [0, 0, -8000],
  [7615, 0, -26385],
  [26000, 0, -34000],
  [38000, 0, -34000],
];
/** The curve drill starts drifting at this speed (units/s, 100 m/s): the autopilot flies it, and its arc takes the thrusters alone (0.8 g). */
export const CURVE_SPEED = 2000;
/** A marker of the curve drill counts within this distance (units, 100 m), shown as a sphere around it. */
export const CURVE_ZONE = 2000;
/**
 * The rings of the brake drill: the first 1.5 km ahead, then a bend of about 270 m radius to the
 * second, 240 m to the right, and on to the third. At the speed limit the autopilot turns no
 * tighter than about 325 m (see turnRadius), so the racing line glows orange before the bend; at
 * about 230 m/s it takes the bend, after a short brake.
 */
export const BRAKE_COURSE: readonly [number, number, number][] = [
  [0, 0, -30000],
  [4750, 0, -34250],
  [10000, 0, -39000],
];
/**
 * The rings of the full-speed drill: five, about 570 m apart, weaving 125 m to the right and 100 m
 * to the left and rising by 70 m, 2.7 km ahead: the line bends no tighter than about 1.2 km, which
 * a ship takes at the speed limit and beyond (a coil's 290 m/s), so it never glows orange.
 */
export const LINE_COURSE: readonly [number, number, number][] = [
  [0, 0, -10000],
  [2000, 700, -21000],
  [2500, 1400, -32000],
  [500, 700, -43000],
  [-2000, 0, -54000],
];
/**
 * The full-speed drill wants its course flown at LINE_PACE on average (units/s, 200 m/s) along
 * its racing line, with LINE_SPARE seconds more for the burn up to speed (the pilot starts facing the first
 * ring): only a drive held all the way gets there.
 */
export const LINE_PACE = 4000;
export const LINE_SPARE = 4;
/** A pilot this far from the next ring (units, 2.5 km) has lost the course and starts again. */
const COURSE_LOST = 50000;
/** A coil fires for a pilot through this share of its ring's radius, as a race's gates do (see race.ts). */
export const CORE_SHARE = 1 / 3;
/** The start drill counts down to BURN! at this second of the attempt; the drive has to light at most START_EARLY before it and START_LATE after it, as in a race. */
const START_GO = 3;
const START_EARLY = 0.3;
const START_LATE = 0.2;
/** The hook drill wants the pilot to fly off faster than this when it lets go (units/s, 65 m/s): 1.3 times the drift it started with, a few seconds of reeling. */
export const HOOK_FLING = 1300;
/** The hook drill starts this far off the rock's farthest reach (units, 500 m): cable enough to gain speed on any rock. */
export const HOOK_STANDOFF = 10000;
/** The overdrive drill wants the ship past this speed from rest (units/s, 140 m/s): the overdrive's shove, nearly all of it. */
const OVERDRIVE_FAST = 2800;
/** The nova drill's drone sits this far ahead (units, 1.2 km), beyond the blast's 800 m. */
export const NOVA_DRONE = 24000;
/** The overdrive drill turns the pilot to open space this deep (units, 1.5 km): ten seconds at its shove's speed. */
const OVERDRIVE_ROOM = 30000;
/** The ship hooked in the hook drill of the arsenal counts as reeled in this close (units, 300 m). */
const HOOKED_CLOSE = 6000;
/** The runner of that drill has got away this far off (units, 1.5 km, half again the hook's reach): once more. */
const HOOK_ESCAPED = HOOK_RANGE * 1.5;
/** The debris of the dodge kick drill: 150 m/s from 600 m off, four seconds, too fast to slide out of its way in time. */
const KICK_DEBRIS_SPEED = 3000;
const KICK_DEBRIS_START = 12000;
/**
 * The shove drill: the pilot and the drone drift side by side at SHOVE_DRIFT (units/s, 20 m/s)
 * at a rock SHOVE_AHEAD (units, 200 m) ahead, the drone SHOVE_ABREAST (45 m, a few meters
 * between the hulls) off the pilot's left, its way passing SHOVE_CLEAR (20 m) off the rock. A
 * kick (60 m/s) throws it at the stone. The drone starts with SHOVE_DRONE_HULL, a wreck
 * already: the stone finishes it, a knockout.
 */
const SHOVE_DRIFT = 400;
const SHOVE_AHEAD = 4000;
const SHOVE_ABREAST = 900;
const SHOVE_CLEAR = 400;
const SHOVE_DRONE_HULL = 15;
/**
 * The cover drills put the pilot this far off the surface of a rock (units, 150 m), the gunner
 * this far off to its right (1.2 km), and the torpedo's drone farther (2 km): a torpedo is quick,
 * and from there it arrives in about 6 s, time for the dash into cover.
 */
export const COVER_STANDOFF = 3000;
const COVER_GUNNER = 24000;
export const COVER_DRONE = 40000;
/**
 * The turn and shoot drill: the pilot drifts at TURN_SHOOT_SPEED (units/s, 150 m/s) towards a
 * buoy TURN_SHOOT_COURSE ahead (units, 2 km), a drone drifting along TURN_SHOOT_TAIL behind
 * (1 km), far enough that the plates of a drone shot down, flying on along the pilot's line, take
 * longer to come than turning back to the buoy takes. The brake's burn takes that speed in about
 * 1.2 s once the nose points back, the time to shoot before it stops and turns back by itself;
 * braking, the pilot slows and the drone comes on, some eight seconds until it passes. The nose
 * counts as back on the buoy within TURN_SHOOT_BACK (rad, 10°).
 */
export const TURN_SHOOT_SPEED = 3000;
export const TURN_SHOOT_COURSE = 40000;
export const TURN_SHOOT_TAIL = 20000;
const TURN_SHOOT_BACK = 0.17;
/** Seconds out of the gunner's sight the cover drill wants. */
const COVER_HOLD = 3;
/**
 * The slide shot drill: the pilot drifts at SLIDE_SPEED (units/s, 100 m/s) along its nose past
 * an armed bot of SLIDE_SKILL that starts at SLIDE_BOT in the pilot's frame (250 m to the right,
 * 600 m ahead); SLIDE_HITS hits with the nose more than SLIDE_ANGLE (rad, 60°) off the flight, in
 * free drift and faster than SLIDE_MOVING (units/s, 20 m/s), and the autopilot on again.
 */
export const SLIDE_SPEED = 2000;
export const SLIDE_BOT: [number, number, number] = [5000, 0, -12000];
const SLIDE_SKILL = 0.15;
export const SLIDE_HITS = 3;
export const SLIDE_ANGLE = Math.PI / 3;
const SLIDE_MOVING = 400;
/** Skill of the tactician's sparring bots (see Bot): the one on the tail, the one for bursts, the hunter of the cover drill, and the exam's, as good as the middling bot of the field. */
const TAIL_SKILL = 0.15;
const BURST_SKILL = 0.15;
const HUNTER_SKILL = 0.5;
const EXAM_SKILL = 0.5;
/**
 * The orbit drill, at the Event Horizon: the pilot starts ORBIT_START from the hole's center
 * (units, 1.2 km straight above it, out of the plane its rocks circle in, inside their ring),
 * its nose along ORBIT_NOSE, across the line to the hole, drifting that way at ORBIT_DRIFT
 * (units/s, 100 m/s; a circular orbit there flies 181 m/s, ORBIT READY comes from about 157
 * m/s), and has to fly ORBIT_SWEEP (rad, half a turn) about the hole in a stable orbit.
 */
export const ORBIT_START = new THREE.Vector3(0, 24000, 0);
export const ORBIT_NOSE = new THREE.Vector3(1, 0, 0);
export const ORBIT_DRIFT = 2000;
export const ORBIT_SWEEP = Math.PI;
/**
 * The rescue drill, at the Event Horizon: the drive shot down to RESCUE_DRIVE of its thrust, the
 * pilot at rest straight above the hole at RESCUE_START of the distance where that drive outpulls
 * it (about 1 km), its nose away: the drive's full push no longer gets out, the overdrive's kick
 * still does, for about ten seconds of falling (see wellEscape).
 */
export const RESCUE_DRIVE = 0.3;
export const RESCUE_START = 0.99;
/** Where a drive at RESCUE_DRIVE outpulls a well (units). */
export const rescueFree = (well: Well | null) => (well ? well.radius * Math.sqrt(well.surfaceGravity / (MAIN_THRUST * RESCUE_DRIVE)) : 0);
const ORIGIN = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);


const scratch = new THREE.Vector3();
const toTarget = new THREE.Vector3();

/** A point given in the pilot's frame (-Z ahead, +X right, +Y up), in world space. */
export function ahead(ctx: SchoolContext, x: number, y: number, z: number) {
  return ctx.me.flight.toWorld(new THREE.Vector3(x, y, z));
}

/** A world point in the pilot's frame. */
function local(ctx: SchoolContext, point: THREE.Vector3, target = scratch) {
  return ctx.me.flight.toLocal(point, target);
}

/** Angle between the pilot's nose and a point (rad). */
export function aimError(ctx: SchoolContext, point: THREE.Vector3) {
  return ctx.me.flight.noseAngleTo(toTarget.copy(point).sub(ctx.me.flight.position));
}

/** Moves a point out of any asteroid, so markers never sit inside rock. */
export function clear(ctx: SchoolContext, point: THREE.Vector3, radius: number) {
  return clearOfRock(ctx.field, point, radius);
}

/**
 * Moves a point (a sphere of `radius` around it) out of the rock of `field`: away from each rock
 * it touches, straight out beyond the rock's farthest reach (upwards from a rock's very center),
 * up to 12 times for rocks side by side.
 */
export function clearOfRock(field: AsteroidField, point: THREE.Vector3, radius: number) {
  for (let i = 0; i < 12; i++) {
    const rock = field.overlap(point, radius);
    if (!rock) break;
    scratch.subVectors(point, rock.object.position);
    if (scratch.lengthSq() < 1) scratch.set(0, 1, 0);
    point.copy(rock.object.position).addScaledVector(scratch.normalize(), rock.radius + radius + 1);
  }
  return point;
}

/** Counts seconds the condition has held without interruption. */
export function holdFor(ctx: SchoolContext, attempt: Attempt, condition: boolean, seconds: number) {
  attempt.held = condition ? attempt.held + ctx.dt : 0;
  return attempt.held >= seconds;
}

export function stop(ctx: SchoolContext) {
  ctx.me.flight.velocity.set(0, 0, 0);
  ctx.me.flight.angularVelocity.set(0, 0, 0);
}

/** Sets the pilot drifting along a direction, or along the nose. */
function drift(ctx: SchoolContext, speed: number, direction?: THREE.Vector3) {
  const flight = ctx.me.flight;
  flight.velocity.copy(direction ?? flight.forward()).normalize().multiplyScalar(speed);
  flight.angularVelocity.set(0, 0, 0);
}

/** The pilot has lost a ring course: too far from its next ring (see COURSE_LOST). */
const lost = (ctx: SchoolContext, attempt: Attempt) => ctx.me.flight.position.distanceTo(attempt.points[Math.min(attempt.next, attempt.points.length - 1)]) > COURSE_LOST;
const turned = (ctx: SchoolContext, attempt: Attempt) => ctx.me.flight.noseAngleTo(attempt.forward) > NO_TURN;
const speed = (ctx: SchoolContext) => ctx.me.flight.velocity.length();

/** A point in the shadow of a rock (its center and farthest reach), 75 m off its far side from the sun. */
function shadowOf(center: THREE.Vector3, radius: number): THREE.Vector3 {
  return scratch.copy(center).addScaledVector(SUN_DIRECTION, -(radius + 1500));
}

function nearestAsteroid(ctx: SchoolContext): Asteroid | null {
  let best: Asteroid | null = null;
  let bestDistance = Infinity;
  for (const asteroid of ctx.field.asteroids.values()) {
    const distance = asteroid.object.position.distanceTo(ctx.me.flight.position);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = asteroid;
    }
  }
  return best;
}

/**
 * The spot `standoff` units off the surface of a rock, between it and the field's center, into
 * `start`, and the way from the center out to the rock into `outward`; false when the spot is
 * not open space for `room` units or another rock lies between it and the rock.
 */
export function facingRock(field: AsteroidField, rock: Asteroid, standoff: number, room: number, start: THREE.Vector3, outward: THREE.Vector3): boolean {
  // a world's ground is a piece of the field too, and no rock to face
  if (rock.ground) return false;
  outward.copy(rock.object.position).normalize();
  start.copy(rock.object.position).addScaledVector(outward, -(rock.radius + standoff));
  return !field.overlap(start, room) && field.raycast(start, outward, Infinity)?.asteroid === rock;
}

/**
 * Puts the pilot `standoff` units off the surface of a rock, between it and the field's
 * center, facing it: the nearest rock whose spot lies in open space and whose way there no
 * other rock blocks, and that `accept` takes (given the rock, the spot and the pilot's turn there).
 * Returns the rock and the way from the center out to it; null for none.
 */
function faceRock(ctx: SchoolContext, standoff: number, accept?: (rock: Asteroid, start: THREE.Vector3, orientation: THREE.Quaternion) => boolean): { rock: Asteroid; outward: THREE.Vector3 } | null {
  const flight = ctx.me.flight;
  const rocks = [...ctx.field.asteroids.values()].sort((p, q) => p.object.position.distanceTo(flight.position) - q.object.position.distanceTo(flight.position));
  const start = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const orientation = new THREE.Quaternion();
  for (const rock of rocks) {
    if (!facingRock(ctx.field, rock, standoff, ctx.me.radius * 4, start, outward)) continue;
    orientation.setFromRotationMatrix(new THREE.Matrix4().lookAt(start, rock.object.position, new THREE.Vector3(0, 1, 0)));
    if (accept && !accept(rock, start, orientation)) continue;
    flight.position.copy(start);
    flight.orientation.copy(orientation);
    return { rock, outward };
  }
  return null;
}

/** Turns the pilot to the first of a few ways (ahead, then about the up axis in steps of 45°) with no rock within `room`. */
export function faceOpenSpace(ctx: SchoolContext, room: number) {
  const flight = ctx.me.flight;
  const up = flight.up(new THREE.Vector3());
  const turn = setFromAxisAngle(new THREE.Quaternion(), up, Math.PI / 4);
  for (let i = 0; i < 8; i++) {
    if (!ctx.field.raycast(flight.position, flight.forward(toTarget), room)) return;
    flight.orientation.premultiply(turn);
  }
}

const TURN_MARKERS: [number, number, number][] = [
  [0.55, 0.1, -1],
  [-0.5, 0.45, -1],
  [0.8, -0.35, 0.3],
];

/**
 * A drill that only says its line: a course's opening or closing words. It goes live once its line
 * is said and ends the moment the voice is silent (the speaker's breath between lines is the only
 * pause), at the latest after 30 s.
 */
export const saying = (line: string): Drill => ({
  line,
  keys: [],
  talk: true,
  done: (ctx, a) => !ctx.speaking || a.seconds > 30,
});

/** The Host's own lines by their English text, for the transcript to say whose they are. */
export const OWN_LINES = new Set<string>();
/** How long the Host's own words stand to be read (s): a moment to find them, and so much a word. */
const READ_FROM = 1.4;
const READ_WORD = 0.2;
/** The Host's own words between those of the others: said back, or thought, the music silent for the thought. Text alone, as everything the Host says is. */
export const own = (how: 'says' | 'thinks', line: string): Drill => (OWN_LINES.add(line), {
  line,
  keys: [],
  talk: true,
  silent: true,
  own: how,
  ...(how === 'thinks' && { music: null }),
  done: (_, a) => a.seconds > READ_FROM + READ_WORD * line.split(' ').length,
});

/**
 * Whether the pilot crossed the plane of the attempt's next ring this frame, either way: how far
 * from its center, or null. Inside the ring it counts as passed; beside it (RING_RADIUS or more)
 * the ring is missed.
 */
export function passRing(ctx: SchoolContext, a: Attempt): number | null {
  const normal = a.normals[a.next];
  const offset = toTarget.copy(ctx.me.flight.position).sub(a.points[a.next]);
  const side = offset.dot(normal);
  const crossed = Number.isFinite(a.side) && a.side < 0 !== side < 0;
  a.side = side;
  if (!crossed) return null;
  const off = offset.addScaledVector(normal, -side).length();
  if (off >= RING_RADIUS) return off;
  a.next++;
  a.side = NaN;
  return off;
}

/**
 * A drill through a course of rings (see layRings) that wants every ring flown through: a ring
 * missed starts the attempt over with `missLine`, a pilot lost with "Again". With `drift` (units/s, 0 at rest)
 * the pilot starts turned to the first ring, drifting at it; with `coils` each ring's core throws it on.
 */
function ringDrill(line: string, praise: string, keys: Command[], course: readonly [number, number, number][], missLine: string, drift: number | null = null, coils = false): Drill {
  return {
    line,
    praise,
    keys,
    autopilot: false,
    enter(ctx, a, markers) {
      layRings(ctx, a, markers, course);
      if (drift !== null) headFor(ctx, a.points[0], drift);
    },
    done(ctx, a, markers) {
      const off = passRing(ctx, a);
      if (off === null) return false;
      if (off >= RING_RADIUS) {
        a.warned = true;
        return false;
      }
      markers.highlight(a.next);
      if (coils && off < RING_RADIUS * CORE_SHARE) ctx.boost(a.normals[a.next - 1]);
      return a.next >= a.points.length;
    },
    fail: (ctx, a) => (a.warned ? missLine : lost(ctx, a) ? SCHOOL.again : null),
    waypoint: (_, a) => a.points[a.next] ?? null,
    mark: (_, a) => t('Ring {n}/{total}', { n: a.next + 1, total: a.points.length }),
  };
}

/** The markers of the curve drill not passed yet, each with its sphere; passed ones are gone. */
function curveMarkers(a: Attempt, markers: Markers) {
  markers.clear();
  for (const point of a.points.slice(a.next)) {
    markers.buoy(point);
    markers.zone(point, CURVE_ZONE);
  }
}

/** Seconds the full-speed drill gives its course: its racing line at LINE_PACE, and LINE_SPARE. */
const lineTime = (a: Attempt) => (a.track ? a.track.length / LINE_PACE : 0) + LINE_SPARE;

/** Turns the pilot to a point and sets it drifting there at `speed`. */
function headFor(ctx: SchoolContext, point: THREE.Vector3, speed: number) {
  const flight = ctx.me.flight;
  flight.orientation.setFromRotationMatrix(new THREE.Matrix4().lookAt(flight.position, point, flight.up(new THREE.Vector3())));
  drift(ctx, speed);
}

/**
 * Where the rings of a course (in the pilot's frame) lie for a pilot at `position` turned by
 * `orientation`: ahead of it, or, where they would reach out beyond COURSE_ROOM of the arena's
 * edge, towards the arena's center instead, and the pilot turns to the first ring. With the rock
 * of a `field`, a course whose way would run through rock (within COURSE_CLEAR of it) tilts up or
 * down by COURSE_TILTS, the first way clear of rock (or the one least in it): out of a sheet of
 * ice, say.
 */
export function ringCourse(position: THREE.Vector3, orientation: THREE.Quaternion, course: readonly (readonly [number, number, number])[], field?: AsteroidField): THREE.Vector3[] {
  const frame = orientation.clone();
  const place = ([x, y, z]: readonly [number, number, number]) => new THREE.Vector3(x, y, z).applyQuaternion(frame).add(position);
  if (position.lengthSq() > 1 && course.some((point) => place(point).length() > ARENA_LIMIT * COURSE_ROOM)) {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(orientation);
    frame.setFromRotationMatrix(new THREE.Matrix4().lookAt(position, new THREE.Vector3(), up));
  }
  if (!field) return course.map(place);
  const straight = frame.clone();
  let best: THREE.Vector3[] = [];
  let least = Infinity;
  // a tilted course starts COURSE_RUN farther on where the arena has room for it, so the pilot
  // has room to climb or dive into it
  for (const [tilt, run] of COURSE_TILTS.flatMap((tilt) => (tilt ? [[tilt, COURSE_RUN], [tilt, 0]] : [[0, 0]]))) {
    frame.copy(straight).multiply(setFromAxisAngle(tilted, sideways, tilt));
    const points = course.map(([x, y, z]) => place([x, y, z - run]));
    if (points.some((point) => point.length() > ARENA_LIMIT * COURSE_ROOM)) continue;
    // the way from the pilot through the rings, looked at every COURSE_CLEAR
    let blocked = 0;
    let from = position;
    for (const point of points) {
      const steps = Math.ceil(from.distanceTo(point) / COURSE_CLEAR);
      for (let i = 1; i <= steps; i++) if (field.overlap(scratch.lerpVectors(from, point, i / steps), COURSE_CLEAR)) blocked++;
      from = point;
    }
    if (blocked < least) {
      least = blocked;
      best = points;
    }
    if (blocked === 0) break;
  }
  // no way clear of rock: the course straight ahead, not as the last tilt left the frame
  frame.copy(straight);
  return best.length ? best : course.map(place);
}
/** A course's way keeps this clear of rock (units, 180 m, the room a ring keeps, see layRings), or it tilts (rad: straight, then 15°, 30° and 45° up and down). */
const COURSE_CLEAR = RING_RADIUS * 1.5;
/** A tilted course starts this much farther from the pilot (units, 800 m). */
const COURSE_RUN = 16000;
const COURSE_TILTS = [0, 0.26, -0.26, 0.52, -0.52, 0.79, -0.79];
const sideways = new THREE.Vector3(1, 0, 0);
const tilted = new THREE.Quaternion();

/** Lays out a course of rings for the pilot (see ringCourse), each facing the way from the one before. */
function layRings(ctx: SchoolContext, a: Attempt, markers: Markers, course: readonly [number, number, number][]) {
  stop(ctx);
  a.points = ringCourse(ctx.me.flight.position, ctx.me.flight.orientation, course, ctx.field).map((point) => clear(ctx, point, RING_RADIUS * 1.5));
  a.normals = a.points.map((point, i) => point.clone().sub(i === 0 ? ctx.me.flight.position : a.points[i - 1]).normalize());
  a.points.forEach((point, i) => markers.ring(point, a.normals[i]));
  a.track = new RacingLine(a.points, false, ctx.me.flight.position);
  markers.highlight(0);
}

export const DRILL = {
  briefing: saying(SCHOOL.briefing),
  turn: {
    line: SCHOOL.turn,
    praise: SCHOOL_PRAISE.turn,
    // the drive's keys show beside the stick's, since the line says turning alone moves nothing
    keys: ['turn', 'drive'],
    reps: TURN_MARKERS.length,
    autopilot: false,
    enter(ctx, a, markers) {
      stop(ctx);
      const [x, y, z] = TURN_MARKERS[a.rep];
      a.points = [markers.buoy(ahead(ctx, x, y, z).sub(ctx.me.flight.position).setLength(3000).add(ctx.me.flight.position))];
    },
    // a pilot who burns to the marker has had it in the crosshair on the way
    done: (ctx, a) => holdFor(ctx, a, aimError(ctx, a.points[0]) < 0.05, 0.4) || ctx.me.flight.position.distanceTo(a.points[0]) < REACHED,
    waypoint: (_, a) => a.points[0],
    mark: () => t('Target'),
  },
  fineAim: {
    line: SCHOOL.fineAim,
    praise: SCHOOL_PRAISE.fineAim,
    keys: ['fine', 'turn'],
    autopilot: false,
    enter(ctx, a, markers) {
      stop(ctx);
      a.points = [markers.buoy(ahead(ctx, 0.12, -0.07, -1).sub(ctx.me.flight.position).setLength(8000).add(ctx.me.flight.position), 0.5)];
    },
    // touch sticks have no fine aim: there the marker only has to sit in the crosshair; a pilot
    // who burns to the marker has had it in the crosshair on the way, as in the turn drill
    done: (ctx, a) => holdFor(ctx, a, aimError(ctx, a.points[0]) < (ctx.device === 'touch' ? 0.04 : 0.015), 0.8) || ctx.me.flight.position.distanceTo(a.points[0]) < REACHED,
    waypoint: (_, a) => a.points[0],
    mark: () => t('Target'),
  },
  cockpit: {
    line: SCHOOL.cockpit,
    praise: SCHOOL_PRAISE.cockpit,
    keys: ['camera'],
    autopilot: false,
    // touch screens have no camera switch: there the drill is not given at all
    skip: (ctx) => ctx.device === 'touch',
    // in, then out again
    done(ctx, a) {
      if (ctx.cockpit) a.next = 1;
      return a.next === 1 && !ctx.cockpit;
    },
  },
  drive: {
    line: SCHOOL.drive,
    praise: SCHOOL_PRAISE.drive,
    keys: ['drive'],
    autopilot: false,
    enter: (ctx) => stop(ctx),
    done: (ctx) => speed(ctx) >= FAST,
  },
  brake: {
    line: SCHOOL.brake,
    praise: SCHOOL_PRAISE.brake,
    keys: ['brake'],
    autopilot: false,
    enter(ctx) {
      if (speed(ctx) < FAST * 0.8) drift(ctx, FAST * 1.2, speed(ctx) > 10 ? ctx.me.flight.velocity : undefined);
    },
    // the brake pressed once, then ended again (pressed a second time, or at rest) slower than
    // BRAKED_TO of the drill's drift: the flight computer turns the ship back then
    done(ctx, a) {
      if (ctx.braking) a.warned = true;
      return !!a.warned && !ctx.braking && speed(ctx) < FAST * BRAKED_TO;
    },
  },
  // the autopilot: the nose through an arc of markers, and the flight comes after it; once
  // steering stops, the ship flies straight on to the last
  curve: {
    line: SCHOOL.curve,
    praise: SCHOOL_PRAISE.curve,
    keys: ['turn', 'drive'],
    autopilot: false,
    enter(ctx, a, markers) {
      stop(ctx);
      a.points = ringCourse(ctx.me.flight.position, ctx.me.flight.orientation, CURVE_COURSE, ctx.field).map((point) => clear(ctx, point, CURVE_ZONE / 2));
      curveMarkers(a, markers);
      a.track = new RacingLine(a.points, false, ctx.me.flight.position);
      headFor(ctx, a.points[0], CURVE_SPEED);
    },
    done(ctx, a, markers) {
      if (ctx.me.flight.position.distanceTo(a.points[a.next]) >= CURVE_ZONE) return false;
      a.next++;
      curveMarkers(a, markers);
      return a.next >= a.points.length;
    },
    fail: (ctx, a) => (lost(ctx, a) ? SCHOOL.again : null),
    waypoint: (_, a) => a.points[a.next] ?? null,
    mark: (_, a) => t('Marker {n}/{total}', { n: a.next + 1, total: a.points.length }),
  },
  // the X where the flight crosses the next ring's plane: steered into the ring, azure, it is a pass
  rings: ringDrill(SCHOOL.rings, SCHOOL_PRAISE.rings, ['turn', 'drive', 'brake'], RING_COURSE, SCHOOL.missed),
  // at the speed limit into a bend tighter than the autopilot turns there: the racing line glows
  // orange before it, and only a brake in time makes the ring; the brake as a switch (pressed,
  // pressed again to turn back onto the line), so a flip and burn by hand does not count
  brakeZone: (() => {
    const rings = ringDrill(SCHOOL.brakeZone, SCHOOL_PRAISE.brakeZone, ['brake', 'turn', 'drive'], BRAKE_COURSE, SCHOOL.tooFast, MAX_SPEED);
    return {
      ...rings,
      done(ctx, a, markers) {
        a.brakeLetGo ||= !ctx.braking;
        a.usedBrake ||= ctx.braking && a.brakeLetGo;
        return rings.done(ctx, a, markers) && a.usedBrake;
      },
      fail: (ctx, a) => (a.next >= a.points.length && !a.usedBrake ? SCHOOL.brakeZoneSwitch : rings.fail!(ctx, a)),
    } satisfies Drill;
  })(),
  // the racing line at full speed: the drive held all the way, the autopilot bends it through the turns
  fullSpeed: {
    ...ringDrill(SCHOOL.fullSpeed, SCHOOL_PRAISE.fullSpeed, ['drive', 'turn'], LINE_COURSE, SCHOOL.missed, 0, true),
    fail: (ctx, a) => (a.warned ? SCHOOL.missed : a.seconds > lineTime(a) ? SCHOOL.tooSlow : lost(ctx, a) ? SCHOOL.again : null),
    mark: (_, a) => t('Ring {n}/{total} · {seconds} s left', { n: a.next + 1, total: a.points.length, seconds: Math.max(0, Math.ceil(lineTime(a) - a.seconds)) }),
  },
  // the rings of a race are coils: only their core throws a ship on
  coil: {
    line: SCHOOL.coil,
    praise: SCHOOL_PRAISE.coil,
    keys: ['drive', 'turn', 'fine'],
    autopilot: false,
    enter: (ctx, a, markers) => layRings(ctx, a, markers, COIL_COURSE),
    done(ctx, a, markers) {
      const off = passRing(ctx, a);
      if (off === null) return false;
      markers.highlight(a.next);
      if (off < RING_RADIUS * CORE_SHARE) ctx.boost(a.normals[a.next - 1]);
      else a.warned = true;
      return a.next >= a.points.length && !a.warned;
    },
    fail: (ctx, a) => (a.warned ? SCHOOL.coilMiss : lost(ctx, a) ? SCHOOL.again : null),
    waypoint: (_, a) => a.points[a.next] ?? null,
    mark: (_, a) => t('Core {n}/{total}', { n: a.next + 1, total: a.points.length }),
  },
  // the race's start: the clamps hold the ship until BURN!, and the drive must light on it
  start: {
    line: SCHOOL.start,
    praise: SCHOOL_PRAISE.start,
    keys: ['drive'],
    autopilot: false,
    enter: (ctx) => stop(ctx),
    done(ctx, a) {
      const lit = ctx.controls.thrust > 0;
      if (lit && !a.lit) a.litAt = a.seconds;
      a.lit = lit;
      const count = Math.max(0, Math.ceil(START_GO - a.seconds));
      if (count !== a.count) {
        ctx.countdown(count > 0 ? String(count) : t('BURN!'), count === 0);
        a.count = count;
      }
      if (count > 0) {
        stop(ctx);
        return false;
      }
      if (!lit) return false;
      // a drive first lit after the window is too late (the failure says so), however soon it burns now
      if (a.litAt > START_GO + START_LATE) return false;
      if (a.litAt >= START_GO - START_EARLY) {
        ctx.perfectStart();
        return true;
      }
      if (!a.early) ctx.stall();
      a.early = true;
      return false;
    },
    fail: (_, a) => (a.early ? SCHOOL.tooEarly : a.seconds > START_GO + START_LATE ? SCHOOL.tooLate : null),
  },
  // the hook: bite a rock while drifting past it, swing around it, and fly off when let go
  hook: {
    line: SCHOOL.hook,
    praise: SCHOOL_PRAISE.hook,
    keys: ['hook', 'turn', 'drive'],
    autopilot: false,
    // the drift past the rock is what the cable swings: the autopilot leaves it alone until the hook bites
    keepsDrift: (_, a) => !a.warned,
    enter(ctx, a) {
      stop(ctx);
      const facing = faceRock(ctx, HOOK_STANDOFF);
      if (!facing) return;
      // drifting past the rock sideways, so the cable swings the ship around it
      drift(ctx, 1000, new THREE.Vector3(1, 0, 0).applyQuaternion(ctx.me.flight.orientation));
      a.points = [facing.rock.object.position];
    },
    done(ctx, a) {
      if (!a.points.length) return true;
      if (ctx.hooked) a.warned = true;
      // swinging fast enough on the cable: Nicole calls the second press, once
      if (ctx.hooked && !a.told && speed(ctx) > HOOK_FLING) a.told = ctx.say([SCHOOL.hookLetGo]);
      return a.warned && !ctx.hooked && speed(ctx) > HOOK_FLING;
    },
    fail(ctx, a) {
      if (a.warned && !ctx.hooked && speed(ctx) <= HOOK_FLING) return SCHOOL.hookSlow;
      return a.points.length && ctx.me.flight.position.distanceTo(a.points[0]) > 40000 ? SCHOOL.again : null;
    },
    waypoint: (_, a) => a.points[0] ?? null,
    // each step of the toggle on the mark: press to fire, swing, press again to let go
    mark: (ctx) =>
      !ctx.hooked
        ? t('Hook it: press the hook')
        : speed(ctx) > HOOK_FLING
          ? t('Let go: press the hook again')
          : t('Swing: {speed} of {goal} m/s', { speed: Math.round(speed(ctx) * METERS_PER_UNIT), goal: Math.round(HOOK_FLING * METERS_PER_UNIT) }),
  },
  shoot: atDrone(SCHOOL.shoot, SCHOOL_PRAISE.shoot, 6000),
  shootMoving: {
    line: SCHOOL.shootMoving,
    praise: SCHOOL_PRAISE.shootMoving,
    keys: ['fire', 'turn', 'fine'],
    autopilot: false,
    enter(ctx) {
      stop(ctx);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ctx.me.flight.orientation);
      ctx.spawnDrone(ahead(ctx, -2500, 0, -7000), right.multiplyScalar(450));
    },
    done: (ctx) => !!ctx.drone && !ctx.drone.alive,
    fail: (ctx) => (ctx.drone && ctx.drone.flight.position.distanceTo(ctx.me.flight.position) > 20000 ? SCHOOL.again : null),
    waypoint: (ctx) => (ctx.drone?.alive ? ctx.drone.flight.position : null),
    mark: () => t('Drone'),
  },
  overheat: {
    line: SCHOOL.overheat,
    praise: SCHOOL_PRAISE.overheat,
    keys: ['fire'],
    autopilot: false,
    // a laser still hot from the last drill would pass this one before the first shot
    enter(ctx) {
      stop(ctx);
      ctx.me.heat = 0;
      ctx.me.overheated = false;
    },
    done: (ctx) => ctx.me.overheated,
  },
  shadow: {
    line: SCHOOL.shadow,
    praise: SCHOOL_PRAISE.shadow,
    keys: ['turn', 'drive', 'brake'],
    autopilot: false,
    // the shadow of the rock nearest as the drill begins: the marker stays behind that one
    enter(ctx, a) {
      const rock = nearestAsteroid(ctx);
      if (!rock) return;
      a.points = [rock.object.position];
      a.reach = rock.radius;
    },
    done: (ctx, a) => holdFor(ctx, a, ctx.me.inShadow, 1),
    waypoint: (_, a) => (a.points.length ? shadowOf(a.points[0], a.reach) : null),
    mark: () => t('Shadow'),
  },
  impact: {
    line: SCHOOL.impact,
    praise: SCHOOL_PRAISE.impact,
    keys: ['brake', 'turn', 'slide'],
    autopilot: false,
    enter(ctx, a) {
      // between a rock and the field's center, heading for the rock at 100 m/s
      const facing = faceRock(ctx, 14000);
      if (!facing) return;
      drift(ctx, 2000, facing.outward);
      a.points = [facing.rock.object.position];
      a.reach = ctx.me.flight.position.distanceTo(facing.rock.object.position);
    },
    // at rest, or past the rock and flying away from it: braking or steering away before the
    // warning even comes up is good flying too
    done(ctx, a) {
      if (!a.points.length) return true;
      const away = toTarget.copy(a.points[0]).sub(ctx.me.flight.position).dot(ctx.me.flight.velocity) < 0;
      return holdFor(ctx, a, !ctx.impactAhead && (speed(ctx) < STOPPED || away), 1);
    },
  },
  drift: {
    line: SCHOOL.drift,
    praise: SCHOOL_PRAISE.drift,
    keys: [],
    autopilot: false,
    // a fresh clone (after a crash) starts at rest: it gets the drift it would have had
    enter(ctx) {
      if (speed(ctx) < FAST / 2) drift(ctx, FAST);
    },
    done: (ctx, a) => holdFor(ctx, a, ctx.controls.thrust === 0 && speed(ctx) > FAST / 2, 2.5),
  },
  lookBack: {
    line: SCHOOL.lookBack,
    praise: SCHOOL_PRAISE.lookBack,
    keys: ['turn'],
    autopilot: false,
    enter(ctx) {
      if (speed(ctx) < FAST * 0.8) drift(ctx, FAST);
    },
    done: (ctx, a) => holdFor(ctx, a, ctx.me.flight.noseAngleTo(ctx.me.flight.velocity) > 2.4, 1),
    // without drift there is no course to look away from
    fail: (ctx) => (speed(ctx) < FAST * 0.3 ? SCHOOL.again : null),
  },
  flipBurn: {
    line: SCHOOL.flipBurn,
    praise: SCHOOL_PRAISE.flipBurn,
    repLine: SCHOOL.flipBurnAgain,
    keys: ['flip', 'drive'],
    reps: 2,
    autopilot: false,
    enter: (ctx, a) => drift(ctx, a.rep === 0 ? 1500 : 2400),
    // counts once the burn has taken out the drift along the course; a burn by hand never
    // hits the flight direction exactly, so some sideways drift is allowed to remain
    // the brake pressed in this very frame has already taken the speed down, and does not count
    done: (ctx, a) => ctx.me.flight.velocity.dot(a.forward) < STOPPED && !a.usedBrake && !(ctx.braking && a.brakeLetGo),
    // the S brake does not count: the attempt starts over the moment it is pressed
    fail(ctx, a) {
      a.brakeLetGo ||= !ctx.braking;
      a.usedBrake ||= ctx.braking && a.brakeLetGo;
      return a.usedBrake ? SCHOOL.byHand : null;
    },
  },
  stopAt: {
    line: SCHOOL.stopAt,
    praise: SCHOOL_PRAISE.stopAt,
    repLine: SCHOOL.stopAtFar,
    keys: ['turn', 'drive', 'brake'],
    reps: 2,
    autopilot: false,
    enter(ctx, a, markers) {
      stop(ctx);
      a.points = [markers.buoy(clear(ctx, a.rep === 0 ? ahead(ctx, 0, 0, -10000) : ahead(ctx, 3000, 1500, -18000), STOP_RADIUS))];
      markers.zone(a.points[0], STOP_RADIUS);
    },
    done: (ctx, a) => holdFor(ctx, a, ctx.me.flight.position.distanceTo(a.points[0]) < STOP_RADIUS && speed(ctx) < STOP_SPEED, 0.3),
    fail: (ctx, a) => (ctx.me.flight.position.distanceTo(a.points[0]) > 30000 ? SCHOOL.again : null),
    waypoint: (_, a) => a.points[0],
    mark: () => t('Stop here'),
  },
  slide: {
    line: SCHOOL.slide,
    praise: SCHOOL_PRAISE.slide,
    keys: ['slide'],
    // a gunner on the pilot's tail fires where the ship was a moment ago: jinking left and
    // right with the thrusters is what makes the shots go past; turning and drift do not matter
    enter(ctx, a) {
      stop(ctx);
      a.points = [ctx.me.flight.position.clone()];
    },
    done(ctx, a) {
      const push = ctx.controls.strafeX;
      const side = push > 0.5 ? 1 : push < -0.5 ? -1 : 0;
      if (side && side !== a.jinkSide) {
        if (a.jinkSide) a.jinks++;
        a.jinkSide = side;
      }
      a.points[0].lerp(ctx.me.flight.position, 1 - exp(-ctx.dt / GUNNER_LAG));
      if (a.seconds - a.lastShot > GUNNER_INTERVAL) {
        a.lastShot = a.seconds;
        ctx.fireAt(ahead(ctx, (Math.random() - 0.5) * 3000, 800, 12000), a.points[0]);
      }
      return a.jinks >= JINKS;
    },
  },
  dodge: debris(SCHOOL.dodge, SCHOOL_PRAISE.dodge, 9000, DEBRIS_SPEED, false),
  // the autopilot, an aid for when the head is needed elsewhere: on, a look at what it does, off again
  autopilot: {
    line: SCHOOL.autopilot,
    praise: SCHOOL_PRAISE.autopilot,
    keys: ['autopilot'],
    autopilot: false,
    done(ctx, a) {
      if (ctx.autopilot) a.next = 1;
      return a.next === 1 && !ctx.autopilot;
    },
    autopilotAfter: false,
  },
  chase: sparring(SCHOOL.chase, SCHOOL_PRAISE.chase, ['turn', 'drive', 'brake', 'fire'], false, 0.1),
  evade: sparring(SCHOOL.evade, SCHOOL_PRAISE.evade, ['turn', 'drive', 'slide', 'fire'], true, 0.05),
  duel: sparring(SCHOOL.duel, SCHOOL_PRAISE.duel, ['turn', 'drive', 'brake', 'slide', 'fire'], true, 0.2),
  // the arsenal: what a clone carries besides its laser, and what it finds out there
  torpedo: {
    line: SCHOOL.torpedo,
    praise: SCHOOL_PRAISE.torpedo,
    keys: ['turn', 'torpedo'],
    autopilot: false,
    enter(ctx, a) {
      stop(ctx);
      ctx.arm('torpedo');
      ctx.spawnDrone(clear(ctx, ahead(ctx, 3000, 1500, -24000), 2000), new THREE.Vector3());
      a.count = ctx.torpedoesHit;
    },
    // a torpedo's hit, not the laser's
    done: (ctx, a) => ctx.torpedoesHit > a.count,
    // both launched without a lock, or both gone past
    fail: (ctx) => (ctx.me.torpedoes === 0 && ctx.torpedoes === 0 ? SCHOOL.again : null),
    waypoint: (ctx) => (ctx.drone?.alive ? ctx.drone.flight.position : null),
    mark: () => t('Lock on'),
  },
  torpedoDown: {
    line: SCHOOL.torpedoDown,
    praise: SCHOOL_PRAISE.torpedoDown,
    keys: ['turn', 'fine', 'fire'],
    autopilot: false,
    enter(ctx, a) {
      stop(ctx);
      incoming(ctx, a, clear(ctx, ahead(ctx, 0, 0, -30000), 2000));
    },
    done: (ctx, a) => launched(ctx, a) && ctx.torpedoesDown > a.count,
    // a hit, or a torpedo gone without one (past, burnt out, broken on rock)
    fail: (ctx, a) => (ctx.me.hull < a.reach ? SCHOOL.torpedoHit : a.lit && ctx.torpedoes === 0 && ctx.torpedoesDown === a.count ? SCHOOL.torpedoPast : null),
    waypoint: (ctx) => ctx.incoming,
    mark: () => t('Torpedo'),
  },
  overdrive: {
    line: SCHOOL.overdrive,
    praise: SCHOOL_PRAISE.overdrive,
    keys: ['overdrive'],
    autopilot: false,
    // the overdrive ready, however recently it was fired, and room ahead to fly off with it
    enter(ctx) {
      stop(ctx);
      ctx.readyOverdrive();
      faceOpenSpace(ctx, OVERDRIVE_ROOM);
    },
    done: (ctx) => speed(ctx) > OVERDRIVE_FAST,
  },
  probe: {
    line: SCHOOL.probe,
    praise: SCHOOL_PRAISE.probe,
    keys: ['turn', 'drive', 'brake'],
    autopilot: false,
    enter(ctx, a) {
      stop(ctx);
      a.count = ctx.me.torpedoes;
      a.points = [ctx.spawnProbe(clear(ctx, ahead(ctx, 0, 0, -8000), 1000), 'torpedoes')];
    },
    done: (ctx, a) => ctx.me.torpedoes > a.count,
    fail: (ctx, a) => (ctx.me.flight.position.distanceTo(a.points[0]) > 30000 ? SCHOOL.again : null),
    waypoint: (_, a) => a.points[0] ?? null,
    mark: () => t('Probe'),
  },
  hookShip: {
    line: SCHOOL.hookShip,
    praise: SCHOOL_PRAISE.hookShip,
    keys: ['turn', 'drive', 'hook'],
    autopilot: false,
    enter(ctx) {
      stop(ctx);
      ctx.spawnBot(clear(ctx, ahead(ctx, 0, 0, -12000), 2000), false, 0.2);
    },
    done: (ctx) => !!ctx.bot && ctx.hookedShip === ctx.bot && ctx.bot.flight.position.distanceTo(ctx.me.flight.position) < HOOKED_CLOSE,
    // the runner got away beyond the hook's reach, or crashed: once more
    fail: (ctx) => (ctx.bot && (!ctx.bot.alive || (ctx.hookedShip !== ctx.bot && ctx.bot.flight.position.distanceTo(ctx.me.flight.position) > HOOK_ESCAPED)) ? SCHOOL.again : null),
    leave: (ctx) => ctx.removeBot(),
    waypoint: (ctx) => (ctx.bot?.alive ? ctx.bot.flight.position : null),
    mark: () => t('Hook it'),
  },
  // the drone beyond the blast's reach (800 m), so the pilot has to fly close first
  nova: atDrone(SCHOOL.nova, SCHOOL_PRAISE.nova, NOVA_DRONE, true),
  // the tactician: how to win a dogfight, and how not to lose one
  // past fast debris with a dodge: sliding alone does not get there in time
  kick: debris(SCHOOL.kick, SCHOOL_PRAISE.kick, KICK_DEBRIS_START, KICK_DEBRIS_SPEED, true),
  // turn, shoot, and back on course in one move: the brake flips the nose onto a drone on the
  // tail, the laser takes it down, and the brake pressed again turns the ship back to the buoy
  turnShoot: {
    line: SCHOOL.turnShoot,
    praise: SCHOOL_PRAISE.turnShoot,
    keys: ['brake', 'fire', 'turn'],
    autopilot: false,
    enter(ctx, a, markers) {
      stop(ctx);
      ctx.me.heat = 0;
      ctx.me.overheated = false;
      faceOpenSpace(ctx, TURN_SHOOT_COURSE + TURN_SHOOT_TAIL);
      ctx.me.flight.forward(a.forward);
      a.points = [markers.buoy(clear(ctx, ahead(ctx, 0, 0, -TURN_SHOOT_COURSE), 2000))];
      drift(ctx, TURN_SHOOT_SPEED);
      ctx.spawnDrone(clear(ctx, ahead(ctx, 0, 0, TURN_SHOOT_TAIL), 2000), ctx.me.flight.velocity);
    },
    // the drone down with the brake used, the brake ended and the nose back on the buoy
    done(ctx, a) {
      a.brakeLetGo ||= !ctx.braking;
      a.usedBrake ||= ctx.braking && a.brakeLetGo;
      const down = !!ctx.drone && !ctx.drone.alive;
      return holdFor(ctx, a, down && a.usedBrake && !ctx.braking && aimError(ctx, a.points[0]) < TURN_SHOOT_BACK, 0.5);
    },
    fail(ctx, a) {
      const drone = ctx.drone;
      if (drone && !drone.alive && !a.usedBrake) return SCHOOL.turnShootSwitch;
      // the drone past the pilot along the course (the nose turned onto it is no matter), or the
      // buoy left far behind: once more
      if (drone?.alive && toTarget.subVectors(drone.flight.position, ctx.me.flight.position).dot(a.forward) > 0) return SCHOOL.again;
      return ctx.me.flight.position.distanceTo(a.points[0]) > TURN_SHOOT_COURSE * 2 ? SCHOOL.again : null;
    },
    waypoint: (ctx, a) => (ctx.drone?.alive ? ctx.drone.flight.position : (a.points[0] ?? null)),
    mark: (ctx) => (ctx.drone?.alive ? t('Drone') : t('Course')),
  },
  // the kick as a weapon: a drone beside the pilot, past a rock, shoved into the stone
  shove: {
    line: SCHOOL.shove,
    praise: SCHOOL_PRAISE.shove,
    keys: ['dodge'],
    enter(ctx, a) {
      stop(ctx);
      const facing = faceRock(ctx, SHOVE_AHEAD);
      if (!facing) return;
      const rock = facing.rock;
      const flight = ctx.me.flight;
      // the pilot off the rock's right, the drone abreast between them, its way just clear of the stone
      const left = new THREE.Vector3(-1, 0, 0).applyQuaternion(flight.orientation);
      flight.position.addScaledVector(left, -(rock.radius + ctx.me.radius + SHOVE_CLEAR + SHOVE_ABREAST));
      drift(ctx, SHOVE_DRIFT);
      // the rock, and the way the two drift past it, whichever way the nose turns meanwhile
      a.points = [rock.object.position, flight.forward()];
      a.reach = rock.radius;
      ctx.spawnDrone(flight.position.clone().addScaledVector(left, SHOVE_ABREAST), flight.velocity);
      if (ctx.drone) ctx.drone.hull = SHOVE_DRONE_HULL;
    },
    done(ctx, a) {
      const drone = ctx.drone;
      if (!a.points.length) return true;
      return !!drone && drone.shovedBy === ctx.me && (!drone.alive || !!ctx.field.overlap(drone.flight.position, drone.radius * 1.1));
    },
    // the rock left behind along the drift, and the drone with it
    fail: (ctx, a) => (a.points.length && toTarget.subVectors(ctx.me.flight.position, a.points[0]).dot(a.points[1]) > a.reach + SHOVE_ABREAST * 2 ? SCHOOL.again : null),
    waypoint: (ctx) => (ctx.drone?.alive ? ctx.drone.flight.position : null),
    mark: () => t('Shove it'),
  },
  // a bot sits on the pilot's tail and fires: the armored nose has to come round to it
  onTail: sparring(SCHOOL.onTail, SCHOOL_PRAISE.onTail, ['turn', 'slide', 'fire'], true, TAIL_SKILL, 6000),
  // the bot that fights back gone, its drive hit at least once on the way; gone with its drive
  // whole, the attempt starts over with why; an overheated laser only locks, which is lesson enough
  bursts: {
    ...sparring(SCHOOL.bursts, SCHOOL_PRAISE.bursts, ['turn', 'drive', 'fire'], true, BURST_SKILL),
    done: (ctx) => !!ctx.bot && !ctx.bot.alive && ctx.bot.drive < 1,
    fail: (ctx) => (ctx.bot && !ctx.bot.alive && ctx.bot.drive >= 1 ? SCHOOL.burstsNoDrive : null),
  },
  // free drift in a dogfight: sliding past a bot, the nose turned onto it, firing sideways or back
  slideShot: {
    line: SCHOOL.slideShot,
    praise: SCHOOL_PRAISE.slideShot,
    keys: ['turn', 'fire'],
    autopilot: false,
    enter(ctx, a) {
      stop(ctx);
      ctx.me.heat = 0;
      ctx.me.overheated = false;
      ctx.spawnBot(clear(ctx, ahead(ctx, ...SLIDE_BOT), 2000), true, SLIDE_SKILL);
      drift(ctx, SLIDE_SPEED);
      a.count = 0;
      a.reach = ctx.bot?.hull ?? 0;
    },
    done(ctx, a) {
      const bot = ctx.bot;
      if (!bot) return true;
      // a hit is the bot's hull going down; it counts with the nose well off the flight, in free drift
      const flight = ctx.me.flight;
      const sideways = !ctx.autopilot && speed(ctx) > SLIDE_MOVING && flight.noseAngleTo(flight.velocity) > SLIDE_ANGLE;
      if (bot.hull < a.reach && sideways) a.count++;
      a.reach = bot.hull;
      return a.count >= SLIDE_HITS;
    },
    fail(ctx, a) {
      if (ctx.bot && !ctx.bot.alive && a.count < SLIDE_HITS) return SCHOOL.slideShotStraight;
      return ctx.bot && ctx.bot.flight.position.distanceTo(ctx.me.flight.position) > COURSE_LOST ? SCHOOL.again : null;
    },
    leave: (ctx) => ctx.removeBot(),
    waypoint: (ctx) => (ctx.bot?.alive ? ctx.bot.flight.position : null),
    mark: () => t('Bot'),
  },
  // a better bot hunts the pilot: a rock between them hides the pilot from its sensors
  cover: {
    line: SCHOOL.cover,
    praise: SCHOOL_PRAISE.cover,
    keys: ['turn', 'drive', 'brake', 'slide'],
    autopilot: false,
    enter(ctx, a) {
      const behind = takeCover(ctx, a);
      if (behind) ctx.spawnBot(behind, true, HUNTER_SKILL);
    },
    done: (ctx, a) => !a.points.length || holdFor(ctx, a, !!ctx.bot && !ctx.field.lineOfSight(ctx.bot.flight.position, ctx.me.flight.position), COVER_HOLD),
    leave: (ctx) => ctx.removeBot(),
    waypoint: (_, a) => a.points[1] ?? null,
    mark: () => t('Cover'),
  },
  // a torpedo homes on the pilot: a rock between them breaks its lock for good
  torpedoCover: {
    line: SCHOOL.torpedoCover,
    praise: SCHOOL_PRAISE.torpedoCover,
    keys: ['turn', 'drive', 'brake', 'slide'],
    autopilot: false,
    enter(ctx, a) {
      const behind = takeCover(ctx, a, COVER_DRONE);
      if (behind) incoming(ctx, a, behind);
    },
    // its lock lost, or the torpedo broken on the rock; one on the hull or shot down is no cover
    done: (ctx, a) => !a.points.length || (launched(ctx, a) && ctx.me.hull >= a.reach && ctx.torpedoesDown === a.count && (ctx.torpedoes === 0 || !ctx.tracked)),
    fail(ctx, a) {
      if (ctx.me.hull < a.reach) return SCHOOL.torpedoCoverHit;
      return ctx.torpedoesDown > a.count ? SCHOOL.hideInstead : null;
    },
    waypoint: (_, a) => a.points[1] ?? null,
    mark: () => t('Cover'),
  },
  // an orbit about the black hole: the readout says when the path is one, free drift flies it
  orbit: {
    line: SCHOOL.orbit,
    praise: SCHOOL_PRAISE.orbit,
    keys: ['drive', 'turn'],
    arena: 'hole',
    autopilot: false,
    enter(ctx, a) {
      const flight = ctx.me.flight;
      const center = ctx.field.well?.position ?? ORIGIN;
      flight.position.copy(center).add(ORBIT_START);
      flight.orientation.setFromRotationMatrix(new THREE.Matrix4().lookAt(flight.position, scratch.copy(flight.position).add(ORBIT_NOSE), UP));
      drift(ctx, ORBIT_DRIFT);
      a.points = [flight.position.clone()];
      a.swept = 0;
    },
    // half a turn about the hole in a stable orbit; whatever breaks the orbit starts the count again
    done(ctx, a) {
      const center = ctx.field.well?.position ?? ORIGIN;
      const now = scratch.subVectors(ctx.me.flight.position, center);
      const before = toTarget.subVectors(a.points[0], center);
      a.swept = ctx.orbit === 'stable' ? a.swept + angleTo(before, now) : 0;
      a.points[0].copy(ctx.me.flight.position);
      return a.swept >= ORBIT_SWEEP;
    },
    fail: (ctx) => (ctx.me.flight.position.length() > ARENA_LIMIT ? SCHOOL.again : null),
    leave: (ctx) => ctx.setAutopilot(true),
  },
  // the overdrive's one real use in a well: a drive shot down to RESCUE_DRIVE, burning flat out
  // away from the black hole and still falling in, where the drive's whole push no longer gets
  // out and the overdrive's kick still does; Nicole calls it (see game/warnings, Warnings.wellAlarm)
  rescue: {
    line: SCHOOL.rescue,
    praise: SCHOOL_PRAISE.rescue,
    keys: ['drive', 'overdrive'],
    arena: 'hole',
    autopilot: false,
    enter(ctx, a) {
      const flight = ctx.me.flight;
      const well = ctx.field.well;
      const center = well?.position ?? ORIGIN;
      const free = rescueFree(well);
      flight.position.copy(center).addScaledVector(UP, free * RESCUE_START);
      flight.orientation.setFromRotationMatrix(new THREE.Matrix4().lookAt(flight.position, scratch.copy(flight.position).add(UP), new THREE.Vector3(0, 0, 1)));
      stop(ctx);
      ctx.me.drive = RESCUE_DRIVE;
      ctx.readyOverdrive();
      a.reach = free;
      a.warned = false;
    },
    // fired, and out: twice as far as where the hurt drive outpulls the hole
    done(ctx, a) {
      if (ctx.me.driveColdFor(ctx.now) > 0) a.warned = true;
      const center = ctx.field.well?.position ?? ORIGIN;
      return a.warned && ctx.me.flight.position.distanceTo(center) > a.reach * 2;
    },
    fail: (ctx) => (ctx.me.flight.position.length() > ARENA_LIMIT ? SCHOOL.again : null),
    // the drive whole again for whatever comes next
    leave: (ctx) => {
      ctx.me.drive = 1;
    },
  },
  exam: sparring(SCHOOL.exam, SCHOOL_PRAISE.exam, ['turn', 'drive', 'brake', 'slide', 'dodge', 'fire'], true, EXAM_SKILL),
} satisfies Record<string, Drill>;

/** A drone at a point that launches a torpedo at the pilot once the drill counts (see launched); the attempt keeps the hull and the torpedoes shot down so far. */
function incoming(ctx: SchoolContext, a: Attempt, from: THREE.Vector3) {
  ctx.spawnDrone(from, new THREE.Vector3());
  a.count = ctx.torpedoesDown;
  a.reach = ctx.me.hull;
}

/** Launches the drone's torpedo the first time it is asked; false then, true once it flies. */
function launched(ctx: SchoolContext, a: Attempt): boolean {
  if (a.lit) return true;
  if (ctx.drone) ctx.torpedoAt(ctx.drone);
  a.lit = true;
  return false;
}

/**
 * Sets up a cover drill: the pilot off a rock, facing it (see faceRock), the gunner or drone off
 * to the pilot's right, and the attempt's points the rock and the spot in its lee, ahead and to
 * the left: a slanting dash of about 1.4 times the rock's reach, a few seconds of burn, where
 * going round the far side of a rock would take longer than a torpedo. Returns where the gunner
 * or drone goes, `away` units off, or null without a rock.
 */
function takeCover(ctx: SchoolContext, a: Attempt, away = COVER_GUNNER): THREE.Vector3 | null {
  stop(ctx);
  // a rock whose gunner sees the pilot from the start: hidden already, there is nothing to learn
  const facing = faceRock(ctx, COVER_STANDOFF, (rock, start, orientation) => ctx.field.lineOfSight(clear(ctx, coverSpots(rock, start, orientation, away).gunner, 2000), start));
  if (!facing) return null;
  const rock = facing.rock;
  const { lee, gunner } = coverSpots(rock, ctx.me.flight.position, ctx.me.flight.orientation, away);
  a.points = [rock.object.position, lee];
  return clear(ctx, gunner, 2000);
}

/** The cover drills' spots for a pilot facing a rock: its lee ahead and to the left, and the gunner or drone `away` units off to the right. */
export function coverSpots(rock: Asteroid, pilot: THREE.Vector3, orientation: THREE.Quaternion, away: number): { lee: THREE.Vector3; gunner: THREE.Vector3 } {
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(orientation);
  return { lee: rock.object.position.clone().addScaledVector(right, -(rock.radius + COVER_STANDOFF)), gunner: pilot.clone().addScaledVector(right, away) };
}

/** A drill against the target drone at rest `distance` ahead, done once it is gone; for the nova drill the clone holds a core first. */
function atDrone(line: string, praise: string, distance: number, nova = false): Drill {
  return {
    line,
    praise,
    keys: nova ? ['turn', 'drive', 'fire'] : ['fire'],
    autopilot: false,
    enter(ctx) {
      stop(ctx);
      if (nova) ctx.arm('nova');
      ctx.spawnDrone(clear(ctx, ahead(ctx, 0, 0, -distance), 2000), new THREE.Vector3());
    },
    done: (ctx) => !!ctx.drone && !ctx.drone.alive,
    // the core is spent on the first shot: a nova set off out of reach leaves the drone alive, once more
    fail: nova ? (ctx) => (!ctx.me.nova && ctx.drone?.alive ? SCHOOL.again : null) : undefined,
    waypoint: (ctx) => (ctx.drone?.alive ? ctx.drone.flight.position : null),
    mark: () => t('Drone'),
  };
}

/** The sparring bot is gone without the pilot's kill: it crashed on its own. */
const botLost = (ctx: SchoolContext, a: Attempt) => !!ctx.bot && !ctx.bot.alive && ctx.me.kills <= a.count;

/**
 * A drill against a sparring bot, armed or not, of a skill (see Bot), `at` units along the
 * pilot's axis (negative: ahead, positive: on its tail). The laser starts the fight cool.
 */
function sparring(line: string, praise: string, keys: Command[], armed: boolean, skill: number, at = -8000): Drill {
  return {
    line,
    praise,
    keys,
    enter(ctx, a) {
      stop(ctx);
      ctx.me.heat = 0;
      ctx.me.overheated = false;
      ctx.spawnBot(clear(ctx, ahead(ctx, 0, 0, at), 2000), armed, skill);
      a.count = ctx.me.kills;
    },
    // the bot down by the pilot's hand, or crashed with a drive the pilot shot up; crashed on its own, it counts for nothing
    done: (ctx, a) => !!ctx.bot && !ctx.bot.alive && (ctx.me.kills > a.count || ctx.bot.drive < 1),
    fail: (ctx, a) => (botLost(ctx, a) ? SCHOOL.again : null),
    leave: (ctx) => ctx.removeBot(),
    waypoint: (ctx) => (ctx.bot?.alive ? ctx.bot.flight.position : null),
    mark: () => t('Bot'),
  };
}

/** The debris' way keeps this clear of rock (units, 30 m): its own size twice over. */
const DEBRIS_CLEAR = DEBRIS_RADIUS * 2;

/**
 * Where the debris of a dodge drill starts: `distance` ahead of the pilot if the straight way to
 * the pilot is free of rock, else off to one side of that line (a ninth of the distance, at
 * random angles), else straight ahead all the same.
 */
function debrisStart(ctx: SchoolContext, distance: number) {
  const pilot = ctx.me.flight.position;
  const steps = Math.ceil(distance / DEBRIS_CLEAR);
  for (let attempt = 0; attempt < 12; attempt++) {
    const angle = attempt ? Math.random() * Math.PI * 2 : 0;
    const side = attempt ? distance / 9 : 0;
    const start = ahead(ctx, cos(angle) * side, sin(angle) * side, -distance);
    let free = true;
    for (let i = 0; i <= steps && free; i++) free = !ctx.field.overlap(scratch.lerpVectors(start, pilot, i / steps), DEBRIS_RADIUS * DEBRIS_FILL + DEBRIS_CLEAR);
    if (free) return start;
  }
  return ahead(ctx, 0, 0, -distance);
}

/**
 * Debris from `distance` ahead drifting straight at the pilot at `speed`, twice: done once it is
 * past, without turning; with `kick`, only past with a dodge fired.
 */
function debris(line: string, praise: string, distance: number, speed: number, kick: boolean): Drill {
  return {
    line,
    praise,
    keys: [kick ? 'dodge' : 'slide'],
    reps: 2,
    enter(ctx, a, markers) {
      stop(ctx);
      const start = debrisStart(ctx, distance);
      const velocity = ctx.me.flight.position.clone().sub(start).setLength(speed);
      a.points = [markers.debris(start, velocity, DEBRIS_RADIUS)];
      a.count = ctx.dodges;
    },
    done: (ctx, a) => local(ctx, a.points[0]).z > 1500 && (!kick || ctx.dodges > a.count),
    fail(ctx, a) {
      // debris the rock took was no test of the dodge: once more, from another side
      if (burst.has(a.points[0])) return SCHOOL.again;
      if (ctx.me.flight.position.distanceTo(a.points[0]) < DEBRIS_RADIUS + ctx.me.radius) return SCHOOL.dodgeHit;
      return turned(ctx, a) ? SCHOOL.noTurn : null;
    },
  };
}

/** The courses of the flight school, each played on its own. */
export type SchoolCourse = 'basic' | 'racer' | 'gladiator' | 'arsenal' | 'tactician';
export const SCHOOL_COURSES: readonly SchoolCourse[] = ['basic', 'racer', 'gladiator', 'arsenal', 'tactician'];
export const COURSE_NAMES: Record<SchoolCourse, string> = { basic: msg('Basic training'), racer: msg('Racer'), gladiator: msg('Gladiator'), arsenal: msg('Arsenal'), tactician: msg('Tactician') };

/**
 * The completed courses as the browser kept them (none: no course), or null when the entry cannot
 * be read as a list of names (it counts as none); a name this game does not know is passed over
 * (a later one may have added it).
 */
export function coursesFrom(text: string | null): Set<SchoolCourse> | null {
  if (text === null) return new Set();
  try {
    const kept: unknown = JSON.parse(text);
    if (!Array.isArray(kept) || !kept.every((course) => typeof course === 'string')) return null;
    return new Set(SCHOOL_COURSES.filter((course) => kept.includes(course)));
  } catch {
    return null;
  }
}

/** The drill a Host has reached in each course as the browser kept it, each by its name (see FlightSchool.reached); a course whose entry it cannot read has none, an entry it cannot read at all none of them. */
export function schoolStepsFrom(text: string | null): Partial<Record<SchoolCourse, number>> {
  const steps: Partial<Record<SchoolCourse, number>> = {};
  try {
    const kept: unknown = JSON.parse(text ?? '{}');
    if (kept && typeof kept === 'object') {
      for (const course of SCHOOL_COURSES) {
        const step = FlightSchool.reached(course, (kept as Record<string, unknown>)[course]);
        if (step !== undefined) steps[course] = step;
      }
    }
  } catch {
    // nothing readable kept: every course from its start
  }
  return steps;
}

/** The drills reached as the browser keeps them, each by its name (see FlightSchool.keep); a course without one has none kept. */
export function schoolStepsText(steps: Partial<Record<SchoolCourse, number>>): string {
  const kept: Partial<Record<SchoolCourse, string>> = {};
  for (const course of SCHOOL_COURSES) if (steps[course] !== undefined) kept[course] = FlightSchool.keep(course, steps[course]);
  return JSON.stringify(kept);
}

/** The drill a Host has reached in each course, so a reload continues there; a course's entry goes when it is complete or started over. */
export const SCHOOL_STEP_KEY = 'solartournament.school-step';

/** The drill a Host has reached in each course, kept by its name (see schoolStepsFrom). */
export const schoolSteps = () => schoolStepsFrom(storageGet(SCHOOL_STEP_KEY));

/** Keeps the drill a Host has reached in each course, by its name; a course without one has none kept. */
export const keepSchoolSteps = (steps: Partial<Record<SchoolCourse, number>>) => storageSet(SCHOOL_STEP_KEY, schoolStepsText(steps));

/**
 * The drills of each course, in the order a Host needs them, all in free drift, as every round
 * is flown. Basic training: turning, then the drive that the turn alone lacks, the drift that
 * nothing out there slows, looking back while it carries the ship on, the brake and the flip and
 * burn by hand, aiming, a curve bent by the drive, stopping at a point and the rocks, and last
 * the autopilot, an aid for a busy head. The racer, in the order a race runs: the start, the rings and the X
 * where the flight crosses them, their coils, the racing line's brake zones, the line at full
 * speed, and the hook. The gladiator: the laser and its heat, dodging, and the dogfight last:
 * onto a bot's tail, and only then firing in bursts at one that shoots back, for the laser's
 * heat is spent on misses and armor. The arsenal: torpedoes (launching one, shooting
 * one down), the overdrive, the hook on a ship, then a probe, whose colors name the nova core
 * that follows it. The tactician: defending first (a bot on the tail, the kick), then attacking
 * (shooting sideways in free drift, the shove into rock), then cover from a hunter and from a
 * torpedo, an orbit about the black hole of the Event Horizon (a place the alarms leave a ship
 * alone), and an exam against a bot as good as the field's middling one.
 */
export const COURSES: Readonly<Record<SchoolCourse, Drill[]>> = {
  basic: [
    DRILL.briefing,
    DRILL.turn,
    DRILL.drive,
    DRILL.drift,
    DRILL.lookBack,
    DRILL.brake,
    DRILL.flipBurn,
    DRILL.fineAim,
    DRILL.cockpit,
    DRILL.curve,
    DRILL.stopAt,
    DRILL.impact,
    DRILL.autopilot,
    saying(SCHOOL.basicDone),
  ],
  racer: [saying(SCHOOL.racer), DRILL.start, DRILL.rings, DRILL.coil, DRILL.brakeZone, DRILL.fullSpeed, DRILL.hook, saying(SCHOOL.racerDone)],
  gladiator: [
    saying(SCHOOL.gladiator),
    DRILL.shoot,
    DRILL.shootMoving,
    DRILL.overheat,
    DRILL.shadow,
    DRILL.slide,
    DRILL.dodge,
    DRILL.chase,
    DRILL.evade,
    DRILL.bursts,
    DRILL.duel,
    saying(SCHOOL.done),
  ],
  arsenal: [saying(SCHOOL.arsenal), DRILL.torpedo, DRILL.torpedoDown, DRILL.overdrive, DRILL.hookShip, DRILL.probe, DRILL.nova, saying(SCHOOL.arsenalDone)],
  tactician: [saying(SCHOOL.tactician), DRILL.onTail, DRILL.kick, DRILL.turnShoot, DRILL.slideShot, DRILL.shove, DRILL.cover, DRILL.torpedoCover, DRILL.orbit, DRILL.rescue, DRILL.exam, saying(SCHOOL.tacticianDone)],
};

/** Each drill's name, its key in DRILL; a course's opening and closing words are "opening" and "closing". */
/**
 * How an attempt stands in this moment: done (true), failed (the line to say) or neither
 * (null). The drill done goes first, so what does it counts even when it also ends the means:
 * the last torpedo's hit, the kill with the shot that overheats the laser. A missed ring or a
 * drive lit too early fails in the moment it happens, before the drill can be done.
 */
export function judge(drill: Drill, ctx: SchoolContext, attempt: Attempt, markers: Markers): true | string | null {
  if (drill.done(ctx, attempt, markers)) return true;
  return drill.fail?.(ctx, attempt) ?? null;
}

const DRILL_NAMES = new Map<Drill, string>(Object.entries(DRILL).map(([name, drill]) => [drill as Drill, name]));
const drillName = (course: SchoolCourse, index: number) => DRILL_NAMES.get(COURSES[course][index]) ?? (index === 0 ? 'opening' : 'closing');

/**
 * Progress a browser keeps as a drill's number instead of its name counts the drills of this
 * order: the tactician's without the shove drill and with one more number before the exam that
 * leads to the exam too, its bursts (which the gladiator teaches) going on at the slide shot; the
 * other courses as they are.
 */
const NUMBERED: Partial<Record<SchoolCourse, string[]>> = {
  tactician: ['opening', 'kick', 'onTail', 'slideShot', 'slideShot', 'cover', 'torpedoCover', 'exam', 'exam', 'closing'],
};

/**
 * Drills a browser may have kept by name that a course no longer has, and the drill that goes on
 * where they were: the tactician's bursts (the gladiator teaches them) at the slide shot, its
 * comet drill at the orbit drill; the gladiator's drills of free drift (basic training teaches
 * them) at the slide, its switch to the autopilot at the chase.
 */
const RENAMED: Partial<Record<SchoolCourse, Record<string, string>>> = {
  tactician: { bursts: 'slideShot', comet: 'orbit' },
  gladiator: { freeDrift: 'slide', drift: 'slide', lookBack: 'slide', flipBurn: 'slide', autopilotOn: 'chase' },
};

/**
 * A salvage canister in tow (see Markers.tow): it hangs TOW_LENGTH (units, 15 m) behind the ship's
 * stern and TOW_DROP (4 m) below it, as its weight pulls it down on Psyche: under the hull in
 * the chase camera's view, never between the hull and the camera. It follows with a lag of
 * TOW_LAG seconds, so it swings out in a turn; CANISTER_SIZE is its radius and half its length (units, 2 m and 3 m).
 */
const TOW_LENGTH = 300;
const TOW_DROP = 80;
const TOW_LAG = 0.5;
const CANISTER_SIZE = [40, 60] as const;
/** The seed of the canister's plating. */
const CANISTER_SEED = 7317;
/** The seed of the steel of the piece of a wreck that holds a harpoon (see Markers.harpoonPiece). */
const HARPOON_SEED = 8211;
/**
 * An old ore line's pipe (see Markers.pipe): its bore's radius (units, 70 m), its wall (5 m),
 * its length (160 m), the legs it stands on (4 m square); its steel's seed. Built along +y.
 */
export const PIPE_BORE = 1400;
const PIPE_WALL = 100;
const PIPE_LENGTH = 3200;
/** A pipe's section as the flight computer's gate assist takes it (see Opening): its wall's thickness and its length. */
export const PIPE_TUBE = { wall: PIPE_WALL, length: PIPE_LENGTH } as const;
/**
 * A mark of a race or ring course as the flight computer's gate assist takes it, a Host's and a
 * bot's alike (written into `out`): a pipe's bore with its tube, else an opening of `radius`; a
 * pair of buoys too, where nothing solid stands, its opening between them (a ring's) the one the
 * assist brings the flight into.
 */
export function markOpening(center: THREE.Vector3, facing: THREE.Vector3, radius: number, out: Opening = { center, facing, radius }): Opening {
  out.center = center;
  out.facing = facing;
  out.radius = radius;
  out.tube = radius === PIPE_BORE ? PIPE_TUBE : undefined;
  return out;
}
const PIPE_LEG = 80;
const PIPE_SEED = 7318;
const PIPE_AXIS = new THREE.Vector3(0, 1, 0);
/** No rings standing (see FlightSchool.rings). */
const NO_RINGS: readonly Ring[] = [];

/** Whether a ship (a sphere of `radius` at `position`) touches the wall of a pipe at `center` facing `facing` (see Markers.pipe): moves it out and sets `normal` when it does. */
export function touchPipe(center: THREE.Vector3, facing: THREE.Vector3, position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
  return touchTube(center, facing, PIPE_BORE, PIPE_WALL, PIPE_LENGTH, position, radius, normal);
}
/** A quarter turn about x, so a flat ring of RingGeometry lies across the pipe's axis (no trigonometry). */
const ACROSS = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

/** A tube along y from `inner` to `outer` (units), `length` long at `y`: its two walls and its two end faces. */
function tube(inner: number, outer: number, length: number, y = 0): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(outer, outer, length, 48, 1, true), new THREE.CylinderGeometry(inner, inner, length, 48, 1, true)];
  for (const end of [-1, 1]) parts.push(new THREE.RingGeometry(inner, outer, 48).applyMatrix4(ACROSS).translate(0, (end * length) / 2, 0));
  return parts.map((part) => part.translate(0, y, 0));
}

/** The pipe's steel as one geometry: the tube, a flange at each end, three stiffening rings between. */
function pipeShell(): THREE.BufferGeometry {
  const outer = PIPE_BORE + PIPE_WALL;
  const parts = tube(PIPE_BORE, outer, PIPE_LENGTH);
  for (const end of [-1, 1]) parts.push(...tube(outer, outer + PIPE_WALL * 1.4, PIPE_WALL * 1.6, (end * (PIPE_LENGTH - PIPE_WALL * 1.6)) / 2));
  for (const at of [-0.25, 0, 0.25]) parts.push(...tube(outer, outer + PIPE_WALL * 0.7, PIPE_WALL * 0.8, at * PIPE_LENGTH));
  return mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));
}
const towAt = new THREE.Vector3();
/** The ground's outward normal under a glint come to rest (scratch). */
const groundUp = new THREE.Vector3();
/** A glint of ore's size (units, 1.5 m) and how its flicker runs (rad/s): the speck turning its faces to the sun and away. */
const GLINT_SIZE = 30;
const GLINT_FLICKER = 9;

/**
 * A row's beacon (see Markers.beacon): a mast standing on the ground, a housing in hazard
 * paint on top, the lamp's lens in it and its halo. Dead it is a
 * dark lens; while a pilot holds beside it, it flickers into life as an old tube does, more often
 * the longer it is held; lit, it blinks orange, once every BEACON_BLINK seconds.
 */
const BEACON_HOUSING = 90;
const BEACON_LENS = 50;
const BEACON_HALO = 500;
const BEACON_BLINK = 1.2;
const BEACON_LIT = 0xff9d00;
const BEACON_DEAD = 0x2a2622;
type Beacon = { body: THREE.BufferGeometry; lens: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; halo: THREE.Sprite | null; glare: number; charge: number; lit: boolean; litAt: number };

/**
 * A borehole in a cliff (see Markers.borehole): the steel collar its driller left in it (3 m
 * across, worn hazard paint, the hole black in it), three stays bolted to the rock, and on an arm
 * over it a work lamp of 60 cm with its halo, wired as a beacon's.
 */
const BORE_COLLAR = 30;
const BORE_LENS = 6;
const BORE_HALO = 50;

/** A zone's wire sphere (see Markers.zone) is drawn at this opacity, faint so it never hides the field. */
const ZONE_FAINT = 0.45;
/** A pad's ring (see Markers.padRing): the HUD's azure while the hull is away, orange over the pad, white once clamped. */
const PAD_COLORS = { away: 0x4d91ff, over: 0xff9d00, clamped: 0xffffff } as const;
const AXIS_X = new THREE.Vector3(1, 0, 0);

/** The 3D props of the drills: marker buoys, rings of the course, debris. */
/** Where the tug's winch is (scratch). */
const winchPoint = new THREE.Vector3();

export class Markers {
  readonly root = new THREE.Group();
  private readonly buoyGeometry = new THREE.OctahedronGeometry(1, 0);
  /** The rings are a race's coils (see GateKit): the next one's windings glow orange, the others blue. */
  private readonly kit = new GateKit(RING_RADIUS);
  private readonly nextCoil = this.kit.coilMaterial(0xff8c00, 2.6);
  private readonly laterCoil = this.kit.coilMaterial(0x4d91ff, 1.4);
  private readonly debrisGeometry = new THREE.IcosahedronGeometry(1, 0);
  private readonly zoneGeometry = new THREE.IcosahedronGeometry(1, 2);
  private readonly bright = new THREE.MeshBasicMaterial({ color: 0xff9d00, wireframe: true });
  private readonly dim = new THREE.MeshBasicMaterial({ color: 0x4d91ff, wireframe: true, transparent: true, opacity: ZONE_FAINT });
  /** The wire of a zone whose edge lights up as the ship nears it (see zoneEdge). */
  private readonly edge = new THREE.MeshBasicMaterial({ color: 0x4d91ff, wireframe: true, transparent: true, opacity: ZONE_FAINT });
  private readonly rock = new THREE.MeshBasicMaterial({ color: 0xff4d2e, wireframe: true });
  private readonly ore = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  private rings: { root: THREE.Group; coil: THREE.Mesh }[] = [];
  /** The pipes a drill laid (see pipe): each its middle and its axis, solid; built once, as the steel of them is. */
  private pipes: { center: THREE.Vector3; facing: THREE.Vector3 }[] = [];
  private pipeGeometry: THREE.BufferGeometry | null = null;
  private pipeMaterial: THREE.Material | null = null;
  /** Seconds the props have run, for the rings' position lights. */
  private clock = 0;
  private moving: { mesh: THREE.Object3D; position: THREE.Vector3; velocity: THREE.Vector3 }[] = [];
  /** A salvage canister: an octagonal drum of the depots' plating with a band of hazard paint, made at its first use. */
  private canisterGeometry: THREE.BufferGeometry | null = null;
  private canisterMaterial: THREE.Material | null = null;
  /** Patience moored where a drill wants her (see hauler), or null. */
  private patience: THREE.Object3D | null = null;
  /** The hull a drill escorts against raiders (the ore barge of world/barge, Crisp's yacht of world/yacht), posed where it flies, and the boxes it is built of. */
  private barge: THREE.Object3D | null = null;
  private bargeBoxes: readonly HullBox[] = [];
  /** The Tallymen's tug (see world/barge), the beams of the Host that struck its winch, and the cable of its harpoon. */
  private tug: THREE.Object3D | null = null;
  winchHits = 0;
  private harpoon: THREE.Line | null = null;
  /** A convoy of working hulls a drill escorts (ice tugs, a freighter: see world/barge, iceTugAt), each posed where it flies with the boxes it is built of; the raider whose harpoon holds each (see hook) and its cable. */
  private convoy: { hull: THREE.Object3D; boxes: readonly HullBox[] }[] = [];
  hookedBy: (Ship | null)[] = [];
  private tethers: (THREE.Line | null)[] = [];
  /** The prop in tow behind a ship and the cable to it (see tow). */
  private towing: { prop: THREE.Object3D; ship: Ship; cable: THREE.Line; beside: THREE.Vector3 | null } | null = null;
  private readonly cableMaterial = new THREE.LineBasicMaterial({ color: 0x6b6f75 });
  /** The rows' beacons a drill set up (see beacon), their steel and halo made at the first. */
  private beacons: Beacon[] = [];
  private beaconSteel: THREE.Material | null = null;
  private beaconHalo: THREE.Texture | null = null;
  /** What a drill's props built for themselves alone (a pipe's legs, a harpoon piece's steel), freed with them in clear. */
  private owned: { dispose(): void }[] = [];

  /** A spinning diamond (150 units, about 7.5 m, by default). */
  buoy(position: THREE.Vector3, scale = 1) {
    const mesh = new THREE.Mesh(this.buoyGeometry, this.bright);
    mesh.scale.setScalar(150 * scale);
    mesh.position.copy(position);
    mesh.userData.spin = true;
    this.root.add(mesh);
    return mesh.position;
  }

  /**
   * A row's beacon with its lamp at `lamp`, its mast down to the ground `height` below (units),
   * dead until charge or light says otherwise; its number among the beacons set up since the
   * props were cleared.
   */
  beacon(lamp: THREE.Vector3, height: number): number {
    const mast = boxUv(new THREE.BoxGeometry(40, height, 40).translate(0, -height / 2, 0).toNonIndexed(), STATION_TILE / 4);
    const housing = boxUv(new THREE.BoxGeometry(BEACON_HOUSING, BEACON_HOUSING, BEACON_HOUSING).toNonIndexed(), STATION_TILE / 4);
    return this.wired(lamp, mergeGeometries([mast, housing]), new THREE.Vector3(0, BEACON_HOUSING / 2 + BEACON_LENS * 0.6, 0), BEACON_LENS, BEACON_HALO).n;
  }

  /** A borehole in the rock `deep` units behind `at`, its mouth looking along `out` (level, unit), its lamp wired as a beacon's; its number among them. */
  borehole(at: THREE.Vector3, out: THREE.Vector3, deep: number): number {
    // built along z, its mouth towards +z, the rock behind it
    const rim = rotateX(new THREE.LatheGeometry([[22, -60], [22, 24], [30, 24], [30, -60]].map(([r, y]) => new THREE.Vector2(r, y)), 20), Math.PI / 2);
    const stays = [[0, 1], [-0.87, -0.5], [0.87, -0.5]].map(([x, y]) => rod(new THREE.Vector3(x * BORE_COLLAR, y * BORE_COLLAR, 16), new THREE.Vector3(x * 70, y * 70, -40), 3));
    const arm = [new THREE.BoxGeometry(5, 46, 5).translate(0, BORE_COLLAR + 20, 14), new THREE.BoxGeometry(5, 5, 26).translate(0, BORE_COLLAR + 42, 26), new THREE.CylinderGeometry(9, 6, 10, 12).translate(0, BORE_COLLAR + 38, 38)];
    const body = mergeGeometries([rim, ...stays, ...arm].map((part) => boxUv(part.index ? part.toNonIndexed() : part, STATION_TILE / 4)));
    const { group, n } = this.wired(at.clone().addScaledVector(out, -deep), body, new THREE.Vector3(0, BORE_COLLAR + 32, 38), BORE_LENS, BORE_HALO);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(22, 20).translate(0, 0, 4), new THREE.MeshBasicMaterial({ color: 0x020202 }));
    this.owned.push(hole.geometry, hole.material);
    group.add(hole);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out);
    return n;
  }

  /** A beacon's `body` in hazard paint at `at`, with its lens and its halo at `lamp` on it, dead until charge or light says otherwise. */
  private wired(at: THREE.Vector3, body: THREE.BufferGeometry, lamp: THREE.Vector3, size: number, glare: number): { group: THREE.Group; n: number } {
    this.beaconSteel ??= new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1), envMap: shine(), envMapIntensity: 0.8, flatShading: true });
    if (!this.beaconHalo && typeof document !== 'undefined') this.beaconHalo = radialTexture([[0, 'rgba(255, 220, 160, 1)'], [0.2, 'rgba(255, 157, 0, 0.6)'], [1, 'rgba(255, 120, 0, 0)']]);
    const group = new THREE.Group();
    group.position.copy(at);
    group.add(new THREE.Mesh(body, this.beaconSteel));
    const lens = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8).translate(lamp.x, lamp.y, lamp.z), new THREE.MeshBasicMaterial({ color: BEACON_DEAD }));
    group.add(lens);
    let halo: THREE.Sprite | null = null;
    if (this.beaconHalo) {
      halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.beaconHalo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      halo.position.copy(lamp);
      halo.scale.setScalar(glare);
      group.add(halo);
    }
    this.root.add(group);
    this.beacons.push({ body, lens, halo, glare, charge: 0, lit: false, litAt: 0 });
    return { group, n: this.beacons.length - 1 };
  }

  /** How far a pilot holding beside beacon `n` has brought it to light (0..1): it flickers the more, the nearer to 1. */
  chargeBeacon(n: number, charge: number) {
    const beacon = this.beacons[n];
    if (beacon && !beacon.lit) beacon.charge = charge;
  }

  /** Beacon `n` lights for good: a flare, then its blink. */
  lightBeacon(n: number) {
    const beacon = this.beacons[n];
    if (!beacon || beacon.lit) return;
    beacon.lit = true;
    beacon.litAt = this.clock;
  }

  /** Whether beacon `n` is lit. */
  beaconLit(n: number): boolean {
    return this.beacons[n]?.lit ?? false;
  }

  /** The beacons' lamps for this frame: dead, flickering into life, or lit and blinking. */
  private shineBeacons() {
    for (const [i, beacon] of this.beacons.entries()) {
      // a flicker is a look only (Math.random is for visuals)
      const since = this.clock - beacon.litAt;
      const on = beacon.lit ? since < 0.6 || (since + i * 0.2) % BEACON_BLINK < BEACON_BLINK * 0.55 : beacon.charge > 0 && Math.random() < beacon.charge * beacon.charge;
      beacon.lens.material.color.setHex(on ? BEACON_LIT : BEACON_DEAD);
      if (beacon.halo) {
        beacon.halo.material.opacity = on ? 1 : 0;
        // the flare as it lights, then the blink's halo
        beacon.halo.scale.setScalar(beacon.glare * (beacon.lit && since < 0.6 ? 3 - (2 * since) / 0.6 : 1));
      }
    }
  }

  /**
   * A faint wire sphere around a point: the zone a drill wants the ship in. With `edge`, a zone
   * whose wire lights up as the ship nears it from inside (see zoneEdge); one such zone at a time.
   */
  zone(position: THREE.Vector3, radius: number, edge = false): THREE.Mesh {
    if (edge) this.zoneEdge(0, false);
    const mesh = new THREE.Mesh(this.zoneGeometry, edge ? this.edge : this.dim);
    mesh.scale.setScalar(radius);
    mesh.position.copy(position);
    this.root.add(mesh);
    // a drill may move it on (the Parade's slot)
    return mesh;
  }

  /**
   * How near the ship is to the edge of the zone laid with `edge` (0 far inside, 1 at it): its wire
   * goes from faint to full azure, and orange once the ship is `out` of it, the moment to act.
   */
  zoneEdge(near: number, out: boolean) {
    this.edge.opacity = ZONE_FAINT + (1 - ZONE_FAINT) * near;
    this.edge.color.setHex(out ? 0xff9d00 : 0x4d91ff);
  }

  /**
   * A ring laid flat round a landing pad's middle, as wide as its clamps reach (`radius`): azure
   * while the hull is away, orange while it is over the pad, white once the clamps hold it (see
   * padState).
   */
  padRing(position: THREE.Vector3, radius: number) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 30, 6, 64), new THREE.MeshBasicMaterial({ color: PAD_COLORS.away, transparent: true, opacity: 0.85 }));
    setFromAxisAngle(ring.quaternion, AXIS_X, Math.PI / 2);
    ring.position.copy(position);
    this.root.add(ring);
    this.owned.push(ring.geometry, ring.material);
    this.pad = ring;
  }

  /** The pad's ring as the hull stands to it (see padRing). */
  padState(state: keyof typeof PAD_COLORS) {
    this.pad?.material.color.setHex(PAD_COLORS[state]);
  }

  /** The pad's ring a drill laid (see padRing), or null. */
  private pad: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial> | null = null;

  ring(position: THREE.Vector3, normal: THREE.Vector3) {
    const ring = this.kit.build(position, normal, this.laterCoil);
    this.root.add(ring.root);
    this.rings.push(ring);
  }

  /**
   * A section of an old ore line's pipe, cut loose and left as a mark (the Rockborn kids race
   * through them): open at both ends, PIPE_BORE inside, PIPE_LENGTH long, along `normal` through
   * `position`, its steel rusted and patched, flanged at both ends and ringed by stiffeners, on
   * two legs down to `ground` (a height) where there is one; it never glows. Solid (see touchesPipe).
   */
  pipe(position: THREE.Vector3, normal: THREE.Vector3, ground: number | null = null) {
    this.pipeGeometry ??= pipeShell();
    this.pipeMaterial ??= new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(PIPE_SEED), 4), color: 0x8a6a52, side: THREE.DoubleSide });
    const turn = new THREE.Quaternion().setFromUnitVectors(PIPE_AXIS, normal);
    const shell = new THREE.Mesh(this.pipeGeometry, this.pipeMaterial);
    shell.position.copy(position);
    shell.quaternion.copy(turn);
    shell.castShadow = shell.receiveShadow = true;
    this.root.add(shell);
    if (ground !== null) {
      // two legs from the pipe's underside straight down to the ground, braced across
      for (const side of [-1, 1]) {
        const foot = position.clone().addScaledVector(normal, side * PIPE_LENGTH * 0.3);
        const top = foot.y - (PIPE_BORE + PIPE_WALL);
        const height = top - ground;
        if (height <= 0) continue;
        const legGeometry = new THREE.BoxGeometry(PIPE_LEG, height, PIPE_LEG);
        this.owned.push(legGeometry);
        const leg = new THREE.Mesh(legGeometry, this.pipeMaterial);
        leg.position.set(foot.x, ground + height / 2, foot.z);
        leg.castShadow = leg.receiveShadow = true;
        this.root.add(leg);
      }
    }
    this.pipes.push({ center: position.clone(), facing: normal.clone() });
  }

  /** Whether a ship touches the wall of a pipe a drill laid (see pipe): moves it out and sets `normal`. */
  touchesPipe(position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
    for (const pipe of this.pipes) if (touchPipe(pipe.center, pipe.facing, position, radius, normal)) return true;
    return false;
  }

  /** The pipes a drill laid, each handed to `visit` as a ring is (its middle, its axis, its bore), so bots keep off its walls. */
  eachPipe(visit: (center: THREE.Vector3, facing: THREE.Vector3, radius: number) => void) {
    for (const pipe of this.pipes) visit(pipe.center, pipe.facing, PIPE_BORE);
  }

  /** The next ring's coil glows orange, passed rings disappear. */
  highlight(next: number) {
    this.rings.forEach((ring, i) => {
      ring.root.visible = i >= next;
      ring.coil.material = i === next ? this.nextCoil : this.laterCoil;
    });
  }

  /** A tumbling chunk that drifts; returns its live position. */
  debris(position: THREE.Vector3, velocity: THREE.Vector3, radius: number) {
    const mesh = new THREE.Mesh(this.debrisGeometry, this.rock);
    mesh.scale.setScalar(radius);
    mesh.position.copy(position);
    mesh.userData.spin = true;
    this.root.add(mesh);
    this.moving.push({ mesh, position: mesh.position, velocity });
    return mesh.position;
  }

  /** Air venting into vacuum at a point (a valve opened, see campaign/missions, the warren): its frost, a white plume of the moisture freezing out of it; returns its sprite to size and show. */
  frost(position: THREE.Vector3): THREE.Sprite {
    this.frostLook ??= new THREE.SpriteMaterial({ map: typeof document === 'undefined' ? null : radialTexture([[0, 'rgba(255,255,255,0.9)'], [0.35, 'rgba(225,235,245,0.45)'], [1, 'rgba(200,210,225,0)']]), depthWrite: false, transparent: true });
    const plume = new THREE.Sprite(this.frostLook);
    plume.position.copy(position);
    this.root.add(plume);
    return plume;
  }
  private frostLook: THREE.SpriteMaterial | null = null;

  /** A salvage canister at a point, tumbling slowly; returns it. */
  canister(position: THREE.Vector3): THREE.Object3D {
    if (!this.canisterGeometry) {
      const [radius, half] = CANISTER_SIZE;
      this.canisterGeometry = boxUv(new THREE.CylinderGeometry(radius, radius, half * 2, 8).toNonIndexed(), STATION_TILE / 2);
      // lying along its own z, so it trails along the cable it hangs on
      rotateX(this.canisterGeometry, Math.PI / 2);
      this.canisterGeometry.computeVertexNormals();
      this.canisterMaterial = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(CANISTER_SEED), 1.2), color: 0xb0a48a, roughness: 0.7, envMap: shine(), envMapIntensity: 0.8, flatShading: true });
    }
    const mesh = new THREE.Mesh(this.canisterGeometry, this.canisterMaterial!);
    mesh.position.copy(position);
    mesh.userData.spin = true;
    this.root.add(mesh);
    return mesh;
  }

  /**
   * A piece of a wreck holding a harpoon (Hollow Jack's): a torn plate of hull, 12 m across, its
   * harpoon's shaft and barbed head sticking out of it, tumbling slowly; returns it.
   */
  harpoonPiece(position: THREE.Vector3): THREE.Object3D {
    const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(HARPOON_SEED), 1.2), color: 0x8a7e70, flatShading: true });
    const piece = new THREE.Group();
    piece.add(new THREE.Mesh(boxUv(new THREE.BoxGeometry(240, 40, 160).toNonIndexed(), STATION_TILE / 2), steel));
    const shaft = rotateX(new THREE.CylinderGeometry(8, 8, 220, 8), Math.PI / 2).translate(0, 30, 110);
    const head = rotateX(new THREE.ConeGeometry(22, 50, 6), Math.PI / 2).translate(0, 30, 240);
    piece.add(new THREE.Mesh(boxUv(shaft.toNonIndexed(), STATION_TILE / 2), steel), new THREE.Mesh(boxUv(head.toNonIndexed(), STATION_TILE / 2), steel));
    this.owned.push(steel);
    piece.traverse((part) => {
      if (part instanceof THREE.Mesh) this.owned.push(part.geometry);
    });
    piece.position.copy(position);
    piece.userData.spin = true;
    this.root.add(piece);
    return piece;
  }

  /**
   * A glint of ore: a speck of metal out of a broken rock, catching the sun (plain light, as a
   * glow is), drifting away with a velocity and flickering as it turns; returns its live position.
   */
  glint(position: THREE.Vector3, velocity: THREE.Vector3) {
    const mesh = new THREE.Mesh(this.buoyGeometry, this.ore);
    mesh.scale.setScalar(GLINT_SIZE);
    mesh.position.copy(position);
    mesh.userData.glint = true;
    this.root.add(mesh);
    this.moving.push({ mesh, position: mesh.position, velocity });
    return mesh.position;
  }

  /** Takes away the prop at a live position (see glint, debris). */
  remove(position: THREE.Vector3) {
    const mesh = this.root.children.find((child) => child.position === position);
    if (mesh) this.root.remove(mesh);
    this.moving = this.moving.filter((item) => item.position !== position);
  }

  /** Patience, Hedda Kroll's hauler (see world/patience), moored at a point until the props are cleared; solid (see touchesHull). */
  hauler(position: THREE.Vector3) {
    const { root } = patience();
    root.position.copy(position);
    root.updateMatrixWorld();
    this.root.add(throwsShadows(root));
    this.patience = root;
  }

  /** Whether a sphere touches the hauler's hull: moves it out and sets the outward `normal`, as a ring's housing does. */
  touchesHull(position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
    return (!!this.patience && touchPatience(this.patience, position, radius, normal)) || (!!this.barge && touchHull(this.bargeBoxes, this.barge, position, radius, normal)) || (!!this.tug && touchTug(this.tug, position, radius, normal)) || this.convoy.some(({ hull, boxes }) => touchHull(boxes, hull, position, radius, normal));
  }

  /** Hull `index` of the convoy (an ice tug, or what `kind` builds) set out at `position` turned by `quaternion` (its bow along -x), or moved there. */
  iceTugAt(index: number, position: THREE.Vector3, quaternion: THREE.Quaternion, kind: () => { root: THREE.Group; boxes: readonly HullBox[] } = iceTug) {
    while (this.convoy.length <= index) {
      const built = kind();
      const hull = built.root.clone();
      this.root.add(throwsShadows(hull));
      this.convoy.push({ hull, boxes: built.boxes });
      this.hookedBy.push(null);
      this.tethers.push(null);
    }
    const { hull } = this.convoy[index];
    hull.position.copy(position);
    hull.quaternion.copy(quaternion);
    hull.updateMatrixWorld();
  }

  /** The ice tug a beam meets first, nearer than `max`: its index and the distance, or null. */
  convoyRay(origin: THREE.Vector3, direction: THREE.Vector3, max: number): { index: number; distance: number } | null {
    let best: { index: number; distance: number } | null = null;
    this.convoy.forEach(({ hull, boxes }, index) => {
      const distance = rayHull(boxes, hull, origin, direction, best?.distance ?? max);
      if (distance !== null) best = { index, distance };
    });
    return best;
  }

  /** A raider's harpoon bit ice tug `index`: it holds it from now on, unless another's holds it already or the raider holds another (one harpoon each). */
  hook(index: number, raider: Ship) {
    if (this.hookedBy[index] === null && !this.hookedBy.includes(raider)) this.hookedBy[index] = raider;
  }

  /** The cable from the raider holding ice tug `index` to the tug, drawn while one does; gone with null. */
  tether(index: number, from: THREE.Vector3 | null) {
    const tug = this.convoy[index]?.hull;
    const line = this.tethers[index];
    if (!from || !tug) {
      if (line) this.root.remove(line);
      line?.geometry.dispose();
      this.tethers[index] = null;
      return;
    }
    if (line) line.geometry.setFromPoints([from, tug.position]);
    else {
      const made = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, tug.position]), this.cableMaterial);
      made.frustumCulled = false;
      this.root.add(made);
      this.tethers[index] = made;
    }
  }

  /** How far along a beam a hull the drill set out stops it (Patience, the barge), nearer than `max`; null when none does. */
  hullRay(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    const moored = this.patience ? rayPatience(this.patience, origin, direction, max) : null;
    const escorted = this.barge ? rayHull(this.bargeBoxes, this.barge, origin, direction, moored ?? max) : null;
    const tugged = this.tug ? rayTug(this.tug, origin, direction, escorted ?? moored ?? max) : null;
    const convoy = this.convoyRay(origin, direction, tugged ?? escorted ?? moored ?? max)?.distance ?? null;
    return convoy ?? tugged ?? escorted ?? moored;
  }

  /** The tug, set out at `position` turned by `quaternion` (its bow along -x), its winch whole. */
  tugAt(position: THREE.Vector3, quaternion: THREE.Quaternion) {
    if (!this.tug) {
      this.tug = tug().root;
      this.root.add(throwsShadows(this.tug));
      this.winchHits = 0;
    }
    this.tug.position.copy(position);
    this.tug.quaternion.copy(quaternion);
    this.tug.updateMatrixWorld();
  }

  /** Where the tug's winch is in the world (into `out`), or null without a tug. */
  winchAt(out: THREE.Vector3): THREE.Vector3 | null {
    return this.tug ? out.copy(WINCH).applyMatrix4(this.tug.matrixWorld) : null;
  }

  /** Where the Host's last beam ended on a hull the drill set out, and how many have so far (a valve's lock shot open, see campaign/missions, the warren). */
  readonly strike = new THREE.Vector3();
  strikes = 0;

  /** A beam of the Host's ended at `end`: kept (see strike), and on the tug's winch, it counts (see winchHits). */
  struck(end: THREE.Vector3) {
    this.strike.copy(end);
    this.strikes++;
    if (this.winchAt(winchPoint) && winchPoint.distanceTo(end) < WINCH_REACH) this.winchHits++;
  }

  /** The harpoon's cable from the winch to `to`, drawn while `to` is given; gone with null. */
  cable(to: THREE.Vector3 | null) {
    if (!to || !this.winchAt(winchPoint)) {
      if (this.harpoon) this.root.remove(this.harpoon);
      this.harpoon?.geometry.dispose();
      this.harpoon = null;
      return;
    }
    if (!this.harpoon) {
      this.harpoon = new THREE.Line(new THREE.BufferGeometry().setFromPoints([winchPoint, to]), this.cableMaterial);
      this.harpoon.frustumCulled = false;
      this.root.add(this.harpoon);
    } else this.harpoon.geometry.setFromPoints([winchPoint, to]);
  }

  /** Whether a beam meets the hull the drill escorts (the barge, or Patience moored) before anything else at `max` (see hullRay). */
  bargeRay(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    if (this.barge) return rayHull(this.bargeBoxes, this.barge, origin, direction, max);
    return this.patience ? rayPatience(this.patience, origin, direction, max) : null;
  }

  /** The escorted hull of `kind` (the ore barge unless named), set out at `position` turned by `quaternion` (its bow along -x), or moved there. */
  bargeAt(position: THREE.Vector3, quaternion: THREE.Quaternion, kind: () => { root: THREE.Group; boxes: readonly HullBox[] } = barge) {
    if (!this.barge) {
      const built = kind();
      this.barge = built.root;
      this.bargeBoxes = built.boxes;
      this.root.add(throwsShadows(this.barge));
    }
    this.barge.position.copy(position);
    this.barge.quaternion.copy(quaternion);
    this.barge.updateMatrixWorld();
  }

  /** A prop put into the scene at a point, until the props are cleared; returns it. */
  prop(prop: THREE.Object3D, position: THREE.Vector3): THREE.Object3D {
    prop.position.copy(position);
    this.root.add(throwsShadows(prop));
    return prop;
  }

  /** Takes a prop in tow, on a cable, until the props are cleared: behind the ship, or `beside` it (a place in the ship's frame), turned as the ship is, where the pilot sees it. */
  tow(prop: THREE.Object3D, ship: Ship, beside: THREE.Vector3 | null = null) {
    prop.userData.spin = false;
    const cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints([ship.flight.position, prop.position]), this.cableMaterial);
    cable.frustumCulled = false;
    this.root.add(cable);
    this.towing = { prop, ship, cable, beside };
  }

  /** The prop in tow, if any. */
  towed(): THREE.Object3D | null {
    return this.towing?.prop ?? null;
  }

  /** Moves the drifting props; a chunk of debris that meets rock in `field` bursts there (see burst). */
  update(dt: number, field: AsteroidField) {
    this.clock += dt;
    this.kit.blink(this.clock);
    this.shineBeacons();
    if (this.towing) {
      const { prop, ship, cable, beside } = this.towing;
      if (beside) towAt.copy(beside).applyQuaternion(ship.flight.orientation).add(ship.flight.position);
      else {
        ship.flight.forward(towAt).multiplyScalar(-TOW_LENGTH).add(ship.flight.position);
        towAt.y -= TOW_DROP;
      }
      const share = 1 - exp(-dt / TOW_LAG);
      prop.position.lerp(towAt, share);
      if (beside) slerp(prop.quaternion, ship.flight.orientation, share);
      else prop.lookAt(ship.flight.position);
      const ends = cable.geometry.attributes.position as THREE.BufferAttribute;
      ends.setXYZ(0, ship.flight.position.x, ship.flight.position.y, ship.flight.position.z);
      ends.setXYZ(1, prop.position.x, prop.position.y, prop.position.z);
      ends.needsUpdate = true;
    }
    for (const item of this.moving) {
      const { mesh, position, velocity } = item;
      if (burst.has(position)) continue;
      position.addScaledVector(velocity, dt);
      // a chunk of 15 m meeting a rock at 60 m/s or more goes to dust, as wreckage does
      if (mesh.userData.spin && field.overlap(position, mesh.scale.x * DEBRIS_FILL)) {
        burst.add(position);
        mesh.visible = false;
      }
      // a glint of ore comes to rest on the ground it meets, lying on top of it, still within a
      // hull's reach skimming it on the hover field
      if (mesh.userData.glint && field.overlap(position, GLINT_SIZE)?.ground) {
        velocity.set(0, 0, 0);
        const height = field.groundBelow(position, groundUp);
        if (height !== null && height < GLINT_SIZE) position.addScaledVector(groundUp, GLINT_SIZE - height);
      }
    }
    for (const child of this.root.children) {
      if (child.userData.spin) rotateY(child, dt * 1.5);
      if (child.userData.glint) {
        rotateY(child, dt * GLINT_FLICKER);
        child.scale.setScalar(GLINT_SIZE * (0.6 + 0.4 * Math.abs(sin(this.clock * GLINT_FLICKER + child.id))));
      }
    }
  }

  clear() {
    this.root.clear();
    this.patience = null;
    this.pad = null;
    this.barge = null;
    this.tug = null;
    this.harpoon?.geometry.dispose();
    this.harpoon = null;
    this.towing?.cable.geometry.dispose();
    this.towing = null;
    for (const line of this.tethers) line?.geometry.dispose();
    this.convoy = [];
    this.hookedBy = [];
    this.tethers = [];
    this.rings = [];
    this.pipes = [];
    this.moving = [];
    for (const beacon of this.beacons) {
      beacon.body.dispose();
      beacon.lens.geometry.dispose();
      beacon.lens.material.dispose();
      beacon.halo?.material.dispose();
    }
    this.beacons = [];
    for (const resource of this.owned) resource.dispose();
    this.owned = [];
  }

  /** Frees the geometries and materials on the GPU when the flight school ends. */
  dispose() {
    this.clear();
    for (const resource of [this.buoyGeometry, this.debrisGeometry, this.zoneGeometry, this.bright, this.dim, this.edge, this.rock, this.ore, this.cableMaterial]) resource.dispose();
    this.canisterGeometry?.dispose();
    this.canisterMaterial?.dispose();
    this.beaconSteel?.dispose();
    this.beaconHalo?.dispose();
    this.frostLook?.map?.dispose();
    this.frostLook?.dispose();
    this.pipeGeometry?.dispose();
    this.pipeMaterial?.dispose();
    this.kit.dispose();
  }
}

/**
 * The guided training of one course: one drill after another, each one maneuver, some
 * repeated. A failed attempt or a dead training clone starts the attempt over; training
 * clones are free.
 */
export class FlightSchool {
  private readonly markers = new Markers();
  private readonly drills: Drill[];
  private index: number;
  private attempt: Attempt | null = null;
  /** The attempt has to start over (failed, or the clone died). */
  private restart = false;
  /** It starts over because the clone died (see begin). */
  private died = false;
  /** Lines to say before the next attempt: the praise of the last drill, or why the attempt failed. */
  private pending: string[] = [];
  /** Lines of the beginning attempt the voice could not say yet, and since when (see speak). */
  private unsaid: { lines: string[]; since: number } | null = null;
  private line: string;
  /**
   * Lines to say in flight, one at a time while the voice is free: a flying drill's lead and line
   * (see Drill.flying), the asides of a drill done before they were said (see Drill.asides); and
   * since when the first of them has waited for a voice that cannot speak (see talk).
   */
  private queue: string[] = [];
  private queueSince = NaN;
  /** The asides said in this run, each once however often a drill is flown again after a death or a fail. */
  private readonly toldAsides = new Set<string>();
  /** The line said in flight now (see talk): the panel shows it while it is spoken, and who says it calls in. */
  private spoken: string | null = null;
  /** What the current waypoint is, for its label in the HUD, and whether it asks to act now (see Drill.warn). */
  mark = '';
  warn = false;

  /**
   * Starts a course at a drill: 0 for its opening, or where a Host left off. Without a course, a
   * mission of the campaign runs its own drills on the same machinery (see campaign/missions),
   * under its name.
   */
  constructor(
    readonly course: SchoolCourse | null,
    start = 0,
    readonly mission: { name: string; drills: Drill[]; watch?(ctx: SchoolContext): void } | null = null,
    /** A job flown again (see CampaignRun.flyingAgain): its words alone are passed over, and every drill's line only shown, the drill counting at once. */
    readonly again = false,
  ) {
    this.drills = mission?.drills ?? COURSES[course ?? 'basic'];
    this.index = THREE.MathUtils.clamp(Math.floor(start), 0, this.drills.length - 1);
    this.line = this.drills[this.index].line;
    // the very first words of the school: Nicole introduces herself before the briefing
    if (course === 'basic' && this.index === 0) this.pending = [SCHOOL.hello];
  }

  /** Number of drills of a course, for the menu's "continue at drill n of m". */
  static drillsOf(course: SchoolCourse) {
    return COURSES[course].length;
  }

  /** The name a browser keeps for the drill a Host has reached, so drills added to a course later do not move it. */
  static keep(course: SchoolCourse, index: number): string {
    return drillName(course, index);
  }

  /** The drill a kept name (or number, see NUMBERED) stands for in a course; undefined for none. */
  static reached(course: SchoolCourse, kept: unknown): number | undefined {
    const numbered = Number.isInteger(kept) ? (NUMBERED[course]?.[kept as number] ?? (kept as number)) : kept;
    const name = typeof numbered === 'string' ? (RENAMED[course]?.[numbered] ?? numbered) : numbered;
    if (typeof name === 'number') return name >= 0 && name < COURSES[course].length ? name : undefined;
    const index = COURSES[course].findIndex((_, i) => drillName(course, i) === name);
    return index >= 0 ? index : undefined;
  }

  /** Whether the autopilot is on at the starting drill: as the drills before it left it. */
  get startsWithAutopilot() {
    let on = false;
    for (let i = 0; i < this.index; i++) on = this.drills[i].autopilotAfter ?? on;
    return on;
  }

  /** The scene in person a mission resumed at its starting drill starts in: the drill's own (see Drill.scene), else as the drills before left it; null for the cockpit. */
  get startsStaged(): SceneName | null {
    let scene: SceneName | null = null;
    for (let i = 0; i < this.index; i++) scene = this.drills[i].sceneAfter === undefined ? scene : this.drills[i].sceneAfter!;
    return this.drills[this.index]?.scene ?? scene;
  }

  /** The music the current drill asks for (see Drill.music, Drill.turn): undefined leaves it to the mission. */
  get music(): Mood | null | undefined {
    if (this.attempt?.turned !== undefined) return this.attempt.turned;
    return this.drills[Math.min(this.index, this.drills.length - 1)].music;
  }

  /** The arena the current drill is flown in (see Drill.arena); null for the school's home. */
  get arena(): ArenaId | null {
    return this.drills[Math.min(this.index, this.drills.length - 1)].arena ?? null;
  }

  /** Whether the current drill has no printer for the next clone (see Drill.lastClone). */
  get lastClone(): boolean {
    return !!this.drills[Math.min(this.index, this.drills.length - 1)].lastClone;
  }

  /** Group of the drills' props; the game adds it to the scene. */
  get root(): THREE.Object3D {
    return this.markers.root;
  }

  /** Every drill done and every line of them said (see Drill.asides). */
  get finished() {
    return this.index >= this.drills.length && !this.queue.length && !this.spoken;
  }

  /** The ideal line of a course (its rings, or the curve drill's markers) while its drill counts, with the next ring or marker; null without one. */
  get track(): { line: RacingLine; next: number } | null {
    const a = this.attempt;
    return a?.live && a.track && a.next < a.points.length ? { line: a.track, next: a.next } : null;
  }

  /** The ring `ahead` after the next of a ring course (a loop's taken round it), null past a course's last. */
  private ringAt(list: readonly THREE.Vector3[], ahead: number): THREE.Vector3 | null {
    const a = this.attempt!;
    const k = a.next + ahead;
    return (a.loop ? list[k % list.length] : list[k]) ?? null;
  }

  /** The next ring of a ring course while its drill counts, and the one after it, for the HUD's brackets; null without a ring course. */
  get nextRing(): THREE.Vector3 | null {
    const a = this.attempt;
    return a?.live && a.normals.length ? this.ringAt(a.points, 0) : null;
  }

  get ringAfter(): THREE.Vector3 | null {
    const a = this.attempt;
    return a?.live && a.normals.length ? this.ringAt(a.points, 1) : null;
  }

  /** Which way the next ring of a ring course faces, for where the flight crosses its plane; null without one. */
  get nextNormal(): THREE.Vector3 | null {
    const a = this.attempt;
    return a?.live && a.normals.length ? this.ringAt(a.normals, 0) : null;
  }

  /** The next mark of a ring course (a ring, a pipe with its tube, the opening between a pair of buoys) as the flight computer's gate assist takes it (see markOpening), as a mission's racers get theirs; null without one. */
  get nextOpening(): Opening | null {
    const a = this.attempt;
    const center = this.nextRing;
    const facing = this.nextNormal;
    if (!a || !center || !facing) return null;
    return markOpening(center, facing, a.pipes ? PIPE_BORE : RING_RADIUS, this.opening);
  }

  /** The object nextOpening hands out, refilled at each call. */
  private readonly opening: Opening = { center: new THREE.Vector3(), facing: new THREE.Vector3(), radius: RING_RADIUS };

  /** The rings still standing of a ring course (see eachRing) as bots steer clear of their housings (see Bot.rings), the same objects while they stand; none without one. */
  get rings(): readonly Ring[] {
    const a = this.attempt;
    if (!a?.live || !a.normals.length || a.pipes || a.buoys) return NO_RINGS;
    const from = a.loop ? 0 : a.next;
    const kept = this.standing;
    if (kept.points !== a.points || kept.from !== from) this.standing = { points: a.points, from, rings: a.points.slice(from).map((center, i) => ({ center, facing: a.normals[from + i], radius: RING_RADIUS })) };
    return this.standing.rings;
  }

  /** The rings of `rings` as last handed out, with the points and the first ring they were taken from. */
  private standing: { points: readonly THREE.Vector3[]; from: number; rings: readonly Ring[] } = { points: [], from: 0, rings: [] };

  /** Each ring still standing (see touchesRing) handed to `visit`: its center, facing and opening's radius. */
  eachRing(visit: (center: THREE.Vector3, facing: THREE.Vector3, radius: number) => void) {
    this.markers.eachPipe(visit);
    const a = this.attempt;
    if (!a?.live || !a.normals.length || a.pipes || a.buoys) return;
    for (let i = a.loop ? 0 : a.next; i < a.points.length; i++) visit(a.points[i], a.normals[i], RING_RADIUS);
  }

  /**
   * Whether a ship touches the housings of a ring still standing in a ring course (see
   * touchRing; a course flown once loses the rings passed, a loop keeps them all); moves it out
   * and sets `normal` when it does.
   */
  touchesRing(position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
    // a course of pipes: their walls are what is solid (see Markers.pipe)
    if (this.markers.touchesPipe(position, radius, normal)) return true;
    const a = this.attempt;
    if (!a?.live || !a.normals.length || a.pipes || a.buoys) return false;
    for (let i = a.loop ? 0 : a.next; i < a.points.length; i++) if (touchRing(a.points[i], a.normals[i], RING_RADIUS, position, radius, normal)) return true;
    return false;
  }

  /** A beam of the Host's ended at `end` (see Markers.struck). */
  struck(end: THREE.Vector3) {
    this.markers.struck(end);
  }

  /** Whether a beam meets the barge the drill escorts before `max` (see Markers.bargeRay). */
  bargeRay(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    return this.markers.bargeRay(origin, direction, max);
  }

  /** A raider's shot along a beam: where it meets an ice tug of the convoy before `max`, its harpoon bites that tug (see Markers.hook); whether it did. */
  harpoonAlong(origin: THREE.Vector3, direction: THREE.Vector3, max: number, raider: Ship): boolean {
    const tug = this.markers.convoyRay(origin, direction, max);
    if (tug) this.markers.hook(tug.index, raider);
    return !!tug;
  }

  /** Whether a ship touches a hull the drill set out (see Markers.hauler, Markers.bargeAt): moves it out and sets `normal`. */
  touchesHull(position: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
    return this.markers.touchesHull(position, radius, normal);
  }

  /** How far along a beam a hull the drill set out stops it (see Markers.hullRay). */
  hullRay(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    return this.markers.hullRay(origin, direction, max);
  }

  dispose() {
    this.markers.dispose();
  }

  /**
   * Advances the training; returns the waypoint to mark, if any. Every attempt runs in clear
   * phases, one after the other: what is left to say of the last one (the praise, or why it
   * failed) to its end; then the instruction, to its end; only then the drill's props show up
   * and the drill counts.
   */
  update(ctx: SchoolContext): THREE.Vector3 | null {
    ctx.keepDrift = false;
    ctx.cruise = 0;
    this.big = false;
    // a drill that does not apply is passed over, and on a job flown again its words alone (but
    // the words that take the clone back to its cockpit, see Drill.sceneAfter)
    if (!this.attempt) while (this.index < this.drills.length && (this.drills[this.index].skip?.(ctx) || (this.again && this.drills[this.index].talk && this.drills[this.index].sceneAfter === undefined))) this.index++;
    if (!ctx.speaking && !(ctx.now < this.shownUntil)) this.spoken = null;
    // every drill done: what is left to say in flight is said, then the course or mission is over
    if (this.index >= this.drills.length) {
      this.talk(ctx);
      return null;
    }
    const drill = this.drills[this.index];
    if (!ctx.me.alive) {
      // a death in a group goes back to its first drill, which is said again (see Drill.rewind)
      const rewind = this.attempt && !this.restart ? drill.rewind : undefined;
      if (rewind) {
        this.index = Math.max(0, this.drills.indexOf(rewind.to));
        this.attempt = null;
        this.pending = rewind.line ? [rewind.line] : [];
        drill.leave?.(ctx);
        this.markers.clear();
        return null;
      }
      this.restart = true;
      this.died = true;
      return null;
    }
    // what a mission watches whatever drill it is at (Cold Boot's call to brake)
    this.mission?.watch?.(ctx);
    if (this.pending.length && !this.unsaid) {
      this.unsaid = { lines: this.pending, since: ctx.now };
      this.pending = [];
    }
    if (!this.speak(ctx)) return null;
    // a flying drill begins while the voice still speaks: its lines wait in flight (see talk)
    if (!this.attempt || this.restart) {
      if (ctx.speaking && !drill.flying) return null;
      this.begin(ctx, this.attempt?.rep ?? 0);
      return null;
    }
    const attempt = this.attempt;
    if (!attempt.live) {
      if (ctx.speaking && !drill.flying) return null;
      attempt.live = true;
      // drills that forbid turning measure from the nose as the attempt really starts
      ctx.me.flight.forward(attempt.forward);
      if (drill.autopilot !== undefined && ctx.autopilot !== drill.autopilot) ctx.setAutopilot(drill.autopilot);
      drill.enter?.(ctx, attempt, this.markers);
    }
    ctx.keepDrift = drill.keepsDrift?.(ctx, attempt) ?? false;
    ctx.towDrone = drill.towsDrone ?? false;
    ctx.cruise = drill.cruise ?? 0;
    this.big = drill.bigKeys?.(ctx, attempt) ?? false;
    if (attempt.turned === undefined) attempt.turned = drill.turn?.(ctx, attempt);
    attempt.seconds += ctx.dt;
    this.markers.update(ctx.dt, ctx.field);
    this.talk(ctx, drill, attempt);

    // a drill done counts once the clone has lived through it for SURVIVE seconds: a clone that
    // dies right after (flung into a rock off the hook, say) does the drill again
    if (Number.isNaN(attempt.doneAt)) {
      const verdict = judge(drill, ctx, attempt, this.markers);
      // an attempt begun after a death counts only once its condition has been false: a brake
      // drill begun at rest is no brake (see Attempt.armed)
      if (verdict === true) {
        // a drill that talks is over only once its words are said (see Drill.talks)
        if (attempt.armed && !(drill.talks && this.talking(ctx, drill, attempt))) attempt.doneAt = attempt.seconds;
      } else {
        attempt.armed = true;
        if (verdict) {
          this.pending = [verdict];
          this.restart = true;
          return null;
        }
      }
    }
    // a drill of nothing but words (no keys asked for) counts at once: no clone dies of listening
    if (attempt.seconds - attempt.doneAt >= (drill.keys.length ? SURVIVE : 0)) {
      if (attempt.rep + 1 < (drill.reps ?? 1)) {
        this.begin(ctx, attempt.rep + 1);
      } else {
        drill.leave?.(ctx);
        // the target drone stays with no drill after its own, where a sparring bot could take it for prey
        ctx.removeDrone();
        ctx.clearWreckage();
        this.pending = drill.praise ? [drill.praise] : [];
        // its brief, if the voice never came to it, is only shown: the drill it was for is over
        for (const line of [drill.lead, drill.line]) {
          if (line === undefined || !this.queue.includes(line)) continue;
          this.queue.splice(this.queue.indexOf(line), 1);
          this.hear(line);
        }
        // what the drill had still to tell (and may tell now) is told while the next one is flown
        if (!this.again) for (const aside of drill.asides ?? []) if (!this.toldAsides.has(aside.line) && (aside.when?.(ctx, attempt) ?? true)) this.queueLine(aside.line, true);
        this.markers.clear();
        this.index++;
        this.attempt = null;
      }
      return null;
    }
    this.mark = drill.mark?.(ctx, attempt) ?? '';
    this.warn = drill.warn?.(ctx, attempt) ?? false;
    return drill.waypoint?.(ctx, attempt) ?? null;
  }

  /** Sets up an attempt and says its instruction; the drill's props come once it is said (see update). */
  private begin(ctx: SchoolContext, rep: number) {
    const drill = this.drills[this.index];
    const fresh = !this.attempt || this.attempt.rep !== rep;
    // an attempt begun after the clone's death keeps what the drill keeps of the one before, and
    // counts only once its condition has been false (see Drill.keep, Attempt.armed)
    const died = !fresh && this.died;
    const kept = died && drill.keep ? drill.keep(ctx, this.attempt!) : [];
    this.died = false;
    this.markers.clear();
    ctx.clearWreckage();
    this.attempt = { rep, live: false, seconds: 0, held: 0, forward: ctx.me.flight.forward(), points: [], normals: [], next: 0, track: null, side: NaN, warned: false, usedBrake: false, brakeLetGo: false, reach: 0, jinkSide: 0, jinks: 0, lastShot: 0, lit: false, litAt: -Infinity, count: -1, early: false, doneAt: NaN, swept: 0, told: false, site: new THREE.Vector3(), rigBeams: 0, pipes: false, buoys: false, loop: false, turned: undefined, clockFrom: NaN, taken: 0, kept, armed: !died || !drill.keys.length };
    this.restart = false;
    // the panel keeps the instruction; a repetition without a line of its own just goes on
    const instruction = rep > 0 && drill.repLine ? drill.repLine : drill.line;
    this.line = instruction;
    // a job flown again only shows its lines: the drill starts at once; a flying drill's are said in flight (see talk), its lead first
    const told = fresh && (rep === 0 || !!drill.repLine) && !this.again;
    const lines = [...(told && rep === 0 && drill.lead ? [drill.lead] : []), ...(told && !drill.silent ? [instruction] : [])];
    if (drill.flying) this.queue.unshift(...lines);
    else if (lines.length) this.unsaid = { lines, since: ctx.now };
    // the transcript: lines said in flight as they are said (see talk), the rest now, a line only shown too
    if (fresh) for (const line of drill.flying && lines.length ? [] : lines.length ? lines : drill.silent && !drill.own ? [] : [instruction]) this.hear(line);
  }

  /** Whether the drill still has words to say: the voice busy, lines waiting in flight, or asides of the drill not said yet (see Drill.talks). */
  private talking(ctx: SchoolContext, drill: Drill, attempt: Attempt): boolean {
    return ctx.speaking || !!this.unsaid || this.queue.length > 0 || (!this.again && !!drill.asides?.some((aside) => !this.toldAsides.has(aside.line) && (aside.when?.(ctx, attempt) ?? true)));
  }

  /** A line to say in flight (see talk): after what waits, or (`aside`) once a run. */
  private queueLine(line: string, aside = false) {
    if (aside) this.toldAsides.add(line);
    if (!this.queue.includes(line)) this.queue.push(line);
  }

  /**
   * Says the lines of the drill flown, one at a time, each the moment the voice is free: what waits
   * in flight (a flying drill's lead and line, the asides left of the drill before), then the
   * drill's own asides, each once a run, as soon as it may be said. A voice that cannot speak
   * (still loading, audio not allowed) is waited for UNSAID_PATIENCE seconds; then what waits is
   * only shown and heard in the transcript.
   */
  private talk(ctx: SchoolContext, drill?: Drill, attempt?: Attempt) {
    if (!this.queue.length && drill && attempt && !this.again) {
      const aside = drill.asides?.find((a) => !this.toldAsides.has(a.line) && (a.when?.(ctx, attempt) ?? true));
      if (aside) this.queueLine(aside.line, true);
    }
    if (!this.queue.length || ctx.speaking || this.unsaid) {
      if (!this.queue.length) this.queueSince = NaN;
      return;
    }
    if (Number.isNaN(this.queueSince)) this.queueSince = ctx.now;
    const line = this.queue[0];
    if (ctx.say([line]) || drill?.film) {
      this.spoken = line;
      // a film never waits for a voice: its words stand on the panel at their moment all the same, a word or two long enough to be read
      if (drill?.film) this.shownUntil = ctx.now + FILM_LINE;
    } else if (ctx.now - this.queueSince <= UNSAID_PATIENCE) return;
    this.queue.shift();
    this.queueSince = NaN;
    this.hear(line);
  }

  /** The drill flown now asks for `command` (see Drill.keys). */
  asks(command: Command): boolean {
    return !!this.drills[this.index]?.keys.includes(command);
  }

  /** Lines wait to be said (the voice still loading, or busy with what came before), or a film runs: there is something to skip. */
  get waiting(): boolean {
    return !!this.unsaid || this.pending.length > 0 || this.queue.length > 0 || !!this.drills[this.index]?.film;
  }

  /** The lines of this course or mission so far, in order, each once in a row: the pause menu's transcript. */
  readonly heard: string[] = [];
  private hear(line: string) {
    if (this.heard[this.heard.length - 1] !== line) this.heard.push(line);
  }

  /**
   * The Host skips what is being said (Enter, the gamepad's A, a tap on the panel): the lines
   * waiting to be said are dropped, and a drill of words alone ends once its voice has stopped
   * (the caller stops the voice). Whether anything was waiting.
   */
  skip(): boolean {
    const waiting = this.waiting;
    if (this.unsaid) for (const line of this.unsaid.lines) this.hear(line);
    for (const line of [...this.pending, ...this.queue]) this.hear(line);
    this.unsaid = null;
    this.pending = [];
    this.queue = [];
    this.spoken = null;
    return waiting;
  }

  /**
   * Says the lines of the beginning attempt. Until the voice can speak (still loading, or the
   * browser has not allowed audio yet) the drill waits, so no instruction is lost; after
   * UNSAID_PATIENCE seconds it goes on without.
   */
  private speak(ctx: SchoolContext): boolean {
    const unsaid = this.unsaid;
    if (!unsaid) return true;
    if (ctx.say(unsaid.lines) || ctx.now - unsaid.since > UNSAID_PATIENCE) this.unsaid = null;
    return !this.unsaid;
  }

  /**
   * "Racer 3/5" (a film's name alone), the current line, the keys of the Host's device, in the Host's language. The
   * same object every frame; it only changes with the drill, the line, the device or a key's
   * name on the Host's keyboard (the keys as markup, see controlLabels).
   */
  status(device: Device, carried: readonly Command[] = []): SchoolStatus {
    const index = Math.min(this.index, this.drills.length - 1);
    const shown = this.shown;
    // the line said in flight stands on the panel while it is spoken, then the drill's own again
    const line = this.spoken ?? this.line;
    const gear = shown.carried.length !== carried.length || carried.some((command, i) => shown.carried[i] !== command);
    if (shown.index !== index || shown.line !== line || shown.device !== device || shown.layout !== keyboardLayout.version || shown.status.big !== this.big || gear) {
      shown.index = index;
      shown.line = line;
      shown.device = device;
      shown.layout = keyboardLayout.version;
      shown.carried = [...carried];
      const name = this.course ? t(COURSE_NAMES[this.course]) : t(this.mission?.name ?? '');
      // a film is watched, there are no steps in it to count
      shown.status = {
        step: this.drills[index].film ? name : t('{course} {n}/{total}', { course: name, n: index + 1, total: this.drills.length }),
        text: this.drills[index].own === 'says' && !this.spoken ? t('You: “{line}”', { line: t(line) }) : castOf(line) ? t('{who}: {line}', { who: t(speakerOf(line)!), line: t(line) }) : t(line),
        keys: drillKeys(this.drills[index], !!this.mission, carried).flatMap((command) => controlLabels(device, command)),
        big: this.big,
        thought: this.drills[index].own === 'thinks' && !this.spoken,
        film: !!this.drills[index].film,
      };
    }
    return shown.status;
  }

  /** Until when a film's line stands on the panel at least (the round's clock, s). */
  private shownUntil = 0;

  /** The drill's keys are shown large this frame (see Drill.bigKeys). */
  private big = false;
  private readonly shown = { index: -1, line: '', device: 'keyboard' as Device, layout: -1, carried: [] as Command[], status: { step: '', text: '', keys: [] as string[], big: false } as SchoolStatus };

  /** Who besides Nicole says the current line, if anyone (see castOf): their hologram calls in while it stands. */
  get caller(): Cast | null {
    return castOf(this.spoken ?? this.line);
  }

  get stepIndex() {
    return this.index;
  }
}
