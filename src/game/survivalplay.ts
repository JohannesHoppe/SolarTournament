import * as THREE from 'three';
import { t } from '../i18n/i18n';
import { COMPUTER } from '../music/lines';
import { METERS_PER_UNIT } from '../ship/flight';
import type { Ship } from '../ship/ship';
import { ARENA_LIMIT } from '../world/arena';
import { SUN_DIRECTION } from '../world/space';
import type { Alarms } from './alarms';
import type { Cabin } from './ports';
import { ordinal } from './raceplay';
import type { RoundClock } from './roundclock';
import { clonesLeft, FLARE_APPROACH, FLARE_START, flareCenter, flareClearance, flareFront, flarePocket, isOut, standing } from './survival';

/** Within this distance of the front (units, 400 m) a bot flies away from it before anything else. */
export const FLARE_FLEE = 8000;
/** Within this distance of the front (units, 600 m: about 20 s of its advance) the own pilot hears its WARNING. */
export const FLARE_WARNING = 12000;
/** The Host's screen glows with the flare's heat from this distance outside the front (units, 300 m) to full inside it. */
export const FLARE_GLOW = 6000;

/** The flare's plasma center a bot flies away from (see flee), and the way away from the sun an alarm points. */
const fleeFrom = new THREE.Vector3();
const away = new THREE.Vector3();

/** The clones a ship has left, as words. */
export const clonesLeftText = (n: number) => (n === 1 ? t('{n} clone left', { n }) : t('{n} clones left', { n }));

/** The round as Last Clone Standing reads it each time: the round replaces its own ship and its mode. */
export interface SurvivalWorld {
  /** The running round is Last Clone Standing. */
  readonly survival: boolean;
  readonly me: Ship | null;
  /** The own Host watches the round: the tournament is full. */
  readonly spectating: boolean;
  readonly field: { readonly clock: number };
  readonly alarms: Pick<Alarms, 'raise'>;
  /** The round as it stands, ranked (see RacePlay.standings). */
  standings(): readonly Ship[];
}

/** What only the game shows and says of Last Clone Standing: the announcer's calls, the mode's plate and the safe zone's mark, a distance as the HUD writes it. */
export interface SurvivalCues {
  /** The flare came: the announcer calls it. */
  flareCalled(): void;
  /** One ship is left standing: the announcer calls it. */
  survivor(ship: Ship): void;
  /** The mode's plate on the HUD and the safe zone's waypoint (null: none to mark). */
  plate(step: string, text: string, pocket: THREE.Vector3 | null): void;
  /** A distance in world units as the HUD writes it (see view/hud, meters). */
  distance(units: number): string;
}

/**
 * Last Clone Standing as a round plays it: who is out and whether the own Host watches, the
 * flare's and the last survivor's calls, the mode's plate, the safe pocket and the screen's glow
 * by the field time, where a bot flies away from the front, and the flare's alarm.
 */
export class SurvivalPlay {
  /** What the round has said: the flare coming, the last one standing. */
  private flareCalled = false;
  private survivorCalled = false;
  /** The flare's safe pocket this frame (see flarePocket): its middle and radius (units). */
  readonly pocket = new THREE.Vector3();
  pocketRadius = ARENA_LIMIT;
  /** How much the screen glows with the flare's heat (0..1, see flare). */
  glow = 0;

  constructor(
    private readonly world: SurvivalWorld,
    private readonly clock: Pick<RoundClock, 'decided'>,
    private readonly cabin: Pick<Cabin, 'say'>,
    private readonly cues: SurvivalCues,
  ) {}

  /** A new round: nothing called yet, the pocket the whole arena. */
  reset() {
    this.flareCalled = this.survivorCalled = false;
    this.pocket.set(0, 0, 0);
    this.pocketRadius = ARENA_LIMIT;
  }

  /** A ship that lost its last clone in Last Clone Standing: no clone of it is printed again this round. */
  out(ship: Ship) {
    return this.world.survival && isOut(ship);
  }

  /** The own Host watches the others instead of flying: the tournament is full, or its last clone is dead. */
  watching() {
    const me = this.world.me;
    return this.world.spectating || (!!me && this.out(me));
  }

  /** Last Clone Standing as it runs: the announcer and Nicole call the flare and the last one standing. */
  call(me: Ship) {
    const clock = this.world.field.clock;
    if (!this.flareCalled && clock >= FLARE_START) {
      this.flareCalled = true;
      // a Host who joins long after it started is not told again
      if (clock < FLARE_START + 5) {
        this.cues.flareCalled();
        this.cabin.say(COMPUTER.flare, 'urgent');
      }
    }
    const ships = this.world.standings();
    if (!this.survivorCalled && this.clock.decided()) {
      this.survivorCalled = true;
      const last = ships.find((ship) => !isOut(ship));
      if (last) this.cues.survivor(last);
      if (last === me) this.cabin.say(COMPUTER.survivor, 'urgent');
    }
  }

  /**
   * Last Clone Standing in the HUD: the clones left, who still stands and the flare (how far the
   * front is from the pilot on screen, or how deep it is in the plasma), the safe pocket marked
   * once the flare comes. Returns the pocket's middle for the crosshair, or null before the flare.
   */
  show(me: Ship, subject: Ship): THREE.Vector3 | null {
    const clock = this.world.field.clock;
    const ships = this.world.standings();
    // a Host who only watches reads the clones of the pilot on screen
    const pilot = this.world.spectating ? subject : me;
    const step = isOut(pilot) ? t('Out · {place}', { place: ordinal(ships.indexOf(pilot) + 1) }) : t('Last Clone Standing · {left}', { left: clonesLeftText(clonesLeft(pilot)) });
    const clearance = flareClearance(subject.flight.position, clock);
    const reach = { meters: Math.round(Math.abs(clearance) * METERS_PER_UNIT) };
    const flare =
      clock < FLARE_START
        ? t('solar flare in {seconds} s', { seconds: Math.ceil(FLARE_START - clock) })
        : clearance < 0
          ? t('in the flare, {meters} m deep · away from the sun', reach)
          : t('flare front {meters} m away', reach);
    const pocket = clock >= FLARE_START ? this.pocket : null;
    this.cues.plate(step, t('{n} of {total} standing · {flare}', { n: standing(ships), total: ships.length, flare }), pocket);
    return pocket;
  }

  /**
   * The solar flare by the field time: the safe pocket for whoever keeps to it and how much the
   * screen of the Host watching `subject` glows with its heat. Returns how strongly the flare
   * shows (0..1, flaring up over its approach), or null while there is none to show (outside
   * Last Clone Standing, or before its approach).
   */
  flare(subject: Ship): number | null {
    const clock = this.world.field.clock;
    const coming = FLARE_START - FLARE_APPROACH;
    if (!this.world.survival || clock < coming) {
      this.glow = 0;
      this.pocket.set(0, 0, 0);
      this.pocketRadius = ARENA_LIMIT;
      return null;
    }
    this.pocketRadius = flarePocket(clock, this.pocket);
    const strength = THREE.MathUtils.smoothstep(clock, coming, FLARE_START);
    const clearance = subject.alive ? flareClearance(subject.flight.position, clock) : FLARE_GLOW;
    this.glow = strength * (1 - THREE.MathUtils.smoothstep(clearance, -FLARE_GLOW, FLARE_GLOW));
    return strength;
  }

  /** The point a bot flies away from when a solar flare's front is close: the plasma's center out towards the sun. */
  flee(ship: Ship): THREE.Vector3 | null {
    if (!this.world.survival) return null;
    const clock = this.world.field.clock;
    return flareClearance(ship.flight.position, clock) < FLARE_FLEE ? flareCenter(clock, fleeFrom) : null;
  }

  /**
   * A solar flare as an alarm pointing away from the sun: WARNING while its front is within
   * FLARE_WARNING of the own clone, counting down to when it arrives; CRITICAL in its plasma,
   * saying so when a rock shades the clone.
   */
  alarm(me: Ship) {
    if (!this.world.survival || !me.alive) return;
    const clock = this.world.field.clock;
    const clearance = flareClearance(me.flight.position, clock);
    if (clearance > FLARE_WARNING) return;
    away.copy(SUN_DIRECTION).negate();
    if (clearance < 0) {
      this.world.alarms.raise({ id: 'flare', level: 'critical', text: me.inShadow ? t('SOLAR FLARE · SHADED · AWAY FROM THE SUN') : t('SOLAR FLARE · AWAY FROM THE SUN'), direction: away });
      return;
    }
    // how fast the front comes on (units/s): nothing once it holds
    const closing = flareFront(clock) - flareFront(clock + 1);
    this.world.alarms.raise({ id: 'flare', level: 'warning', text: t('FLARE FRONT · {distance}', { distance: this.cues.distance(clearance) }), direction: away, seconds: closing > 0 ? clearance / closing : null });
  }
}
