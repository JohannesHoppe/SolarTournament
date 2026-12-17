import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../test/storage';
import { defaultRivals, keepSolo, loadSolo, SOLO_DEFAULT, SOLO_KEY, soloFrom } from './solo';
import { BOT_NAMES } from '../ship/bots';
import { TOURNAMENT_SIZE } from '../net/session';
import { DEFAULT_ARENA } from '../world/arenas';

describe('the solo round a Host chose', () => {
  it('is a race in the default arena against a full grid until the Host chooses otherwise', () => {
    expect(soloFrom(null)).toEqual({ mode: 'race', arena: DEFAULT_ARENA.id, rivals: SOLO_DEFAULT.rivals });
    expect(SOLO_DEFAULT.rivals).toHaveLength(TOURNAMENT_SIZE - 1);
    for (const name of SOLO_DEFAULT.rivals) expect(BOT_NAMES).toContain(name);
  });

  it('keeps what the Host chose: a mode, an arena or chance, fewer rivals', () => {
    const kept = soloFrom(JSON.stringify({ mode: 'flag', arena: null, rivals: ['Kessler', 'Laika'] }));
    expect(kept.mode).toBe('flag');
    expect(kept.arena).toBeNull();
    // in the order of the bots, whatever order they were kept in
    expect(kept.rivals).toEqual(BOT_NAMES.filter((name) => name === 'Kessler' || name === 'Laika'));
    expect(soloFrom(JSON.stringify({ arena: 'belt' })).arena).toBe('belt');
    expect(soloFrom(JSON.stringify({ rivals: [] })).rivals).toEqual([]);
  });

  it('falls back to the default for whatever a kept entry gets wrong, and never seats more than a grid', () => {
    const wrong = soloFrom(JSON.stringify({ mode: 'golf', arena: 'atlantis', rivals: ['Nobody', 7] }));
    expect(wrong).toEqual({ mode: 'race', arena: DEFAULT_ARENA.id, rivals: [] });
    // the campaign's places are no arena of a solo round
    expect(soloFrom(JSON.stringify({ arena: 'boneyard' })).arena).toBe(DEFAULT_ARENA.id);
    expect(soloFrom(JSON.stringify({ rivals: 'Kessler' })).rivals).toEqual(SOLO_DEFAULT.rivals);
    expect(soloFrom(JSON.stringify({ rivals: [...BOT_NAMES, ...BOT_NAMES] })).rivals).toHaveLength(Math.min(BOT_NAMES.length, TOURNAMENT_SIZE - 1));
    for (const broken of ['{', 'null', '[]']) expect(soloFrom(broken)).toEqual({ mode: 'race', arena: DEFAULT_ARENA.id, rivals: SOLO_DEFAULT.rivals });
  });

  it('hands out the default rivals as a list of their own, so a change to a choice never changes the default', () => {
    const rivals = defaultRivals();
    rivals.pop();
    soloFrom(null).rivals.pop();
    soloFrom('{').rivals.pop();
    expect(defaultRivals()).toHaveLength(TOURNAMENT_SIZE - 1);
  });

  it('is kept in the browser under SOLO_KEY and read back from there', () => {
    const storage = memoryStorage();
    expect(loadSolo()).toEqual(soloFrom(null));
    const choice = { mode: 'survival' as const, arena: null, rivals: ['Kessler'] };
    keepSolo(choice);
    expect([JSON.parse(storage.get(SOLO_KEY)!), loadSolo()]).toEqual([choice, choice]);
  });
});
