import { describe, expect, it } from 'vitest';
import type { Ship } from '../ship/ship';
import { shipFor } from '../test/round';
import { Director, DIRECTOR_HOLD, DIRECTOR_PAUSE, DIRECTOR_STICK, type DirectorCues, type DirectorWorld } from './director';

/** The director over a round the test sets: the own clone and three pilots far apart, the own Host watching; the cues it gave in order. */
function broadcast() {
  const me = shipFor('me', 'human', true);
  const pilots = ['a', 'b', 'c'].map((id) => shipFor(id));
  pilots.forEach((ship, i) => ship.flight.position.set((i + 1) * 1e6, 0, 0));
  const world = {
    me: me as Ship | null,
    ships: [me, ...pilots] as Ship[],
    time: 0,
    course: null as { count: number } | null,
  } satisfies DirectorWorld;
  const calls: string[] = [];
  const state = { watching: true };
  const cues: DirectorCues = {
    watching: () => state.watching,
    standDown: () => void calls.push('standDown'),
    respawn: (ship) => void calls.push(`respawn ${ship.id}`),
  };
  const director = new Director(world, cues);
  return { world, director, calls, state, me, pilots };
}

/** Batters `ship`'s hull until the director counts it `value` in the thick of it (the hull's share is linear). */
function dramaOf(director: Director, ship: Ship, value: number) {
  ship.hull = 100;
  ship.hull = 100 * (1 - (value - director.drama(ship)));
  expect(director.drama(ship)).toBeCloseTo(value, 9);
}

describe('the own clone watching', () => {
  it('set aside while the tournament is full, printed again once a place is free', () => {
    const { director, calls, me } = broadcast();
    director.spectate(true);
    expect(director.spectating).toBe(true);
    expect([me.alive, me.root.visible, me.respawnAt]).toEqual([false, false, Infinity]);
    expect(calls).toEqual(['standDown']);
    director.spectate(false);
    expect(director.spectating).toBe(false);
    expect(calls).toEqual(['standDown', 'respawn me']);
  });

  it('the screen shows the own ship unless a pilot is followed while watching', () => {
    const { director, state, me, pilots } = broadcast();
    expect(director.subject()).toBe(me);
    director.direct(0);
    expect(director.subject()).toBe(pilots[0]);
    state.watching = false;
    expect(director.subject()).toBe(me);
  });
});

describe('the director', () => {
  it('cuts to the pilot most in the thick of it, never to the own clone', () => {
    const { director, pilots, me } = broadcast();
    pilots[2].hull = 0;
    me.flight.position.copy(pilots[2].flight.position);
    director.direct(0);
    expect(director.watched()).toBe(pilots[2]);
  });

  it('cuts nothing while the own Host flies, and follows no one when no pilot lives', () => {
    const { director, state, pilots } = broadcast();
    state.watching = false;
    director.direct(0);
    expect(director.watched()).toBeNull();
    state.watching = true;
    director.direct(0);
    expect(director.watched()).toBe(pilots[0]);
    for (const ship of pilots) ship.alive = false;
    director.direct(DIRECTOR_HOLD);
    for (const ship of pilots) ship.alive = true;
    expect(director.watched()).toBeNull();
  });

  it('holds a pilot DIRECTOR_HOLD seconds, then cuts only to one more than DIRECTOR_STICK times as much in it', () => {
    const { director, pilots } = broadcast();
    director.direct(0);
    expect(director.watched()).toBe(pilots[0]);
    expect(director.wideShot).toBe(true);
    const held = director.drama(pilots[0]);
    // another pilot far more in it, but within the hold
    dramaOf(director, pilots[1], held * DIRECTOR_STICK * 2);
    director.direct(DIRECTOR_HOLD - 0.1);
    expect(director.watched()).toBe(pilots[0]);
    // past the hold, a pilot just under the followed one's stick is not enough
    dramaOf(director, pilots[1], held * DIRECTOR_STICK - 0.01);
    director.direct(DIRECTOR_HOLD);
    expect(director.watched()).toBe(pilots[0]);
    // one past it gets the cut, the other shot
    dramaOf(director, pilots[1], held * DIRECTOR_STICK + 0.01);
    director.direct(DIRECTOR_HOLD);
    expect(director.watched()).toBe(pilots[1]);
    expect(director.wideShot).toBe(false);
  });

  it('cuts away at once when the followed pilot dies or leaves', () => {
    const { director, world, pilots } = broadcast();
    director.direct(0);
    pilots[0].alive = false;
    expect(director.watched()).toBeNull();
    director.direct(1);
    expect(director.watched()).toBe(pilots[1]);
    world.ships = world.ships.filter((ship) => ship !== pilots[1]);
    expect(director.watched()).toBeNull();
    director.forget(pilots[2]);
    director.direct(2);
    expect(director.watched()).toBe(pilots[2]);
    director.forget(pilots[0]);
    expect(director.watched()).toBe(pilots[2]);
    director.forget(pilots[2]);
    expect(director.watched()).toBeNull();
    director.direct(3);
    director.forget();
    expect(director.watched()).toBeNull();
  });

  it('Tab picks the next pilot, held DIRECTOR_PAUSE seconds before the director takes over again', () => {
    const { director, world, pilots } = broadcast();
    director.watchNext();
    expect(director.watched()).toBe(pilots[0]);
    director.watchNext();
    director.watchNext();
    expect(director.watched()).toBe(pilots[2]);
    director.watchNext();
    expect(director.watched()).toBe(pilots[0]);
    world.time = 5;
    director.watchNext();
    expect(director.handPickedUntil).toBe(5 + DIRECTOR_PAUSE);
    // pilot 0 far more in it: the pick holds until the pause is over
    pilots[0].hull = -1000;
    director.direct(5 + DIRECTOR_PAUSE - 0.1);
    expect(director.watched()).toBe(pilots[1]);
    director.direct(5 + DIRECTOR_PAUSE);
    expect(director.watched()).toBe(pilots[0]);
    for (const ship of pilots) ship.alive = false;
    director.watchNext();
    expect(director.watched()).toBeNull();
  });
});

describe('how much a pilot is in the thick of it', () => {
  it('grows with another ship close, a nose on it, one on its tail, a battered hull and a race’s gates', () => {
    const { director, world, pilots, me } = broadcast();
    const [a, b] = pilots;
    me.flight.position.set(-5e6, 0, 0);
    a.flight.position.set(0, 0, 0);
    const alone = director.drama(a);
    // b 100 m ahead of a's nose (-z), its own nose turned aside: a's nose on it counts once
    b.flight.position.set(0, 0, -2000);
    b.flight.orientation.set(0, Math.SQRT1_2, 0, Math.SQRT1_2);
    const near = director.drama(a);
    expect(near).toBeGreaterThan(alone);
    // b behind a, its nose on a's tail: twice
    b.flight.position.set(0, 0, 2000);
    b.flight.orientation.identity();
    expect(director.drama(a)).toBeCloseTo(near - 1 + 2, 5);
    a.hull = 50;
    a.gates = 3;
    world.course = { count: 6 };
    expect(director.drama(a)).toBeCloseTo(near + 1 + 0.5 + 0.5, 5);
    // the own clone counts while it flies, never while it watches
    me.flight.position.set(0, 0, 0);
    me.flight.orientation.set(0, 1, 0, 0);
    const withMe = director.drama(b);
    director.spectating = true;
    expect(director.drama(b)).toBeLessThan(withMe);
  });
});
