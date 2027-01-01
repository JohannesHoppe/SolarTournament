import { describe, expect, it } from 'vitest';
import { CAMPAIGN, CRISP, PRESIDENT, TALLY } from '../music/lines';
import { freshCampaign } from './campaign';
import { MISSIONS } from './missions';
import type { Spoken } from './parlor';
import { RETORTS } from './retorts';
import { Conversation } from './talks';

type Id = keyof typeof RETORTS;
const IDS = Object.keys(RETORTS) as Id[];

function talk(id: Id, campaign = { ...freshCampaign(), coins: 3000 }) {
  const said: string[] = [];
  const chat = new Conversation(id, { campaign, keep: (change) => change(campaign), say: (lines) => said.push(...lines), think: () => {}, happen: () => {} });
  return { campaign, said, chat, pick: (n: number) => chat.pick(chat.answers()[n] as Spoken) };
}

describe('the Host’s three ways to answer', () => {
  it.each(IDS)('%s: a decent answer, his own, or none, and over within two whatever he takes', (id) => {
    const { chat } = talk(id);
    expect(chat.opening).toHaveLength(1);
    expect(chat.answers()).toHaveLength(3);
    expect(chat.answers()[2].text).toBe('Say nothing.');
    for (const first of [0, 1, 2]) {
      const one = talk(id);
      one.pick(first);
      // the decent answer, the one Enter gives, always leads out
      if (first !== 1) expect(one.chat.over).toBe(true);
      if (one.chat.over) continue;
      for (const second of [0, 1, 2]) {
        const two = talk(id);
        two.pick(first);
        two.pick(second);
        expect(two.chat.over).toBe(true);
      }
    }
  });

  it('is asked once each in the story, opened by the line that stands before it', () => {
    const drills = MISSIONS.flatMap((mission) => mission.drills);
    for (const id of IDS) {
      const [line] = talk(id).chat.opening;
      const asked = drills.filter((drill) => drill.line === line);
      expect(asked, id).toHaveLength(1);
      expect(asked[0].talk).toBe(true);
    }
  });

  it('costs, pays or does neither: a laugh strikes the entry, the truth is worth a fee, silence pays at the President’s', () => {
    const debt = freshCampaign().bond;
    const ma = talk('instalments');
    ma.pick(1);
    expect([ma.said, ma.campaign.bond]).toEqual([[TALLY.noted], debt + 500]);
    ma.pick(1);
    expect([ma.said.at(-1), ma.campaign.bond]).toEqual([TALLY.laughed, debt]);
    const polite = talk('instalments');
    polite.pick(0);
    expect(polite.campaign.bond).toBe(debt + 100);
    const crisp = talk('brakeFluid', { ...freshCampaign(), coins: 1000, bond: 0 });
    crisp.pick(1);
    expect(crisp.campaign.coins).toBe(800);
    crisp.pick(1);
    expect([crisp.said.at(-1), crisp.campaign.coins]).toEqual([CRISP.fourHundred, 1400]);
    const ball = talk('neverBetter', { ...freshCampaign(), coins: 1500, bond: 0 });
    ball.pick(1);
    ball.pick(1);
    expect([ball.said.at(-1), ball.campaign.coins]).toEqual([PRESIDENT.another, 0]);
    const quiet = talk('neverBetter', { ...freshCampaign(), coins: 0, bond: 0 });
    quiet.pick(2);
    expect([quiet.said, quiet.campaign.coins]).toEqual([[PRESIDENT.smart], 500]);
  });

  it('strikes an entry from the wallet it was paid out of, where no debt is left', () => {
    const ma = talk('instalments', { ...freshCampaign(), coins: 700, bond: 0 });
    ma.pick(1);
    ma.pick(1);
    expect([ma.campaign.coins, ma.campaign.bond]).toEqual([700, 0]);
  });

  it('is fined twice by a wall that listens', () => {
    const wall = talk('wallJoke');
    const { bond } = wall.campaign;
    wall.pick(1);
    wall.pick(1);
    expect([wall.said, wall.campaign.bond]).toEqual([[CAMPAIGN.wallFine, CAMPAIGN.wallAgain], bond + 600]);
  });
});
