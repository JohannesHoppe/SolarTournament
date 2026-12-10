import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ownerOf, Session, TOURNAMENT_SIZE } from './session';
import { Online, type OnlineGame } from './online';
import type { Ship, ShipState } from '../ship/ship';
import { MAX_MESSAGE_BYTES, type Transport } from './transport';
import { MAX_FAMILY, MAX_ROOTS, MAX_ROUND_FIELD } from './validate';
import { testField } from '../test/field';
import { arenaById } from '../world/arenas';
import { KNOCKED, MAX_GENERATION, type FieldState } from '../world/asteroids';
import { HELD_MAX, packItems, unpackItems } from '../game/items';

/** A transport that only delivers what the test hands it. */
class FakeTransport implements Transport {
  readonly relayOff = null;
  readonly handlers = new Map<string, (data: unknown, from: string) => void>();
  readonly connected: string[] = [];
  /** What the session sent, in order: to everyone (`to` undefined) or one peer. */
  readonly sent: { type: string; data: unknown; to?: string; signal?: AbortSignal }[] = [];
  /** The session's word that a peer's link is gone, to hand it a leave. */
  left: (peer: string) => void = () => {};
  constructor(readonly selfId: string) {}
  send(type: string, data: unknown, to?: string, signal?: AbortSignal) {
    this.sent.push({ type, data, to, signal });
  }
  on(type: string, handler: (data: unknown, from: string) => void) {
    this.handlers.set(type, handler);
  }
  block() {}
  isBlocked() {
    return false;
  }
  onPeerJoin() {}
  onPeerLeave(handler: (id: string) => void) {
    this.left = handler;
  }
  peers() {
    return this.connected;
  }
  leave() {}
  /** A peer's states: no ships, its time in the room, the round clock of a lead, the lead it follows, the peers it says came before it. */
  states(from: string, age: number, follows?: string, round = false, elders?: string[]) {
    if (!this.connected.includes(from)) this.connected.push(from);
    this.handlers.get('s')!({ s: [], r: round ? { id: 0, left: 100, field: 5 } : null, g: age, ...(follows ? { l: follows } : {}), ...(elders ? { o: elders } : {}) }, from);
  }
}

let clock = 0;
const at = (seconds: number) => (clock = seconds * 1000);

/** Runs a session's frames from one second to another, every tenth of a second, after `each` let its peers speak. */
function frames(session: Session, from: number, to: number, each: (time: number) => void) {
  for (let time = from; time < to; time += 0.1) {
    at(time);
    each(time);
    session.tick();
  }
}

function joined(self: string) {
  const transport = new FakeTransport(self);
  const created = new (Session as unknown as new (transport: Transport, room: string) => Session)(transport, 'room');
  return { session: created, transport };
}

describe('the game master in the round state', () => {
  /** The round the session passes on when a peer sends `round` with its states. */
  function heard(round: object) {
    const { session, transport } = joined('z');
    let seen: unknown = 'nothing';
    session.onStates = (_states, passed) => (seen = passed);
    transport.connected.push('h');
    transport.handlers.get('s')!({ s: [], r: { id: 3, left: -9, field: 5, ...round }, g: 1 }, 'h');
    return seen;
  }

  it('passes on a chosen arena and a round cut short', () => {
    expect(heard({ a: 'hole', c: 1 })).toMatchObject({ id: 3, left: -9, a: 'hole', c: 1 });
  });

  it('takes a field clock only as far as the field of a round runs', () => {
    expect(heard({ field: MAX_ROUND_FIELD })).toMatchObject({ field: MAX_ROUND_FIELD });
    for (const field of [MAX_ROUND_FIELD + 1, 1e7, -1]) expect(heard({ field, a: 'derelict' })).toBe('nothing');
  });

  it('drops a message naming an arena that does not exist or a cut that is not one', () => {
    for (const bad of [{ a: 'moon' }, { a: 7 }, { a: 'toString' }, { c: 2 }, { c: true }]) expect(heard(bad)).toBe('nothing');
  });

  it('passes on what the game master as DJ put on air, and drops a word no DJ could send', () => {
    expect(heard({ d: { o: 1, t: 'Orbit Terror', f: 42.5 } })).toMatchObject({ d: { o: 1, t: 'Orbit Terror', f: 42.5 } });
    for (const bad of [{ d: { o: 1 } }, { d: { o: 0, f: 0, t: '<script>' } }, { d: 'next' }]) expect(heard(bad)).toBe('nothing');
  });
});

describe('the lead browser', () => {
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => vi.restoreAllMocks());

  it('is not taken by a peer that shows up later claiming to be older, however low its id, where others vote', () => {
    const { session, transport } = joined('z');
    frames(session, 1, 7, (time) => transport.states('h', time - 0.5, 'z'));
    expect(session.isLead).toBe(true);
    // a stranger says it has been here for hours and sends a round clock, as a lead does
    frames(session, 7, 15, (time) => {
      transport.states('h', time - 0.5, 'z');
      transport.states('a', 10000 + time, 'a', true);
    });
    expect(session.isLead).toBe(true);
    expect(session.leadId).toBe('z');
  });

  it('does not step back for a peer that shows up later claiming to have joined just after it, as if the two had come at once', () => {
    const { session, transport } = joined('z');
    frames(session, 1, 9, (time) => transport.states('h', time - 0.5, 'z'));
    expect(session.isLead).toBe(true);
    // first heard at 9 s, it says it came half a second after this browser, and sends a round clock
    frames(session, 9, 15, (time) => {
      transport.states('h', time - 0.5, 'z');
      transport.states('a', time - 0.5, 'a', true);
    });
    expect(session.isLead).toBe(true);
    expect(session.leadId).toBe('z');
    // and it cannot have come long before it was first heard: no place ahead of those here
    expect(session.joinedTime('a')).toBeGreaterThanOrEqual(9 - 6);
    expect(session.joinedTime('a')).toBeGreaterThan(session.joinedTime('h'));
  });

  it('takes the field only from the lead it elects, not from any peer that was here before it', () => {
    const { session, transport } = joined('n');
    const synced: string[] = [];
    session.onSync = (field) => synced.push(field.k);
    const field = (k: string) => ({ f: { k, t: 5, a: [], x: [] }, w: [], p: [], q: [], i: 0, n: 1 });
    at(1);
    transport.states('old', 100, 'old', true);
    transport.states('h2', 50, 'old');
    transport.handlers.get('y')!({ ...field('fake'), g: 50.1 }, 'h2');
    expect(synced).toEqual([]);
    transport.handlers.get('y')!({ ...field('real'), g: 100.1 }, 'old');
    expect(synced).toEqual(['real']);
  });

  it('does not start over for the seconds it spends building the field it was sent, only for a gap in its frames', () => {
    const { session, transport } = joined('n');
    let restarts = 0;
    session.onRestart = () => restarts++;
    // building the field takes 3 s, longer than a browser may go without a frame
    session.onSync = () => at(clock / 1000 + 3);
    at(1);
    transport.states('old', 100, 'old', true);
    transport.states('h2', 50, 'old');
    session.tick();
    at(1.5);
    session.tick();
    transport.handlers.get('y')!({ f: { k: 'real', t: 5, a: [], x: [] }, w: [], p: [], q: [], i: 0, n: 1, g: 100.1 }, 'old');
    expect(clock).toBe(4500);
    at(4.6);
    session.tick();
    expect(restarts).toBe(0);
    // a gap of its own, a hidden tab, still starts it over
    at(8);
    session.tick();
    expect(restarts).toBe(1);
  });

  it('settles two browsers that each lead alone and meet only after settling: the older claim leads, and of two within a second the lower id', () => {
    /** This browser settles alone, then hears the other lead itself, claiming to have joined at `claim` s (this browser at 0 s); whom it elects. */
    const meet = (self: string, other: string, claim: number) => {
      at(0);
      const { session, transport } = joined(self);
      at(7);
      session.tick();
      frames(session, 7, 12, (time) => transport.states(other, time - claim, other, true));
      return session.leadId;
    };
    // the other came 20 s before this browser, whatever the ids
    expect(meet('z', 'a', -20)).toBe('a');
    expect(meet('a', 'z', -20)).toBe('z');
    // 3 s after it
    expect(meet('a', 'z', 3)).toBe('a');
    expect(meet('z', 'a', 3)).toBe('z');
    // half a second after it: as two that joined at once, the lower id
    expect(meet('z', 'a', 0.5)).toBe('a');
    expect(meet('a', 'z', 0.5)).toBe('a');
  });

  it('is the one most of the others follow, for a newcomer a liar told it was older', () => {
    const { session, transport } = joined('n');
    at(5);
    transport.states('old', 100, 'old', true);
    transport.states('h2', 50, 'old');
    transport.states('liar', 10000, 'liar', true);
    expect(session.leadId).toBe('liar');
    at(6.5);
    transport.states('old', 101.5, 'old', true);
    transport.states('h2', 51.5, 'old');
    transport.states('liar', 10001.5, 'liar', true);
    at(7);
    session.tick();
    expect(session.leadId).toBe('old');
  });

  it('starts over to take the field from the lead the others follow, when that field came while it elected another', () => {
    const { session, transport } = joined('n');
    const synced: string[] = [];
    let restarts = 0;
    session.onSync = (field) => synced.push(field.k);
    session.onRestart = () => restarts++;
    const field = (k: string, age: number) => ({ f: { k, t: 5, a: [], x: [] }, w: [], p: [], q: [], i: 0, n: 1, g: age });
    at(5);
    transport.states('old', 100, 'old', true);
    transport.states('h2', 50, 'old');
    transport.states('liar', 10000, 'liar', true);
    // the real lead's field arrives while a liar leads here: not taken
    transport.handlers.get('y')!(field('real', 100.1), 'old');
    expect(synced).toEqual([]);
    frames(session, 5.1, 8, (time) => {
      transport.states('old', 95 + time, 'old', true);
      transport.states('h2', 45 + time, 'old');
      transport.states('liar', 9995 + time, 'liar', true);
    });
    // the others' votes move the election to the real lead, and it starts over to get its field
    expect(session.leadId).toBe('old');
    expect(restarts).toBe(1);
    at(8.5);
    transport.handlers.get('y')!(field('real', 103.5), 'old');
    expect(synced).toEqual(['real']);
    // with its field, it stays
    frames(session, 8.6, 20, (time) => {
      transport.states('old', 95 + time, 'old', true);
      transport.states('h2', 45 + time, 'old');
    });
    expect(restarts).toBe(1);
  });

  it('ranks a peer it reached only after settling by its own join time once those who came after it vouch for it, and a liar behind them all the same', () => {
    const { session, transport } = joined('n');
    // the room: 'old' leads, 's' came 50 s ago, 'h2' and 'h3' after it; this browser reaches all but 's' at once
    const room = (time: number, elders: boolean) => {
      transport.states('old', 100 + time, 'old', true, elders ? [] : undefined);
      transport.states('h2', 40 + time, 'old', false, elders ? ['old', 's'] : undefined);
      transport.states('h3', 30 + time, 'old', false, elders ? ['old', 's'] : undefined);
    };
    at(1);
    room(1, false);
    transport.handlers.get('y')!({ f: { k: 'field', t: 5, a: [], x: [] }, w: [], p: [], q: [], i: 0, n: 1, g: 101 }, 'old');
    frames(session, 1, 8, (time) => room(time, false));
    expect(session.rank()).toBe(3);
    // 's' is reached at 8 s: moved up to then, it would rank behind this browser
    frames(session, 8, 9, (time) => {
      room(time, false);
      transport.states('s', 50 + time, 'old');
      transport.states('liar', 1000 + time, 'old');
    });
    expect(session.rank()).toBe(3);
    // the others say 's' came before them, and nobody says so of the liar
    frames(session, 9, 12, (time) => {
      room(time, true);
      transport.states('s', 50 + time, 'old');
      transport.states('liar', 1000 + time, 'old');
    });
    expect(session.rank()).toBe(4);
    expect(session.joinedTime('s')).toBeLessThan(session.joinedTime('h2'));
    expect(session.joinedTime('liar')).toBeGreaterThan(0);
    expect(session.leadId).toBe('old');
  });

  it('gives up leading alone when the room it reached only after settling follows another', () => {
    const { session, transport } = joined('n');
    at(6.1);
    session.tick();
    expect(session.isLead).toBe(true);
    // the room's lead and another Host connect late: lined up behind it, until it sees whom they follow
    const room = (time: number) => {
      transport.states('a', 100 + time, 'a', true);
      transport.states('b', 50 + time, 'a');
    };
    frames(session, 7, 20, room);
    expect(session.leadId).toBe('a');
    expect(session.isLead).toBe(false);
  });

  it('follows the lead the others follow, also one it heard of only after settling', () => {
    const { session, transport } = joined('n');
    // only a peer that does not lead is reached while settling
    frames(session, 1, 6.5, (time) => transport.states('b', 50 + time, 'a'));
    frames(session, 6.5, 12, (time) => {
      transport.states('a', 100 + time, 'a', true);
      transport.states('b', 50 + time, 'a');
    });
    expect(session.leadId).toBe('a');
  });

  it("takes a ram of the battleship only from the lead that flies it, checked, and no faster than its budget", () => {
    const { transport, session } = joined('n');
    const rammed: string[] = [];
    session.onRam = (state) => rammed.push(state.id);
    at(1);
    transport.states('old', 100, 'old', true);
    transport.states('h2', 50, 'old');
    const ram = (id: string, from: string, extra = {}) => transport.handlers.get('br')!({ m: { id, b: 40, p: [0, 0, 0], v: [10, 0, 0], q: [0, 0, 0, 1], s: [0, 1, 0, 0], c: -1, ...extra }, n: 2 }, from);
    ram('7', 'h2');
    ram('8', 'old', { q: [0, 0, 0, 0] });
    ram('9', 'old');
    expect(rammed).toEqual(['9']);
    for (let i = 0; i < 200; i++) ram(`9.${i}`, 'old');
    expect(rammed.length).toBeLessThan(100);
  });

  it("takes a self-destruct only from the ship's own browser, with the field time it went off at to the millisecond", () => {
    const { transport, session } = joined('n');
    const heard: [string, number][] = [];
    session.onSelfDestruct = (ship, _position, at) => heard.push([ship, at]);
    const sd = (data: object, from: string) => transport.handlers.get('sd')!(data, from);
    sd({ s: 'p:h2', p: [1, 2, 3], t: 61.234 }, 'h2');
    sd({ s: 'p:h2', p: [1, 2, 3], t: 61.234 }, 'h3');
    for (const t of [undefined, -1, 'now', Infinity]) sd({ s: 'p:h2', p: [1, 2, 3], t }, 'h2');
    expect(heard).toEqual([['p:h2', 61.234]]);
    // what it sends: the field time to the millisecond, as the sender takes it itself
    session.sendSelfDestruct('p:n', [0, 0, 0], 61.2345678);
    expect(transport.sent.at(-1)).toEqual({ type: 'sd', data: { s: 'p:n', p: [0, 0, 0], t: 61.235 }, to: undefined });
  });

  it("takes a contact of the field's pieces only from the lead, checked, and no faster than its budget", () => {
    const { transport, session } = joined('n');
    const knocked: string[] = [];
    session.onKnock = (state) => knocked.push(state.id);
    at(1);
    transport.states('old', 100, 'old', true);
    transport.states('h2', 50, 'old');
    const knock = (id: string, from: string, extra = {}) => transport.handlers.get('fk')!({ m: { id, b: 40, p: [0, 0, 0], v: [10, 0, 0], q: [0, 0, 0, 1], s: [0, 1, 0, 0], c: -2, ...extra }, n: 2 }, from);
    knock('7', 'h2');
    knock('8', 'old', { c: -3 });
    knock('9', 'old');
    expect(knocked).toEqual(['9']);
    for (let i = 0; i < 200; i++) knock(`9.${i}`, 'old');
    expect(knocked.length).toBeLessThan(80);
  });

  it('hands the field again to a peer that starts over twice within seconds', () => {
    const { session, transport } = joined('n');
    let restarts = 0;
    session.onPeerRestart = () => restarts++;
    at(1);
    transport.states('a', 100);
    at(10);
    transport.states('a', 0.1);
    at(13);
    transport.states('a', 3.1);
    at(14);
    transport.states('a', 0.1);
    expect(restarts).toBe(2);
  });

  it('takes a state that comes late after a stall for no start over', () => {
    const { session, transport } = joined('n');
    let restarts = 0;
    session.onPeerRestart = () => restarts++;
    at(1);
    transport.states('a', 100);
    // its link stalls for three seconds, then what it sent meanwhile comes all at once
    at(5);
    for (const age of [100.1, 101, 102, 103]) transport.states('a', age);
    expect(restarts).toBe(0);
  });

  it('goes on leading a room of two when its only peer falls silent and speaks again; the younger one starts over when it was cut off', () => {
    // this browser came first; the other joins after it settled
    const { session, transport } = joined('n');
    let restarts = 0;
    session.onRestart = () => restarts++;
    frames(session, 0, 7, () => {});
    frames(session, 7, 10, (time) => transport.states('a', time - 7, 'n'));
    expect(session.isLead).toBe(true);
    // the other's uplink stalls for three seconds, then what it sent meanwhile comes all at once
    frames(session, 10, 13, () => {});
    at(13);
    for (const age of [3.1, 4, 5, 6]) transport.states('a', age, 'n');
    frames(session, 13, 20, (time) => transport.states('a', time - 7, 'n'));
    expect(restarts).toBe(0);
    expect(session.isLead).toBe(true);
    // the younger of two hears nothing from the older for three seconds: it was cut off, and starts over
    const younger = joined('y');
    let started = 0;
    younger.session.onRestart = () => started++;
    frames(younger.session, 0, 7, (time) => younger.transport.states('o', 100 + time, 'o', true));
    frames(younger.session, 7, 10, () => {});
    at(10);
    younger.transport.states('o', 110, 'o', true);
    expect(started).toBe(1);
  });

  it('takes every laser hit of a twin laser, sent as a 30 fps frame steps its shots and bunched by the network, and no more than it fires', () => {
    const { session, transport } = joined('n');
    const hits: string[] = [];
    session.onHit = (target) => hits.push(target);
    const fleet: number[] = [];
    session.onFleetHit = (zone) => fleet.push(zone);
    const hit = (from: string) => transport.handlers.get('h')!({ t: 'p:n', i: `p:${from}`, o: [0, 0, 0], d: [0, 0, 1] }, from);
    const laser = (from: string) => transport.handlers.get('bh')!({ z: 2, n: 1, i: `p:${from}`, c: 1 }, from);
    // a held trigger's shots are due every 0.09 s; a 30 fps shooter sends each with the frame after it
    const frame = 1 / 30;
    for (let shot = 1; shot <= 40; shot++) {
      at(10 + Math.ceil((shot * 0.09) / frame) * frame);
      hit('a');
      laser('a');
    }
    expect(hits).toHaveLength(40);
    expect(fleet).toHaveLength(40);
    // five shots held up by a lost packet arrive at once
    hits.length = 0;
    at(20);
    for (let k = 0; k < 5; k++) hit('b');
    expect(hits).toHaveLength(5);
    // a stream faster than a twin laser fires is held to its cadence, with a burst
    hits.length = 0;
    for (let k = 0; k < 40; k++) {
      at(30 + k * 0.05);
      hit('c');
    }
    expect(hits.length).toBeLessThanOrEqual(Math.ceil((39 * 0.05) / 0.09) + 6);
    expect(hits.length).toBeGreaterThanOrEqual(Math.floor((39 * 0.05) / 0.09));
  });

  it('gives a vote only to the first Hosts in the room, as many as the tournament has places', () => {
    const { session, transport } = joined('me');
    at(1);
    // eight peers came before this browser, a ninth after it
    for (let i = 0; i < 8; i++) transport.states(`p${i}`, 100 - i, 'p0');
    transport.states('late', 0.5, 'p0');
    expect(session.seated('p0')).toBe(true);
    expect(session.seated('p7')).toBe(true);
    expect(session.seated('me')).toBe(false);
    expect(session.seated('late')).toBe(false);
    expect(session.seated('stranger')).toBe(false);
  });
});

/** A Host's browser in a simulated room: from when it is there, from when its links to the other Hosts form, and when its link to one of them forms where that differs. */
type Host = { id: string; at: number; linkAt?: number; reach?: Record<string, number> };

/** A late peer claiming to have been here `age` seconds, with `sybils` more ids that say they follow it. */
type Attack = { at: number; age: number; sybils: number };

/**
 * Runs a room of real Sessions over a transport that delivers every message 30 ms later, each
 * browser ticking every 20 ms and sending its states when due (with a round clock while it elects
 * itself); an attacker's ids send scripted states through the same transport. Returns whom each
 * Host elects at the end, how often it started over and whose round clock it took last.
 */
function room(hosts: Host[], end: number, attack?: Attack) {
  const LATENCY = 0.03;
  const sessions = new Map<string, Session>();
  const handlers = new Map<string, Map<string, (data: unknown, from: string) => void>>();
  const scripted: string[] = [];
  const linked = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join('|');
  const queue: { at: number; to: string; type: string; data: unknown; from: string }[] = [];
  const restarts = new Map<string, number>();
  const rounds = new Map<string, string>();
  let now = 0;
  const peersOf = (self: string) => [...sessions.keys(), ...scripted].filter((peer) => peer !== self && linked.has(pair(peer, self)));
  const post = (from: string, type: string, data: unknown, to?: string) => {
    for (const peer of peersOf(from)) if (sessions.has(peer) && (to === undefined || to === peer)) queue.push({ at: now + LATENCY, to: peer, type, data: JSON.parse(JSON.stringify(data)), from });
  };
  const create = (self: string) => {
    const own = new Map<string, (data: unknown, from: string) => void>();
    handlers.set(self, own);
    const transport: Transport = {
      selfId: self,
      relayOff: null,
      send: (type, data, to) => post(self, type, data, to),
      on: (type, handler) => void own.set(type, handler),
      block() {},
      isBlocked: () => false,
      onPeerJoin() {},
      onPeerLeave() {},
      peers: () => peersOf(self),
      leave() {},
    };
    const session = new (Session as unknown as new (transport: Transport, room: string) => Session)(transport, 'room');
    // the field a lead hands a browser is not part of the election: it has one from the start, and again at once after a start over
    const synced = () => ((session as unknown as { synced: boolean }).synced = true);
    synced();
    session.onRestart = () => {
      restarts.set(self, (restarts.get(self) ?? 0) + 1);
      synced();
    };
    session.onStates = (_states, round, from) => {
      if (round && from !== self) rounds.set(self, from);
    };
    sessions.set(self, session);
  };
  const sybils = Array.from({ length: attack?.sybils ?? 0 }, (_, i) => `sy${i}`);
  for (let step = 0; step * 0.02 <= end; step++) {
    now = step * 0.02;
    at(now);
    for (const host of hosts) {
      if (now >= host.at && !sessions.has(host.id)) create(host.id);
      if (now < (host.linkAt ?? host.at)) continue;
      for (const other of hosts) {
        if (other.id === host.id || !sessions.has(other.id) || now < (other.linkAt ?? other.at) || now < (host.reach?.[other.id] ?? 0) || now < (other.reach?.[host.id] ?? 0)) continue;
        linked.add(pair(host.id, other.id));
      }
    }
    if (attack && now >= attack.at) {
      if (scripted.length === 0) scripted.push('za', ...sybils);
      for (const id of scripted) for (const host of sessions.keys()) linked.add(pair(id, host));
      if (step % 5 === 0) {
        const since = now - attack.at;
        post('za', 's', { s: [], g: attack.age + since, l: 'za', r: { id: 4, left: -60, field: now, c: 1 } });
        for (const id of sybils) post(id, 's', { s: [], g: since, l: 'za' });
      }
    }
    for (let i = 0; i < queue.length; ) {
      const message = queue[i];
      if (message.at > now + 1e-9) {
        i++;
        continue;
      }
      queue.splice(i, 1);
      handlers.get(message.to)?.get(message.type)?.(message.data, message.from);
    }
    for (const [self, session] of sessions) {
      session.tick();
      if (session.statesDue(now)) session.sendStates(now, [], session.leadId === self ? { id: 4, left: 200, field: now } : null);
    }
  }
  return [...sessions].map(([self, session]) => ({ self, lead: session.leadId, restarts: restarts.get(self) ?? 0, round: rounds.get(self) }));
}

const hostsOf = (n: number): Host[] => Array.from({ length: n }, (_, i) => ({ id: `h${String.fromCharCode(97 + i)}`, at: i }));

describe('the lead browser of a room of several', () => {
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => vi.restoreAllMocks());

  it("is never a late peer whose group of late ids is smaller than the room, or as large and claiming to be younger, whatever age it claims; a larger group takes it", () => {
    // the room: its lead and the Hosts that follow it; the attacker's group: its lead and the ids that follow it
    for (const [hosts, sybils, age] of [
      [3, 0, 1e6],
      [3, 1, 1e6],
      [3, 2, 0],
      [5, 3, 1e6],
      [5, 4, 0],
    ] as const) {
      for (const host of room(hostsOf(hosts), 25, { at: 10, age, sybils })) {
        expect(host.lead, `${hosts} Hosts, ${sybils} more ids, age ${age}`).toBe('ha');
        expect(host.restarts).toBe(0);
        if (host.self !== 'ha') expect(host.round).toBe('ha');
      }
    }
    // as large and claiming to be older, or larger: two groups that met late, and the room follows the other's lead
    for (const [hosts, sybils, age] of [
      [3, 2, 1e6],
      [3, 3, 0],
    ] as const) {
      for (const host of room(hostsOf(hosts), 30, { at: 10, age, sybils })) expect(host.lead, `${hosts} Hosts, ${sybils} more ids, age ${age}`).toBe('za');
    }
  });

  it("is the room creator's, whom every later Host follows, against a group of late ids smaller than the room, or as large and younger", () => {
    for (const [hosts, sybils] of [
      [[0, 10], 0],
      [[0, 10], 1],
      [[0, 10, 12], 1],
      [[0, 10, 12], 2],
    ] as const) {
      const seats = hosts.map((time, i) => ({ id: `h${String.fromCharCode(97 + i)}`, at: time }));
      for (const host of room(seats, 40, { at: 22, age: 0, sybils })) {
        expect(host.lead, `Hosts at ${hosts.join(', ')} s, ${sybils} more ids`).toBe('ha');
        expect(host.restarts).toBe(0);
      }
    }
  });

  it('is one for two groups that reached each other only late: the larger leads, of two alike the older, whatever their ids', () => {
    // a room settles; a group comes later, its Hosts some seconds apart and linked to each other at
    // once, but to the room only from `reach` on (a partial mesh): two leads until they meet
    const seat = (id: string, time: number, reach?: Record<string, number>): Host => ({ id, at: time, reach });
    const late = (ids: string[], times: number[], reach: Record<string, number>) => ids.map((id, i) => seat(id, times[i], reach));
    for (const [name, hosts, lead, end] of [
      ['three Hosts, then two', [...hostsOf(3), ...late(['xa', 'xb'], [10, 20], { ha: 30, hb: 35, hc: 40 })], 'ha', 65],
      ['three Hosts, then two of lower ids', [...hostsOf(3), ...late(['aa', 'ab'], [10, 20], { ha: 30, hb: 35, hc: 40 })], 'ha', 65],
      ['two Hosts, then three', [...hostsOf(2), ...late(['aa', 'ab', 'ac'], [10, 17, 24], { ha: 34, hb: 40 })], 'aa', 65],
      ['the creator and one Host, then two', [seat('ha', 0), seat('hb', 10), ...late(['aa', 'ab'], [20, 30], { ha: 40, hb: 44 })], 'ha', 65],
      // two creators half a second apart, each with a Host that came later: as two that joined at once, the lower id
      ['two creators', [seat('ha', 0, { ga: 25, gb: 25 }), seat('hb', 10, { ga: 25, gb: 25 }), seat('ga', 0.5), seat('gb', 10.5)], 'ga', 50],
    ] as const) {
      for (const host of room([...hosts], end)) {
        expect(host.lead, `${name}: ${host.self}`).toBe(lead);
        if (host.self !== lead) expect(host.round, `${name}: ${host.self}`).toBe(lead);
        // the group that leads plays on; each of the other starts over at most once to take its world
        expect(host.restarts, `${name}: ${host.self}`).toBeLessThanOrEqual(host.self[0] === lead[0] ? 0 : 1);
      }
    }
  });

  it('is the one the room follows', () => {
    for (const host of room(hostsOf(3), 25)) expect(host.lead).toBe('ha');
  });

  it("is the running room's for a browser that settled alone and reached it only later, whatever its id", () => {
    const hosts = [...hostsOf(3), { id: 'aa', at: 3, linkAt: 14 }];
    for (const host of room(hosts, 30)) {
      expect(host.lead).toBe('ha');
      if (host.self !== 'ha') expect(host.round).toBe('ha');
    }
    // reaching the room's lead last, after the Hosts that follow it, it still follows that lead
    const lastToLead = [...hostsOf(3), { id: 'aa', at: 3, linkAt: 14, reach: { ha: 17 } }];
    for (const host of room(lastToLead, 35)) {
      expect(host.lead).toBe('ha');
      if (host.self !== 'ha') expect(host.round).toBe('ha');
    }
  });
});

describe('the ping to a peer', () => {
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => vi.restoreAllMocks());

  it('answers a peer\'s ping with a pong naming the same number', () => {
    const { transport } = joined('me');
    transport.handlers.get('pi')!({ n: 3 }, 'a');
    expect(transport.sent).toEqual([{ type: 'po', data: { n: 3 }, to: 'a' }]);
  });

  it('answers no ping without a number within range, and sends no pong for it', () => {
    const { transport } = joined('me');
    for (const bad of [{ n: 'nope' }, { n: -1 }, {}]) transport.handlers.get('pi')!(bad, 'a');
    expect(transport.sent.filter((m) => m.type === 'po')).toEqual([]);
  });

  it('answers a peer\'s pings only up to the rate limit', () => {
    const { transport } = joined('me');
    for (let i = 0; i < 10; i++) transport.handlers.get('pi')!({ n: i }, 'a');
    const pongs = transport.sent.filter((m) => m.type === 'po');
    expect(pongs.length).toBeGreaterThan(0);
    expect(pongs.length).toBeLessThan(10);
  });

  it('times the round trip from a sent ping to its matching pong, in milliseconds', () => {
    const { session, transport } = joined('me');
    transport.connected.push('a');
    at(1);
    session.tick(); // pings every peer once a round (see PING_INTERVAL)
    expect(session.pingTo('a')).toBeNull();
    const ping = transport.sent.find((m) => m.type === 'pi' && m.to === 'a')!;
    at(1.042);
    transport.handlers.get('po')!({ n: (ping.data as { n: number }).n }, 'a');
    expect(session.pingTo('a')).toBeCloseTo(42, 0);
  });

  it('ignores a pong that answers an older ping than the one outstanding', () => {
    const { session, transport } = joined('me');
    transport.connected.push('a');
    at(1);
    session.tick(); // sends the first ping, number 1
    at(2);
    session.tick(); // sends a fresh one, number 2; number 1 is no longer outstanding
    transport.handlers.get('po')!({ n: 1 }, 'a');
    expect(session.pingTo('a')).toBeNull();
  });
});

describe('the peer that runs a ship', () => {
  it("is read from a Host's id and from a bot's whose number is one of the lead's places", () => {
    expect(ownerOf('p:abc')).toBe('abc');
    for (let n = 0; n < TOURNAMENT_SIZE; n++) expect(ownerOf(`b:abc:${n}`)).toBe('abc');
  });

  it('is nobody for a bot numbered beyond the places, with a leading zero, or for any other id', () => {
    for (const id of [`b:abc:${TOURNAMENT_SIZE}`, 'b:abc:123456789', 'b:abc:01', 'b:abc:', 'b:abc:-1', 'b:abc:1.5', 'x:abc', 'p:a b', 'bot0', 'me']) expect(ownerOf(id)).toBeNull();
  });
});

describe("a clone's death", () => {
  it('carries what the clone held as it died, and is refused without it', () => {
    const owner = joined('abc');
    const peer = joined('zzz');
    owner.session.sendDestroyed('p:abc', null, 2, [0, 0, 0], [0, 0, 0], false, false, packItems(false, 0, true));
    const sent = owner.transport.sent.find((m) => m.type === 'x')!;
    const heard: number[] = [];
    peer.session.onDestroyed = (_victim, _killer, _deaths, _p, _u, _nova, _blast, held) => heard.push(held);
    peer.transport.handlers.get('x')!(sent.data, 'abc');
    expect(heard).toEqual([packItems(false, 0, true)]);
    expect(unpackItems(heard[0])).toMatchObject({ twin: false, plating: 0, nova: true });
    const { it: _held, ...without } = sent.data as Record<string, unknown>;
    peer.transport.handlers.get('x')!({ ...without, de: 3 }, 'abc');
    peer.transport.handlers.get('x')!({ ...without, de: 3, it: HELD_MAX + 1 }, 'abc');
    expect(heard).toHaveLength(1);
  });
});

describe("a newcomer's snapshot", () => {
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => vi.restoreAllMocks());

  /** The bytes of a message as Trystero sends it: its JSON, type and data together, in UTF-8. */
  const bytes = (message: { type: string; data: unknown }) => new TextEncoder().encode(JSON.stringify({ t: message.type, d: message.data })).length;
  /** A number as long as JSON writes one: a sign and 17 digits. */
  const long = (k: number) => -(1234.5678901234567 + k / 7);
  /** The most wreckage, probes and probes taken the checks let through (see validate), with ids and numbers as long as the game writes them. */
  const wrecks = Array.from({ length: 100 }, (_, k) => ({ id: `b:abcdefghijklmnopqrst:7.${100 + k}.${k % 10}`, p: [-999999, -999999, -999999], v: [-99999, -99999, -99999], g: 12345.67 }));
  const probes = Array.from({ length: 64 }, (_, k) => ({ i: `r123.${k}`, k: 'overdrive' as const, p: [-999999, -999999, -999999], v: [-99999, -99999, -99999], u: 123.4, x: 4294967295 }));
  const taken = Array.from({ length: 200 }, (_, k) => `b:abcdefghijklmnopqrst:${k}`);

  /** The snapshot a lead sends: every message it hands the transport for the newcomer, through the wire. */
  function sent(field: FieldState) {
    // the lead came 100 s before the newcomer
    const now = clock;
    at(-99);
    const lead = joined('old');
    clock = now;
    lead.session.sendSync('n', field, wrecks, taken, probes);
    return lead.transport.sent.map((m) => ({ ...m, data: JSON.parse(JSON.stringify(m.data)) as unknown }));
  }

  /** A newcomer that follows the lead 'old' and takes its field. */
  function newcomer() {
    const { session, transport } = joined('n');
    const synced: FieldState[] = [];
    session.onSync = (field, w, p, q) => {
      synced.push(field);
      expect([w, p, q]).toEqual([wrecks, taken, probes]);
    };
    at(1);
    transport.states('old', 100, 'old', true);
    transport.states('h2', 50, 'old');
    return { session, transport, synced };
  }

  /** A field's lists in one order, to compare a snapshot joined from its parts with the whole. */
  const sorted = (field: FieldState) => {
    const by = <T>(list: readonly T[] = []) => [...list].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    return { k: field.k, t: field.t, a: by(field.a), x: by(field.x), d: by(field.d), m: by(field.m) };
  };

  /** The Rings broken at `at` as far as `generations` go, every piece left knocked. */
  function broken(at: number, generations: number) {
    const field = testField();
    field.generate(arenaById('rings')!.layout);
    field.setClock(at);
    for (let pass = 0; pass < generations; pass++) for (const a of [...field.asteroids.values()]) if (!a.solid) field.shatter(a.id, at - 10 + pass * 7.777);
    for (const a of field.asteroids.values()) {
      a.shovedBy = KNOCKED;
      a.hitPoints = 123.456;
    }
    return field;
  }

  it('goes in parts under half of what a message may hold, for the Rings broken to their last pieces and every one of them knocked, and is the whole field joined', () => {
    const state = broken(1000.123, MAX_GENERATION).snapshot();
    // the whole as one message: far beyond the bound
    expect(bytes({ type: 'y', data: { f: state, w: wrecks, p: taken, q: probes, g: 100.123 } })).toBeGreaterThan(4 * MAX_MESSAGE_BYTES);
    const messages = sent(state);
    for (const message of messages) expect(bytes(message)).toBeLessThan(MAX_MESSAGE_BYTES / 2);
    // the parts in any order make the snapshot
    const { transport, synced } = newcomer();
    for (const message of [...messages].reverse()) transport.handlers.get('y')!(message.data, 'old');
    expect(synced).toHaveLength(1);
    expect(sorted(synced[0])).toEqual(sorted(JSON.parse(JSON.stringify(state)) as FieldState));
  });

  it('goes in parts under half of what a message may hold with every list of the field at the bound of its check', () => {
    const roots = Array.from({ length: MAX_ROOTS }, (_, r) => `${100 + r}`);
    const family = (root: string) => [root, ...[0, 1, 2].flatMap((i) => [`${root}.${i}`, ...[0, 1, 2].map((j) => `${root}.${i}.${j}`)])];
    const ids = roots.flatMap(family);
    expect(ids).toHaveLength(MAX_ROOTS * MAX_FAMILY);
    const state: FieldState = {
      k: 'rings',
      t: 7199.877123,
      a: ids.map((id, k) => ({ id, hp: 123.456, b: 1234567.123 + k })),
      x: ids.map((id, k) => ({ id, b: 1234567.123 + k })),
      d: ids,
      m: ids.map((id, k) => ({ id, b: 1234567.123, p: [long(k), long(k), long(k)], v: [long(k), long(k), long(k)], q: [0.12345678901234567, -0.12345678901234567, 0.12345678901234567, -0.9701425001453319], s: [0.12345678901234567, -0.12345678901234567, 0.9846153846153847, 1.2345678901234567], c: KNOCKED })),
    };
    const messages = sent(state);
    for (const message of messages) expect(bytes(message)).toBeLessThan(MAX_MESSAGE_BYTES / 2);
    const { transport, synced } = newcomer();
    for (const message of messages) transport.handlers.get('y')!(message.data, 'old');
    expect(synced).toHaveLength(1);
    expect(sorted(synced[0])).toEqual(sorted(state));
  });

  it('goes to a peer at most once at a time: a new one gives up what of the last still waits, and a peer that leaves takes none', () => {
    const state = broken(50, 1).snapshot();
    at(-99);
    const { session, transport } = joined('old');
    at(1);
    const of = (to: string) => transport.sent.filter((m) => m.type === 'y' && m.to === to);
    session.sendSync('n', state, [], [], []);
    session.sendSync('m', state, [], [], []);
    const first = of('n');
    expect(first.length).toBeGreaterThan(1);
    for (const m of first) expect(m.signal?.aborted).toBe(false);
    // the peer starts over, twice: each snapshot gives up the one before it, never another peer's
    session.sendSync('n', state, [], [], []);
    session.sendSync('n', state, [], [], []);
    const second = of('n').slice(first.length, 2 * first.length);
    const third = of('n').slice(2 * first.length);
    expect(third).toHaveLength(first.length);
    for (const m of [...first, ...second]) expect(m.signal?.aborted).toBe(true);
    for (const m of [...third, ...of('m')]) expect(m.signal?.aborted).toBe(false);
    // the peer leaves: what still waits for it is given up
    transport.left('n');
    for (const m of third) expect(m.signal?.aborted).toBe(true);
    for (const m of of('m')) expect(m.signal?.aborted).toBe(false);
  });

  it('is taken only once every part came: with one missing the newcomer starts over, and takes the field the lead sends it then', () => {
    const field = broken(50, 1);
    const first = sent(field.snapshot());
    expect(first.length).toBeGreaterThan(2);
    const { session, transport, synced } = newcomer();
    let restarts = 0;
    session.onRestart = () => restarts++;
    for (const message of first.slice(1)) transport.handlers.get('y')!(message.data, 'old');
    expect(synced).toEqual([]);
    frames(session, 1.1, 7.5, (time) => transport.states('old', 99 + time, 'old', true));
    expect(restarts).toBe(1);
    // the part that was missing, of the snapshot it gave up, makes no field
    transport.handlers.get('y')!(first[0].data, 'old');
    expect(synced).toEqual([]);
    // the lead sends the field again, of a later field time; a part of the old one among it is not mixed in
    field.setClock(57);
    const again = sent(field.snapshot());
    transport.handlers.get('y')!(first[1].data, 'old');
    for (const message of again) transport.handlers.get('y')!(message.data, 'old');
    expect(synced).toHaveLength(1);
    expect(synced[0].t).toBe(57);
    expect(sorted(synced[0])).toEqual(sorted(JSON.parse(JSON.stringify(field.snapshot())) as FieldState));
  });

  it('is taken whole when its parts come slowly but steadily, longer than the time to take one', () => {
    const field = broken(50, 1);
    const messages = sent(field.snapshot());
    expect(messages.length).toBeGreaterThan(2);
    const { session, transport, synced } = newcomer();
    let restarts = 0;
    session.onRestart = () => restarts++;
    // a part every 4 s on a slow link: the whole takes far longer than 6 s
    let next = 0;
    frames(session, 1.1, 1.1 + 4 * messages.length + 1, (time) => {
      transport.states('old', 99 + time, 'old', true);
      if (next < messages.length && time >= 1.1 + 4 * next) transport.handlers.get('y')!(messages[next++].data, 'old');
    });
    expect(restarts).toBe(0);
    expect(synced).toHaveLength(1);
  });

  it('is not taken from a part that fails its check, nor from a first part without the wreckage and probes', () => {
    const { transport, synced } = newcomer();
    const part = { f: { k: 'rings', t: 5, a: [], x: [] }, g: 100.1 };
    for (const bad of [{ i: 0, n: 0 }, { i: 1, n: 1 }, { i: -1, n: 2 }, { i: 0.5, n: 2 }, { i: 0, n: 65 }, { n: 1 }]) transport.handlers.get('y')!({ ...part, w: wrecks, p: taken, q: probes, ...bad }, 'old');
    transport.handlers.get('y')!({ ...part, i: 0, n: 1 }, 'old');
    expect(synced).toEqual([]);
    // and a good one is
    transport.handlers.get('y')!({ ...part, i: 0, n: 1, w: wrecks, p: taken, q: probes }, 'old');
    expect(synced).toHaveLength(1);
  });
});

describe('the ships a lead browser names', () => {
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => vi.restoreAllMocks());

  /** A ship's state with its name and type, as a lead sends it for a ship first seen. */
  const named = (id: string) => ({ id, n: 'Kessler', k: 'human', s: 0, ki: 0, de: 0, g: 0, fi: -1, it: 0, lo: 0, co: 0, to: 0, p: [0, 10, 0], v: [0, 0, 0], q: [0, 0, 0, 1], w: [0, 0, 0], th: 0, a: true, h: 100, dr: 0, tr: 0, pr: 0 });

  /** A follower's online layer over a real session, the game stubbed as far as remote ships go: the ships it made and those it holds. */
  function follower() {
    const { session, transport } = joined('me');
    // the field taken: this browser does not start over for want of one
    Object.assign(session, { synced: true });
    let ships: Ship[] = [];
    const made: string[] = [];
    const game = {
      roundId: 1,
      time: 0,
      finishGates: 12,
      allShips: () => ships,
      ownedShips: () => [],
      addRemoteShip(state: ShipState, owner: string) {
        const ship = { id: state.id, name: state.n, owner, alive: false, team: -1, root: { visible: false }, flight: { position: new THREE.Vector3(), velocity: new THREE.Vector3() }, applyState() {} } as unknown as Ship;
        ships.push(ship);
        made.push(state.id);
        return ship;
      },
      removeShip: (ship: Ship) => void (ships = ships.filter((s) => s !== ship)),
      setBotCount() {},
      syncRound() {},
      spectate() {},
      raceSeconds: () => 10,
      roundSeconds: () => 10,
    } as unknown as OnlineGame;
    const online = new Online(session, game, true);
    const tracks = () => (online as unknown as { plausible: { tracks: Map<string, unknown> } }).plausible.tracks.size;
    const bots = () => ships.filter((ship) => ship.id.startsWith('b:')).length;
    /** The lead 'L', here 300 s before this browser, sends its Host's ship and the bots given. */
    const lead = (time: number, ids: string[]) => {
      if (!transport.connected.includes('L')) transport.connected.push('L');
      at(time);
      transport.handlers.get('s')!({ s: [named('p:L'), ...ids.map(named)], r: null, g: 300 + time }, 'L');
    };
    return { session, lead, made, tracks, bots };
  }

  it("are no more bots than the tournament's places, however many fresh ids it sends", () => {
    const { session, lead, made, tracks, bots } = follower();
    for (let time = 0; time < 6; time += 0.1) {
      lead(time, []);
      session.tick();
    }
    expect(session.leadId).toBe('L');
    // 30 messages a second for 40 s, each with seven bots never named before
    let n = 0;
    for (let k = 0; k < 1200; k++) {
      lead(6 + k / 30, Array.from({ length: 7 }, () => `b:L:${n++}`));
      if (k % 30 === 0) session.tick();
    }
    expect(new Set(made.filter((id) => id.startsWith('b:'))).size).toBeLessThanOrEqual(TOURNAMENT_SIZE);
    expect(bots()).toBeLessThanOrEqual(TOURNAMENT_SIZE);
    expect(tracks()).toBeLessThanOrEqual(TOURNAMENT_SIZE + 1);
  });

  it("are every bot of an honest lead's places", () => {
    const { session, lead, bots } = follower();
    for (let time = 0; time < 6; time += 0.1) {
      lead(time, Array.from({ length: TOURNAMENT_SIZE - 1 }, (_, i) => `b:L:${i}`));
      session.tick();
    }
    expect(session.leadId).toBe('L');
    expect(bots()).toBe(TOURNAMENT_SIZE - 1);
  });
});
