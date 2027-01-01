import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { doneJobs } from './boardrows';
import { freshCampaign, goldOf, hasMedal, type MissionId } from './campaign';
import { MISSIONS } from './missions';
import { hinted, wallFull, owesMemory, MEMORY_IDS, MEMORY_WARMTH, MEMORIES, memoriesOf, warmthOf } from './memories';
import { CARDS } from './prints';
import { playedThrough, progressOf } from './progress';

import { photoOf } from '../world/bunk';
import { HUNT_PLACES, TAG_IDS } from './finds';
import { NEEDS } from './talks';
import { GLOW_JOBS, lived, WANT_FALL } from './wants';

const everything = () => {
  const campaign = freshCampaign();
  campaign.done = MISSIONS.map((mission) => mission.id);
  campaign.needs = { found: [...NEEDS], met: [...NEEDS] };
  campaign.choices = ['stayedForCake', 'flewHim', 'tookHim'];
  return campaign;
};

describe('the Host’s good memories', () => {
  it('has a photograph of every one', () => {
    expect(MEMORY_IDS.filter((id) => !existsSync(`public${photoOf(id)}`))).toEqual([]);
  });

  it('has none at the start and one for every need met and every good deed', () => {
    expect(memoriesOf(freshCampaign())).toEqual([]);
    expect(memoriesOf(everything())).toEqual([...MEMORY_IDS]);
    // nobody the Host can make happy goes without one
    for (const who of NEEDS) expect(memoriesOf({ done: [], choices: [], needs: { found: [who], met: [who] } })).toEqual([who]);
  });

  it('names nobody the Host has not met', () => {
    const campaign = freshCampaign();
    expect(MEMORY_IDS.filter((id) => hinted(id, campaign))).toEqual([]);
    for (const id of MEMORY_IDS) {
      expect(MISSIONS.some((mission) => mission.id === MEMORIES[id].from), id).toBe(true);
      expect(hinted(id, { ...campaign, done: [MEMORIES[id].from] })).toBe(true);
    }
  });

  it('can never be missed: an errand is flown again until its memories are won, and no longer', () => {
    const campaign = freshCampaign();
    const errands = [...new Set(MEMORY_IDS.flatMap((id) => MEMORIES[id].errand ?? []))] as MissionId[];
    expect(errands.length).toBeGreaterThan(0);
    campaign.done = errands;
    expect(doneJobs(campaign).map(({ id }) => id).sort()).toEqual([...errands].sort());
    campaign.choices = ['stayedForCake', 'flewHim'];
    expect(owesMemory('tableForTwelve', campaign)).toBe(false);
    expect(doneJobs(campaign).map(({ id }) => id)).toEqual(['automaticRenewal']);
    campaign.choices.push('tookHim');
    expect(doneJobs(campaign)).toEqual([]);
  });

  it('slows the fall of the needs a little each, and keeps the good feeling once all are won', () => {
    expect(warmthOf(freshCampaign())).toBe(1);
    const campaign = everything();
    expect(wallFull(campaign)).toBe(true);
    expect(warmthOf(campaign)).toBeCloseTo(1 - MEMORY_WARMTH * MEMORY_IDS.length);
    campaign.wants.glow = 0;
    lived(campaign, false);
    expect(campaign.wants.level.food).toBeCloseTo(1 - WANT_FALL.food * warmthOf(campaign));
    expect(campaign.wants.glow).toBe(GLOW_JOBS);
  });
});

describe('how much of the campaign is played through', () => {
  it('starts at nothing, every total known', () => {
    const rows = progressOf(freshCampaign());
    for (const { name, done, total } of rows) {
      expect(done, name).toBe(0);
      expect(total, name).toBeGreaterThan(0);
    }
    expect(playedThrough(freshCampaign())).toBe(0);
  });

  it('is through only with everything done and found', () => {
    const campaign = everything();
    expect(playedThrough(campaign)).toBeLessThan(100);
    campaign.medals = MISSIONS.filter(hasMedal).map(({ id }) => id);
    campaign.masters = [...campaign.medals];
    campaign.golds = MISSIONS.filter((mission) => goldOf(mission) !== null).map(({ id }) => id);
    campaign.tags = [...TAG_IDS];
    campaign.chips = [...HUNT_PLACES];
    campaign.album = CARDS.slice(1);
    expect(playedThrough(campaign)).toBe(99);
    campaign.album = [...CARDS];
    expect(progressOf(campaign).filter(({ done, total }) => done !== total)).toEqual([]);
    expect(playedThrough(campaign)).toBe(100);
  });
});
