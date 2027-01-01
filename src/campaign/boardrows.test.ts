import { describe, expect, it } from 'vitest';
import { againPay, bonusOf, CHAPTERS, chapterOf, doneJobs, placeOf, rankShare, SO_FAR, starsOf, storyCard } from './boardrows';
import { AGAIN_SHARE, campaignFrom, freshCampaign, MEDAL_SHARE, MISSIONS, RANKS, type Campaign, type MissionId } from './campaign';

const mission = (id: string) => MISSIONS.find((m) => m.id === id)!;
const story = MISSIONS.filter((m) => !m.side && !m.pit && !m.open);
/** The story done up to (and with) `last`. */
const upTo = (last: MissionId, more: Partial<Campaign> = {}): Campaign => ({ ...freshCampaign(), done: story.slice(0, story.findIndex((m) => m.id === last) + 1).map((m) => m.id), ...more });

describe('the star map’s rows', () => {
  it('give every story job a place of the story and a chapter, never going back as the story goes on', () => {
    let last = 0;
    for (const job of story) {
      const place = placeOf(job);
      expect(place, job.id).not.toBeNull();
      const chapter = chapterOf(job);
      expect(chapter, job.id).not.toBeNull();
      expect(chapter!, job.id).toBeGreaterThanOrEqual(last);
      last = chapter!;
    }
    expect(chapterOf(mission('coldBoot'))).toBe(0);
    expect(chapterOf(mission('lamplighter'))).toBe(1);
    expect(chapterOf(mission('hollowJack'))).toBe(CHAPTERS.ganymede);
    // the Games' first round is flown in the Rings, in the story's last chapter
    expect(placeOf(mission('firstRound'))).toBe('rings');
    expect(chapterOf(mission('firstRound'))).toBe(19);
    expect(last).toBe(19);
  });

  it('name a side job’s place, a trip by its drills, and the drill reached in a job that moves', () => {
    expect(placeOf(mission('courier:occator'))).toBe('occator');
    expect(placeOf(mission('terminatorRun'))).toBe('mercury');
    // the Ring Trials are flown in the Rings of Saturn
    expect(placeOf(mission('trialRace'))).toBe('rings');
    // a place outside the story has no chapter
    expect(chapterOf({ ...mission('terminatorRun'), id: 'terminatorRun' })).toBeNull();
    expect(chapterOf({ ...mission('lamplighter'), drills: [] })).toBeNull();
    // the drill reached decides: Rheasilvia's job flies at Patience's galley over Vesta
    const rheasilvia = mission('rheasilvia');
    expect(placeOf(rheasilvia, 99)).toBe(placeOf(rheasilvia, rheasilvia.drills.length - 1));
  });

  it('show the story’s next job with its figures, and none once all that is built is flown', () => {
    const card = storyCard(upTo('coldBoot', { step: 1 }))!;
    expect(card.mission.id).toBe('lamplighter');
    expect(card).toMatchObject({ place: 'boneyard', chapter: 1, pay: 150, ratings: 10, gold: null, resumed: true });
    expect(storyCard(upTo('coldBoot'))!.resumed).toBe(false);
    // a job that pays nothing earns nothing either
    expect(storyCard(upTo('dockingLane'))).toMatchObject({ pay: 0, ratings: 0 });
    expect(storyCard({ ...freshCampaign(), done: story.map((m) => m.id) })).toBeNull();
  });

  it('give a job its stars as won or open, and none it cannot win', () => {
    const courier = mission('courier:rheasilvia');
    const campaign = campaignFrom(JSON.stringify({ done: ['coldBoot', 'lamplighter', 'rheasilvia', 'courier:rheasilvia'], medals: ['lamplighter'], golds: ['courier:rheasilvia'], masters: [] }));
    expect(starsOf(mission('lamplighter'), campaign)).toEqual({ medal: 'won', gold: null, master: 'open' });
    expect(starsOf(courier, campaign)).toEqual({ medal: 'open', gold: 'won', master: 'open' });
    // a job that pays nothing has no stars
    expect(starsOf(mission('coldBoot'), campaign)).toEqual({ medal: null, gold: null, master: null });
    expect(bonusOf(courier)).toBe(Math.round(courier.pay * MEDAL_SHARE));
  });

  it('fill the rank’s bar from its rank towards the next, full past the last', () => {
    expect(rankShare(0)).toBe(0);
    expect(rankShare(RANKS[1].from / 2)).toBeCloseTo(0.5);
    expect(rankShare(RANKS[1].from)).toBe(0);
    expect(rankShare(RANKS[RANKS.length - 1].from + 1)).toBe(1);
  });

  it('pay a job flown again its whole pay while owed, a side job its client’s fee, any other nothing', () => {
    const courier = mission('courier:rheasilvia');
    const campaign = { ...upTo('liveTarget'), owed: ['liveTarget' as MissionId] };
    expect(againPay(mission('liveTarget'), campaign)).toBe(mission('liveTarget').pay);
    expect(againPay(mission('lamplighter'), campaign)).toBe(0);
    expect(againPay(courier, campaign)).toBe(Math.round(courier.pay * AGAIN_SHARE));
    expect(doneJobs(campaign).map((m) => m.id)).toEqual(['coldBoot', 'lamplighter', 'liveTarget']);
  });

  it('tell what happened last in every chapter of the story, in a line or two', () => {
    const chapters = [...new Set(MISSIONS.filter((m) => !m.side && !m.bar && !m.pit && !m.open).map(chapterOf))].filter((chapter) => chapter !== null);
    expect(chapters.length).toBeGreaterThanOrEqual(19);
    for (const chapter of chapters) {
      expect(SO_FAR[chapter], `chapter ${chapter}`).toBeTruthy();
      expect(SO_FAR[chapter].split(/\s+/).length, SO_FAR[chapter]).toBeLessThanOrEqual(24);
    }
  });
});
