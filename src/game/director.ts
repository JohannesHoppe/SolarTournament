import * as THREE from 'three';
import { LOCK_RANGE, type Ship } from '../ship/ship';

/**
 * The director of a watching Host's broadcast (see Director.direct) holds a pilot at least
 * DIRECTOR_HOLD seconds, cuts only to one clearly more in the thick of it (the followed one
 * counts DIRECTOR_STICK times), and takes over again DIRECTOR_PAUSE seconds after Tab.
 */
export const DIRECTOR_HOLD = 6;
export const DIRECTOR_STICK = 1.3;
export const DIRECTOR_PAUSE = 10;

/** The line from a pilot to another ship (see drama). */
const relative = new THREE.Vector3();

/** The round as the director reads it each time: the round replaces its ships, its own ship and its course. */
export interface DirectorWorld {
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  /** The game's clock (s). */
  readonly time: number;
  /** The race's course: its number of gates. */
  readonly course: { readonly count: number } | null;
}

/** What only the game does around the broadcast: whether the own Host watches, its cockpit and sponsor break, its clone printed. */
export interface DirectorCues {
  /** The own Host watches the others instead of flying (see SurvivalPlay.watching). */
  watching(): boolean;
  /** The own clone is set aside to watch: no cockpit of its own, a sponsor break in progress ended. */
  standDown(): void;
  /** The own clone is printed again to fly. */
  respawn(me: Ship): void;
}

/**
 * The broadcast a watching Host sees: whether the own clone watches instead of flying (the
 * tournament full, or the benchmark's round), the pilot it follows, picked by the director or
 * by hand with Tab, and the director's shot of it.
 */
export class Director {
  /** The tournament was full: the own Host watches a pilot (Tab switches, see watchNext) instead of flying. */
  spectating = false;
  /** The pilot the watching Host follows, when the director cut to it, and until when a pilot picked by hand holds. */
  private watchedShip: Ship | null = null;
  private cutAt = -Infinity;
  handPickedUntil = -Infinity;
  /** The director's shot of the pilot: the chase camera, or a wide shot from the side. */
  wideShot = false;

  constructor(
    private readonly world: DirectorWorld,
    private readonly cues: DirectorCues,
  ) {}

  /**
   * All places are taken by Hosts who came first: the own clone watches a pilot of the
   * tournament (Tab switches) until a place comes free, then it is printed and flies.
   */
  spectate(watching: boolean) {
    const me = this.world.me!;
    this.spectating = watching;
    if (watching) {
      me.alive = false;
      me.root.visible = false;
      me.respawnAt = Infinity;
      this.cues.standDown();
    } else {
      this.cues.respawn(me);
    }
  }

  /** The pilot followed is let go: `ship` left the tournament (or, without one, the round's ships are cleared). */
  forget(ship?: Ship) {
    if (!ship || this.watchedShip === ship) this.watchedShip = null;
  }

  /** The pilot a watching Host follows (see direct). */
  watched(): Ship | null {
    // a ship that left the tournament is no longer among the ships, though its clone was alive
    return this.watchedShip?.alive && this.world.ships.includes(this.watchedShip) ? this.watchedShip : null;
  }

  /** The ship the screen shows: the pilot a watching Host follows, else the own one. */
  subject(): Ship {
    return (this.cues.watching() ? this.watched() : null) ?? this.world.me!;
  }

  /** Tab while watching: the pilot after the one on screen, held for a while. */
  watchNext() {
    const pilots = this.world.ships.filter((ship) => ship !== this.world.me && ship.alive);
    if (!pilots.length) return;
    const current = this.watched();
    this.watchedShip = pilots[(current ? pilots.indexOf(current) + 1 : 0) % pilots.length];
    this.cutAt = this.world.time;
    this.handPickedUntil = this.world.time + DIRECTOR_PAUSE;
  }

  /**
   * The director of the broadcast a watching Host sees: it follows the pilot in the thick of
   * it (another ship close, one on its tail, its nose on an enemy, its hull battered) and cuts
   * to another only after a while, or at once when the followed one dies. Tab picks the next
   * pilot by hand; the director takes over again after a while without a key.
   */
  direct(now: number) {
    if (!this.cues.watching()) return;
    if (!this.world.ships.some((ship) => ship !== this.world.me && ship.alive)) {
      this.watchedShip = null;
      return;
    }
    // a pilot picked by hand holds a while, as long as its clone lives
    if (now < this.handPickedUntil && this.watched()) return;
    const current = this.watched();
    if (current && now - this.cutAt < DIRECTOR_HOLD) return;
    let best = current;
    let bestScore = current ? this.drama(current) * DIRECTOR_STICK : -Infinity;
    for (const ship of this.world.ships) {
      if (ship === this.world.me || !ship.alive) continue;
      const score = this.drama(ship);
      if (score > bestScore) {
        best = ship;
        bestScore = score;
      }
    }
    if (best !== current) {
      this.watchedShip = best;
      this.cutAt = now;
      // every other cut is a wide shot
      this.wideShot = !this.wideShot;
    }
  }

  /** How much a pilot is in the thick of it, for the director. */
  drama(ship: Ship): number {
    let nearest = Infinity;
    let threat = 0;
    for (const other of this.world.ships) {
      if (other === ship || !other.alive || (this.spectating && other === this.world.me)) continue;
      const line = relative.subVectors(other.flight.position, ship.flight.position);
      const distance = line.length();
      nearest = Math.min(nearest, distance);
      // its nose on another ship, or another's nose on it from behind
      if (distance < LOCK_RANGE && ship.flight.noseAngleTo(line) < 0.2) threat += 1;
      if (distance < LOCK_RANGE && other.flight.noseAngleTo(line.negate()) < 0.2) threat += ship.tailToward(line) ? 2 : 1;
    }
    const course = this.world.course;
    return 20000 / (nearest + 2000) + threat + (1 - ship.hull / 100) + (course ? ship.gates / course.count : 0);
  }
}
