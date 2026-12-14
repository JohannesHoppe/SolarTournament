import * as THREE from 'three';
import type { Assets } from '../assets';
import { IDLE, type Controls, type Device } from '../input/input';
import { Bot, evenSkills, pressOn, raceSpeedOf, Turns, skillsFrom, type Skill, type Skills } from '../ship/bots';
import { flyByNose, MAIN_THRUST, MAX_SPEED, OVERDRIVE_DRIVE_COOLDOWN, OVERDRIVE_RECHARGE, OVERDRIVE_SECONDS, overdriveShove, overdriveStep, type Ground } from '../ship/flight';
import { botDrops, decoyLaunch, Decoys } from '../game/decoys';
import { BURNING_AWAY, ESCAPE_EVERY, escapeLoad, wellEscape, WELL_WARNING, type WellEscape } from '../game/alarms';
import { AIM_ASSIST_ANGLE, AIM_ASSIST_RANGE, assistAim, markOnLine, standingStop, type LineStop, Brake, gateAssist, keepUpright } from '../ship/computer';
import { cos, sin } from '../detmath';
import { angleTo, randomDirection } from '../detthree';
import { firstHull, LASER_RANGE, MAX_HEAT, Ship } from '../ship/ship';
import { bounceOff, impactDamage, ram, RAM_SAFE, SAFE_IMPACT } from '../ship/impact';
import { shoveSpin } from '../ship/blow';
import { StrainHand } from '../ship/strainhand';
import { ringRay } from '../world/gates';
import { FlightSchool, type Attempt, type SchoolContext } from '../game/school';
import { blastOn, Charges } from '../game/charges';
import { approachGate, coilPush } from '../game/race';
import { RacingLine } from '../game/racingline';
import { aimHook, anchorPoint, BOT_HOOK_HOLD, BOT_HOOK_PAUSE, botHooks, CABLE_BREAK, cablePull, clearOf, flightTime, floorOf, harpoonClosing, harpoonDamage, HOOK_RANGE, HOOK_RECHARGE, newTether, pullOn, type Tether } from '../game/hook';
import { readOrbit, orbitable, type OrbitState } from '../game/orbit';
import { DRILL_TORPEDOES, Torpedoes, torpedoDamage, type Torpedo } from '../game/torpedoes';
import { BOT_GEAR, hullLooks } from '../game/hangar';
import { BOT_RESPAWN_SECONDS, RESPAWN_SECONDS } from '../game/sponsors';
import { hullOf, spareSkills, type Campaign, type Choice, type Mission } from '../campaign/campaign';
import type { SceneName } from '../campaign/scenes';
import type { ItemKind } from '../game/items';
import { arenaById, DEFAULT_ARENA, type ArenaProfile } from '../world/arenas';
import { ARENA_LIMIT } from '../world/arena';
import { FIELD_RADIUS, raySphere, type AsteroidField, type RayHit } from '../world/asteroids';
import { airStep, reachIn, SIGHT_DEPTH } from '../world/air';
import { copyGround, glide, groundBlow, outside as outsideOn } from '../world/hover';
import { IMMOVABLE, massOf, MASS, type Body } from '../world/bodies';
import type { Claim } from '../world/mining';
import { DETAIL } from '../world/rocks';
import { FieldContacts } from '../world/contacts';
import { claimsIn, testField } from './field';
import { SHIP_RADIUS } from './pilot';

/**
 * A headless stand-in for the game around the flight school (see SchoolContext): the campaign's
 * jobs flown in Node, drill by drill, through the drills' own code, by a simulated Host. What it
 * keeps of the game: the place's real field (its gravity, air and ground), the ships as the game's
 * Ship with the flight model, the clone's hull and the campaign's parts, every other ship flown by
 * a Bot of ship/bots as the game sets it up (drones, sparring bots, raiders, rivals, wingmen),
 * lasers along the nose through rock, hulls and the drill's props, torpedoes, the own hook on rock
 * and ship, the orbit readout. What it leaves out is said where it is left out.
 */

/** The simulation steps at 30 frames a second, a slow browser's rate (the game's longest step). */
export const JOB_STEP = 1 / 30;
/** A line takes this long to say (s) per word, and this long at least: Nicole's pace, read off the rendered voice roughly. */
const WORD_SECONDS = 0.38;
const LINE_MIN = 1.5;
/** The last clone's death goes black this long before the attempt starts over (see Drill.lastClone). */
const NO_CLONE_SECONDS = 4;
/** The game's sides and numbers for raiders (see Game.jumpers): the side they fight on, how near a ship comes before they fight it, how far their saw reaches. */
const JUMPER_TEAM = 1;
const ALLY_TEAM = 2;
const AMBUSH_PREFIX = 'raider';
const SAW_DISTANCE = 8000;
const SAW_REACH = 200;
const JUMPER_NOTICE = 16000;
const SPARED_HULL = 30;
/** A comet's shower strikes this much harder than a beam (see Game.pelt). */
const SHOWER_WEIGHT = 1.5;
/** Rivals line up this far apart beside the start (see Game.spawnRacers). */
const RIVAL_GAP = 1200;
/** A bump slower than this only clunks (see Game.collideShips). */
const SHOVE_SPEED = 100;
/** The bots go easy on a Host who keeps dying (see Game.ease): up this much a death of the own clone to a killer, down this much a kill of the Host's, fading over EASE_FADE seconds. */
const DEATH_EASE = 0.35;
const KILL_EASE = 0.1;
const EASE_FADE = 90;
/** The simulated Host stays at the Gullet's plate this long (s) before it leaves by it. */
const GULLET_STAY = 3;
/** Bots send a torpedo at a locked target this often a second (see Game, BOT_TORPEDO_RATE), within this cone and reach. */
const BOT_TORPEDO_RATE = 0.08;
const LOCK_ANGLE = 0.3;
const LOCK_DISTANCE = 60000;

/** A ship's model for Node: a collider box as big as the game's hulls (hit radius SHIP_RADIUS), with the parts a Ship looks for. */
function hullModel(): THREE.Object3D {
  const root = new THREE.Group();
  // the hit radius is 0.8 of the collider's bounding sphere (see Ship, sharedRadius)
  const half = SHIP_RADIUS / 0.8 / Math.sqrt(3);
  const collider = new THREE.Mesh(new THREE.BoxGeometry(half * 2, half * 2, half * 2));
  collider.userData.collider = true;
  root.add(collider);
  root.add(Object.assign(new THREE.Group(), { name: 'trim' }));
  root.add(Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), { name: 'radiator' }));
  return root;
}

/** The assets a Ship takes, without a GPU or the model files. */
export function nodeAssets(): Assets {
  return { ships: { human: hullModel(), alien: hullModel(), sovereign: hullModel(), magpie: hullModel() }, textures: { flameFrames: [], glow: new THREE.Texture() } } as unknown as Assets;
}

/** What a simulated Host does with its hands this step: the stick, drive and thrusters, and the keys a drill may ask for. */
export interface Hands {
  controls: Controls;
  /** The brake held (the flight computer flips and burns to rest). */
  brake: boolean;
  /** The hook's key pressed this step (a toggle: fire, or let go). */
  hook: boolean;
  /** The self-destruct's key held. */
  selfDestruct: boolean;
  /** The overdrive's key pressed this step (see Game.overdrive). */
  overdrive?: boolean;
  /** The decoy's key pressed this step (see Game.dropDecoy). */
  decoy?: boolean;
  /** A torpedo fired this step. */
  torpedo: boolean;
  /** The mining charge's key held (see game/charges). */
  charge?: boolean;
  /** The autopilot as the Host wants it: its key pressed where it is otherwise (left out: as it is). */
  autopilot?: boolean;
}

/** A simulated Host: given the world as the HUD shows it, its hands for the step. */
export type Host = (world: JobWorld) => Hands;

/** What happened to the clones of a job, for the test's verdict. */
export interface Deaths {
  /** Deaths of the own clone by cause. */
  causes: Record<string, number>;
  total: number;
}

const up = new THREE.Vector3(0, 1, 0);
const gravity = new THREE.Vector3();
const scratch = new THREE.Vector3();
const scratch2 = new THREE.Vector3();
const normal = new THREE.Vector3();
const surface = new THREE.Vector3();
const sweep = new THREE.Vector3();
const apart = new THREE.Vector3();
const facing = new THREE.Matrix4();
const rayHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };
const sawHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };

/** A turn that looks from `eye` at `target`. */
export const lookingAt = (eye: THREE.Vector3, target: THREE.Vector3, upward: THREE.Vector3 = up) => new THREE.Quaternion().setFromRotationMatrix(facing.lookAt(eye, target, upward));

interface Raiders {
  bots: Bot[];
  rock: string | null;
  rig: THREE.Vector3;
  hold: number;
  hits: number;
  guard: boolean;
  hooks: boolean;
  spares: boolean;
  blanks: boolean;
}

interface Rivals {
  bots: Bot[];
  rings: THREE.Vector3[];
  normals: THREE.Vector3[];
  radius: number;
  line: RacingLine;
  laps: number;
  passed: number[];
  sides: number[];
  finished: number;
}

/**
 * One job of the campaign in flight: its place's field, the own clone in the campaign's hull, the
 * drill's ships, and the flight school running the job's drills, stepped JOB_STEP at a time. It is
 * the drills' SchoolContext, filled in each step as the game's teach() does.
 */
export class JobWorld implements SchoolContext {
  readonly field: AsteroidField;
  readonly school: FlightSchool;
  readonly ships: Ship[] = [];
  readonly bots = new Map<Ship, Bot>();
  /** Whose turn it is among the bots to look and decide (see ship/bots, Turns), dealt as the game deals them. */
  private readonly turns = new Turns();
  readonly me: Ship;
  readonly deaths: Deaths = { causes: {}, total: 0 };
  readonly assets = nodeAssets();
  venue: ArenaProfile = DEFAULT_ARENA;
  /** The waypoint and its label the drill showed last step (the HUD's marker). */
  waypoint: THREE.Vector3 | null = null;
  /** The scene in person the clone stands in, if any: the hull waits in its clamps, the Host's hands only turn its head. */
  scene: SceneName | null = null;
  /** What the simulated Host is up to, in a few words, for a trace of a job. */
  note = '';
  /** The lines said so far, in order, and the drill's fail lines among them. */
  readonly said: string[] = [];
  /** Seconds the voice still speaks (see say). */
  private voice = 0;
  private readonly torpedoList: Torpedoes;
  /** Every hook out, by the ship that fired it: the own clone's and the bots' (see Game.tethers). */
  private readonly tethers = new Map<Ship, Tether>();
  private hookReadyAt = 0;
  private jumpers: Raiders | null = null;
  private racers: Rivals | null = null;
  private sparring: { bot: Bot; armed: boolean } | null = null;
  private wingmanBot: Bot | null = null;
  private readonly flockShips: Ship[] = [];
  private readonly brake = { held: false };
  private noClone = false;
  /** How often the own clone was printed inside a piece of the field. */
  buried = 0;
  private ease = 0;
  private shipCount = 0;

  // what the drills read and set (see SchoolContext)
  controls: Controls = { ...IDLE };
  braking = false;
  hooked = false;
  hookedShip: Ship | null = null;
  hookedRock: SchoolContext['hookedRock'] = null;
  impactAhead = false;
  orbit: OrbitState | null = null;
  autopilot = false;
  keepDrift = false;
  towDrone = false;
  cockpit = false;
  device: Device = 'keyboard';
  now = 0;
  dt = JOB_STEP;
  drone: Ship | null = null;
  rocksBroken = 0;
  /** The clone's mining charges (see game/charges). */
  readonly charges = new Charges();
  rigBeams = 0;
  torpedoesDown = 0;
  torpedoesHit = 0;
  dodges = 0;
  readonly brokenAt = new THREE.Vector3();
  brokenId = '';
  brokenReach = 0;
  selfDestructing = false;
  fined = 0;
  owed = 0;
  gold = false;
  readonly choices: Choice[] = [];

  constructor(
    readonly mission: Mission,
    readonly campaign: Campaign,
    private readonly host: Host,
    start = 0,
  ) {
    this.field = testField(DETAIL);
    this.torpedoList = new Torpedoes({ puff: () => undefined } as never);
    this.me = this.addShip('me', 'Host', 'magpie');
    this.me.outfit(hullOf(campaign));
    this.school = new FlightSchool(null, start, mission);
    this.enter(arenaById(this.school.arena ?? '') ?? DEFAULT_ARENA);
    this.respawn(this.me);
    this.autopilot = this.school.startsWithAutopilot;
  }

  // ---- the game's round, stepped ----

  /** One step of the job: the Host's hands, every ship, the field, the hook, then the drill (as the game's updateRound runs them). */
  step() {
    const now = (this.now += JOB_STEP);
    this.voice = Math.max(0, this.voice - JOB_STEP);
    this.ease = Math.max(0, this.ease - JOB_STEP / EASE_FADE);
    const hands: Hands = this.me.alive && !this.scene ? this.host(this) : { controls: IDLE, brake: false, hook: false, selfDestruct: false, torpedo: false };
    this.selfDestructing = hands.selfDestruct;
    this.braking = hands.brake && this.me.alive;
    const mine = this.flightComputer(hands);
    if (hands.hook && this.me.alive) this.pressHook();
    if (hands.torpedo && this.me.alive) this.fireTorpedo(this.me);
    if (hands.overdrive && this.me.alive && this.me.perks.overdrive && now >= this.me.overdriveReadyAt) this.shove(this.me);
    if (hands.decoy) this.dropDecoy(this.me);
    this.mine(!!hands.charge && this.me.alive);
    if (this.jumpers) pressOn(this.jumpers.bots, this.me);
    this.turns.deal([...this.bots.values()], JOB_STEP);
    for (const ship of [...this.ships]) {
      if (!ship.alive) {
        this.reprint(ship);
        continue;
      }
      const bot = this.bots.get(ship);
      const thought = bot ? this.think(bot) : null;
      if (bot) this.botHook(bot);
      // the target drone keeps its drive turned to the pilot (see Game.updateRound)
      if (ship === this.drone && this.me.alive) ship.flight.orientation.setFromRotationMatrix(facing.lookAt(this.me.flight.position, ship.flight.position, this.me.flight.up(scratch)));
      // in a scene in person the hull waits in its clamps
      const steered = ship === this.me ? (this.scene ? IDLE : mine) : (thought ?? IDLE);
      const holds = steered.fire && ((this.spares(ship) && !this.onDrive(ship)) || (this.harpooner(ship) && this.onDrive(ship)));
      const controls = holds ? { ...steered, fire: false } : steered;
      this.outside(ship, gravity);
      ship.sunlight = this.venue.sunlight;
      // a bot with a decoy drops it at a torpedo homing on it (see Game.botDecoy)
      if (bot && ship.decoys > 0) this.botDecoy(ship);
      // an overdrive's shove under way reaches the hull over its seconds (see Game.shove)
      if (ship.overdriveLeft > 0) ship.overdriveLeft = overdriveStep(ship.flight.velocity, ship.overdrivePending, ship.overdriveLeft, JOB_STEP);
      if (ship.update(JOB_STEP, now, controls, gravity)) this.fireLaser(ship);
      if (bot && bot !== this.sparring?.bot && (bot.target || bot.siege) && ship.torpedoes > 0 && Math.random() < JOB_STEP * BOT_TORPEDO_RATE) this.fireTorpedo(ship);
      this.friction(ship);
      this.keepInArena(ship);
      this.collide(ship);
    }
    this.collideShips();
    this.updateHooks();
    this.torpedoList.update(JOB_STEP, now, this.field, this.ships, (torpedo, hit) => this.detonate(torpedo, hit));
    this.decoyList.update(JOB_STEP, now, this.torpedoList.list);
    this.teach();
    // then the field steps on, its pieces meeting each other and the ground (see Game.draw, knock)
    this.field.update(JOB_STEP);
    this.contacts.run(this.field);
    this.field.crumble();
  }
  private readonly contacts = new FieldContacts();

  /** The flight computer of the own ship, as the game's: the brake while held, else the stick as the Host gives it (the simulated Host flies in free drift, see Host). */
  private flightComputer(hands: Hands): Controls {
    // the autopilot's key, pressed where the Host wants it otherwise
    if (hands.autopilot !== undefined && hands.autopilot !== this.autopilot) this.setAutopilot(hands.autopilot);
    if (!this.brake.held && hands.brake) this.brakeComputer.release();
    this.brake.held = hands.brake;
    const flight = this.me.flight;
    // a clone's hands under extreme g: the stick late and unsteady (see ship/strainhand, Game.updateRound)
    hands = { ...hands, controls: this.strainHand.step(hands.controls, this.me.alive ? this.me.extreme : 0, JOB_STEP, Math.random, this.strained) };
    if (hands.brake) return this.brakeComputer.fly(flight, hands.controls, this.me.drive * this.me.perks.drive, this.computed);
    // with the autopilot the ship flies where its nose points, unless the drill's drift is the point or the hook holds (see Game.trimDrift)
    const out = !this.autopilot || this.keepDrift || this.tethers.has(this.me) ? Object.assign(this.computed, hands.controls) : flyByNose(flight, hands.controls, this.outside(this.me, gravity), this.computed, this.ground);
    // the gate assist off the rings' housings and into the next ring or pipe (see Game.gateAssist)
    return this.assistAim(gateAssist(flight, this.school.rings, this.school.nextOpening, this.me.radius, keepUpright(flight, out)));
  }

  /** The game's aim assist for the Host (see Game.assistAim, aimTarget): a ship of another side in sight close to the nose pulls it on. */
  private assistAim(out: Controls): Controls {
    const best = this.aimTarget();
    return best ? assistAim(this.me.flight, scratch.subVectors(best.flight.position, this.me.flight.position), out) : out;
  }

  /** What the aim assist holds (see Game.aimTarget): the ship of another side in sight closest to the nose within its cone and reach. */
  aimTarget(): Ship | null {
    const flight = this.me.flight;
    let best: Ship | null = null;
    let angle = AIM_ASSIST_ANGLE;
    for (const ship of this.ships) {
      if (ship === this.me || !ship.alive || ship.allyOf(this.me)) continue;
      const line = scratch.subVectors(ship.flight.position, flight.position);
      const off = flight.noseAngleTo(line);
      if (off < angle && line.length() <= AIM_ASSIST_RANGE && this.field.lineOfSight(flight.position, ship.flight.position)) {
        best = ship;
        angle = off;
      }
    }
    return best;
  }

  /**
   * What the overdrive flies at (see Game.crosshairMark): what the aim assist holds, else the first
   * of rock, a drill's hull or a ring's housing on the nose's line within the laser's reach, else
   * the point AIM_ASSIST_RANGE ahead at rest.
   */
  crosshairMark(): { position: THREE.Vector3; velocity: THREE.Vector3 } {
    const mark = this.markAhead;
    const target = this.aimTarget();
    if (target) {
      mark.position.copy(target.flight.position);
      mark.velocity.copy(target.flight.velocity);
      return mark;
    }
    const origin = this.me.nose(scratch);
    const direction = this.me.flight.forward(scratch2);
    const reach = this.field.air ? reachIn(this.field.air, origin, direction, SIGHT_DEPTH, LASER_RANGE) : LASER_RANGE;
    return markOnLine(this.field, origin, direction, reach, this.markStops, mark);
  }
  /** A drill's hull or a ring's housing stops the overdrive's line too, standing still. */
  private readonly markStops: readonly LineStop[] = [standingStop((origin, direction, reach) => this.solidAlong(origin, direction, reach))];
  private readonly markAhead = { position: new THREE.Vector3(), velocity: new THREE.Vector3() };

  /** How far along a beam (within `max`) a drill's hull or a ring's housing stops it, or null (see RoundSolids.ray, ringsRay). */
  private solidAlong(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    let best = this.school.hullRay(origin, direction, max);
    this.school.eachRing((center, facing, radius) => {
      const at = ringRay(center, facing, radius, origin, direction, best ?? max);
      if (at !== null) best = at;
    });
    return best;
  }

  /** A ship's overdrive (see Game.shove, the flight school's: no race's boost): its shove onto the crosshair's line, the drive cold after it. */
  private shove(ship: Ship) {
    ship.overdriveReadyAt = this.now + OVERDRIVE_RECHARGE;
    overdriveShove(ship.flight, ship === this.me ? this.crosshairMark() : null, ship.overdrivePending);
    ship.overdriveLeft = OVERDRIVE_SECONDS;
    ship.overdriveCap = Infinity;
    ship.overheatDrive(this.now + OVERDRIVE_DRIVE_COOLDOWN);
  }

  /** A ship drops one of its decoys (see Game.dropDecoy): the torpedoes homing on it close by turn to it. */
  private dropDecoy(ship: Ship) {
    if (!ship.alive || ship.decoys <= 0) return;
    ship.decoys--;
    ship.loudAt = this.now;
    const at = new THREE.Vector3();
    const velocity = new THREE.Vector3();
    decoyLaunch(ship, at, velocity);
    this.decoyList.drop(`${ship.id}:d${++this.decoysDropped}`, ship, at, velocity, this.now, this.torpedoList.list);
  }
  private readonly decoyList = new Decoys(new THREE.Texture());
  private decoysDropped = 0;

  /** A bot with a decoy drops it when a torpedo homing on it comes close, a moment late (see Game.botDecoy). */
  private botDecoy(ship: Ship) {
    if (botDrops(ship, this.torpedoList.list, JOB_STEP)) this.dropDecoy(ship);
  }

  /**
   * What still gets the own ship out of a well, as the alarm calls it from WARNING on (see
   * Game.wellAlarm, game/alarms wellEscape): the drive alone, only the overdrive first, or
   * nothing; null while the well's load is under WARNING. Looked at every ESCAPE_EVERY seconds.
   */
  escape: WellEscape | null = null;
  private escapeAt = 0;
  private readEscape() {
    const me = this.me;
    const well = this.field.well;
    if (!me.alive || !well) {
      this.escape = null;
      return;
    }
    const drive = me.drive * me.perks.drive;
    if (escapeLoad(well, me.flight.position, me.flight.velocity, MAIN_THRUST * Math.max(drive, 0.01)) < WELL_WARNING) {
      this.escape = null;
      return;
    }
    if (this.escape !== null && this.now < this.escapeAt) return;
    this.escapeAt = this.now + ESCAPE_EVERY;
    const nose = me.flight.forward(scratch);
    const burning = me.flight.throttle > 0.5 && angleTo(nose, scratch2.subVectors(me.flight.position, well.position)) < BURNING_AWAY;
    this.escape = wellEscape(well, me.flight.position, me.flight.velocity, nose, drive, me.driveColdFor(this.now), burning, me.perks.overdrive && this.now >= me.overdriveReadyAt);
  }
  /** The brake as the game's flight computer flies it while the Host holds it: a flip and a burn against the flight to rest. */
  private readonly brakeComputer = new Brake();
  private readonly strainHand = new StrainHand();
  private readonly strained: Controls = { ...IDLE };
  private readonly computed: Controls = { ...IDLE };

  /** The drill for this step, as the game's teach(): the context filled in, the arena changed where the drill flies elsewhere. */
  private teach() {
    const own = this.tethers.get(this.me);
    this.hooked = !!own?.anchor && own.flying <= 0;
    this.hookedShip = this.hooked ? (own!.anchor!.ship ?? null) : null;
    this.hookedRock = this.hooked ? (own!.anchor!.rock ?? null) : null;
    this.orbit = this.readOrbit();
    this.readEscape();
    const arena = arenaById(this.school.arena ?? '') ?? DEFAULT_ARENA;
    if (arena !== this.venue) {
      this.enter(arena);
      if (this.me.alive) this.respawn(this.me);
    }
    this.waypoint = this.school.update(this);
  }

  /** The orbit readout as the HUD shows it (see Game.wellAlarm): only with Nicole's wells module, near a well an orbit fits about. */
  private readOrbit(): OrbitState | null {
    const well = this.field.well;
    if (!this.me.alive || !well || !this.campaign.modules.includes('wells') || !orbitable(well)) return null;
    const thrust = MAIN_THRUST * Math.max(this.me.drive * this.me.perks.drive, 0.01);
    return readOrbit(well, this.me.flight.position, this.me.flight.velocity, thrust, true, this.orbit === 'ready' || this.orbit === 'stable');
  }

  /** The place's field, generated anew (see Game.enterArena). */
  private enter(arena: ArenaProfile) {
    for (const owner of [...this.tethers.keys()]) this.unhook(owner);
    this.venue = arena;
    this.field.generate(arena.layout);
    this.contacts.reset();
  }

  /** What pulls and brakes a ship: the field's gravity, the hover field over a world's ground and an air's drag (see Game.outside); `ground` the ground while the ship rides it. */
  private outside(ship: Ship, target: THREE.Vector3) {
    const under = outsideOn(this.field, ship.flight.position, ship.flight.velocity, ship.radius, JOB_STEP, target, ship.flight);
    this.ground = under ? copyGround(under, this.under) : null;
    return target;
  }
  private ground: Ground | null = null;
  private readonly under: Ground = { normal: new THREE.Vector3(), gap: 0 };

  /** A planet's air heats a ship by its speed and depth; what the radiators cannot shed burns the hull (see Game.friction). */
  private friction(ship: Ship) {
    const air = this.field.air;
    if (!air || !ship.alive) {
      ship.finSpin.set(0, 0, 0);
      return;
    }
    const burn = airStep(ship, air, JOB_STEP, MAX_HEAT);
    if (burn > 0 && ship.structural(burn, this.now) === 'destroyed') this.destroyed(ship, null, 'air');
  }

  /** A place of the campaign has no edge; an arena of the Games blows a ship far out with the Ministry's charge (see Game.keepInArena, the school's patience). */
  private keepInArena(ship: Ship) {
    if (!ship.alive || this.venue.open || ship.flight.position.length() < ARENA_LIMIT) return;
    if (ship.flight.position.length() < ARENA_LIMIT * 4) return;
    ship.structural(Infinity, this.now);
    if (!ship.alive) this.destroyed(ship, null, 'ministry');
  }

  /** A ship against the well, rock (swept along its way), the drill's rings and hulls (see Game.collide). */
  private collide(ship: Ship) {
    const flight = ship.flight;
    if (this.field.insideWell(flight.position, ship.radius)) {
      ship.protectedUntil = Math.min(ship.protectedUntil, this.now);
      if (ship.structural(Infinity, this.now) === 'destroyed') this.destroyed(ship, null, 'well');
      return;
    }
    const moved = flight.position.distanceTo(ship.previous);
    if (moved > ship.radius) {
      sweep.subVectors(flight.position, ship.previous).divideScalar(moved);
      const hit = this.field.raycast(ship.previous, sweep, moved, false, rayHit);
      if (hit) flight.position.copy(ship.previous).addScaledVector(sweep, Math.max(0, hit.distance - 1));
    }
    const rock = this.field.overlap(flight.position, ship.radius);
    if (rock && this.field.resolve(rock, flight.position, ship.radius, normal)) {
      // a world's ground: the hull glides over it, and what the hover field left of its speed into it hurts as on rock (see Game.glideOver)
      if (rock.ground) {
        const into = groundBlow(glide(flight.velocity, normal, JOB_STEP), this.field.fall);
        if (into >= SAFE_IMPACT && ship.structural(impactDamage(into), this.now) === 'destroyed') this.destroyed(ship, null, 'rock');
        return;
      }
      this.field.surfaceVelocity(rock, scratch.copy(flight.position).addScaledVector(normal, -ship.radius), surface);
      this.bounce(ship, surface, 'rock');
    } else if (this.school.touchesRing(flight.position, ship.radius, normal)) this.bounce(ship, surface.set(0, 0, 0), 'gate');
    else if (this.school.touchesHull(flight.position, ship.radius, normal)) this.bounce(ship, surface.set(0, 0, 0), 'hull');
  }

  /** A ship touched a surface moving at `moving` (`normal` outward): it bounces off, and an impact hurts (see Game.bounce). */
  private bounce(ship: Ship, moving: THREE.Vector3, what: string) {
    const approach = bounceOff(ship.flight.velocity, moving, normal);
    if (approach < SAFE_IMPACT) return;
    if (ship.structural(impactDamage(approach), this.now) === 'destroyed') this.destroyed(ship, null, what);
  }

  /** No hull passes through another: two ships in contact bounce apart, a shove spins them, a fast one rams (see Game.collideShips). */
  private collideShips() {
    const living = this.ships.filter((ship) => ship.alive);
    living.forEach((a, i) => living.slice(i + 1).forEach((b) => this.contact(a, b)));
  }

  /** Two ships, `a` and `b`: pushed out of each other half each, bouncing as equal bodies, each rammed where the other struck it. */
  private contact(a: Ship, b: Ship) {
    if (!a.alive || !b.alive) return;
    const overlap = a.radius + b.radius - apart.subVectors(b.flight.position, a.flight.position).length();
    if (overlap <= 0) return;
    if (apart.lengthSq() > 1e-12) apart.normalize();
    else apart.set(0, 1, 0);
    b.flight.position.addScaledVector(apart, overlap / 2);
    a.flight.position.addScaledVector(apart, -overlap / 2);
    const closing = ram(a.body, b.body, apart, true, true);
    if (closing < SHOVE_SPEED) return;
    // each struck from the other's side, its hull turned by where along it the blow lands (see ship/blow, Game.shoved)
    shoveSpin(b.flight.toLocalDirection(apart, scratch), closing, b.flight.angularVelocity);
    shoveSpin(a.flight.toLocalDirection(scratch2.copy(apart).negate(), scratch), closing, a.flight.angularVelocity);
    if (closing < RAM_SAFE) return;
    if (b.rammed(apart, closing, this.now).status === 'destroyed') this.destroyed(b, a, 'ram');
    if (a.rammed(apart.negate(), closing, this.now).status === 'destroyed') this.destroyed(a, b, 'ram');
  }

  /** A ship's laser fires along its nose: the first of rock, a hull or a drill's prop takes the beam (see Game.fireLaser; wreckage left out). */
  private fireLaser(shooter: Ship) {
    shooter.protectedUntil = Math.min(shooter.protectedUntil, this.now);
    // an actor's shot for the cameras flies wide and hurts nothing (see SchoolContext.blanks)
    if (this.jumpers?.blanks && this.isRaider(shooter)) return;
    const origin = shooter.nose(new THREE.Vector3());
    const direction = shooter.flight.forward(new THREE.Vector3());
    const range = LASER_RANGE * shooter.perks.laserReach;
    const reach = this.field.air ? reachIn(this.field.air, origin, direction, SIGHT_DEPTH, range) : range;
    let rock = this.field.raycast(origin, direction, reach, false, rayHit);
    let length = rock?.distance ?? reach;
    const hull = firstHull(this.ships, shooter, origin, direction, length);
    let struck = hull?.ship ?? null;
    if (hull) {
      rock = null;
      length = hull.distance;
    }
    const blocked = this.school.hullRay(origin, direction, length);
    if (blocked !== null) {
      rock = struck = null;
      length = blocked;
    }
    // the housings of the rings still standing stop it too (see RoundSolids.ringsRay)
    let ring: number | null = null;
    this.school.eachRing((center, facing, radius) => {
      const at = ringRay(center, facing, radius, origin, direction, ring ?? length);
      if (at !== null) ring = at;
    });
    if (ring !== null) {
      rock = struck = null;
      length = ring;
    }
    // a torpedo before all of it takes the beam and goes off
    const torpedo = this.torpedoList.raycast(origin, direction, length, shooter, this.now);
    if (torpedo) {
      this.torpedoList.remove(torpedo.torpedo);
      if (shooter === this.me) this.torpedoesDown++;
      return;
    }
    const raid = this.jumpers;
    if (raid && raid.rock === null && blocked !== null && this.isRaider(shooter)) {
      // the Loose fire harpoons at the tugs they raid, never beams
      if (raid.hooks) {
        if (this.school.harpoonAlong(origin, direction, blocked + 1, shooter)) return;
      } else if (this.school.bargeRay(origin, direction, blocked + 1) !== null) raid.hits++;
    }
    const end = origin.clone().addScaledVector(direction, length);
    if (blocked !== null && shooter === this.me) this.school.struck(end);
    if (struck) this.laserHit(struck, origin, direction, shooter);
    const asteroid = rock?.asteroid;
    if (!asteroid) return;
    if (shooter === this.me && rock!.part) this.rigBeams++;
    if (raid && rock!.part && asteroid.id === raid.rock && this.isRaider(shooter)) {
      raid.hits++;
      return;
    }
  }

  /** The clone's mining charges this step (see Game.mine): set with the key held close to a rock, going off on their fuse, breaking rock and hurting a hull too close. */
  private mine(holding: boolean) {
    const { blasts } = this.charges.update(this.now, JOB_STEP, holding, this.me.flight.position, this.me.radius, this.field);
    for (const blast of blasts) {
      if (blast.broken) {
        this.rocksBroken++;
        this.brokenAt.copy(blast.broken.object.position);
        this.brokenId = blast.broken.id;
        this.brokenReach = blast.broken.radius;
      }
      for (const ship of [...this.ships]) {
        if (!ship.alive) continue;
        const { hurt, shove } = blastOn(ship.flight.position.distanceTo(blast.position) - ship.radius);
        if (!hurt) continue;
        ship.flight.velocity.addScaledVector(scratch.subVectors(ship.flight.position, blast.position).normalize(), shove);
        if (ship.structural(hurt, this.now) === 'destroyed') this.destroyed(ship, null, 'blast');
      }
    }
  }

  mining(count: number) {
    this.charges.arm(count);
  }

  get chargesLeft() {
    return this.charges.carried;
  }

  /** A beam through a ship (see Game.applyLaserHit): a raider who spares clones only scorches a hull worn down. */
  private laserHit(ship: Ship, origin: THREE.Vector3, direction: THREE.Vector3, shooter: Ship | null, weight = 1) {
    if (shooter && ship.hull <= SPARED_HULL && this.spares(shooter)) return;
    const { status, zone } = ship.laserHit(origin, direction, this.now, weight);
    if (status === 'protected') return;
    if (shooter && (zone === 'drive' || zone === 'reactor')) this.bots.get(ship)?.struck(shooter, this.now);
    if (status === 'destroyed') this.destroyed(ship, shooter, shooter ? 'laser' : 'shower');
  }

  /** A torpedo of a ship at the ship nearest its nose within the lock's cone (see Game.fireTorpedo, torpedoTarget). */
  private fireTorpedo(ship: Ship) {
    if (!ship.alive || ship.torpedoes <= 0) return;
    let target: Ship | null = null;
    let angle = LOCK_ANGLE;
    for (const other of this.ships) {
      if (other === ship || !other.alive || other.allyOf(ship) || other.protectedUntil > this.now) continue;
      const line = scratch.subVectors(other.flight.position, ship.flight.position);
      const off = ship.flight.noseAngleTo(line);
      if (line.length() < LOCK_DISTANCE && off < angle && this.field.lineOfSight(ship.flight.position, other.flight.position)) {
        target = other;
        angle = off;
      }
    }
    if (!target && ship !== this.me) return;
    ship.torpedoes--;
    ship.protectedUntil = Math.min(ship.protectedUntil, this.now);
    this.torpedoList.launch(`${ship.id}.${ship.torpedoesFired++}`, ship, target, ship.nose(new THREE.Vector3()), Torpedoes.launchVelocity(ship), this.now, true);
  }

  /** A torpedo went off; on a ship, it takes its warhead and the energy of the speed they closed at (see torpedoDamage, Game.detonate, applyTorpedoHit). */
  private detonate(torpedo: Torpedo, hit: Ship | null) {
    this.torpedoList.remove(torpedo);
    if (!hit) return;
    const status = hit.structural(torpedoDamage(scratch.subVectors(torpedo.velocity, hit.flight.velocity).length(), hit.body.mass), this.now);
    if (status === 'protected') return;
    if (torpedo.shooter === this.me) this.torpedoesHit++;
    hit.thrusters = Math.max(0, hit.thrusters - 0.3);
    if (status === 'destroyed') this.destroyed(hit, torpedo.shooter, 'torpedo');
  }

  /** A ship lost: its killer's kill, its clone's wait (see Game.shipDestroyed). */
  private destroyed(victim: Ship, killer: Ship | null, cause: string) {
    // the game's waits (see game/sponsors): the Host's clone RESPAWN_SECONDS, a bot's after its ad as well
    victim.respawnAt = this.now + (victim === this.me ? RESPAWN_SECONDS : BOT_RESPAWN_SECONDS);
    if (killer && killer !== victim && !killer.allyOf(victim)) killer.kills++;
    if (victim === this.me && killer && killer !== victim) this.ease = Math.min(1, this.ease + DEATH_EASE);
    if (killer === this.me && victim !== this.me) this.ease = Math.max(0, this.ease - KILL_EASE);
    if (victim === this.me) {
      this.deaths.total++;
      this.deaths.causes[cause] = (this.deaths.causes[cause] ?? 0) + 1;
    }
    // no cable survives a clone, its own nor one hooked on its hull (see Game.dropCables)
    this.dropCables(victim);
  }

  /** A dead ship's next clone (see Game.updateRound): the own one at the job's start; the drill's drone, sparring bot, wingman and raiders stay down. */
  private reprint(ship: Ship) {
    if (this.now < ship.respawnAt || ship === this.drone || ship === this.sparring?.bot.ship || ship === this.wingmanBot?.ship || this.isRaider(ship) || this.flockShips.includes(ship)) return;
    if (ship === this.me && this.school.lastClone && !this.noClone) {
      this.noClone = true;
      ship.respawnAt = this.now + NO_CLONE_SECONDS;
      return;
    }
    this.noClone = false;
    this.respawn(ship);
  }

  /**
   * A clone printed: the own one where the job's story starts (see Game.respawn: the mission's
   * start, else the place's), any other on the field's edge, clear of rock.
   */
  private respawn(ship: Ship) {
    this.dropCables(ship);
    const start = ship === this.me ? (this.mission.start ?? this.venue.start) : undefined;
    const at = new THREE.Vector3();
    const toward = new THREE.Vector3();
    if (start) {
      at.set(...start.at);
      toward.set(...start.toward);
    } else {
      for (let i = 0; i < 24; i++) {
        randomDirection(at).multiplyScalar(FIELD_RADIUS);
        if (!this.field.overlap(at, ship.radius * 10) && !this.field.insideWell(at, ship.radius * 40)) break;
      }
    }
    ship.spawn(at, lookingAt(at, toward), this.now);
    if (ship === this.me && this.field.overlap(at, ship.radius)) this.buried++;
  }

  // ---- the hooks (see Game.hookOwn, botHook, fireHook, updateHooks): on rock and on ships, none of the cores, probes or torpedoes ----

  private pressHook() {
    if (this.tethers.has(this.me)) {
      this.unhook(this.me);
      return;
    }
    if (this.now < this.hookReadyAt || !this.me.perks.hook) return;
    this.fireHook(this.me);
  }

  /** A ship's harpoon fired along its nose at whatever it bites (see aimHook). */
  private fireHook(ship: Ship) {
    // a target drone is no ship to hook, unless the drill has it there to be towed
    const aim = aimHook(ship, this.field, this.ships.filter((other) => other !== this.drone || this.towDrone));
    const end = aim ? aim.at : ship.nose(new THREE.Vector3()).addScaledVector(ship.flight.forward(scratch), HOOK_RANGE);
    this.tethers.set(ship, newTether(ship, aim?.anchor ?? null, flightTime(aim?.distance ?? HOOK_RANGE), end, 0, new THREE.Line()));
  }

  /** A hook lets go; the own one is ready again after HOOK_RECHARGE. */
  private unhook(ship: Ship) {
    if (!this.tethers.delete(ship)) return;
    if (ship === this.me) this.hookReadyAt = this.now + HOOK_RECHARGE;
  }

  /** No cable survives a ship's clone: its own, nor one hooked on its hull (see Game.dropCables). */
  private dropCables(ship: Ship) {
    this.unhook(ship);
    for (const [owner, { anchor }] of this.tethers) if (anchor?.ship === ship) this.unhook(owner);
  }

  /**
   * A bot's hook (see Game.botHook): now and then it hooks the ship it hunts, dead ahead within
   * reach, reels it in for a moment and lets go; only a bot that carries the hook (a leader
   * armed with BOT_GEAR), never the sparring bot.
   */
  private botHook(bot: Bot) {
    const ship = bot.ship;
    if (!ship.perks.hook || !ship.alive) return;
    const tether = this.tethers.get(ship);
    if (tether) {
      const hooked = tether.anchor?.ship;
      if (this.now >= bot.hookUntil || (hooked && !hooked.alive)) this.unhook(ship);
      return;
    }
    const target = bot.target;
    if (!target || bot === this.sparring?.bot || bot.waypoint || this.now < bot.hookReadyAt) return;
    const distance = target.flight.position.distanceTo(ship.flight.position);
    if (!botHooks(bot.skills.daring, bot.ease, distance, JOB_STEP) || aimHook(ship, this.field, this.ships)?.anchor.ship !== target) return;
    this.fireHook(ship);
    bot.hookUntil = this.now + flightTime(distance) + BOT_HOOK_HOLD;
    bot.hookReadyAt = bot.hookUntil + BOT_HOOK_PAUSE;
  }

  private readonly bite = new THREE.Vector3();
  private readonly rockBody: Body & { mass: number } = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), mass: IMMOVABLE };
  private readonly hookBefore = new THREE.Vector3();

  /** Every hook out: a harpoon bites when it arrives, a cable pulls its owner and a ship it holds (both run here), and snaps past its breaking load. */
  private updateHooks() {
    for (const tether of [...this.tethers.values()]) {
      const owner = tether.owner;
      if (!owner.alive) {
        this.unhook(owner);
        continue;
      }
      const fresh = tether.flying > 0 && (tether.flying -= JOB_STEP) <= 0;
      if (tether.flying > 0) continue;
      const at = tether.anchor ? anchorPoint(tether.anchor, this.bite) : null;
      if (!at || !tether.anchor) {
        this.unhook(owner);
        continue;
      }
      if (fresh) {
        tether.cable.follow(this.field, at, owner.flight.position, false);
        tether.length = tether.cable.length(at, owner.flight.position);
        // the harpoon's bite takes its kinetic energy from a ship's hull (see Game.harpooned)
        const bitten = tether.anchor.ship;
        if (bitten?.alive && bitten.structural(harpoonDamage(harpoonClosing(owner, bitten)), this.now) === 'destroyed') {
          this.destroyed(bitten, owner, 'harpoon');
          continue;
        }
      }
      if (!tether.cable.follow(this.field, at, owner.flight.position, !fresh)) {
        this.unhook(owner);
        continue;
      }
      const target = tether.anchor.ship;
      const rock = tether.anchor.rock;
      if (!target) {
        this.rockBody.mass = rock && !rock.junk ? massOf(rock) : IMMOVABLE;
        this.rockBody.position.copy(at);
        if (rock) this.field.surfaceVelocity(rock, at, this.rockBody.velocity);
        else this.rockBody.velocity.set(0, 0, 0);
      }
      const path = tether.cable.path(true);
      const floor = path ? clearOf(owner, path.nearRock) : floorOf(owner, tether.anchor);
      this.hookBefore.copy(owner.flight.velocity);
      const length = pullOn(owner.body, target ? target.body : this.rockBody, tether.length, true, floor, MAX_SPEED + 800, JOB_STEP, target ? 'moved' : 'fixed', path, path ? clearOf(owner, path.farRock) : 0);
      // past its breaking load the cable snaps, as in the game (see CABLE_BREAK)
      tether.pull = cablePull(tether.pull, this.hookBefore, owner.flight.velocity, owner.body.mass, JOB_STEP);
      if (length === null || tether.pull > CABLE_BREAK) this.unhook(owner);
      else tether.length = length;
    }
  }

  // ---- the drill's ships (see the Game's spawnDrone, spawnSparring, spawnJumpers, spawnRacers, wingman, flock) ----

  private addShip(id: string, name: string, type: 'human' | 'alien' | 'magpie'): Ship {
    const ship = new Ship(id === 'me' ? id : `${id}#${++this.shipCount}`, name, type, this.assets, id === 'me');
    // a drill's ships carry its lean load, as in the game (see DRILL_TORPEDOES)
    if (id !== 'me') {
      ship.lean = true;
      ship.torpedoes = DRILL_TORPEDOES;
    }
    this.ships.push(ship);
    return ship;
  }

  private removeShip(ship: Ship) {
    const i = this.ships.indexOf(ship);
    if (i >= 0) this.ships.splice(i, 1);
    this.bots.delete(ship);
    this.dropCables(ship);
  }

  private addBot(id: string, name: string, type: 'human' | 'alien', skills: Skills): Bot {
    const ship = this.addShip(id, name, type);
    const bot = new Bot(ship, skills);
    this.bots.set(ship, bot);
    return bot;
  }

  private isRaider(ship: Ship) {
    return !!this.jumpers?.bots.some((bot) => bot.ship === ship);
  }

  private spares(ship: Ship) {
    return !!this.jumpers?.spares && this.isRaider(ship);
  }

  private harpooner(ship: Ship) {
    return !!this.jumpers?.hooks && this.isRaider(ship);
  }

  /** Whether the first hull on a ship's nose shows it its drive. */
  private onDrive(shooter: Ship): boolean {
    const direction = shooter.flight.forward(scratch2);
    const hull = firstHull(this.ships, shooter, shooter.nose(scratch), direction, LASER_RANGE * shooter.perks.laserReach);
    return !!hull?.ship && hull.ship.tailToward(direction);
  }

  /** A bot's step, with what the game tells it first on its turn (see Game.updateRound): a raider's saw; and a rival's ring, counted every step. */
  private think(bot: Bot): Controls {
    const ship = bot.ship;
    const raid = this.jumpers;
    bot.ease = this.ease;
    const sawing = !!raid && !raid.guard && raid.bots.includes(bot);
    const turn = this.turns.has(bot);
    if (turn) {
      bot.prey = null;
      bot.siege = sawing ? this.sawPoint(bot, raid) : null;
      // a raider keeps to the place it raids (see Game.updateRound)
      bot.homeAt = raid?.bots.includes(bot) ? raid.rig : null;
      bot.raceSpeed = raceSpeedOf(bot.skills);
      // the rings of a mission's race still standing, whose housings it steers clear of (see Game.updateRound)
      bot.rings = this.school.rings;
    }
    if (this.racers?.bots.includes(bot)) this.raceRival(bot, this.racers);
    const ships = sawing ? this.ships.filter((other) => other === ship || other.flight.position.distanceTo(ship.flight.position) < JUMPER_NOTICE) : this.ships;
    const thought = bot.think(this.now, ships, this.field, turn);
    if (bot === this.sparring?.bot && !this.sparring.armed) thought.fire = false;
    return thought;
  }

  /** Where a raider saws at its target: holding off it on its own side, firing while nothing but the target lies in the way (see Game.sawPoint). */
  private sawPoint(bot: Bot, raid: Raiders): THREE.Vector3 {
    const from = bot.ship.flight.position;
    bot.siegeHold.subVectors(from, raid.rig).normalize().multiplyScalar(raid.hold).add(raid.rig);
    const way = scratch.subVectors(raid.rig, from);
    const distance = way.length();
    const first = this.field.raycast(from, way.divideScalar(Math.max(distance, 1)), distance + SAW_REACH, false, sawHit);
    bot.siegeClear = raid.rock !== null ? first?.asteroid?.id === raid.rock : !first;
    return raid.rig;
  }

  /** A rival of a mission's race through its next ring, counting its rings (see Game.raceRival). */
  private raceRival(bot: Bot, racers: Rivals) {
    const i = racers.bots.indexOf(bot);
    if (racers.passed[i] >= racers.rings.length * racers.laps) {
      bot.through = bot.waypoint = null;
      return;
    }
    const k = racers.passed[i] % racers.rings.length;
    const flight = bot.ship.flight;
    const offset = scratch.subVectors(flight.position, racers.rings[k]);
    const side = offset.dot(racers.normals[k]);
    const before = racers.sides[i];
    racers.sides[i] = side;
    if (Number.isFinite(before) && before < 0 !== side < 0 && offset.addScaledVector(racers.normals[k], -side).length() < racers.radius) {
      racers.passed[i]++;
      racers.sides[i] = NaN;
      if (racers.passed[i] >= racers.rings.length * racers.laps) racers.finished++;
      return;
    }
    bot.through = { center: racers.rings[k], facing: racers.normals[k], radius: racers.radius };
    const ahead = racers.line.target(flight.position, k, flight.velocity.length(), this.field, scratch2);
    bot.waypoint = approachGate(racers.rings[k], racers.normals[k], racers.radius, flight.position, flight.velocity, bot.ship.radius, ahead.clone());
  }

  // ---- SchoolContext ----

  setAutopilot(on: boolean) {
    this.autopilot = on;
  }

  readyOverdrive() {}

  spawnDrone(position: THREE.Vector3, velocity: THREE.Vector3, name = 'Target drone', mass: number = MASS.ship) {
    this.drone ??= this.addShip('drone', name, 'alien');
    if (!this.ships.includes(this.drone)) this.ships.push(this.drone);
    this.drone.name = name;
    this.drone.body.mass = mass;
    this.drone.spawn(position, lookingAt(this.me.flight.position, position, this.me.flight.up(scratch)), this.now);
    this.drone.flight.velocity.copy(velocity);
    this.drone.protectedUntil = this.now;
  }

  removeDrone() {
    if (this.drone) this.removeShip(this.drone);
    this.drone = null;
  }

  /** How often the drills cleared the wreckage (the headless world keeps none; see SchoolContext.clearWreckage). */
  wreckageCleared = 0;
  clearWreckage() {
    this.wreckageCleared++;
  }

  get bot() {
    return this.sparring?.bot.ship ?? null;
  }

  spawnBot(position: THREE.Vector3, armed: boolean, skill: number) {
    this.removeBot();
    const bot = this.addBot('sparring', 'Sparring bot', 'alien', evenSkills(skill));
    bot.armed = armed;
    this.sparring = { bot, armed };
    bot.ship.spawn(position, lookingAt(position, this.me.flight.position), this.now);
    bot.ship.protectedUntil = this.now;
  }

  removeBot() {
    if (this.sparring) this.removeShip(this.sparring.bot.ship);
    this.sparring = null;
  }

  /** A gunner's shot for show (see Game.drillShot): whether it passed the own hull. */
  fireAt(from: THREE.Vector3, through: THREE.Vector3): boolean {
    return raySphere(from, scratch.subVectors(through, from).normalize(), this.me.flight.position, this.me.radius) !== null;
  }

  fine(coins: number) {
    this.fined = coins;
  }

  /** A drill's alarm: the simulated Host reads the drill's own state instead (its zone, its mark). */
  alarm() {}

  claims(): Claim[] {
    return claimsIn(this.field, DETAIL);
  }

  stage(name: SceneName | null) {
    this.scene = name;
  }

  feel() {}

  /** The Gullet's plate: the simulated Host looks at it for GULLET_STAY seconds and leaves by it. */
  gulletPlate(open: boolean) {
    this.plateAt = open ? this.now : null;
  }

  get gulletLeft() {
    return this.plateAt !== null && this.now - this.plateAt > GULLET_STAY;
  }

  get gulletRegular() {
    return this.campaign.gullet;
  }

  visitGullet() {
    this.campaign.gullet = true;
  }

  private plateAt: number | null = null;

  boost(through: THREE.Vector3) {
    coilPush(this.me.flight.velocity, through, MAX_SPEED);
  }

  arm(item: 'torpedo' | 'nova') {
    if (item === 'nova') this.me.nova = true;
    else this.me.torpedoes = Math.max(this.me.torpedoes, DRILL_TORPEDOES);
  }

  torpedoAt(from: Ship) {
    this.torpedoList.launch(`${from.id}.${from.torpedoesFired++}`, from, this.me, from.nose(new THREE.Vector3()), Torpedoes.launchVelocity(from), this.now, true);
  }

  get torpedoes() {
    return this.torpedoList.list.length;
  }

  get incoming() {
    return this.torpedoList.list[0]?.position ?? null;
  }

  get tracked() {
    return this.torpedoList.list.some((torpedo) => torpedo.target === this.me);
  }

  spawnJumpers(rock: string | null, rig: THREE.Vector3, count: number, skill: Skill | readonly Skill[], names: readonly string[] = ['Saw'], hold = SAW_DISTANCE, guard = false, hooks = false, prefix = 'jumper') {
    this.removeJumpers();
    const bots: Bot[] = [];
    for (let i = 0; i < count; i++) {
      const bot = this.addBot(`${prefix}${i}`, names[i % names.length], i % 2 ? 'alien' : 'human', skillsFrom(Array.isArray(skill) ? (skill[i] ?? skill[skill.length - 1]) : (skill as Skill)));
      bot.ship.team = JUMPER_TEAM;
      const angle = (i / count) * Math.PI * 2;
      const at = new THREE.Vector3(cos(angle) * hold, hold * 0.5, sin(angle) * hold).add(rig);
      bot.ship.spawn(at, lookingAt(at, rig), this.now);
      bot.ship.protectedUntil = this.now;
      bots.push(bot);
    }
    this.jumpers = { bots, rock, rig: rig.clone(), hold, hits: 0, guard, hooks, spares: false, blanks: false };
  }

  moveJumpers(to: THREE.Vector3) {
    this.jumpers?.rig.copy(to);
  }

  removeJumpers() {
    for (const bot of this.jumpers?.bots ?? []) this.removeShip(bot.ship);
    this.jumpers = null;
  }

  get jumpersDown() {
    return this.jumpers?.bots.filter((bot) => !bot.ship.alive).length ?? 0;
  }

  get rigWear() {
    return this.jumpers?.hits ?? 0;
  }

  wingman(name: string, skill: Skill, at: THREE.Vector3) {
    this.removeWingman();
    const bot = this.addBot('wingman', name, 'human', skillsFrom(skill));
    this.wingmanBot = bot;
    bot.ship.team = this.me.team = ALLY_TEAM;
    bot.ship.spawn(at, lookingAt(at, this.me.flight.position), this.now);
    bot.ship.protectedUntil = this.now;
  }

  removeWingman() {
    if (this.wingmanBot) this.removeShip(this.wingmanBot.ship);
    this.wingmanBot = null;
    this.me.team = -1;
  }

  get spare(): Skills {
    return spareSkills(this.campaign.habits);
  }

  flock(positions: readonly THREE.Vector3[], names: readonly string[], velocity: THREE.Vector3) {
    for (const gone of this.flockShips.splice(positions.length)) this.removeShip(gone);
    for (let i = this.flockShips.length; i < positions.length; i++) {
      // in formation, never a target
      const ship = this.addShip(`flock${i}`, names[i % names.length], i % 2 ? 'alien' : 'human');
      ship.spawn(positions[i], lookingAt(positions[i], scratch.copy(positions[i]).add(velocity)), this.now);
      ship.protectedUntil = Infinity;
      this.flockShips.push(ship);
    }
    this.flockShips.forEach((ship, i) => {
      ship.flight.position.copy(positions[i]);
      ship.flight.velocity.copy(velocity);
    });
  }

  armLeader() {
    const leader = this.jumpers?.bots[0]?.ship;
    leader?.outfit(hullLooks(leader.type, BOT_GEAR));
  }

  announce() {}

  goldTime() {
    this.gold = true;
  }

  pelt(at: THREE.Vector3, direction: THREE.Vector3, ship?: Ship) {
    const hull = ship ?? this.me;
    if (hull.alive) this.laserHit(hull, at, direction, null, SHOWER_WEIGHT);
  }

  brawl() {
    for (const bot of this.jumpers?.bots ?? []) bot.ship.team = -1;
  }

  blanks() {
    if (this.jumpers) this.jumpers.blanks = true;
  }

  ambush(count: number, skill: number, names: readonly string[], hold: number) {
    const actors = this.jumpers?.bots.map((bot) => bot.ship) ?? [];
    const rig = this.jumpers?.rig ?? new THREE.Vector3();
    this.jumpers = null;
    this.spawnJumpers(null, rig, count, skill, names, hold, false, false, AMBUSH_PREFIX);
    const raiders = this.jumpers!.bots;
    actors.forEach((actor, i) => {
      if (actor.alive) raiders[i % raiders.length].ship.kills++;
      this.removeShip(actor);
    });
  }

  get jumperKills() {
    return this.jumpers?.bots.map((bot) => bot.ship.kills) ?? [];
  }

  get leaderHull() {
    return this.jumpers?.bots[0]?.ship.hull ?? 0;
  }

  spareClones() {
    if (this.jumpers) this.jumpers.spares = true;
  }

  standDown(to: THREE.Vector3) {
    if (!this.jumpers) return;
    this.jumpers.guard = false;
    this.jumpers.rig.copy(to);
    this.jumpers.hold = 0;
  }

  jumperNear(point: THREE.Vector3, reach: number) {
    return !!this.jumpers?.bots.some((bot) => bot.ship.alive && bot.ship.flight.position.distanceTo(point) < reach);
  }

  choose(choice: Choice) {
    if (!this.choices.includes(choice)) this.choices.push(choice);
  }

  get leaderDown() {
    return !!this.jumpers && !this.jumpers.bots[0].ship.alive;
  }

  spawnRacers(rings: THREE.Vector3[], normals: THREE.Vector3[], radius: number, laps: number, count: number, skill: number, start: THREE.Vector3, names: readonly string[] = ['Nix', 'Bean', 'Spark'], skills?: readonly number[]) {
    this.removeRacers();
    // beside the start, to either side in turn, each facing the first ring
    const grid = lookingAt(start, rings[0]);
    const bots = Array.from({ length: count }, (_, i) => {
      const bot = this.addBot(`racer${i}`, names[i % names.length], i % 2 ? 'human' : 'alien', evenSkills(skills?.[i] ?? skill));
      const at = new THREE.Vector3((i % 2 ? 1 : -1) * (i + 1) * RIVAL_GAP, 0, 0).applyQuaternion(grid).add(start);
      bot.ship.spawn(at, lookingAt(at, rings[0]), this.now);
      bot.ship.protectedUntil = this.now;
      return bot;
    });
    this.racers = { bots, rings, normals, radius, line: new RacingLine(rings, true), laps, passed: new Array(count).fill(0), sides: new Array(count).fill(NaN), finished: 0 };
  }

  removeRacers() {
    for (const bot of this.racers?.bots ?? []) this.removeShip(bot.ship);
    this.racers = null;
  }

  get racersFinished() {
    return this.racers?.finished ?? 0;
  }

  /** Probes are not in any job (see Game.spawnProbe); one asked for waits where it is put. */
  spawnProbe(position: THREE.Vector3, _kind: ItemKind): THREE.Vector3 {
    return position.clone();
  }

  countdown() {}

  perfectStart() {}

  stall() {}

  /** The voice is busy while the lines it was given last take to say (see WORD_SECONDS). */
  get speaking() {
    return this.voice > 0;
  }

  say(lines: string[]): boolean {
    for (const line of lines) {
      this.said.push(line);
      this.voice += Math.max(LINE_MIN, line.split(/\s+/).length * WORD_SECONDS);
    }
    return true;
  }

  crash() {
    this.voice = 0;
  }

  owe(coins: number) {
    this.owed += coins;
  }

  linkLost() {
    this.voice = 0;
  }

  linkStatic() {}

  agony() {}

  // ---- what the simulated Host reads ----

  /** The ships a drill holds in formation (the Parade's clones, a smuggling run's patrols), as the Host sees them. */
  get formation(): readonly Ship[] {
    return this.flockShips;
  }

  /** Whether the own hook is out (flying or holding): the HUD draws its cable. */
  get hookOut(): boolean {
    return this.tethers.has(this.me);
  }

  /** The nearest torpedo homing on the own ship, if any (the lock warning shows where it comes from). */
  get homing(): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    for (const torpedo of this.torpedoList.list) if (torpedo.target === this.me && (!best || torpedo.position.distanceTo(this.me.flight.position) < best.distanceTo(this.me.flight.position))) best = torpedo.position;
    return best;
  }

  /** The ships of the drill around the own one that are against it: the raiders and an armed sparring bot, alive. */
  get hostiles(): Ship[] {
    const raid = this.jumpers?.blanks ? [] : (this.jumpers?.bots ?? []);
    return [...raid, ...(this.sparring?.armed ? [this.sparring.bot] : [])].map((bot) => bot.ship).filter((ship) => ship.alive && !ship.allyOf(this.me));
  }

  /** The rivals of a mission's race, alive: they race and shoot whoever is ahead of them, as the Host may them. */
  get rivals(): Ship[] {
    return (this.racers?.bots ?? []).map((bot) => bot.ship).filter((ship) => ship.alive);
  }

  /** The rings or pipes of the running attempt, as the Host sees them set out in space (the race's marks, a time trial's coils), with where it counts from. */
  get course(): { points: readonly THREE.Vector3[]; normals: readonly THREE.Vector3[]; next: number; live: boolean; pipes: boolean } | null {
    const attempt = this.attempt;
    return attempt && attempt.normals.length ? attempt : null;
  }

  /** The running attempt of the drill, read as the HUD reads what it shows of it (its rings, its marker); null between attempts. */
  get attempt(): Attempt | null {
    return (this.school as unknown as { attempt: Attempt | null }).attempt;
  }

  /** The drill running now, as the panel names it. */
  get drillIndex() {
    return this.school.stepIndex;
  }
}

/** How one drill of a job went: its seconds, its attempts, the lines that started one over (or the clone's death), and whether it was done. */
export interface DrillRun {
  index: number;
  seconds: number;
  attempts: number;
  fails: string[];
  /** Attempts that failed within QUICK_FAIL seconds of counting: a drill that fails before a Host can act. */
  quick: number;
  done: boolean;
}

/** An attempt that fails within this long (s) of counting fails before a Host can do anything about it. */
export const QUICK_FAIL = 1;

/** How a job went: every drill reached, the deaths of the own clone, and whether all of it was done. */
export interface JobRun {
  done: boolean;
  seconds: number;
  drills: DrillRun[];
  deaths: Deaths;
  /** How often the own clone was printed inside a piece of the field. */
  buried: number;
}

/**
 * Flies a job (see JobWorld) from its first drill until its last is done, or a drill has run
 * `limit` seconds of simulated time, or has been started over `tries` times; how it went.
 * `watch` sees the world after every step (to look into a job that fails).
 */
export function flyJob(mission: Mission, campaign: Campaign, host: Host, limit = 900, tries = 12, watch?: (world: JobWorld) => void): JobRun {
  const world = new JobWorld(mission, campaign, host);
  const drills: DrillRun[] = [];
  let run = null as DrillRun | null;
  let attempt: Attempt | null = null;
  let heard = 0;
  let died = 0;
  let started = 0;
  while (!world.school.finished) {
    const index = world.drillIndex;
    if (run?.index !== index) {
      run = { index, seconds: 0, attempts: 0, fails: [], quick: 0, done: false };
      drills.push(run);
      started = world.now;
      attempt = null;
    }
    const now = world.attempt;
    if (now && now !== attempt) {
      // a new attempt at the same repetition is a start over: the clone lost, or the line said for
      // the fail (a line a drill says on the way, then a death, is the death)
      if (attempt && now.rep === attempt.rep) {
        const line = world.deaths.total > died ? undefined : world.said.slice(heard).pop();
        run.fails.push(line ?? 'clone lost');
        if (line && attempt.seconds < QUICK_FAIL) run.quick++;
      }
      if (!attempt || now.rep === attempt.rep) run.attempts++;
      attempt = now;
      heard = world.said.length;
      died = world.deaths.total;
    }
    if (world.now - started > limit || run.attempts > tries) break;
    world.step();
    watch?.(world);
    run.seconds = world.now - started;
    if (world.drillIndex !== index || world.school.finished) run.done = true;
  }
  return { done: world.school.finished, seconds: world.now, drills, deaths: world.deaths, buried: world.buried };
}
