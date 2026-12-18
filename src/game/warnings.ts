import * as THREE from 'three';
import type { Campaign, Module } from '../campaign/campaign';
import { stoneSeconds } from '../campaign/scars';
import { angleTo } from '../detthree';
import { t } from '../i18n/i18n';
import { COMPUTER, TIPS } from '../music/lines';
import { MAIN_THRUST, MAX_TURN_RATE, METERS_PER_UNIT } from '../ship/flight';
import { SAFE_IMPACT } from '../ship/impact';
import { MAX_HEAT, noseOn, type Ship } from '../ship/ship';
import { altitudeIn, finHold, heatInto, LOCK_DEPTH, REACTOR_WASTE, safeSpeed, throughAir } from '../world/air';
import { ARENA_GRACE } from '../world/arena';
import type { ArenaProfile } from '../world/arenas';
import type { AsteroidField, RayHit, Well } from '../world/asteroids';
import { groundBlow } from '../world/hover';
import {
  ALARM_RANK,
  type Alarm,
  type AlarmLevel,
  AlarmTones,
  type Alarms,
  BURNING_AWAY,
  CRITICAL_GLITCHES,
  escapeLoad,
  ESCAPE_EVERY,
  FIELD_CRITICAL,
  FinCue,
  HEART_EXTREME,
  HEART_HULL,
  HEART_WELL,
  HULL_CRITICAL,
  IMPACT_CRITICAL,
  SILENCE_BEFORE,
  SILENCE_COOLDOWN,
  SILENCE_SECONDS,
  WELL_CRITICAL,
  WELL_GAUGE,
  WELL_RELEASE,
  WELL_WARNING,
  wellEscape,
  type WellEscape,
} from './alarms';
import type { Arsenal } from './arsenal';
import type { Bot } from '../ship/bots';
import type { Coach, Tip } from './coach';
import type { CometPlay } from './cometplay';
import type { Environment } from './environment';
import { NOVA_RADIUS } from './items';
import { NOVA_FLEE } from './botbrief';
import { type Orbit, OrbitCalls, orbitable, type OrbitState, readOrbit, wellAlarmLevel } from './orbit';
import type { Cabin } from './ports';
import type { RoundMode } from './race';
import type { SurvivalPlay } from './survivalplay';
import { TORPEDO_BREAK, type Torpedo } from './torpedoes';

/** A torpedo homing on the own ship within this distance sets off TORPEDO INBOUND (units, 2 km); within TORPEDO_CRITICAL it is CRITICAL (units, 500 m). */
export const TORPEDO_WARNING = 40000;
export const TORPEDO_CRITICAL = 10000;
/**
 * Nicole counts an incoming torpedo down at these distances (units: 1000, 500, 300, 200, 100 m),
 * each mark only while TORPEDO_MARK_SECONDS remain at the closing speed: a mark said later would
 * talk over the moment to act.
 */
export const TORPEDO_MARKS: readonly (readonly [number, string])[] = [
  [20000, COMPUTER.torpedo1000],
  [10000, COMPUTER.torpedo500],
  [6000, COMPUTER.torpedo300],
  [4000, COMPUTER.torpedo200],
  [2000, COMPUTER.torpedo100],
];
export const TORPEDO_MARK_SECONDS = 2.2;
/** Nicole's tips: while one is said, she does not cut it off with the call of a torpedo. */
const TIP_LINES: ReadonlySet<string> = new Set(Object.values(TIPS));
/** Nicole tells the own pilot to take cover from a sun that burns once it has heated the hull this far (of 100), early in a round (see Coach, its tip `sun`). */
export const SUN_TIP_HEAT = 25;
/**
 * The air's heat alarm (see airAlarm): WARNING from AIR_HOT of the laser's heat on, Nicole warns
 * again once the hull has cooled below AIR_COOL; the screen's glow by level (0..1).
 */
export const AIR_HOT = 70;
export const AIR_COOL = 40;
export const AIR_GLOW = { caution: 0.12, warning: 0.3, critical: 0.6 } as const;
/** The clog alarm (see clogAlarm): CAUTION from CLOG_CAUTION of a full clog, WARNING from CLOG_WARNING; Nicole may warn again once it is under CLOG_QUIET. */
export const CLOG_CAUTION = 0.25;
export const CLOG_WARNING = 0.6;
export const CLOG_QUIET = 0.1;
/** The impact warning starts this many seconds before the last chance to flip and brake (in the campaign earlier by the Host's Stone Memory, see campaign/scars). */
export const IMPACT_MARGIN = 2;
/** Assumed duration of a flip for the impact warning (s): half a turn at full rate, plus spin-up and settling. */
export const FLIP_SECONDS = Math.PI / MAX_TURN_RATE + 0.35;
/**
 * Nicole's free drift tip in a deathmatch (see crossingTip): an enemy within CROSSING_RANGE
 * (units, 500 m), more than CROSSING_ANGLE (rad, 60°) off the own nose and crossing faster than
 * CROSSING_SPEED (units/s, 60 m/s) across the line between them, while the autopilot holds the
 * nose on the path: free drift lets the nose follow it while the ship slides on.
 */
export const CROSSING_RANGE = 10000;
export const CROSSING_ANGLE = Math.PI / 3;
export const CROSSING_SPEED = 1200;

const up = new THREE.Vector3();
const relative = new THREE.Vector3();
const scratch = new THREE.Vector3();
const retrograde = new THREE.Vector3();
const forward = new THREE.Vector3();
const closingVelocity = new THREE.Vector3();
/** The impact warning's ray into the field, reused. */
const impactHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };
/** Where the impact warning looks at the ground ahead, and the ground's normal there (see groundHurts). */
const groundAt = new THREE.Vector3();
const groundAhead = new THREE.Vector3();
/** How fast an enemy crosses the own line of sight to it (see crossingTip). */
const crossingAcross = new THREE.Vector3();

/** Whether a ship at `position` flying along `heading` at `speed` meets the world's ground `distance` ahead hard enough to hurt: faster into it than the hover field's cushion and what rock forgives (see world/hover, groundBlow). */
export function groundHurts(field: AsteroidField, position: THREE.Vector3, heading: THREE.Vector3, speed: number, distance: number): boolean {
  const at = groundAt.copy(position).addScaledVector(heading, distance);
  if (field.groundBelow(at, groundAhead) === null) return false;
  return groundBlow(speed * Math.max(0, -heading.dot(groundAhead)), field.fall) >= SAFE_IMPACT;
}

/** The way out of the well, from its center through the ship (see WellWatch). */
const away = new THREE.Vector3();

/**
 * A gravity well's hold on a ship as its flight computer reads it each frame, the part of the
 * well's alarm that shows and says nothing (see Warnings.wellAlarm; the campaign's job harness
 * reads it alike): the escape load, the orbit readout, the alarm's level, and what still gets the
 * ship out while the alarm sounds.
 */
export class WellWatch {
  /** The escape load (see escapeLoad; 0 without a well or a live ship). */
  load = 0;
  /** The orbit readout (null: no orbit about the arena's well possible, no wells module, or no clone) and its conic (see game/orbit). */
  state: OrbitState | null = null;
  readonly orbit: Orbit = { periapsis: 0, apoapsis: 0, circular: 0, radial: 0 };
  /** The well's alarm (null: quiet, also in a stable orbit; see wellAlarmLevel). */
  level: AlarmLevel | null = null;
  /** What still gets the ship out while the alarm sounds: the drive below WARNING, from WARNING on as last flown ahead (see wellEscape). */
  escape: WellEscape = 'drive';
  private escapeAt = 0;

  /** What the alarm calls while it sounds (null: quiet). */
  get call(): WellEscape | null {
    return this.level ? this.escape : null;
  }

  /**
   * Reads the well's hold on `me` at `time`: `gauged` whether its flight computer has the wells
   * module (without it no orbit is read; the alarm sounds all the same), `autopilot` whether the
   * autopilot takes out the drift (an orbit is flown only in free drift).
   */
  read(me: Ship, well: Well | null, gauged: boolean, autopilot: boolean, time: number) {
    if (!me.alive || !well) {
      this.load = 0;
      this.state = null;
      this.level = null;
      return;
    }
    const flight = me.flight;
    const thrust = MAIN_THRUST * Math.max(me.drive * me.perks.drive, 0.01);
    this.load = escapeLoad(well, flight.position, flight.velocity, thrust);
    // the orbit readout, recomputed every frame: whatever changed the path (a burn, a ram, a hit) shows at once
    this.state = gauged && orbitable(well) ? readOrbit(well, flight.position, flight.velocity, thrust, !autopilot, this.state === 'ready' || this.state === 'stable', this.orbit) : null;
    this.level = wellAlarmLevel(this.load, this.state);
    if (!this.level) return;
    // from WARNING on the flight ahead says what still gets the ship out (see wellEscape), a few
    // times a second: the drive alone, only the overdrive's shove first, or nothing
    if (this.load < WELL_WARNING) this.escape = 'drive';
    else if (time >= this.escapeAt) {
      this.escapeAt = time + ESCAPE_EVERY;
      const drive = me.drive * me.perks.drive;
      const nose = flight.forward(forward);
      // the drive burning (its flame, as the flight model keeps it) with the nose away from the well
      const burning = flight.throttle > 0.5 && angleTo(nose, away.subVectors(flight.position, well.position)) < BURNING_AWAY;
      this.escape = wellEscape(well, flight.position, flight.velocity, nose, drive, me.driveColdFor(time), burning, me.perks.overdrive && time >= me.overdriveReadyAt);
    }
  }
}

/** The round as the own clone's warnings read it:the round replaces its field, venue, ships, school and the own ship. */
export interface WarningWorld {
  readonly me: Ship | null;
  readonly field: AsteroidField;
  readonly venue: ArenaProfile;
  readonly ships: readonly Ship[];
  readonly torpedoes: { readonly list: readonly Torpedo[] };
  /** The flight school's (or a job's) drills run: no tips of the fight, the field's edge without the Ministry's charge. */
  readonly school: unknown;
  readonly roundMode: RoundMode;
  /** The flight school's target drone, which never shoots. */
  readonly drone: Ship | null;
  /** The flight school's sparring bot and whether it may fire. */
  readonly sparring: Bot | null;
  readonly sparringArmed: boolean;
  readonly alarms: Alarms;
  readonly time: number;
  /** The autopilot takes out the drift across the nose (free drift without it). */
  readonly autopilot: boolean;
  /** The Host flies the campaign's hull, its scars counting (see campaign/scars). */
  readonly campaignHull: boolean;
  readonly campaign: Pick<Campaign, 'scars'>;
  /** Whether the own flight computer has a module (always outside the campaign's jobs). */
  aid(module: Module): boolean;
}

/** The round's other parts whose dangers the own clone's warnings take in. */
export interface WarningParts {
  readonly arsenal: Pick<Arsenal, 'novaNear'>;
  readonly cometPlay: Pick<CometPlay, 'alarm'>;
  readonly lastStanding: Pick<SurvivalPlay, 'alarm' | 'glow'>;
  readonly environment: Pick<Environment, 'storming'>;
  readonly coach: Pick<Coach, 'give' | 'due'>;
}

/** What only the game shows of the warnings: the HUD's parts, the orbit's line in space, the link's glitch, the radio. */
export interface WarningCues {
  /** The HUD's alarm list, worst first (see Hud.setAlarms). */
  showAlarms(list: readonly Alarm[]): void;
  /** The lock line under the alarm list and the shooter's mark ('' and null: none). */
  setLock(text: string, shooter: Ship | null): void;
  /** How much the screen glows with heat (0..1). */
  setFlareHeat(heat: number): void;
  /** The escape gauge (null: hidden), calm in a stable orbit. */
  setEscape(load: number | null, calm?: boolean): void;
  /** The orbit readout under the escape gauge. */
  setOrbit(state: OrbitState | null, orbit: Orbit, horizon: number): void;
  /** The orbit the readout sees, drawn into space (see view/orbitpath; null: none). */
  showOrbitPath(well: Well | null, position: THREE.Vector3, velocity: THREE.Vector3): void;
  /** The link to the clone crackles (see Glitch.trigger). */
  glitch(strength: number, seconds: number): void;
  /** The radio falls silent for `seconds`. */
  dropout(seconds: number): void;
  /** Whether Nicole is saying one of these lines. */
  sayingAny(lines: ReadonlySet<string>): boolean;
  /** A distance as the HUD writes it. */
  distance(units: number): string;
}

/**
 * The own clone's warnings: what the own pilot feels and the flight computer reports each step,
 * g-force strain with a heartbeat, the alarms (see game/alarms) of an impact ahead, an overheated
 * laser or drive, a nova core, a torpedo, a nose on the own ship, the field's edge, a gravity well,
 * a planet's air and a failing hull, the orbit readout, and Nicole's tips of the fight.
 */
export class Warnings {
  /** The impact warning is on (the flight school watches it). */
  impactAhead = false;
  /** A gravity well's hold on the own ship as the flight computer reads it (see WellWatch, wellAlarm). */
  private readonly well = new WellWatch();
  /** The orbit readout of the frame before (null: no orbit about the arena's well possible, or no clone). */
  get orbitState(): OrbitState | null {
    return this.well.state;
  }
  /** The orbit readout's conic (see game/orbit). */
  get orbit(): Orbit {
    return this.well.orbit;
  }
  private readonly alarmTones = new AlarmTones();
  /** How far Nicole has warned of a gravity well (an alarm rank, 4: past return), reset once the pull lets go. */
  private wellSaid = 0;
  /** When Nicole speaks of the orbit. */
  private readonly orbitCalls = new OrbitCalls();
  /** How far Nicole has warned of the air's heat (1 heating, 2 burning), reset once the hull has cooled (see airAlarm). */
  private airSaid = 0;
  /** Whether Nicole has warned of the clogged radiators this dive (see clogAlarm). */
  private clogSaid = false;
  /** The own hull's cue while it flies too fast for its one fin in air, and whether Nicole said so this stretch (see finAlarm). */
  private readonly finCue = new FinCue();
  /** How much the screen glows with the air's heat (0..1; a solar flare's is SurvivalPlay.glow), the larger of the two shown (see airAlarm). */
  airGlow = 0;
  private hullWarned = false;
  /** The torpedo Nicole counts down (see torpedoAlarm): the next of TORPEDO_MARKS, and whether she called the break. */
  private torpedoCall: { torpedo: Torpedo; mark: number; broke: boolean } | null = null;
  /** When the radio may fall silent again before an imminent death. */
  private silenceReadyAt = 0;
  private nextHeartbeat = 0;
  /** The nova holder the own pilot was last warned about. */
  private novaWarned: Ship | null = null;

  constructor(
    private readonly world: WarningWorld,
    private readonly parts: WarningParts,
    private readonly cabin: Pick<Cabin, 'say' | 'beep'>,
    private readonly cues: WarningCues,
    /** The dice of what is only shown (the link's glitch in a panic). */
    private readonly dice: () => number = Math.random,
  ) {}

  /**
   * What the own pilot feels and the flight computer reports: g-force strain with tunnel
   * vision, a heartbeat, and the alarms (see game/alarms.ts) of an impact ahead, an overheated
   * laser or drive, a nova core, a torpedo, a nose on the own ship, the field's edge, a
   * gravity well and a failing hull, besides whatever other parts of the game raised.
   */
  pilot(dt: number, now: number) {
    const world = this.world;
    const me = world.me!;
    const flight = me.flight;
    // the clone's body takes the strain in Ship.update, a bot's alike (the HUD shows it, see presentRound)
    const strain = me.alive ? me.strain : 0;
    const alarms = world.alarms;
    let impact = Infinity;
    const speed = flight.velocity.length();
    if (me.alive && speed > 100) {
      const heading = scratch.copy(flight.velocity).divideScalar(speed);
      // a rock, the well's body or the battleship's hull; a world's ground only where the hover field's cushion would leave a blow (see world/hover)
      const hit = world.field.raycast(flight.position, heading, speed * 20, true, impactHit);
      if (hit && (!hit.asteroid?.ground || groundHurts(world.field, flight.position, heading, speed, hit.distance))) {
        const timeToImpact = Math.max(0, hit.distance - me.radius) / speed;
        const thrust = MAIN_THRUST * Math.max(me.drive * me.perks.drive, 0.01);
        // damaged thrusters turn the ship more slowly
        const turning = flight.noseAngleTo(retrograde.copy(heading).negate());
        const turnRate = 0.3 + 0.7 * (0.25 + 0.75 * me.thrusters);
        const flipTime = ((turning / Math.PI) * FLIP_SECONDS) / turnRate;
        const brakeTime = flipTime + speed / thrust / 2;
        if (timeToImpact < brakeTime + IMPACT_MARGIN + (world.campaignHull ? stoneSeconds(world.campaign.scars) : 0)) {
          impact = timeToImpact;
          alarms.raise({ id: 'impact', level: timeToImpact < IMPACT_CRITICAL ? 'critical' : 'warning', text: t('IMPACT'), direction: heading, seconds: timeToImpact, tone: 'impact' });
        }
      }
    }
    this.impactAhead = impact < Infinity;
    this.lockWarning();
    this.crossingTip(me);
    if (me.alive && me.overheated) {
      alarms.raise({ id: 'laser', level: 'caution', text: t('LASER OVERHEATED') });
      this.tip('hot');
    }
    // a sun that outruns the radiators (the Corona's): the first time it heats the hull in a round, take cover behind the rocks
    if (me.alive && me.sunExcess > 0 && me.heat >= SUN_TIP_HEAT) this.tip('sun');
    this.novaAlarm(me);
    this.torpedoAlarm(me);
    if (me.alive && me.driveOffline(now)) alarms.raise({ id: 'drive', level: 'caution', text: t('DRIVE OVERHEATED') });
    // extreme g, past what a seasoned clone flies through: its hands go late and unsteady (see ship/strainhand)
    if (me.alive && me.extreme > 0) alarms.raise({ id: 'gload', level: 'caution', text: t('G-LOAD · HANDS UNSTEADY') });
    this.parts.cometPlay.alarm(me);
    this.parts.lastStanding.alarm(me);
    this.airAlarm(me);
    this.cues.setFlareHeat(Math.max(this.parts.lastStanding.glow, this.airGlow));
    if (me.alive && me.outsideSince !== null) {
      // the field's edge: back towards its center before the Ministry's charge goes off
      const left = world.school ? null : Math.max(0, ARENA_GRACE - (now - me.outsideSince));
      alarms.raise({ id: 'field', level: left !== null && left < FIELD_CRITICAL ? 'critical' : 'warning', text: world.school ? t('OUT OF FIELD') : t('OUT OF FIELD · CHARGE ARMED'), direction: relative.copy(flight.position).negate(), seconds: left });
    }
    const well = this.wellAlarm(me);
    const hullCritical = me.alive && me.hull <= HULL_CRITICAL;
    if (hullCritical) {
      alarms.raise({ id: 'hull', level: 'warning', text: t('HULL FAILING') });
      if (!this.hullWarned) this.cabin.say(COMPUTER.hullCritical, 'urgent');
    }
    this.hullWarned = hullCritical;

    // a dead clone hears no alarms
    if (!me.alive) alarms.begin();
    alarms.finish();
    this.cues.showAlarms(alarms.list);
    this.alarmTones.play(alarms.top, now, this.cabin);
    // heartbeat: faster and louder the harder the pilot is pressed into the seat, steady and loud one hit from death or deep in a well
    // extreme g pounds harder and faster still (see ship/strainhand)
    const pound = me.alive ? me.extreme : 0;
    const beat = Math.max(strain, hullCritical ? HEART_HULL : 0, well >= WELL_CRITICAL ? HEART_WELL : 0) + HEART_EXTREME * pound;
    if (beat > 0.4 && now >= this.nextHeartbeat) {
      this.cabin.beep(55, 0.12, 0.25 * beat);
      this.cabin.beep(48, 0.14, 0.2 * beat, 0.16);
      this.nextHeartbeat = now + 1.1 - 0.5 * beat;
    }
    if (alarms.top?.level === 'critical') {
      // the link frays in a panic: short and seldom, never long enough to hide a warning
      if (this.dice() < dt * CRITICAL_GLITCHES) this.cues.glitch(0.2 + this.dice() * 0.2, 0.06 + this.dice() * 0.1);
      // death is a breath away: the music drops out, only the heart and the alarm remain
      if ((impact < SILENCE_BEFORE || (well > 0 && this.well.escape === 'lost')) && now >= this.silenceReadyAt) {
        this.cues.dropout(SILENCE_SECONDS);
        this.silenceReadyAt = now + SILENCE_COOLDOWN;
      }
    }
    alarms.begin();
  }

  /**
   * A gravity well's hold on the own ship (see escapeLoad): the escape gauge, its alarm towards
   * the well, and Nicole, once for each level it reaches until the pull lets go again: the well
   * is near, it is pulling, full burn now (the overdrive, now, while it is ready), past the drive's
   * point of no return the overdrive as long as its shove away would still get the ship out (see
   * overdriveEscapes), and only then a quiet goodbye.
   * Returns the load (0 without a well).
   */
  wellAlarm(me: Ship): number {
    const world = this.world;
    const well = world.field.well;
    // (a flight computer without the wells module has no escape gauge and reads no orbit; the alarm it sounds all the same)
    const gauged = world.aid('wells');
    const watch = this.well;
    watch.read(me, well, gauged, world.autopilot, world.time);
    if (!me.alive || !well) {
      this.cues.setEscape(null);
      this.showOrbit(null, null, 0);
      this.cues.showOrbitPath(null, me.flight.position, me.flight.velocity);
      return 0;
    }
    const load = watch.load;
    const orbit = watch.state;
    this.showOrbit(orbit, well, gauged ? load : 0);
    this.cues.showOrbitPath(orbit === 'ready' || orbit === 'stable' ? well : null, me.flight.position, me.flight.velocity);
    this.cues.setEscape(gauged ? load : null, orbit === 'stable');
    // the warnings come again once the well has let go of the ship for good
    if (load < WELL_RELEASE) this.wellSaid = 0;
    const level = watch.level;
    // in a stable orbit the ship falls around the body, never into it: the alarms are quiet
    if (!level) return orbit === 'stable' ? 0 : load;
    const hole = world.venue.id === 'hole';
    const rescue = watch.escape === 'overdrive';
    const lost = watch.escape === 'lost';
    world.alarms.raise({ id: 'well', level: rescue || lost ? 'critical' : level, text: rescue ? t('OVERDRIVE · AWAY FROM IT') : lost ? t('NO RETURN') : hole ? t('BLACK HOLE · BURN AWAY') : t('GRAVITY WELL · BURN AWAY'), direction: relative.subVectors(well.position, me.flight.position) });
    const said = rescue || lost ? ALARM_RANK.critical + (rescue ? 1 : 2) : ALARM_RANK[level];
    if (said > this.wellSaid) {
      this.wellSaid = said;
      // the overdrive only where nothing else gets the ship out: where the drive still does, its
      // shove and the cold drive after it would leave the ship weaker than a burn
      const line = rescue ? COMPUTER.wellOverdrive : lost ? COMPUTER.wellLost : level === 'critical' ? COMPUTER.wellTight : level === 'warning' ? (hole ? COMPUTER.holePull : COMPUTER.jupiterPull) : hole ? COMPUTER.holeNear : COMPUTER.jupiterNear;
      this.cabin.say(line, 'urgent');
    }
    return load;
  }

  /**
   * The orbit readout (see game/orbit): shown where the escape gauge shows, or wherever the
   * path is an orbit, and Nicole's word when it becomes one (see OrbitCalls).
   */
  private showOrbit(state: OrbitState | null, well: Well | null, load: number) {
    const shown = state === 'ready' || state === 'stable' || load >= WELL_GAUGE ? state : null;
    this.cues.setOrbit(shown, this.orbit, well?.radius ?? 0);
    this.orbitCalls.update(shown, this.world.time, this.sayOrbit);
  }

  /** Nicole's orbit line (see OrbitCalls); whether she said it. */
  private readonly sayOrbit = (line: 'ready' | 'stable') => this.cabin.say(line === 'ready' ? COMPUTER.orbitReady : COMPUTER.orbitStable);

  /**
   * The air's heat on the own hull (see world/air): CAUTION once the air heats it faster than its
   * radiators shed, naming the safe speed at its depth (see safeSpeed), WARNING once the heat has
   * the laser nearly locked, CRITICAL while the hull burns; the alarm points up, out of the air.
   * Nicole speaks once for each level until the hull has cooled again; the screen glows with the heat.
   */
  airAlarm(me: Ship) {
    const air = this.world.field.air;
    this.airGlow = 0;
    if (!air || !me.alive) {
      this.airSaid = 0;
      this.finCue.update(0, Infinity);
      return;
    }
    const altitude = altitudeIn(air, me.flight.position);
    up.subVectors(me.flight.position, air.center);
    this.clogAlarm(me, up);
    const speed = throughAir(air, me.flight.position, me.flight.velocity, relative).length();
    this.finAlarm(me, altitude, speed);
    // what the radiators shed beyond the reactor's waste heat a clog holds in is left for the air
    const cooling = Math.max(0, me.cooling - REACTOR_WASTE * me.clog);
    if (heatInto(air, altitude, speed, me.clog) <= me.cooling) {
      if (me.heat < AIR_COOL) this.airSaid = 0;
      return;
    }
    const level = me.heat >= MAX_HEAT ? 'critical' : me.heat >= AIR_HOT ? 'warning' : 'caution';
    const safe = Math.round(safeSpeed(air, altitude, cooling) * METERS_PER_UNIT);
    // where the air is hot enough to heat a hull at any speed, only climbing out cools it
    const text = safe < 1 ? t('HULL HEAT · CLIMB OUT') : t('HULL HEAT · SAFE {speed} m/s', { speed: safe });
    this.world.alarms.raise({ id: 'air', level, text, direction: up });
    this.airGlow = AIR_GLOW[level];
    const said = level === 'critical' ? 2 : 1;
    // a line Nicole could not say yet (she was speaking) is tried again the next frame
    if (said > this.airSaid && level !== 'warning' && this.cabin.say(said === 2 ? COMPUTER.airBurn : COMPUTER.airHot, said === 2 ? 'urgent' : undefined)) this.airSaid = said;
  }

  /**
   * The clouds' crust on the own radiators (see world/air, clogging): CAUTION from CLOG_CAUTION,
   * WARNING from CLOG_WARNING, pointing up, out of the clouds; Nicole says it once a dive, when
   * the warning comes, and again only once the radiators were nearly clean.
   */
  private clogAlarm(me: Ship, out: THREE.Vector3) {
    if (me.clog < CLOG_QUIET) this.clogSaid = false;
    if (me.clog < CLOG_CAUTION) return;
    const level = me.clog >= CLOG_WARNING ? 'warning' : 'caution';
    this.world.alarms.raise({ id: 'clog', level, text: t('RADIATORS CLOGGED {n} %', { n: Math.round(me.clog * 100) }), direction: out });
    if (level === 'warning' && !this.clogSaid && this.cabin.say(COMPUTER.clog)) this.clogSaid = true;
  }

  /**
   * A hull short of a fin flying faster through the air (`speed`, units/s) than its thrusters
   * hold its nose with room to steer (see world/air, finHold, and FinCue): CAUTION, WARNING once
   * the nose gets away, naming the speed to slow to; Nicole says it once a stretch.
   */
  private finAlarm(me: Ship, altitude: number, speed: number) {
    const hold = finHold(altitude, me.perks.fins, me.flight.thrusterFactor);
    const level = this.finCue.update(speed, hold);
    if (!level) return;
    this.world.alarms.raise({ id: 'fin', level, text: t('ONE FIN · SAFE {speed} m/s', { speed: Math.floor(hold * METERS_PER_UNIT) }) });
    // a line Nicole could not say yet (she was speaking) is tried again the next frame
    if (this.finCue.due && this.cabin.say(COMPUTER.finFast)) this.finCue.said = true;
  }

  /**
   * Panic in the own cockpit while another ship with a nova core is close: a CRITICAL alarm
   * with its two-tone siren and the red edge, and Nicole urging the pilot away, once each time
   * a holder comes close.
   */
  novaAlarm(me: Ship) {
    const holder = me.alive ? this.parts.arsenal.novaNear(me, NOVA_RADIUS * NOVA_FLEE) : null;
    if (!holder) {
      this.novaWarned = null;
      return;
    }
    const away = relative.subVectors(holder.flight.position, me.flight.position);
    this.world.alarms.raise({ id: 'nova', level: 'critical', text: t('NOVA CORE ACTIVATED · {distance} · GET OUT', { distance: this.cues.distance(away.length()) }), direction: away, tone: 'nova' });
    if (this.novaWarned !== holder) {
      this.novaWarned = holder;
      this.cabin.say(COMPUTER.novaNear, 'urgent');
    }
  }

  /** A tip of the fight from Nicole, while it is still due (see Coach); the flight school teaches on its own. */
  tip(tip: Tip): boolean {
    return !this.world.school && this.parts.coach.give(tip, (line) => this.cabin.say(line, 'urgent'));
  }

  /**
   * The closest torpedo homing on the own ship within TORPEDO_WARNING: TORPEDO INBOUND with the
   * seconds to its hit at the closing speed (the warning tone beats faster as they run out), and
   * Nicole counting it down: "Torpedo!" as it comes into range (unless a tip of hers is being
   * said, or the coach's tip of the torpedo comes now), the distance marks while there is time
   * to hear them, and "Break!" when a hard turn now makes it overshoot. One that went past
   * starts the count over when it comes round.
   */
  torpedoAlarm(me: Ship) {
    let torpedo: Torpedo | null = null;
    let distance = TORPEDO_WARNING;
    // (a flight computer without the threat module sees no torpedo coming)
    if (me.alive && this.world.aid('threat')) {
      for (const candidate of this.world.torpedoes.list) {
        if (candidate.target !== me) continue;
        const away = candidate.position.distanceTo(me.flight.position);
        if (away < distance) {
          torpedo = candidate;
          distance = away;
        }
      }
    }
    if (!torpedo) {
      this.torpedoCall = null;
      return;
    }
    const toward = relative.subVectors(torpedo.position, me.flight.position);
    const closing = toward.dot(closingVelocity.subVectors(me.flight.velocity, torpedo.velocity)) / Math.max(distance, 1);
    const seconds = closing > 0 ? distance / closing : null;
    this.world.alarms.raise({ id: 'torpedo', level: distance < TORPEDO_CRITICAL ? 'critical' : 'warning', text: t('TORPEDO INBOUND'), direction: toward, seconds, tone: 'torpedo' });
    let call = this.torpedoCall;
    if (call && (call.torpedo !== torpedo || seconds === null)) call = this.torpedoCall = null;
    if (seconds === null) return;
    let line: string | null = null;
    if (!call) {
      // the marks already behind it pass unsaid
      let mark = 0;
      while (mark < TORPEDO_MARKS.length && distance < TORPEDO_MARKS[mark][0]) mark++;
      call = this.torpedoCall = { torpedo, mark, broke: false };
      if (seconds > TORPEDO_BREAK && !this.tip('torpedo') && !this.cues.sayingAny(TIP_LINES)) this.cabin.say(COMPUTER.torpedo, 'urgent');
    }
    while (call.mark < TORPEDO_MARKS.length && distance < TORPEDO_MARKS[call.mark][0]) line = TORPEDO_MARKS[call.mark++][1];
    if (!call.broke && seconds <= TORPEDO_BREAK) {
      call.broke = true;
      this.cabin.say(COMPUTER.torpedoBreak, 'urgent');
    } else if (line && seconds >= TORPEDO_MARK_SECONDS) {
      this.cabin.say(line, 'chatter');
    }
  }

  /** In a deathmatch with the autopilot on, an enemy close by crossing the own flight (see CROSSING_RANGE): Nicole suggests free drift. */
  crossingTip(me: Ship) {
    if (this.world.roundMode !== 'deathmatch' || !this.world.autopilot || !me.alive || !this.parts.coach.due('crossing')) return;
    for (const ship of this.world.ships) {
      if (ship === me || !ship.alive || ship.allyOf(me)) continue;
      const line = relative.subVectors(ship.flight.position, me.flight.position);
      const distance = line.length();
      if (distance > CROSSING_RANGE || distance < 1 || me.flight.noseAngleTo(line) < CROSSING_ANGLE) continue;
      const across = crossingAcross.subVectors(ship.flight.velocity, me.flight.velocity);
      across.addScaledVector(line, -across.dot(line) / (distance * distance));
      if (across.length() < CROSSING_SPEED) continue;
      this.tip('crossing');
      return;
    }
  }

  /**
   * Another ship's nose on the own ship: LOCKED when its laser would hit now, TRACKED when
   * the nose is close to it, ON YOUR TAIL when it sits behind, where it reaches the drive. The
   * ship's sensors see where every other hull points; the faster beeping is the cue to act.
   * Its line, with the shooter's mark, sits below the alarm list; its alarm (TRACKED a CAUTION,
   * LOCKED and ON YOUR TAIL a WARNING) counts for the master caution and the beep.
   */
  lockWarning() {
    const world = this.world;
    const me = world.me!;
    // a solar storm blinds the sensors that would see a nose on the own ship, and a flight computer without the threat module never reads them
    if (!me.alive || this.parts.environment.storming || !world.aid('threat')) {
      this.cues.setLock('', null);
      return;
    }
    let level = 0;
    let shooter: Ship | null = null;
    for (const ship of world.ships) {
      // the target drone and the unarmed sparring bot never shoot
      if (ship === me || !ship.alive || ship === world.drone || (ship === world.sparring?.ship && !world.sparringArmed)) continue;
      const sighted = noseOn(ship.flight, me.flight.position, me.radius);
      if (sighted > level && world.field.lineOfSight(ship.flight.position, me.flight.position, LOCK_DEPTH)) {
        level = sighted;
        shooter = ship;
      }
    }
    if (!shooter) {
      this.cues.setLock('', null);
      return;
    }
    // from behind the shooter reaches the drive, the one place that hurts: turn to face it
    const tail = me.tailToward(relative.subVectors(me.flight.position, shooter.flight.position));
    this.cues.setLock(tail ? t('ON YOUR TAIL') : level === 2 ? t('LOCKED') : t('TRACKED'), shooter);
    if (tail) this.tip('tail');
    world.alarms.raise({ id: 'lock', level: tail || level === 2 ? 'warning' : 'caution', text: '', direction: relative.negate(), tone: tail ? 'tail' : level === 2 ? 'locked' : 'tracked' });
  }
}
