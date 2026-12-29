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
import type { Witness } from './receipt';
import { HELD_MAX, packItems, unpackItems } from '../game/items';
import { ONLINE_LOAD } from '../game/torpedoes';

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
  /** The session's word that a peer's link came, to hand it a join. */
  came: (peer: string) => void = () => {};
  onPeerJoin(handler: (id: string) => void) {
    this.came = handler;
  }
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
    // a step through the programme names no title
    expect(heard({ d: { o: -2, f: 3 } })).toMatchObject({ d: { o: -2, f: 3 } });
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

  it('sees a start over it slept through, whatever the age the peer has reached since', () => {
    const { session, transport } = joined('n');
    let restarts = 0;
    session.onPeerRestart = () => restarts++;
    at(1);
    transport.states('a', 5);
    // this browser's network is gone; meanwhile the peer starts over, and is older than it was when they meet again
    transport.left('a');
    at(100);
    transport.states('a', 40);
    expect(restarts).toBe(1);
    // a link that only broke off and came back is no start over
    transport.left('a');
    at(120);
    transport.states('a', 60);
    expect(restarts).toBe(1);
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

  it('starts over when it was cut off from a room of several, though their links come back one by one', () => {
    // this browser came first and leads two others; its own link fails for eleven seconds
    const { session, transport } = joined('n');
    let restarts = 0;
    session.onRestart = () => restarts++;
    const speak = (time: number, ...peers: string[]) => peers.forEach((peer) => transport.states(peer, time - 7, 'n'));
    frames(session, 0, 7, () => {});
    frames(session, 7, 15, (time) => speak(time, 'a', 'b'));
    expect(session.isLead).toBe(true);
    transport.connected.length = 0;
    frames(session, 15, 26, () => {});
    // the first of them is back alone: it was not the only one there was
    at(26);
    speak(26, 'a');
    expect(restarts).toBe(1);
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

/** Who gets a receipt of the server (see net/receipt), and the delay of its answer (s); an attacker's ids get theirs as they come. */
type Given = { to(id: string): boolean; delay?: number };
/** The server's clock is far off every browser's. */
const SERVER_ZERO = 9e11;
const signature = (id: string, t: number) => `${id} at ${t}`;

/** The receipts of a simulated browser that asked at `asked` (s). */
function witnessOf(id: string, asked: number, { to, delay = 0.1 }: Given): Witness {
  const t = SERVER_ZERO + Math.round((asked + delay / 2) * 1000);
  return {
    own: to(id) ? { t, s: signature(id, t), asked, at: asked + delay } : null,
    again() {},
    check: (peer, receipt, then) => {
      then(receipt.s === signature(peer, receipt.t) ? receipt.t : null);
    },
  };
}

/**
 * Runs a room of real Sessions over a transport that delivers every message 30 ms later, each
 * browser ticking every 20 ms and sending its states when due (with a round clock while it elects
 * itself); an attacker's ids send scripted states through the same transport. Returns whom each
 * Host elects at the end, how often it started over and whose round clock it took last.
 */
function room(hosts: Host[], end: number, attack?: Attack, given?: Given, { fieldFromLead = false, hidden }: { fieldFromLead?: boolean; hidden?: { id: string; from: number; to: number } } = {}) {
  const LATENCY = 0.03;
  const sessions = new Map<string, Session>();
  const handlers = new Map<string, Map<string, (data: unknown, from: string) => void>>();
  const scripted: string[] = [];
  const linked = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join('|');
  const came = new Map<string, (peer: string) => void>();
  const link = (a: string, b: string) => {
    if (linked.has(pair(a, b))) return;
    linked.add(pair(a, b));
    came.get(a)?.(b);
    came.get(b)?.(a);
  };
  const queue: { at: number; to: string; type: string; data: unknown; from: string }[] = [];
  const restarts = new Map<string, number>();
  const rounds = new Map<string, string>();
  const unreachable = new Map<string, number>();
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
      onPeerJoin: (handler) => void came.set(self, handler),
      onPeerLeave() {},
      peers: () => peersOf(self),
      leave() {},
    };
    const session = new (Session as unknown as new (transport: Transport, room: string, witness: Witness | null) => Session)(transport, 'room', given ? witnessOf(self, now, given) : null);
    // the field a lead hands a browser is not part of the election: it has one from the start, and again at once after a start over
    const synced = () => ((session as unknown as { synced: boolean }).synced = true);
    if (!fieldFromLead || self === hosts[0].id) synced();
    session.onUnreachable = () => void unreachable.set(self, now);
    session.onRestart = () => {
      restarts.set(self, (restarts.get(self) ?? 0) + 1);
      if (!fieldFromLead) synced();
    };
    session.onStates = (_states, round, from) => {
      if (round && from !== self) {
        rounds.set(self, from);
        // the lead's field, where this browser follows it
        if (fieldFromLead && from === session.leadId) synced();
      }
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
        link(host.id, other.id);
      }
    }
    if (attack && now >= attack.at) {
      if (scripted.length === 0) scripted.push('za', ...sybils);
      for (const id of scripted) for (const host of sessions.keys()) link(id, host);
      if (given && step % 50 === 0) {
        for (const id of scripted) {
          const t = SERVER_ZERO + Math.round(attack.at * 1000);
          // the truth, and besides it an older time under the same signature
          post(id, 'rc', { t: 1, s: signature(id, t) });
          if (given.to(id)) post(id, 'rc', { t, s: signature(id, t) });
        }
      }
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
      if (self === hidden?.id && now >= hidden.from && now < hidden.to) continue;
      session.tick();
      if (session.statesDue(now)) session.sendStates(now, [], session.leadId === self ? { id: 4, left: 200, field: now } : null);
    }
  }
  return [...sessions].map(([self, session]) => ({ self, lead: session.leadId, restarts: restarts.get(self) ?? 0, round: rounds.get(self), unreachable: unreachable.get(self) }));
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

describe("the lead browser of a room with the server's receipts", () => {
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => vi.restoreAllMocks());
  const all: Given = { to: () => true };

  it('is never one that came later, however many ids it brings and whatever age it claims, with receipts or without', () => {
    for (const to of [() => true, (id: string) => id.startsWith('h')]) {
      for (const [hosts, sybils] of [
        [1, 6],
        [2, 1],
        [3, 2],
        [3, 7],
      ]) {
        for (const age of [0, 1e6]) {
          for (const host of room(hostsOf(hosts), 25, { at: 10, age, sybils }, { to })) {
            expect(host.lead, `${hosts} Hosts, ${sybils} more ids, age ${age}`).toBe('ha');
            expect(host.restarts).toBe(0);
          }
        }
      }
    }
  });

  it('is the one the oldest follows, where the oldest gave the lead away before a newcomer without a receipt came', () => {
    const hosts = [...hostsOf(2), { id: 'hz', at: 30 }];
    for (const host of room(hosts, 80, undefined, { to: (id) => id !== 'hz' }, { fieldFromLead: true, hidden: { id: 'ha', from: 12, to: 16 } })) {
      expect(host.lead, host.self).toBe('hb');
      if (host.self !== 'hb') expect(host.round, host.self).toBe('hb');
      expect(host.unreachable, host.self).toBeUndefined();
      if (host.self === 'hz') expect(host.restarts).toBeLessThanOrEqual(1);
    }
  });

  it('is no other for a browser without a link to it: its Host is told, and it starts nothing over in the meantime', () => {
    for (const given of [all, undefined]) {
      const hosts = [...hostsOf(2), { id: 'hz', at: 12, reach: { ha: Infinity } }];
      const [ha, hb, hz] = room(hosts, 60, undefined, given, { fieldFromLead: true });
      expect([ha.lead, hb.lead]).toEqual(['ha', 'ha']);
      expect([ha.unreachable, hb.unreachable]).toEqual([undefined, undefined]);
      expect(hz.lead).toBe('hb');
      expect(hz.restarts).toBe(0);
      expect(hz.unreachable).toBeGreaterThan(30);
      expect(hz.unreachable).toBeLessThan(45);
    }
  });

  it('is the first also for a newcomer that hears the liars while it settles', () => {
    for (const host of room([...hostsOf(2), { id: 'hz', at: 12 }], 30, { at: 10, age: 1e6, sybils: 5 }, all)) expect(host.lead, host.self).toBe('ha');
  });

  it('is the oldest of two groups that met late, however large the other, and only the younger group starts over, once', () => {
    const late = (id: string, at: number): Host => ({ id, at, reach: { ha: 34, hb: 38 } });
    for (const host of room([...hostsOf(2), late('aa', 10), late('ab', 17), late('ac', 24)], 70, undefined, all)) {
      expect(host.lead, host.self).toBe('ha');
      if (host.self !== 'ha') expect(host.round, host.self).toBe('ha');
      expect(host.restarts, host.self).toBe(host.self[0] === 'a' ? 1 : 0);
    }
  });

  it('is told apart by the receipts where two came within a second, and stays through a slow answer of the server', () => {
    for (const delay of [0.05, 3]) {
      const hosts = [{ id: 'hz', at: 0 }, { id: 'ha', at: 0.4 }, { id: 'hb', at: 5 }];
      for (const host of room(hosts, 25, undefined, { to: () => true, delay })) {
        expect(host.lead, `${host.self}, ${delay} s`).toBe('hz');
        expect(host.restarts).toBe(0);
      }
    }
  });

  it('has a receipt where some have none', () => {
    for (const host of room(hostsOf(3), 30, undefined, { to: (id) => id !== 'ha' })) expect(host.lead, host.self).toBe('hb');
  });

  /** A session with a receipt from second 0, in a room it settled in. */
  function alone(self: string) {
    const transport = new FakeTransport(self);
    const witness = { ...witnessOf(self, 0, all), again: vi.fn() };
    const session = new (Session as unknown as new (transport: Transport, room: string, witness: Witness) => Session)(transport, 'room', witness);
    const show = (peer: string, time: number) => transport.handlers.get('rc')!({ t: SERVER_ZERO + time * 1000, s: signature(peer, SERVER_ZERO + time * 1000) }, peer);
    return { session, transport, witness, show };
  }

  it('steps back for the lower id where two started over at once and each takes the other for the later', () => {
    for (const [self, other, steps] of [['n', 'a', 1], ['a', 'n', 0]] as const) {
      const { session, transport, show } = alone(self);
      const inner = session as unknown as { synced: boolean; restart(): void };
      let restarts = 0;
      // the field is not part of this: it has one at once
      session.onRestart = () => {
        restarts++;
        inner.synced = true;
      };
      inner.synced = true;
      frames(session, 0, 10, () => {});
      transport.connected.push(other);
      show(other, 5);
      frames(session, 10, 24, (time) => transport.states(other, time - 5, self));
      // both stalled: this browser starts over at 24 s, the other a moment after it, and leads too
      at(24);
      inner.restart();
      restarts = 0;
      frames(session, 24.1, 32, (time) => transport.states(other, time - 24.05, other, time > 29));
      expect(restarts, self).toBe(steps);
    }
  });

  it("holds a peer's field until its receipt is checked, and takes it once the receipt makes that peer the lead", () => {
    for (const forged of [false, true]) {
      const { session, transport, witness } = alone('n');
      const checks: ((time: number | null) => void)[] = [];
      witness.check = (_peer, _receipt, then) => void checks.push(then);
      const synced = vi.fn();
      session.onSync = synced;
      const field = testField();
      field.generate(arenaById('rings')!.layout);
      at(1);
      transport.connected.push('old');
      const t = SERVER_ZERO - 100_000;
      transport.handlers.get('rc')!({ t, s: signature('old', t) }, 'old');
      transport.handlers.get('y')!({ g: 101, n: 1, i: 0, f: field.snapshot(), w: [], p: [], q: [] }, 'old');
      expect(synced).not.toHaveBeenCalled();
      checks[0](forged ? null : t);
      expect(synced).toHaveBeenCalledTimes(forged ? 0 : 1);
    }
  });

  it('counts a peer that started over from then on, and by its receipt again once an earlier message was only late', () => {
    const { session, transport, show } = alone('me');
    at(20);
    transport.connected.push('p');
    show('p', 10);
    transport.states('p', 10);
    expect(session.joinedTime('p')).toBeCloseTo(10, 0);
    at(30);
    transport.states('p', 1);
    expect(session.joinedTime('p')).toBeCloseTo(29, 5);
    // an age beyond the receipt's counts for nothing
    at(31);
    transport.states('p', 1e6);
    expect(session.joinedTime('p')).toBeCloseTo(10, 0);
    // first heard with a message two seconds late
    transport.connected.push('q');
    show('q', 25);
    at(33);
    transport.states('q', 6);
    expect(session.joinedTime('q')).toBeCloseTo(27, 5);
    at(34);
    transport.states('q', 9);
    expect(session.joinedTime('q')).toBeCloseTo(25, 0);
  });

  it('shows its receipt to every newcomer, takes one a peer and no broken one, and asks again after 5 s, then after twice as long each time up to a minute', () => {
    const { session, transport, witness, show } = alone('me');
    transport.came('p');
    expect(transport.sent.at(-1)).toMatchObject({ type: 'rc', to: 'p' });
    transport.connected.push('p');
    at(10);
    for (const broken of [null, {}, { t: 1.5, s: '' }, { t: -1, s: '' }, { t: 5, s: 7 }]) transport.handlers.get('rc')!(broken, 'p');
    show('p', 8);
    at(20);
    show('p', 1);
    expect(session.joinedTime('p')).toBeCloseTo(8, 0);
    const asked: number[] = [];
    witness.again.mockImplementation(() => void asked.push(now));
    let now = 0;
    for (now = 20; now <= 260; now++) {
      at(now);
      session.tick();
    }
    expect(asked).toEqual([20, 30, 50, 90, 150, 210]);
    witness.again.mock.calls[0][0]();
    expect(transport.sent.at(-1)).toMatchObject({ type: 'rc', to: undefined });
    expect(session.joinedTime(null)).toBe(Infinity);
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
    transport.handlers.get('y')!({ ...part, i: 0, n: 1, w: wrecks, p: taken, q: probes, g: -1 }, 'old');
    expect(synced).toEqual([]);
    // and a good one is
    transport.handlers.get('y')!({ ...part, i: 0, n: 1, w: wrecks, p: taken, q: probes }, 'old');
    expect(synced).toHaveLength(1);
  });

  it('is not taken when its parts, each within its bounds, join into more breaks than a field has pieces', () => {
    const { transport, synced } = newcomer();
    const breaks = (part: number) => Array.from({ length: (MAX_ROOTS * MAX_FAMILY * 2) / 3 }, (_, k) => ({ id: `${part}${k}`, b: 1 }));
    for (const i of [0, 1]) transport.handlers.get('y')!({ f: { k: 'rings', t: 5, a: [], x: breaks(i) }, g: 100.1, i, n: 2, ...(i === 0 && { w: wrecks, p: taken, q: probes }) }, 'old');
    expect(synced).toEqual([]);
    // one part of them alone is a field
    transport.handlers.get('y')!({ f: { k: 'rings', t: 6, a: [], x: breaks(0) }, g: 100.1, i: 0, n: 1, w: wrecks, p: taken, q: probes }, 'old');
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

describe('the messages between two browsers', () => {
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => vi.restoreAllMocks());

  /** A piece of the field shoved, as a ram, a knock or a strike tells of it. */
  const shoved = { id: '12', b: 4, p: [1, 2, 3], v: [4, 5, 6], q: [0, 0, 0, 1], s: [0, 0, 0, 0], c: KNOCKED };

  /** What a lead sends of wreckage, the battleship and the field's shoved piece, one message of each. */
  function sendHulls(session: Session) {
    session.sendWreck('wreck.4');
    session.sendFleetHit(3, 7, 'p:abc', 1, false);
    session.sendRam(shoved, 7);
    session.sendKnock(shoved, 7);
    session.sendStrike(shoved, 7, 'p:abc');
  }

  /** Two browsers in a room: `abc` came first and leads in the eyes of `zzz`, and what one sends the other gets (to it or to everyone). */
  function pair() {
    const a = joined('abc');
    at(10);
    const z = joined('zzz');
    z.transport.states('abc', 10);
    a.transport.states('zzz', 0);
    const deliver = (from: typeof a, to: typeof a) => {
      for (const { type, data, to: target } of from.transport.sent.splice(0)) if (target === undefined || target === to.transport.selfId) to.transport.handlers.get(type)?.(data, from.transport.selfId);
    };
    return { a, z, toZ: () => deliver(a, z), toA: () => deliver(z, a) };
  }

  /** Calls of a session's handler, as their arguments. */
  function heard(session: Session, handler: keyof Session) {
    const calls: unknown[][] = [];
    (session as unknown as Record<string, unknown>)[handler] = (...args: unknown[]) => void calls.push(args);
    return calls;
  }

  it('takes every message one sends back as it was sent', () => {
    const { a, z, toZ } = pair();
    expect(z.session.leadId).toBe('abc');
    const got = {
      fire: heard(z.session, 'onFire'),
      hit: heard(z.session, 'onHit'),
      wreck: heard(z.session, 'onWreck'),
      fleet: heard(z.session, 'onFleetHit'),
      ram: heard(z.session, 'onRam'),
      knock: heard(z.session, 'onKnock'),
      strike: heard(z.session, 'onStrike'),
      sync: heard(z.session, 'onFieldSync'),
      torpedo: heard(z.session, 'onTorpedo'),
      gone: heard(z.session, 'onTorpedoGone'),
      torpedoHit: heard(z.session, 'onTorpedoHit'),
      probe: heard(z.session, 'onProbe'),
      nova: heard(z.session, 'onNova'),
      self: heard(z.session, 'onSelfDestruct'),
      decoy: heard(z.session, 'onDecoy'),
      hook: heard(z.session, 'onHook'),
      cheat: heard(z.session, 'onCheat'),
    };
    a.session.sendFire('p:abc', [1, 2, 3], [4, 5, 6]);
    a.session.sendHit('zzz', 'p:zzz', [1, 2, 3], [0, 0, 1], 'b:abc:2');
    sendHulls(a.session);
    a.session.sendFieldSync({ t: 12, i: 3, f: [] }, 7, [null, 5.5]);
    a.session.sendTorpedo('p:abc.1', 'p:abc', null, [1, 2, 3], [4, 5, 6]);
    a.session.sendTorpedoGone('p:abc.1', [7, 8, 9], null);
    a.session.sendTorpedoHit('zzz', 'p:zzz', 'p:abc', 'p:abc.1');
    a.session.sendProbe('probe.2', 'p:abc', 2);
    a.session.sendNova('p:abc', [1, 2, 3], 41.23456);
    a.session.sendSelfDestruct('p:abc', [1, 2, 3], 42.5);
    a.session.sendDecoy('p:abc', [1, 2, 3], [0, 1, 0]);
    toZ();
    // torpedoes, probes, blasts, decoys and hooks share one budget a second: the hooks a second later
    at(11);
    a.session.sendHook('p:abc', { rock: '12.1', local: [1, 2, 3] }, 400);
    a.session.sendHook('p:abc', { target: 'p:zzz' }, 300);
    a.session.sendHook('p:abc', { core: 1 }, 200);
    a.session.sendHook('p:abc', { torpedo: 'p:zzz.3' }, 100);
    a.session.sendHook('p:abc', { probe: 'probe.2' }, 50);
    a.session.sendHook('p:abc', null);
    a.session.sendCheat('p:zzz', 'teleport');
    toZ();
    expect(got.fire).toEqual([['p:abc', [1, 2, 3], [4, 5, 6]]]);
    expect(got.hit).toEqual([['p:zzz', [1, 2, 3], [0, 0, 1], 'b:abc:2']]);
    expect(got.wreck).toEqual([['wreck.4']]);
    expect(got.fleet).toEqual([[3, 7, 'p:abc', 1, false]]);
    expect(got.ram).toEqual([[shoved, 7]]);
    expect(got.knock).toEqual([[shoved, 7]]);
    expect(got.strike).toEqual([[shoved, 7, 'p:abc']]);
    expect(got.sync).toEqual([[{ t: 12, i: 3, f: [] }, 7, [null, 5.5]]]);
    expect(got.torpedo).toEqual([['p:abc.1', 'p:abc', null, [1, 2, 3], [4, 5, 6]]]);
    expect(got.gone).toEqual([['p:abc.1', [7, 8, 9], null, null]]);
    expect(got.torpedoHit).toEqual([['p:zzz', 'p:abc', 'p:abc.1']]);
    expect(got.probe).toEqual([['probe.2', 'p:abc', 2]]);
    // a blast's field time travels to the millisecond
    expect(got.nova).toEqual([['p:abc', [1, 2, 3], 41.235]]);
    expect(got.self).toEqual([['p:abc', [1, 2, 3], 42.5]]);
    expect(got.decoy).toEqual([['p:abc', [1, 2, 3], [0, 1, 0]]]);
    const hold = { rock: null, local: null, target: null, core: null, torpedo: null, probe: null };
    expect(got.hook).toEqual([
      ['p:abc', { ...hold, rock: '12.1', local: [1, 2, 3], length: 400 }],
      ['p:abc', { ...hold, target: 'p:zzz', length: 300 }],
      ['p:abc', { ...hold, core: 1, length: 200 }],
      ['p:abc', { ...hold, torpedo: 'p:zzz.3', length: 100 }],
      ['p:abc', { ...hold, probe: 'probe.2', length: 50 }],
      ['p:abc', null],
    ]);
    expect(got.cheat).toEqual([['p:zzz', 'abc']]);
  });

  it("takes a nova's kill, a blast and a torpedo's holder or shooter as they were sent", () => {
    const { a, z, toZ } = pair();
    const died = heard(z.session, 'onDestroyed');
    const fleet = heard(z.session, 'onFleetHit');
    const gone = heard(z.session, 'onTorpedoGone');
    a.session.sendDestroyed('p:abc', 'p:zzz', 1, [1, 2, 3], [4, 5, 6], true, true, 0);
    a.session.sendDestroyed('b:abc:1', null, 1, [1, 2, 3], [4, 5, 6], false, false, 0);
    a.session.sendFleetHit(3, 7, 'p:abc', 188, true);
    a.session.sendTorpedoGone('p:zzz.1', [7, 8, 9], 'p:abc');
    a.session.sendTorpedoGone('p:zzz.2', [7, 8, 9], null, 'b:abc:1');
    toZ();
    expect(died).toEqual([
      ['p:abc', 'p:zzz', 1, [1, 2, 3], [4, 5, 6], true, true, 0],
      ['b:abc:1', null, 1, [1, 2, 3], [4, 5, 6], false, false, 0],
    ]);
    expect(fleet).toEqual([[3, 7, 'p:abc', 188, true]]);
    expect(gone).toEqual([
      ['p:zzz.1', [7, 8, 9], 'p:abc', null],
      ['p:zzz.2', [7, 8, 9], null, 'b:abc:1'],
    ]);
  });

  it("forgets the blasts of a peer that left, and no other's", () => {
    const { z } = pair();
    const hits = heard(z.session, 'onFleetHit');
    const bh = z.transport.handlers.get('bh')!;
    const blast = (from: string) => bh({ i: `p:${from}`, z: 1, n: 1, c: 10, v: 1 }, from);
    z.transport.states('other', 5);
    for (const from of ['abc', 'other', 'abc', 'other']) blast(from);
    expect(hits).toHaveLength(2);
    z.transport.left('abc');
    for (const from of ['abc', 'other']) blast(from);
    expect(hits.map(([, , shooter]) => shooter)).toEqual(['p:abc', 'p:other', 'p:abc']);
  });

  it('takes what a ship did only from the browser that runs it', () => {
    const { a, z, toZ } = pair();
    const calls = (['onFire', 'onHit', 'onFleetHit', 'onStrike', 'onTorpedo', 'onTorpedoHit', 'onProbe', 'onNova', 'onSelfDestruct', 'onDecoy', 'onHook', 'onDestroyed'] as const).map((name) => heard(z.session, name));
    // every one of them about a ship of zzz itself, or of a third browser, sent by abc
    for (const ship of ['p:zzz', 'p:other', 'b:other:1']) {
      a.session.sendFire(ship, [1, 2, 3], [4, 5, 6]);
      a.session.sendHit('zzz', 'p:zzz', [1, 2, 3], [0, 0, 1], ship);
      a.session.sendFleetHit(3, 7, ship, 1, false);
      a.session.sendStrike(shoved, 7, ship);
      a.session.sendTorpedo(`${ship}.1`, ship, null, [1, 2, 3], [4, 5, 6]);
      a.session.sendTorpedoHit('zzz', 'p:zzz', ship, `${ship}.1`);
      a.session.sendProbe('probe.2', ship, 1);
      a.session.sendNova(ship, [1, 2, 3], 4);
      a.session.sendSelfDestruct(ship, [1, 2, 3], 4);
      a.session.sendDecoy(ship, [1, 2, 3], [0, 1, 0]);
      a.session.sendHook(ship, null);
      a.session.sendDestroyed(ship, null, 1, [0, 0, 0], [0, 0, 0], false);
    }
    toZ();
    expect(calls.map((c) => c.length)).toEqual(calls.map(() => 0));
  });

  it("takes the battleship's rams, the field's knocks and the lead's slices of its field only from the lead", () => {
    const { a, z, toA } = pair();
    const got = [heard(a.session, 'onRam'), heard(a.session, 'onKnock'), heard(a.session, 'onFieldSync')];
    // zzz follows abc: it is no lead in abc's eyes
    expect(a.session.leadId).toBe('abc');
    z.session.sendRam(shoved, 1);
    z.session.sendKnock(shoved, 1);
    z.session.sendFieldSync({ t: 12, i: 3, f: [] }, 1, []);
    toA();
    expect(got.map((c) => c.length)).toEqual([0, 0, 0]);
  });

  it('takes a torpedo gone from its launcher, from the holder whose hook took it, or from a ship of its own that shot it down, and from nobody else', () => {
    const { z } = pair();
    const gone = heard(z.session, 'onTorpedoGone');
    const tg = z.transport.handlers.get('tg')!;
    tg({ i: 'p:abc.4', p: [1, 2, 3] }, 'abc');
    tg({ i: 'p:other.4', p: [1, 2, 3], h: 'b:abc:1' }, 'abc');
    tg({ i: 'p:other.5', p: [1, 2, 3], s: 'p:abc' }, 'abc');
    // a shooter or a holder of another browser, or none at all
    tg({ i: 'p:other.6', p: [1, 2, 3], s: 'p:other' }, 'abc');
    tg({ i: 'p:other.7', p: [1, 2, 3], h: 'p:other' }, 'abc');
    tg({ i: 'p:other.8', p: [1, 2, 3] }, 'abc');
    tg({ i: 'p:abc.9' }, 'abc');
    expect(gone).toEqual([
      ['p:abc.4', [1, 2, 3], null, null],
      ['p:other.4', [1, 2, 3], null, 'b:abc:1'],
      ['p:other.5', [1, 2, 3], 'p:abc', null],
    ]);
  });

  it('takes a hook that holds exactly one thing, a rock only with its point, and a cable of a length', () => {
    const { z } = pair();
    const hooks = heard(z.session, 'onHook');
    const hk = z.transport.handlers.get('hk')!;
    for (const bad of [
      { s: 'p:abc', n: 10 },
      { s: 'p:abc', r: '12', n: 10 },
      { s: 'p:abc', l: [1, 2, 3], t: 'p:zzz', n: 10 },
      { s: 'p:abc', t: 'p:zzz', c: 0, n: 10 },
      { s: 'p:abc', t: 'p:zzz' },
      { s: 'p:abc', t: 'p:zzz', n: -1 },
      { s: 'p:abc', c: 2, n: 10 },
      { s: 'p:abc', o: 'not an id!', n: 10 },
    ])
      hk(bad, 'abc');
    expect(hooks).toEqual([]);
  });

  it('takes a probe in the third of a race its browser names, the middle where it names none, and no other third', () => {
    const { z } = pair();
    const probes = heard(z.session, 'onProbe');
    const ic = z.transport.handlers.get('ic')!;
    ic({ c: 'probe.1', s: 'p:abc' }, 'abc');
    ic({ c: 'probe.2', s: 'p:abc', b: 0 }, 'abc');
    ic({ c: 'probe.3', s: 'p:abc', b: 3 }, 'abc');
    ic({ c: 'probe.4', s: 'p:abc', b: 0.5 }, 'abc');
    expect(probes).toEqual([
      ['probe.1', 'p:abc', 1],
      ['probe.2', 'p:abc', 0],
    ]);
  });

  it("counts a laser's hits on a part of the battleship at the laser's rate, a salvo's torpedoes all together up to a clone's load, a nova core's once on a part, and no more hits than they deal", () => {
    const { z } = pair();
    const hits = heard(z.session, 'onFleetHit');
    const bh = z.transport.handlers.get('bh')!;
    // a torpedo deals at most TORPEDO_HITS, a nova core all a part takes, and the battleship has no part 40
    bh({ i: 'p:abc', z: 1, n: 1, c: 11 }, 'abc');
    bh({ i: 'p:abc', z: 1, n: 1, c: 189, v: 1 }, 'abc');
    bh({ i: 'p:abc', z: 40, n: 1, c: 1 }, 'abc');
    expect(hits).toEqual([]);
    bh({ i: 'p:abc', z: 1, n: 1, c: 10 }, 'abc');
    bh({ i: 'p:abc', z: 2, n: 1, c: 10 }, 'abc');
    bh({ i: 'p:abc', z: 1, n: 1, c: 188, v: 1 }, 'abc');
    bh({ i: 'p:abc', z: 1, n: 1, c: 188, v: 1 }, 'abc');
    expect(hits.map(([zone, , , count, nova]) => [zone, count, nova])).toEqual([
      [1, 10, false],
      [2, 10, false],
      [1, 188, true],
    ]);
    at(10.1);
    bh({ i: 'p:abc', z: 1, n: 1, c: 10 }, 'abc');
    expect(hits).toHaveLength(4);
    // a salvo's torpedoes go off at one part at once, no more of them than a clone carries
    hits.length = 0;
    for (let i = 0; i < 20; i++) bh({ i: 'p:abc', z: 7, n: 1, c: 10 }, 'abc');
    expect(hits).toHaveLength(ONLINE_LOAD);
    // a laser hits one part a shot: a burst of HIT_BURST at once, then at its rate
    hits.length = 0;
    for (let i = 0; i < 20; i++) bh({ i: 'p:abc', z: 5, n: 1, c: 1 }, 'abc');
    expect(hits).toHaveLength(6);
  });

  it('takes no more of a kind than its rate a second from one peer, and the rate again from a peer that came back', () => {
    const { z } = pair();
    const wrecks = heard(z.session, 'onWreck');
    const cheats = heard(z.session, 'onCheat');
    const w = z.transport.handlers.get('w')!;
    const ch = z.transport.handlers.get('ch')!;
    for (let i = 0; i < 50; i++) w({ i: `wreck.${i}` }, 'abc');
    for (let i = 0; i < 10; i++) ch({ s: 'p:zzz', r: 'aim' }, 'abc');
    // a cheat no check knows is no report
    ch({ s: 'p:zzz', r: 'flying too well' }, 'other');
    expect(wrecks).toHaveLength(20);
    expect(cheats).toHaveLength(2);
    // a second later the budget has filled again by its rate
    at(11);
    for (let i = 0; i < 50; i++) w({ i: `wreck.${i}` }, 'abc');
    expect(wrecks).toHaveLength(40);
    // a peer that leaves and comes back starts with a full budget
    z.transport.left('abc');
    for (let i = 0; i < 50; i++) w({ i: `wreck.${i}` }, 'abc');
    expect(wrecks).toHaveLength(60);
  });

  it('takes the strikes of a peer that came back at their full rate again', () => {
    const { a, z, toZ } = pair();
    const strikes = heard(z.session, 'onStrike');
    const strike = () => {
      for (let i = 0; i < 200; i++) a.session.sendStrike(shoved, 7, 'p:abc');
      toZ();
    };
    strike();
    const burst = strikes.length;
    expect(burst).toBeGreaterThan(0);
    expect(burst).toBeLessThan(200);
    strike();
    expect(strikes).toHaveLength(burst);
    z.transport.left('abc');
    strike();
    expect(strikes).toHaveLength(2 * burst);
  });

  it('passes nothing on once it left the room, and leaves it once', () => {
    const { a, z, toZ } = pair();
    const fire = heard(z.session, 'onFire');
    const leaves = heard(z.session, 'onPeerLeave');
    const left = vi.spyOn(z.transport, 'leave');
    z.session.leave();
    z.session.leave();
    expect(left).toHaveBeenCalledTimes(1);
    a.session.sendFire('p:abc', [1, 2, 3], [4, 5, 6]);
    toZ();
    z.transport.left('abc');
    expect(fire).toEqual([]);
    expect(leaves).toEqual([]);
  });

  it('casts a peer out through its transport, and says what the transport says of the relay', () => {
    const { z } = pair();
    const blocked = vi.spyOn(z.transport, 'block');
    z.session.castOut('abc');
    expect(blocked).toHaveBeenCalledWith('abc');
    expect(z.session.isCastOut('abc')).toBe(false);
    expect(z.session.relayOff).toBeNull();
  });

  it('drops every message quietly while the game has not taken it up yet', () => {
    const { a } = pair();
    const fresh = joined('fresh');
    fresh.transport.states('abc', 100);
    a.session.sendFire('p:abc', [1, 2, 3], [4, 5, 6]);
    a.session.sendHit('fresh', 'p:fresh', [1, 2, 3], [0, 0, 1], 'p:abc');
    a.session.sendDestroyed('p:abc', null, 1, [0, 0, 0], [0, 0, 0], false);
    sendHulls(a.session);
    a.session.sendFieldSync({ t: 12, i: 3, f: [] }, 7, []);
    a.session.sendTorpedo('p:abc.1', 'p:abc', null, [1, 2, 3], [4, 5, 6]);
    a.session.sendTorpedoGone('p:abc.1', [7, 8, 9], null);
    a.session.sendTorpedoHit('fresh', 'p:fresh', 'p:abc', 'p:abc.1');
    a.session.sendProbe('probe.2', 'p:abc', 2);
    a.session.sendNova('p:abc', [1, 2, 3], 4);
    a.session.sendSelfDestruct('p:abc', [1, 2, 3], 4);
    a.session.sendDecoy('p:abc', [1, 2, 3], [0, 1, 0]);
    a.session.sendHook('p:abc', null);
    a.session.sendCheat('p:fresh', 'aim');
    expect(() => {
      for (const { type, data } of a.transport.sent.splice(0)) fresh.transport.handlers.get(type)?.(data, 'abc');
      fresh.transport.came('abc');
      fresh.transport.left('abc');
    }).not.toThrow();
  });

  it('tells the game of a peer whose link came, and not once it left the room', () => {
    const { z } = pair();
    const joins = heard(z.session, 'onPeerJoin');
    z.transport.came('new');
    z.session.leave();
    z.transport.came('late');
    expect(joins).toEqual([['new']]);
  });

  it('forgets the laser hits of a peer that left: back, it hits at its full burst again', () => {
    const { z } = pair();
    const hits = heard(z.session, 'onHit');
    const h = z.transport.handlers.get('h')!;
    for (let i = 0; i < 10; i++) h({ t: 'p:zzz', i: 'p:abc', o: [0, 0, 0], d: [0, 0, 1] }, 'abc');
    expect(hits).toHaveLength(6);
    z.transport.left('abc');
    for (let i = 0; i < 10; i++) h({ t: 'p:zzz', i: 'p:abc', o: [0, 0, 0], d: [0, 0, 1] }, 'abc');
    expect(hits).toHaveLength(12);
  });
});

describe("another browser's states", () => {
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => vi.restoreAllMocks());

  /** What the session passes on of states `d` from peer `h`: the states, the round and the time it sent them, or 'nothing'. */
  function passed(d: unknown) {
    const { session, transport } = joined('me');
    let seen: unknown = 'nothing';
    session.onStates = (states, round, _from, sent) => (seen = { states: states.map((s) => s.id), round, sent });
    transport.connected.push('h');
    transport.handlers.get('s')!(d, 'h');
    return seen;
  }

  const ship = { id: 'p:h', p: [0, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1], w: [0, 0, 0], th: 0, a: true, h: 100, dr: 1, tr: 1, pr: 0 };

  it('are taken with the time the peer sent them, or without one where it names none', () => {
    expect(passed({ s: [ship], r: null, g: 1, c: 12.5 })).toEqual({ states: ['p:h'], round: null, sent: 12.5 });
    expect(passed({ s: [ship], r: null, g: 1 })).toEqual({ states: ['p:h'], round: null, sent: null });
  });

  it('are dropped whole for a broken time, age, list or ship, or a ship the peer does not run', () => {
    for (const bad of [
      { s: [ship], r: null, g: 1, c: -1 },
      { s: [ship], r: null },
      { s: 'ships', r: null, g: 1 },
      { s: Array.from({ length: TOURNAMENT_SIZE + 1 }, () => ship), r: null, g: 1 },
      { s: [{ ...ship, id: 'p:other' }], r: null, g: 1 },
      { s: [{ ...ship, p: [0, 0] }], r: null, g: 1 },
      'states',
    ])
      expect(passed(bad)).toBe('nothing');
  });

  it("carry the room's mode, the sides of Capture the Flag and the battleship only as they are", () => {
    const round = { id: 3, left: 10, field: 5 };
    const flags = { t: [['p:h'], []], c: [0, 0], f: [null, null], w: [null, null], e: [] };
    const fleet = { d: 0, h: [0], p: [1, 2, 3], v: [0, 0, 0], q: [0, 0, 0, 1], t: null, u: 0, k: [0], o: [0], x: [null] };
    expect(passed({ s: [], r: { ...round, m: 'race', f: flags, b: fleet }, g: 1 })).toMatchObject({ round: { m: 'race', f: flags, b: fleet } });
    for (const bad of [{ m: 'chess' }, { f: { t: [] } }, { b: { d: 3 } }, 'round']) expect(passed({ s: [], r: typeof bad === 'string' ? bad : { ...round, ...bad }, g: 1 })).toBe('nothing');
  });

  it('settle two browsers that joined at once and both lead: the higher id steps back once it hears the other lead', () => {
    for (const [self, other, steps] of [
      ['zzz', 'abc', 1],
      ['abc', 'zzz', 0],
    ] as const) {
      clock = 0;
      const { session, transport } = joined(self);
      let restarts = 0;
      session.onRestart = () => restarts++;
      // the other joined half a second later: too close to tell apart over the network, so each leads by its own reckoning
      at(1);
      transport.states(other, 0.5);
      frames(session, 1.1, 7, (time) => transport.states(other, time - 0.5));
      expect(session.isLead).toBe(true);
      expect(restarts).toBe(0);
      transport.states(other, 6.5, undefined, true);
      expect(restarts).toBe(steps);
    }
  });

  it('time the link to a peer as the median of its last round trips, and ignore a pong said twice', () => {
    const { session, transport } = joined('me');
    transport.connected.push('a');
    const trips = [40, 300, 50, 45, 42];
    trips.forEach((trip, k) => {
      at(k + 1);
      session.tick();
      const ping = transport.sent.filter((m) => m.type === 'pi').at(-1)!;
      at(k + 1 + trip / 1000);
      transport.handlers.get('po')!(ping.data, 'a');
      transport.handlers.get('po')!(ping.data, 'a');
    });
    // the one slow trip does not jump the reading
    expect(session.pingTo('a')).toBeCloseTo(45, 0);
  });

  it('counts every peer it is connected to among those before it while it settles', () => {
    const { session, transport } = joined('me');
    transport.connected.push('a', 'b');
    expect(session.rank()).toBe(2);
  });
});
