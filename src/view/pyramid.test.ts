import { describe, expect, it } from 'vitest';
import { freshCampaign } from '../campaign/campaign';
import { CELLS, described, pyramid } from './pyramid';

const open = () => Object.assign(freshCampaign(), { done: ['rheasilvia', 'occator'] });

describe("the pyramid of the Host's needs", () => {
  it('is cut from one triangle, its glasses side by side and over each other without touching', () => {
    for (const { corners, top, foot, at } of CELLS) {
      expect(foot).toBeGreaterThan(top);
      expect(at[0]).toBeGreaterThan(corners[3][0]);
      expect(at[0]).toBeLessThan(corners[2][0]);
    }
    for (const a of CELLS) for (const b of CELLS) if (a !== b && a.top !== b.top) expect(a.top > b.foot || b.top > a.foot).toBe(true);
    const [thrill, company] = ['thrill', 'company'].map((want) => CELLS.find((cell) => cell.want === want)!);
    expect(company.corners[0][0]).toBeGreaterThan(thrill.corners[1][0]);
  });

  it('fills each glass as far as its need is met, and marks an empty one', () => {
    const campaign = open();
    campaign.wants.level.food = 0.5;
    campaign.wants.level.tenderness = 0;
    const picture = pyramid(campaign);
    const food = CELLS.find((cell) => cell.want === 'food')!;
    expect(picture).toContain(`y="${((food.top + food.foot) / 2).toFixed(1)}" height="${((food.foot - food.top) / 2).toFixed(1)}"`);
    expect(picture.match(/class="want empty"/g)).toHaveLength(1);
    expect(described(campaign)).toBe('Food and drink: 50 %, Thrill: 100 %, Company: 100 %, Tenderness: Empty');
  });

  it('shows only the needs the story has opened, and its tip glowing only after a good deed, fading', () => {
    const campaign = open();
    campaign.done = ['rheasilvia'];
    expect(pyramid(campaign).match(/class="want"/g)).toHaveLength(2);
    expect(pyramid(campaign)).not.toContain('glows');
    const glow = (jobs: number) => {
      campaign.wants.glow = jobs;
      return Number(/--glow:([\d.]+)/.exec(pyramid(campaign))![1]);
    };
    expect(glow(4)).toBe(1);
    expect(glow(1)).toBeLessThan(glow(3));
    expect(described(campaign)).toContain('A good feeling');
  });
});
