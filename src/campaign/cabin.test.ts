import { describe, expect, it } from 'vitest';
import { Cabin, CABIN_THINGS, SOUVENIRS } from './cabin';
import { type Campaign, freshCampaign, MISSIONS } from './campaign';
import { MEMORY_IDS } from './memories';
import { PIM } from '../music/lines';
import { TAG_IDS } from './finds';
import { CARDS } from './prints';

/** The Host's own cabin (campaign/cabin): what can be touched there, how the eyes go from thing to thing, and what is read. */

function visit(kept: Partial<Campaign> = {}) {
  const campaign = Object.assign(freshCampaign(), { choices: ['ownCabin'] }, kept);
  const said: string[] = [];
  const thought: string[] = [];
  const cabin = new Cabin({ campaign, keep: (change) => change(campaign), say: (lines) => void said.push(...lines), think: (words) => void thought.push(words), happen: () => undefined });
  const answer = (text: string) => cabin.pick(cabin.answers().find((each) => each.text === text)!);
  return { campaign, cabin, said, thought, answer };
}

describe('the Host’s own cabin', () => {
  it('is shown to him by Pim, once', () => {
    const first = visit({ choices: [] });
    expect(first.said).toEqual([PIM.cabin, PIM.logbook]);
    expect(first.thought).toHaveLength(1);
    expect(first.campaign.choices).toEqual(['ownCabin']);
    expect(visit({ choices: first.campaign.choices }).said).toEqual([]);
  });

  it('holds the books only once something is in them', () => {
    expect(visit().cabin.things()).toEqual(['photos', 'shelf', 'tags', 'laptop', 'bed']);
    expect(visit({ lastWords: ['I can explain.'], album: [CARDS[0]] }).cabin.things()).toEqual(Object.keys(CABIN_THINGS));
  });

  it('is gone through by touch: to a thing, close to a piece of it, and back to the door', () => {
    const { cabin, answer } = visit({ done: ['hollowJack', 'wallRun'] });
    expect(cabin.reading()).toBeNull();
    cabin.touch('logbook');
    expect(cabin.thing).toBeNull();
    cabin.touch('shelf');
    expect(cabin.items()).toEqual(['wallRun', 'hollowJack']);
    cabin.look('granary');
    expect(cabin.item).toBeNull();
    cabin.look('hollowJack');
    expect(cabin.reading()!.title).toBe(SOUVENIRS.hollowJack.name);
    answer('Step back.');
    expect([cabin.thing, cabin.item]).toEqual(['shelf', null]);
    answer('Step back.');
    expect(cabin.thing).toBeNull();
    answer('Back to the star map.');
    expect([cabin.over, cabin.answers()]).toEqual([true, []]);
  });

  it('is gone through whole by the answers alone, as keys and a gamepad give them', () => {
    const { cabin, answer } = visit();
    answer('Have a look round.');
    const things = [cabin.thing];
    for (let k = 1; k < cabin.things().length; k++) {
      answer('The next one.');
      things.push(cabin.thing);
    }
    expect(things).toEqual(cabin.things());
    answer('The next one.');
    answer('Look closer.');
    const seen = MEMORY_IDS.map(() => {
      const item = cabin.item;
      answer('The next one.');
      return item;
    });
    expect(seen).toEqual(MEMORY_IDS);
    expect(cabin.item).toBe(MEMORY_IDS[0]);
  });

  it('takes no answer that is not open, and offers no next one where there is one alone', () => {
    const { cabin } = visit({ done: ['wallRun'] });
    cabin.pick({ text: 'Step back.', says: [], to: 'back' });
    expect(cabin.thing).toBeNull();
    cabin.touch('shelf');
    cabin.look('wallRun');
    expect(cabin.answers().map(({ text }) => text)).toEqual(['Step back.']);
    cabin.wake();
    expect(cabin.item).toBe('wallRun');
  });

  it('says of a photograph what he remembers, of a missing one where it is to be had, once he knows them', () => {
    const { cabin } = visit({ done: ['occator'], needs: { found: [], met: ['pim'] } } as Partial<Campaign>);
    cabin.touch('photos');
    expect(cabin.reading()!.text).toContain('1 of 15');
    const read = (id: string) => (cabin.look(id), cabin.reading()!);
    expect(read('pim').title).toBe('Exactly There');
    expect(read('kesh').text).toContain('Ask her about it');
    expect(read('perihelion').text).toBe('You have not met them yet.');
  });

  it('counts everything there is to collect with its total, and lists what is there', () => {
    const { cabin } = visit({ tags: TAG_IDS.slice(0, 2), album: CARDS.slice(0, 3), lastWords: ['I can explain.'], done: MISSIONS.map(({ id }) => id) } as Partial<Campaign>);
    const read = (thing: Parameters<Cabin['touch']>[0]) => (cabin.touch(thing), cabin.reading()!);
    expect(read('shelf').text).toContain('10 of 10');
    expect(read('tags').text).toContain(`2 of ${TAG_IDS.length}`);
    expect(read('tags').rows).toHaveLength(2);
    expect(read('logbook').rows).toHaveLength(1);
    expect(read('album').rows!.filter(({ name }) => name !== '?')).toHaveLength(3);
    expect(read('laptop').rows!.every(({ count }) => count![0] <= count![1])).toBe(true);
    expect(read('photos').text).toContain('more slowly');
  });

  it('is another place to lie down in the more photographs hang over the bed', () => {
    const lying = (met: string[]) => {
      const { cabin } = visit({ needs: { found: [], met } } as unknown as Partial<Campaign>);
      cabin.touch('bed');
      return cabin.reading()!.text;
    };
    expect(new Set([lying([]), lying(['pim']), lying(['pim', 'hedda', 'kesh', 'jack', 'rask', 'crisp'])]).size).toBe(3);
  });
});
