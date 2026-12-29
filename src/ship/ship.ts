import * as THREE from 'three';
import { colliderRadius, type Assets, type ShipType } from '../assets';
import { FlightModel, MAIN_THRUST, METERS_PER_UNIT, OVERDRIVE_SECONDS, overdriveStep, RCS_THRUST, TURN_ACCELERATION } from './flight';
import { firing, NOZZLES, thrustersOf, type Thrusters } from './thrusters';
import { showMagpie, THRUSTER_LAYOUTS } from './models';
import { JOLT_TIME, MASS, type Body } from '../world/bodies';
import { raySphere } from '../world/asteroids';
import { CLOG_LOSS, FINS, REACTOR_WASTE } from '../world/air';
import { ramDamage, type RamZone } from './impact';
import { HULL_LENGTH } from './blow';
import type { Controls } from '../input/input';
import { DRILL_TORPEDOES, ONLINE_LOAD, TORPEDOES } from '../game/torpedoes';
import { packItems, unpackItems } from '../game/items';
import { hasLevels, levelFrom, shapeAt } from './detail';
import { mendedOf, platedOf } from './plating';
import { TORPEDO_SLACK } from '../net/plausible';
import { packLooks, mendedStep, shownLooks, STOCK, unpackLooks, type Looks, type Perks, type UpgradeId } from '../game/hangar';
import { brightGlow, driveLength, FLAMES, FlameLook, MAGPIE_FLAME, STOCK_JET, type FlameLevel } from '../view/flame';
import { NeonLook } from '../view/neon';
import { botTint, TINTS, TROPHY_MARKS } from './tints';
import { cos, exp, hypot, pow, sin } from '../detmath';
import { setFromAxisAngle, slerp } from '../detthree';
import { BURNOUT_DAMAGE, BURNOUT_SECONDS, DriveHeat } from './driveheat';
import { PLUME_CORE, PLUME_REACH, PLUME_SPREAD, PLUME_THROTTLE, plumeReach } from './plume';
import { PlumeLook } from '../view/plume';
import { extremeAfter } from './strainhand';

/** Hull integrity of an intact ship. There are no shields: every hit stays. */
export const MAX_HULL = 100;
/**
 * The ships are heavily armored: a beam from the front or the side only scorches the armor
 * (this many hull points; fifty such hits wreck a ship). The drive is the weak spot.
 */
export const ARMOR_DAMAGE = 2;
/**
 * A beam from behind, within REAR_CONE of the ship's axis, goes into the drive: each hit costs
 * this share of the thrust, and the hit that leaves nothing of it sends the drive's reactor
 * critical, so five hits from behind destroy a ship.
 */
const DRIVE_HIT = 0.2;
/** Half the opening angle of the cone behind a ship from which a beam reaches the drive (rad, 50°). */
const REAR_CONE = 0.87;
const REAR_CONE_COS = cos(REAR_CONE);
/** Damage a beam into the flanks deals to the maneuvering thrusters (0..1), on top of the armor. */
const THRUSTER_HIT = 0.1;
/**
 * A ship whose Host bought them carries nanobots (see Ship.nanobots): NANO_WAIT (s) after the last blow
 * to the drive or the thrusters they begin to mend both, back to whole in NANO_SECONDS (s) from
 * nothing, so nobody flies on with a broken drive for the rest of a life. The hull they leave alone.
 */
export const NANO_WAIT = 10;
export const NANO_SECONDS = 20;
/** Holes a hull keeps at most (four hits from behind); the oldest has vented long since and goes first. */
const MAX_HOLES = 8;
/** Venting from a hole fades with this time constant (s): the compartment runs out of air. */
const VENT_TIME = 2.5;
/**
 * Push of the escaping air right after the hit (units/s², 1 m/s²): a drive compartment's few
 * hundred kilograms of air leaving at up to about 770 m/s give a 60 t hull about that, fading as
 * the compartment empties (a whole hull's air on every hit would push six times as hard).
 */
const VENT_THRUST = 20;
/** Spin the escaping air causes per unit of lever arm (rad/s²); it acts off-center, so the ship tumbles. Scaled with VENT_THRUST: the same air. */
const VENT_SPIN = 1;
/** Rotation kick of the explosive decompression at the moment of the hit (rad/s): the first burst of that air at the hole's lever on a hull some 30 to 37 m long. */
const DECOMPRESSION_KICK = 0.25;
/** The exit hole tears wider than the entry hole and vents more. */
const ENTRY_HOLE = 0.4;
const EXIT_HOLE = 1;

/** Name, type, score, kills and deaths travel at least this often (s), even unchanged. */
const SLOW_STATE_SECONDS = 1;

/** A ship with a nova core pulses this often (Hz). */
const NOVA_PULSE = 2;
/** Freshly spawned ships cannot be damaged for this long (s), long enough to get the bearings; firing ends it early. */
const SPAWN_PROTECTION = 5;

/** The laser heats the ship; the radiators shed the heat into the cold of space. */
export const MAX_HEAT = 100;
const HEAT_PER_SHOT = 20;
/**
 * Plating (an item, see game/items): PLATES plates of ablative composite clamped over the stern,
 * 60 kg each, which burn away as they take a blow instead of the hull: about 0.05 MJ a kilogram,
 * 3 MJ a plate, PLATE_POINTS of the game's hull points (0.75 MJ each). A beam into the drive
 * costs a plate what it costs the armor (2 points), so the two stop four; a torpedo's blast
 * burns through both and the rest goes on into the hull. Armor, not a shield: what a plate cannot
 * take passes on.
 */
export const PLATES = 2;
export const PLATE_POINTS = 4;
/**
 * A repair (an item): its nanobots and the feedstock they mend from (300 kg) make hull, drive
 * and thrusters whole over REPAIR_SECONDS (s), evenly, sealing the holes first; a blow meanwhile
 * still lands.
 */
export const REPAIR_SECONDS = 4;
/**
 * A twin laser (an item) is a second laser module clamped on, with its own radiator and coolant
 * (see game/items, PROBE_LOAD): the two fire in turn, twice as fast, each shot with a whole
 * shot's heat, and its radiator sheds TWIN_RADIATE (heat units a second) more, as much as the
 * ship's own.
 */
const TWIN_RADIATE = 20;
/** What the radiators shed into space (heat units per second, MAX_HEAT the laser's limit), whatever stands around: a shot a second. */
export const RADIATE = 20;
/**
 * The heat sunlight puts into a hull (heat units per second per W/m² of sunlight at the arena,
 * see ArenaProfile.sunlight), by the flux at its distance from the sun: near the Corona's sun
 * (4.2 MW/m²) 30 a second, more than the radiators shed, so out of a shadow (a rock's or the
 * battleship's hull) the laser's heat climbs whether it fires or not and, once the radiators are
 * full, the surplus burns the hull (see Ship.sunExcess); at Earth's distance (1,361 W/m²) a
 * hundredth a second (0.05 % of RADIATE), out at Jupiter and Saturn nothing a radiator notices.
 * A deliberate deviation for the 26th century's coatings and radiators: with today's best white
 * coating (absorbing some 8 %) and radiators at 500 K (3.5 kW/m²), a sunlit square meter takes in
 * about 3 % of what a square meter of radiator sheds at Earth and 100 times it at the Corona; the
 * Games' hulls take in some 60 times less, everywhere alike (README, Heat).
 */
export const SUN_ABSORB = 30 / 4.2e6;
/** An overheated laser stays locked until the ship has cooled down to this. */
export const OVERHEAT_RESUME = 30;
/**
 * The radiators glow with the heat they shed (see models' radiator): from RADIATOR_GLOW of the
 * laser's limit on, dull red, deepening to orange-red at the limit, as hot metal does. The metal
 * follows the heat over RADIATOR_LAG seconds, so a shot's heat warms it instead of flashing it.
 */
const RADIATOR_GLOW = 0.25;
const RADIATOR_LAG = 0.4;
/** Minimum time between two shots (s), so a full bank fires as a quick burst; a twin laser halves it. */
export const LASER_COOLDOWN = 0.18;

/** One standard gravity in units/s² (1 unit = 5 cm). */
export const G = 9.81 / METERS_PER_UNIT;
/**
 * The clone's body under g, whatever pushes its hull: its own engines, the air's lift, a cable, a
 * blow, a coil, a shove, the overdrive; never gravity, which it falls with. A clone is printed
 * for the Games and flies in a seat of gel, and bears far more than a pilot of flesh: above
 * G_TOLERANCE (g) it starts to grey out; at the main drive's full push (13 g) it takes G_ONSET
 * seconds to full strain; beyond HARSH_G (a pull-up at the hardest turn still under it) its gel holds no more blood in its head, and every g
 * beyond counts HARSH_WEIGHT times; below the tolerance it recovers from full strain in
 * G_RECOVERY seconds. Every clone alike, a Host's and a bot's: the strain darkens a Host's screen
 * at its edges; only extreme g, past what a seasoned clone flies through, costs a Host's hands and
 * a bot's aim and reflexes their steadiness (see ship/strainhand).
 */
const G_TOLERANCE = 3;
const G_ONSET = 5;
const G_RECOVERY = 3;
const HARSH_G = 25;
const HARSH_WEIGHT = 4;
/**
 * How a push weighs on the clone by where it comes from, in the ship's frame (its nose along −z):
 * pressed into its seat by the drive (eyeballs in), thrown against its straps by a brake
 * (eyeballs out) or sideways, a push counts as it is; head to foot (a pull-up, a push down),
 * where the blood leaves the head or floods it, it counts a fifth more.
 */
const FELT_IN = 1;
const FELT_OUT = 1;
const FELT_SIDE = 1;
const FELT_UP = 1.2;
/** How hard a push `local` on the hull (units/s², ship space) weighs on the clone, by where it comes from (see FELT_IN), in units/s². */
export function feltLoad(local: THREE.Vector3): number {
  return hypot(local.x * FELT_SIDE, local.y * FELT_UP, local.z * (local.z < 0 ? FELT_IN : FELT_OUT));
}

/** A clone's strain (0..1) after `dt` seconds under a load of `acceleration` (units/s², see feltLoad). */
export function strainAfter(strain: number, acceleration: number, dt: number): number {
  const load = acceleration / G;
  const over = load - G_TOLERANCE + Math.max(0, load - HARSH_G) * (HARSH_WEIGHT - 1);
  const next = load > G_TOLERANCE ? strain + (over / (MAIN_THRUST / G - G_TOLERANCE)) * (dt / G_ONSET) : strain - dt / G_RECOVERY;
  return THREE.MathUtils.clamp(next, 0, 1);
}

const passed = new THREE.Vector3();
const facing = new THREE.Quaternion();
/** Where the clone sits, ahead of the hull's middle along the nose (units, under the canopy: about 15 % of its length, see ship/models): a spin a blow sets swings it round. */
const COCKPIT = new THREE.Vector3(0, 0, -HULL_LENGTH * 0.15);

/**
 * The clone's seat of gel: what it passes on to the clone of a hull's step. Every push on the
 * hull but gravity's, which the clone falls with: its engines' and the air's (the flight model's
 * `felt`), the other outside pulls (the hover field, the air's drag), and whatever changed the
 * hull's speed between its steps, from outside its engines (a cable, a blow, a coil, a shove,
 * the dodge's and the overdrive's pushes), as a jolt it passes on over JOLT_TIME.
 */
export class Seat {
  /** What the clone felt in the last step (units/s², ship space; see feltLoad). */
  readonly felt = new THREE.Vector3();
  /** The hull's velocity and spin as its last step left them (units/s, rad/s in its own axes), or null before the first. */
  private settled: THREE.Vector3 | null = null;
  private readonly spun = new THREE.Vector3();
  /** Speed given to the hull from outside that the seat has not passed on yet (units/s, world space). */
  private readonly jolt = new THREE.Vector3();

  /** A new clone, or one another browser ran: nothing to pass on. */
  reset() {
    this.settled = null;
    this.jolt.set(0, 0, 0);
    this.felt.set(0, 0, 0);
  }

  /**
   * Before a step of `dt` under the outside pulls `pulls` (units/s², gravity's among them; the
   * flight's `fall` alone): takes what came from outside since the last, the hull's change of
   * speed and, at the cockpit (COCKPIT), the swing of a spin a blow set (see ship/blow).
   */
  before(flight: FlightModel, pulls: THREE.Vector3, dt: number) {
    if (this.settled) {
      this.jolt.add(passed.subVectors(flight.velocity, this.settled));
      this.jolt.add(passed.subVectors(flight.angularVelocity, this.spun).cross(COCKPIT).applyQuaternion(flight.orientation));
    }
    this.jolt.addScaledVector(passed.subVectors(pulls, flight.fall), dt);
  }

  /** After the step: what the clone felt in it (units/s², ship space). */
  after(flight: FlightModel, dt: number): THREE.Vector3 {
    (this.settled ??= new THREE.Vector3()).copy(flight.velocity);
    this.spun.copy(flight.angularVelocity);
    if (dt <= 0) return this.felt.set(0, 0, 0);
    passed.copy(this.jolt).multiplyScalar(Math.min(1, dt / JOLT_TIME));
    this.jolt.sub(passed);
    facing.copy(flight.orientation).invert();
    return this.felt.copy(passed.divideScalar(dt).applyQuaternion(facing)).add(flight.felt);
  }
}

/** Ships farther away than this never show as having their nose on another (units, 3 km): the sensors' reach for a lock warning. */
export const LOCK_RANGE = 60000;
/**
 * Silent running: a ship whose drive has not burned (its flame above SILENT_THROTTLE) and which
 * has not fired for SILENT_AFTER seconds shows no heat the sensors pick up from afar. The radar,
 * the HUD's marks, a torpedo's lock and the bots find it only within SILENT_RANGE (units, 1 km;
 * the radar reaches 2.5 km, a lock 3 km); the eye still sees it where nothing hides it.
 *
 * It runs silent on its heat sink: its radiators close, so their warmth no longer shows, and the
 * reactor's waste heat goes into a tank of 2 t of water ice instead, which takes some 1.5 GJ
 * melting and warming to 100 °C (`sink`, in the heat gauge's units: MAX_HEAT is the tank full).
 * With the drive cold the reactor idles (the clone's link, the sensors, the life support, the
 * reactor kept hot) at a twenty-fourth of the waste heat it makes at work (REACTOR_WASTE, which the
 * radiators shed at full, some 300 MW): SINK_FILL a second, some 12.5 MW, full in SINK_SECONDS (two minutes).
 * The laser module keeps its own heat in its own mass: with the radiators closed it sheds
 * nothing. A gun hotter than RADIATOR_GLOW glows on every sensor, so a ship whose gun is that hot
 * keeps its radiators open, cooling it, and shows; it runs silent only once the gun is below it,
 * and stays so with the radiators closed, since it fires no shot while silent. Once the sink
 * is full the ship must vent (see venting): its radiators open, and it shows on every sensor
 * again until they have drawn the sink down to SINK_RESUME, three and a half seconds. Loud, they
 * draw it down as well, beside the laser's heat.
 */
export const SILENT_AFTER = 2;
export const SILENT_THROTTLE = 0.05;
export const SILENT_RANGE = 20000;
export const SINK_FILL = REACTOR_WASTE / 24;
export const SINK_SECONDS = MAX_HEAT / SINK_FILL;
export const SINK_RESUME = 30;

/** Whether the sensors at `from` find `ship` (its line of sight is the caller's): always within SILENT_RANGE, beyond it only while it does not run silent. */
export function detectable(ship: Ship, from: THREE.Vector3, now: number): boolean {
  return !ship.silent(now) || ship.flight.position.distanceTo(from) <= SILENT_RANGE;
}
/** A nose within this many times the other ship's angular radius counts as TRACKED. */
const LOCK_TRACKING = 4;

/**
 * How a ship's nose lies on another ship (`at`, of hit radius `radius`), as the sensors of the
 * other one see it: 2 when its laser would hit now (LOCKED), 1 when the nose is close (TRACKED),
 * 0 otherwise or beyond LOCK_RANGE. Line of sight is the caller's to check. The own lock warning
 * and the bots' sense of a ship on their tail read the same.
 */
export function noseOn(shooter: FlightModel, at: THREE.Vector3, radius: number): 0 | 1 | 2 {
  const line = local.subVectors(at, shooter.position);
  const distance = line.length();
  if (distance > LOCK_RANGE) return 0;
  const angle = shooter.noseAngleTo(line);
  const size = radius / Math.max(distance, 1);
  return angle < size ? 2 : angle < size * LOCK_TRACKING ? 1 : 0;
}

/** Reach of the laser (units, 10 km), far beyond the arena; also the length of the rays that find the shadow of the rocks. */
export const LASER_RANGE = 200000;

/** The first hull on a line (see firstHull), kept: the laser asks once a shot. */
const lineHit = { ship: null as Ship | null, distance: 0 };

/**
 * The first hull a line from `origin` along `direction` (unit length) strikes within `reach`:
 * the living ship whose hit sphere it enters first, `from` left out, and how
 * far along; null for none. A laser's beam ends there, whichever side the ship is on.
 */
export function firstHull(ships: readonly Ship[], from: Ship, origin: THREE.Vector3, direction: THREE.Vector3, reach: number): Readonly<typeof lineHit> | null {
  lineHit.ship = null;
  lineHit.distance = reach;
  for (const ship of ships) {
    if (ship === from || !ship.alive) continue;
    const distance = raySphere(origin, direction, ship.flight.position, ship.radius);
    if (distance === null || distance > lineHit.distance) continue;
    lineHit.ship = ship;
    lineHit.distance = distance;
  }
  return lineHit.ship ? lineHit : null;
}

/** The engine flame slides this far (model units) into the hull at zero thrust. */
const FLAME_RETRACT = 16;
const GLOW_MAX_SCALE = 3;
/** Brightness of the drive glow at idle, as a share of full thrust. */
const GLOW_IDLE = 0.25;
/** The drive light sits this far behind the ship's center (units, 20 m), where the exhaust glows. */
const ENGINE_LIGHT_OFFSET = 400;
/** How bright the neon trim's stripes are to a mirror, times their tint: seen in the battleship's lacquered armor, and in bare polished metal still stripes, never brighter there than on the hull itself. */
const NEON_LIGHT = 2;
/**
 * Beyond these distances from the camera (units) the looks' finest parts are not drawn: the neon
 * trim's racing stripes (2 km, where a 40 cm stripe is far below a pixel and the hull a few pixels long) and
 * the drive flame's jets (4 km; the plume carries the flame's color farther).
 */
const TRIM_SEEN = 40000;
const JET_SEEN = 80000;
/** How much larger the maneuvering thrusters' puffs are drawn a step of the thrusters (more gas a second for their 8 % more push, drawn so it shows). */
const PUFF_STEP = 0.2;
/** Each hull's maneuvering thrusters (see ship/thrusters), where models.ts puts them. */
const THRUSTERS: Record<ShipType, Thrusters> = {
  human: thrustersOf(THRUSTER_LAYOUTS.human),
  alien: thrustersOf(THRUSTER_LAYOUTS.alien),
  sovereign: thrustersOf(THRUSTER_LAYOUTS.sovereign),
  // the campaign's scrap hull is the human interceptor's, thrusters and all
  magpie: thrustersOf(THRUSTER_LAYOUTS.human),
};
/** How fast a nozzle's puff follows its firing (1/s): there at once, gone a little slower, so a flight computer's quick corrections do not flicker. */
const JET_RISE = 40;
const JET_FALL = 14;
/**
 * The dodge (a thruster key tapped twice, LB; a bot's shove): the maneuvering thrusters fire all
 * at once past their rating, at DODGE_THRUST (units/s², 20 g: twice their 10 g, the overload a
 * nozzle bears for a moment) for DODGE_SECONDS (s), sideways or up or down in the ship's own
 * frame: 60 m/s across the flight in 0.31 s, about 9 m aside by its end. Spread over that time the
 * clone feels 20 g against the side of its seat (see Ship.felt), where the same kick at once would
 * be a blow of hundreds; a damaged thruster pushes weaker (see Ship.dodge).
 */
export const DODGE_THRUST = 3924;
export const DODGE_SECONDS = 1200 / DODGE_THRUST;
/**
 * Another browser's ship: the push and turn of its thrusters read from how its velocity and spin
 * changed between two states (see applyState), what pulls and brakes it from outside taken out
 * (see `pull`), shown only above these shares of their full push and turn, so the pull of a rock
 * or the network's rounding does not fire them. Ignored after
 * this long without a state (s).
 */
const REMOTE_PUSH_FLOOR = 0.3;
const REMOTE_TURN_FLOOR = 0.2;
const REMOTE_JETS_HOLD = 0.3;
const firingNow = new Float32Array(NOZZLES);
const jetPush = new THREE.Vector3();

export type Zone = 'reactor' | 'drive' | 'thrusters' | 'armor';
type DamageStatus ='protected' | 'hit' | 'destroyed';

interface EngineParts {
  flame: THREE.Mesh | null;
  flameMaterial: THREE.MeshBasicMaterial | null;
  flameZ: number;
  glows: THREE.Object3D[];
  glowMaterial: THREE.MeshBasicMaterial;
}

interface Hole {
  /** Position in ship space. */
  point: THREE.Vector3;
  /** Direction the air escapes, in ship space. */
  vent: THREE.Vector3;
  size: number;
  at: number;
}

/**
 * A ship as it travels over the network; short keys keep the 15 Hz updates small. Name, type,
 * score, kills, deaths and race progress change rarely: they come along when they changed, at
 * least once a second, and in every state right after a newcomer arrived (see Ship.toState);
 * a state carries all of them or none.
 */
export type ShipState = {
  id: string;
  /** name and ship type */
  n?: string;
  k?: ShipType;
  /** position, velocity, orientation (quaternion), rotation rate in ship space */
  p: number[];
  v: number[];
  q: number[];
  w: number[];
  /** visible drive output */
  th: number;
  a: boolean;
  /** hull, drive and thruster health */
  h: number;
  dr: number;
  tr: number;
  /** score, kills, deaths */
  s?: number;
  ki?: number;
  de?: number;
  /** gates passed in a race, and the second of the round it finished (-1 while racing) */
  g?: number;
  fi?: number;
  /** items held (see packItems) */
  it?: number;
  /** the looks of its upgrades and its radiators' step (see packLooks) */
  lo?: number;
  /** the tint its Host chose, an index into TINTS (see Ship.wish) */
  co?: number;
  /** torpedoes left to its clone: a lead that adopts a bot flies it on with them (see adopt) */
  to?: number;
  /** remaining spawn protection (s) */
  pr: number;
  /** present while its radiators are open by need: its heat sink vents, or its glowing laser cools (see Ship.cool); it shows on every sensor */
  ve?: 1;
};

const force = new THREE.Vector3();
const torque = new THREE.Vector3();
const inverse = new THREE.Quaternion();
const local = new THREE.Vector3();
const offset = new THREE.Vector3();
const spinStep = new THREE.Quaternion();

/** Both ship types share one hit radius, so the skin makes no difference in combat. */
function sharedRadius(assets: Assets): number {
  return Math.max(colliderRadius(assets.ships.human), colliderRadius(assets.ships.alien)) * 0.8;
}

/** What is left of a drive: what rounding leaves of the last hit is nothing. */
const worn = (left: number) => (left > 1e-6 ? left : 0);

export class Ship {
  readonly flight = new FlightModel();
  /** The ship as a body on a rope or in a bump (see world/bodies): its flight, and an interceptor's mass (a drill's ship may weigh less: Scout One, see SchoolContext.spawnDrone). */
  readonly body: Body & { mass: number } = { position: this.flight.position, velocity: this.flight.velocity, mass: MASS.ship };
  /** Where the ship was before this frame's move, for the swept collision test. */
  readonly previous = new THREE.Vector3();
  /** Where the drive's exhaust was laid last frame, and whether the drive was burning then. */
  readonly trailFrom = new THREE.Vector3();
  trailing = false;
  /** Its maneuvering thrusters, and how hard each nozzle puffs now (0..1, eased, see fireJets). */
  readonly nozzles: Thrusters;
  readonly jets = new Float32Array(NOZZLES);
  /** The dodge's kick in ship space (unit length), how long its nozzles still fire (s) and how hard (units/s², see DODGE_THRUST). */
  private readonly kick = new THREE.Vector3();
  private kickLeft = 0;
  private kickThrust = 0;
  /**
   * Who flies the ship, read from its id, which no Host can choose: a bot, a real Host, or
   * nobody (the flight school's target drone). The HUD marks names with it (see view/marks).
   */
  get kind(): 'bot' | 'host' | null {
    if (this.id === 'drone') return null;
    return /^(?:bot\d+|b:|sparring$)/.test(this.id) ? 'bot' : 'host';
  }

  /**
   * Another ship on the same side: bots never hunt it, the seeker never locks on it, a kill of it
   * costs points (see game/friendly). Lasers, torpedoes and novas hurt it as any other.
   */
  allyOf(other: Ship) {
    return other !== this && this.team >= 0 && other.team === this.team;
  }

  readonly root = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly radius: number;
  /** The color of its laser: its tint (see setTint). */
  readonly color = new THREE.Color();
  /** What it is marked in (CSS color, see tints.ts): a Host's tint as the round assigns it, a bot's own, the Sovereign's ivory. */
  tint = '';
  /** The tint its Host chose, an index into TINTS; two Hosts who chose the same one are told apart by assignTints. */
  wish = TINTS.length - 1;
  /** Laser holes; they vent air for a few seconds and spark until the ship respawns. */
  readonly holes: Hole[] = [];
  /** Push and spin from venting air, in ship space, applied in the next update. */
  private readonly ventForce = new THREE.Vector3();
  private readonly ventSpin = new THREE.Vector3();
  /** The turn the air forces on the ship where it lacks a fin (rad/s², pitch, yaw, roll; see world/air, finSpin); zero out of air. */
  readonly finSpin = new THREE.Vector3();

  hull = MAX_HULL;
  /** Torpedoes left (see game/torpedoes); every clone comes with a full load. */
  torpedoes = TORPEDOES;
  /** A ship of a drill other than the Host's (see DRILL_TORPEDOES): every clone of it comes with the drills' lean load. */
  lean = false;
  /** Torpedoes this ship fired with this clone and before, for their ids. */
  torpedoesFired = 0;
  /** Items the clone holds (see game/items): a twin laser, and plating's plates left, the outer one with PLATE_POINTS or less left in it (kept by the browser that runs the ship). */
  twin = false;
  plating = 0;
  plateLeft = PLATE_POINTS;
  /** Seconds a repair's nanobots still mend the ship (see REPAIR_SECONDS). */
  repairLeft = 0;
  /** The clone holds a nova core: it pulses for everyone to see (see pulse). */
  nova = false;
  /** Decoys the clone holds (see game/decoys): lures a torpedo homing on it turns to. */
  decoys = 0;
  private readonly aura: THREE.Sprite;
  /** Its drive's plume as the eye sees it (see view/plume): glowing behind it while the drive burns past PLUME_THROTTLE, as far as it burns. */
  private readonly plume: PlumeLook;
  /** Its plume hidden: the ship the camera rides behind, whose own plume would glow over the whole view, and a ship on show. */
  plumeHidden = false;
  /** Health of the main drive and of the maneuvering thrusters, 0..1. */
  drive = 1;
  thrusters = 1;
  /** What the ship's upgrades make of it (see game/hangar and outfit); stock for bots and other browsers' ships. */
  perks: Perks = STOCK;
  /** The neon trim's racing stripes and their light, the ship's own (see outfit, view/neon). */
  private readonly trim: { group: THREE.Object3D; neon: NeonLook };
  /** The looks another browser last told of this ship (a state's `lo`, see applyState); none yet. */
  private looksTold = -1;
  /** What its hull shows of its upgrades (see outfit). */
  private looks: Looks = { flame: 0, neon: 0, radiators: 0, drive: 0, thrusters: 0, tubes: 0, plating: 0 };
  /** The glowing skins of the radiator fins bolted on (see models, boltOns), glowing with the radiators. */
  private readonly radiatorExtras: THREE.Mesh[] = [];
  /** The color the trim burns in (see setTint). */
  private readonly neonTint = new THREE.Color();
  /** The jets of the drive flame's look (see outfit, view/flame). */
  private readonly flame: FlameLook;
  /** Whether the camera is near enough for the trim's stripes and the flame's jets (see seenFrom). */
  private trimSeen = true;
  private jetSeen = true;
  heat = 0;
  overheated = false;
  /** When it last burned its drive or fired (game time, s), as every browser sees it: since SILENT_AFTER it runs silent (see silent). */
  loudAt = -Infinity;
  /** Its heat sink (see SINK_SECONDS), of MAX_HEAT, kept by the browser that runs it; whether it ran full while it ran silent and vents until it is down to SINK_RESUME, seen by every sensor (its browser tells the others with its state). */
  sink = 0;
  venting = false;
  /** The radiators' skin and how hot it glows, 0..1 of the laser's limit (see radiate). */
  private readonly radiators: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private glow = 0;
  /** The clone's g-force strain, 0..1 (see strainAfter), from all it feels (see Seat). */
  strain = 0;
  /** How hard extreme g bites on the clone's hands and aim, 0..1 (see ship/strainhand, extremeAfter). */
  extreme = 0;
  /** The clone's seat, which passes on to it every push on the hull but gravity's (see Seat). */
  readonly seat = new Seat();
  /** Game time until which the main drive cools down after an overdrive. */
  private driveOfflineUntil = 0;
  /** When its overdrive can fire again (game time, s), and the drive's heat gauge of a race's boost (see ship/driveheat); kept by the browser that runs it. */
  overdriveReadyAt = 0;
  readonly driveHeat = new DriveHeat();
  /** An overdrive's shove under way (see flight's overdriveStep): what is left of it (units/s), the seconds it still takes, and the speed it never takes the ship past (units/s; a race's boost, see Helm.shove in game/helm). */
  readonly overdrivePending = new THREE.Vector3();
  overdriveLeft = 0;
  overdriveCap = Infinity;
  /** Shots fired, so the muzzles alternate per ship. */
  private shots = 0;
  /** The rarely changing part of the state as last sent, and when (see toState). */
  private slowSent = '';
  private slowSentAt = -Infinity;
  /** Set by the game: an asteroid blocks the sun, or the clouds above it in a planet's air. */
  inShadow = false;
  /** Set by the game: the sunlight at the arena (W/m², see ArenaProfile.sunlight). */
  sunlight = 0;
  /** Whether the nanobots are mending the drive and the thrusters now (see nanobots); when they were last hurt, and what they were last step. */
  mending = false;
  private hurtAt = -Infinity;
  private driveBefore = 1;
  private thrustersBefore = 1;
  /** How far a planet's clouds have clogged the radiators, 0 clean to 1 through (see world/air, clogging); kept by the browser that runs the ship. */
  clog = 0;

  /** The heat sunlight puts into the hull per second where the ship is now (heat units/s): none in a shadow (see SUN_ABSORB). */
  get sunHeat() {
    return this.inShadow ? 0 : this.sunlight * SUN_ABSORB;
  }

  /** The heat the radiators could shed per second into space (heat units/s), less as far as they are clogged. */
  private get radiating() {
    return (RADIATE * this.perks.cooling + (this.twin ? TWIN_RADIATE : 0)) * (1 - CLOG_LOSS * this.clog);
  }

  /** How much heat the radiators shed per second where the ship is now (heat units/s, MAX_HEAT the laser's limit): what they radiate less the sunlight they take in, less as far as they are clogged. */
  get cooling() {
    return Math.max(0, this.radiating - this.sunHeat);
  }

  /** The sunlight's heat the radiators cannot shed (heat units/s, see sunHeat): it fills them and, once they are full, burns the hull (see world/air, airBurn); the Corona's sun only. */
  get sunExcess() {
    return Math.max(0, this.sunHeat - this.radiating);
  }
  alive = true;
  /** From when (game time) a Host whose browser fell silent is out of the standings (see ABSENT_SECONDS in net/online); Infinity while it sends. */
  absentAt = Infinity;
  score = 0;
  kills = 0;
  deaths = 0;
  /** Gates passed in a race, and the second of the round it crossed the finish (-1 while it races). */
  gates = 0;
  finish = -1;
  /** The lap in which it left a gate out, its one skip of that lap (see canSkip in game/race; -1 before any); kept by the browser that runs it. */
  skipLap = -1;
  /** Its way through a track's branches (see Course.branches in game/race), kept by the browser that runs it. */
  ways = 0;
  respawnAt = 0;
  protectedUntil = 0;
  /** The ship that shoved this one last (a ram, a kick into its side), and when (game time): its crash soon after is that ship's knockout. */
  shovedBy: Ship | null = null;
  shovedAt = -Infinity;
  /** Time the ship left the arena, or null while inside. */
  outsideSince: number | null = null;
  /** The ship's side, set by the game in a round of teams (see game/flags); -1 when every clone fights for itself. */
  team = -1;
  /** Peer that simulates this ship in an online tournament; null when this browser does. */
  owner: string | null = null;
  /** The drive's light on nearby rocks, lent by the game from a fixed pool (see Roster.lend). */
  engineLight: THREE.PointLight | null = null;
  /**
   * How far the last step set this browser's prediction of a ship another peer simulates right
   * (units), beyond its flight: a cable to it takes that jump as no cut (see Cable.follow). 0 for
   * a ship this browser runs.
   */
  corrected = 0;

  /**
   * What pulls and brakes a ship another peer simulates from outside where it is (units/s²: the
   * field's gravity, an air's drag), set by the game every frame, so the push its thrusters are
   * read with leaves it out (see readThrusters).
   */
  readonly pull = new THREE.Vector3();
  /** Last state received for a ship another peer simulates, and when it arrived. */
  private readonly remote = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    orientation: new THREE.Quaternion(),
    spin: new THREE.Vector3(),
    at: 0,
    /** whether the owner reported a living clone; `alive` also goes false while the owner is silent */
    alive: false,
  };

  /** Whether the clone died: for a ship another peer simulates only once its owner said so, not while the owner is silent. */
  get died(): boolean {
    return !this.alive && (this.owner === null || !this.remote.alive);
  }
  private lastShotAt = -Infinity;
  /**
   * Fire held from before is ignored until it is let go: a fresh clone does not shoot (and end
   * its spawn protection) because fire is still down, and a nova core goes off on the next press.
   */
  private triggerHeld = false;
  private readonly engine: EngineParts;
  /** The materials this ship made or copied for itself, freed with it (see dispose). */
  private readonly ownMaterials: THREE.Material[] = [];
  private flameTime = 0;
  private readonly frames: THREE.Texture[];
  /** The hull's meshes with their whole shapes, and the level of detail they are drawn at (see ship/detail). */
  private readonly shapes: { mesh: THREE.Mesh; whole: THREE.BufferGeometry }[] = [];
  private level = 0;
  /** The glow at the nozzles of a stock drive (see outfit). */
  private readonly stockGlow: THREE.Texture;

  constructor(
    readonly id: string,
    public name: string,
    readonly type: ShipType,
    assets: Assets,
    readonly isLocal: boolean,
  ) {
    this.model = assets.ships[type].clone(true);
    this.nozzles = THRUSTERS[type];
    // Materials are shared between clones; the engine flame and the trim's light animate their own copies.
    const neon = new NeonLook();
    this.ownMaterials.push(neon.material);
    const own = <M extends THREE.Material>(material: M): M => (this.ownMaterials.push(material), material);
    this.model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (o.name.toLowerCase().startsWith('drive')) o.material = own((o.material as THREE.Material).clone());
      if (o.name === 'trimLight') o.material = neon.material;
      if (o.name === 'radiator') o.material = own((o.material as THREE.Material).clone());
      o.castShadow = o.receiveShadow = !(o.material as THREE.Material).transparent;
      if (hasLevels(o.geometry)) this.shapes.push({ mesh: o, whole: o.geometry });
    });
    this.trim = { group: this.model.getObjectByName('trim')!, neon };
    this.flame = new FlameLook(this.model.userData.nozzles ?? []);
    own(this.flame.mesh.material as THREE.Material);
    this.model.add(this.flame.mesh);
    this.radiators = this.model.getObjectByName('radiator') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    // the bolted-on fins' skins glow as the radiators do, in their very material
    this.model.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name === 'radiatorExtra') {
        o.material = this.radiators.material;
        o.visible = o.castShadow = o.receiveShadow = false;
        this.radiatorExtras.push(o);
      }
    });
    this.radius = sharedRadius(assets);
    this.frames = assets.textures.flameFrames;
    this.stockGlow = assets.textures.glow;
    this.setTint(this.kind === 'host' ? TINTS[this.wish].hex : botTint(name));
    this.root.add(this.model);
    this.engine = this.findEngine(assets.textures.glow);
    this.root.name = 'ship:' + id;
    this.aura = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: assets.textures.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })));
    this.aura.visible = false;
    this.root.add(this.aura);
    const stern = this.radius * 0.5;
    this.plume = new PlumeLook(PLUME_REACH - stern, PLUME_SPREAD, PLUME_CORE, this.radius * 0.6 + stern * PLUME_SPREAD, FLAMES[0].plume);
    own(this.plume.mesh.material as THREE.Material);
    own(this.engine.glowMaterial);
    this.plume.mesh.position.z = stern;
    this.root.add(this.plume.mesh);
  }

  /**
   * Frees what the GPU holds for this ship alone once it has left the scene for good (see
   * Roster.remove): the materials it made or copied for itself (the trim's neon, the flame's
   * jets, the plume, the drives', the radiators', the nozzles' glow, the nova core's aura). The
   * hull's meshes, the jets' and plume's geometries and every texture are shared with the other
   * ships of their kind and stay.
   */
  dispose() {
    for (const material of this.ownMaterials) material.dispose();
  }

  /** The Sovereign, the President's gift: marked in its own ivory and gold, which no Host can pick. */
  get sovereign() {
    return this.type === 'sovereign';
  }

  /** A trophy's mark (the Sovereign's ivory and gold, the Magpie's chalk white and shimmer, see TROPHY_MARKS), which no Host can pick; null for every other ship. */
  get trophy(): { tint: string; glow: string } | null {
    return TROPHY_MARKS[this.type] ?? null;
  }

  /** Marks the ship in a tint (a Host's in the round, see Roster.tint); a trophy always wears its own. */
  setTint(hex: string) {
    const tint = this.trophy?.tint ?? hex;
    if (tint === this.tint) return;
    this.tint = tint;
    this.color.set(tint);
    // the neon trim burns in the pilot's tint, a trophy's in its glow (the Sovereign's gold, the Magpie's shimmer)
    this.neonTint.set(this.trophy?.glow ?? tint);
    this.trim.neon.wear(this.looks.neon, this.neonTint, this.perks.magpie);
  }

  /** How the drive burns by the flame's look (see view/flame): its colors for the plume, the trail and the thrusters' puffs; a stock look on an upgraded main drive burns its jet in the stock flame's color (STOCK_JET). */
  get flameLook(): FlameLevel {
    if (this.perks.magpie) return MAGPIE_FLAME;
    return this.looks.flame === 0 && this.looks.drive > 0 ? STOCK_JET : FLAMES[this.looks.flame];
  }

  /** Its drive's light as a mirror shows it (see view/shipmirror): how hard it burned in the last picture and in which color. */
  readonly driveLight = { burn: 0, color: new THREE.Color() };
  /** The light of the neon trim's stripes as a mirror takes it (NEON_LIGHT times its tint), black without any (see view/shipmirror). */
  readonly neonLight = new THREE.Color(0);

  /** How large the maneuvering thrusters' puffs are drawn by the thrusters' step (more gas a second): a fifth larger a step. */
  get puffScale(): number {
    return 1 + PUFF_STEP * this.looks.thrusters;
  }

  /**
   * The meshes of the hull an upgrade changes, for the hangar to point at (see view/showcase,
   * highlight): the radiators' skin and the fins of their step (the first step's where none are
   * fitted yet), the thrusters' clusters, the drives' bells, the tube rack of its step (the first's
   * where none is), the hull's coats as it shows them for the plating (an interceptor's those it renews), the stripes; none of the trimmings a hull does
   * not take (the Sovereign's).
   */
  partsOf(upgrade: UpgradeId): THREE.Mesh[] {
    const plain = this.type === 'sovereign';
    const named = (...names: string[]) => names.flatMap((name) => this.model.getObjectsByProperty('name', name)).flatMap((o) => (o instanceof THREE.Mesh ? [o] : o.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh)));
    switch (upgrade) {
      case 'radiators':
        return named('radiator', ...(plain ? [] : [`radiators${Math.max(1, this.looks.radiators)}`]));
      case 'thrusters':
        return named('markThrusters');
      case 'drive':
      case 'flame':
        return named('markBells');
      case 'tubes':
        return plain ? [] : named(`pods${Math.max(1, this.looks.tubes)}`);
      case 'plating': {
        // the coats as the hull shows them: the scrap hull's or the Magpie's, the panels on its flank once fitted;
        // of an interceptor's, the coats whose plates it renews (see ship/plating), a trophy's all of them
        const hull = named(`${this.type === 'magpie' ? 'human' : this.type}Hull`, 'panels', 'magpie').filter((mesh) => this.shows(mesh));
        const plated = hull.filter((mesh) => platedOf(mesh.material));
        return plated.length ? plated : hull;
      }
      case 'neon':
        return plain ? [] : named('trimLight');
    }
  }

  /** The step of the plating its hull shows (see outfit, ship/plating). */
  get platingShown() {
    return this.looks.plating;
  }

  /** Whether a part of the hull is shown: it and everything it hangs on in the model visible. */
  private shows(part: THREE.Object3D) {
    for (let o: THREE.Object3D | null = part; o && o !== this.model; o = o.parent) if (!o.visible) return false;
    return true;
  }

  /**
   * Leaves out the looks' finest parts while the camera at `camera` is too far to see them (see
   * TRIM_SEEN, JET_SEEN), and draws the hull no finer than the picture shows it, where a unit at a
   * distance of one unit is `sharp` pixels long (see ship/detail).
   */
  seenFrom(camera: THREE.Vector3, sharp: number) {
    const distance = this.root.position.distanceToSquared(camera);
    this.trimSeen = distance < TRIM_SEEN * TRIM_SEEN;
    this.jetSeen = distance < JET_SEEN * JET_SEEN;
    this.trim.group.visible = this.looks.neon > 0 && this.trimSeen;
    const level = levelFrom(Math.sqrt(distance), sharp, this.level);
    if (level === this.level) return;
    this.level = level;
    for (const { mesh, whole } of this.shapes) mesh.geometry = shapeAt(whole, level);
  }

  /**
   * Fits the ship with its upgrades: how it flies and fights (read where they act), and what its
   * hull shows of them (see hangar, shownLooks): the drive flame's look, the neon trim's racing
   * stripes, the radiator fins and the tube racks bolted on, the plates the plating renews (see
   * ship/plating), the jet and the plume as long as the main drive's step makes them.
   */
  outfit(perks: Perks) {
    this.perks = perks;
    // Pim's welds, on the one hull that carries them (see models, welds)
    const patches = this.model.getObjectByName('patches');
    if (patches) patches.visible = perks.patched;
    // the scout's old livery under the depot's grey, once Pim has ground it off (see models, oldLivery)
    const livery = this.model.getObjectByName('livery');
    if (livery) livery.visible = perks.stripped;
    // the armor panels welded over the bare left flank, once fitted (see models, flankPanels)
    const panels = this.model.getObjectByName('panels');
    if (panels) panels.visible = !perks.bareFlank;
    // the left fin Colateral Cola welds on, once fitted (see models, colaFin)
    const fin = this.model.getObjectByName('colaFin');
    if (fin) fin.visible = perks.fins >= FINS;
    // the hull in its last stage, the Magpie, over all of it (see models, magpieHull)
    showMagpie(this.model, perks.magpie);
    const looks = (this.looks = shownLooks(this.type, perks));
    // the drive flame's look: its jets, the glow at the nozzles (a plain light on an upgraded
    // drive, so its tint shows), the plume (see view/flame), the plume as long as the drive's
    // push makes it (see ship/plume)
    const flame = this.flameLook;
    this.flame.wear(flame);
    this.plume.tint(flame.plume);
    this.plume.mesh.scale.setScalar(plumeReach(perks.drive) / PLUME_REACH);
    const { glowMaterial } = this.engine;
    const glowMap = flame !== FLAMES[0] ? brightGlow() : this.stockGlow;
    if (glowMaterial.map !== glowMap) {
      glowMaterial.map = glowMap;
      glowMaterial.needsUpdate = true;
    }
    // the neon trim: the racing stripes of the step, in the pilot's tint
    this.trim.group.visible = looks.neon > 0 && this.trimSeen;
    this.trim.neon.wear(looks.neon, this.neonTint, perks.magpie);
    // the plating mends the hull (see ship/armor, HURT) and renews its plates: each coat's shape
    // and material of the step (a hologram's light stays)
    const mend = mendedStep(this.type, perks);
    for (const shape of this.shapes) {
      shape.whole = mendedOf(shape.mesh.material)?.(mend) ?? shape.whole;
      shape.mesh.geometry = shapeAt(shape.whole, this.level);
    }
    this.model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const plated = platedOf(o.material);
      if (plated) o.material = plated.steps[looks.plating];
    });
    // the bolt-ons: the radiator fins and the tube rack of their steps (see models, boltOns)
    for (let step = 1; step <= 3; step++) {
      const fins = this.model.getObjectByName(`radiators${step}`);
      if (fins) fins.visible = looks.radiators === step;
      const rack = this.model.getObjectByName(`pods${step}`);
      if (rack) rack.visible = looks.tubes === step;
    }
  }

  /** The drive burning at a throttle without flying anywhere, and the radiators as warm as `warmth` of the laser's limit, for a ship on show (see view/showcase). */
  idle(dt: number, throttle: number, warmth: number) {
    this.flight.throttle = throttle;
    this.plumeHidden = true;
    this.animateEngine(dt);
    this.heat = warmth * MAX_HEAT;
    this.radiate(dt);
  }

  /** The glow of a nova core: it pulses and runs through every color, so everyone sees who holds it. */
  pulse(now: number) {
    this.aura.visible = this.nova && this.alive;
    if (!this.aura.visible) return;
    const beat = 0.5 + 0.5 * sin(now * NOVA_PULSE * Math.PI * 2);
    this.aura.scale.setScalar(this.radius * (5 + 3 * beat));
    this.aura.material.color.setHSL((now * 0.4) % 1, 1, 0.5).multiplyScalar(1.5 + 2 * beat);
  }

  private findEngine(glowTexture: THREE.Texture): EngineParts {
    let flame: THREE.Mesh | null = null;
    const glows: THREE.Object3D[] = [];
    this.model.traverse((o) => {
      const name = o.name.toLowerCase();
      if (name.startsWith('drive') && o instanceof THREE.Mesh) flame = o;
      if (name.includes('glow')) glows.push(o);
    });
    // The glow texture is baked onto black, so additive blending leaves no visible quad edges;
    // added light sums the same in any order, so one pass draws both faces.
    const glowMaterial = new THREE.MeshBasicMaterial({
      map: glowTexture,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    for (const glow of glows) if (glow instanceof THREE.Mesh) glow.material = glowMaterial;
    const flameMesh = flame as THREE.Mesh | null;
    return {
      flame: flameMesh,
      flameMaterial: flameMesh ? (flameMesh.material as THREE.MeshBasicMaterial) : null,
      flameZ: flameMesh ? flameMesh.position.z : 0,
      glows,
      glowMaterial,
    };
  }

  spawn(position: THREE.Vector3, orientation: THREE.Quaternion, now: number) {
    this.trailing = false;
    this.jets.fill(0);
    this.kickLeft = 0;
    this.protectedUntil = now + SPAWN_PROTECTION;
    // a fresh clone's ship is warm from the printer's bay
    this.loudAt = now;
    this.flight.reset(position, orientation);
    // the move to the spawn point is no flight: collisions and gates do not sweep along it
    this.previous.copy(position);
    this.holdTrigger();
    // a fresh ship from the depot, whole at once
    this.hull = MAX_HULL;
    this.drive = this.thrusters = 1;
    this.holes.length = 0;
    this.torpedoes = (this.lean ? DRILL_TORPEDOES : TORPEDOES) + this.perks.torpedoes;
    this.twin = false;
    this.plating = 0;
    this.plateLeft = PLATE_POINTS;
    this.repairLeft = 0;
    this.nova = false;
    this.decoys = 0;
    this.heat = 0;
    this.venting = false;
    this.sink = 0;
    this.clog = 0;
    this.mending = false;
    this.hurtAt = -Infinity;
    this.driveBefore = this.thrustersBefore = 1;
    this.glow = 0;
    this.overheated = false;
    this.strain = 0;
    this.extreme = 0;
    this.seat.reset();
    this.overdrivePending.set(0, 0, 0);
    this.overdriveLeft = 0;
    // the new ship has its own charge, full: nothing of the lost one's wait goes over
    this.overdriveReadyAt = 0;
    this.driveOfflineUntil = 0;
    this.driveHeat.reset();
    this.shovedBy = null;
    this.alive = true;
    this.outsideSince = null;
    this.root.visible = true;
    this.syncTransform();
  }

  /** Ignores fire until it is let go (see triggerHeld). */
  holdTrigger() {
    this.triggerHeld = true;
  }

  /** Whether fire is ignored until the trigger is let go (a fresh clone's, a nova core just taken: see holdTrigger). */
  get mustRelease(): boolean {
    return this.triggerHeld;
  }

  /**
   * Takes over a ship another peer ran, as its last state left it (moved on by its velocity):
   * score, kills, deaths, damage, the torpedoes and decoys its clone has left (each up to what
   * the other browsers allow a ship they never saw) and whether its clone lives. A new lead
   * browser adopts the bots of the one before it this way. Whether a racer spent the skip of its
   * lap only the browser that ran it knew (see canSkip in game/race): the skip of `lap` counts as
   * spent (-1 outside a race), so it never leaves two gates out in one lap.
   */
  adopt(from: Ship, now: number, lap = -1) {
    const r = from.remote;
    this.flight.reset(local.copy(r.position).addScaledVector(r.velocity, Math.max(0, now - r.at)), r.orientation);
    this.flight.velocity.copy(r.velocity);
    this.flight.angularVelocity.copy(r.spin);
    this.hull = from.hull;
    this.drive = from.drive;
    this.thrusters = from.thrusters;
    this.protectedUntil = from.protectedUntil;
    this.score = from.score;
    this.kills = from.kills;
    this.deaths = from.deaths;
    this.twin = from.twin;
    this.plating = from.plating;
    this.plateLeft = from.plateLeft;
    this.repairLeft = from.repairLeft;
    this.sink = from.sink;
    this.nova = from.nova;
    // no more than a fresh clone's load: to the other browsers it is a ship never seen, and
    // they count its launches against that load (see Plausibility.torpedo)
    this.torpedoes = Math.min(from.torpedoes, ONLINE_LOAD);
    // their drops counted against the slack alone (see Plausibility.decoy)
    this.decoys = Math.min(from.decoys, TORPEDO_SLACK);
    this.skipLap = lap;
    this.gates = from.gates;
    this.finish = from.finish;
    this.alive = r.alive;
    this.root.visible = r.alive;
    this.syncTransform();
  }

  /**
   * The ship's state as it travels over the network; `full` adds name, type, score, kills
   * and deaths, which otherwise come along only when they changed or a second has passed.
   */
  toState(now: number, full = false): ShipState {
    const f = this.flight;
    const round = (v: { toArray(): number[] }, digits = 0) => v.toArray().map((x) => +x.toFixed(digits));
    const items = packItems(this.twin, this.plating, this.nova, this.decoys);
    const slow = `${this.name}|${this.type}|${this.score}|${this.kills}|${this.deaths}|${this.gates}|${this.finish}|${items}|${this.wish}|${this.torpedoes}`;
    const withSlow = full || slow !== this.slowSent || now - this.slowSentAt >= SLOW_STATE_SECONDS;
    if (withSlow) {
      this.slowSent = slow;
      this.slowSentAt = now;
    }
    return {
      id: this.id,
      ...(withSlow ? { n: this.name, k: this.type, s: this.score, ki: this.kills, de: this.deaths, g: this.gates, fi: this.finish, it: items, lo: packLooks(this.perks), co: this.wish, to: this.torpedoes } : {}),
      p: round(f.position),
      v: round(f.velocity, 1),
      q: round(f.orientation, 4),
      w: round(f.angularVelocity, 3),
      th: +f.throttle.toFixed(2),
      a: this.alive,
      h: Math.round(this.hull),
      dr: +this.drive.toFixed(2),
      tr: +this.thrusters.toFixed(2),
      pr:+Math.max(0, this.protectedUntil - now).toFixed(1),
      ...(this.venting || this.heat > MAX_HEAT * RADIATOR_GLOW ? { ve: 1 as const } : {}),
    };
  }

  /** Takes over the state another peer sent for its ship. */
  applyState(state: ShipState, now: number) {
    const r = this.remote;
    this.readThrusters(state, now - r.at);
    r.position.fromArray(state.p);
    r.velocity.fromArray(state.v);
    r.orientation.fromArray(state.q).normalize();
    r.spin.fromArray(state.w);
    r.at = now;
    this.absentAt = Infinity;
    r.alive = state.a;
    this.flight.velocity.copy(r.velocity);
    this.flight.throttle = state.th;
    // its flame seen: loud (see silent)
    if (state.th > SILENT_THROTTLE) this.loudAt = now;
    // its heat sink venting: loud too
    this.venting = state.ve === 1;
    if (this.venting) this.loudAt = now;
    this.hull = state.h;
    this.drive = state.dr;
    this.thrusters = state.tr;
    this.protectedUntil = now + state.pr;
    if (state.n !== undefined) {
      this.name = state.n;
      this.score = state.s!;
      this.kills = state.ki!;
      this.deaths = state.de!;
      this.gates = state.g!;
      this.finish = state.fi!;
      ({ twin: this.twin, plating: this.plating, nova: this.nova, decoys: this.decoys } = unpackItems(state.it!));
      // another browser's ship shows the looks of its upgrades and heats in the air with its
      // radiators; how it flies is that browser's
      // (its hull's looks with them: the Magpie in its last stage, see hangar, hullLooks)
      // fitted again only when the looks it tells change, never on a state that repeats them
      if (state.lo !== this.looksTold) {
        this.looksTold = state.lo!;
        this.outfit(unpackLooks(state.lo!, this.type));
      }
      // the tint it chose; which one it flies in, the round decides (see Roster.tint)
      this.wish = state.co!;
      this.torpedoes = state.to!;
    }
    if (state.a && !this.alive) {
      // the owner booted a new clone
      this.alive = true;
      this.heat = 0;
      this.venting = false;
      this.sink = 0;
      this.glow = 0;
      this.holes.length = 0;
      this.root.visible = true;
      this.flight.position.copy(r.position);
      this.flight.orientation.copy(r.orientation);
    } else if (!state.a && this.alive) {
      this.alive = false;
      this.root.visible = false;
    }
  }

  /**
   * Another browser's ship, as far as its states show it: its thrusters' push (what changed its
   * velocity besides the drive along the nose and the pull from outside) and turn (what changed its spin) over the `dt`
   * since the last state, as shares of their full push and turn, into its flight's rcs and
   * turnThrust for the puffs (see fireJets). A fresh clone or a long gap shows nothing.
   */
  private readThrusters(state: ShipState, dt: number) {
    const f = this.flight;
    f.rcs.set(0, 0, 0);
    f.turnThrust.set(0, 0, 0);
    if (!this.alive || !state.a || dt < 0.01 || dt > REMOTE_JETS_HOLD) return;
    const r = this.remote;
    f.toLocalDirection(jetPush.fromArray(state.v).sub(r.velocity).divideScalar(dt).sub(this.pull), f.rcs);
    f.rcs.z += MAIN_THRUST * state.th;
    f.rcs.divideScalar(RCS_THRUST);
    if (f.rcs.length() < REMOTE_PUSH_FLOOR) f.rcs.set(0, 0, 0);
    f.rcs.clampLength(0, 1);
    jetPush.fromArray(state.w).sub(r.spin).divideScalar(dt * TURN_ACCELERATION);
    for (let k = 0; k < 3; k++) {
      const share = jetPush.getComponent(k);
      f.turnThrust.setComponent(k, Math.abs(share) < REMOTE_TURN_FLOOR ? 0 : THREE.MathUtils.clamp(share, -1, 1));
    }
  }

  /**
   * The dodge's kick (see DODGE_THRUST) in ship space: its nozzles fire at overload for
   * DODGE_SECONDS, a damaged thruster weaker. On a ship this browser runs it pushes the hull (see
   * dodgeStep); on another browser's it only fires the nozzles.
   */
  kickJets(direction: THREE.Vector3) {
    this.kick.copy(direction).normalize();
    this.kickLeft = DODGE_SECONDS;
    this.kickThrust = DODGE_THRUST * (0.25 + 0.75 * this.thrusters);
  }

  /** One step of `dt` of an overdrive's shove under way: it reaches the hull over its seconds (see flight's overdriveStep), never past its cap. */
  shoveStep(dt: number) {
    if (this.overdriveLeft <= 0) return;
    this.overdriveLeft = overdriveStep(this.flight.velocity, this.overdrivePending, this.overdriveLeft, dt);
    if (this.flight.velocity.length() > this.overdriveCap) this.flight.velocity.setLength(this.overdriveCap);
  }

  /** One step of `dt` of a dodge under way: its push along the kick in the ship's frame as it turns now. */
  dodgeStep(dt: number) {
    if (this.kickLeft <= 0 || this.owner !== null) return;
    const share = Math.min(dt, this.kickLeft);
    this.flight.velocity.addScaledVector(jetPush.copy(this.kick).applyQuaternion(this.flight.orientation), this.kickThrust * share);
  }

  /** Whether a dodge is still under way (its nozzles firing). */
  get dodging(): boolean {
    return this.kickLeft > 0;
  }

  /**
   * Eases each nozzle's puff towards how hard it fires for the flight's thruster push and turn
   * (see ship/thrusters), the dodge's kick on top. Another browser's ship holds what its last
   * state showed only for a moment. Only looks: the flight model reckons with push and turn.
   */
  fireJets(dt: number, now: number) {
    const f = this.flight;
    if (this.owner !== null && now - this.remote.at > REMOTE_JETS_HOLD) {
      f.rcs.set(0, 0, 0);
      f.turnThrust.set(0, 0, 0);
    }
    jetPush.copy(f.rcs);
    if (this.kickLeft > 0) {
      this.kickLeft -= dt;
      jetPush.add(this.kick).clampLength(0, 1);
    }
    firing(this.nozzles, jetPush, f.turnThrust, firingNow);
    for (let i = 0; i < NOZZLES; i++) {
      const target = this.alive ? firingNow[i] : 0;
      this.jets[i] += (target - this.jets[i]) * (1 - exp(-(target > this.jets[i] ? JET_RISE : JET_FALL) * dt));
    }
  }

  /**
   * Moves a ship another peer simulates: Newtonian prediction from the last state (a ship
   * without thrust flies straight on), blended in smoothly so corrections do not jump.
   */
  updateRemote(dt: number, now: number) {
    // its clone's body is that peer's; run here again (a bot adopted), it feels from then on
    this.seat.reset();
    if (!this.alive) {
      if (this.engineLight) this.engineLight.intensity = 0;
      return;
    }
    if (!this.silent(now)) this.heat = Math.max(0, this.heat - this.cooling * dt);
    const r = this.remote;
    const age = Math.min(now - r.at, 1);
    local.copy(r.position).addScaledVector(r.velocity, age);
    const blend = 1 - exp(-12 * dt);
    const spin = r.spin.length();
    // the shown ship moves and turns on as predicted first, and the blend only takes out the
    // correction; so it is drawn where the prediction says, not a stretch of travel behind
    this.flight.position.addScaledVector(r.velocity, dt);
    if (spin > 1e-6) this.flight.orientation.multiply(setFromAxisAngle(spinStep, offset.copy(r.spin).divideScalar(spin), spin * dt));
    const gap = this.flight.position.distanceTo(local);
    if (gap > 4000) this.flight.position.copy(local);
    else this.flight.position.lerp(local, blend);
    this.corrected = gap > 4000 ? gap : gap * blend;
    inverse.copy(r.orientation);
    if (spin > 1e-6) inverse.multiply(setFromAxisAngle(spinStep, offset.copy(r.spin).divideScalar(spin), spin * age));
    slerp(this.flight.orientation, inverse, blend);
    this.show(dt, now);
  }

  /** Shows the ship where it flies now, blinking while spawn protection is active (never one held in formation, protected for good), its drive burning. */
  private show(dt: number, now: number) {
    this.model.visible = now >= this.protectedUntil || this.protectedUntil === Infinity || Math.floor(now * 8) % 2 === 0;
    this.syncTransform();
    this.animateEngine(dt);
    this.radiate(dt);
  }

  /** The radiators glow as hot as the ship is (see RADIATOR_GLOW): dull red, then orange-red; unseen while cool. */
  private radiate(dt: number) {
    this.glow += (this.heat / MAX_HEAT - this.glow) * (1 - exp(-dt / RADIATOR_LAG));
    const t = THREE.MathUtils.smoothstep(this.glow, RADIATOR_GLOW, 1);
    this.radiators.visible = t > 0.01;
    for (const skin of this.radiatorExtras) skin.visible = this.radiators.visible;
    if (this.radiators.visible) this.radiators.material.color.setRGB(0.95 * pow(t, 1.5), 0.22 * t * t * t, 0.03 * pow(t, 5));
  }

  /**
   * A ship another browser runs fired a shot: its laser's heat, as far as this browser can tell,
   * for its radiators' glow; that browser keeps the real heat.
   */
  warm() {
    this.heat = Math.min(MAX_HEAT, this.heat + HEAT_PER_SHOT);
  }

  /**
   * The ship's heat over a step: loud, the radiators shed the laser's heat into space and draw the
   * heat sink down; running silent, they are closed, the laser keeps its heat in its own mass and
   * the reactor's idle waste heat fills the sink (see SINK_SECONDS); full, the ship vents, loud
   * until the radiators have drawn the sink down to SINK_RESUME. A laser hot enough to glow
   * (RADIATOR_GLOW) keeps them open as well until it is below that, and the ship shows meanwhile.
   */
  cool(dt: number, now: number) {
    if (this.silent(now)) {
      this.sink = Math.min(MAX_HEAT, this.sink + SINK_FILL * dt);
      if (this.sink >= MAX_HEAT) this.venting = true;
    } else {
      this.heat = Math.max(0, this.heat - this.cooling * dt);
      this.sink = Math.max(0, this.sink - this.cooling * dt);
    }
    if (this.venting && this.sink <= SINK_RESUME) this.venting = false;
    // radiators open by need, venting the sink or cooling a laser hot enough to glow: the ship shows
    if (this.venting || this.heat > MAX_HEAT * RADIATOR_GLOW) this.loudAt = now;
    if (this.overheated && this.heat <= OVERHEAT_RESUME) this.overheated = false;
  }

  /** Advances flight and laser; returns true when the ship fires this frame. */
  update(dt: number, now: number, controls: Controls, gravity: THREE.Vector3): boolean {
    if (!this.alive) {
      if (this.engineLight) this.engineLight.intensity = 0;
      return false;
    }
    this.previous.copy(this.flight.position);
    this.flight.power = this.perks.drive;
    this.flight.limit = this.perks.cap;
    this.flight.driveFactor = this.driveOffline(now) ? 0 : this.drive * this.perks.drive;
    this.flight.thrusterFactor = (0.25 + 0.75 * this.thrusters) * this.perks.thrusters;
    this.vent(now);
    this.seat.before(this.flight, gravity, dt);
    this.flight.update(dt, controls, gravity, this.ventForce, this.ventSpin);
    // a burning drive is loud (see silent)
    if (this.flight.throttle > SILENT_THROTTLE) this.loudAt = now;
    // what the clone feels of it: a pressure suit's gel lining takes the edge off (see Perks.gel)
    const load = feltLoad(this.seat.after(this.flight, dt)) * this.perks.gel;
    this.strain = strainAfter(this.strain, load, dt);
    this.extreme = extremeAfter(this.extreme, load, dt);
    this.show(dt, now);
    this.nanobots(dt, now);
    this.mend(dt);

    this.cool(dt, now);
    // a twin laser (an item) fires twice as fast, a whole shot's heat each, its own radiator shedding more (see TWIN_RADIATE)
    const twin = this.twin ? 2 : 1;
    if (!controls.fire) this.triggerHeld = false;
    // a hull without a laser (the campaign's scrap) fires nothing
    if (controls.fire && this.perks.laser && !this.triggerHeld && !this.overheated && now - this.lastShotAt >= LASER_COOLDOWN / twin) {
      this.heat += HEAT_PER_SHOT * this.perks.laserHeat;
      if (this.heat >= MAX_HEAT) this.overheated = true;
      // a held trigger keeps the cadence exactly, however the steps fall: a shot that was due
      // within this step counts from when it was due; a fresh press counts from now, so tapping
      // never beats the cooldown
      const due = this.lastShotAt + LASER_COOLDOWN / twin;
      this.lastShotAt = now - due < dt ? due : now;
      return true;
    }
    return false;
  }

  /**
   * The nanobots (see NANO_WAIT), gear bought in the hangar (Perks.nanobots; a stock ship
   * carries none, a bot's does, see BOT_GEAR in game/hangar): once nothing has hurt the drive or the thrusters for NANO_WAIT
   * seconds, they mend both back to whole in NANO_SECONDS; a new blow stops them and the wait
   * begins again. The hull they leave alone: it is the clone's life. Run by the browser that
   * flies the ship, so the others see the mended parts in its state.
   */
  private nanobots(dt: number, now: number) {
    if (!this.perks.nanobots) return;
    if (this.drive < this.driveBefore || this.thrusters < this.thrustersBefore) this.hurtAt = now;
    this.mending = now - this.hurtAt >= NANO_WAIT && (this.drive < 1 || this.thrusters < 1);
    if (this.mending) {
      this.drive = Math.min(1, this.drive + dt / NANO_SECONDS);
      this.thrusters = Math.min(1, this.thrusters + dt / NANO_SECONDS);
    }
    this.driveBefore = this.drive;
    this.thrustersBefore = this.thrusters;
  }

  /** Strength of a hole's venting, 1 right after the hit, fading to 0. */
  ventStrength(hole: Hole, now: number) {
    return hole.size * exp(-(now - hole.at) / VENT_TIME);
  }

  private vent(now: number) {
    this.ventForce.set(0, 0, 0);
    // the air's pull on a hull short of a fin (set by the game where there is air, see world/air, finSpin)
    this.ventSpin.copy(this.finSpin);
    for (const hole of this.holes) {
      const strength = this.ventStrength(hole, now);
      if (strength < 0.01) continue;
      // the air rushes out one way, the ship is pushed the other way
      force.copy(hole.vent).multiplyScalar(-strength);
      this.ventForce.addScaledVector(force, VENT_THRUST);
      torque.copy(hole.point).divideScalar(this.radius).cross(force);
      this.ventSpin.addScaledVector(torque, VENT_SPIN);
    }
  }

  /**
   * A laser beam passes through the ship. The point where it comes closest to the center
   * decides which part it destroys; entry and exit leave holes. `weight` scales what it costs
   * armor, thrusters and drive (a comet's shower strikes harder than a beam).
   */
  laserHit(origin: THREE.Vector3, direction: THREE.Vector3, now: number, weight = 1): { status: DamageStatus; zone: Zone } {
    if (!this.alive || now < this.protectedUntil) return { status: 'protected', zone: 'armor' };
    if (!this.tailToward(direction)) {
      // the armor takes it: a scorch mark and a few points, no hole; a beam into the flanks,
      // more than 45° off the ship's axis, also shakes the maneuvering thrusters
      this.flight.toLocalDirection(direction, local);
      const flank = hypot(local.x, local.y) > Math.abs(local.z);
      if (flank) this.thrusters = Math.max(0, this.thrusters - THRUSTER_HIT * weight);
      // a hull whose left flank lacks its armor panels (see Perks.bareFlank) takes a beam from that side twice as hard
      const bare = flank && this.perks.bareFlank && local.x > 0;
      return { status: this.structural(ARMOR_DAMAGE * weight * (bare ? 2 : 1), now), zone: flank ? 'thrusters' : 'armor' };
    }
    offset.subVectors(this.flight.position, origin);
    const along = offset.dot(direction);
    this.flight.toLocal(local.copy(origin).addScaledVector(direction, along), local).divideScalar(this.radius);
    // a beam that only grazed the hit sphere on a lagging screen still hits the hull, not empty space
    if (local.lengthSq() > 1) local.normalize();

    const half = Math.sqrt(Math.max(0, 1 - local.lengthSq())) * this.radius;
    const localDirection = this.flight.toLocalDirection(direction);
    const center = local.clone().multiplyScalar(this.radius);
    const entry = this.addHole(center.clone().addScaledVector(localDirection, -half * 0.8), localDirection.clone().negate(), ENTRY_HOLE, now);
    const exit = this.addHole(center.clone().addScaledVector(localDirection, half * 0.8), localDirection.clone(), EXIT_HOLE, now);
    for (const hole of [entry, exit]) {
      torque.copy(hole.point).divideScalar(this.radius).cross(force.copy(hole.vent).multiplyScalar(-hole.size));
      this.flight.angularVelocity.addScaledVector(torque, DECOMPRESSION_KICK);
    }

    // into the drive: it loses thrust, and once nothing is left its reactor goes critical
    this.drive = worn(this.drive - DRIVE_HIT * weight);
    if (this.drive > 0) return { status: this.structural(ARMOR_DAMAGE * weight, now), zone: 'drive' };
    return { status: this.structural(Infinity, now), zone: 'reactor' };
  }

  /**
   * Another ship rams this one, coming in along `direction` (from the rammer towards this ship)
   * and closing at `closing` (units/s): where it strikes decides what breaks (see ramDamage),
   * the drive from behind, a flank, or the armored nose.
   */
  rammed(direction: THREE.Vector3, closing: number, now: number): { status: DamageStatus; zone: RamZone } {
    let zone: RamZone = 'drive';
    if (!this.tailToward(direction)) {
      this.flight.toLocalDirection(direction, local);
      zone = hypot(local.x, local.y) > Math.abs(local.z) ? 'flank' : 'nose';
    }
    if (!this.alive || now < this.protectedUntil) return { status: 'protected', zone };
    const damage = ramDamage(closing, zone);
    if (damage.hull <= 0) return { status: 'hit', zone };
    this.thrusters = Math.max(0, this.thrusters - damage.thrusters);
    if (damage.drive > 0) {
      this.drive = worn(this.drive - damage.drive);
      // the drive crushed: its reactor goes, as under the laser
      if (this.drive <= 1e-6) return { status: this.structural(Infinity, now), zone };
    }
    return { status: this.structural(damage.hull, now), zone };
  }

  /**
   * Whether a beam travelling in `direction` comes from behind this ship, within REAR_CONE of
   * its axis: then it goes into the drive instead of the armor.
   */
  tailToward(direction: THREE.Vector3): boolean {
    return direction.dot(this.flight.forward(offset)) / direction.length() > REAR_CONE_COS;
  }

  /** The repair item (see REPAIR_SECONDS): the holes sealed at once, hull, drive and thrusters whole over its seconds. */
  repair() {
    this.holes.length = 0;
    this.repairLeft = REPAIR_SECONDS;
  }

  /** A repair under way (see REPAIR_SECONDS): hull, drive and thrusters a step nearer whole, so they are whole when it ends. */
  private mend(dt: number) {
    if (this.repairLeft <= 0) return;
    const share = Math.min(1, dt / this.repairLeft);
    this.hull += (MAX_HULL - this.hull) * share;
    this.drive += (1 - this.drive) * share;
    this.thrusters += (1 - this.thrusters) * share;
    this.repairLeft = Math.max(0, this.repairLeft - dt);
  }

  /**
   * Plating takes a blow of `points` hull points first (see PLATES): its plates burn away as far
   * as they take it, outer first; returns what passes on into the hull.
   */
  absorb(points: number): number {
    while (points > 0 && this.plating > 0) {
      const take = Math.min(points, this.plateLeft);
      this.plateLeft -= take;
      points -= take;
      if (this.plateLeft <= 1e-9) {
        this.plating--;
        this.plateLeft = PLATE_POINTS;
      }
    }
    return points;
  }

  /**
   * The overdrive leaves the main drive glowing: it gives no thrust until `until` (game time).
   * The maneuvering thrusters and the laser run on their own, so the ship still turns,
   * sidesteps and fires.
   */
  overheatDrive(until: number) {
    this.driveOfflineUntil = until;
  }

  /** The main drive is cooling down after an overdrive (see overheatDrive). */
  driveOffline(now: number) {
    return now < this.driveOfflineUntil;
  }

  /** Running silent: neither its drive burned nor a shot fired for SILENT_AFTER seconds, so the sensors find it only within SILENT_RANGE (see detectable). */
  silent(now: number): boolean {
    return now - this.loudAt >= SILENT_AFTER;
  }

  /** The seconds the main drive still gives no thrust (0: it does). */
  driveColdFor(now: number) {
    return Math.max(0, this.driveOfflineUntil - now);
  }

  /** Hull damage, e.g. from a collision; the plating of an upgraded ship takes some of it (see Perks). */
  structural(amount: number, now: number): DamageStatus {
    if (!this.alive || now < this.protectedUntil) return 'protected';
    return this.takeHull(amount * this.perks.damage);
  }

  /**
   * The drive burnt out by a race's boost (see ship/driveheat): dark for BURNOUT_SECONDS, and
   * BURNOUT_DAMAGE off the hull from inside, which neither a new clone's protection nor plating
   * spares.
   */
  burnOut(now: number): DamageStatus {
    this.overheatDrive(now + BURNOUT_SECONDS);
    return this.alive ? this.takeHull(BURNOUT_DAMAGE) : 'protected';
  }

  private takeHull(amount: number): DamageStatus {
    this.hull -= amount;
    if (this.hull > 0) return 'hit';
    this.hull = 0;
    this.alive = false;
    this.deaths++;
    this.root.visible = false;
    return 'destroyed';
  }

  private addHole(point: THREE.Vector3, vent: THREE.Vector3, size: number, now: number): Hole {
    const hole = { point, vent, size, at: now };
    this.holes.push(hole);
    if (this.holes.length > MAX_HOLES) this.holes.shift();
    return hole;
  }

  /** Converts a point in ship space to world space. */
  toWorld(point: THREE.Vector3, target = new THREE.Vector3()) {
    return this.flight.toWorld(point, target);
  }

  /** Muzzle position of the next shot in world space: alternating between the left and right side of the nose. */
  muzzle(target = new THREE.Vector3()) {
    const side = this.shots++ % 2 === 0 ? -1 : 1;
    return this.toWorld(local.set(side * this.radius * 0.35, -this.radius * 0.1, -this.radius * 0.6), target);
  }

  /** Point on the nose where the beam's line of fire starts; the crosshair sits on this line. */
  nose(target = new THREE.Vector3()) {
    return this.toWorld(local.set(0, 0, -this.radius * 0.6), target);
  }

  syncTransform() {
    this.root.position.copy(this.flight.position);
    this.root.quaternion.copy(this.flight.orientation);
    // the drive light hangs behind the nozzle, though it is not a child of the ship (see Roster.lend)
    if (this.engineLight) this.toWorld(local.set(0, 0, ENGINE_LIGHT_OFFSET), this.engineLight.position);
  }

  private animateEngine(dt: number) {
    const { flame, flameMaterial, flameZ, glows, glowMaterial } = this.engine;
    // A damaged drive sputters.
    const sputter = this.drive < 1 ? 0.6 + 0.4 * Math.random() : 1;
    const throttle = this.flight.throttle * sputter;
    this.flameTime += dt;
    const look = this.flameLook;
    const drive = this.looks.drive;
    // an overdrive's shove under way draws the jets out and runs the trim's chase light (looks only)
    const shove = Math.max(0, Math.min(1, this.overdriveLeft / OVERDRIVE_SECONDS));
    // the shove goes through the drive: its flame, jets and glow blaze while it lasts
    const blaze = Math.max(throttle, shove);
    if (flame && flameMaterial) {
      // the model file's flame is a stock drive's; an upgraded drive or a look burns its jets instead (see flameLook)
      flame.visible = look === FLAMES[0] && blaze > 0.02;
      flame.position.z = flameZ - FLAME_RETRACT * (1 - blaze);
      flameMaterial.map = this.frames[Math.floor(this.flameTime * 10) % this.frames.length];
      flameMaterial.opacity = blaze;
    }
    this.flame.burn(dt, blaze, shove, drive, this.flameTime, this.drive > 0 && this.jetSeen);
    // the glow grows and brightens with the drive; idle it is a faint pilot light
    const glowScale = GLOW_MAX_SCALE * look.glowScale * (0.3 + 0.7 * blaze) * driveLength(drive);
    glowMaterial.color.copy(look.glow).multiplyScalar(GLOW_IDLE + (1 - GLOW_IDLE) * blaze);
    for (const glow of glows) {
      glow.visible = this.drive > 0;
      glow.scale.set(glowScale, glowScale, 1);
    }
    this.driveLight.burn = this.drive > 0 ? 6 * throttle : 0;
    this.driveLight.color.copy(look.plume);
    this.neonLight.copy(this.neonTint).multiplyScalar(this.looks.neon > 0 ? NEON_LIGHT : 0);
    if (this.engineLight) {
      this.engineLight.intensity = 1.5e5 * throttle;
      this.engineLight.color.copy(look.light);
    }
    // the plume burns, and is seen, only past PLUME_THROTTLE and with a drive left
    this.plume.set(!this.plumeHidden && this.drive > 0 && throttle >= PLUME_THROTTLE ? throttle * this.perks.drive : 0, this.flameTime);
    if (this.looks.neon > 0) this.trim.neon.burn(dt, shove, this.flameTime);
  }
}
