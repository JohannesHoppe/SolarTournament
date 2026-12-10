import { describe, expect, it } from 'vitest';
import { newRoom, roomCode, roomFragment, roomFromFragment, roomLink } from './room';
import { ROUND_MODES } from '../game/race';

describe('a tournament room in its link', () => {
  it('comes back from its fragment with name, rules and mode', () => {
    for (const mode of [...ROUND_MODES, 'mixed'] as const) {
      const room = newRoom("Kessler's Revenge", true, false, mode);
      expect(roomFromFragment(roomFragment(room))).toEqual(room);
    }
  });

  it('is a deathmatch with bots when the link says nothing else', () => {
    const room = roomFromFragment('#t=some-room-abcdef');
    expect(room?.mode).toBe('deathmatch');
    expect(room?.bots).toBe(true);
    expect(room?.public).toBe(false);
  });

  it('is no room without a code of six to 64 letters, digits and dashes', () => {
    for (const fragment of ['', '#n=Room', '#t=abc', `#t=${'a'.repeat(65)}`, '#t=%20%20%20%20%20%20%20']) expect(roomFromFragment(fragment)).toBeNull();
    // a code is taken in small letters, without what no code holds
    expect(roomFromFragment('#t=Some Room_ABC!')?.code).toBe('someroomabc');
    expect(roomCode(42)).toBeNull();
    expect(roomLink(newRoom('Room', false, true, 'deathmatch'), 'https://solartournament.games/')).toMatch(/^https:\/\/solartournament\.games\/#t=room-[a-z2-9]{20}&n=Room$/);
  });

  it('is named Tournament with a code of random letters alone when its name holds nothing for a code', () => {
    const unnamed = newRoom('​ ', true, true, 'deathmatch');
    expect(unnamed.name).toBe('Tournament');
    const signs = newRoom('★★★', true, true, 'deathmatch');
    expect(signs.name).toBe('★★★');
    expect(signs.code).toMatch(/^[a-z2-9]{6}$/);
  });

  it('gets a long random code when private, a short one when public', () => {
    const random = (code: string) => code.split('-').pop()!.length;
    expect(random(newRoom('Room', false, true, 'deathmatch').code)).toBe(20);
    expect(random(newRoom('Room', true, true, 'deathmatch').code)).toBe(6);
  });
});
