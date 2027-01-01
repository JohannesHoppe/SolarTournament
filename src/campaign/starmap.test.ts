import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '../i18n/i18n';
import { placeOf } from './boardrows';
import { bars, type Campaign, freshCampaign, MISSIONS, type MissionId, sideTrips } from './campaign';
import { HUNT_PLACES } from './finds';
import { holds, knownPlaces, nextPlace, route, signAt, sunDistance } from './starmap';

const story = MISSIONS.filter((m) => !m.side && !m.pit && !m.open);
/** The story done up to (and with) `last`. */
const upTo = (last: MissionId, more: Partial<Campaign> = {}): Campaign => ({ ...freshCampaign(), done: story.slice(0, story.findIndex((m) => m.id === last) + 1).map((m) => m.id), ...more });
const all = (): Campaign => ({ ...freshCampaign(), done: MISSIONS.filter((m) => !m.bar).map((m) => m.id) });

afterEach(() => setLocale('en'));

describe('the star map', () => {
  it('knows one place at the start, the story’s, and gives none of the others away', () => {
    const campaign = upTo('coldBoot');
    expect(nextPlace(campaign)).toBe('boneyard');
    expect(knownPlaces(campaign)).toEqual(['boneyard']);
    expect(route(campaign)).toEqual([]);
  });

  it('has one place the story calls to at every job, always known, with the way to it from the place before', () => {
    for (let k = 1; k < story.length; k++) {
      const campaign = upTo(story[k - 1].id as MissionId);
      const next = nextPlace(campaign);
      expect(next, story[k].id).not.toBeNull();
      expect(knownPlaces(campaign)).toContain(next);
      const calls = route(campaign).filter((leg) => leg.next);
      expect(calls.length).toBeLessThanOrEqual(1);
      if (calls.length) expect(calls[0].to).toBe(next);
      // the way only leads between places the Host knows
      for (const leg of route(campaign)) for (const place of [leg.from, leg.to]) expect(knownPlaces(campaign)).toContain(place);
    }
  });

  it('has a place for every job, bar and errand there is, so nothing on offer is ever lost', () => {
    for (const last of story.map((m) => m.id as MissionId)) {
      const campaign = { ...upTo(last), wants: { ...freshCampaign().wants, lonely: true } };
      const known = knownPlaces(campaign);
      const offered = known.flatMap((place) => {
        const { visits, jobs } = holds(place, campaign, true);
        return [...visits, ...jobs];
      });
      expect(new Set(offered)).toEqual(new Set([...bars(campaign), ...sideTrips(campaign)]));
      expect(offered.length).toBe(new Set(offered).size);
      const again = known.flatMap((place) => holds(place, campaign, true).again.map((m) => m.id));
      expect(again).toEqual(expect.arrayContaining(campaign.done));
    }
    for (const mission of MISSIONS.filter((m) => !m.pit && !m.open)) expect(HUNT_PLACES as readonly unknown[], mission.id).toContain(placeOf(mission));
  });

  it('draws each stretch of the way once, however often it was flown', () => {
    const legs = route(all());
    const keys = legs.map((leg) => [leg.from, leg.to].sort().join());
    expect(new Set(keys).size).toBe(keys.length);
    expect(legs.some((leg) => leg.next)).toBe(false);
  });

  it('hangs a sign where jobs wait or an empty need is met', () => {
    const campaign = upTo('occator');
    expect(signAt('boneyard', upTo('coldBoot'))).toBe('');
    campaign.wants.level.tenderness = 0;
    expect(signAt('occator', campaign)).toContain('Go and see Kesh');
    const jobs = holds('rheasilvia', campaign, true).jobs.length;
    expect(jobs).toBeGreaterThan(0);
    expect(signAt('rheasilvia', campaign)).toContain(jobs === 1 ? '1 job' : `${jobs} jobs`);
  });

  it('counts what waits at several places that stand as one', () => {
    const campaign = upTo('occator');
    const jobs = (place: (typeof HUNT_PLACES)[number]) => holds(place, campaign, true).jobs.length;
    expect(signAt(['boneyard', 'rheasilvia'], campaign)).toContain(`${jobs('boneyard') + jobs('rheasilvia')} job`);
    expect(signAt([], campaign)).toBe('');
  });

  it('orders the places from the sun outward, a moon by its planet', () => {
    const order = knownPlaces(all());
    for (let k = 1; k < order.length; k++) expect(sunDistance(order[k]), order[k]).toBeGreaterThanOrEqual(sunDistance(order[k - 1]));
    expect(order.indexOf('io')).toBeLessThan(order.indexOf('callisto'));
    expect(order.indexOf('callisto')).toBeLessThan(order.indexOf('titan'));
  });
});
