import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COMPUTER } from '../music/lines';
import type { Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { recordingCabin, shipFor, type Call } from '../test/round';
import { FALSE_START_STALL, INTRO_COUNT, INTRO_SECONDS, openingCount, RoundOpening, START_AT, START_LATE, START_LIGHTS, START_SECONDS, START_WINDOW, startLights, type OpeningCues, type OpeningWorld } from './opening';
import { BOOST_PUSH } from './race';
import { RoundClock } from './roundclock';

/** A bot of the given reflexes flying a ship of its own. */
const botFor = (id: string, reflexes = 0): Bot => ({ ship: shipFor(id), skills: { reflexes } }) as unknown as Bot;

/** A round's opening over a world the test sets, its clock on game time, the cues it gave in order; the bots' dice thrown from `dice`. */
function opening(options: { online?: boolean; race?: boolean; dice?: number[] } = {}) {
  const me = shipFor('me', 'human', true);
  const world = {
    time: 0,
    school: null as object | null,
    course: options.race === false ? null : {},
    online: options.online ? {} : null,
    me: me as Ship | null,
    spectating: false as boolean,
    bots: [] as Bot[],
    sparring: null as Bot | null,
  } satisfies OpeningWorld;
  // the round's clock on game time, never decided
  const clock = new RoundClock(
    {
      get time() {
        return world.time;
      },
      online: world.online,
      survival: false,
      flags: null,
      fleet: null,
      field: { clock: 0 },
      course: null,
      standings: () => [],
    },
    () => world.time,
  );
  const calls: Call[] = [];
  const ahead = new Set<Ship>();
  const cues: OpeningCues = {
    intro: () => void calls.push(['intro']),
    hideIntro: () => void calls.push(['hideIntro']),
    count: (text, first, start) => void calls.push(['count', text, first, !!start]),
    lights: (on, of) => void calls.push(['lights', on, of]),
    perfectStart: (ship) => void calls.push(['perfect', ship.id]),
    stall: (ship) => void calls.push(['stall', ship.id]),
    shipAhead: (ship) => ahead.has(ship),
  };
  const cabin = recordingCabin();
  const dice = options.dice ?? [];
  const show = new RoundOpening(world, clock, cabin, cues, () => dice.shift() ?? 0.5);
  /** Steps the opening to `t` seconds into the round, the own drive lit or not; returns whether the clamps hold. */
  const at = (t: number, thrust = 0) => {
    world.time = t;
    return show.step({ thrust });
  };
  return { world, clock, show, calls, cabin, ahead, at, me };
}

/** The calls of one kind, in order. */
const of = (calls: Call[], kind: string) => calls.filter((call) => call[0] === kind);

describe('the opening\'s count and lights', () => {
  it('counts the intro, then 3, 2, 1, and 0 from START_AT', () => {
    expect(openingCount(0)).toBe(INTRO_COUNT);
    expect(openingCount(INTRO_SECONDS - 0.01)).toBe(INTRO_COUNT);
    expect(openingCount(INTRO_SECONDS)).toBe(3);
    expect(openingCount(INTRO_SECONDS + 1.5)).toBe(2);
    expect(openingCount(START_AT - 0.5)).toBe(1);
    expect(openingCount(START_AT)).toBe(0);
    expect(openingCount(START_AT + 60)).toBe(0);
  });

  it('lights the lights one by one over the countdown, all out at the start', () => {
    expect(startLights(INTRO_COUNT, 2)).toBe(0);
    expect(startLights(3, INTRO_SECONDS)).toBe(1);
    expect(startLights(1, START_AT - 0.01)).toBe(START_LIGHTS);
    expect(startLights(0, START_AT)).toBe(0);
    const lit = [];
    for (let light = 0; light < START_LIGHTS; light++) {
      const t = INTRO_SECONDS + (light * START_SECONDS) / START_LIGHTS + 1e-6;
      lit.push(startLights(openingCount(t), t));
    }
    expect(lit).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('a round\'s opening', () => {
  it('holds nothing in the flight school, and every ship online until the clock is known', () => {
    const school = opening();
    school.world.school = {};
    expect(school.at(1)).toBe(false);
    expect(school.show.countdown).toBe(0);
    const online = opening({ online: true });
    online.clock.start(false);
    expect(online.at(1)).toBe(true);
    expect(online.calls).toEqual([]);
  });

  it('runs the intro, the countdown with its lights and the start word, the clamps holding until then', () => {
    const { clock, show, calls, at } = opening({ race: false });
    clock.start(true);
    expect(at(0)).toBe(true);
    expect(show.introOpen).toBe(true);
    for (let t = 0.5; t < START_AT; t += 0.5) expect(at(t)).toBe(true);
    expect(at(START_AT)).toBe(false);
    expect(show.countdown).toBe(0);
    expect(of(calls, 'intro')).toEqual([['intro']]);
    expect(of(calls, 'hideIntro')).toEqual([['hideIntro']]);
    expect(of(calls, 'count')).toEqual([
      ['count', '3', true, false],
      ['count', '2', false, false],
      ['count', '1', false, false],
      ['count', 'FIGHT!', false, true],
    ]);
    expect(of(calls, 'lights').map((call) => call[1])).toEqual([1, 2, 3, 4, 5, 0]);
    expect(show.introOpen).toBe(false);
  });

  it('makes a perfect start of a drive lit within START_WINDOW before BURN!, and stalls one lit before', () => {
    const perfect = opening();
    perfect.clock.start(true);
    perfect.at(0);
    perfect.at(START_AT - START_WINDOW / 2, 1);
    perfect.at(START_AT, 1);
    expect(of(perfect.calls, 'count').at(-1)).toEqual(['count', 'BURN!', false, true]);
    expect(of(perfect.calls, 'perfect')).toEqual([['perfect', 'me']]);

    const early = opening();
    early.clock.start(true);
    early.at(0);
    early.at(START_AT - 1, 1);
    early.at(START_AT, 1);
    expect(of(early.calls, 'stall')).toEqual([['stall', 'me']]);
    expect(of(early.calls, 'perfect')).toEqual([]);
    expect(early.cabin.calls).toEqual([['say', COMPUTER.falseStart, 'urgent']]);
  });

  it('judges a drive held on from the round before by when this round first saw it', () => {
    const held = opening();
    held.clock.start(true);
    held.at(0, 1);
    held.show.reset();
    held.at(START_AT - START_WINDOW / 2, 1);
    held.at(START_AT, 1);
    expect(of(held.calls, 'perfect')).toEqual([['perfect', 'me']]);
  });

  it('shoves a perfect start along the nose, and stalls the drive of a false one for FALSE_START_STALL', () => {
    const good = opening();
    good.at(START_AT - 0.5);
    good.at(START_AT - START_WINDOW / 2, 1);
    expect(good.me.flight.velocity.length()).toBe(0);
    good.at(START_AT, 1);
    const nose = good.me.flight.forward(new THREE.Vector3());
    expect(good.me.flight.velocity.distanceTo(nose.multiplyScalar(BOOST_PUSH))).toBeLessThan(1e-6);
    expect(good.me.driveOffline(START_AT)).toBe(false);
    const early = opening();
    early.at(START_AT - 1, 1);
    early.at(START_AT, 1);
    expect(early.me.flight.velocity.length()).toBe(0);
    expect(early.me.driveOffline(START_AT + FALSE_START_STALL - 0.01)).toBe(true);
    expect(early.me.driveOffline(START_AT + FALSE_START_STALL)).toBe(false);
  });

  it('makes a perfect start of a drive lit within START_LATE after BURN!, and none after', () => {
    const late = opening();
    late.clock.start(true);
    late.at(0);
    late.at(START_AT - 0.5);
    late.at(START_AT);
    late.at(START_AT + START_LATE / 2, 1);
    late.at(START_AT + START_LATE, 1);
    expect(of(late.calls, 'perfect')).toEqual([['perfect', 'me']]);

    const later = opening();
    later.clock.start(true);
    later.at(0);
    later.at(START_AT - 0.5);
    later.at(START_AT);
    later.at(START_AT + START_LATE * 2, 1);
    expect(of(later.calls, 'perfect')).toEqual([]);
  });

  it('judges no start of a clone watching or dead', () => {
    const { world, clock, calls, at } = opening();
    world.spectating = true;
    clock.start(true);
    at(0);
    at(START_AT - 0.1, 1);
    at(START_AT, 1);
    expect(of(calls, 'perfect')).toEqual([]);
    expect(of(calls, 'stall')).toEqual([]);
  });

  it('gives a late arrival no start word', () => {
    const { clock, calls, at } = opening();
    clock.start(true);
    at(START_AT - 0.5);
    at(START_AT + 1.5);
    expect(of(calls, 'count')).toEqual([['count', '1', false, false]]);
    const arrived = opening();
    arrived.clock.start(true);
    arrived.at(START_AT + 0.2);
    expect(arrived.calls).toEqual([]);
  });

  it('skips the intro: a solo round\'s countdown comes at once, an online one\'s only its card goes', () => {
    const solo = opening();
    solo.clock.start(true);
    solo.show.skipIntro();
    expect(solo.calls).toEqual([]);
    solo.at(1);
    solo.show.skipIntro();
    expect(solo.show.introSkipped).toBe(true);
    expect(solo.show.introOpen).toBe(false);
    expect(solo.clock.seconds()).toBe(INTRO_SECONDS);
    expect(openingCount(solo.clock.seconds())).toBe(3);

    const online = opening({ online: true });
    online.clock.setEnd(300);
    online.at(1);
    const end = online.clock.endsAt;
    online.show.skipIntro();
    expect(online.show.introOpen).toBe(false);
    expect(online.clock.endsAt).toBe(end);
    expect(of(online.calls, 'hideIntro')).toEqual([['hideIntro']]);
  });

  it('starts over from nothing', () => {
    const { clock, show, at } = opening();
    clock.start(true);
    at(INTRO_SECONDS + 1);
    show.reset();
    expect(show.countdown).toBe(0);
    expect(show.introOpen).toBe(false);
  });

  it('lights every racing bot\'s drive by its own timing', () => {
    // reflexes 0: the dice 0 light it far too early, 0.5 on the start, 1 far too late
    const { world, clock, calls, ahead, at } = opening({ dice: [0, 0.5, 1] });
    const [early, perfect, late, blocked, remote, dead, sparring] = (world.bots = ['bot1', 'bot2', 'bot3', 'bot4', 'b:5', 'bot6', 'sparring'].map((id) => botFor(id)));
    remote.ship.owner = 'p:other';
    dead.ship.alive = false;
    world.sparring = sparring;
    ahead.add(blocked.ship);
    clock.start(true);
    at(0);
    at(START_AT);
    expect(of(calls, 'stall')).toEqual([['stall', early.ship.id]]);
    expect(of(calls, 'perfect')).toEqual([['perfect', perfect.ship.id]]);
    expect([late, blocked].some((bot) => calls.some((call) => call[1] === bot.ship.id))).toBe(false);
  });

  it('gives no bot a start in a round without a race', () => {
    const { world, clock, calls, at } = opening({ race: false, dice: [0.5] });
    world.bots = [botFor('bot1')];
    clock.start(true);
    at(0);
    at(START_AT);
    expect(of(calls, 'perfect')).toEqual([]);
  });
});
