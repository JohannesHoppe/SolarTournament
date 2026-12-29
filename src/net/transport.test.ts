import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalTransport, MAX_MESSAGE_BYTES, PROTOCOL, TrysteroTransport, TURN_REFRESH_MS, TURN_RETRY_MS, withRelays } from './transport';
import relays from './relays.json';
import { newIdentity, newNonce, ownIdentity, statement, type Hello, type Identity } from './identity';

/** Trystero as the transport uses it, without WebRTC: rooms that keep what they are asked and hand on what the test says a peer did. */
const trystero = vi.hoisted(() => {
  type Room = {
    config: { appId: string; rtcConfig: RTCConfiguration; maxReceiveBytes: number; relayConfig?: { urls: string[] } };
    id: string;
    left: boolean;
    sent: { message: unknown; options: { target?: string[]; signal?: AbortSignal } }[];
    action: { onMessage: (message: unknown, meta: { peerId: string }) => void; send: (message: unknown, options: object) => Promise<void> } | null;
    onPeerJoin: (id: string) => void;
    onPeerLeave: (id: string) => void;
    peers: Record<string, ReturnType<typeof connection>>;
  };
  const state = { rooms: [] as Room[], resumed: 0, paused: 0, sockets: {} as Record<string, { readyState: number; close(): void; closed?: boolean }> };
  const module = {
    selfId: 'self',
    joinRoom(config: Room['config'], id: string) {
      const room: Room = {
        config,
        id,
        left: false,
        sent: [],
        action: null,
        onPeerJoin: () => {},
        onPeerLeave: () => {},
        peers: {},
      };
      state.rooms.push(room);
      return {
        makeAction() {
          room.action = { onMessage: () => {}, send: async (message: unknown, options: object) => void room.sent.push({ message, options }) };
          return room.action;
        },
        set onPeerJoin(handler: (id: string) => void) {
          room.onPeerJoin = handler;
        },
        set onPeerLeave(handler: (id: string) => void) {
          room.onPeerLeave = handler;
        },
        leave: async () => void (room.left = true),
        getPeers: () => room.peers,
      };
    },
    resumeRelayReconnection: () => void state.resumed++,
    pauseRelayReconnection: () => void state.paused++,
    getRelaySockets: () => state.sockets,
  };
  return { state, module };
});
vi.mock('trystero', () => trystero.module);

const certificate = (print: string) => `v=0\r\na=fingerprint:sha-256 ${print}\r\n`;

/** The connection to a peer as Trystero hands it: both ends' certificates, its configuration, read and set. */
const connection = (iceServers: RTCIceServer[] = []) => {
  const peer = {
    localDescription: { sdp: certificate('AA:01') },
    remoteDescription: { sdp: certificate('BB:02') },
    closed: false,
    close: () => void (peer.closed = true),
    config: { iceServers } as RTCConfiguration,
    getConfiguration: () => peer.config,
    setConfiguration: (config: RTCConfiguration) => void (peer.config = config),
  };
  return peer;
};

describe('the servers a browser connects through', () => {
  it("are Cloudflare's list, with the game's own STUN server only where the list does not name it", () => {
    const turn = { urls: ['turn:turn.cloudflare.com:3478?transport=udp'], username: 'u', credential: 'c' };
    expect(withRelays([turn])).toEqual([{ urls: 'stun:stun.cloudflare.com:3478' }, turn]);
    const named = { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] };
    expect(withRelays([named, turn])).toEqual([named, turn]);
  });
});

describe('the tabs of one browser (LocalTransport)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    vi.stubGlobal('window', { setInterval, clearInterval, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** BroadcastChannel delivers on the next turns of the event loop. */
  const settle = () => new Promise((resolve) => setImmediate(() => setImmediate(resolve)));

  /** A tab in `room`, with every message, join and leave it heard. */
  function tab(room: string) {
    const transport = new LocalTransport(room);
    const heard: [string, unknown, string][] = [];
    const joins: string[] = [];
    const leaves: string[] = [];
    transport.on('m', (data, from) => void heard.push(['m', data, from]));
    transport.onPeerJoin((id) => void joins.push(id));
    transport.onPeerLeave((id) => void leaves.push(id));
    return { transport, heard, joins, leaves };
  }

  it('meet at once: a newcomer is answered, and each tells the other as joined once', async () => {
    const a = tab('meet');
    const b = tab('meet');
    await settle();
    expect(a.transport.peers()).toEqual([b.transport.selfId]);
    expect(b.transport.peers()).toEqual([a.transport.selfId]);
    expect(a.joins).toEqual([b.transport.selfId]);
    expect(b.joins).toEqual([a.transport.selfId]);
    // the heartbeat a second later joins nobody again
    vi.advanceTimersByTime(1000);
    await settle();
    expect(a.joins).toHaveLength(1);
    a.transport.leave();
    b.transport.leave();
  });

  it('carry a message to everyone or to one tab, and only within their room and protocol', async () => {
    const a = tab('carry');
    const b = tab('carry');
    const c = tab('carry');
    const elsewhere = tab('another-room');
    await settle();
    a.transport.send('m', { x: 1 });
    a.transport.send('m', 'just for b', b.transport.selfId);
    await settle();
    expect(b.heard).toEqual([
      ['m', { x: 1 }, a.transport.selfId],
      ['m', 'just for b', a.transport.selfId],
    ]);
    expect(c.heard).toEqual([['m', { x: 1 }, a.transport.selfId]]);
    expect(elsewhere.heard).toEqual([]);
    expect(elsewhere.transport.peers()).toEqual([]);
    for (const t of [a, b, c, elsewhere]) t.transport.leave();
  });

  it('take nothing from a tab cast out, send it nothing, and tell it as gone', async () => {
    const a = tab('block');
    const b = tab('block');
    const cheat = tab('block');
    await settle();
    a.transport.block(cheat.transport.selfId);
    a.transport.block(cheat.transport.selfId);
    expect(a.leaves).toEqual([cheat.transport.selfId]);
    expect(a.transport.isBlocked(cheat.transport.selfId)).toBe(true);
    expect(a.transport.peers()).toEqual([b.transport.selfId]);
    cheat.transport.send('m', 'from the cheat');
    a.transport.send('m', 'to the cheat', cheat.transport.selfId);
    a.transport.send('m', 'to all');
    await settle();
    expect(a.heard).toEqual([]);
    // the channel reaches every tab: the one cast out reads past what is not meant for it
    expect(cheat.heard).toEqual([]);
    expect(b.heard.map(([, data]) => data)).toEqual(['from the cheat', 'to all']);
    for (const t of [a, b, cheat]) t.transport.leave();
  });

  it('say goodbye when a tab leaves or its page is hidden, and drop one that falls silent', async () => {
    const a = tab('leave');
    const b = tab('leave');
    const c = tab('leave');
    await settle();
    b.transport.leave();
    await settle();
    expect(a.leaves).toEqual([b.transport.selfId]);
    // a tab that leaves sends nothing more
    b.transport.send('m', 'after leaving');
    await settle();
    expect(a.heard).toEqual([]);
    // a tab that stops without a word (its channel gone) is dropped after four silent seconds
    (c.transport as unknown as { channel: BroadcastChannel }).channel.close();
    vi.advanceTimersByTime(4000);
    await settle();
    expect(a.leaves).toEqual([b.transport.selfId]);
    vi.advanceTimersByTime(2000);
    await settle();
    expect(a.leaves).toEqual([b.transport.selfId, c.transport.selfId]);
    // its page hidden, a tab leaves
    const d = tab('leave');
    await settle();
    const window = globalThis.window as unknown as { addEventListener: ReturnType<typeof vi.fn> };
    const [, hidden] = window.addEventListener.mock.calls.filter(([event]) => event === 'pagehide').at(-1) as [string, () => void];
    hidden();
    await settle();
    expect(a.leaves).toEqual([b.transport.selfId, c.transport.selfId, d.transport.selfId]);
    a.transport.leave();
    c.transport.leave();
  });
});

describe('the tournament over WebRTC (TrysteroTransport)', () => {
  const fetched: string[] = [];
  let turnAnswer: () => Promise<Response> = async () => Response.json({ iceServers: [{ urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'c' }] });

  class NativeSocket {
    constructor(readonly url: string | URL) {}
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    vi.stubGlobal('window', { setInterval, clearInterval, setTimeout, clearTimeout, WebSocket: NativeSocket });
    vi.stubGlobal('location', { href: 'https://solartournament.games/', host: 'solartournament.games' });
    vi.stubGlobal('WebSocket', { OPEN: 1 });
    vi.stubGlobal('CloseEvent', class extends Event {});
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (fetched.push(String(url)), turnAnswer()));
    trystero.state.rooms.length = 0;
    fetched.length = 0;
    trystero.state.sockets = {};
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  type Wired = (typeof trystero.state.rooms)[number];
  const say = (room: Wired, wire: string, t: string, d: unknown) => room.action!.onMessage({ t, d }, { peerId: wire });
  /** What went to a peer in the messages of a type. */
  const told = (room: Wired, wire: string, type: string) =>
    room.sent.filter(({ message, options }) => (message as { t: string }).t === type && options.target?.includes(wire)).map(({ message }) => (message as { d: unknown }).d);
  /** The messages besides the proof of identity. */
  const messages = (room: Wired) => room.sent.filter(({ message }) => !(message as { t: string }).t.startsWith('_'));

  /** A connection to `wire` stands, and the peer there says hello with `identity`'s key; its proof, signed for the certificates given, is still to come. */
  function hello(room: Wired, wire: string, identity: Identity, certificates = { own: 'sha-256 bb:02', other: 'sha-256 aa:01' }) {
    room.peers[wire] = connection();
    room.onPeerJoin(wire);
    const own: Hello = { k: identity.key, n: newNonce() };
    const other = told(room, wire, '_hello').at(-1) as Hello;
    say(room, wire, '_hello', own);
    return () => identity.sign(statement(`solartournament-2584-p${PROTOCOL}`, room.id, { hello: own, certificates: certificates.own }, { hello: other, certificates: certificates.other }));
  }

  /** A room joined while a relay of the list answers: it stays as it was joined. */
  async function answered() {
    trystero.state.sockets = { a: { readyState: 1, close() {} } };
    const transport = await TrysteroTransport.join('some-room-abcdef');
    return { transport, room: trystero.state.rooms[0] };
  }

  /** A peer joins as a browser of the game does: hello, then its proof. Resolves with its id. */
  async function joins(room: Wired, transport: TrysteroTransport, wire: string, identity?: Identity) {
    const who = identity ?? (await newIdentity());
    say(room, wire, '_proof', await hello(room, wire, who)());
    await vi.waitFor(() => expect(transport.peers()).toContain(who.id));
    return who.id;
  }

  it('opens the room only once what its listener waits for is there', async () => {
    let ready = () => {};
    const joining = TrysteroTransport.join('some-room-abcdef', new Promise<void>((resolve) => (ready = resolve)));
    await vi.advanceTimersByTimeAsync(20);
    expect(trystero.state.rooms).toHaveLength(0);
    ready();
    const transport = await joining;
    expect(trystero.state.rooms).toHaveLength(1);
    transport.leave();
  });

  it('takes a peer only once it signed this very connection with its key, under the id of that key', async () => {
    const transport = await TrysteroTransport.join('some-room-abcdef');
    const [room] = trystero.state.rooms;
    const heard: unknown[] = [];
    const joined: string[] = [];
    transport.on('s', (data, from) => void heard.push([data, from]));
    transport.onPeerJoin((id) => void joined.push(id));
    const peer = await newIdentity();
    const proof = hello(room, 'w1', peer);
    // its word before the proof counts nothing, and it is told nothing
    say(room, 'w1', 's', 'too early');
    transport.send('s', 'for all');
    expect(messages(room)).toEqual([]);
    say(room, 'w1', '_proof', await proof());
    // what follows the proof while it is checked waits for the check
    say(room, 'w1', 's', 'right behind');
    expect(joined).toEqual([]);
    await vi.waitFor(() => expect(joined).toEqual([peer.id]));
    expect(heard).toEqual([['right behind', peer.id]]);
    expect(transport.peers()).toEqual([peer.id]);
    // this browser signed the connection for the peer too
    await vi.waitFor(() => expect(told(room, 'w1', '_proof')).toHaveLength(1));
    // the transport's own messages never reach the session
    transport.on('_hello', () => void heard.push('hello'));
    say(room, 'w1', '_hello', {});
    expect(heard).toHaveLength(1);
    transport.leave();
  });

  it('hangs up on whoever cannot prove who it is', async () => {
    const { transport, room } = await answered();
    const [host, liar] = [await newIdentity(), await newIdentity()];
    const closed = (wire: string) => vi.waitFor(() => expect(room.peers[wire].closed).toBe(true));
    // the key of another Host, signed with its own
    hello(room, 'w1', { ...host, sign: liar.sign });
    say(room, 'w1', '_proof', await liar.sign('anything'));
    await closed('w1');
    // a browser in between passes on what the Host signed for its own connection to it
    say(room, 'w2', '_proof', await hello(room, 'w2', host, { own: 'sha-256 bb:02', other: 'sha-256 cc:03' })());
    await closed('w2');
    // no key, this browser's own key, a second hello, a proof before any hello, no proof at all
    room.peers.w3 = connection();
    room.onPeerJoin('w3');
    say(room, 'w3', '_hello', { k: 'short', n: newNonce() });
    await closed('w3');
    hello(room, 'w4', await ownIdentity());
    await closed('w4');
    hello(room, 'w5', host);
    say(room, 'w5', '_hello', { k: liar.key, n: newNonce() });
    await closed('w5');
    room.peers.w6 = connection();
    room.onPeerJoin('w6');
    say(room, 'w6', '_proof', 'x');
    await closed('w6');
    hello(room, 'w7', host);
    await vi.advanceTimersByTimeAsync(10_000);
    await closed('w7');
    // a connection without a certificate to sign
    room.peers.w8 = connection();
    room.peers.w8.remoteDescription.sdp = '';
    room.onPeerJoin('w8');
    say(room, 'w8', '_hello', { k: host.key, n: newNonce() });
    await closed('w8');
    // what still comes over a connection hung up is dropped, a late proof too
    say(room, 'w8', '_proof', 'late');
    say(room, 'w8', 's', 'late');
    expect(transport.peers()).toEqual([]);
    transport.leave();
  });

  it('keeps one connection an identity, and tells one that Trystero replaced as left and joined', async () => {
    const transport = await TrysteroTransport.join('some-room-abcdef');
    const [room] = trystero.state.rooms;
    const leaves: string[] = [];
    transport.onPeerLeave((id) => void leaves.push(id));
    const host = await newIdentity();
    await joins(room, transport, 'w1', host);
    say(room, 'w2', '_proof', await hello(room, 'w2', host)());
    await vi.waitFor(() => expect(room.peers.w2.closed).toBe(true));
    room.onPeerLeave('w2');
    expect(leaves).toEqual([]);
    const proof = hello(room, 'w1', host);
    expect([leaves, transport.peers()]).toEqual([[host.id], []]);
    say(room, 'w1', '_proof', await proof());
    await vi.waitFor(() => expect(transport.peers()).toEqual([host.id]));
    transport.leave();
  });

  it('meets in a room of its protocol over the relays of the list, with the TURN relay /turn hands out', async () => {
    const transport = await TrysteroTransport.join('some-room-abcdef');
    const [room] = trystero.state.rooms;
    expect(room.id).toBe('some-room-abcdef');
    expect(room.config.appId).toBe(`solartournament-2584-p${PROTOCOL}`);
    expect(room.config.maxReceiveBytes).toBe(MAX_MESSAGE_BYTES);
    expect(room.config.relayConfig).toEqual({ urls: relays.relays });
    expect(room.config.rtcConfig.iceServers).toEqual([{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'c' }]);
    expect(fetched).toEqual(['/turn']);
    // the id is the hash of the page's key, never the one Trystero gives itself
    expect(transport.selfId).toBe((await ownIdentity()).id);
    expect(transport.selfId).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(transport.relayOff).toBeNull();
    transport.leave();
  });

  it('hands each message on by its type, from the peer that sent it, and nothing without a type', async () => {
    const transport = await TrysteroTransport.join('some-room-abcdef');
    const [room] = trystero.state.rooms;
    const heard: unknown[] = [];
    transport.on('s', (data, from) => void heard.push([data, from]));
    transport.on('s', () => void heard.push('second handler'));
    const p1 = await joins(room, transport, 'w1');
    room.action!.onMessage({ t: 's', d: { x: 1 } }, { peerId: 'w1' });
    room.action!.onMessage({ t: 's' }, { peerId: 'w1' });
    room.action!.onMessage({ t: 7, d: 1 }, { peerId: 'w1' });
    room.action!.onMessage(null, { peerId: 'w1' });
    expect(heard).toEqual([[{ x: 1 }, p1], 'second handler', [null, p1], 'second handler']);
    transport.send('s', { y: 2 });
    const signal = new AbortController().signal;
    transport.send('y', 'part', p1, signal);
    transport.send('y', 'part', 'nobody');
    await Promise.resolve();
    expect(messages(room)).toEqual([
      { message: { t: 's', d: { y: 2 } }, options: { target: ['w1'] } },
      { message: { t: 'y', d: 'part' }, options: { target: ['w1'], signal } },
    ]);
    transport.leave();
  });

  it('keeps a peer cast out out, however often it connects, and sends to the others only', async () => {
    const transport = await TrysteroTransport.join('some-room-abcdef');
    const [room] = trystero.state.rooms;
    const joined: string[] = [];
    const leaves: string[] = [];
    transport.onPeerJoin((id) => void joined.push(id));
    transport.onPeerLeave((id) => void leaves.push(id));
    const other = await joins(room, transport, 'w1');
    const identity = await newIdentity();
    const cheat = await joins(room, transport, 'w2', identity);
    transport.block(cheat);
    expect(leaves).toEqual([cheat]);
    expect(transport.peers()).toEqual([other]);
    // it connects again, under another id of Trystero's too: still out, and its leaving is not told twice
    room.onPeerLeave('w2');
    for (const wire of ['w2', 'w3']) say(room, wire, '_proof', await hello(room, wire, identity)());
    await vi.waitFor(() => expect(told(room, 'w3', '_proof')).toHaveLength(1));
    await new Promise((resolve) => setImmediate(resolve));
    room.onPeerLeave('w2');
    expect(joined).toEqual([other, cheat]);
    expect(leaves).toEqual([cheat]);
    say(room, 'w3', 's', 1);
    transport.send('s', 1);
    transport.send('s', 2, cheat);
    expect(messages(room)).toEqual([{ message: { t: 's', d: 1 }, options: { target: ['w1'] } }]);
    room.onPeerLeave('w1');
    expect(leaves).toEqual([cheat, other]);
    // nobody left to send to: nothing goes out
    transport.send('s', 3);
    expect(messages(room)).toHaveLength(1);
    transport.leave();
  });

  it('says why no relay is there, in the words the HUD translates, and connects with STUN alone', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cases: [() => Promise<Response>, string | null][] = [
      [() => Promise.reject(new Error('offline')), 'no answer'],
      [async () => Response.json({ iceServers: [], off: 'monthly budget spent' }), 'monthly budget spent'],
      [async () => Response.json({ iceServers: [], off: 'budget unreadable' }), 'budget unreadable'],
      [async () => Response.json({ iceServers: [], off: 'something else entirely' }), 'no relay'],
      [async () => Response.json({ iceServers: [] }), 'no relay'],
      // the dev server answers with a page: no relay there, and nothing to say about it
      [async () => new Response('<!doctype html>'), null],
    ];
    for (const [answer, off] of cases) {
      turnAnswer = answer;
      const transport = await TrysteroTransport.join('some-room-abcdef');
      expect(transport.relayOff).toBe(off);
      expect(trystero.state.rooms.at(-1)!.config.rtcConfig.iceServers).toEqual([{ urls: 'stun:stun.cloudflare.com:3478' }]);
      transport.leave();
    }
    // a reason the HUD does not know goes to the console
    expect(warn).toHaveBeenCalledWith('SolarTournament: TURN relay off: something else entirely');
    turnAnswer = async () => Response.json({ iceServers: [{ urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'c' }] });
  });

  it('hands fresh TURN credentials to every open connection and to those to come, well before the old ones expire', async () => {
    const { transport, room } = await answered();
    // a connection that closed meanwhile takes no configuration, and keeps none from the others
    const closed = connection();
    closed.setConfiguration = () => {
      throw new Error('closed');
    };
    room.peers = { p0: closed, p1: connection() };
    const fresh = [{ urls: ['turn:turn.cloudflare.com:3478'], username: 'fresh', credential: 'c' }];
    turnAnswer = async () => Response.json({ iceServers: fresh });
    await vi.advanceTimersByTimeAsync(TURN_REFRESH_MS);
    expect(room.peers.p1.config.iceServers).toEqual(withRelays(fresh));
    expect(room.config.rtcConfig.iceServers).toEqual(withRelays(fresh));
    transport.leave();
    // once left, no more credentials are fetched
    const before = fetched.length;
    await vi.advanceTimersByTimeAsync(TURN_REFRESH_MS);
    expect(fetched.length).toBe(before);
  });

  it('keeps the relay in use when a refresh brings none, and asks again soon', async () => {
    const { transport, room } = await answered();
    room.peers = { p1: connection() };
    const { iceServers } = room.config.rtcConfig;
    turnAnswer = async () => new Response('<h1>502</h1>', { status: 502 });
    await vi.advanceTimersByTimeAsync(TURN_REFRESH_MS);
    expect(room.config.rtcConfig.iceServers).toBe(iceServers);
    expect(room.peers.p1.config.iceServers).toEqual([]);
    const fresh = [{ urls: ['turn:turn.cloudflare.com:3478'], username: 'again', credential: 'c' }];
    turnAnswer = async () => Response.json({ iceServers: fresh });
    await vi.advanceTimersByTimeAsync(TURN_RETRY_MS);
    expect(room.peers.p1.config.iceServers).toEqual(withRelays(fresh));
    transport.leave();
    turnAnswer = async () => Response.json({ iceServers: [{ urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'c' }] });
  });

  it('leaves the TURN credentials as they are when the room was left while fresh ones were fetched', async () => {
    const { transport, room } = await answered();
    room.peers = { p1: connection() };
    const { iceServers } = room.config.rtcConfig;
    let answer!: (response: Response) => void;
    turnAnswer = () => new Promise((resolve) => (answer = resolve));
    await vi.advanceTimersByTimeAsync(TURN_REFRESH_MS);
    transport.leave();
    answer(Response.json({ iceServers: [{ urls: ['turn:turn.cloudflare.com:3478'], username: 'late', credential: 'c' }] }));
    await new Promise((resolve) => setImmediate(resolve));
    expect(room.config.rtcConfig.iceServers).toBe(iceServers);
    expect(room.peers.p1.config.iceServers).toEqual([]);
    turnAnswer = async () => Response.json({ iceServers: [{ urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'c' }] });
  });

  it("joins no room again while another is open, since Trystero keeps the relays it picked: the next room takes its own choice", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // a module of its own: whether the list failed is kept for the page's life
    vi.resetModules();
    const { TrysteroTransport: Page } = await import('./transport');
    trystero.state.sockets = { a: { readyState: 0, close() {} } };
    const lobby = await Page.join('lobby');
    const tournament = await Page.join('some-room-abcdef');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(trystero.state.rooms.map(({ id, left }) => [id, left])).toEqual([['lobby', false], ['some-room-abcdef', false]]);
    lobby.leave();
    const next = await Page.join('lobby');
    expect(trystero.state.rooms.at(-1)!.config.relayConfig).toBeUndefined();
    next.leave();
    tournament.leave();
  });

  it("keeps the relays asleep outside every room: a socket to another host opens only while a room is open", async () => {
    const lobby = await TrysteroTransport.join('lobby');
    const open = new window.WebSocket('wss://relay.example');
    expect(open).toBeInstanceOf(NativeSocket);
    const tournament = await TrysteroTransport.join('some-room-abcdef');
    trystero.state.sockets = { a: { readyState: 1, close: () => void (trystero.state.sockets.a.closed = true) } };
    const paused = trystero.state.paused;
    lobby.leave();
    // the tournament is still open: the relays stay awake
    expect(trystero.state.paused).toBe(paused);
    tournament.leave();
    tournament.leave();
    expect(trystero.state.paused).toBe(paused + 1);
    expect(trystero.state.sockets.a.closed).toBe(true);
    const closed = new window.WebSocket('wss://relay.example') as WebSocket;
    expect(closed).not.toBeInstanceOf(NativeSocket);
    expect(closed.readyState).toBe(3);
    const onclose = vi.fn();
    closed.onclose = onclose;
    await vi.advanceTimersByTimeAsync(0);
    expect(onclose).toHaveBeenCalledTimes(1);
    // the game's own host is no relay
    expect(new window.WebSocket('wss://solartournament.games/socket')).toBeInstanceOf(NativeSocket);
    // the next room wakes the relays again
    const resumed = trystero.state.resumed;
    const again = await TrysteroTransport.join('lobby');
    expect(trystero.state.resumed).toBe(resumed + 1);
    expect(new window.WebSocket('wss://relay.example')).toBeInstanceOf(NativeSocket);
    again.leave();
  });

  it("falls back to Trystero's own relays when none of the list answered within 10 s, and stays with them", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // a relay of the list answered: nothing changes
    trystero.state.sockets = { a: { readyState: 1, close() {} } };
    const answered = await TrysteroTransport.join('some-room-abcdef');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(trystero.state.rooms).toHaveLength(1);
    answered.leave();
    // none answered: the room is joined again over Trystero's choice
    trystero.state.sockets = { a: { readyState: 0, close() {} } };
    const transport = await TrysteroTransport.join('some-room-abcdef');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(warn).toHaveBeenCalledWith("SolarTournament: no relay of the list answered, falling back to Trystero's own relays");
    const [, first, second] = trystero.state.rooms;
    expect(first.left).toBe(true);
    expect(second.config.relayConfig).toBeUndefined();
    // messages go over the room joined again
    await joins(second, transport, 'w1');
    transport.send('s', 1);
    expect(messages(second)).toHaveLength(1);
    transport.leave();
    // every room after takes Trystero's choice at once
    const later = await TrysteroTransport.join('lobby');
    expect(trystero.state.rooms.at(-1)!.config.relayConfig).toBeUndefined();
    later.leave();
  });
});
