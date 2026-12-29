import { describe, expect, it } from 'vitest';
import { campaignFrom, freshCampaign, printClone, PRINT_PRICE } from './campaign';
import { ALBUM_ROWS, cardOf, CARDS, collect, COUCH_TURN, COUCHES, emptyCouch, endingOf, HOST_COUCH, LAST_WORDS, lastWords, LOGBOOK_MOST, logWords, LOYALTY_BASKET, LOYALTY_FREE, misprint, QUIRK_CHANCE, QUIRKS } from './prints';

describe('what comes with dying cheap', () => {
  it('stamps BodyPress’s card for every print: every tenth free, the hundredth with its gift basket and the bottle in it', () => {
    const campaign = freshCampaign();
    campaign.coins = 10_000;
    const prints = Array.from({ length: LOYALTY_BASKET }, () => printClone(campaign));
    expect(prints.filter((print) => print.free).length).toBe(LOYALTY_BASKET / LOYALTY_FREE);
    expect(prints[LOYALTY_FREE - 1]).toEqual({ paid: 0, owed: 0, free: true, basket: false });
    expect(prints[0]).toEqual({ paid: PRINT_PRICE, owed: 0, free: false, basket: false });
    expect(prints.at(-1)!.basket).toBe(true);
    expect(campaign.stamps).toBe(LOYALTY_BASKET);
    expect(campaign.kit).toEqual(['bottle']);
  });

  it('misprints a back-room clone one time in three, as one of its quirks', () => {
    expect(misprint(() => QUIRK_CHANCE)).toBeNull();
    let draws = [0, 0.99];
    expect(misprint(() => draws.shift()!)).toBe(QUIRKS.at(-1));
    draws = [0.1, 0];
    expect(misprint(() => draws.shift()!)).toBe(QUIRKS[0]);
  });

  it('gives every death last words of how it ended, kept once each in the logbook up to its last page', () => {
    expect([endingOf('rock', undefined), endingOf('knockout', undefined), endingOf('plume', undefined), endingOf('well', undefined), endingOf('comet', undefined), endingOf(null, 'torpedo'), endingOf(null, 'laser'), endingOf('ministry', undefined), endingOf('self', undefined)]).toEqual(['stone', 'stone', 'heat', 'well', 'warhead', 'warhead', 'beam', 'button', 'button']);
    expect(lastWords('rock', undefined, () => 0)).toBe(LAST_WORDS.stone[0]);
    expect(lastWords('rock', undefined, () => 0.999)).toBe(LAST_WORDS.stone.at(-1));
    const book: string[] = [];
    expect(logWords(book, 'a')).toBe(true);
    expect(logWords(book, 'a')).toBe(false);
    for (let k = 0; k < LOGBOOK_MOST + 5; k++) logWords(book, `w${k}`);
    expect(book.length).toBe(LOGBOOK_MOST);
    expect(book[0]).toBe('w5');
  });

  it('collects a death album card for each way of dying once, and pays a row filled', () => {
    expect(cardOf(null, 'torpedo', true)).toBe('ownTorpedo');
    expect(cardOf(null, 'torpedo', false)).toBe('torpedo');
    expect(cardOf(null, 'laser', false)).toBe('laser');
    expect(cardOf(null, undefined, false)).toBeNull();
    expect(cardOf('exhaust', undefined, false)).toBe('plume');
    for (const cause of ['burnout', 'reactor', 'charge', 'blast']) expect(cardOf(cause, undefined, false)).toBe(cause);
    // nothing in the campaign kills by these: no card waits for them
    for (const cause of ['sun', 'flare', 'self']) expect(cardOf(cause, undefined, false)).toBeNull();
    expect(cardOf('rock', undefined, false)).toBe('rock');
    expect(cardOf('edge', undefined, false)).toBeNull();
    expect(CARDS.length).toBe(ALBUM_ROWS.length * 4);
    const album = freshCampaign().album;
    expect(collect(album, null)).toEqual({ fresh: false, rows: 0 });
    const [first, ...rest] = ALBUM_ROWS[0];
    for (const card of rest) expect(collect(album, card)).toEqual({ fresh: true, rows: 0 });
    expect(collect(album, rest[0])).toEqual({ fresh: false, rows: 0 });
    expect(collect(album, first)).toEqual({ fresh: true, rows: 1 });
  });

  it('leaves a couch of Rask’s cellar empty now and then, from the jobs flown, never the Host’s', () => {
    expect(emptyCouch(COUCH_TURN - 1)).toBeNull();
    const seen = new Set<number | null>();
    for (let flown = COUCH_TURN; flown < 400; flown++) {
      const couch = emptyCouch(flown);
      seen.add(couch);
      expect(couch).not.toBe(HOST_COUCH);
      if (couch !== null) expect(couch).toBeGreaterThanOrEqual(1);
      if (couch !== null) expect(couch).toBeLessThanOrEqual(COUCHES);
      // the same over a turn
      expect(emptyCouch(flown - (flown % COUCH_TURN))).toBe(couch);
    }
    expect(seen.has(null)).toBe(true);
    expect(seen.size).toBeGreaterThan(5);
  });

  it('is kept with the campaign: the card’s stamps, the misprint, the logbook’s lines a clone can say, the album’s cards, the bodies stripped and the snatches', () => {
    const kept = campaignFrom(JSON.stringify({ stamps: 12, quirk: 'hiccups', lastWords: [LAST_WORDS.stone[0], 'made up', LAST_WORDS.stone[0]], album: ['rock', 'dragon', 'rock'], stripped: 2, snatches: 5, couchTurn: 3 }));
    expect(kept).toMatchObject({ stamps: 12, quirk: 'hiccups', lastWords: [LAST_WORDS.stone[0]], album: ['rock'], stripped: 2, snatches: 2, couchTurn: 3 });
    expect(campaignFrom(JSON.stringify({ quirk: 'tail' })).quirk).toBeNull();
  });
});
