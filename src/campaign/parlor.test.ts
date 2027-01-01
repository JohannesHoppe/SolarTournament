import { describe, expect, it } from 'vitest';
import { CAMPAIGN, KESH } from '../music/lines';
import { campaignFrom, freshCampaign, PRINT_PRICE } from './campaign';
import { type Answer, BOTTLE_CHANCE, BOTTLE_TAB, barFrom, bottleStands, freshBar, type Happening, Parlor, type ThingId, THINGS } from './parlor';
import { SHOT_WORDS } from './prints';

function visit(campaign = freshCampaign()) {
  const said: string[] = [];
  const happened: Happening[] = [];
  const thoughts: string[] = [];
  const parlor = new Parlor({ campaign, keep: (change) => change(campaign), say: (lines) => said.push(...lines), think: (thought) => thoughts.push(thought), happen: (what) => happened.push(what) });
  const answer = (start: string) => {
    const found = parlor.answers().find(({ text }) => text.startsWith(start));
    if (!found) throw new Error(`no answer "${start}" among ${parlor.answers().map(({ text }) => text)}`);
    parlor.pick(found);
  };
  return { campaign, parlor, said, thoughts, happened, answer };
}

/** A campaign as many jobs in as it takes until the drunk's bottle stands there, or does not. */
function evening(full: boolean) {
  const campaign = freshCampaign();
  while (bottleStands(campaign) !== full) campaign.flown++;
  return campaign;
}

describe('the talk at the bar', () => {
  it('opens with the first drink, two or three answers at a time, and leads back to the counter from every one', () => {
    const start = visit().parlor.answers();
    expect(start.length).toBe(3);
    const walk = (path: number[]) => {
      const v = visit();
      for (const i of path) v.parlor.pick(v.parlor.answers()[i]);
      return v;
    };
    for (let a = 0; a < 3; a++)
      for (let b = 0; b < walk([a]).parlor.answers().length; b++) {
        const open = walk([a, b]).parlor.answers();
        expect(open.length).toBeGreaterThan(0);
        expect(open.length).toBeLessThanOrEqual(3);
      }
  });

  it('never repeats what was said, on this visit or the next', () => {
    const first = visit();
    first.answer('A drink');
    first.answer('What’s that old');
    first.answer('Forget him');
    expect(first.said).toEqual([KESH.manners, KESH.staring, KESH.soft]);
    const next = visit(first.campaign);
    const texts = next.parlor.answers().map(({ text }) => text);
    expect(texts.some((text) => text.startsWith('A drink') || text.startsWith('What’s that old'))).toBe(false);
  });

  it('is turned down until asked twice: the night costs a good bottle, comes once, and a no stays a no', () => {
    const v = visit();
    v.answer('And what does');
    v.answer('I could pay');
    v.answer('How does anybody');
    v.answer('And since');
    v.answer('I’ve got a night');
    // no bottle, no night
    expect(v.parlor.answers().some(({ text }) => text.startsWith('I brought'))).toBe(false);
    v.campaign.kit.push('bottle');
    v.answer('I brought');
    expect(v.happened).toEqual(['night']);
    expect(v.campaign.kit).toEqual([]);
    v.parlor.wake();
    expect(v.said.slice(-2)).toEqual([KESH.morning, CAMPAIGN.barNight]);
    v.campaign.kit.push('bottle');
    expect(v.parlor.answers().some(({ text }) => text.startsWith('I brought'))).toBe(false);
    v.answer('Same again');
    expect(v.said.at(-1)).toBe(KESH.habit);
    expect(v.campaign.kit).toEqual(['bottle']);
    expect(v.parlor.answers().some(({ text }) => text.startsWith('Same again'))).toBe(false);
  });

  it('lets the Host come back to the long nights on another visit, and takes no answer that is not open', () => {
    const v = visit();
    v.answer('A drink');
    v.answer('How does anybody');
    v.answer('I’m sorry');
    v.answer('About those');
    v.answer('That sounds');
    expect(v.said.at(-1)).toBe(KESH.lonely);
    // he sees too late what she meant
    expect(v.thoughts).toHaveLength(1);
    const before = v.said.length;
    v.parlor.pick({ text: 'x', says: ['x'], to: 'hub' } as Answer);
    expect(v.said.length).toBe(before);
    expect(visit(v.campaign).parlor.answers().some(({ text }) => text.startsWith('About those'))).toBe(true);
  });
});

describe('the price of a big mouth', () => {
  /** The regular who stares, answered with the line that starts with `answer`; the campaign after it. */
  const stared = (answer: string) => {
    const campaign = freshCampaign();
    const parlor = new Parlor({ campaign, keep: (change) => change(campaign), say: () => {}, think: () => {}, happen: () => {} });
    for (const start of ['A drink, then', 'What’s that old', answer]) parlor.pick(parlor.answers().find(({ text }) => text.startsWith(start))!);
    return campaign;
  };
  it('is a black eye for the best line, and nothing for the others', () => {
    expect(stared('I’ve scraped').quirk).toBe('blackEye');
    expect(stared('Forget him').quirk).toBeNull();
    expect(stared('Does your brother').quirk).toBeNull();
  });

  it('is twenty coins for asking what the landlady costs, never more than he has', () => {
    for (const [coins, left] of [[100, 80], [5, 0]]) {
      const campaign = { ...freshCampaign(), coins };
      const parlor = new Parlor({ campaign, keep: (change) => change(campaign), say: () => {}, think: () => {}, happen: () => {} });
      parlor.pick(parlor.answers().find(({ text }) => text.startsWith('And what does the landlady'))!);
      expect(campaign.coins).toBe(left);
    }
  });
});

describe('one joke too many', () => {
  const insulted = () => {
    const v = visit();
    v.answer('A drink');
    expect(v.parlor.answers().some(({ text }) => text.startsWith('Hey, filter'))).toBe(false);
    v.answer('What’s that old');
    v.answer('Forget him');
    Object.assign(v.campaign, { coins: 500, kit: ['boots'], quirk: 'blackEye' });
    v.answer('Hey, filter');
    expect(v.said.at(-1)).toBe(KESH.gun);
    return v;
  };

  it('gets the clone shot: the next one printed and paid, what it wore gone, its joke in the logbook, once a campaign', () => {
    const v = insulted();
    v.answer('Him?');
    expect(v.happened).toEqual(['shot']);
    expect(v.campaign).toMatchObject({ coins: 500 - PRINT_PRICE, stamps: 1, kit: [], quirk: null, lastWords: [SHOT_WORDS] });
    expect(campaignFrom(JSON.stringify(v.campaign)).lastWords).toEqual([SHOT_WORDS]);
    v.parlor.wake();
    expect(v.said.slice(-2)).toEqual([KESH.onTheWall, CAMPAIGN.barShot]);
    expect(v.thoughts).toHaveLength(1);
    expect(visit(v.campaign).parlor.answers().some(({ text }) => text.startsWith('Hey, filter'))).toBe(false);
  });

  it('is taken back for nothing, and can be made again another evening', () => {
    const v = insulted();
    v.answer('All right');
    expect([v.said.at(-1), v.happened, v.campaign.coins]).toEqual([KESH.learns, [], 500]);
    expect(visit(v.campaign).parlor.answers().some(({ text }) => text.startsWith('Hey, filter'))).toBe(true);
  });
});

describe('Kesh’s bigger cave', () => {
  it('is named once the Host has heard of her husband’s, and wanted once it offers to finish it', () => {
    const v = visit();
    v.answer('A drink');
    const asks = () => v.parlor.answers().some(({ text }) => text.startsWith('How much bigger'));
    expect(asks()).toBe(false);
    v.answer('How does anybody');
    v.answer('I’m sorry');
    v.answer('How much bigger');
    v.answer('Do you dance');
    expect(v.said.slice(-2)).toEqual([KESH.bigger, KESH.lowCeiling]);
    expect(v.campaign.needs.found).toEqual([]);
    expect(asks()).toBe(false);
    // asked again on another visit
    const next = visit(v.campaign);
    next.answer('How much bigger');
    next.answer('Then let’s');
    expect(next.said.at(-1)).toBe(KESH.finish);
    expect(next.campaign.needs.found).toEqual(['kesh']);
    expect(visit(v.campaign).parlor.answers().some(({ text }) => text.startsWith('How much bigger'))).toBe(false);
  });

  it('is danced in once, after it is blown', () => {
    const v = visit();
    v.answer('A drink');
    expect(v.parlor.answers().some(({ text }) => text.startsWith('Shall we'))).toBe(false);
    v.campaign.done.push('keshsCave');
    v.answer('Shall we');
    expect(v.happened).toEqual(['dance']);
    v.parlor.wake();
    expect(v.said.slice(-3)).toEqual([KESH.dance, KESH.danced, CAMPAIGN.barDance]);
    expect(v.parlor.answers().some(({ text }) => text.startsWith('Shall we'))).toBe(false);
    expect(barFrom(v.campaign.bar)).toEqual(v.campaign.bar);
  });
});

describe('the things to touch', () => {
  it('has two bottles fall and the third thrown, on the Host’s tab and never below nothing; then hands on the counter', () => {
    for (const [coins, left] of [[100, 100 - BOTTLE_TAB], [5, 0]]) {
      const v = visit();
      v.campaign.coins = coins;
      for (let i = 0; i < 4; i++) v.parlor.touch('bottle');
      expect(v.happened).toEqual(['fall', 'fall', 'throw']);
      expect(v.said).toEqual([KESH.watchIt, KESH.meanIt, KESH.tab, KESH.hands]);
      expect(v.campaign.coins).toBe(left);
    }
  });

  it('gives the drunk’s full bottle away for nothing, once an evening, one to a clone', () => {
    const v = visit(evening(true));
    const { coins } = v.campaign;
    v.parlor.touch('drunk');
    expect(v.happened).toEqual(['take']);
    expect(v.campaign.kit).toEqual(['bottle']);
    expect(v.campaign.coins).toBe(coins);
    expect(v.said).toEqual([CAMPAIGN.barTaken]);
    v.parlor.touch('drunk');
    expect(v.said.at(-1)).toBe(KESH.paidUp);
    const carrying = visit(evening(true));
    carrying.campaign.kit.push('bottle');
    carrying.parlor.touch('drunk');
    expect(carrying.said).toEqual([CAMPAIGN.barTwo]);
    expect(carrying.campaign.kit).toEqual(['bottle']);
    const none = visit(evening(false));
    none.parlor.touch('drunk');
    expect(none.said).toEqual([KESH.paidUp]);
    expect(none.campaign.kit).toEqual([]);
  });

  it('stands a full bottle there some evenings and not others, the same however often the Host comes back', () => {
    const campaign = freshCampaign();
    let full = 0;
    for (campaign.flown = 0; campaign.flown < 400; campaign.flown++) {
      if (bottleStands(campaign)) full++;
      expect(bottleStands(campaign)).toBe(bottleStands(campaign));
    }
    expect(full / 400).toBeCloseTo(BOTTLE_CHANCE, 1);
  });

  it('says something to everything it names', () => {
    for (const thing of Object.keys(THINGS) as ThingId[]) {
      const v = visit();
      v.parlor.touch(thing);
      expect(v.said.length).toBe(1);
    }
  });
});

describe('what the bar remembers', () => {
  it('is kept with the campaign, whatever an edit made of it', () => {
    expect(barFrom(undefined)).toEqual(freshBar());
    expect(barFrom(null)).toEqual(freshBar());
    expect(barFrom({ said: 'night', knocked: -4, took: 'x' })).toEqual(freshBar());
    expect(barFrom({ said: ['night', 'hat', 'night'], knocked: 2, took: 7 })).toEqual({ said: ['night'], knocked: 2, took: 7 });
    const v = visit();
    v.answer('A drink');
    v.parlor.touch('bottle');
    expect(campaignFrom(JSON.stringify(v.campaign)).bar).toEqual({ said: ['drink'], knocked: 1, took: -1 });
  });
});
