import { describe, expect, it } from 'vitest';
import { Randomizer } from '../random';
import { campaignFrom, freshCampaign, hullOf } from './campaign';
import { BOTTLE_BRIBE, BOTTLE_STANDING, bodyAfter, bribes, buyKit, GEL_EASE, KIT_PRICES, kitOffer, RESALE, shareBottle, shares, slipBottle, strip, survivors } from './kit';

describe('the clone’s kit', () => {
  it('is sold by Rask from Lamplighter on, by Pim once Patience’s crew is met, by Kesh once the Host has been to the Gullet, never what the clone wears', () => {
    const campaign = freshCampaign();
    expect(kitOffer(campaign)).toEqual([]);
    campaign.done.push('lamplighter');
    expect(kitOffer(campaign)).toEqual(['boots', 'gloves']);
    campaign.done.push('rheasilvia');
    campaign.gullet = true;
    expect(kitOffer(campaign)).toEqual(['boots', 'gloves', 'suit', 'bottle']);
    campaign.kit.push('boots');
    expect(kitOffer(campaign)).toEqual(['gloves', 'suit', 'bottle']);
  });

  it('costs its price from the wallet, and only what is on offer and paid for is worn', () => {
    const campaign = freshCampaign();
    campaign.done.push('lamplighter');
    campaign.coins = KIT_PRICES.boots + 10;
    expect(buyKit(campaign, 'suit')).toBe(false);
    expect(buyKit(campaign, 'boots')).toBe(true);
    expect(campaign.coins).toBe(10);
    expect(buyKit(campaign, 'gloves')).toBe(false);
    expect(campaign.kit).toEqual(['boots']);
  });

  it('eases the clone’s g-strain in the pressure suit, and only in it', () => {
    const campaign = freshCampaign();
    expect(hullOf(campaign).gel).toBe(1);
    campaign.kit.push('suit');
    expect(hullOf(campaign).gel).toBe(GEL_EASE);
  });

  it('slips the bottle to whoever takes the garnish for more off the debt than Kesh asks, or shares it with Patience’s crew for the Rockborn’s standing', () => {
    const campaign = freshCampaign();
    expect(bribes(campaign) || shares(campaign)).toBe(false);
    expect(slipBottle(campaign)).toBeNull();
    expect(shareBottle(campaign)).toBeNull();
    campaign.kit.push('bottle');
    expect(BOTTLE_BRIBE).toBeGreaterThan(KIT_PRICES.bottle);
    expect(slipBottle(campaign)).toBe(BOTTLE_BRIBE);
    expect(campaign.bond).toBe(25000 - BOTTLE_BRIBE);
    expect(campaign.kit).toEqual([]);
    // the anonymous holder takes nothing, nor does anybody once the debt is paid
    campaign.kit.push('bottle');
    campaign.held = true;
    expect(bribes(campaign)).toBe(false);
    campaign.held = false;
    campaign.bond = 100;
    expect(slipBottle(campaign)).toBe(100);
    expect(campaign.bond).toBe(0);
    campaign.kit.push('bottle');
    expect(bribes(campaign)).toBe(false);
    expect(shares(campaign)).toBe(false);
    campaign.done.push('rheasilvia');
    expect(shareBottle(campaign)).toBeNull();
    expect(campaign.standing.rockborn).toBe(BOTTLE_STANDING);
    expect(campaign.kit).toEqual([]);
    // the second bottle brings the Rockborn to Known
    campaign.kit.push('bottle');
    expect(shareBottle(campaign)).toEqual({ people: 'rockborn', tier: 1 });
  });

  it('survives a death by what killed the clone: a holed body loses its suit and keeps its boots most often; a whole one keeps all; a nova or a self-destruct leaves nothing', () => {
    expect(['self', 'nova'].map(bodyAfter)).toEqual(['none', 'none']);
    expect(['air', 'sun', 'flare', 'plume', 'exhaust', 'ministry', 'burnout', 'well'].map(bodyAfter).every((body) => body === 'whole')).toBe(true);
    expect([null, 'rock', 'ram', 'blast', 'comet'].map(bodyAfter).every((body) => body === 'holed')).toBe(true);
    const all = ['boots', 'gloves', 'suit', 'bottle'] as const;
    expect(survivors(all, 'none', new Randomizer(1))).toEqual([]);
    expect(survivors(all, 'whole', new Randomizer(1))).toEqual(all);
    const kept = { boots: 0, gloves: 0, suit: 0, bottle: 0 };
    for (let seed = 1; seed <= 400; seed++) for (const kit of survivors(all, 'holed', new Randomizer(seed))) kept[kit]++;
    expect(kept.suit).toBe(0);
    expect(kept.boots).toBeGreaterThan(kept.gloves);
    expect(kept.gloves).toBeGreaterThan(kept.bottle);
  });

  it('is worn again once stripped off a body, and what the clone already wears Rask buys for half', () => {
    const campaign = freshCampaign();
    campaign.kit.push('boots');
    expect(strip(campaign, ['boots', 'gloves'])).toEqual({ worn: ['gloves'], sold: Math.round(KIT_PRICES.boots * RESALE) });
    expect(campaign.kit).toEqual(['boots', 'gloves']);
    expect(campaign.coins).toBe(Math.round(KIT_PRICES.boots * RESALE));
  });

  it('is kept with the campaign, each piece once, nothing it does not know', () => {
    const kept = campaignFrom(JSON.stringify({ kit: ['boots', 'boots', 'hat', 'bottle'] }));
    expect(kept.kit).toEqual(['boots', 'bottle']);
    expect(campaignFrom(JSON.stringify({ kit: 'boots' })).kit).toEqual([]);
  });
});
