import * as THREE from 'three';
import type { Assets } from '../assets';
import { CAMPAIGN } from '../music/lines';
import { IDLE, type Controls, type Device } from '../input/input';
import { Turns, type Bot, type Skills } from '../ship/bots';
import { BotBrief, type BriefParts, type BriefWorld } from '../game/botbrief';
import { DrillActors, lendActors, type ActorContext, type DrillWorld } from '../campaign/drillhost';
import { MAX_SPEED, type Ground } from '../ship/flight';
import { Decoys } from '../game/decoys';
import type { WellEscape } from '../game/alarms';
import { Helm, type HelmCues, type HelmWorld } from '../game/helm';
import { WellWatch } from '../game/warnings';
import { Ship } from '../ship/ship';
import { ShipContacts, type ContactWorld } from '../game/contacts';
import { NO_CABIN, NO_SPARKS } from '../game/ports';
import { laserStrike, onDrive, sparesClones, sparesDrives, traceBeam, type BeamWorld } from '../game/laser';
import { StrainHand } from '../ship/strainhand';
import { ringRay } from '../world/gates';
import { FlightSchool, type Attempt, type SchoolContext } from '../game/school';
import { Charges } from '../game/charges';
import { Charging, novaNear, reactorBlast } from '../game/arsenal';
import { coilPush } from '../game/race';
import { HookPlay, type HookWorld } from '../game/hooks';
import type { OrbitState } from '../game/orbit';
import { DRILL_TORPEDOES, Torpedoes, type Torpedo } from '../game/torpedoes';
import { Weapons, type WeaponCues, type WeaponWorld } from '../game/weapons';
import { RoundSolids, type SolidsWorld } from '../game/roundsolids';
import { attribute, Ease, judgeKill, payKill, respawnDelay } from '../game/kills';
import { Spawner } from '../game/spawn';
import { PELT_WEIGHT } from '../game/teacher';
import { NO_CLONE_SECONDS } from '../game/shipstep';
import { KILL_POINTS, type DeathCause } from '../game/deaths';
import { Streaks } from '../game/streaks';
import { Environment, outside, shaded, type EnvironmentWorld } from '../game/environment';
import { sunToward } from '../world/space';
import { hullOf, spareSkills, type Campaign, type Choice, type Mission } from '../campaign/campaign';
import type { SceneName } from '../campaign/scenes';
import type { TalkId } from '../campaign/talks';
import type { ItemKind } from '../game/items';
import { arenaById, DEFAULT_ARENA, type ArenaProfile } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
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
 * lasers along the nose through rock, hulls and the drill's props, torpedoes, the hooks as the
 * game plays them (game/hooks), the orbit readout. What it leaves out is said where it is left out.
 */

/** The simulation steps at 30 frames a second, a slow browser's rate (the game's longest step). */
export const JOB_STEP = 1 / 30;
/** A line takes this long to say (s) per word, and this long at least: Nicole's pace, read off the rendered voice roughly. */
const WORD_SECONDS = 0.38;
const LINE_MIN = 1.5;
/** The simulated Host stays at the Gullet's plate this long (s) before it leaves by it. */
const GULLET_STAY = 3;
/** Nothing of a weapon's outcome is shown or said: nobody watches a job (see game/weapons, WeaponCues). */
const NO_CUES: WeaponCues = {
  hitFleet() {},
  hearDebris() {},
  hit() {},
  popup() {},
  landed() {},
  moment() {},
  warnFriend() {},
  attacked() {},
};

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
  /** The brake's key held: pressed, the flight computer's brake flips and burns to rest, then turns back (see Helm.brakeManeuver). */
  brake: boolean;
  /** The hook's key pressed this step (a toggle: fire, or let go). */
  hook: boolean;
  /** The self-destruct's key held. */
  selfDestruct: boolean;
  /** The overdrive's key pressed this step (see Helm.overdrive). */
  overdrive?: boolean;
  /** The decoy's key pressed this step (see Weapons.dropDecoy). */
  decoy?: boolean;
  /** A torpedo fired this step. */
  torpedo: boolean;
  /** The mining charge's key held (see game/charges). */
  charge?: boolean;
  /** The autopilot as the Host wants it: its key pressed where it is otherwise (left out: as it is). */
  autopilot?: boolean;
  /** The skip's key pressed with an easing offered: the Host takes it (see FlightSchool.accept). */
  ease?: boolean;
}

/** A simulated Host: given the world as the HUD shows it, its hands for the step. */
export type Host = (world: JobWorld) => Hands;

/** What happened to the clones of a job, for the test's verdict. */
export interface Deaths {
  /** Deaths of the own clone by cause. */
  causes: Record<string, number>;
  total: number;
  /** The causes in the order the clones died. */
  list: string[];
}

const gravity = new THREE.Vector3();
/** A beam's muzzle, direction and end (see fireLaser). */
const muzzle = new THREE.Vector3();
const beamForward = new THREE.Vector3();
const beamEnd = new THREE.Vector3();
/** No wreckage stops a beam in a job's place (see beamWorld). */
const NO_BEAM_WRECKS: BeamWorld['wrecks'] = { raycast: () => null };
/** A job's place has no wreckage the ships meet (see contactWorld), and nobody sees scrape marks. */
const NO_WRECKS: ContactWorld['wrecks'] = { overlap: () => null, remove() {} };
const NO_SCRAPES: ContactWorld['scrapes'] = { add() {} };
/** A job's place has no sponsor probes for a hook to bite (see hookWorld). */
const NO_PROBES: HookWorld['probes'] = { list: [], find: () => null, hook() {}, letGo() {} };

/** A job's place has no sponsor probes to lure a bot (see briefWorld). */
const NO_LURE: BriefWorld['probes'] = { nearest: () => null };
/** A job's sun burns no hull, and it has no battleship, solar flare, comet or Capture the Flag a bot is told of (see BotBrief). */
const NO_FLEET: BriefParts['fleetPlay'] = { danger: () => null, shade: () => null, siege: () => null };
const NO_FLARE: BriefParts['lastStanding'] = { flee: () => null, pocketRadius: 0, pocket: new THREE.Vector3() };
const NO_COMET: BriefParts['cometPlay'] = { danger: () => null };
const NO_FLAGS: BriefParts['flagPlay'] = { role() {} };
/** Where the sun stands, read by a bot only besieging a battleship, which no job has. */
const NO_SUN = new THREE.Vector3(1, 0, 0);

/**
 * One job of the campaign in flight: its place's field, the own clone in the campaign's hull, the
 * drill's ships, and the flight school running the job's drills, stepped JOB_STEP at a time. It is
 * the drills' SchoolContext, filled in each step as the game's Teacher.teach (game/teacher) does; the drill's people
 * in it are the game's (see campaign/drillhost, lendActors).
 */
export interface JobWorld extends ActorContext {}
export class JobWorld implements SchoolContext {
  readonly field: AsteroidField;
  readonly school: FlightSchool;
  readonly ships: Ship[] = [];
  readonly bots = new Map<Ship, Bot>();
  /** Whose turn it is among the bots to look and decide (see ship/bots, Turns), dealt as the game deals them. */
  private readonly turns = new Turns();
  /** Every ship's kills within a streak's gap, as the game counts them (see game/streaks). */
  private readonly streaks = new Streaks();
  readonly me: Ship;
  readonly deaths: Deaths = { causes: {}, total: 0, list: [] };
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
  /** Torpedoes and decoys fired, dropped and set off as the game does (see game/weapons): a hit by its warhead and closing speed, plating first. */
  private readonly weapons: Weapons;
  /** The clone's mining charges, set and going off as the game's do (see game/arsenal, Charging). */
  private readonly charging: Charging;
  /** The ships against the place and each other, as the game runs them (see game/contacts). */
  private readonly shipContacts: ShipContacts;
  /** Every hook out, the own clone's and the bots', fired, biting, pulling and let go as the game plays them (see game/hooks). */
  private readonly hooks: HookPlay;
  /** What each bot is told, thinks and does besides flying, as the game tells and runs it (see game/botbrief). */
  private readonly brief: BotBrief;
  /** The sun's and an air's heat and the Ministry's charge at an arena's edge, as the game's are (see game/environment). */
  private readonly environment = new Environment(this.environmentWorld(), NO_SPARKS, NO_CABIN, { glitch() {} }, () => 1);
  /** The drill's people, set out and taken away as the game's are (see campaign/drillhost); nobody sees a gunner's shot. */
  private readonly actors = new DrillActors(this.drillWorld(), { gunnerShot() {} });
  /** The own ship's flight computer, the game's (see game/helm), and the brake's key as the Host's hands hold it this step. */
  private readonly helm: Helm;
  private brakeKey = false;
  private noClone = false;
  /** How often the own clone was printed inside a piece of the field. */
  buried = 0;
  /** How easy the bots go on the Host, as the game reckons it (see game/kills, Ease). */
  private readonly goingEasy = new Ease();
  private shipCount = 0;

  // what the drills read and set (see SchoolContext)
  controls: Controls = { ...IDLE };
  braking = false;
  hooked = false;
  hookedShip: Ship | null = null;
  hookedRock: SchoolContext['hookedRock'] = null;
  impactAhead = false;
  orbit: OrbitState | null = null;
  get autopilot() {
    return this.helm.autopilot;
  }
  set autopilot(on: boolean) {
    this.helm.autopilot = on;
  }
  keepDrift = false;
  towDrone = false;
  cruise = 0;
  cockpit = false;
  device: Device = 'keyboard';
  now = 0;
  dt = JOB_STEP;
  rocksBroken = 0;
  /** The clone's mining charges (see game/charges). */
  readonly charges = new Charges();
  rigBeams = 0;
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
    this.weapons = new Weapons(this.weaponWorld(), NO_SPARKS, NO_CABIN, NO_CUES);
    this.charging = this.newCharging();
    this.hooks = new HookPlay(this.hookWorld(), NO_SPARKS, NO_CABIN, { brace() {} });
    this.helm = new Helm(this.helmWorld(), this.hooks, NO_SPARKS, NO_CABIN, this.helmCues());
    this.brief = new BotBrief(this.briefWorld(), {
      arsenal: { novaNear: (ship, range) => novaNear(this.ships, ship, range) },
      fleetPlay: NO_FLEET,
      lastStanding: NO_FLARE,
      cometPlay: NO_COMET,
      flagPlay: NO_FLAGS,
      weapons: this.weapons,
      hooks: this.hooks,
      helm: this.helm,
    });
    lendActors(this, this.actors);
    this.school = new FlightSchool(null, start, mission);
    // nothing is shown, so no dice are thrown for the looks: Math.random is the pilots' hands', seeded per job
    this.shipContacts = new ShipContacts(this.contactWorld(), NO_SPARKS, NO_CABIN, () => 1);
    this.enter(arenaById(this.school.arena ?? '') ?? DEFAULT_ARENA);
    this.respawn(this.me);
    this.autopilot = this.school.startsWithAutopilot;
  }

  // ---- the game's round, stepped ----

  /** One step of the job: the Host's hands, every ship, the field, the hook, then the drill (as the game's updateRound runs them). */
  step() {
    const now = (this.now += JOB_STEP);
    this.voice = Math.max(0, this.voice - JOB_STEP);
    this.goingEasy.fade(JOB_STEP);
    const hands: Hands = this.me.alive && !this.scene ? this.host(this) : { controls: IDLE, brake: false, hook: false, selfDestruct: false, torpedo: false };
    this.selfDestructing = hands.selfDestruct;
    // the skip's key with an easing offered and nothing left to say takes it, as the game's does (see Teacher.skip)
    if (hands.ease && this.voice <= 0 && !this.school.waiting) this.school.accept();
    const mine = this.flightComputer(hands);
    // braking as the game's drills read it: the brake's switch on and braking (see Helm.brakeManeuver)
    this.braking = this.helm.brakePhase === 'brake';
    if (hands.torpedo && this.me.alive) this.weapons.fireTorpedo(this.me);
    if (hands.overdrive) this.helm.overdrive();
    if (hands.decoy) this.weapons.dropDecoy(this.me);
    this.charging.update(this.me, this.now, JOB_STEP, !!hands.charge && this.me.alive);
    this.actors.press(this.me);
    this.turns.deal([...this.bots.values()], JOB_STEP);
    for (const ship of [...this.ships]) {
      if (!ship.alive) {
        this.reprint(ship);
        continue;
      }
      const bot = this.bots.get(ship);
      // what a bot is told on its turn, what it thinks and what it does besides flying, as the game runs it (see game/botbrief)
      const thought = bot ? this.brief.think(bot, this.turns.has(bot), now) : null;
      if (bot) this.brief.act(bot, false, JOB_STEP, now);
      // the target drone keeps its drive turned to the pilot (see DrillActors.turnDrone)
      this.actors.turnDrone(ship, this.me);
      // in a scene in person the hull waits in its clamps
      const steered = ship === this.me ? (this.scene ? IDLE : mine) : (thought ?? IDLE);
      const holds = steered.fire && ((this.spares(ship) && !this.onDrive(ship)) || (this.harpooner(ship) && this.onDrive(ship)));
      const controls = holds ? { ...steered, fire: false } : steered;
      // in the game's order (see ShipStep.fly): an overdrive's shove under way reaches the hull
      // over its seconds (see Helm.shove), then a dodge's kick of the thrusters (see Ship.dodgeStep),
      // then the pull from outside
      ship.shoveStep(JOB_STEP);
      ship.dodgeStep(JOB_STEP);
      outside(this.field, ship, JOB_STEP, gravity, this.under);
      ship.inShadow = shaded(this.field, ship.flight.position, sunToward(this.venue.sun));
      ship.sunlight = this.venue.sunlight;
      if (ship.update(JOB_STEP, now, controls, gravity)) this.fireLaser(ship);
      // the nozzles' step ends a dodge's kick
      ship.fireJets(JOB_STEP, now);
      this.environment.friction(ship, JOB_STEP, now);
      this.environment.keepInArena(ship, now);
      this.shipContacts.collide(ship, JOB_STEP, now);
    }
    this.shipContacts.collideShips(now);
    // the own hook's key pressed this step: it fires, or lets go (see Game.hookOwn)
    if (hands.hook && this.me.alive && !this.scene) this.hooks.press(now);
    this.hooks.updateHooks(JOB_STEP);
    this.torpedoList.update(JOB_STEP, now, this.field, this.ships, this.weapons.detonate, this.solids.touchesSolid);
    this.decoyList.update(JOB_STEP, now, this.torpedoList.list);
    this.teach();
    // then the field steps on, its pieces meeting each other and the ground (see Game.draw, knock)
    this.field.update(JOB_STEP);
    this.contacts.run(this.field);
    this.field.crumble();
  }
  private readonly contacts = new FieldContacts();

  /** The flight computer of the own ship, the game's (see game/helm): the Host's stick through its hands under g, its brake key as the game's switch (the simulated Host flies in free drift, see Host). */
  private flightComputer(hands: Hands): Controls {
    // the autopilot's key, pressed where the Host wants it otherwise
    if (hands.autopilot !== undefined && hands.autopilot !== this.autopilot) this.setAutopilot(hands.autopilot);
    this.brakeKey = hands.brake;
    // a clone's hands under extreme g: the stick late and unsteady (see ship/strainhand and game/hands)
    return this.helm.fly(this.strainHand.step(hands.controls, this.me.alive ? this.me.extreme : 0, JOB_STEP, Math.random, this.strained));
  }

  /** What the aim assist holds (see Helm.aimTarget): a ship of another side or a rival's torpedo in sight closest to the nose within its cone and reach. */
  aimTarget(): Ship | Torpedo | null {
    return this.helm.aimTarget();
  }

  /** How far along a beam (within `max`) a drill's hull or a ring's housing stops it, or null (see RoundSolids.ray, ringsRay). */
  private solidAlong(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null {
    let best = this.school.hullRay(origin, direction, max);
    this.school.eachRing((center, facing, radius) => {
      const at = ringRay(center, facing, radius, origin, direction, best ?? max);
      if (at !== null) best = at;
    });
    return best;
  }

  /**
   * The round as the game's flight computer reads it (see game/helm): the job's ship, field,
   * torpedoes and clock, the drill's rings, hulls and the opening flown for next; no course, no
   * wreckage, no battleship.
   */
  private helmWorld(): HelmWorld {
    const job = this;
    return {
      get me() {
        return job.me;
      },
      get ships() {
        return job.ships;
      },
      get field() {
        return job.field;
      },
      get torpedoes() {
        return job.torpedoList;
      },
      get time() {
        return job.now;
      },
      roundMode: 'deathmatch',
      course: null,
      rings: [],
      get school() {
        return job.school;
      },
      wrecks: NO_BEAM_WRECKS,
      fleet: null,
      solids: { ray: (origin, direction, max) => job.solidAlong(origin, direction, max) },
      destroyed: (victim, killer, cause, what) => job.destroyed(victim, killer, cause ?? null, what),
    };
  }

  /** The Host's keys as the flight computer reads them: the brake's key as the hands hold it, no flip; a drill's drift; nothing shown. */
  private helmCues(): HelmCues {
    const job = this;
    return {
      playing: true,
      get brakeKey() {
        return job.brakeKey;
      },
      flipKey: false,
      get keepDrift() {
        return job.keepDrift;
      },
      get cruise() {
        return job.cruise;
      },
      flashCourse() {},
      trail() {},
      aimed() {},
    };
  }

  private readonly decoyList = new Decoys(new THREE.Texture());

  /**
   * The round as the game's weapons read it (see game/weapons): the job's ships, field and clock,
   * no battleship, nobody else to tell and nothing shown; a death counted under what dealt it.
   */
  private weaponWorld(): WeaponWorld {
    const job = this;
    return {
      get time() {
        return job.now;
      },
      me: this.me,
      ships: this.ships,
      field: this.field,
      fleet: null,
      torpedoes: this.torpedoList,
      decoys: this.decoyList,
      online: null,
      roundOver: false,
      destroyed: (victim, killer, cause, what) => this.destroyed(victim, killer, cause ?? null, what),
    };
  }

  /** What sets off a torpedo besides rock and hull (see game/roundsolids): the job's rings and hulls and another's torpedo; a job's place has no wreckage, probes or comet. */
  private readonly solids = new RoundSolids(
    ((job: JobWorld) => ({
      get school() {
        return job.school;
      },
      get torpedoes() {
        return job.torpedoList;
      },
      get field() {
        return job.field;
      },
      rings: [],
      flags: null,
      wrecks: { ...NO_WRECKS, ...NO_BEAM_WRECKS },
      probes: NO_PROBES,
      shower: null,
      course: null,
    }))(this) as unknown as SolidsWorld,
  );

  /**
   * The round as the game's laser looks for a beam's end (see game/laser, BeamWorld): the job's
   * field, ships, torpedoes and clock, the drill's hulls and rings as its solids (see solidAlong);
   * no wreckage, no battleship.
   */
  private readonly beamWorld: BeamWorld = ((job: JobWorld) => ({
    get field() {
      return job.field;
    },
    wrecks: NO_BEAM_WRECKS,
    get ships() {
      return job.ships;
    },
    fleet: null,
    solids: { ray: (origin, direction, max) => job.solidAlong(origin, direction, max) },
    get torpedoes() {
      return job.torpedoList;
    },
    get time() {
      return job.now;
    },
  }))(this);

  /** A gravity well's hold on the own ship, read as the game's flight computer reads it (see WellWatch in game/warnings). */
  private readonly well = new WellWatch();
  /**
   * What still gets the own ship out of a well while its alarm sounds, as the alarm calls it (see
   * WellWatch.call): the drive alone, only the overdrive first, or nothing; null while it is quiet.
   */
  get escape(): WellEscape | null {
    return this.well.call;
  }
  private readonly strainHand = new StrainHand();
  private readonly strained: Controls = { ...IDLE };

  /** The drill for this step, as the game's Teacher.teach: the context filled in, the arena changed where the drill flies elsewhere. */
  private teach() {
    const own = this.hooks.tethers.get(this.me);
    this.hooked = !!own?.anchor && own.flying <= 0;
    this.hookedShip = this.hooked ? (own!.anchor!.ship ?? null) : null;
    this.hookedRock = this.hooked ? (own!.anchor!.rock ?? null) : null;
    // the orbit readout as the HUD shows it, with Nicole's wells module (the alarm sounds without it)
    this.well.read(this.me, this.field.well, this.campaign.modules.includes('wells'), this.autopilot, this.now);
    this.orbit = this.well.state;
    const arena = arenaById(this.school.arena ?? '') ?? DEFAULT_ARENA;
    if (arena !== this.venue) {
      this.enter(arena);
      if (this.me.alive) this.respawn(this.me);
    }
    this.waypoint = this.school.update(this);
  }


  /** The place's field, generated anew (see Game.enterArena). */
  private enter(arena: ArenaProfile) {
    this.hooks.clearHooks();
    this.venue = arena;
    this.field.generate(arena.layout);
    this.contacts.reset();
  }

  /** The ground under the own ship while it rides it (see game/environment, outside). */
  private readonly under: Ground = { normal: new THREE.Vector3(), gap: 0 };

  /**
   * The job's place as the game's surroundings read it (see game/environment): its field, venue
   * and ships, the drill's school (no plumes, all the time to find back into an arena); a death
   * counted under what dealt it, nothing shown and no alarm raised.
   */
  private environmentWorld(): EnvironmentWorld {
    const job = this;
    return {
      get me() {
        return job.me;
      },
      get field() {
        return job.field;
      },
      get venue() {
        return job.venue;
      },
      get school() {
        return job.school;
      },
      ships: this.ships,
      get bots() {
        return [...job.bots.values()];
      },
      alarms: { raise() {} },
      destroyed: (victim, killer, cause) => this.destroyed(victim, killer, cause ?? null),
    };
  }

  /**
   * The job's place as the game's ship contacts see it (see game/contacts): its field, the
   * drill's rings and moored hulls, its ships; no battleship, wreckage, race gates or other
   * browser, and nobody watching (NO_SPARKS, NO_CABIN).
   */
  private contactWorld(): ContactWorld {
    return {
      field: this.field,
      school: this.school,
      wrecks: NO_WRECKS,
      rings: [],
      course: null,
      fleet: null,
      me: this.me,
      ships: this.ships,
      scrapes: NO_SCRAPES,
      solids: { gateStruck: -1, touchesRing: (position, radius, normal) => this.school.touchesRing(position, radius, normal) },
      online: null,
      roundId: 0,
      destroyed: (victim, killer, cause, what) => this.destroyed(victim, killer, cause ?? null, what),
    };
  }

  /**
   * A ship's laser fires along its nose, the beam ending where the game's laser ends it (see
   * game/laser, traceBeam; Combat.fireLaser): a torpedo before all else goes off and scores as the
   * game scores it (see Weapons.shootDown), then a hull, a drill's prop or a ring's housing, then
   * rock. A job's place has no wreckage or battleship.
   */
  private fireLaser(shooter: Ship) {
    // a shot is loud: the shooter shows up on the sensors again (see Ship.silent)
    shooter.loudAt = this.now;
    shooter.protectedUntil = Math.min(shooter.protectedUntil, this.now);
    // an actor's shot for the cameras flies wide and hurts nothing (see SchoolContext.blanks)
    const raid = this.actors.jumpers;
    const raider = this.actors.isRaider(shooter);
    if (raid?.blanks && raider) return;
    const origin = shooter.nose(muzzle);
    const direction = shooter.flight.forward(beamForward);
    const { asteroidHit, struck, blocked, torpedoHit, length } = traceBeam(this.beamWorld, shooter, origin, direction);
    if (raid && raid.rock === null && blocked !== null && raider) {
      // the Loose fire harpoons at the tugs they raid, never beams
      if (raid.hooks) {
        if (this.school.harpoonAlong(origin, direction, blocked + 1, shooter)) return;
      } else if (this.school.bargeRay(origin, direction, blocked + 1) !== null) raid.hits++;
    }
    const end = beamEnd.copy(origin).addScaledVector(direction, length);
    if (blocked !== null && shooter === this.me) this.school.struck(end);
    if (torpedoHit) this.weapons.shootDown(torpedoHit.torpedo, shooter);
    if (struck) this.laserHit(struck, origin, direction, shooter);
    const asteroid = asteroidHit?.asteroid;
    if (!asteroid) return;
    if (shooter === this.me && asteroidHit!.part) this.rigBeams++;
    if (raid && asteroidHit!.part && asteroid.id === raid.rock && raider) {
      raid.hits++;
      return;
    }
  }

  /** The clone's mining charges as the game runs them (see game/arsenal, Charging): set with the key held close to a rock, going off on their fuse, breaking rock and hurting a hull too close. */
  private newCharging(): Charging {
    return new Charging({ ships: this.ships, field: this.field, charges: this.charges, alarms: { raise() {} }, destroyed: (victim, killer, cause, what) => this.destroyed(victim, killer, cause ?? null, what) }, NO_SPARKS, NO_CABIN, {
      hearDebris() {},
      broke: (rock) => {
        this.rocksBroken++;
        this.brokenAt.copy(rock.object.position);
        this.brokenId = rock.id;
        this.brokenReach = rock.radius;
      },
    });
  }

  blast(at: THREE.Vector3) {
    this.charging.blast(at, this.me, this.now);
  }

  mining(count: number) {
    this.charges.arm(count);
  }

  get chargesLeft() {
    return this.charges.carried;
  }

  /** A beam through a ship, as the game's laser decides it (see game/laser, laserStrike; Combat.applyLaserHit): plating first, a raider who spares clones only scorching a hull worn down. */
  private laserHit(ship: Ship, origin: THREE.Vector3, direction: THREE.Vector3, shooter: Ship | null, weight = 1) {
    const { kind, status, serious } = laserStrike(ship, origin, direction, shooter, this.now, weight, this.actors.jumpers, this.actors.racers);
    if (kind !== 'hit' || status === 'protected') return;
    // a bot hit in the drive turns to the shooter
    if (shooter && serious) this.bots.get(ship)?.struck(shooter, this.now);
    if (status === 'destroyed') this.destroyed(ship, shooter, shooter ? null : 'shower', 'laser');
  }

  /**
   * A ship lost, its kill judged and paid as the game's kill accounting does it (see game/kills;
   * Combat.shipDestroyed): a crash soon after a shove the shover's knockout, the kill counted for
   * its killer, its clone's wait. The own clone's death is counted under what struck it (`cause`,
   * else `what`): the place for a knockout too, since the clone crashed into it.
   */
  private destroyed(victim: Ship, killer: Ship | null, cause: DeathCause, what?: string) {
    const struck = cause ?? what ?? 'rock';
    ({ killer, cause } = attribute(victim, killer, cause, what, this.now));
    // a drive shot to nothing: its reactor went critical, and takes a little of the space round it along (see Combat.shipDestroyed)
    if (victim.drive <= 0 && cause !== 'self' && cause !== 'nova') reactorBlast(this.reactorWorld, NO_CABIN, victim);
    victim.respawnAt = this.now + respawnDelay(false, victim === this.me);
    this.goingEasy.died(victim, killer, this.me);
    const score = judgeKill(victim, killer, cause, this.now, { roundOver: false, own: this.me, killPoints: KILL_POINTS, streaks: this.streaks });
    payKill(victim, killer, cause, score, KILL_POINTS);
    if (victim === this.me) {
      this.deaths.total++;
      this.deaths.causes[struck] = (this.deaths.causes[struck] ?? 0) + 1;
      this.deaths.list.push(struck);
    }
    // no cable survives a clone, its own nor one hooked on its hull (see Game.dropCables)
    this.hooks.dropCables(victim);
  }

  /** The job's ships a reactor gone critical reaches, on its clock (see game/arsenal, reactorBlast). */
  private readonly reactorWorld = ((job: JobWorld) => ({
    get time() {
      return job.now;
    },
    get me() {
      return job.me;
    },
    get ships() {
      return job.ships;
    },
    destroyed: (victim: Ship, killer: Ship | null, cause?: DeathCause, what?: string) => job.destroyed(victim, killer, cause ?? null, what),
  }))(this);

  /** A dead ship's next clone (see ShipStep.fly): the own one at the job's start; the drill's people stay down (see DrillActors.staysDown). */
  private reprint(ship: Ship) {
    if (this.now < ship.respawnAt || this.actors.staysDown(ship)) return;
    if (ship === this.me && this.school.lastClone && !this.noClone) {
      this.noClone = true;
      ship.respawnAt = this.now + NO_CLONE_SECONDS;
      return;
    }
    this.noClone = false;
    this.respawn(ship);
  }

  /**
   * A clone printed where the game prints it (see game/spawn, Spawner.place): the own one where the
   * job's story starts (the mission's start, else the place's), any other on the field's edge
   * clear of rock and wells, far from its enemies and hidden from them; no cable comes along.
   */
  private respawn(ship: Ship) {
    this.hooks.dropCables(ship);
    this.spawner.place(ship);
    if (ship === this.me && this.field.overlap(ship.flight.position, ship.radius)) this.buried++;
  }

  /** The job's place as a new clone's place reads it (see game/spawn, SpawnWorld): no course, flare or sides. */
  private readonly spawner = ((job: JobWorld) =>
    new Spawner({
      online: null,
      get time() {
        return job.now;
      },
      get me() {
        return job.me;
      },
      get ships() {
        return job.ships;
      },
      course: null,
      get field() {
        return job.field;
      },
      get venue() {
        return job.venue;
      },
      get mission() {
        return job.mission;
      },
      survival: false,
      flags: null,
    }))(this);

  /**
   * The round as the game's hooks read it (see game/hooks, HookWorld): the job's clock, ships,
   * field and torpedoes, the drill's drone and sparring bot; no cores, probes or other browser,
   * and the campaign lends no hook (its ship has what it was fitted with).
   */
  private hookWorld(): HookWorld {
    const job = this;
    return {
      get time() {
        return job.now;
      },
      me: this.me,
      ships: this.ships,
      get field() {
        return job.field;
      },
      flags: null,
      probes: NO_PROBES,
      torpedoes: this.torpedoList,
      online: null,
      get drone() {
        return job.drone;
      },
      get towDrone() {
        return job.towDrone;
      },
      get sparring() {
        return job.actors.sparring?.bot ?? null;
      },
      lendsHook: false,
      destroyed: (victim, killer, cause, what) => this.destroyed(victim, killer, cause ?? null, what),
    };
  }

  // ---- the drill's ships (see campaign/drillhost) ----

  /** The job as the drill's people read it (see DrillActors): its clock, own clone and ships; a death counted as the job counts it. */
  private drillWorld(): DrillWorld {
    const job = this;
    return {
      get time() {
        return job.now;
      },
      get me() {
        return job.me;
      },
      addShip: (id, name, type) => this.addShip(id, name, type),
      removeShip: (ship) => this.removeShip(ship),
      enlist: (bot) => void this.bots.set(bot.ship, bot),
      destroyed: (victim, killer, cause, what) => this.destroyed(victim, killer, cause ?? null, what),
    };
  }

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
    this.hooks.dropCables(ship);
    this.hooks.forget(ship);
  }

  /** A raider who spares clones, one of the Loose who spare drives, and whether a ship's nose is on a drive, as the game's laser has them (see game/laser). */
  private spares(ship: Ship) {
    return sparesClones(this.actors.jumpers, ship);
  }

  private harpooner(ship: Ship) {
    return sparesDrives(this.actors.jumpers, ship);
  }

  private onDrive(shooter: Ship): boolean {
    return onDrive(this.ships, shooter);
  }

  /**
   * The job as a bot's briefing reads it (see game/botbrief): its field, ships and drill's rings,
   * the drill's raiders, rivals and sparring bot, the bots going easy as the game's do; no course,
   * probes, battleship, flare, comets, flags or edge of a world fought over, and never online.
   */
  private briefWorld(): BriefWorld {
    const job = this;
    return {
      ships: this.ships,
      get field() {
        return job.field;
      },
      course: null,
      rings: [],
      get school() {
        return job.school;
      },
      probes: NO_LURE,
      fleet: null,
      survival: false,
      flags: null,
      get venue() {
        return job.venue;
      },
      overWorld: false,
      sunDirection: NO_SUN,
      online: null,
      roundMode: 'deathmatch',
      get jumpers() {
        return job.actors.jumpers;
      },
      get racers() {
        return job.actors.racers;
      },
      get sparring() {
        return job.actors.sparring?.bot ?? null;
      },
      get sparringArmed() {
        return !!job.actors.sparring?.armed;
      },
      get ease() {
        return job.goingEasy.level;
      },
    };
  }

  // ---- SchoolContext ----

  setAutopilot(on: boolean) {
    this.autopilot = on;
  }

  readyOverdrive() {}

  /** How often the drills cleared the wreckage (the headless world keeps none; see SchoolContext.clearWreckage). */
  wreckageCleared = 0;
  clearWreckage() {
    this.wreckageCleared++;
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

  /** A guest's talk: the simulated Host takes as long over it as over the Gullet's plate. */
  talk(who: TalkId | null) {
    this.gulletPlate(!!who);
  }

  get talkOver() {
    return this.gulletLeft;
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

  /** A drill's torpedo at the own clone, launched as the game launches it (see Weapons.drillTorpedo): from the drone straight at the clone, as out of a tube. */
  torpedoAt(from: Ship) {
    this.weapons.drillTorpedo(from);
  }

  get torpedoes() {
    return this.torpedoList.list.length;
  }

  /** Torpedoes the own clone shot down, as the game's weapons count them (see Weapons.shootDown). */
  get torpedoesDown() {
    return this.weapons.torpedoesDown;
  }

  get torpedoesHit() {
    return this.weapons.torpedoesHit;
  }

  get incoming() {
    return this.torpedoList.list[0]?.position ?? null;
  }

  get tracked() {
    return this.torpedoList.list.some((torpedo) => torpedo.target === this.me);
  }

  get spare(): Skills {
    return spareSkills(this.campaign.habits);
  }

  get bootsTaken(): boolean {
    return this.campaign.snatches > 0;
  }

  get spareNumber(): number {
    return this.campaign.spare;
  }

  /** An aid gone dark is the HUD's alone: nothing a job's verdict reads. */
  dim() {}

  announce() {}

  goldTime() {
    this.gold = true;
  }

  /** The drill flown now is eased (see Drill.ease), and whether any drill of the job was. */
  eased = false;
  easedJob = false;
  ease() {
    this.easedJob = true;
  }

  pelt(at: THREE.Vector3, direction: THREE.Vector3, ship?: Ship) {
    const hull = ship ?? this.me;
    if (hull.alive) this.laserHit(hull, at, direction, null, PELT_WEIGHT);
  }

  choose(choice: Choice) {
    if (!this.choices.includes(choice)) this.choices.push(choice);
  }

  chose(choice: Choice): boolean {
    return this.choices.includes(choice);
  }

  /** Probes are not in any job (see the school context's spawnProbe in game/teacher); one asked for waits where it is put. */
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

  /** A line said at once, as the game's speaker says an urgent one: never over a drill's own line (every line the drills say is one), so only into silence. */
  urge(line: string): boolean {
    return !this.speaking && this.say([line]);
  }

  crash() {
    this.voice = 0;
  }

  owe(coins: number) {
    this.owed += coins;
  }

  /** A shakedown's ratings: nothing a job's verdict reads. */
  shakedown() {}

  linkLost() {
    this.voice = 0;
  }

  linkStatic() {}

  agony() {}

  // ---- what the simulated Host reads ----

  /** The ships a drill holds in formation (the Parade's clones, a smuggling run's patrols), as the Host sees them. */
  get formation(): readonly Ship[] {
    return this.actors.flockShips;
  }

  /** Whether the own hook is out (flying or holding): the HUD draws its cable. */
  get hookOut(): boolean {
    return this.hooks.tethers.has(this.me);
  }

  /** The nearest torpedo homing on the own ship, if any (the lock warning shows where it comes from). */
  get homing(): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    for (const torpedo of this.torpedoList.list) if (torpedo.target === this.me && (!best || torpedo.position.distanceTo(this.me.flight.position) < best.distanceTo(this.me.flight.position))) best = torpedo.position;
    return best;
  }

  /** The ships of the drill around the own one that are against it: the raiders and an armed sparring bot, alive. */
  get hostiles(): Ship[] {
    const { jumpers, sparring } = this.actors;
    const raid = jumpers?.blanks ? [] : (jumpers?.bots ?? []);
    return [...raid, ...(sparring?.armed ? [sparring.bot] : [])].map((bot) => bot.ship).filter((ship) => ship.alive && !ship.allyOf(this.me));
  }

  /** The rivals of a mission's race, alive: they race and shoot whoever is ahead of them, as the Host may them. */
  get rivals(): Ship[] {
    return (this.actors.racers?.bots ?? []).map((bot) => bot.ship).filter((ship) => ship.alive);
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
  /** The causes of the own clone's deaths in this drill, in order. */
  deaths: string[];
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
  /** The Host took an easing in the job (see Drill.ease). */
  eased: boolean;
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
  let deathsFrom = 0;
  while (!world.school.finished) {
    const index = world.drillIndex;
    if (run?.index !== index) {
      run = { index, seconds: 0, attempts: 0, fails: [], quick: 0, done: false, deaths: [] };
      deathsFrom = world.deaths.list.length;
      drills.push(run);
      started = world.now;
      attempt = null;
    }
    const now = world.attempt;
    if (now && now !== attempt) {
      // a new attempt at the same repetition is a start over: the clone lost, or the line said for
      // the fail (a line a drill says on the way, then a death, is the death)
      // (an easing taken starts the attempt over too, see FlightSchool.accept: no fail)
      const line = world.deaths.total > died ? undefined : world.said.slice(heard).pop();
      if (attempt && now.rep === attempt.rep && line !== CAMPAIGN.eased) {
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
    if (world.deaths.list.length > deathsFrom + run.deaths.length) run.deaths = world.deaths.list.slice(deathsFrom);
    if (world.drillIndex !== index || world.school.finished) run.done = true;
  }
  return { done: world.school.finished, seconds: world.now, drills, deaths: world.deaths, buried: world.buried, eased: world.easedJob };
}
