import * as THREE from 'three';
import { spareSkills, type Campaign } from '../campaign/campaign';
import { lendActors, type ActorContext, type DrillActors, type Finds } from '../campaign/drillhost';
import type { CampaignRun } from '../campaign/run';
import type { SceneName } from '../campaign/scenes';
import { IDLE, type Controls, type Input } from '../input/input';
import type { Ship } from '../ship/ship';
import type { Speaker } from '../sound/speaker';
import type { Board } from '../view/board';
import { arenaById, DEFAULT_ARENA, type ArenaProfile } from '../world/arenas';
import type { Asteroid, AsteroidField } from '../world/asteroids';
import type { Mining } from '../world/mining';
import type { Wrecks } from '../world/wrecks';
import type { Alarms } from './alarms';
import type { Charges } from './charges';
import type { Combat } from './combat';
import { SCHOOL_DONE_KEY, type Earned } from './hangar';
import type { Helm } from './helm';
import type { Tether } from './hook';
import type { Probes } from './items';
import type { Cabin } from './ports';
import type { RacePlay } from './raceplay';
import { RacingLine } from './racingline';
import { DRILL_TORPEDOES, type Torpedoes } from './torpedoes';
import { keepSchoolSteps, schoolSteps, type FlightSchool, type SchoolContext } from './school';
import type { Warnings } from './warnings';
import type { Weapons } from './weapons';

/**
 * The flight school as a round runs it: the drills' context (`SchoolContext`), built once and
 * filled in each step, the drill judged, the step reached kept, a course or a mission's drills
 * done, and the marker and racing line the HUD shows of it; what the own clone did that a drill
 * counts (rock broken by its charges). What only the game shows or does of it (the link's
 * picture, the menu, a scene in person, the radio) goes out through `TeachCues`.
 */

/** The flight school's line to a marker shows from this far off it (units, 100 m). */
export const SCHOOL_LINE_MIN = 2000;
/** The flight school's line is laid anew from the pilot whenever its marker moved this far (units, 10 m), so it keeps pointing at a ship or torpedo on the move. */
export const SCHOOL_LINE_MOVE = 200;
/** A touch the clone feels in a scene in person (see SchoolContext.feel): how hard the link jolts (glitch strength) and for how long (s). */
export const FEEL_GLITCH = 0.3;
export const FEEL_SECONDS = 0.5;
/** How hard pain the clone lives through breaks the link's picture up (see SchoolContext.agony): far harder than a touch (FEEL_GLITCH). */
export const AGONY_GLITCH = 0.85;
/** The link's static at its strongest (a share of a full glitch), and how long each frame's lingers (s): a flicker that follows the strength from frame to frame. */
export const STATIC_GLITCH = 0.7;
export const STATIC_SECONDS = 0.12;
/** A drill of the campaign pelting a hull with grit (see SchoolContext.pelt) strikes PELT_WEIGHT laser hits a grain, as a knot of a comet's shower does (see game/cometplay); the job harness's pelt strikes alike. */
export const PELT_WEIGHT = 1.5;

/** The round as the flight school reads it each step: the round replaces its ship, school, arena and field. */
export interface TeachWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly school: Pick<FlightSchool, 'arena' | 'stepIndex' | 'update' | 'course' | 'finished' | 'caller' | 'track' | 'skip' | 'waiting' | 'accept'> | null;
  readonly venue: ArenaProfile;
  readonly mission: { readonly pit?: boolean } | null;
  readonly field: AsteroidField;
  readonly autopilot: boolean;
  readonly cockpit: boolean;
  readonly brakePhase: 'off' | 'brake' | 'return';
  readonly tethers: ReadonlyMap<Ship, Pick<Tether, 'anchor' | 'flying'>>;
  readonly stage: unknown;
  readonly campaign: Pick<Campaign, 'choices' | 'gullet' | 'habits' | 'snatches' | 'spare'>;
  readonly torpedoes: Pick<Torpedoes, 'list'>;
  readonly probes: Pick<Probes, 'drop' | 'list' | 'park'>;
  readonly wrecks: Pick<Wrecks, 'clear'>;
}

/** The parts of the round a drill reaches into. */
export interface TeachParts {
  readonly run: Pick<CampaignRun, 'fine' | 'owe' | 'shakedown' | 'visitGullet' | 'goldTime' | 'ease' | 'choose' | 'reached' | 'endPit' | 'finish' | 'watch' | 'dim'>;
  readonly helm: Pick<Helm, 'toggleAutopilot' | 'dodges'>;
  readonly warnings: Pick<Warnings, 'impactAhead' | 'orbitState'>;
  readonly actors: DrillActors;
  readonly weapons: Pick<Weapons, 'drillTorpedo' | 'torpedoesDown' | 'torpedoesHit'>;
  readonly race: Pick<RacePlay, 'coilPush'>;
  readonly finds: Pick<Finds, 'seek'>;
  readonly owned: Pick<Earned, 'coursesDone' | 'keep'>;
  readonly charges: Pick<Charges, 'arm' | 'carried'>;
  readonly mining: Pick<Mining, 'claims'>;
  readonly alarms: Pick<Alarms, 'raise'>;
  readonly combat: Pick<Combat, 'rigBeams' | 'applyLaserHit'>;
  readonly voice: Pick<Speaker, 'stop' | 'speaking'>;
  readonly input: Pick<Input, 'device' | 'selfDestructing'>;
  readonly board: Pick<Board, 'showGullet' | 'gulletLeft' | 'showTalk' | 'talkOver' | 'showCaller'>;
}

/** What only the game does for a drill: the link's picture and sound, the white of a lost link, the arena, the clone printed, the menu, a scene in person, the radio, the opening's words. */
export interface TeachCues {
  glitch(strength: number, seconds: number): void;
  crackle(strength: number): void;
  /** The white of a cut link over the picture, gone after `seconds`; without its words where a link is taking hold (`wordless`). */
  loseLink(seconds: number, wordless?: boolean): void;
  enterArena(arena: ArenaProfile): void;
  respawn(ship: Ship): void;
  /** Back to the menu, the flight school's plate open. */
  schoolPlate(): void;
  stage(name: SceneName | null): void;
  /** A mining charge's gel goes off in a borehole (see SchoolContext.blast). */
  blast(at: THREE.Vector3): void;
  announce(line: string): void;
  countdown(text: string, start: boolean): void;
  perfectStart(ship: Ship): void;
  stall(ship: Ship): void;
}

export class Teacher {
  /** The drills' context, built once (see createContext), null between courses. */
  context: SchoolContext | null = null;
  /** The flight school's marker as the frame's last step left it, or null; the screen shows it once a frame (see RoundHud.school). */
  mark: THREE.Vector3 | null = null;
  /** The racing line the flight school's HUD draws to its marker or through its rings, as the frame's last step left it, or null. */
  track: { line: RacingLine; next: number } | null = null;
  /** The flight school's line to its marker (see lineTo). */
  private line: { line: RacingLine; next: number; to: THREE.Vector3 } | null = null;
  /** Rocks the own clone broke so far (the campaign's mining missions count them). */
  rocksBroken = 0;
  /** Where the own clone last broke a rock (the campaign's ore glints spring from it), which piece it was and how far it reached. */
  readonly brokenAt = new THREE.Vector3();
  brokenId = '';
  brokenReach = 0;

  constructor(
    private readonly world: TeachWorld,
    private readonly parts: TeachParts,
    private readonly cabin: Pick<Cabin, 'say' | 'linkHit' | 'beep'>,
    private readonly cues: TeachCues,
  ) {}

  /** A charge broke a rock: counted for the campaign's mining jobs (see SchoolContext.rocksBroken). */
  broke(rock: Asteroid) {
    this.rocksBroken++;
    this.brokenAt.copy(rock.object.position);
    this.brokenId = rock.id;
    this.brokenReach = rock.radius;
  }

  /**
   * The Host skips what is being said (see FlightSchool.skip): the voice cut off, the lines waiting
   * dropped, a drill of words alone over; with nothing said, the easing offered taken (see
   * Drill.ease). Whether there was anything to skip or take.
   */
  skip(eases = true): boolean {
    const school = this.world.school;
    if (!school) return false;
    const speaking = this.parts.voice.speaking;
    // with nothing left to say, the key takes the easing offered (see FlightSchool.accept)
    if (eases && !speaking && !school.waiting && school.accept()) return true;
    const waiting = school.skip();
    this.parts.voice.stop();
    return speaking || waiting;
  }

  /** The easing offered taken by a button of its own, whatever is being said (a gamepad's D-pad left: its A fires). Whether there was one. */
  ease(): boolean {
    return !!this.world.school?.accept();
  }

  /** The marker and racing line taken off the HUD. */
  clear() {
    this.mark = this.track = null;
  }

  /** The course is over: its context goes with it. */
  forget() {
    this.context = null;
  }

  /** Runs the flight school for this step: judges the drill, and leaves its marker and racing line for the HUD (see RoundHud.school). */
  teach(dt: number, controls: Controls) {
    const { world, parts } = this;
    const school = world.school!;
    const context = (this.context ??= this.createContext());
    context.controls = controls;
    context.braking = world.brakePhase === 'brake';
    const hook = world.tethers.get(world.me!);
    context.hooked = !!hook?.anchor && hook.flying <= 0;
    context.hookedShip = context.hooked ? (hook!.anchor!.ship ?? null) : null;
    context.hookedRock = context.hooked ? (hook!.anchor!.rock ?? null) : null;
    context.autopilot = world.autopilot;
    context.cockpit = world.cockpit;
    context.impactAhead = parts.warnings.impactAhead;
    context.device = parts.input.device;
    context.now = world.time;
    context.dt = dt;
    context.orbit = parts.warnings.orbitState;
    // a drill flown in another arena (the orbit's at the Event Horizon): the Host's link goes to a
    // clone printed there, out of the well's grip, and back home after it
    const arena = school.arena ? arenaById(school.arena)! : DEFAULT_ARENA;
    if (arena !== world.venue) {
      this.cues.enterArena(arena);
      if (world.me!.alive) this.cues.respawn(world.me!);
    }
    // a night in the Pit ends with its clone: Kesh's purse for the waves cleared, the record kept, back to the board
    if (world.mission?.pit && !world.me!.alive) {
      parts.run.endPit();
      return;
    }
    const step = school.stepIndex;
    const waypoint = school.update(context);
    const course = school.course;
    if (school.stepIndex !== step) {
      this.cabin.beep(880, 0.1, 0.15);
      if (course) keepSchoolSteps({ ...schoolSteps(), [course]: school.stepIndex });
      else parts.run.reached(school.stepIndex);
    }
    // a mission's drills done: its trial, the board, or paid and on into the next (see campaign/run)
    if (school.finished && parts.run.finish()) return;
    if (school.finished && course) {
      parts.owned.coursesDone.add(course);
      parts.owned.keep(SCHOOL_DONE_KEY);
      keepSchoolSteps({ ...schoolSteps(), [course]: undefined });
      // back on the school's plate: the next course is a key away
      this.cues.schoolPlate();
      this.clear();
      return;
    }
    const me = world.me!;
    parts.finds.seek(me);
    parts.run.watch(me);
    // in person the people stand in the room: no hologram calls in
    parts.board.showCaller(me.alive && !world.stage ? school.caller : null);
    this.mark = waypoint;
    // a ring course has its racing line, as a race does; any other marker a line to it, from
    // where the pilot was in the step the marker came up
    if (!waypoint) this.line = null;
    this.track = school.track ?? (waypoint && me.flight.position.distanceTo(waypoint) > SCHOOL_LINE_MIN ? this.lineTo(me, waypoint) : null);
  }

  /** The flight school's line to a marker: from where the pilot was when the marker came up (or last moved by SCHOOL_LINE_MOVE), ending at it. */
  private lineTo(me: Ship, waypoint: THREE.Vector3): { line: RacingLine; next: number } {
    if (!this.line || this.line.to.distanceTo(waypoint) > SCHOOL_LINE_MOVE) {
      this.line = { line: new RacingLine([waypoint], false, me.flight.position, 0), next: 0, to: waypoint.clone() };
    }
    return this.line;
  }

  /** What the flight school sees of the game; created once, the values of each step are filled in by teach(). */
  private createContext(): SchoolContext {
    const { world, parts, cabin, cues } = this;
    const teacher = this;
    return lendActors<Omit<SchoolContext, keyof ActorContext>>(
      {
        get me() {
          return world.me!;
        },
        mining: (count) => parts.charges.arm(count),
        get chargesLeft() {
          return parts.charges.carried;
        },
        controls: IDLE,
        braking: false,
        hooked: false,
        hookedShip: null,
        hookedRock: null,
        impactAhead: false,
        orbit: null,
        autopilot: false,
        setAutopilot: (on) => {
          if (world.autopilot !== on) parts.helm.toggleAutopilot();
        },
        keepDrift: false,
        towDrone: false,
        cruise: 0,
        readyOverdrive: () => {
          if (world.me) world.me.overdriveReadyAt = 0;
        },
        cockpit: false,
        device: 'keyboard',
        field: world.field,
        now: 0,
        dt: 0,
        clearWreckage: () => world.wrecks.clear(),
        get speaking() {
          return parts.voice.speaking;
        },
        say: (lines) => cabin.say(lines, 'lesson'),
        urge: (line) => cabin.say(line, 'urgent'),
        crash: () => {
          // the voice cut off mid-word, the picture torn, a falling tone and the crackle of a dead unit
          parts.voice.stop();
          cues.glitch(1, 2.2);
          cabin.beep(660, 0.12, 0.2);
          cabin.beep(330, 0.3, 0.2, 0.14);
          cues.crackle(1);
        },
        fine: (coins) => parts.run.fine(coins),
        alarm: (report) => parts.alarms.raise(report),
        owe: (coins) => parts.run.owe(coins),
        shakedown: () => parts.run.shakedown(),
        get selfDestructing() {
          return parts.input.selfDestructing;
        },
        // pain streams into the Host for `seconds`: the link's picture breaking up, a low drone of it
        linkLost: (seconds, wordless = false) => {
          // the voice cut off where it was, the picture white, nothing rotting: the link is simply gone
          parts.voice.stop();
          cues.loseLink(seconds, wordless);
        },
        linkStatic: (strength) => {
          if (strength > 0) cues.glitch(Math.min(1, strength) * STATIC_GLITCH, STATIC_SECONDS);
        },
        agony: (seconds) => {
          cues.glitch(AGONY_GLITCH, seconds);
          cabin.linkHit(1, seconds);
          cabin.beep(70, seconds, 0.3);
        },
        claims: () => parts.mining.claims(world.field),
        stage: (name) => cues.stage(name),
        blast: (at) => cues.blast(at),
        gulletPlate: (open) => parts.board.showGullet(open),
        get gulletLeft() {
          return parts.board.gulletLeft;
        },
        talk: (who) => parts.board.showTalk(who),
        get talkOver() {
          return parts.board.talkOver;
        },
        get gulletRegular() {
          return world.campaign.gullet;
        },
        visitGullet: () => parts.run.visitGullet(),
        // a touch the clone feels streams into the Host: a jolt in the link, a dull thump
        feel: () => {
          cues.glitch(FEEL_GLITCH, FEEL_SECONDS);
          cabin.beep(90, 0.18, 0.25);
        },
        boost: (through) => parts.race.coilPush(world.me!, through),
        arm: (item) => {
          if (item === 'nova') world.me!.nova = true;
          else world.me!.torpedoes = Math.max(world.me!.torpedoes, DRILL_TORPEDOES);
        },
        torpedoAt: (from) => parts.weapons.drillTorpedo(from),
        get torpedoes() {
          return world.torpedoes.list.length;
        },
        get incoming() {
          return world.torpedoes.list[0]?.position ?? null;
        },
        get rocksBroken() {
          return teacher.rocksBroken;
        },
        get rigBeams() {
          return parts.combat.rigBeams;
        },
        get spare() {
          return spareSkills(world.campaign.habits);
        },
        get spareNumber() {
          return world.campaign.spare;
        },
        dim: (module) => parts.run.dim(module),
        eased: false,
        ease: () => parts.run.ease(),
        get bootsTaken() {
          return world.campaign.snatches > 0;
        },
        announce: (line) => cues.announce(line),
        goldTime: () => parts.run.goldTime(),
        pelt: (at, direction, ship) => {
          const hull = ship ?? world.me;
          if (hull?.alive) parts.combat.applyLaserHit(hull, at, direction, null, undefined, 'shower', PELT_WEIGHT);
        },
        choose: (choice) => parts.run.choose(choice),
        chose: (choice) => world.campaign.choices.includes(choice),
        get brokenAt() {
          return teacher.brokenAt;
        },
        get brokenReach() {
          return teacher.brokenReach;
        },
        get brokenId() {
          return teacher.brokenId;
        },
        get torpedoesDown() {
          return parts.weapons.torpedoesDown;
        },
        get torpedoesHit() {
          return parts.weapons.torpedoesHit;
        },
        get tracked() {
          return world.torpedoes.list.some((torpedo) => torpedo.target === world.me);
        },
        get dodges() {
          return parts.helm.dodges;
        },
        spawnProbe: (position, kind) => {
          // a probe of its own each time: one taken is never shown again; it waits where it is
          // until the pilot comes for it
          world.probes.drop('school', Math.floor(world.time * 1000), [kind], position, new THREE.Vector3(), world.time);
          const probe = world.probes.list[world.probes.list.length - 1];
          world.probes.park(probe, position);
          probe.until = Infinity;
          return probe.position;
        },
        countdown: (text, start) => cues.countdown(text, start),
        perfectStart: () => cues.perfectStart(world.me!),
        stall: () => cues.stall(world.me!),
      },
      parts.actors,
    );
  }
}
