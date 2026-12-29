import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COMPUTER } from '../music/lines';
import type { Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { recordingCabin, shipFor, type Call } from '../test/round';
import { CAPTURE_POINTS, GRAB_POINTS, RETURN_POINTS, type FlagEvent, type Flags } from './flags';
import { fanfare, FLAG_GUARDS, FLAG_HOME_SPEED, FLAG_POINTS, FLAG_RAID_SPEED, FLAG_SWING, flagScore, FlagPlay, type FlagCues, type FlagWorld } from './flagplay';
import { HOOK_RANGE } from './hook';

/** A core of the fake flags: at home, in tow or adrift. */
interface FakeCore {
  home: boolean;
  carrier: string | null;
  position: THREE.Vector3;
}

/** Flags that do what a test sets: the sides by id, the cores, the events to take, and what the round asked of them. */
function fakeFlags() {
  const asked: Call[] = [];
  const fake = {
    asked,
    sides: new Map<string, number>(),
    events: [] as FlagEvent[],
    marks: [] as { position: THREE.Vector3 }[],
    bases: [new THREE.Vector3(-20000, 0, 0), new THREE.Vector3(20000, 0, 0)],
    cores: [0, 1].map((side) => ({ home: true, carrier: null, position: new THREE.Vector3(side ? 20000 : -20000, 0, 0) })) as FakeCore[],
    captures: [2, 1],
    teamOf: (id: string) => fake.sides.get(id) ?? -1,
    lead: (ships: readonly Ship[], now: number) => void asked.push(['lead', ships.length, now]),
    update: (dt: number, ships: readonly Ship[], now: number) => void asked.push(['update', dt, ships.length, now]),
    takeEvents: () => fake.events.splice(0),
    homeRun: (side: number, _ship: Ship, out: THREE.Vector3) => out.copy(fake.bases[side]),
    hookable: () => fake.marks,
  };
  return fake;
}

type Fake = ReturnType<typeof fakeFlags>;
const real = (fake: Fake) => fake as unknown as Flags;

/** A bot flying `ship`, as Capture the Flag sets it. */
const botOf = (ship: Ship) => ({ ship, waypoint: null, raceSpeed: 0, prey: null, lure: null }) as unknown as Bot;

/** Capture the Flag over a round the test sets, the cues it gave in order. */
function flagPlay() {
  const me = shipFor('me', 'human', true);
  const rival = shipFor('rival');
  const points = new Map<Bot, THREE.Vector3>();
  const world = {
    time: 7,
    me: me as Ship | null,
    ships: [me, rival] as Ship[],
    bots: [] as Bot[],
    roundOver: false as boolean,
    online: null as { isLead: boolean } | null,
    standings: (): readonly Ship[] => world.ships,
    botPoint: (bot: Bot) => points.get(bot) ?? points.set(bot, new THREE.Vector3()).get(bot)!,
  } satisfies FlagWorld;
  const calls: Call[] = [];
  const cues: FlagCues = {
    dropCables: (ship) => void calls.push(['dropCables', ship.id]),
    respawn: (ship) => void calls.push(['respawn', ship.id]),
    popup: (point, text) => void calls.push(['popup', point.toArray(), text]),
    snapped: () => void calls.push(['snapped']),
    captured: (ship) => void calls.push(['captured', ship.id]),
    cheer: () => void calls.push(['cheer']),
    moment: () => void calls.push(['moment']),
    plate: (step, text, goal, label) => void calls.push(['plate', step, text, goal?.toArray() ?? null, label]),
  };
  const cabin = recordingCabin();
  const play = new FlagPlay(world, cabin, cues);
  return { world, play, calls, cabin, me, rival, flags: fakeFlags() };
}

/** The calls of one kind, in order. */
const of = (calls: readonly Call[], kind: string) => calls.filter((call) => call[0] === kind);

const event = (kind: FlagEvent['kind'], ship: string | null, team: number): FlagEvent => ({ seq: 1, kind, ship, team });

describe('the score and the fanfare', () => {
  it('names both sides with their captures', () => {
    expect(flagScore({ captures: [2, 1] })).toBe('Orange 2 : 1 Blue');
  });

  it('two rising beeps', () => {
    const cabin = recordingCabin();
    fanfare(cabin);
    expect(cabin.calls).toEqual([
      ['beep', 1320, 0.1, 0.18, undefined],
      ['beep', 1760, 0.2, 0.18, 0.12],
    ]);
  });
});

describe('the round', () => {
  it('the lead browser or a solo round applies the rules until the round is over; every browser moves the cores', () => {
    const { world, play, flags } = flagPlay();
    play.play(real(flags), 0.05, 3);
    expect(flags.asked).toEqual([
      ['lead', 2, 3],
      ['update', 0.05, 2, 3],
    ]);
    world.online = { isLead: false };
    play.play(real(flags), 0.05, 4);
    world.online = { isLead: true };
    world.roundOver = true;
    play.play(real(flags), 0.05, 5);
    expect(of(flags.asked, 'lead')).toHaveLength(1);
    expect(of(flags.asked, 'update')).toHaveLength(3);
  });

  it('a ship given its first side lets go of its cables and, run here, is printed at its base; a change of side or a dead clone prints nothing', () => {
    const { world, play, calls, me, rival, flags } = flagPlay();
    rival.owner = 'peer';
    flags.sides.set('me', 0).set('rival', 1);
    play.play(real(flags), 0.05, 1);
    expect(me.team).toBe(0);
    expect(rival.team).toBe(1);
    expect(calls).toEqual([['dropCables', 'me'], ['respawn', 'me'], ['dropCables', 'rival']]);
    flags.sides.set('me', 1);
    play.play(real(flags), 0.05, 2);
    expect(me.team).toBe(1);
    const late = shipFor('late');
    late.alive = false;
    world.ships = [me, rival, late];
    flags.sides.set('late', 0);
    play.play(real(flags), 0.05, 3);
    expect(late.team).toBe(0);
    expect(calls).toHaveLength(3);
    // the sides not known for a moment (a snapshot of the lead's field): everyone keeps its own and flies on
    flags.sides.clear();
    play.play(real(flags), 0.05, 4);
    flags.sides.set('me', 1).set('rival', 1);
    play.play(real(flags), 0.05, 5);
    expect([me.team, rival.team]).toEqual([1, 1]);
    expect(calls).toHaveLength(3);
  });
});

describe('the events', () => {
  /** The round with the own ship on side 0 and the rival on side 1, `events` to take. */
  function sides(...events: FlagEvent[]) {
    const round = flagPlay();
    round.me.team = 0;
    round.rival.team = 1;
    round.flags.sides.set('me', 0).set('rival', 1);
    round.flags.events.push(...events);
    round.play.play(real(round.flags), 0.05, 1);
    return round;
  }

  it('FLAG_POINTS for what a ship run here did to a core; the own pilot sees them pop up', () => {
    expect(FLAG_POINTS).toEqual({ grab: GRAB_POINTS, return: RETURN_POINTS, capture: CAPTURE_POINTS, drop: 0 });
    const { calls, me, rival } = sides(event('grab', 'me', 1), event('return', 'me', 0), event('drop', 'rival', 1));
    expect(me.score).toBe(GRAB_POINTS + RETURN_POINTS);
    expect(rival.score).toBe(0);
    expect(of(calls, 'popup').map((call) => call[2])).toEqual([`+${GRAB_POINTS}`, `+${RETURN_POINTS}`]);
  });

  it('a ship another browser runs scores there, not here', () => {
    const round = flagPlay();
    round.rival.owner = 'peer';
    round.flags.sides.set('rival', 0);
    round.flags.events.push(event('grab', 'rival', 0));
    round.play.play(real(round.flags), 0.05, 1);
    expect(round.rival.score).toBe(0);
  });

  it('a core taken: the own pilot told to bring it home, or told who took it, Nicole warning when it was the own side\'s', () => {
    expect(sides(event('grab', 'me', 1)).cabin.calls).toEqual([
      ['flash', 7, 'You have their core · bring it home', 3],
      ['say', COMPUTER.coreGrabbed, 'urgent'],
    ]);
    expect(sides(event('grab', 'rival', 0)).cabin.calls).toEqual([
      ['flash', 7, 'rival took your core', 3],
      ['say', COMPUTER.coreTaken, 'urgent'],
    ]);
    expect(sides(event('grab', 'rival', 1)).cabin.calls).toEqual([['flash', 7, 'rival took the Blue core', 3]]);
  });

  it('a core dropped: the own carrier hears its cable snap, everyone else sees it adrift', () => {
    expect(sides(event('drop', 'me', 1)).calls).toEqual([['snapped']]);
    const dead = flagPlay();
    dead.me.team = 0;
    dead.flags.sides.set('me', 0);
    dead.me.alive = false;
    dead.flags.events.push(event('drop', 'me', 1));
    dead.play.play(real(dead.flags), 0.05, 1);
    expect(dead.cabin.calls).toEqual([['flash', 7, 'Blue core adrift', 2]]);
    expect(sides(event('drop', 'rival', 0)).cabin.calls).toEqual([['flash', 7, 'Your core adrift', 2]]);
  });

  it('a core back home, by someone or by itself', () => {
    expect(sides(event('return', 'rival', 1)).cabin.calls).toEqual([['flash', 7, 'Blue core back home · rival', 2]]);
    expect(sides(event('return', null, 0)).cabin.calls).toEqual([['flash', 7, 'Your core back home', 2]]);
    expect(sides(event('return', 'gone', 0)).cabin.calls).toEqual([['flash', 7, 'Your core back home', 2]]);
  });

  it('a capture: the score flashed, the announcer, Nicole cheering or grumbling, the own pilot\'s moment and the fanfare', () => {
    const ours = sides(event('capture', 'me', 1));
    expect(ours.calls).toEqual([['popup', ours.me.flight.position.toArray(), `+${CAPTURE_POINTS}`], ['captured', 'me'], ['cheer'], ['moment']]);
    expect(ours.cabin.calls.slice(0, 1)).toEqual([['flash', 7, 'Orange captures · Orange 2 : 1 Blue', 4]]);
    expect(of(ours.cabin.calls, 'beep')).toHaveLength(2);
    const theirs = sides(event('capture', null, 0));
    expect(theirs.calls).toEqual([]);
    expect(theirs.cabin.calls.slice(0, 2)).toEqual([
      ['flash', 7, 'Blue captures · Orange 2 : 1 Blue', 4],
      ['say', COMPUTER.theyCaptured, 'urgent'],
    ]);
  });
});

describe('what a bot does', () => {
  /** Four bots of side 0 and one of side 1, in this order; the cores at home. */
  function team() {
    const round = flagPlay();
    const ships = ['a', 'b', 'c', 'd', 'x'].map((id) => shipFor(id));
    ships.forEach((ship, i) => (ship.team = i < 4 ? 0 : 1));
    const bots = ships.map(botOf);
    round.world.bots = bots;
    round.world.ships = [round.me, ...ships];
    return { ...round, ships, bots };
  }

  it('one in FLAG_GUARDS of a side guards its base, the others raid', () => {
    const { play, flags, bots, ships } = team();
    for (const bot of bots) {
      bot.ship.flight.position.set(0, 0, 50000);
      play.role(bot, real(flags));
    }
    expect(FLAG_GUARDS).toBe(3);
    // a: rank 0, guard; b, c: raiders; d: rank 3, guard; x: rank 0 of its side, guard
    expect(bots.map((bot) => bot.waypoint !== null)).toEqual([false, true, true, false, false]);
    expect(bots[0].lure).toBe(flags.bases[0]);
    expect(bots[4].lure).toBe(flags.bases[1]);
    expect(bots[1].waypoint).toBe(flags.cores[1].position);
    expect(ships[0].team).toBe(0);
  });

  it('the guards hunt a thief of their core and wait at the base; a core adrift is fetched', () => {
    const { play, flags, bots, ships } = team();
    flags.cores[0].home = false;
    flags.cores[0].carrier = 'x';
    play.role(bots[0], real(flags));
    expect(bots[0].prey).toBe(ships[4]);
    play.role(bots[1], real(flags));
    expect(bots[1].prey).toBeNull();
    flags.cores[0].carrier = null;
    play.role(bots[1], real(flags));
    expect(bots[1].waypoint).toBe(flags.cores[0].position);
  });

  it('with their core in tow the others escort the carrier', () => {
    const { play, flags, bots } = team();
    flags.cores[1].home = false;
    flags.cores[1].carrier = 'x';
    play.role(bots[1], real(flags));
    expect(bots[1].waypoint).toBeNull();
    expect(bots[1].lure).toBe(flags.cores[1].position);
  });

  it('a raider swings out beyond the core and FLAG_SWING to one side before it dives through, then flies straight at it', () => {
    const { play, bots } = team();
    const core = new THREE.Vector3(20000, 0, 0);
    bots[1].ship.flight.position.set(0, 0, 0);
    const swing = play.raidPoint(bots[1], core);
    expect(swing).not.toBe(core);
    expect(swing.x).toBeCloseTo(20000 + FLAG_SWING, 6);
    expect(Math.abs(swing.z)).toBeCloseTo(FLAG_SWING, 6);
    bots[1].ship.flight.position.set(20000 + FLAG_SWING, 0, 0);
    expect(play.raidPoint(bots[1], core)).toBe(core);
  });

  it('a carrier flies home, easing off to the raid speed while its flight is far off the way home', () => {
    const { play, flags, bots } = team();
    const carrier = bots[1];
    flags.cores[1].home = false;
    flags.cores[1].carrier = carrier.ship.id;
    carrier.ship.flight.position.set(0, 0, 0);
    carrier.ship.flight.velocity.set(-100, 0, 0);
    play.role(carrier, real(flags));
    expect(carrier.waypoint!.toArray()).toEqual(flags.bases[0].toArray());
    expect(carrier.raceSpeed).toBe(FLAG_HOME_SPEED);
    carrier.ship.flight.velocity.set(0, 0, 100);
    play.role(carrier, real(flags));
    expect(carrier.raceSpeed).toBe(FLAG_RAID_SPEED);
  });

  it('a bot without a side does nothing', () => {
    const { play, flags, bots } = team();
    bots[0].ship.team = -1;
    play.role(bots[0], real(flags));
    expect(bots[0].waypoint).toBeNull();
    expect(bots[0].lure).toBeNull();
  });
});

describe('the plate', () => {
  it('waiting for a side: nothing to fly for', () => {
    const { play, calls, me, flags } = flagPlay();
    me.team = -1;
    expect(play.show(real(flags), me)).toBeNull();
    expect(calls).toEqual([['plate', 'Capture the Flag · Orange 2 : 1 Blue', 'Waiting for a side…', null, undefined]]);
  });

  it('their core to take, home with it, or the own core to get back first', () => {
    const { play, calls, me, flags } = flagPlay();
    me.team = 0;
    me.flight.position.set(0, 0, 0);
    expect(play.show(real(flags), me)).toBe(flags.cores[1].position);
    expect(calls.at(-1)).toEqual(['plate', 'Capture the Flag · Orange 2 : 1 Blue', 'You fly for Orange · your core at home · theirs at home', [20000, 0, 0], 'Their core']);
    flags.cores[1].home = false;
    flags.cores[1].carrier = 'me';
    expect(play.show(real(flags), me)).toBe(flags.bases[0]);
    expect(calls.at(-1)![4]).toBe('Home');
    flags.cores[0].home = false;
    flags.cores[0].carrier = 'rival';
    play.show(real(flags), me);
    expect(calls.at(-1)!.slice(2)).toEqual(['You fly for Orange · your core with rival · theirs in your tow', [-20000, 0, 0], 'Home · get your core back first']);
    flags.cores[1].carrier = 'gone';
    expect(play.show(real(flags), me)).toBe(flags.cores[0].position);
    expect(calls.at(-1)!.slice(2)).toEqual(['You fly for Orange · your core with rival · theirs with someone', [-20000, 0, 0], 'Thief']);
    flags.cores[0].carrier = null;
    play.show(real(flags), me);
    expect(calls.at(-1)!.slice(2)).toEqual(['You fly for Orange · your core adrift · theirs with someone', [-20000, 0, 0], 'Your core']);
  });

  it('a core the hook may bite from here is marked in hook range', () => {
    const { play, calls, me, flags } = flagPlay();
    me.team = 0;
    flags.marks.push({ position: flags.cores[1].position });
    me.flight.position.set(20000 - HOOK_RANGE + 10, 0, 0);
    play.show(real(flags), me);
    expect(calls.at(-1)![4]).toBe('Their core · in hook range');
    flags.cores[0].home = false;
    flags.marks.push({ position: flags.cores[0].position });
    me.flight.position.set(-20000 + HOOK_RANGE - 10, 0, 0);
    play.show(real(flags), me);
    expect(calls.at(-1)![4]).toBe('Your core · in hook range');
    me.flight.position.set(0, 0, 5000);
    play.show(real(flags), me);
    expect(calls.at(-1)![4]).toBe('Your core');
  });
});
