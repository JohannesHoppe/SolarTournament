import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { isLeadHost, Online, pingPeerOf, type OnlineGame } from './online';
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
  it('drops what its owner says it held, whatever its last state told', () => {
    const victim = Object.assign(remoteShip('p:other', 'other'), { deaths: 0, twin: false, plating: 2, nova: false });
    const held: number[] = [];
    const { session } = online([victim], { remoteDestroyed: (_ship, _killer, _deaths, _p, _u, _nova, _blast, items) => void held.push(items) });
    session.onDestroyed('p:other', null, 1, null, null, false, false, packItems(false, 0, true));
    expect(held).toEqual([packItems(false, 0, true)]);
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
