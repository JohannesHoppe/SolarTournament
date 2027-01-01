import { describe, expect, it } from 'vitest';
import { type Campaign, complete, freshCampaign, MISSIONS, nextMission, pitNight, sideTrips } from './campaign';
import { Parlor, type ParlorPorts, type Talk } from './parlor';
import { Conversation } from './talks';
import { CONTENT, freshWants, glow, GLOW_JOBS, HAGGLE, jobFlown, onHisMind, onStrike, openWants, satisfy, SPLURGE_FILL, SPLURGE_PRICE, struck, thoughtsOn, type Want, WANT_FALL, WANTS, wantsFrom, type Way, waysTo } from './wants';

const RICH = 10_000;

describe("the Host's needs", () => {
  it('fall by the jobs flown, thrill first, and only where the story has opened their place', () => {
    const wants = freshWants();
    jobFlown(wants, ['food', 'thrill'], RICH);
    expect(wants.level).toEqual({ food: 1 - WANT_FALL.food, thrill: 1 - WANT_FALL.thrill, company: 1, tenderness: 1 });
    expect(Math.max(...Object.values(WANT_FALL))).toBe(WANT_FALL.thrill);
  });

  it('warn once when they run empty, and a job later the Host helps himself on the wallet', () => {
    const wants = freshWants();
    wants.level.food = 0.1;
    expect(jobFlown(wants, WANTS, RICH)).toEqual({ warns: ['food'], splurged: null, cost: 0, strike: false });
    expect(jobFlown(wants, WANTS, RICH)).toMatchObject({ splurged: 'food', cost: SPLURGE_PRICE.food });
    expect(wants.level.food).toBe(SPLURGE_FILL);
    expect(wants.warned).not.toContain('food');
  });

  it('cost no more than the wallet holds, so nobody is driven into debt by them', () => {
    for (const [wallet, cost] of [[50, 50], [0, 0], [-20, 0]]) {
      const wants = wantsFrom({ level: { food: 0 }, warned: ['food'] });
      expect(jobFlown(wants, WANTS, wallet)).toMatchObject({ splurged: 'food', cost });
    }
  });

  it('cost nothing when met in time', () => {
    const wants = freshWants();
    wants.level.food = 0;
    wants.warned = ['food'];
    satisfy(wants, 'food');
    expect(wants).toMatchObject({ level: { food: 1 }, warned: [] });
    expect(jobFlown(wants, WANTS, RICH).splurged).toBeNull();
  });

  it('end in a strike once all of them are empty, until one is met', () => {
    const wants = wantsFrom({ level: { food: 0, thrill: 0, company: 0, tenderness: 0 } });
    expect(jobFlown(wants, WANTS, RICH)).toMatchObject({ strike: true, splurged: null, cost: 0 });
    satisfy(wants, 'company', 0.3);
    expect(onStrike(wants, WANTS)).toBe(false);
    expect(onStrike(wants, [])).toBe(false);
  });

  it('fall half as fast while a good deed glows, for a few jobs', () => {
    const wants = freshWants();
    glow(wants);
    jobFlown(wants, WANTS, RICH);
    expect(wants.level.food).toBe(1 - WANT_FALL.food / 2);
    for (let i = 1; i < GLOW_JOBS; i++) jobFlown(wants, WANTS, RICH);
    expect(wants.glow).toBe(0);
  });

  it('are read back as kept, and nothing an edit put there survives', () => {
    const wants = freshWants();
    jobFlown(wants, WANTS, RICH);
    expect(wantsFrom(JSON.parse(JSON.stringify(wants)))).toEqual(wants);
    for (const broken of [null, 7, 'x', { level: 3 }, { level: { food: 9, thrill: 'a' }, warned: ['food', 'gold'], glow: 99, lonely: 'x', poem: 1 }]) expect(wantsFrom(broken)).toEqual(freshWants());
  });
});

const NONE = { food: 0, thrill: 0, company: 0, tenderness: 0 };
const starve = (campaign: Campaign) => Object.assign(campaign.wants, { level: { ...NONE }, warned: [] });
const portsOf = (campaign: Campaign, said: string[] = []): ParlorPorts => ({ campaign, keep: (change) => change(campaign), say: (lines) => void said.push(...lines), think: () => {}, happen: () => {} });

/** Goes where the board's button leads and says what the answers offer, the first each time, until `want` is met or nothing is left to say. */
function visit(way: Way, want: Want, campaign: Campaign) {
  if (way.to === 'pit') return void pitNight(campaign, 0);
  const ports = portsOf(campaign);
  const talk: Talk = way.to === 'gullet' ? new Parlor(ports) : new Conversation(way.to === 'yelkasTable' ? 'soup' : 'galley', ports);
  for (let turn = 0; turn < 12 && campaign.wants.level[want] === 0; turn++) {
    const [answer] = talk.answers();
    if (!answer) return;
    talk.pick(answer);
  }
}

describe("the Host's needs along the story", () => {
  /** The story's jobs one after the other, `look` called before each. */
  const walk = (look: (campaign: Campaign, job: string) => void) => {
    const campaign = freshCampaign();
    for (let mission = nextMission(campaign); mission; mission = nextMission(campaign)) {
      look(campaign, mission.id);
      complete(campaign, mission);
    }
    look(campaign, 'the end');
    return campaign;
  };

  it('leave nobody stuck: with all of them empty and not a coin, each is met at every point of the story, again and again', () => {
    walk((campaign, job) => {
      for (const want of openWants(campaign)) {
        const copy: Campaign = structuredClone(campaign);
        for (let again = 0; again < 3; again++) {
          starve(copy);
          copy.coins = 0;
          const [way] = waysTo(want, copy);
          expect(way, `${want} before ${job}`).toBeDefined();
          visit(way, want, copy);
          expect(copy.wants.level[want], `${want} before ${job}, visit ${again + 1}`).toBeGreaterThan(0.5);
          expect(copy.coins).toBe(way.to === 'pit' ? copy.coins : 0);
          copy.flown++;
        }
      }
    });
  });

  it('meet every need by every button the board shows but the one that warms nobody', () => {
    walk((campaign, job) => {
      campaign.wants.lonely = true;
      for (const want of openWants(campaign))
        for (const way of waysTo(want, campaign)) {
          if (way.to === 'warmHands') {
            expect(sideTrips(campaign).map((mission) => mission.id)).toContain('warmHands');
            continue;
          }
          const copy: Campaign = structuredClone(campaign);
          starve(copy);
          visit(way, want, copy);
          expect(copy.wants.level[want], `${way.label} before ${job}`).toBeGreaterThan(0);
        }
    });
  });

  it('are shown only once the story has opened where they are met: food and company at the galley, thrill and tenderness at the bar', () => {
    const seen = new Map<Want, string>();
    walk((campaign, job) => openWants(campaign).forEach((want) => seen.has(want) || seen.set(want, job)));
    const after = (id: string) => MISSIONS.filter((mission) => !mission.side && !mission.pit)[MISSIONS.filter((mission) => !mission.side && !mission.pit).findIndex((mission) => mission.id === id) + 1].id;
    expect(Object.fromEntries(seen)).toEqual({ food: after('rheasilvia'), company: after('rheasilvia'), thrill: after('occator'), tenderness: after('occator') });
  });

  it('keep Warm Hands off the board until the Host has once been lonely', () => {
    const campaign = freshCampaign();
    campaign.done = MISSIONS.filter((mission) => !mission.side && !mission.pit).map((mission) => mission.id);
    const offered = () => sideTrips(campaign).some((mission) => mission.id === 'warmHands');
    expect(offered()).toBe(false);
    campaign.wants.level.tenderness = 0.01;
    jobFlown(campaign.wants, WANTS, 0);
    expect(offered()).toBe(true);
  });

  it('stop the story only once all four are open and empty, and a single one met lets it go on', () => {
    const campaign = freshCampaign();
    starve(campaign);
    campaign.done = ['rheasilvia'];
    expect(struck(campaign)).toBe(false);
    campaign.done.push('occator');
    expect(struck(campaign)).toBe(true);
    expect(onHisMind(campaign)).toContain('not flying anywhere');
    visit(waysTo('company', campaign)[0], 'company', campaign);
    expect(struck(campaign)).toBe(false);
  });

  it('pay a tenth more for a job begun with all of them well met, and nothing before there are any', () => {
    const job = MISSIONS.find((mission) => mission.id === 'peakRun')!;
    const paid = (done: Campaign['done'], level: number) => {
      const campaign = freshCampaign();
      campaign.done = done;
      for (const want of WANTS) campaign.wants.level[want] = level;
      return complete(campaign, job);
    };
    expect(paid([], 1).haggled).toBe(0);
    expect(paid(['rheasilvia'], CONTENT - 0.01).haggled).toBe(0);
    const { haggled, kept, cut } = paid(['rheasilvia'], CONTENT);
    expect(haggled / (kept + cut)).toBeCloseTo(HAGGLE * (kept / (kept + cut)), 2);
  });

  it('let the Host say what he did to himself first, then what he misses, and the Commissioner read out her poem once', () => {
    const campaign = freshCampaign();
    campaign.done = ['rheasilvia', 'occator', 'theRidge'];
    campaign.coins = 1000;
    Object.assign(campaign.wants, { level: { food: 0.05, thrill: 1, company: 1, tenderness: 0 }, warned: ['tenderness'] });
    const { mood } = complete(campaign, MISSIONS.find((mission) => mission.id === 'lastTallymen')!);
    expect(mood).toMatchObject({ splurged: 'tenderness', cost: SPLURGE_PRICE.tenderness, warns: ['food'] });
    expect(thoughtsOn(mood!, campaign)).toEqual([expect.stringContaining('Commissioner'), expect.stringContaining('protein paste')]);
    const said: string[] = [];
    const galley = new Conversation('galley', portsOf(campaign, said));
    galley.pick(galley.answers().find((answer) => answer.text.includes('Commissioner'))!);
    expect(said.join()).toContain('landing lights');
    expect(campaign.wants.poem).toBe(false);
  });

  it('get no emptier by a visit that is no work', () => {
    const campaign = freshCampaign();
    campaign.done = ['rheasilvia', 'occator', 'theRidge'];
    const idle = MISSIONS.find((mission) => mission.id === 'warmHands')!;
    expect(complete(campaign, idle).mood).toBeNull();
    expect(campaign.wants.level).toEqual(freshWants().level);
  });
});
