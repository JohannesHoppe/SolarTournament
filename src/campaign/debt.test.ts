import { describe, expect, it } from 'vitest';
import { BOND, complete, freshCampaign, medal, MISSIONS, YARD_CUT } from './campaign';
import { beforeOf, debtHolder, debtScale, FIRST_PAY, payDown, paydayOf, PAYDOWN_PER_RATING, paysDown } from './debt';
import { GRUMBLE_GAP, GRUMBLES, Grumbles } from './grumble';
import { HOLDER_NOTES, RASK, RASK_GRUMBLES, TALLY_GRUMBLES } from '../music/lines';

const mission = (id: string) => MISSIONS.find((m) => m.id === id)!;

describe('the debt as the Host lives with it', () => {
  it('is held by Rask, then by the Tallymen once he sold it on the Ore Barge, then by the anonymous holder, and by nobody once admission settled it', () => {
    const campaign = freshCampaign();
    expect(debtHolder(campaign)).toBe('rask');
    campaign.done.push('oreBarge');
    expect(debtHolder(campaign)).toBe('tally');
    campaign.held = true;
    expect(debtHolder(campaign)).toBe('held');
    campaign.bond = 0;
    expect(debtHolder(campaign)).toBe('free');
  });

  it('is paid down at the board from the wallet while Rask or the Tallymen hold it, a rating for every 50 ☉, never past the wallet or the debt', () => {
    const campaign = freshCampaign();
    expect(payDown(campaign, 500)).toBeNull();
    campaign.coins = 1200;
    expect(payDown(campaign, 500)).toEqual({ paid: 500, ratings: 500 / PAYDOWN_PER_RATING });
    expect(campaign.coins).toBe(700);
    expect(campaign.bond).toBe(BOND - 500);
    expect(campaign.ratings).toBe(10);
    expect(payDown(campaign, 1000)).toEqual({ paid: 700, ratings: 14 });
    expect(campaign.coins).toBe(0);
    campaign.coins = 100;
    campaign.bond = 30;
    expect(payDown(campaign, 500)).toEqual({ paid: 30, ratings: 0 });
    // held, nobody takes a payment
    campaign.bond = 2000;
    campaign.held = true;
    expect(paysDown(campaign)).toBe(false);
    expect(payDown(campaign, 50)).toBeNull();
  });

  it('shows a job’s pay on its card: paid, what Rask keeps, the debt before and after, the stars, and the next job', () => {
    const campaign = freshCampaign();
    campaign.done.push('coldBoot');
    const job = mission(FIRST_PAY);
    const before = beforeOf(campaign);
    const pay = complete(campaign, job);
    medal(campaign, job, true);
    const card = paydayOf(before, campaign, job, pay, mission('liveTarget'))!;
    expect(card.paid).toBe(job.pay);
    expect(card.cut).toBe(Math.round(job.pay * YARD_CUT));
    expect(card.holder).toBe('rask');
    // the cut of the pay, and of the medal's bonus too
    expect(card.bond[0]).toBe(BOND);
    expect(card.bond[1]).toBe(campaign.bond);
    expect(campaign.bond).toBeLessThan(BOND - card.cut);
    expect(card.coins[0]).toBe(0);
    expect(card.coins[1]).toBe(campaign.coins);
    expect(card.ratings).toEqual([0, campaign.ratings]);
    expect(card.medal).toBe('won');
    expect(card.master).toBe('open');
    expect(card.next).toBe('Live Target');
    expect(card.burnt).toBe(false);
    // a job that changes nothing shows no card
    expect(paydayOf(beforeOf(campaign), campaign, job, { kept: 0, cut: 0 }, null)).toBeNull();
  });

  it('shows the last of the debt paid off by a job’s cut as paid, never as burnt', () => {
    const campaign = freshCampaign();
    campaign.bond = 10;
    const job = MISSIONS.find((m) => m.pay > 0 && !m.side)!;
    const before = beforeOf(campaign);
    const card = paydayOf(before, campaign, job, complete(campaign, job), null)!;
    expect(card.bond).toEqual([10, 0]);
    expect(card.burnt).toBe(false);
  });

  it('burns the debt to zero on the card at admission, and Debt Day leaves it held, the job’s pay kept whole', () => {
    const campaign = freshCampaign();
    campaign.done.push(...MISSIONS.filter((m) => !m.side).map((m) => m.id).slice(0, MISSIONS.findIndex((m) => m.id === 'debtDay')));
    const debtDay = mission('debtDay');
    let before = beforeOf(campaign);
    const pay = complete(campaign, debtDay);
    const held = paydayOf(before, campaign, debtDay, pay, null)!;
    expect(held.cut).toBe(0);
    expect(held.bond[0]).toBe(held.bond[1]);
    expect(debtHolder(campaign)).toBe('held');
    // signed in the Ministry cruiser's clamps at the Ninth (The Deal)
    const deal = mission('theDeal');
    before = beforeOf(campaign);
    const settled = complete(campaign, deal);
    const card = paydayOf(before, campaign, deal, settled, null)!;
    expect(campaign.bond).toBe(0);
    expect(card.burnt).toBe(true);
    expect(card.holder).toBe('held');
    expect(debtHolder(campaign)).toBe('free');
  });

  it('draws the debt against the bond as signed, or against itself once it has grown past it', () => {
    expect(debtScale(1000)).toBe(BOND);
    expect(debtScale(BOND + 540)).toBe(BOND + 540);
  });
});

describe('the holder grumbling about the dying', () => {
  it('has a pool for Rask, the Tallymen and the holder’s notes, and none once the debt is settled', () => {
    expect(RASK_GRUMBLES.length).toBeGreaterThanOrEqual(10);
    // pet names are Nicole's
    expect([...RASK_GRUMBLES, ...Object.values(RASK)].filter((line) => /darling|sweetheart|honey/i.test(line))).toEqual([]);
    expect(TALLY_GRUMBLES.length).toBeGreaterThanOrEqual(3);
    expect(HOLDER_NOTES.length).toBeGreaterThanOrEqual(3);
    expect(GRUMBLES.free).toEqual([]);
  });

  it('grumbles at most once every so often, now and then not at all, never the last few lines again', () => {
    // a fixed sequence: speak, pick the first open line, …
    const sequence = [0.9, 0, 0.9, 0, 0.1, 0.9, 0, 0.9, 0];
    let i = 0;
    const grumbles = new Grumbles(() => sequence[i++ % sequence.length]);
    const first = grumbles.line('rask', 0);
    expect(first).toBe(RASK_GRUMBLES[0]);
    // too soon after
    expect(grumbles.line('rask', GRUMBLE_GAP - 1)).toBeNull();
    const second = grumbles.line('rask', GRUMBLE_GAP);
    expect(second).not.toBe(first);
    // silent now and then
    expect(grumbles.line('rask', 3 * GRUMBLE_GAP)).toBeNull();
    // every death, some of Rask's lines: never one of the last few twice in a row
    const always = new Grumbles(() => 0.99);
    const said: string[] = [];
    for (let k = 0; k < 40; k++) said.push(always.line('rask', k * GRUMBLE_GAP)!);
    for (let k = 1; k < said.length; k++) expect(said.slice(Math.max(0, k - 5), k)).not.toContain(said[k]);
    expect(new Grumbles(() => 0.99).line('free', 0)).toBeNull();
  });
});
