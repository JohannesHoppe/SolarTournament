import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Lobby, type Listing } from './lobby';
import type { Json, Transport } from './transport';
import { TOURNAMENT_SIZE } from './session';

/** A transport that keeps what the lobby sends and hands it what the test says another browser sent. */
class LobbyTransport implements Transport {
  readonly selfId = 'me';
  readonly relayOff = null;
  readonly sent: { type: string; data: Json; to?: string }[] = [];
  private hear: (data: unknown, from: string) => void = () => {};
  private joined: (id: string) => void = () => {};
  left = false;
  send(type: string, data: Json, to?: string) {
    this.sent.push({ type, data, to });
  }
  on(_type: string, handler: (data: unknown, from: string) => void) {
    this.hear = handler;
  }
  onPeerJoin(handler: (id: string) => void) {
    this.joined = handler;
  }
  onPeerLeave() {}
  block() {}
  isBlocked() {
    return false;
  }
  peers() {
    return [];
  }
  leave() {
    this.left = true;
  }
  /** Another browser's announcement. */
  announce(from: string, wire: Record<string, unknown>) {
    this.hear(wire, from);
  }
  join(peer: string) {
    this.joined(peer);
  }
}

/** An announcement as it travels: code, name, Hosts, bots, mode, seconds left. */
const wire = (code: string, more: Record<string, unknown> = {}) => ({ c: code, n: `Room ${code}`, h: 2, b: true, m: 'race', l: 200, ...more });

function lobby() {
  const transport = new LobbyTransport();
  const opened = new (Lobby as unknown as new (transport: Transport) => Lobby)(transport);
  const changes: Listing[][] = [];
  opened.onChange = (listings) => void changes.push(listings);
  return { lobby: opened, transport, changes };
}

beforeEach(() => {
  vi.stubGlobal('window', globalThis);
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the lobby', () => {
  it('lists the public tournaments it hears of, the fullest first, the time left counting on from their word', () => {
    const { lobby: open, transport, changes } = lobby();
    transport.announce('one', wire('alpha-room', { h: 1, n: 'Beta' }));
    transport.announce('two', wire('beta-rooms', { h: 3, b: false, m: 'mixed' }));
    transport.announce('three', wire('gamma-room', { h: 1, n: 'Alpha', m: 'nonsense' }));
    expect(changes).toHaveLength(3);
    vi.advanceTimersByTime(2000);
    expect(open.list()).toEqual([
      { code: 'beta-rooms', name: 'Room beta-rooms', hosts: 3, bots: false, mode: 'mixed', left: 198 },
      // a mode the game does not know is a deathmatch
      { code: 'gamma-room', name: 'Alpha', hosts: 1, bots: true, mode: 'deathmatch', left: 198 },
      { code: 'alpha-room', name: 'Beta', hosts: 1, bots: true, mode: 'race', left: 198 },
    ]);
  });

  it('takes no announcement that is not one', () => {
    const { lobby: open, transport, changes } = lobby();
    for (const broken of [wire('short'), wire('alpha-room', { n: '​' }), wire('alpha-room', { h: 0 }), wire('alpha-room', { h: TOURNAMENT_SIZE + 1 }), wire('alpha-room', { l: 3601 }), wire('alpha-room', { b: 'yes' }), wire('alpha-room', { l: 'soon' })]) transport.announce('one', broken);
    transport.announce('one', 'alpha-room' as never);
    expect(open.list()).toEqual([]);
    expect(changes).toEqual([]);
  });

  it("tells of a change only when a listing's name, Hosts, bots or mode change, not for its clock", () => {
    const { transport, changes } = lobby();
    transport.announce('one', wire('alpha-room'));
    transport.announce('one', wire('alpha-room', { l: 150 }));
    expect(changes).toHaveLength(1);
    for (const change of [{ n: 'Renamed' }, { h: 3 }, { b: false }, { m: 'deathmatch' }]) transport.announce('one', wire('alpha-room', change));
    expect(changes).toHaveLength(5);
  });

  it('takes a listing from another browser only once the one that announced it has been quiet for two rounds of announcements', () => {
    const { lobby: open, transport } = lobby();
    transport.announce('lead', wire('alpha-room', { n: 'Original' }));
    transport.announce('impostor', wire('alpha-room', { n: 'Hijacked' }));
    expect(open.list()[0].name).toBe('Original');
    vi.advanceTimersByTime(9999);
    transport.announce('impostor', wire('alpha-room', { n: 'Hijacked' }));
    expect(open.list()[0].name).toBe('Original');
    // the tournament's lead moved on to another browser, which takes the listing over
    vi.advanceTimersByTime(1);
    transport.announce('next-lead', wire('alpha-room', { n: 'Carried on' }));
    expect(open.list()[0].name).toBe('Carried on');
  });

  it("keeps one listing a browser: its newest announcement replaces its earlier one", () => {
    const { lobby: open, transport, changes } = lobby();
    transport.announce('one', wire('alpha-room'));
    transport.announce('one', wire('other-room'));
    expect(open.list().map((listing) => listing.code)).toEqual(['other-room']);
    expect(changes.at(-1)!.map((listing) => listing.code)).toEqual(['other-room']);
  });

  it('forgets a tournament not heard of for 16 s at the next round of announcements', () => {
    const { lobby: open, transport, changes } = lobby();
    transport.announce('one', wire('alpha-room'));
    vi.advanceTimersByTime(10_000);
    transport.announce('two', wire('beta-rooms'));
    // the round at 15 s keeps both, the one at 20 s forgets the first, the one at 30 s the second
    vi.advanceTimersByTime(5_000);
    expect(open.list()).toHaveLength(2);
    vi.advanceTimersByTime(5_000);
    expect(open.list().map((listing) => listing.code)).toEqual(['beta-rooms']);
    expect(changes.at(-1)!.map((listing) => listing.code)).toEqual(['beta-rooms']);
    vi.advanceTimersByTime(10_000);
    expect(open.list()).toEqual([]);
  });

  it('keeps 50 tournaments at most, dropping the one heard of longest ago for a new one', () => {
    const { lobby: open, transport } = lobby();
    for (let i = 0; i < 50; i++) {
      transport.announce(`peer${i}`, wire(`room-${String(i).padStart(4, '0')}`));
      vi.advanceTimersByTime(10);
    }
    // the first one speaks again: the second is the one heard of longest ago now
    transport.announce('peer0', wire('room-0000'));
    transport.announce('peer50', wire('room-0050'));
    const codes = open.list().map((listing) => listing.code);
    expect(codes).toHaveLength(50);
    expect(codes).toContain('room-0000');
    expect(codes).toContain('room-0050');
    expect(codes).not.toContain('room-0001');
  });

  it('announces the own public tournament at once, every 5 s, to a newcomer at once, and no more once it stops', () => {
    const { lobby: open, transport } = lobby();
    const listing: Listing = { code: 'mine-abcdef', name: 'Mine', hosts: 12, bots: true, mode: 'race', left: 123.6 };
    transport.join('early');
    expect(transport.sent).toEqual([]);
    open.announce(listing);
    // the Hosts no more than the places, the seconds whole
    const said = { c: 'mine-abcdef', n: 'Mine', h: TOURNAMENT_SIZE, b: true, m: 'race', l: 124 };
    expect(transport.sent).toEqual([{ type: 'a', data: said, to: undefined }]);
    open.announce(listing);
    expect(transport.sent).toHaveLength(1);
    transport.join('newcomer');
    expect(transport.sent.at(-1)).toEqual({ type: 'a', data: said, to: 'newcomer' });
    vi.advanceTimersByTime(5000);
    expect(transport.sent.at(-1)).toEqual({ type: 'a', data: said, to: undefined });
    expect(transport.sent).toHaveLength(3);
    open.announce(null);
    vi.advanceTimersByTime(10_000);
    transport.join('late');
    expect(transport.sent).toHaveLength(3);
  });

  it('counts as listening after 6 s, and says then that it found none', () => {
    const { lobby: open, changes } = lobby();
    vi.advanceTimersByTime(5999);
    expect(open.settled).toBe(false);
    expect(changes).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(open.settled).toBe(true);
    expect(changes).toEqual([[]]);
  });

  it('lists the tournament a tab of this browser announces, over the tabs', async () => {
    vi.stubGlobal('window', { setInterval, clearInterval, setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} });
    const announcing = await Lobby.open(true);
    const listening = await Lobby.open(true);
    announcing.announce({ code: 'mine-abcdef', name: 'Mine', hosts: 1, bots: true, mode: 'race', left: 100 });
    await new Promise((resolve) => setImmediate(() => setImmediate(resolve)));
    expect(listening.list().map((listing) => listing.code)).toEqual(['mine-abcdef']);
    announcing.close();
    listening.close();
  });

  it('stops announcing and listening once closed, and leaves its room', () => {
    const { lobby: open, transport, changes } = lobby();
    open.announce({ code: 'mine-abcdef', name: 'Mine', hosts: 1, bots: true, mode: 'race', left: 100 });
    open.close();
    vi.advanceTimersByTime(30_000);
    expect(transport.sent).toHaveLength(1);
    expect(changes).toEqual([]);
    expect(transport.left).toBe(true);
  });
});
