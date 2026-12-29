import * as THREE from 'three';
import { t, decimals } from '../i18n/i18n';
import { COMPUTER } from '../music/lines';
import { MAX_SPEED } from '../ship/flight';
import type { Ship } from '../ship/ship';
import { storageGet, storageSet } from '../storage';
import type { AsteroidField } from '../world/asteroids';
import { lapClock, parseLaps, type LapTimer } from './laps';
import type { Cabin, Sparks } from './ports';
import { BOOST_RADIUS, coilPush, GATE_POINTS, GATES, lapOf, LAPS, PLACE_POINTS, type Course } from './race';
import type { RoundClock } from './roundclock';
import { CLONES, isOut } from './survival';

/** The best lap of each arena's course: its time and splits (see game/laps). */
export const LAPS_KEY = 'solartournament.laps';
/**
 * A close call: passing a rock faster than CLOSE_CALL_SPEED (units/s, 60 m/s) within
 * CLOSE_CALL_REACH ship radii of its surface, without touching it, earns CLOSE_CALL_POINTS.
 * The same rock pays again only once the ship has left it behind (CLOSE_CALL_CLEAR radii).
 */
export const CLOSE_CALL_SPEED = 1200;
export const CLOSE_CALL_REACH = 2.2;
export const CLOSE_CALL_CLEAR = 5;
export const CLOSE_CALL_POINTS = 25;
/** A touch within this long before a close call's pass (s) spoils it: the hull scraped the rock. */
const CLOSE_CALL_TOUCH = 0.1;
/** Two close calls pay at least this far apart (game time, s). */
const CLOSE_CALL_GAP = 0.5;
/** The sparks of a gate's coil firing: hot white. */
const BOOST_COLOR = new THREE.Color(1, 0.9, 0.75);

/** 1st, 2nd, 3rd, 4th … */
export const ordinal = (n: number) =>
  n % 10 === 1 && n % 100 !== 11 ? t('{n}st', { n }) : n % 10 === 2 && n % 100 !== 12 ? t('{n}nd', { n }) : n % 10 === 3 && n % 100 !== 13 ? t('{n}rd', { n }) : t('{n}th', { n });

/** Where a close call's points show: ahead of the own ship's nose. */
const popupAt = new THREE.Vector3();
const nose = new THREE.Vector3();

/** The round as the race's rules and the standings read it each time: the round replaces its ships, course, own ship and lap timer. */
export interface RaceWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  /** The flight school's tow drone, which places nowhere. */
  readonly drone: Ship | null;
  /** The own Host watches the round: its ship places nowhere. */
  readonly spectating: boolean;
  /** The running round is Last Clone Standing. */
  readonly survival: boolean;
  /** The flight school runs (no close call pays there). */
  readonly school: object | null;
  readonly roundOver: boolean;
  readonly course: Course | null;
  readonly venue: { readonly id: string };
  readonly field: Pick<AsteroidField, 'asteroids' | 'overlap'>;
  /** The own racer's lap clock, none outside a race. */
  readonly laps: LapTimer | null;
  /** When each ship lost its last clone (game time, s). */
  readonly outAt: ReadonlyMap<Ship, number>;
  /** When the own hull last scraped along something (game time, s; see game/contacts). */
  readonly lastScrape: number;
}

/** What only the game shows of a race: the fanfare at the finish, the view widening on a coil's shove, a lap's split, a close call's points. */
export interface RaceCues {
  /** The own racer finished (see flagplay, fanfare). */
  fanfare(): void;
  /** A coil threw the own ship on: the view widens. */
  boostKick(): void;
  /** A split or a lap's time on the HUD (see Hud.split): ahead of the best lap (true), behind (false) or nothing to compare (null). */
  split(now: number, text: string, ahead: boolean | null, seconds?: number): void;
  /** Points at a point of the world (see Hud.popup). */
  popup(point: THREE.Vector3, text: string): void;
}

/**
 * The race as a round plays it: the gates a ship this browser runs passes (a lap's skip, a
 * coil's shove, the finish and its place), the own laps' splits, the standings of every mode,
 * and the close calls of the own ship.
 */
export class RacePlay {
  /** The standings of this frame (see standings): the list, when, of which list of ships (removing one replaces it) and of how many it was ranked. */
  private readonly ranked: Ship[] = [];
  private rankedAt = -1;
  private rankedOf: readonly Ship[] | null = null;
  private rankedCount = -1;
  /** When the own ship last got a close call (game time, s), and from which rock. */
  private lastCloseCall = -Infinity;
  /** Rocks that paid a close call and stay unpaid until the ship has left them behind. */
  private readonly closeCalls = new Set<string>();
  /** The rock the own ship is passing close by, and whether it touched it. */
  private closePass: { id: string; touched: boolean } | null = null;

  /** The place each finished ship this browser runs was paid for (see settlePlace). */
  private readonly places = new WeakMap<Ship, number>();

  constructor(
    private readonly world: RaceWorld,
    private readonly clock: Pick<RoundClock, 'raceSeconds'>,
    private readonly sparks: Pick<Sparks, 'sparks'>,
    private readonly cabin: Pick<Cabin, 'flash' | 'say' | 'play' | 'beep'>,
    private readonly cues: RaceCues,
  ) {}

  /** A new round: no close pass running, no rock owing one (see closeCall). */
  reset() {
    this.closeCalls.clear();
    this.endPass();
  }

  /** The own ship is printed elsewhere: a pass that ran pays nothing. */
  endPass() {
    this.closePass = null;
  }

  /** The standings are ranked anew the next time they are asked for, even within this frame. */
  rerank() {
    this.rankedAt = -1;
  }

  /** Another browser's ship finished earlier but was heard of later: the place's points paid are set right. */
  private settlePlace(ship: Ship) {
    const paid = this.places.get(ship);
    if (paid === undefined || this.world.roundOver) return;
    const place = this.standings().indexOf(ship);
    if (place <= paid) return;
    this.places.set(ship, place);
    ship.score += (PLACE_POINTS[place] ?? 0) - (PLACE_POINTS[paid] ?? 0);
    if (ship === this.world.me) this.cabin.flash(this.world.time, t('Finished · {place} · +{points}', { place: ordinal(place + 1), points: PLACE_POINTS[place] ?? 0 }), 4);
  }

  /**
   * A ship this browser runs flew through its next gate: a gate's points, a lap, and after
   * the last lap the finish, with the points of its place among those finished before it.
   */
  passGates(ship: Ship, course: Course) {
    if (ship.finish >= 0) this.settlePlace(ship);
    if (!ship.alive || ship.finish >= 0) return;
    const world = this.world;
    // a gate counts on either way of a track's branch, and the way it was passed on is the racer's
    // from there (see Course.branches)
    const through = (at: number) => {
      const off = course.crossing(at, ship.previous, ship.flight.position);
      if (off !== null) ship.ways = course.passedOn(ship.ways, at, false);
      if (off !== null || course.branchOf(at) < 0) return off;
      const other = course.crossing(at, ship.previous, ship.flight.position, true);
      if (other !== null) ship.ways = course.passedOn(ship.ways, at, true);
      return other;
    };
    let gate = course.nextGate(ship.gates);
    let off = through(gate);
    // the gate after the next counts too while the lap's skip is not spent (see canSkip): the
    // next one is left out, without its points
    if (off === null && course.canSkip(ship.gates, ship.skipLap)) {
      const after = (gate + 1) % course.count;
      off = through(after);
      if (off === null) return;
      ship.skipLap = course.lapOf(ship.gates);
      if (ship === world.me) {
        this.timeLap(gate);
        this.cabin.flash(world.time, course.track ? t('Gate {n} skipped · your one skip this race', { n: gate + 1 }) : t('Gate {n} skipped · your one skip this lap', { n: gate + 1 }), 2);
      }
      ship.gates++;
      gate = after;
    }
    if (off === null) return;
    if (off < BOOST_RADIUS) this.boost(ship, course, gate);
    ship.gates++;
    ship.score += GATE_POINTS;
    if (ship === world.me) this.timeLap(gate);
    if (ship.gates >= course.finishGates) {
      ship.finish = +this.clock.raceSeconds().toFixed(2);
      // the standings with this finish in them
      this.rankedAt = -1;
      const place = this.standings().indexOf(ship);
      ship.score += PLACE_POINTS[place] ?? 0;
      this.places.set(ship, place);
      if (ship === world.me) {
        this.cabin.flash(world.time, t('Finished · {place} · +{points}', { place: ordinal(place + 1), points: PLACE_POINTS[place] ?? 0 }), 4);
        this.cues.fanfare();
      }
      return;
    }
    if (ship !== world.me) return;
    this.cabin.beep(1180, 0.06, 0.12);
    // through the pink gate: a new lap begins (a track is one run)
    if (!course.track && ship.gates > 1 && ship.gates % GATES === 1) {
      const last = lapOf(ship.gates) === LAPS;
      this.cabin.flash(world.time, last ? t('Last lap') : t('Lap {lap} of {laps}', { lap: lapOf(ship.gates), laps: LAPS }), 2);
      if (last) this.cabin.say(COMPUTER.finalLap, 'urgent');
    }
  }

  /**
   * Through a gate's core: its coil pulls the ship through and lets it go BOOST_PUSH faster,
   * the way it flew (see BOOST_RADIUS). The ring flashes for everyone on this browser; the own
   * pilot feels the shove, hears the coil sing and sees the view widen.
   */
  private boost(ship: Ship, course: Course, gate: number) {
    course.flash(gate, this.world.time);
    this.coilPush(ship, course.gateNormal(gate, ship.ways));
  }

  /** A coil throws a ship on along an axis, the way it flies along it (see BOOST_PUSH); the flight school's coils too. */
  coilPush(ship: Ship, axis: THREE.Vector3) {
    // the coil's field runs at the tournament's limit plus its push: it pushes no ship beyond that
    coilPush(ship.flight.velocity, axis, MAX_SPEED);
    if (ship !== this.world.me) return;
    this.cues.boostKick();
    this.sparks.sparks(ship.flight.position, BOOST_COLOR, 120);
    this.cabin.play('boost', { volume: 1.3 });
    this.cabin.beep(1568, 0.05, 0.1);
    this.cabin.beep(2093, 0.09, 0.1, 0.06);
    this.cabin.flash(this.world.time, t('Coil boost'), 1);
  }

  /**
   * The round as it stands: in a race who finished, by the time it took, then who is racing,
   * by the gates passed; in Last Clone Standing who has the most clones left, and among those
   * out, who held out longest. Otherwise, and among equals, the score decides.
   */
  standings(): readonly Ship[] {
    const world = this.world;
    // asked for many times a frame: ranked once per frame into the same list
    if (this.rankedAt === world.time && this.rankedOf === world.ships && this.rankedCount === world.ships.length) return this.ranked;
    this.rankedAt = world.time;
    this.rankedOf = world.ships;
    this.rankedCount = world.ships.length;
    const list = this.ranked;
    list.length = 0;
    for (const ship of world.ships) {
      if (ship === world.drone || (world.spectating && ship === world.me)) continue;
      // a Host whose browser fell silent holds no round open; what it finished stands
      if (world.time >= ship.absentAt && ship.finish < 0) continue;
      list.push(ship);
    }
    return list.sort(this.rank);
  }

  /** The order of the standings (see standings). */
  private readonly rank = (a: Ship, b: Ship) => {
    const finished = (ship: Ship) => (ship.finish >= 0 ? ship.finish : Infinity);
    const lost = (ship: Ship) => (this.world.survival ? Math.min(ship.deaths, CLONES) : 0);
    // one whose last death this browser never saw went out before those it saw
    const held = (ship: Ship) => this.world.outAt.get(ship) ?? (isOut(ship) ? -Infinity : Infinity);
    return finished(a) - finished(b) || b.gates - a.gates || lost(a) - lost(b) || held(b) - held(a) || b.score - a.score;
  };

  /**
   * The own racer flew through gate `gate` of the lap: the split against the best lap, or the
   * lap's time; a new best lap is kept in this browser.
   */
  private timeLap(gate: number) {
    const world = this.world;
    const event = world.laps?.pass(gate, this.clock.raceSeconds());
    if (!event || event.kind === 'start') return;
    const delta = event.delta === null ? '' : ` · ${event.delta < 0 ? '−' : '+'}${decimals(Math.abs(event.delta), 2)}`;
    if (event.kind === 'split') {
      this.cues.split(world.time, `${t('Gate {n}', { n: event.gate + 1 })} · ${lapClock(event.split)}${delta}`, event.delta === null ? null : event.delta < 0);
      return;
    }
    const lap = world.course?.track ? t('Run {time}', { time: lapClock(event.time) }) : t('Lap {time}', { time: lapClock(event.time) });
    this.cues.split(world.time, event.best ? t('{lap} · new best', { lap }) : `${lap}${delta}`, event.best || (event.delta === null ? null : false), 4);
    if (!event.best) return;
    const laps = parseLaps(storageGet(LAPS_KEY));
    laps[world.venue.id] = world.laps!.best!;
    storageSet(LAPS_KEY, JSON.stringify(laps));
  }

  /** Passing a rock close and fast pays (see CLOSE_CALL_SPEED); a touch does not. */
  closeCall(now: number) {
    const world = this.world;
    const me = world.me!;
    if (!me.alive || world.school) {
      this.closePass = null;
      return;
    }
    const flight = me.flight;
    for (const id of this.closeCalls) {
      const rock = world.field.asteroids.get(id);
      if (!rock || rock.object.position.distanceTo(flight.position) > rock.radius + me.radius * CLOSE_CALL_CLEAR) this.closeCalls.delete(id);
    }
    const near = world.field.overlap(flight.position, me.radius * CLOSE_CALL_REACH, false);
    const pass = this.closePass;
    if (pass && near?.id !== pass.id) {
      // the pass is over: it pays if it was fast and never touched the rock
      this.closePass = null;
      if (!pass.touched && !world.roundOver) this.payCloseCall(now);
    }
    const touched = now - world.lastScrape < CLOSE_CALL_TOUCH;
    if (near && this.closePass) this.closePass.touched ||= touched;
    if (!near || this.closePass || this.closeCalls.has(near.id) || flight.velocity.lengthSq() < CLOSE_CALL_SPEED * CLOSE_CALL_SPEED) return;
    this.closeCalls.add(near.id);
    this.closePass = { id: near.id, touched };
  }

  private payCloseCall(now: number) {
    const me = this.world.me!;
    const flight = me.flight;
    if (now - this.lastCloseCall < CLOSE_CALL_GAP) return;
    this.lastCloseCall = now;
    me.score += CLOSE_CALL_POINTS;
    this.cues.popup(popupAt.copy(flight.position).addScaledVector(flight.forward(nose), me.radius * 4), t('CLOSE CALL +{points}', { points: CLOSE_CALL_POINTS }));
    this.cabin.beep(1180, 0.05, 0.12);
    this.cabin.beep(1570, 0.08, 0.12, 0.06);
  }
}
