import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ABSENT_SECONDS, isLeadHost, Online, pingPeerOf, type OnlineGame } from './online';
import type { Session } from './session';
import type { Ship } from '../ship/ship';
import type { Torpedo } from '../game/torpedoes';
import { packItems } from '../game/items';

describe('the peer a ship\'s ping is measured to', () => {
  it('is null for a ship this very browser runs: its own clone, and its own bots while it leads', () => {
    expect(pingPeerOf('p:me', 'me')).toBeNull();
    expect(pingPeerOf('b:me:0', 'me')).toBeNull();
  });

  it('is the peer that runs a remote Host\'s ship', () => {
    expect(pingPeerOf('p:other', 'me')).toBe('other');
  });

  it('is the lead browser for a bot, since only the lead runs bots: a bot\'s id embeds its peer', () => {
    expect(pingPeerOf('b:lead:3', 'me')).toBe('lead');
    // this browser leads itself and sees another peer's bot: still that peer, not this one
    expect(pingPeerOf('b:other:0', 'me')).toBe('other');
  });
});

describe('the lead mark', () => {
  it('marks a Host\'s own ship when this browser leads', () => {
    expect(isLeadHost('p:lead', 'lead')).toBe(true);
  });

  it('never marks a Host that does not lead', () => {
    expect(isLeadHost('p:other', 'lead')).toBe(false);
  });

  it('never marks a bot, even the lead\'s own', () => {
    expect(isLeadHost('b:lead:0', 'lead')).toBe(false);
  });
});

/** A ship as the online layer reads it: id, owner and whether its clone lives, where it flies. */
function remoteShip(id: string, owner: string) {
  return { id, owner, alive: true, flight: { position: new THREE.Vector3() } } as unknown as Ship;
}

/** The online layer of a browser in round 1 with the ships given, the game's answers stubbed, and the messages of its peers to hand to it. */
function online(ships: Ship[], game: Partial<OnlineGame> = {}) {
  const session = { justJoined: false } as unknown as Session;
  const calls = { fleetHits: 0 };
  const stub = {
    roundId: 1,
    allShips: () => ships,
    remoteFleetHit: () => calls.fleetHits++,
    fleetNovaHit: () => 0,
    recentTorpedo: () => null,
    remoteTorpedoGone: () => {},
    showBeam: () => {},
    ...game,
  } as unknown as OnlineGame;
  new Online(session, stub, true);
  return { session, calls };
}

describe('a hit on the battleship from another browser', () => {
  it('counts only while the battleship is in the arena here, and only on a part it has', () => {
    const shooter = remoteShip('p:other', 'other');
    // before it arrives (or once it went down) the game knows no part, nor a part beyond its nine
    const { session, calls } = online([shooter], { fleetZoneAt: () => null });
    session.onFire('p:other', [0, 0, 0], [0, 0, 80000]);
    session.onFleetHit(0, 1, 'p:other', 1, false);
    session.onFleetHit(3, 1, 'p:other', 188, true);
    session.onFleetHit(20, 1, 'p:other', 1, false);
    expect(calls.fleetHits).toBe(0);
    const there = online([shooter], { fleetZoneAt: (zone) => (zone < 9 ? new THREE.Vector3(0, 0, 80000) : null) });
    there.session.onFire('p:other', [0, 0, 0], [0, 0, 80000]);
    there.session.onFleetHit(0, 1, 'p:other', 1, false);
    there.session.onFleetHit(20, 1, 'p:other', 1, false);
    expect(there.calls.fleetHits).toBe(1);
  });

  it("counts a torpedo's blast only for a torpedo that flew here and went off near where it flies here, once", () => {
    const shooter = remoteShip('p:other', 'other');
    const part = new THREE.Vector3(0, 0, 80000);
    const torpedo = { id: 'p:other.1', shooter, position: part.clone(), holder: null, flinger: null } as unknown as Torpedo;
    const made = online([shooter], { fleetZoneAt: () => part, recentTorpedo: (id) => (id === torpedo.id ? torpedo : null) });
    // a torpedo never launched says it went off at the part: nothing
    made.session.onTorpedoGone('p:other.9', [0, 0, 80000], null, null);
    made.session.onFleetHit(0, 1, 'p:other', 10, false);
    expect(made.calls.fleetHits).toBe(0);
    // the real one, said far from where it flies here, then where it is: once on each part
    made.session.onTorpedoGone('p:other.1', [0, 0, -80000], null, null);
    made.session.onFleetHit(0, 1, 'p:other', 10, false);
    expect(made.calls.fleetHits).toBe(0);
    made.session.onTorpedoGone('p:other.1', [0, 0, 80000], null, null);
    made.session.onFleetHit(0, 1, 'p:other', 10, false);
    made.session.onFleetHit(1, 1, 'p:other', 10, false);
    expect(made.calls.fleetHits).toBe(2);
  });
});

describe("another browser's clone that died", () => {
  it('drops what its owner says it held, whatever its last state told, a nova core only where it was seen to take one', () => {
    const victim = Object.assign(remoteShip('p:other', 'other'), { deaths: 0, twin: false, plating: 2, nova: false });
    const held: number[] = [];
    const { session } = online([victim], { remoteDestroyed: (_ship, _killer, _deaths, _p, _u, _nova, _blast, items) => void held.push(items) });
    session.onDestroyed('p:other', null, 1, null, null, false, false, packItems(true, 1, true));
    expect(held).toEqual([packItems(true, 1, false)]);
  });

  it('is told with what its clone held as it died, though the death has cleared it from the ship by then', () => {
    // the game clears what the clone held before it tells the room (Game's death), so the message takes what it was handed
    const victim = Object.assign(remoteShip('p:me', null as unknown as string), { owner: null, deaths: 1, twin: false, plating: 0, nova: false, flight: { position: new THREE.Vector3(), velocity: new THREE.Vector3() } });
    const sent: number[] = [];
    const { session } = online([victim]);
    (session as unknown as { sendDestroyed: (...a: unknown[]) => void }).sendDestroyed = (...a) => void sent.push(a[7] as number);
    const made = new Online(session, { roundId: 1, allShips: () => [victim] } as unknown as OnlineGame, true);
    made.sendDestroyed(victim, null, false, false, packItems(true, 2, true));
    expect(sent).toEqual([packItems(true, 2, true)]);
  });
});

describe('the round state of another browser', () => {
  it("is taken only from the lead: no other Host's browser sets the round or puts a song on air as DJ", () => {
    const rounds: unknown[] = [];
    const { session } = online([], { syncRound: (round) => void rounds.push(round), setBotCount: () => {} });
    Object.assign(session, { leadId: 'lead', selfId: 'me', isLead: false });
    const round = { id: 1, left: 100, field: 5, d: { o: 3, t: 'Orbit Terror', f: 10 } };
    session.onStates([], round, 'other', null);
    expect(rounds).toEqual([]);
    session.onStates([], round, 'lead', null);
    expect(rounds).toEqual([round]);
  });
});

describe('the vote that casts a cheater out', () => {
  /** This browser ('me') among the peers given, all seated; the silent ones sent nothing of late. What it casts out and announces. */
  function room(peers: string[], silent: Set<string>) {
    const castOut: string[] = [];
    const announced: string[] = [];
    const { session } = online([remoteShip('p:vic', 'vic'), remoteShip('p:c', 'c')], { announceCheater: (name) => void announced.push(name) });
    Object.assign(session, {
      selfId: 'me',
      peers,
      seated: () => true,
      isSilent: (peer: string) => silent.has(peer),
      castOut: (peer: string) => void castOut.push(peer),
    });
    return { session, castOut, announced };
  }

  it('gives seated peers that went silent no say: two of them never cast out a live Host among live Hosts', () => {
    const { session, castOut, announced } = room(['vic', 'h1', 'h2', 's1', 's2'], new Set(['s1', 's2']));
    session.onCheat('p:vic', 's1');
    session.onCheat('p:vic', 's2');
    expect(castOut).toEqual([]);
    expect(announced).toEqual([]);
  });

  it('never adds up peers that accuse while they send and fall silent in turn', () => {
    const silent = new Set<string>();
    const { session, castOut } = room(['vic', 'h1', 'h2', 'h3', 'x1', 'x2', 'x3'], silent);
    for (const sybil of ['x1', 'x2', 'x3']) {
      session.onCheat('p:vic', sybil);
      silent.add(sybil);
    }
    expect(castOut).toEqual([]);
  });

  it('reports a ship of another browser that does the impossible again and again, once a round, and casts it out with the others', () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    try {
      const { session, castOut } = room(['c', 'h1', 'h2'], new Set());
      const sent: unknown[][] = [];
      Object.assign(session, { sendCheat: (...args: unknown[]) => void sent.push(args) });
      // three beams from far off where the ship flies, a second apart: the third names it
      for (let i = 0; i < 4; i++) {
        now = i * 1500;
        session.onFire('p:c', [0, 0, 1e6], [0, 0, 1e6 + 100]);
      }
      expect(sent).toEqual([['p:c', 'aim']]);
      session.onCheat('p:c', 'h1');
      expect(castOut).toEqual(['c']);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('casts a real cheater out on the word of a majority of the live Hosts', () => {
    const { session, castOut, announced } = room(['c', 'h1', 'h2', 'h3', 's1'], new Set(['s1']));
    session.onCheat('p:c', 'h1');
    session.onCheat('p:c', 'h2');
    expect(castOut).toEqual([]);
    session.onCheat('p:c', 'h3');
    expect(castOut).toEqual(['c']);
    expect(announced).toEqual(['c']);
  });
});

/** A ship as the online layer reads and drives it, at a place (units), run by `owner` (null: this browser). */
function fullShip(id: string, owner: string | null, at: [number, number, number] = [0, 0, 0], more: Record<string, unknown> = {}) {
  return {
    id,
    owner,
    name: id,
    alive: true,
    deaths: 0,
    decoys: 0,
    twin: false,
    plating: 0,
    nova: false,
    root: { visible: true },
    flight: { position: new THREE.Vector3(...at), velocity: new THREE.Vector3(1.4, 0, 0) },
    allyOf: () => false,
    toState: (_now: number, full: boolean) => ({ id, full }),
    applyState: vi.fn(),
    ...more,
  } as unknown as Ship & { applyState: ReturnType<typeof vi.fn> };
}

/**
 * The online layer of this browser ('me') with the ships given: every call it makes to the game
 * and to the session is recorded by name (`calls`), the game's and the session's answers as
 * given, sensible ones otherwise.
 */
function wired(ships: Ship[], game: Record<string, unknown> = {}, session: Record<string, unknown> = {}, bots = true) {
  const calls: Record<string, unknown[][]> = {};
  const record =
    (name: string) =>
    (...args: unknown[]) =>
      void (calls[name] ??= []).push(args);
  const answers: Record<string, unknown> = {
    time: 0,
    roundId: 1,
    fieldOfRound: (field: unknown) => field !== 'old field',
    finishGates: 10,
    field: { clock: 0, lineOfSight: () => true, snapshot: () => 'field' },
    allShips: () => ships,
    ownedShips: () => ships.filter((ship) => ship.owner === null),
    addRemoteShip: (state: { id: string }, owner: string) => {
      const made = fullShip(state.id, owner);
      ships.push(made);
      record('addRemoteShip')(state.id, owner);
      return made;
    },
    removeShip: (ship: Ship) => {
      ships.splice(ships.indexOf(ship), 1);
      record('removeShip')(ship.id);
    },
    roundSeconds: () => 100,
    raceSeconds: () => 100,
    leadRound: () => ({ id: 1, left: 100, field: 5 }),
    recentTorpedo: () => null,
    probeWithin: () => true,
    remoteProbe: (...args: unknown[]) => (record('remoteProbe')(...args), 'torpedoes'),
    probeAt: () => null,
    beacon: () => null,
    fleetZoneAt: () => null,
    wreckSnapshot: () => 'wrecks',
    probesTaken: () => 'taken',
    probeSnapshot: () => 'probes',
    ...game,
  };
  const stubGame = new Proxy({}, { get: (_target, name: string) => (name in answers ? answers[name] : record(name)) }) as OnlineGame;
  const said: Record<string, unknown> = {
    selfId: 'me',
    leadId: 'me',
    isLead: true,
    justJoined: false,
    peers: [] as string[],
    isSilent: () => false,
    rank: () => 0,
    tick: () => {},
    statesDue: () => true,
    seated: () => true,
    isCastOut: () => false,
    ...session,
  };
  const stubSession = new Proxy(said, { get: (target, name: string) => (name in target ? target[name] : record(name)), set: (target, name: string, value) => ((target[name] = value), true) }) as unknown as Session;
  const online = new Online(stubSession, stubGame, bots);
  return { online, session: stubSession, said, calls };
}

describe('the online layer', () => {
  let now = 0;
  beforeEach(() => {
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("damages a ship it runs only for a living shooter's beam that passes it, and loses one a rock takes", () => {
    const mine = fullShip('p:me', null, [0, 0, 100_000]);
    const gun = fullShip('p:other', 'other');
    let clear = true;
    const { session, calls } = wired([mine, gun], { field: { lineOfSight: () => clear } });
    session.onHit('p:me', [0, 0, 0], [0, 0, 1], 'p:other');
    expect(calls.applyLaserHit).toHaveLength(1);
    // a rock between them as this browser sees them takes the beam: no hit, and no cheat either
    clear = false;
    session.onHit('p:me', [0, 0, 0], [0, 0, 1], 'p:other');
    expect(calls.applyLaserHit).toHaveLength(1);
    clear = true;
    // a beam that passes far from the ship is no hit
    session.onHit('p:me', [0, 0, 0], [1, 0, 0], 'p:other');
    // a ship another browser runs takes its damage there, and a dead shooter hits nothing
    session.onHit('p:other', [0, 0, 0], [0, 0, 1], 'p:me');
    gun.alive = false;
    session.onHit('p:me', [0, 0, 0], [0, 0, 1], 'p:other');
    session.onHit('p:ghost', [0, 0, 0], [0, 0, 1], 'p:other');
    expect(calls.applyLaserHit).toHaveLength(1);
  });

  it("credits a kill another browser reports only to a killer it saw that could have made it, and takes a death once a clone", () => {
    const victim = fullShip('p:vic', 'vic', [0, 0, 100_000]);
    const near = fullShip('p:near', 'near', [0, 0, 101_000]);
    const far = fullShip('p:far', 'far', [0, 0, -100_000]);
    const shooter = fullShip('p:gun', 'gun', [0, 0, -100_000]);
    const mine = fullShip('p:me', null);
    const killed: [string, string | null][] = [];
    const { session } = wired([victim, near, far, shooter, mine], { remoteDestroyed: (ship: Ship, killer: Ship | null) => void killed.push([ship.id, killer?.id ?? null]) });
    // a killer far off, with no beam, torpedo or nova: nobody is credited
    session.onDestroyed('p:vic', 'p:far', 1, [0, 0, 100_000], null, false, false, 0);
    victim.deaths = 1;
    // the same death told again: nothing
    session.onDestroyed('p:vic', 'p:near', 1, [0, 0, 100_000], null, false, false, 0);
    session.onDestroyed('p:vic', 'p:near', 2, [0, 0, 100_000], null, false, false, 0);
    victim.deaths = 2;
    // a beam of its that passed where the victim broke up is evidence
    session.onFire('p:gun', [0, 0, -100_000], [0, 0, 100_000]);
    session.onDestroyed('p:vic', 'p:gun', 3, [0, 0, 100_000], null, false, false, 0);
    victim.deaths = 3;
    // a ship this browser runs is its own witness
    session.onDestroyed('p:vic', 'p:me', 4, [0, 0, 100_000], null, false, false, 0);
    // the own ship's death is the own browser's to tell
    session.onDestroyed('p:me', 'p:vic', 1, null, null, false, false, 0);
    expect(killed).toEqual([
      ['p:vic', null],
      ['p:vic', 'p:near'],
      ['p:vic', 'p:gun'],
      ['p:vic', 'p:me'],
    ]);
  });

  it('counts a nova kill only for a killer whose nova core went off here of late', () => {
    const victim = fullShip('p:vic', 'vic', [0, 0, 100_000]);
    const holder = fullShip('p:nova', 'nova', [0, 0, 50_000]);
    const novas: boolean[] = [];
    const { session } = wired([victim, holder], { remoteDestroyed: (_ship: Ship, killer: Ship | null, _d: number, _p: unknown, _u: unknown, nova: boolean) => void novas.push(killer !== null && nova) });
    session.onDestroyed('p:vic', 'p:nova', 1, [0, 0, 100_000], null, true, false, 0);
    victim.deaths = 1;
    // its probe gave it the core, and it set it off here
    session.onProbe('probe.1', 'p:nova', 1);
    session.onStates([{ id: 'p:nova', p: [0, 0, 50_000], a: true, it: packItems(false, 0, true), q: [0, 0, 0, 1], w: [0, 0, 0] } as never], null, 'nova', null);
    session.onNova('p:nova', [0, 0, 50_000], 12);
    session.onDestroyed('p:vic', 'p:nova', 2, [0, 0, 100_000], null, true, false, 0);
    expect(novas).toEqual([false, true]);
    now = 6000;
    victim.deaths = 2;
    session.onDestroyed('p:vic', 'p:nova', 3, [0, 0, 100_000], null, true, false, 0);
    expect(novas).toEqual([false, true, false]);
  });

  it("takes a torpedo only from a living ship near where it flies here, aimed at a ship it knows or a part of the battleship", () => {
    const gun = fullShip('p:gun', 'gun');
    const mine = fullShip('p:me', null);
    const launched: [string, string | null][] = [];
    const part = { id: 'fleet:3' };
    const { session } = wired([gun, mine], { remoteTorpedo: (id: string, _ship: Ship, target: { id: string } | null) => void launched.push([id, target?.id ?? null]), beacon: (id: string) => (id === 'fleet:3' ? part : null) });
    session.onTorpedo('p:gun.1', 'p:gun', 'p:me', [0, 0, 0], [0, 0, 1]);
    session.onTorpedo('p:gun.2', 'p:gun', 'fleet:3', [0, 0, 0], [0, 0, 1]);
    session.onTorpedo('p:gun.3', 'p:gun', null, [0, 0, 0], [0, 0, 1]);
    // from far off where it flies here
    session.onTorpedo('p:gun.4', 'p:gun', null, [0, 0, 1e6], [0, 0, 1]);
    gun.alive = false;
    session.onTorpedo('p:gun.5', 'p:gun', null, [0, 0, 0], [0, 0, 1]);
    session.onTorpedo('p:ghost.1', 'p:ghost', null, [0, 0, 0], [0, 0, 1]);
    expect(launched).toEqual([
      ['p:gun.1', 'p:me'],
      ['p:gun.2', 'fleet:3'],
      ['p:gun.3', null],
    ]);
  });

  it('takes a torpedo gone from its launcher, from a ship whose hook held it, or where a beam of the shooter ended', () => {
    const gun = fullShip('p:gun', 'gun');
    const holder = fullShip('p:hold', 'hold');
    const torpedo = { id: 'p:gun.1', shooter: gun, holder, flinger: null, position: new THREE.Vector3() } as unknown as Torpedo;
    const gone: string[] = [];
    const { session } = wired([gun, holder], { recentTorpedo: (id: string) => (id === torpedo.id ? torpedo : null), remoteTorpedoGone: (id: string) => void gone.push(id) });
    session.onTorpedoGone('p:gun.1', [0, 0, 0], null, null);
    session.onTorpedoGone('p:gun.1', [0, 0, 0], null, 'p:hold');
    // a holder that never held it, or a torpedo never seen here
    session.onTorpedoGone('p:gun.1', [0, 0, 0], null, 'p:gun');
    session.onTorpedoGone('p:gun.9', [0, 0, 0], null, 'p:hold');
    // shot down: only where a beam of the shooter ended
    session.onTorpedoGone('p:gun.1', [0, 0, 50_000], 'p:hold', null);
    session.onFire('p:hold', [0, 0, 0], [0, 0, 50_000]);
    session.onTorpedoGone('p:gun.1', [0, 0, 50_000], 'p:hold', null);
    expect(gone).toEqual(['p:gun.1', 'p:gun.1', 'p:gun.1']);
  });

  it('hands a probe to a ship near it, and lets one too far keep only what it held for the checks', () => {
    const taker = fullShip('p:t', 't');
    let within = true;
    const { session, calls } = wired([taker], { probeWithin: () => within });
    session.onProbe('probe.1', 'p:t', 1);
    within = false;
    session.onProbe('probe.2', 'p:t', 2);
    expect(calls.remoteProbe).toEqual([
      ['probe.1', taker, 1],
      ['probe.2', taker, 2, false],
    ]);
  });

  it("follows another browser's hook: a core by the lead's rules, a torpedo or a probe only within its reach, a ship it runs only within the hook's reach on a cable no shorter than the way", () => {
    const owner = fullShip('p:o', 'o');
    const mine = fullShip('p:me', null, [0, 0, 25_000]);
    const farMine = fullShip('b:me:1', null, [0, 0, 40_000]);
    const near = { position: new THREE.Vector3(0, 0, 10_000) };
    const far = { position: new THREE.Vector3(0, 0, 100_000) };
    const torpedoes: Record<string, unknown> = { 'p:x.1': near, 'p:x.2': far };
    const probes: Record<string, THREE.Vector3> = { 'probe.1': near.position, 'probe.2': far.position };
    const { session, calls } = wired([owner, mine, farMine], { recentTorpedo: (id: string) => torpedoes[id] ?? null, probeAt: (id: string) => probes[id] ?? null });
    const hold = { rock: null, local: null, target: null, core: null, torpedo: null, probe: null, length: 100 };
    session.onHook('p:o', { ...hold, core: 1 });
    session.onHook('p:o', { ...hold, torpedo: 'p:x.1' });
    session.onHook('p:o', { ...hold, torpedo: 'p:x.2' });
    session.onHook('p:o', { ...hold, torpedo: 'p:x.3' });
    session.onHook('p:o', { ...hold, probe: 'probe.1' });
    session.onHook('p:o', { ...hold, probe: 'probe.2' });
    session.onHook('p:o', { ...hold, target: 'p:me' });
    session.onHook('p:o', { ...hold, target: 'b:me:1' });
    session.onHook('p:o', { ...hold, rock: '12', local: [1, 2, 3] });
    session.onHook('p:o', null);
    session.onHook('p:ghost', null);
    expect(calls.remoteCoreHook).toEqual([[owner, 1]]);
    expect(calls.remoteTorpedoHook).toEqual([[owner, 'p:x.1', 100]]);
    // a cable said to be short would yank the probe aboard at once: it is as long as the way
    expect(calls.remoteProbeHook).toEqual([[owner, 'probe.1', 10_000]]);
    expect(calls.remoteHook.map(([, rock, local, target, length]) => [rock, (local as THREE.Vector3 | null)?.toArray() ?? null, (target as Ship | null)?.id ?? null, length])).toEqual([
      [null, null, 'p:me', 25_000],
      ['12', [1, 2, 3], null, 100],
    ]);
    expect(calls.remoteUnhook).toEqual([[owner]]);
  });

  it('sets off a nova, a self-destruct or a decoy only for a living ship that could, where it is', () => {
    const ship = fullShip('p:s', 's');
    const { session, calls } = wired([ship]);
    // no core held: no nova
    session.onNova('p:s', [0, 0, 0], 1);
    session.onSelfDestruct('p:s', [0, 0, 0], 2);
    // a decoy only while its state says it holds one, and then one less
    session.onDecoy('p:s', [0, 0, 0], [0, 0, 1]);
    ship.decoys = 1;
    session.onDecoy('p:s', [0, 0, 0], [0, 0, 1]);
    session.onDecoy('p:s', [0, 0, 0], [0, 0, 1]);
    ship.alive = false;
    session.onSelfDestruct('p:s', [0, 0, 0], 3);
    expect(calls.novaBlast).toBeUndefined();
    expect(calls.selfDestruct?.map(([, , at]) => at)).toEqual([2]);
    expect(calls.remoteDecoy).toHaveLength(1);
    expect(ship.decoys).toBe(0);
  });

  /** A state that names a ship of another browser at `x` (units along the first axis), its clone holding `held`. */
  const stateAt = (id: string, x: number, held = packItems(false, 0, false)) => ({ id, n: id, s: 0, g: 0, fi: -1, p: [x, 0, 0], a: true, ki: 0, it: held, q: [0, 0, 0, 1], w: [0, 0, 0] }) as never;

  it('refuses a nova, a self-destruct and a decoy said to be far from where the ship flies', () => {
    const ship = fullShip('p:s', 's', [0, 0, 0], { decoys: 1 });
    const { online, session, calls } = wired([ship]);
    session.onStates([stateAt('p:s', 0, packItems(false, 0, true))], null, 's', null);
    now = 20_000;
    session.onStates([stateAt('p:s', 0, packItems(false, 0, true))], null, 's', null);
    session.onNova('p:s', [1e6, 0, 0], 1);
    session.onSelfDestruct('p:s', [1e6, 0, 0], 1);
    session.onDecoy('p:s', [1e6, 0, 0], [0, 0, 1]);
    expect([calls.novaBlast, calls.selfDestruct, calls.remoteDecoy]).toEqual([undefined, undefined, undefined]);
    expect(online.suspicions.map((s) => s.cheat)).toEqual(['nova', 'nova', 'decoys']);
    // a decoy it did not drop is not counted off its load
    expect(ship.decoys).toBe(1);
    // where it flies, the very same nova goes off
    session.onNova('p:s', [0, 0, 0], 1);
    expect(calls.novaBlast).toHaveLength(1);
  });

  it('takes nothing more of a peer cast out by the very state it sent', () => {
    const ship = fullShip('p:s', 's');
    const { session, said } = wired([ship]);
    session.onStates([stateAt('p:s', 0)], null, 's', null);
    expect(ship.applyState).toHaveBeenCalledTimes(1);
    said.isCastOut = (peer: string) => peer === 's';
    session.onStates([stateAt('p:s', 1e6)], null, 's', null);
    expect(ship.applyState).toHaveBeenCalledTimes(1);
  });

  it('moves no ship on the word of a browser that does not run it', () => {
    const mine = fullShip('p:s', null);
    const { session } = wired([mine]);
    session.onStates([stateAt('p:s', 500)], null, 's', null);
    expect(mine.applyState).not.toHaveBeenCalled();
  });

  it('counts no votes against a peer that is not in the room', () => {
    const { session, said, calls } = wired([], {}, { peers: ['h1', 'h2'] });
    session.onCheat('p:late', 'h1');
    session.onCheat('p:late', 'h2');
    // come at last, it starts with a clean slate: one word is no majority
    said.peers = ['h1', 'h2', 'late'];
    session.onCheat('p:late', 'h1');
    expect(calls.castOut).toBeUndefined();
    session.onCheat('p:late', 'h2');
    expect(calls.castOut).toEqual([['late']]);
  });

  it("forgets a peer's nova with it: back in the room, its ship earns no kill by the core of before", () => {
    const ships = [fullShip('p:s', 's'), fullShip('p:v', 'v', [300_000, 0, 0]), fullShip('p:w', 'w', [300_000, 0, 0])];
    const { session, calls } = wired(ships);
    session.onStates([stateAt('p:s', 0, packItems(false, 0, true))], null, 's', null);
    session.onNova('p:s', [0, 0, 0], 1);
    session.onDestroyed('p:v', 'p:s', 1, null, null, true, false, 0);
    session.onPeerLeave('s');
    ships.push(fullShip('p:s', 's'));
    session.onDestroyed('p:w', 'p:s', 1, null, null, true, false, 0);
    expect(calls.remoteDestroyed.map(([victim, killer]) => [(victim as Ship).id, (killer as Ship | null)?.id ?? null])).toEqual([
      ['p:v', 'p:s'],
      ['p:w', null],
    ]);
  });

  it("takes another browser's torpedo hit on a ship it runs only from that torpedo, gone off near it", () => {
    const mine = fullShip('p:me', null);
    const gun = fullShip('p:gun', 'gun');
    const torpedo = { id: 'p:gun.1', shooter: gun, holder: null, flinger: null, position: new THREE.Vector3(0, 0, 1000) } as unknown as Torpedo;
    const { session, calls } = wired([mine, gun], { recentTorpedo: (id: string) => (id === torpedo.id ? torpedo : null) });
    session.onTorpedoHit('p:me', 'p:gun', 'p:gun.1');
    session.onTorpedoHit('p:me', 'p:gun', 'p:gun.2');
    session.onTorpedoHit('p:gun', 'p:gun', 'p:gun.1');
    (torpedo.position as THREE.Vector3).set(0, 0, 100_000);
    session.onTorpedoHit('p:me', 'p:gun', 'p:gun.1');
    expect(calls.applyTorpedoHit).toEqual([[mine, gun, torpedo]]);
  });

  it("brings a newcomer and a browser that started over up to date while it leads, and takes the lead's field", () => {
    const { session, said, calls } = wired([]);
    session.onPeerJoin('new');
    expect(calls.sendSync).toEqual([['new', 'field', 'wrecks', 'taken', 'probes']]);
    session.onPeerRestart('new');
    expect(calls.sendSync).toHaveLength(2);
    said.isLead = false;
    session.onPeerJoin('other');
    expect(calls.sendSync).toHaveLength(2);
    // a snapshot whole only after the next round began is over with its arena
    session.onSync('old field' as never, [], ['probe.0'], []);
    session.onSync('lead field' as never, [], ['probe.1'], []);
    expect(calls.restoreField).toEqual([['lead field']]);
    expect(calls.restoreProbes).toEqual([[['probe.1'], []]]);
    session.onRestart();
    expect(calls.rejoin).toHaveLength(1);
    // no link to the lead: the game takes the Host out
    session.onUnreachable();
    expect(calls.unreachable).toHaveLength(1);
  });

  it('fills the free places with bots while it leads a room with bots, and the next lead adopts them', () => {
    const theirs = fullShip('b:old:1', 'old');
    const { online, session, said, calls } = wired([theirs]);
    online.update(0);
    // the own Host flies: seven places for bots, the last lead's bot among them
    expect(calls.setBotCount.at(-1)).toEqual([7, [theirs]]);
    said.peers = ['h1', 'h2'];
    session.onStates([{ id: 'p:h1', n: 'H1', s: 0, g: 0, fi: -1, p: [0, 0, 0], a: true } as never], null, 'h1', null);
    expect(calls.setBotCount.at(-1)?.[0]).toBe(6);
    online.update(0.5);
    // a Host that falls silent leaves its place to a bot
    said.isSilent = (peer: string) => peer === 'h1';
    online.update(1);
    expect(calls.setBotCount.at(-1)?.[0]).toBe(7);
    // no longer the lead: no bots
    said.isLead = false;
    said.leadId = 'h2';
    online.update(2);
    expect(calls.setBotCount.at(-1)).toEqual([0, []]);
    const solo = wired([], {}, {}, false);
    solo.online.update(0);
    expect(solo.calls.setBotCount.at(-1)).toEqual([0, []]);
  });

  it("sends the own ships' states when they are due, the round clock while it leads, and everything once a newcomer came", () => {
    const mine = fullShip('p:me', null);
    let due = false;
    const { online, session, said, calls } = wired([mine], {}, { statesDue: () => due });
    online.update(0);
    expect(calls.sendStates).toBeUndefined();
    due = true;
    online.update(1);
    expect(calls.sendStates).toEqual([[1, [{ id: 'p:me', full: false }], { id: 1, left: 100, field: 5 }]]);
    session.onPeerJoin('new');
    online.update(2);
    online.update(3);
    expect(calls.sendStates.slice(1).map(([, states]) => (states as { full: boolean }[])[0].full)).toEqual([true, false]);
    said.isLead = false;
    said.leadId = 'other';
    online.update(4);
    expect(calls.sendStates.at(-1)?.[2]).toBeNull();
  });

  it('watches while the places are taken by Hosts who came first, and flies once one comes free', () => {
    let rank = 8;
    const { online, calls } = wired([], {}, { rank: () => rank });
    online.update(0);
    online.update(1);
    rank = 7;
    online.update(2);
    expect(calls.spectate).toEqual([[true], [false]]);
  });

  it("hides the ships of a peer gone quiet, drops the bots of a browser that no longer leads, and a peer's ships once it leaves", () => {
    const quiet = fullShip('p:quiet', 'quiet', [0, 0, 0], { kind: 'host', absentAt: Infinity });
    const oldBot = fullShip('b:old:0', 'old');
    const leaving = fullShip('p:gone', 'gone');
    const ships = [quiet, oldBot, leaving];
    const { online, session } = wired(ships, {}, { isSilent: (peer: string) => peer === 'quiet', leadId: 'me' });
    online.update(0);
    expect(quiet.alive).toBe(false);
    expect((quiet as unknown as { root: { visible: boolean } }).root.visible).toBe(false);
    expect(ships).not.toContain(oldBot);
    // out of the standings ABSENT_SECONDS after it fell silent, however often that is seen
    const absentAt = quiet.absentAt;
    expect(absentAt).toBeGreaterThanOrEqual(ABSENT_SECONDS);
    online.update(1);
    expect(quiet.absentAt).toBe(absentAt);
    session.onPeerLeave('gone');
    expect(ships).toEqual([quiet]);
  });

  it("adds a ship of another browser once a state names it, takes only the ships that peer runs, and drops those it no longer names", () => {
    const ships: Ship[] = [];
    const { session, said, calls } = wired(ships, {}, { leadId: 'lead', isLead: false });
    said.selfId = 'me';
    const named = (id: string) => ({ id, n: id, s: 0, g: 0, fi: -1, p: [0, 0, 0], a: true, q: [0, 0, 0, 1], w: [0, 0, 0] });
    // a state without its name shows no ship yet
    session.onStates([{ id: 'p:h', p: [0, 0, 0], a: true } as never], null, 'h', null);
    expect(ships).toEqual([]);
    session.onStates([named('p:h') as never, named('b:h:0') as never], null, 'h', 5);
    // a bot only from the lead
    expect(calls.addRemoteShip).toEqual([['p:h', 'h']]);
    expect((ships[0] as unknown as { applyState: ReturnType<typeof vi.fn> }).applyState).toHaveBeenCalledTimes(1);
    session.onStates([named('p:lead') as never, named('b:lead:0') as never], null, 'lead', null);
    expect(ships.map((ship) => ship.id)).toEqual(['p:h', 'p:lead', 'b:lead:0']);
    // the lead stops naming its bot: it is gone
    session.onStates([named('p:lead') as never], null, 'lead', null);
    expect(ships.map((ship) => ship.id)).toEqual(['p:h', 'p:lead']);
  });

  it('sends what its ships do with whole units, a direction to five places, and a hit only to the browser that runs the ship', () => {
    const mine = Object.assign(fullShip('p:me', null, [1.4, 2.6, -3.5]), { deaths: 2, twin: true, plating: 1, nova: false });
    const theirs = fullShip('p:them', 'them');
    const ownBot = fullShip('b:me:0', null);
    const { online, calls } = wired([mine, theirs, ownBot]);
    const at = new THREE.Vector3(1.4, 2.6, -3.5);
    online.sendFire(mine, at, at);
    online.sendHit(theirs, at, new THREE.Vector3(0.1234567, 0, 1), mine);
    online.sendHit(ownBot, at, new THREE.Vector3(0, 0, 1), mine);
    online.sendDestroyed(mine, theirs, false, true, packItems(true, 1, false));
    online.sendWreck('wreck.1');
    online.sendFleetHit(3, 1, mine, 10, false);
    online.sendTorpedo('p:me.1', mine, null, at, at);
    online.sendTorpedo('p:me.2', mine, theirs, at, at);
    online.sendDecoy(mine, at, at);
    online.sendSelfDestruct(mine, at, 4.5);
    online.sendNova(mine, at, 5.5);
    online.sendHook(mine, { rock: '12', local: at }, 99.6);
    online.sendHook(mine, { target: theirs }, 10.2);
    online.sendHook(mine, { core: 1 }, 10.5);
    online.sendHook(mine, null);
    online.sendProbe('probe.1', mine, 2);
    online.sendTorpedoGone('p:me.1', at, null);
    online.sendTorpedoGone('p:them.1', at, mine, theirs);
    online.sendTorpedoHit(theirs, mine, 'p:me.2');
    online.sendTorpedoHit(ownBot, mine, 'p:me.2');
    online.sendRam({ id: '1' } as never, 1);
    online.sendKnock({ id: '2' } as never, 1);
    online.sendStrike({ id: '3' } as never, 1, mine);
    online.sendFieldSync({ t: 1, i: 0, f: [] }, 1, []);
    const whole = [1, 3, -3];
    expect(calls.sendFire).toEqual([['p:me', whole, whole]]);
    expect(calls.sendHit).toEqual([['them', 'p:them', whole, [0.12346, 0, 1], 'p:me']]);
    expect(calls.sendDestroyed).toEqual([['p:me', 'p:them', 2, whole, [1, 0, 0], false, true, packItems(true, 1, false)]]);
    expect(calls.sendTorpedo.map(([id, , target]) => [id, target])).toEqual([
      ['p:me.1', null],
      ['p:me.2', 'p:them'],
    ]);
    expect(calls.sendHook).toEqual([
      ['p:me', { rock: '12', local: whole }, 100],
      ['p:me', { target: 'p:them' }, 10],
      ['p:me', { core: 1 }, 11],
      ['p:me', null],
    ]);
    expect(calls.sendTorpedoGone).toEqual([
      ['p:me.1', whole, null, null],
      ['p:them.1', whole, 'p:me', 'p:them'],
    ]);
    expect(calls.sendTorpedoHit).toEqual([['them', 'p:them', 'p:me', 'p:me.2']]);
    expect([calls.sendWreck, calls.sendFleetHit, calls.sendDecoy, calls.sendSelfDestruct, calls.sendNova, calls.sendProbe, calls.sendRam, calls.sendKnock, calls.sendStrike, calls.sendFieldSync].map((c) => c.length)).toEqual(Array(10).fill(1));
    online.leave();
    expect(calls.leave).toHaveLength(1);
  });

  it('keeps the beam of a ship not here yet as evidence of what it hit', () => {
    const victim = fullShip('p:vic', 'vic', [0, 0, 100_000]);
    const killed: (string | null)[] = [];
    const ships: Ship[] = [victim];
    const { session, calls } = wired(ships, { remoteDestroyed: (_ship: Ship, killer: Ship | null) => void killed.push(killer?.id ?? null) });
    // a bot a new lead adopted fires before its first state names it: no beam to show, but evidence
    session.onFire('b:lead:0', [0, 0, -100_000], [0, 0, 100_000]);
    expect(calls.showBeam).toBeUndefined();
    ships.push(fullShip('b:lead:0', 'lead', [0, 0, -100_000]));
    session.onDestroyed('p:vic', 'b:lead:0', 1, [0, 0, 100_000], null, false, false, 0);
    expect(killed).toEqual(['b:lead:0']);
  });

  it("counts a nova core's hits on the battleship's parts it reached, by their distance", () => {
    const holder = fullShip('p:n', 'n', [0, 0, 50_000]);
    const part = new THREE.Vector3(0, 0, 52_000);
    const { session, calls } = wired([holder], { fleetZoneAt: () => part, fleetNovaHit: (_zone: number, distance: number) => (distance < 5000 ? 188 : 0) });
    session.onProbe('probe.1', 'p:n', 1);
    session.onStates([{ id: 'p:n', p: [0, 0, 50_000], a: true, it: packItems(false, 0, true), q: [0, 0, 0, 1], w: [0, 0, 0] } as never], null, 'n', null);
    session.onNova('p:n', [0, 0, 50_000], 3);
    session.onFleetHit(2, 1, 'p:n', 188, true);
    // more hits than the core deals there is no hit
    session.onFleetHit(3, 1, 'p:n', 189, true);
    expect(calls.remoteFleetHit?.map(([zone, , , count]) => [zone, count])).toEqual([[2, 188]]);
  });

  it('takes no more torpedoes from a ship than its clone carries', () => {
    const gun = fullShip('p:gun', 'gun');
    const { session, calls } = wired([gun]);
    for (let i = 0; i < 40; i++) session.onTorpedo(`p:gun.${i}`, 'p:gun', null, [0, 0, 0], [0, 0, 1]);
    expect(calls.remoteTorpedo.length).toBeGreaterThan(0);
    expect(calls.remoteTorpedo.length).toBeLessThan(40);
  });

  it('hands a browser that started over the field every time, however often it starts over', () => {
    const ship = fullShip('p:r', 'r');
    const { session, calls } = wired([ship]);
    session.onPeerRestart('r');
    session.onPeerRestart('r');
    now = 11_000;
    session.onPeerRestart('r');
    // the field goes to it every time
    expect(calls.sendSync).toHaveLength(3);
  });

  it("breaks a blast's rock at the time the message names, or by the own field's clock where that lies far off", () => {
    const ship = fullShip('p:s', 's');
    const { session, calls } = wired([ship], { field: { clock: 40 } });
    session.onSelfDestruct('p:s', [0, 0, 0], 43);
    session.onSelfDestruct('p:s', [0, 0, 0], 9_000_000);
    expect(calls.selfDestruct?.map(([, , at]) => at)).toEqual([43, 40]);
  });

  it('gives the place of a Host that stops flying to a bot', () => {
    const { online, session, said, calls } = wired([]);
    said.peers = ['h1'];
    online.update(0);
    const flying = { id: 'p:h1', n: 'H1', s: 0, g: 0, fi: -1, p: [0, 0, 0], a: true, q: [0, 0, 0, 1], w: [0, 0, 0] };
    session.onStates([flying as never], null, 'h1', null);
    expect(calls.setBotCount.at(-1)?.[0]).toBe(6);
    session.onStates([], null, 'h1', null);
    expect(calls.setBotCount.at(-1)?.[0]).toBe(7);
  });

  it("names its own Host when the others find it cheating, and casts nobody out: votes carry no evidence", () => {
    const mine = fullShip('p:me', null);
    const { session, calls } = wired([mine], {}, { peers: ['h1', 'h2'] });
    session.onCheat('p:me', 'h1');
    session.onCheat('p:me', 'h2');
    expect(calls.announceCheater).toEqual([['p:me']]);
    expect(calls.castOut).toBeUndefined();
  });

  it('keeps the latest 200 failed checks, and reports nothing of a ship of its own', () => {
    const gun = fullShip('p:gun', 'gun');
    const mine = fullShip('b:me:0', null);
    const { online, session, calls } = wired([gun, mine]);
    for (let i = 0; i < 210; i++) {
      now = i * 10;
      session.onFire('p:gun', [0, 0, 1e6], [0, 0, 1e6 + 100]);
    }
    expect(online.suspicions).toHaveLength(200);
    expect(calls.sendCheat).toHaveLength(1);
    expect(online.margins).toBeDefined();
  });

  it('passes on what only the lead decides: rams, knocks, strikes of a ship it knows, and slices of the field', () => {
    const striker = fullShip('p:s', 's');
    const { session, calls } = wired([striker]);
    session.onRam('ram' as never, 1);
    session.onKnock('knock' as never, 1);
    session.onStrike('strike' as never, 1, 'p:s');
    session.onStrike('strike' as never, 1, 'p:ghost');
    session.onFieldSync('slice' as never, 1, [null]);
    session.onWreck('wreck.1');
    expect(calls.remoteRam).toEqual([['ram', 1]]);
    expect(calls.remoteKnock).toEqual([['knock', 1]]);
    expect(calls.remoteStrike).toEqual([['strike', 1, striker]]);
    expect(calls.syncField).toEqual([['slice', 1, [null]]]);
    expect(calls.remoteWreck).toEqual([['wreck.1']]);
  });
});
