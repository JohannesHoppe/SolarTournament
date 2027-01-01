import { describe, expect, it } from 'vitest';
import { MISSIONS } from './campaign';
import { wantedName } from './missions';
import { deedOf, reasonOf } from './reasons';

describe('why a side job is flown', () => {
  const contracts = MISSIONS.filter((mission) => mission.courier || mission.ambush || mission.mining || mission.smuggle);

  it('gives every contract at every place a reason of its own, short enough for the map’s card', () => {
    const reasons = contracts.map((mission) => reasonOf(mission));
    expect(contracts.length).toBeGreaterThan(50);
    expect(contracts.filter((mission) => !reasonOf(mission)).map((mission) => mission.id)).toEqual([]);
    expect(new Set(reasons).size).toBe(contracts.length);
    for (const reason of reasons) expect(reason!.split(' ').length, reason!).toBeLessThanOrEqual(17);
  });

  it('says of every wanted face what it has done, no two the same', () => {
    const wanted = MISSIONS.filter((mission) => mission.bounty).map(wantedName);
    expect(wanted.filter((name) => !deedOf(name))).toEqual([]);
    expect(new Set(wanted.map(deedOf)).size).toBe(wanted.length);
  });

  it('leaves the jobs that say it themselves alone', () => {
    expect(reasonOf(MISSIONS.find((mission) => mission.bounty)!)).toBeNull();
    expect(reasonOf(MISSIONS.find((mission) => mission.id === 'lamplighter')!)).toBeNull();
  });
});
