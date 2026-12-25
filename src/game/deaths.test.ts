import { describe, expect, it } from 'vitest';
import type { Zone } from '../ship/ship';
import { COMET_DEATHS, FLEET_DEATHS, HIT_WORDS, KILL_POINTS, KNOCKOUT_SECONDS, KNOCKOUTS, NOVA_KILL_CREDIT, RACE_KILL_POINTS, SHOVE_SPEED, WELL_DEATHS, ZONE_MESSAGES, type DeathCause } from './deaths';

/** Every cause of death, each with what deals it: the place itself (a crash a shove can end in) or a killer's weapon. */
const CAUSES: Record<NonNullable<DeathCause>, 'place' | 'weapon'> = {
  rock: 'place',
  wreck: 'place',
  ministry: 'place',
  well: 'place',
  air: 'place',
  sun: 'place',
  flare: 'place',
  comet: 'place',
  battery: 'weapon',
  exhaust: 'weapon',
  blast: 'weapon',
  reactor: 'weapon',
  charge: 'weapon',
  nova: 'weapon',
  self: 'weapon',
  plume: 'weapon',
  shower: 'weapon',
  ram: 'weapon',
  knockout: 'weapon',
  burnout: 'weapon',
};
const ZONES: Zone[] = ['reactor', 'drive', 'thrusters', 'armor'];

describe('deaths', () => {
  it('takes a crash after a shove for a knockout only where the place itself killed', () => {
    const places = Object.entries(CAUSES).filter(([, by]) => by === 'place').map(([cause]) => cause);
    expect([...KNOCKOUTS].sort()).toEqual(places.sort());
    expect(KNOCKOUTS.has(null)).toBe(false);
    expect(SHOVE_SPEED).toBe(100);
    expect(KNOCKOUT_SECONDS).toBe(3);
  });

  it('names how the battleship and a comet killed, each cause once', () => {
    const named = [...Object.keys(FLEET_DEATHS), ...Object.keys(COMET_DEATHS)];
    expect(new Set(named).size).toBe(named.length);
    for (const cause of named) expect(CAUSES).toHaveProperty(cause);
    expect(Object.keys(FLEET_DEATHS).sort()).toEqual(['battery', 'blast', 'exhaust']);
    expect(Object.keys(COMET_DEATHS).sort()).toEqual(['comet', 'shower']);
    expect(Object.keys(WELL_DEATHS).sort()).toEqual(['giant', 'hole']);
  });

  it('says where every zone a hit breaks was struck', () => {
    expect(Object.keys(HIT_WORDS).sort()).toEqual([...ZONES].sort());
    expect(Object.keys(ZONE_MESSAGES).sort()).toEqual([...ZONES].sort());
    for (const zone of ZONES) expect(ZONE_MESSAGES[zone]).not.toBe('');
  });

  it('pays a kill more than in a race, a nova kill twice', () => {
    expect(KILL_POINTS).toBeGreaterThan(RACE_KILL_POINTS);
    expect(NOVA_KILL_CREDIT).toBe(2);
  });
});
