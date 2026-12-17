import { describe, expect, it } from 'vitest';
import { ROUND_SECONDS } from '../music/songs';
import type { Ship } from '../ship/ship';
import { shipFor } from '../test/round';
import { CLONES } from './survival';
import { START_AT } from './opening';
import { DECIDE_GRACE, DECIDED_SECONDS, MAX_STEP, ROUND_END_SLACK, ROUND_SNAP, RoundClock, steps, wallClock } from './roundclock';

describe('a frame split into steps', () => {
  it('runs a frame as steps of at most MAX_STEP, at least one, a whole number of MAX_STEP never one more', () => {
    expect(steps(0)).toBe(1);
    expect(steps(MAX_STEP / 2)).toBe(1);
    expect(steps(MAX_STEP)).toBe(1);
    expect(steps(2 * MAX_STEP)).toBe(2);
    expect(steps(0.05)).toBe(2);
    expect(steps(0.05 * 8)).toBe(12);
    for (const dt of [0.001, 0.017, 0.033, 0.05, 0.4]) expect(dt / steps(dt)).toBeLessThanOrEqual(MAX_STEP + 1e-12);
  });
});

/** A round's world as the clock reads it, every part of it set by the test, and a wall clock the test moves. */
function round(online = false) {
  const world = {
    time: 0,
    online: online ? {} : null,
    survival: false as boolean,
    flags: null as { won: boolean } | null,
    fleet: null as { sunk(clock: number): boolean } | null,
    field: { clock: 0 },
    course: null as object | null,
    ships: [] as Ship[],
    standings(): readonly Ship[] {
      return world.ships;
    },
  };
  const wall = { now: 1000 };
  const clock = new RoundClock(world, () => wall.now);
  /** Game time and real time both run on by `seconds`. */
  const run = (seconds: number) => {
    world.time += seconds;
    wall.now += seconds;
  };
  return { world, wall, clock, run };
}

describe('the round clock', () => {
  it('runs on real time', () => {
    const before = wallClock();
    expect(new RoundClock(round().world).now()).toBeGreaterThanOrEqual(before);
  });

  it('starts a solo round at once and an online one with the lead', () => {
    const solo = round();
    solo.run(7);
    solo.clock.start(true);
    expect(solo.clock.endsAt).toBe(7 + ROUND_SECONDS);
    expect(solo.clock.endsAtWall).toBe(1007 + ROUND_SECONDS);
    solo.run(12);
    expect(solo.clock.seconds()).toBe(12);
    expect(solo.clock.raceSeconds()).toBe(12 - START_AT);
    expect(solo.clock.elapsed()).toBe(12);
    expect(solo.clock.over).toBe(false);
    solo.run(ROUND_SECONDS);
    expect(solo.clock.over).toBe(true);

    const online = round(true);
    online.clock.start(false);
    expect(online.clock.endsAt).toBe(Infinity);
    expect(online.clock.endsAtWall).toBe(Infinity);
    expect(online.clock.seconds()).toBe(0);
  });

  it('keeps a solo round on real time while the frames run slow, and on game time in a time-lapse', () => {
    const { world, wall, clock } = round();
    clock.start(true);
    // a slow frame: 0.05 s of game time took 0.2 s of real time
    world.time += 0.05;
    wall.now += 0.2;
    clock.lapsed(0.05, 0.2, 1);
    clock.tick();
    expect(clock.endsAt).toBeCloseTo(0.05 + ROUND_SECONDS - 0.2, 9);
    // a time-lapse: 0.4 s of game time in 0.1 s
    world.time += 0.4;
    wall.now += 0.1;
    clock.lapsed(0.4, 0.1, 4);
    clock.tick();
    // the round ends at the same game time: the time-lapse plays it as it is played
    expect(clock.endsAt).toBeCloseTo(0.45 + ROUND_SECONDS - 0.6, 9);
    expect(clock.now()).toBeCloseTo(1000.6, 9);
  });

  it('runs an online round on real time only, and leaves a round not known alone', () => {
    const { world, wall, clock } = round(true);
    clock.lapsed(0.4, 0.1, 4);
    expect(clock.now()).toBe(wall.now);
    clock.start(false);
    world.time = 3;
    clock.tick();
    clock.resume();
    expect(clock.endsAt).toBe(Infinity);
  });

  it('moves a solo round on by a pause', () => {
    const { wall, clock, run } = round();
    clock.start(true);
    wall.now += 30;
    clock.resume();
    expect(clock.endsAt).toBe(ROUND_SECONDS);
    expect(clock.endsAtWall).toBe(1030 + ROUND_SECONDS);
    run(5);
    clock.tick();
    expect(clock.seconds()).toBe(5);
  });

  it('snaps to the lead beyond ROUND_SNAP and drifts towards it otherwise', () => {
    const { clock, run } = round(true);
    clock.follow(200);
    expect(clock.endsAtWall).toBe(1200);
    run(1);
    // half of ROUND_SNAP off: a twentieth of the way
    clock.follow(199 + ROUND_SNAP / 2);
    expect(clock.endsAtWall).toBeCloseTo(1200 + (ROUND_SNAP / 2) * 0.05, 9);
    // beyond it: at once
    clock.follow(150);
    expect(clock.endsAtWall).toBe(1151);
    expect(clock.endsAt).toBe(151);
  });

  it('keeps an online round\'s start once known, unless the lead\'s clock moves it by no more than a jitter', () => {
    const { clock, run } = round(true);
    clock.follow(ROUND_SECONDS - 10);
    expect(clock.seconds()).toBe(10);
    run(2);
    // the lead brings the end forward: the start stays where it was
    clock.follow(30);
    expect(clock.seconds()).toBe(12);
    // a jitter's worth moves it
    clock.follow(30 - ROUND_SNAP / 2);
    expect(clock.seconds()).toBe(12);
    // a new round's start comes with its first clock
    clock.restart();
    clock.follow(ROUND_SECONDS - 1);
    expect(clock.seconds()).toBe(1);
  });

  it('is too early for the next round until the end is ROUND_END_SLACK away', () => {
    const { clock, run } = round(true);
    clock.follow(100);
    expect(clock.early).toBe(true);
    run(100 - ROUND_END_SLACK);
    expect(clock.early).toBe(false);
  });

  it('ends a decided round DECIDED_SECONDS later, alone and as the lead', () => {
    const solo = round();
    solo.clock.start(true);
    solo.world.flags = { won: false };
    solo.clock.cutDecided();
    expect(solo.clock.endsAt).toBe(ROUND_SECONDS);
    solo.run(40);
    solo.world.flags.won = true;
    solo.clock.cutDecided();
    expect(solo.clock.endsAt).toBe(40 + DECIDED_SECONDS);
    // it keeps its start, and is not cut again
    expect(solo.clock.seconds()).toBe(40);
    solo.run(1);
    solo.clock.cutDecided();
    expect(solo.clock.endsAt).toBe(40 + DECIDED_SECONDS);

    const lead = round(true);
    lead.clock.arrive();
    lead.clock.setEnd(ROUND_SECONDS);
    lead.run(20);
    expect(lead.clock.lead()).toBe(ROUND_SECONDS - 20);
    lead.world.fleet = { sunk: (clock) => clock > 10 };
    expect(lead.clock.lead()).toBe(ROUND_SECONDS - 20);
    lead.world.field.clock = 11;
    expect(lead.clock.lead()).toBe(DECIDED_SECONDS);
    expect(lead.clock.endsAt).toBe(20 + DECIDED_SECONDS);
    expect(lead.clock.seconds()).toBe(20);
  });

  it('decides nothing online in the first DECIDE_GRACE seconds after arriving', () => {
    const { world, clock, run } = round(true);
    world.flags = { won: true };
    clock.arrive();
    expect(clock.decided()).toBe(false);
    run(DECIDE_GRACE);
    expect(clock.decided()).toBe(true);
  });

  it('decides Last Clone Standing once one ship has a clone left', () => {
    const { world, clock } = round();
    world.survival = true;
    world.ships = [shipFor('me', 'human', true), shipFor('bot1'), shipFor('bot2')];
    expect(clock.decided()).toBe(false);
    world.ships[1].deaths = CLONES;
    expect(clock.decided()).toBe(false);
    world.ships[2].deaths = CLONES;
    expect(clock.decided()).toBe(true);
    world.ships = [world.ships[0]];
    expect(clock.decided()).toBe(false);
  });

  it('decides a race once every Host racing has finished, or with only bots racing once all have', () => {
    const { world, clock } = round();
    expect(clock.decided()).toBe(false);
    world.course = {};
    const [me, other, bot] = (world.ships = [shipFor('me', 'human', true), shipFor('p:other'), shipFor('bot1')]);
    expect(clock.decided()).toBe(false);
    me.finish = 100;
    expect(clock.decided()).toBe(false);
    // a Host without a clone and none coming races no more
    other.alive = false;
    other.respawnAt = Infinity;
    expect(clock.decided()).toBe(true);
    // every Host watching: the bots decide it
    world.ships = [bot];
    expect(clock.decided()).toBe(false);
    bot.finish = 120;
    expect(clock.decided()).toBe(true);
    world.ships = [];
    expect(clock.decided()).toBe(false);
  });
});
