import { describe, expect, it } from 'vitest';
import { DJ_IDLE, djNewRound, djStep, djToWire, type DjState } from '../music/dj';
import { ROUND_SECONDS } from '../music/songs';
import type { RoundState } from '../net/session';
import type { Room } from '../net/room';
import { shipFor } from '../test/round';
import { arenaById, arenaOfRound, ARENAS, FIGHT_WORLDS, type ArenaProfile } from '../world/arenas';
import type { FieldState } from '../world/asteroids';
import type { FlagsState } from './flags';
import type { FleetEvent, FleetState } from './fleet';
import { ROUND_MODES, type RoomMode } from './race';
import { ROUND_END_SLACK, RoundClock } from './roundclock';
import { CUT_RESULTS_SECONDS, RESULTS_SECONDS, Tournament, type TournamentWorld } from './tournament';

type World = { -readonly [K in keyof TournamentWorld]: TournamentWorld[K] };

const SNAPSHOT = { field: 'snapshot' } as unknown as FieldState;
const FLAGS = { flags: 'state' } as unknown as FlagsState;
const FLEET = { fleet: 'state' } as unknown as FleetState;
const EVENTS = [{ event: 'sunk' }] as unknown as FleetEvent[];

/** A round of a tournament in room `code`: the own clone and a bot, another Host's ship, a drone; every cue and every call the lead's state makes is kept in `calls`. */
function tournament(mode: RoomMode = 'deathmatch', lead = false) {
  const calls: unknown[][] = [];
  const me = shipFor('me', 'human', true);
  const bot = shipFor('bot0');
  const other = shipFor('p:other');
  other.owner = 'other';
  const drone = shipFor('drone');
  const room: Room = { code: 'ROOM42', name: 'Room', public: true, bots: true, mode };
  let wall = 1000;
  const world: World = {
    time: 50,
    online: { isLead: lead, session: { room: room.code } },
    room,
    school: null,
    trialOf: null,
    field: { layout: null, snapshot: () => SNAPSHOT, clock: 12.3456 },
    flags: { follow: (state, now) => void calls.push(['flags.follow', state, now]), toState: () => FLAGS },
    fleet: { follow: (state) => (calls.push(['fleet.follow', state]), EVENTS), toState: () => FLEET },
    roundMode: 'deathmatch',
    dj: { ...DJ_IDLE },
    ships: [me, bot, other, drone],
    me,
    drone,
    spectating: false,
  };
  const clock = new RoundClock({ get time() { return world.time; }, get online() { return world.online; }, survival: false, flags: null, fleet: null, field: { clock: 0 }, course: null, standings: () => [] }, () => wall);
  const tour = new Tournament(world, clock, { followClock: (lead) => void calls.push(['followClock', lead]) }, {
    clearRound: () => void calls.push(['clearRound']),
    freshRound: () => void calls.push(['freshRound']),
    enter: (arena, mode, state, keep) => {
      calls.push(['enter', arena.id, mode, state, keep]);
      world.roundMode = mode;
      world.field = { ...world.field, layout: arena.layout };
    },
    announceArena: () => void calls.push(['announceArena']),
    briefRound: () => void calls.push(['briefRound']),
    respawn: (ship) => void calls.push(['respawn', ship.id]),
    endSponsorBreak: () => void calls.push(['endSponsorBreak']),
    fleetEvents: (events) => void calls.push(['fleetEvents', events]),
    dj: (dj) => {
      calls.push(['dj', dj]);
      world.dj = dj;
    },
  });
  // an online round's end is unknown until the lead's clock tells it
  clock.start(false);
  const later = (seconds: number) => {
    wall += seconds;
    world.time += seconds;
  };
  return { world, clock, tour, calls, me, bot, other, drone, room, later, now: () => wall };
}

/** The names of the calls made, in order. */
const named = (calls: unknown[][]) => calls.map((call) => call[0]);
const state = (id: number, more: Partial<RoundState> = {}): RoundState => ({ id, left: 200, field: 7, ...more });

describe('the rounds of a tournament', () => {
  it('rotates a room of deathmatches through its arenas, every other one a world fought over', () => {
    const { tour } = tournament('deathmatch');
    for (let round = 0; round < 6; round++) {
      expect(tour.rotation(round)).toBe(arenaOfRound('ROOM42', round, 'deathmatch', round));
      expect((round % 2 === 1 ? FIGHT_WORLDS : ARENAS).includes(tour.rotation(round))).toBe(true);
    }
  });

  it('plays every mode in turn in a mixed room, a deathmatch counted among the deathmatches', () => {
    const { tour } = tournament('mixed');
    for (let round = 0; round < 2 * ROUND_MODES.length; round++) {
      tour.roundId = round;
      expect(tour.mode()).toBe(ROUND_MODES[round % ROUND_MODES.length]);
      expect(tour.rotation(round)).toBe(arenaOfRound('ROOM42', round, ROUND_MODES[round % ROUND_MODES.length], Math.floor(round / ROUND_MODES.length)));
    }
  });

  it('takes the arena the game master picked for its round alone', () => {
    const { tour } = tournament();
    tour.pickedArena = { round: 0, arena: 'corona' };
    expect(tour.arena()).toBe(arenaById('corona'));
    tour.roundId = 1;
    expect(tour.arena()).toBe(tour.rotation(1));
    // a round not known yet is played as the first
    tour.roundId = -1;
    expect(tour.arena()).toBe(arenaById('corona'));
    expect(tour.mode()).toBe('deathmatch');
  });

  it('makes the Host the game master alone and online on the lead browser, never in the flight school or a trial', () => {
    const { world, tour } = tournament('race', true);
    expect(tour.gameMaster).toBe(true);
    world.online = { isLead: false, session: { room: 'ROOM42' } };
    expect(tour.gameMaster).toBe(false);
    world.online = null;
    expect(tour.gameMaster).toBe(true);
    world.school = {};
    expect(tour.gameMaster).toBe(false);
    world.school = null;
    world.trialOf = {};
    expect(tour.gameMaster).toBe(false);
  });

  it('starts online in a round not known yet, alone in round 0, with nothing chosen or cut', () => {
    const { tour } = tournament();
    tour.pickedArena = { round: 0, arena: 'belt' };
    tour.roundCut = true;
    tour.reset(true);
    expect([tour.roundId, tour.pickedArena, tour.roundCut]).toEqual([-1, null, false]);
    tour.reset(false);
    expect(tour.roundId).toBe(0);
  });

  it('plays the radio on the round a browser started over in until it hears the round again', () => {
    const { tour } = tournament();
    tour.roundId = 3;
    tour.rejoin();
    expect([tour.roundId, tour.rejoinedFrom, tour.programmeRound]).toEqual([-1, 3, 3]);
    // starting over again before hearing the round keeps the round it was in
    tour.rejoin();
    expect(tour.rejoinedFrom).toBe(3);
    tour.rejoinedFrom = null;
    expect(tour.programmeRound).toBe(0);
  });
});

describe('following the lead browser', () => {
  it('brings a newcomer into the round the lead names, its own ships printed again there', () => {
    const { tour, calls, world } = tournament();
    tour.reset(true);
    const dj: DjState = djStep(DJ_IDLE, 1, 4);
    tour.sync(state(2, { m: 'deathmatch', f: FLAGS, b: FLEET, d: djToWire(dj) }));
    const arena = tour.rotation(2);
    expect(tour.roundId).toBe(2);
    expect(calls).toEqual([
      ['freshRound'],
      ['enter', arena.id, 'deathmatch', undefined, undefined],
      ['announceArena'],
      // the own clone ends its sponsor break; another Host's ship and the drone are not this browser's to print
      ['endSponsorBreak'],
      ['respawn', 'me'],
      ['respawn', 'bot0'],
      ['briefRound'],
      ['dj', dj],
      ['followClock', 7],
      ['flags.follow', FLAGS, world.time],
      ['fleet.follow', FLEET],
      ['fleetEvents', EVENTS],
    ]);
  });

  it('prints no clone for a watching Host', () => {
    const { tour, calls, world } = tournament();
    world.spectating = true;
    tour.reset(true);
    tour.sync(state(0));
    expect(calls.filter((call) => call[0] === 'respawn' || call[0] === 'endSponsorBreak')).toEqual([['respawn', 'bot0']]);
  });

  it("takes the room's modes, the picked arena and the cut from the lead", () => {
    const { tour, room } = tournament('deathmatch');
    tour.reset(true);
    tour.sync(state(4, { m: 'race', a: 'belt', c: 1 }));
    expect(room.mode).toBe('race');
    expect(tour.pickedArena).toEqual({ round: 4, arena: 'belt' });
    // the cut is read for the round this browser is in, which it was not yet
    expect(tour.roundCut).toBe(false);
    tour.sync(state(4, { c: 1 }));
    expect(tour.roundCut).toBe(true);
    tour.sync(state(4));
    expect(tour.roundCut).toBe(false);
  });

  it('keeps the field a browser started over in when the lead goes on in the same round', () => {
    const { tour, calls, world } = tournament();
    tour.reset(false);
    tour.roundId = 1;
    world.field.layout = tour.rotation(1).layout;
    tour.rejoin();
    tour.sync(state(1));
    expect(named(calls)).toEqual(['briefRound', 'dj', 'followClock']);
    expect(tour.rejoinedFrom).toBe(null);
  });

  it('changes only the course where the lead plays another mode on the same field', () => {
    const { tour, calls, world } = tournament('race');
    tour.reset(true);
    world.field.layout = tour.rotation(0).layout;
    world.roundMode = 'deathmatch';
    tour.sync(state(0));
    expect(calls.slice(0, 2)).toEqual([['freshRound'], ['enter', tour.rotation(0).id, 'race', SNAPSHOT, true]]);
    expect(named(calls)).not.toContain('announceArena');
  });

  it('leaves the round a browser started over in behind when the lead is in another', () => {
    const { tour, calls, me, bot, other } = tournament();
    tour.reset(false);
    tour.roundId = 1;
    tour.roundCut = true;
    for (const ship of [me, bot, other]) {
      ship.score = ship.kills = ship.deaths = ship.gates = ship.ways = 3;
      ship.finish = ship.skipLap = 2;
    }
    tour.rejoin();
    tour.sync(state(2));
    expect(named(calls).slice(0, 2)).toEqual(['clearRound', 'freshRound']);
    for (const ship of [me, bot]) expect([ship.score, ship.kills, ship.deaths, ship.gates, ship.ways, ship.finish, ship.skipLap]).toEqual([0, 0, 0, 0, 0, -1, -1]);
    // another browser's ship keeps what its owner says of it
    expect([other.score, other.finish]).toEqual([3, 2]);
    expect(tour.roundCut).toBe(false);
  });

  it('starts the next round once the running one is over, earlier only when the game master chose it', () => {
    const { tour, calls, clock, later } = tournament();
    tour.reset(true);
    tour.sync(state(0, { left: ROUND_SECONDS }));
    calls.length = 0;
    // a lead that counts on long before this browser's round ends has nothing to say
    tour.sync(state(1));
    expect([tour.roundId, calls]).toEqual([0, []]);
    tour.sync(state(1, { a: 'belt' }));
    expect(tour.roundId).toBe(1);
    expect(named(calls).slice(0, 5)).toEqual(['clearRound', 'freshRound', 'enter', 'endSponsorBreak', 'respawn']);
    expect(calls[2]).toEqual(['enter', 'belt', 'deathmatch', undefined, undefined]);
    // near its end on this browser's clock the next round is taken
    later(ROUND_SECONDS - ROUND_END_SLACK + 1);
    expect(clock.early).toBe(false);
    calls.length = 0;
    tour.sync(state(2));
    expect(tour.roundId).toBe(2);
    expect(named(calls)).toContain('clearRound');
    // a round older than this browser's is the word of a lead that fell behind
    calls.length = 0;
    tour.sync(state(1));
    expect([tour.roundId, calls]).toEqual([2, []]);
  });

  it("follows the lead's clock", () => {
    const { tour, clock, now } = tournament();
    tour.reset(true);
    tour.sync(state(0, { left: 100 }));
    expect(clock.endsAtWall - now()).toBeCloseTo(100, 6);
  });
});

describe('the lead browser', () => {
  it("starts the room's first round on its own clock and sends what every browser follows", () => {
    const { tour, calls, world } = tournament('deathmatch', true);
    tour.reset(true);
    const round = tour.lead();
    expect(tour.roundId).toBe(0);
    expect(named(calls)).toEqual(['enter', 'announceArena', 'endSponsorBreak', 'respawn', 'respawn', 'briefRound']);
    expect(round).toEqual({ id: 0, left: ROUND_SECONDS, field: 12.346, m: 'deathmatch', f: FLAGS, b: FLEET });
    world.flags = world.fleet = world.room = null;
    world.dj = djStep(DJ_IDLE, 1, 2);
    expect(tour.lead()).toEqual({ id: 0, left: ROUND_SECONDS, field: 12.346, d: djToWire(world.dj) });
  });

  it('goes on in the round it started over in without hearing another lead', () => {
    const { tour, calls } = tournament('deathmatch', true);
    tour.reset(false);
    tour.roundId = 3;
    tour.rejoin();
    tour.lead();
    expect([tour.roundId, tour.rejoinedFrom]).toEqual([3, null]);
    expect(named(calls)).not.toContain('freshRound');
  });

  it('counts the round on once the scoreboard has shown, the DJ going on from its start', () => {
    const { tour, calls, world, later } = tournament('mixed', true);
    tour.reset(true);
    tour.lead();
    world.dj = djStep(DJ_IDLE, 1, 30);
    later(ROUND_SECONDS + RESULTS_SECONDS - 0.5);
    expect(tour.lead().id).toBe(0);
    later(0.5);
    calls.length = 0;
    const round = tour.lead();
    expect(round.id).toBe(1);
    expect(round.left).toBe(ROUND_SECONDS);
    expect(calls[0]).toEqual(['dj', djNewRound(djStep(DJ_IDLE, 1, 30))]);
    expect(calls).toContainEqual(['enter', tour.rotation(1).id, ROUND_MODES[1], undefined, undefined]);
  });

  it('cuts the round short for the round the game master chose, which the room plays on from then', () => {
    const { tour, room, clock, now, later } = tournament('deathmatch', true);
    tour.reset(true);
    tour.lead();
    tour.choose({ arena: 'belt', mode: 'race' });
    expect(tour.roundCut).toBe(true);
    // its scoreboard shows CUT_RESULTS_SECONDS, then the next round starts
    expect(clock.endsAtWall - now()).toBeCloseTo(CUT_RESULTS_SECONDS - RESULTS_SECONDS, 6);
    expect(tour.lead().c).toBe(1);
    later(CUT_RESULTS_SECONDS);
    const round = tour.lead();
    expect(round).toMatchObject({ id: 1, m: 'race', a: 'belt' });
    expect(round.c).toBeUndefined();
    expect([room.mode, tour.mode(), tour.arena()]).toEqual(['race', 'race', arenaById('belt') as ArenaProfile]);
    // the round after goes back to the room's order
    later(ROUND_SECONDS + RESULTS_SECONDS);
    expect(tour.lead()).not.toHaveProperty('a');
  });

  it('leaves the choice to the lead: a browser no longer the lead cuts nothing', () => {
    const { tour, world, clock } = tournament('deathmatch', false);
    tour.reset(true);
    tour.sync(state(0));
    const end = clock.endsAtWall;
    tour.choose({ arena: 'belt', mode: 'race' });
    expect([tour.roundCut, clock.endsAtWall]).toEqual([false, end]);
    world.online = null;
    tour.choose({ arena: 'belt', mode: 'race' });
    expect(tour.roundCut).toBe(false);
  });
});
