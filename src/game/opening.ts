import * as THREE from 'three';
import { devlog } from '../devlog';
import { t } from '../i18n/i18n';
import type { Controls } from '../input/input';
import { COMPUTER } from '../music/lines';
import { startTiming, type Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import type { Cabin } from './ports';
import { BOOST_PUSH } from './race';
import type { RoundClock } from './roundclock';

/**
 * Every round but the flight school's opens as a show, on the round clock, the same on every
 * browser: INTRO_SECONDS of the camera flying in over the arena while the field is presented,
 * then a countdown of START_SECONDS with START_LIGHTS lights coming on one by one; at START_AT
 * the clamps let go (BURN! in a race, FIGHT! in every other mode). Until then the clamps hold
 * every ship (no drive, no thrusters, no laser, no torpedo, no overdrive, no hook), and a race's
 * time runs from that moment. A drive lit within START_WINDOW seconds before BURN!, or within
 * START_LATE seconds after it, makes a perfect start: a shove of BOOST_PUSH along the nose. A
 * drive lit earlier and still burning at BURN! stalls for FALSE_START_STALL seconds. A bot's
 * drive is judged alike, lit by its own timing (see startTiming).
 */
export const INTRO_SECONDS = 5;
export const START_SECONDS = 3;
export const START_AT = INTRO_SECONDS + START_SECONDS;
export const START_LIGHTS = 5;
/** How loud the stadium is over the intro and at each number of the countdown (0 silent, 1 on its feet); at the start word it erupts. */
export const CROWD_INTRO = 0.3;
export const CROWD_COUNT: Record<number, number> = { 3: 0.45, 2: 0.65, 1: 0.85 };
/** The stadium's murmur (0..1) it settles back to after a smaller moment's cheer. */
export const CROWD_MURMUR = 0.25;
/** The countdown's state before its numbers: the intro is running (see RoundOpening.step). */
export const INTRO_COUNT = START_SECONDS + 1;
/**
 * The intro's camera (see CameraRig.introCamera) holds on the arena's landmark for this share of the
 * intro, drifting by INTRO_SWING (rad) around it over the whole intro, and then sweeps onto the
 * own ship.
 */
export const INTRO_HOLD = 0.3;
export const INTRO_SWING = 0.5;
/** The start word shakes the camera like a kill (see KICK_SHAKE in view/camera). */
export const START_KICK = 1.5;
export const START_WINDOW = 0.3;
export const START_LATE = 0.2;
export const FALSE_START_STALL = 1.5;

const forward = new THREE.Vector3();

/** The countdown's number at `t` seconds into the round: INTRO_COUNT during the intro, then 3, 2, 1, and 0 from START_AT on. */
export const openingCount = (t: number) => (t < INTRO_SECONDS ? INTRO_COUNT : Math.max(0, Math.ceil(START_AT - t)));

/** The start lights on at `t` seconds into the round with the countdown at `count`: one by one over the countdown, all out at the start. */
export const startLights = (count: number, t: number) => (count > 0 && count < INTRO_COUNT ? Math.min(START_LIGHTS, Math.floor(((t - INTRO_SECONDS) / START_SECONDS) * START_LIGHTS) + 1) : 0);

/** The round as its opening reads it each time: the round replaces its school, course, own ship and bots. */
export interface OpeningWorld {
  readonly time: number;
  /** The flight school runs (it has no opening). */
  readonly school: object | null;
  /** The race's course (BURN!), none in every other mode (FIGHT!). */
  readonly course: object | null;
  readonly online: object | null;
  readonly me: Ship | null;
  readonly spectating: boolean;
  readonly bots: readonly Bot[];
  /** The flight school's sparring bot, which takes no start. */
  readonly sparring: Bot | null;
}

/** What only the game shows of the opening: the intro's card, the countdown's numbers, the lights, a start's word and sound. */
export interface OpeningCues {
  /** The intro began: the card, the stadium's murmur, the announcer's opening (see Game.startIntro). */
  intro(): void;
  /** The intro is over: its card goes. */
  hideIntro(): void;
  /** A number of the countdown, or the start word (see Game.count). */
  count(text: string, first: boolean, start?: boolean): void;
  /** The start lights on, of how many. */
  lights(on: number, of: number): void;
  /** A ship made a perfect start and was shoved on (see Game.perfectStart). */
  perfectStart(ship: Ship): void;
  /** A ship's drive stalled in a false start (see Game.stall). */
  stall(ship: Ship): void;
  /** A ship of the row ahead lies on this ship's nose's line (see game/botbrief, shipAhead). */
  shipAhead(ship: Ship): boolean;
}

/**
 * A round's opening on the round clock, the same on every browser (see INTRO_SECONDS): the
 * intro, then 3, 2, 1 with the start lights, then BURN! or FIGHT!; the perfect start and the
 * stall of the own drive and of every bot's.
 */
export class RoundOpening {
  /** The number of a race's countdown last shown (0 once the race runs; see step). */
  countdown = 0;
  /** The start lights on (see step). */
  private lightsOn = 0;
  /** The round's intro is running, and whether the Host skipped it (the camera comes home then). */
  introOpen = false;
  introSkipped = false;
  /** The own drive is lit, and since when (round time, s); the perfect start is still to be judged. */
  private driveLit = false;
  private driveLitAt = -Infinity;
  private startOpen = false;

  constructor(
    private readonly world: OpeningWorld,
    private readonly clock: RoundClock,
    private readonly cabin: Pick<Cabin, 'say'>,
    private readonly cues: OpeningCues,
    /** The bots' dice for their start's timing. */
    private readonly dice: () => number = Math.random,
  ) {}

  /**
   * A round's opening on the round clock, the same on every browser (see INTRO_SECONDS): the
   * intro, then 3, 2, 1 with the start lights, then BURN! or FIGHT!. Until then the clamps hold
   * every ship (returns true while they do); online they hold until the lead's clock is known.
   * The own drive lit just before BURN!, or just after it, makes a perfect start; lit too early
   * and still burning, it stalls. A browser that comes in after the start sees none of it.
   */
  step(controls: Pick<Controls, 'thrust'>): boolean {
    if (this.world.school) {
      this.countdown = 0;
      this.endIntro();
      return false;
    }
    if (!Number.isFinite(this.clock.endsAt)) return true;
    const t = this.clock.seconds();
    const count = openingCount(t);
    const lit = controls.thrust > 0;
    if (lit && !this.driveLit) this.driveLitAt = t;
    this.driveLit = lit;
    if (count !== this.countdown) {
      if (count === INTRO_COUNT) this.startIntro();
      else this.endIntro();
      if (count > 0 && count < INTRO_COUNT) this.cues.count(String(count), count === START_SECONDS);
      // the start itself only for who saw the countdown run out, not for a late arrival
      else if (count === 0 && this.countdown > 0 && t < START_AT + 1) this.go();
      this.countdown = count;
    }
    // the lights come on one by one over the countdown and all go out at the start
    const lights = startLights(count, t);
    if (lights !== this.lightsOn) {
      this.cues.lights(lights, START_LIGHTS);
      this.lightsOn = lights;
    }
    if (this.startOpen && count === 0) {
      if (t > START_AT + START_LATE) this.startOpen = false;
      else if (lit && this.driveLitAt >= START_AT) {
        this.startOpen = false;
        this.perfect(this.world.me!);
      }
    }
    return count > 0;
  }

  /** The opening starts from nothing (see step): a round left during the last one's intro leaves none behind, and a browser that arrives during an opening sees the rest of it. */
  reset() {
    this.countdown = 0;
    this.lightsOn = 0;
    this.introOpen = false;
    // a drive held on from the round before counts as lit when this one's clock first sees it
    this.driveLit = false;
    this.driveLitAt = -Infinity;
    this.startOpen = false;
  }

  /** The intro of a round (see Game.startIntro): it runs, not skipped yet. */
  private startIntro() {
    this.introSkipped = false;
    this.introOpen = true;
    this.cues.intro();
  }

  /** The intro is over (its time ran out, or it was skipped): the card goes, the HUD comes back. */
  private endIntro() {
    if (!this.introOpen) return;
    this.introOpen = false;
    this.cues.hideIntro();
  }

  /** Enter during the intro: in a solo round the countdown comes at once, online only the camera comes home, as the round clock is everyone's. */
  skipIntro() {
    if (!this.introOpen) return;
    this.introSkipped = true;
    this.endIntro();
    if (this.world.online) return;
    // a solo round moves its start back, so the countdown runs at once
    const left = INTRO_SECONDS - this.clock.seconds();
    if (left > 0) this.clock.setEnd(this.clock.endsAt - this.world.time - left);
  }

  /** A perfect start: the drive lights the moment the clamps let go, a shove along the nose; the flight school's start drill calls it too. */
  perfect(ship: Ship) {
    ship.flight.velocity.addScaledVector(ship.flight.forward(forward), BOOST_PUSH);
    this.cues.perfectStart(ship);
  }

  /** A false start: the drive was lit before BURN! and stalls (see FALSE_START_STALL); the flight school's start drill calls it too. */
  stall(ship: Ship) {
    ship.overheatDrive(this.world.time + FALSE_START_STALL);
    this.cues.stall(ship);
  }

  /** BURN! or FIGHT!: the clamps let go; whose drive is lit is judged at once, the rest within START_LATE. */
  private go() {
    const me = this.world.me!;
    this.cues.count(this.world.course ? t('BURN!') : t('FIGHT!'), false, true);
    this.startOpen = !!this.world.course && !this.world.spectating && me.alive;
    if (this.startOpen && this.driveLit) {
      this.startOpen = false;
      if (this.driveLitAt >= START_AT - START_WINDOW) this.perfect(me);
      else {
        this.stall(me);
        this.cabin.say(COMPUTER.falseStart, 'urgent');
      }
    }
    if (!this.world.course) return;
    // a bot lights its drive as a Host does, by its own timing: a perfect start within the
    // window, a stall when too early, nothing when too late; with a ship of the row ahead on its
    // nose's line it lights late on purpose, since the perfect start's shove would ram it
    for (const bot of this.world.bots) {
      if (bot.ship.owner !== null || !bot.ship.alive || bot === this.world.sparring) continue;
      const lit = this.cues.shipAhead(bot.ship) ? START_LATE + 1 : startTiming(bot.skills.reflexes, this.dice());
      if (lit < -START_WINDOW) this.stall(bot.ship);
      else if (lit <= START_LATE) this.perfect(bot.ship);
      devlog?.add({ kind: 'act', t: this.world.time, ship: bot.ship.name, act: 'start', detail: lit < -START_WINDOW ? 'false start' : lit <= START_LATE ? 'perfect' : 'late' });
    }
  }
}
