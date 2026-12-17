import { ROUND_SECONDS } from '../music/songs';
import type { Ship } from '../ship/ship';
import type { AsteroidField } from '../world/asteroids';
import type { Flags } from './flags';
import type { Fleet } from './fleet';
import { START_AT } from './opening';
import { takesStart } from './race';
import { standing } from './survival';

/**
 * A round's clock: when the running round ends and when it started, on game time and on the
 * round's real-time clock, which online rounds run on (alike on every browser of a tournament,
 * the lead's clock followed), and when a round is decided before its time.
 */

/**
 * Once a round is decided before its time (every Host has finished the race, one ship is left
 * standing, a side has captured enough, the battleship went up), it ends this many seconds
 * later (s): time to see the own place.
 */
export const DECIDED_SECONDS = 5;
/**
 * Online, a round is not decided in its first seconds (s): the other browsers' ships still carry
 * the last round's deaths and finishes until their first states of the new one arrive.
 */
export const DECIDE_GRACE = 3;
/** A client's round clock jumps to the lead browser's when it is this far off (s), and drifts towards it otherwise. */
export const ROUND_SNAP = 0.25;
/** A lead browser's next round is taken this long (s) before the own clock ends the running one at the earliest: clocks drift a little, not by minutes. */
export const ROUND_END_SLACK = 30;

/**
 * The longest step the round runs in (s): a longer frame is split into steps this short, so a
 * laser's cadence and a collision's sweep come out the same at 20 frames a
 * second or in a time-lapse as at 60, and the bots take their turns by the step (see bots, Turns).
 */
export const MAX_STEP = 1 / 30;

/** How many steps of at most MAX_STEP a frame of `dt` seconds runs as: at least one, and a whole number of MAX_STEP never one more for rounding's sake. */
export const steps = (dt: number) => Math.max(1, Math.ceil(dt / MAX_STEP - 1e-9));

/** Real time in seconds; unlike game time it never slows down or pauses. */
export const wallClock = () => performance.now() / 1000;

/** The round as its clock reads it each time: the round replaces its sides, battleship and course. */
export interface RoundClockWorld {
  readonly time: number;
  /** Online tournament this browser takes part in, or null offline. */
  readonly online: object | null;
  /** The running round is Last Clone Standing. */
  readonly survival: boolean;
  readonly flags: Pick<Flags, 'won'> | null;
  readonly fleet: Pick<Fleet, 'sunk'> | null;
  readonly field: Pick<AsteroidField, 'clock'>;
  readonly course: object | null;
  /** The round as it stands (see RacePlay.standings). */
  standings(): readonly Ship[];
}

export class RoundClock {
  /** When the running round ends (game time). */
  endsAt = 0;
  /** The same moment on the round's real-time clock (see setEnd, now). */
  endsAtWall = 0;
  /** When the running round started (game time; see setEnd). */
  private startedAt = 0;
  /** The same moment on the round's real-time clock, once known (see followStart); null before a round's first clock. */
  private startWall: number | null = null;
  /** Online: when this browser arrived in the running round (game time; see DECIDE_GRACE). */
  private arrivedAt = -Infinity;
  /** How far a solo round's clock runs ahead of real time (s): the game time a time-lapse added, or a freeze held back (see now). */
  private lapse = 0;

  constructor(
    private readonly world: RoundClockWorld,
    /** Real time in seconds (see wallClock). */
    private readonly wall: () => number = wallClock,
  ) {}

  /**
   * Sets the end of the round on both clocks. Online rounds run on real time, so a slow
   * frame rate or a hidden tab does not hold them back; game time follows.
   */
  setEnd(left: number) {
    this.endsAt = this.world.time + left;
    this.endsAtWall = this.now() + left;
    this.followStart();
  }

  /**
   * The clock a round runs on: real time, so a slow frame rate does not stretch it. A solo
   * round whose game time runs at another speed (the time-lapse of the balance runs, a freeze
   * for a screenshot: see timeScale) runs with the game's time instead, its opening and its
   * probes included, so a time-lapse plays the round as it is played.
   */
  now() {
    return this.wall() + this.lapse;
  }

  /** A frame of `dt` game time took `real` seconds at `timeScale`: a solo round's clock keeps the game's time (see now). */
  lapsed(dt: number, real: number, timeScale: number) {
    if (timeScale !== 1 && !this.world.online) this.lapse += dt - real;
  }

  /**
   * The round started ROUND_SECONDS before its end, on the same real-time clock; once it is
   * decided early it ends sooner, but keeps its start (race times and the probes count from
   * there). Online the start is known from the round's first clock on: the lead's clock may
   * smooth it by a jitter's worth (ROUND_SNAP), never jump it, so an end the lead brings forward
   * (a race all finished, a side that won) never moves the race's time or the probes' schedule,
   * even before this browser sees the round decided itself.
   */
  private followStart() {
    const start = this.endsAtWall - ROUND_SECONDS;
    if (this.decided() || !takesStart(this.world.online !== null, this.startWall, start, ROUND_SNAP)) return;
    this.startWall = start;
    this.startedAt = this.endsAt - ROUND_SECONDS;
  }

  /** A round starts: a solo round's clock at once; online the lead browser's clock decides (see lead and follow). */
  start(solo: boolean) {
    this.startWall = null;
    if (solo) this.setEnd(ROUND_SECONDS);
    else this.endsAt = this.endsAtWall = Infinity;
  }

  /** The next round's start comes with its first clock (see followStart): the lead's clock may differ from the one this browser ran. */
  restart() {
    this.startWall = null;
  }

  /** Online: this browser arrived in the running round now (see DECIDE_GRACE). */
  arrive() {
    this.arrivedAt = this.world.time;
  }

  /** A solo round stood still during a pause; its real-time end moves on accordingly. */
  resume() {
    if (!this.world.online && Number.isFinite(this.endsAt)) this.setEnd(this.endsAt - this.world.time);
  }

  /** A solo round runs on real time too, like the radio, so a slow frame rate does not stretch it and the finale of the music meets the end of the round. */
  tick() {
    if (!this.world.online && Number.isFinite(this.endsAtWall)) {
      this.endsAt = this.world.time + (this.endsAtWall - this.now());
      this.followStart();
    }
  }

  /** A solo round decided before its time ends DECIDED_SECONDS later. */
  cutDecided() {
    if (this.decided() && this.endsAt - this.world.time > DECIDED_SECONDS) this.setEnd(DECIDED_SECONDS);
  }

  /** The lead browser's clock goes on (a round decided before its time ends DECIDED_SECONDS later); returns the seconds left. */
  lead(): number {
    if (this.decided() && this.endsAtWall - this.now() > DECIDED_SECONDS) this.setEnd(DECIDED_SECONDS);
    const left = this.endsAtWall - this.now();
    this.endsAt = this.world.time + left;
    this.followStart();
    return left;
  }

  /** The lead browser's word of the seconds left: the radio plays on this clock, so it follows the lead's closely, jumping beyond ROUND_SNAP and drifting towards it otherwise. */
  follow(left: number) {
    const endsAt = this.now() + left;
    if (Math.abs(endsAt - this.endsAtWall) > ROUND_SNAP || !Number.isFinite(this.endsAtWall)) this.setEnd(left);
    else this.setEnd(this.endsAtWall + (endsAt - this.endsAtWall) * 0.05 - this.now());
  }

  /** Too early for the next round: the running one's end on the own clock is more than ROUND_END_SLACK away. */
  get early() {
    return this.now() < this.endsAtWall - ROUND_END_SLACK;
  }

  /** The round's time is up (see Game.roundOver). */
  get over() {
    return this.world.time >= this.endsAt;
  }

  /** Seconds since the round started; 0 while an online round is not known yet. */
  seconds() {
    return Number.isFinite(this.endsAt) ? Math.max(0, this.world.time - this.startedAt) : 0;
  }

  /** Seconds since BURN!: the race time every finish and lap is measured in. */
  raceSeconds() {
    return this.seconds() - START_AT;
  }

  /** Seconds into the round on the round clock, alike on every browser of a tournament (the radio's clock). */
  elapsed() {
    return ROUND_SECONDS - (this.endsAtWall - this.now());
  }

  /**
   * The round is decided before its time: a race once every Host's clone has finished (bots do
   * not hold it up; with every Host watching, once every bot has), Last Clone Standing once no more than one ship has a clone left, Capture
   * the Flag once a side has captured enough, the President's Fleet once his battleship went up.
   */
  decided() {
    const world = this.world;
    if (world.online && world.time - this.arrivedAt < DECIDE_GRACE) return false;
    if (world.survival) {
      const ships = world.standings();
      return ships.length > 1 && standing(ships) <= 1;
    }
    if (world.flags) return world.flags.won;
    if (world.fleet) return world.fleet.sunk(world.field.clock);
    if (!world.course) return false;
    // the Hosts who race: a watching Host is in the standings of no one (see standings), and a
    // Host's ship without a clone and none coming races no more
    let hosts = 0;
    let racers = 0;
    let racing = 0;
    for (const ship of world.standings()) {
      if (ship.kind === 'host' && !ship.alive && ship.respawnAt === Infinity) continue;
      racers++;
      if (ship.finish < 0) racing++;
      if (ship.kind !== 'host') continue;
      if (ship.finish < 0) return false;
      hosts++;
    }
    // a race only bots fly (every Host watching) is decided once every racer has finished
    return hosts > 0 || (racers > 0 && racing === 0);
  }
}
