import { afterEach, describe, expect, it, vi } from 'vitest';
import { newRoom, type Room } from '../net/room';
import { Joining } from './joining';

/** Joining a tournament (game/joining): what the page and the round are told, and an attempt given up while it connects. */

const room = (name: string): Room => newRoom(name, false, true, 'deathmatch');

/** A Joining whose connections are answered by hand, and all it says in order. */
function setup() {
  const said: string[] = [];
  const pending: { open(): { leave(): void }; refuse(): void }[] = [];
  const cues = {
    connecting: (on: boolean) => void said.push(on ? 'connecting' : 'settled'),
    address: (at: Room | null) => void said.push(`address ${at?.name ?? 'none'}`),
    prepare: async () => {},
    connect: (code: string) =>
      new Promise<{ leave(): void }>((resolve, reject) => {
        const session = { leave: () => void said.push(`left ${code.length > 0}`) };
        pending.push({ open: () => (resolve(session), session), refuse: () => reject(new Error('no relay')) });
      }),
    enter: (_: unknown, at: Room) => void said.push(`enter ${at.name}`),
    invite: async () => void said.push('invite'),
    failed: (session: unknown) => void said.push(`failed ${session ? 'with' : 'without'} a session`),
  };
  return { said, pending, cues, joining: new Joining(cues) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));
const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);
afterEach(() => vi.restoreAllMocks());

describe('joining a tournament', () => {
  it('connects, starts the round and invites only for the one who made the room', async () => {
    for (const created of [false, true]) {
      const { said, pending, joining } = setup();
      const done = joining.join(room('Alpha'), created);
      await settle();
      expect(said).toEqual(['connecting', 'address Alpha']);
      pending[0].open();
      await done;
      expect(said.slice(2)).toEqual(['enter Alpha', ...(created ? ['invite'] : []), 'settled']);
    }
  });

  it('takes one room at a time', async () => {
    const { said, pending, joining } = setup();
    void joining.join(room('Alpha'), false);
    void joining.join(room('Beta'), false);
    await settle();
    expect(pending).toHaveLength(1);
    expect(said).toEqual(['connecting', 'address Alpha']);
  });

  it('says that it failed, with the connection that has to be left', async () => {
    const log = quiet();
    const { said, pending, cues, joining } = setup();
    const refused = joining.join(room('Alpha'), false);
    await settle();
    pending[0].refuse();
    await refused;
    expect(said.slice(2)).toEqual(['failed without a session', 'settled']);
    cues.enter = () => {
      throw new Error('no field');
    };
    const broken = joining.join(room('Beta'), false);
    await settle();
    pending[1].open();
    await broken;
    expect(said.slice(-2)).toEqual(['failed with a session', 'settled']);
    expect(log).toHaveBeenCalledTimes(2);
  });

  it('given up while it connects, leaves the room again without a word, and frees the page at once', async () => {
    const log = quiet();
    const { said, pending, joining } = setup();
    const first = joining.join(room('Alpha'), true);
    await settle();
    joining.abandon();
    expect(said.slice(2)).toEqual(['address none', 'settled']);
    // the next one connects beside what is left of the first, and is not settled by it
    const second = joining.join(room('Beta'), false);
    await settle();
    pending[0].open();
    await first;
    expect(said.slice(4)).toEqual(['connecting', 'address Beta', 'left true']);
    pending[1].open();
    await second;
    expect(said.slice(7)).toEqual(['enter Beta', 'settled']);
    // one that fails after it was given up is no news either
    const third = joining.join(room('Gamma'), false);
    await settle();
    joining.abandon();
    const before = said.length;
    pending[2].refuse();
    await third;
    expect(said).toHaveLength(before);
    expect(log).not.toHaveBeenCalled();
  });

  it('waits, joining the same room again, until the attempt given up there is through and has left', async () => {
    const { said, pending, joining } = setup();
    const alpha = room('Alpha');
    const first = joining.join(alpha, false);
    await settle();
    joining.abandon();
    const second = joining.join(alpha, false);
    await settle();
    expect(pending).toHaveLength(1);
    pending[0].open();
    await first;
    await settle();
    expect(said.at(-1)).toBe('left true');
    expect(pending).toHaveLength(2);
    pending[1].open();
    await second;
    expect(said.slice(-2)).toEqual(['enter Alpha', 'settled']);
  });

  it('given up before it connects, never connects; giving up nothing leaves the address alone', async () => {
    const { said, pending, joining } = setup();
    joining.abandon();
    expect(said).toEqual([]);
    const done = joining.join(room('Alpha'), false);
    joining.abandon();
    await done;
    expect(pending).toHaveLength(0);
    expect(said).toEqual(['connecting', 'address Alpha', 'address none', 'settled']);
  });
});
