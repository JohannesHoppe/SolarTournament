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
import { TEAM_TINTS } from './flags';
import { GATES, LAPS, ROUND_MODES, type RoomMode, type RoundMode } from './race';
import { ROUND_END_SLACK, RoundClock } from './roundclock';
import { CLONES } from './survival';
import type { Listing } from '../net/lobby';
import { TOURNAMENT_SIZE } from '../net/session';
import {
  announcing,
  CUT_RESULTS_SECONDS,
  fillListing,
  listingRow,
  lobbyWanted,
  MODE_NAMES,
  PING_CRITICAL_MS,
  PING_WARN_MS,
  pingReading,
  RESULTS_SECONDS,
  roomLine,
  roomNote,
  standingsCaption,
  standingsCells,
  standingsHeads,
  Tournament,
  type StandingsRound,
  type TournamentWorld,
} from './tournament';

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
    const { tour, calls, world, me, bot, other } = tournament();
    tour.reset(false);
    tour.roundId = 1;
    tour.roundCut = true;
    const silent = shipFor('silent');
    silent.owner = 'silent';
    silent.absentAt = 1;
    world.ships = [...world.ships, silent];
    for (const ship of [me, bot, other, silent]) {
      ship.score = ship.kills = ship.deaths = ship.gates = ship.ways = 3;
      ship.finish = ship.skipLap = 2;
    }
    tour.rejoin();
    tour.sync(state(2));
    expect(named(calls).slice(0, 2)).toEqual(['clearRound', 'freshRound']);
    for (const ship of [me, bot]) expect([ship.score, ship.kills, ship.deaths, ship.gates, ship.ways, ship.finish, ship.skipLap]).toEqual([0, 0, 0, 0, 0, -1, -1]);
    // another browser's ship keeps what its owner says of it
    expect([other.score, other.finish]).toEqual([3, 2]);
    // but for one that fell silent: nobody tells of its new round
    expect([silent.score, silent.finish]).toEqual([0, -1]);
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

  it('takes a snapshot of the running round’s arena alone, any while the round is not known', () => {
    const { tour } = tournament();
    tour.reset(true);
    expect(tour.fieldOfRound('anywhere')).toBe(true);
    tour.sync(state(0));
    expect(tour.fieldOfRound(tour.arena().layout.key)).toBe(true);
    expect(tour.fieldOfRound('anywhere')).toBe(false);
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

  it('takes the arena chosen only for a round whose mode offers it, every mode in turn: no race in the Corona', () => {
    for (let before = 0; before < ROUND_MODES.length; before++) {
      const { tour, later } = tournament('mixed', true);
      tour.reset(true);
      tour.lead();
      for (let k = 0; k < before; k++) {
        later(ROUND_SECONDS + RESULTS_SECONDS);
        tour.lead();
      }
      tour.choose({ arena: 'corona', mode: 'mixed' });
      later(CUT_RESULTS_SECONDS);
      const round = tour.lead();
      expect(round.id).toBe(before + 1);
      expect(round.a, tour.mode()).toBe(tour.mode() === 'race' ? undefined : 'corona');
    }
  });

  it('forgets the game master’s choice once another browser leads', () => {
    const { tour, room, later } = tournament('deathmatch', true);
    tour.reset(true);
    tour.lead();
    tour.choose({ arena: 'belt', mode: 'race' });
    tour.sync(state(0));
    later(ROUND_SECONDS + RESULTS_SECONDS);
    expect(tour.lead().m).toBe('deathmatch');
    expect(room.mode).toBe('deathmatch');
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

describe('a tournament on the list and the HUD', () => {
  const listing = (hosts: number, bots: boolean, left: number): Listing => ({ code: 'ROOM42', name: 'Room', hosts, bots, mode: 'flag', left });

  it('names every mode of a room', () => {
    for (const mode of [...ROUND_MODES, 'mixed'] as RoomMode[]) expect(MODE_NAMES[mode]).toBeTruthy();
    expect(new Set(Object.values(MODE_NAMES)).size).toBe(ROUND_MODES.length + 1);
  });

  it('says what a kind of tournament means: who finds it, whether bots fly, what its rounds are', () => {
    const note = roomNote(true, true, 'race');
    expect(note).toContain('Listed here for every Host');
    expect(note).toContain(`Bots fill the ${TOURNAMENT_SIZE} places`);
    expect(note).toContain(`${LAPS} laps through ${GATES} gates`);
    expect(note).toMatch(/The link works for good/);
    expect(roomNote(false, false, 'survival')).toMatch(/^Not listed: .* No bots: only Hosts fly\. Every round Last Clone Standing: 3 clones each/);
    const rounds = (['deathmatch', 'flag', 'fleet', 'mixed'] as RoomMode[]).map((mode) => roomNote(true, true, mode));
    expect(new Set(rounds).size).toBe(4);
  });

  it('lists a tournament with its mode, Hosts, bots and time left, and watches once every place is a Host’s', () => {
    expect(listingRow(listing(2, true, 125.9))).toEqual({ meta: `Capture the Flag · 2 of ${TOURNAMENT_SIZE} Hosts · bots · 2:05 left`, join: 'Join' });
    expect(listingRow(listing(TOURNAMENT_SIZE, false, -3))).toEqual({ meta: `Capture the Flag · ${TOURNAMENT_SIZE} of ${TOURNAMENT_SIZE} Hosts · 0:00 left`, join: 'Watch' });
  });

  it('opens the lobby while the list is shown or this browser leads a public tournament, and announces it as it stands', () => {
    const room: Room = { code: 'ROOM42', name: 'Room', public: true, bots: true, mode: 'race' };
    expect(announcing({ isLead: true }, room)).toBe(true);
    expect(announcing({ isLead: false }, room)).toBe(false);
    expect(announcing({ isLead: true }, { public: false })).toBe(false);
    expect(announcing(null, room)).toBe(false);
    expect([lobbyWanted(true, false), lobbyWanted(false, true), lobbyWanted(false, false)]).toEqual([true, true, false]);
    const kept = listing(0, false, 0);
    expect(fillListing(kept, room, 3, 250, 100)).toBe(kept);
    expect(kept).toEqual({ code: 'ROOM42', name: 'Room', hosts: 3, bots: true, mode: 'race', left: 150 });
    // a round not known yet: a whole round left
    expect(fillListing(kept, room, 3, Infinity, 100).left).toBe(ROUND_SECONDS);
  });

  it('names the tournament on the HUD: its Hosts, a relay that is off, the game master', () => {
    expect(roomLine({ name: 'Room' }, 1, null, false)).toBe('Room · 1 Host');
    expect(roomLine(null, 3, null, false)).toBe('Online · 3 Hosts');
    expect(roomLine({ name: 'Room' }, 2, 'no TURN', true)).toBe('Room · 2 Hosts · Relay off: no TURN · You are the game master (and DJ)');
  });

  it('reads a Host’s ping, orange from PING_WARN_MS and red from PING_CRITICAL_MS, none for this browser’s own ships', () => {
    const pings: Record<string, number | null> = { a: 40.4, b: PING_WARN_MS, c: PING_CRITICAL_MS, d: null };
    const online = { selfId: 'self', session: { pingTo: (peer: string) => pings[peer] } };
    expect(pingReading(online, { id: 'p:a' })).toEqual({ text: '40 ms', level: '' });
    expect(pingReading(online, { id: 'p:b' })?.level).toBe('warn');
    expect(pingReading(online, { id: 'p:c' })?.level).toBe('critical');
    expect(pingReading(online, { id: 'p:d' })).toBeNull();
    expect(pingReading(online, { id: 'p:self' })).toBeNull();
  });
});

describe('the standings', () => {
  const round = (roundMode: RoundMode, more: Partial<StandingsRound> = {}): StandingsRound => ({ roundMode, flags: null, fleet: null, clock: 0, course: null, online: false, ...more });
  const racer = (finish: number, gates: number, team = -1, deaths = 0) => ({ finish, gates, team, deaths });

  it('shows the mode’s own column, and the ping in a tournament', () => {
    expect(standingsHeads(round('deathmatch'))).toEqual(['#', 'Host', 'Kills', 'Deaths', 'Score']);
    expect(standingsHeads(round('race', { online: true }))).toEqual(['#', 'Host', 'Race', 'Kills', 'Deaths', 'Score', 'Ping']);
    expect(standingsHeads(round('survival'))).toContain('Clones');
    expect(standingsHeads(round('flag', { flags: { captures: [0, 0], leading: -1 } }))).toContain('Side');
  });

  it('says above the pilots how the sides stand, and who won against the battleship', () => {
    expect(standingsCaption(round('deathmatch'))).toBeNull();
    expect(standingsCaption(round('flag', { flags: { captures: [2, 1], leading: 0 } }))).toBe('Orange 2 : 1 Blue · Orange leads');
    expect(standingsCaption(round('flag', { flags: { captures: [1, 1], leading: -1 } }))).toBe('Orange 1 : 1 Blue');
    const fleet = (down: boolean, comes: number) => ({ down, lost: down, strayed: false, present: (clock: number) => clock >= comes && !down });
    expect(standingsCaption(round('fleet', { fleet: fleet(true, 0) }))).toBe('Battleship down · the Hosts win');
    expect(standingsCaption(round('fleet', { fleet: fleet(false, 0), clock: 10 }))).toBe('The battleship got away · the President wins');
    // out of the arena without drives, or without them when the time runs out: it has lost
    expect(standingsCaption(round('fleet', { fleet: { ...fleet(true, 0), strayed: true } }))).toBe('Battleship adrift · the Hosts win');
    expect(standingsCaption(round('fleet', { fleet: { ...fleet(false, 0), lost: true }, clock: 10 }))).toBe('Battleship adrift · the Hosts win');
    expect(standingsCaption(round('fleet', { fleet: fleet(false, 20), clock: 10 }))).toBe('The battleship is coming');
  });

  it('gives each ship its finish, gate or lap, its clones left and its side', () => {
    const race = round('race');
    expect(standingsCells(racer(83.26, 0), race).race).toBe('83.3 s');
    expect(standingsCells(racer(-1, GATES + 2), race).race).toBe(`Lap 2/${LAPS}`);
    expect(standingsCells(racer(-1, 5), round('race', { course: { track: true, count: 12 } })).race).toBe('Gate 5/12');
    expect(standingsCells(racer(-1, 5), round('deathmatch'))).toEqual({ race: null, clones: null, side: null });
    expect(standingsCells(racer(-1, 0, -1, 1), round('survival')).clones).toBe(`${CLONES - 1} left`);
    expect(standingsCells(racer(-1, 0, -1, CLONES), round('survival')).clones).toBe('Out');
    const flag = round('flag', { flags: { captures: [0, 0], leading: -1 } });
    expect(standingsCells(racer(-1, 0, 1), flag).side).toEqual({ text: 'Blue', color: TEAM_TINTS[1] });
    expect(standingsCells(racer(-1, 0, -1), flag).side).toEqual({ text: '–', color: '' });
  });
});
