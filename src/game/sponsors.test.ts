import { describe, expect, it } from 'vitest';
import { BOT_RESPAWN_SECONDS, RESPAWN_SECONDS } from './sponsors';
import { AD_SECONDS, ADS, sponsorLogos, sponsorProducts, unbroken } from './satire-ads';
import { BRANDS } from '../view/logos';
import { REPLAY_SECONDS } from '../view/killcam';

describe('the invented sponsors', () => {
  it('hang the logo of each sponsor on the rings, and present a product each', () => {
    const logos = sponsorLogos();
    expect(logos).toEqual(ADS.map((ad) => ad.logo));
    for (const logo of logos) expect(BRANDS).toContain(logo);
    expect(new Set(logos).size).toBe(ADS.length);
    expect(new Set(sponsorProducts()).size).toBe(ADS.length);
  });

  it('keeps a number and its percent sign on one line', () => {
    const kept = unbroken('Premium Skin: 40 % less pain');
    expect(kept).not.toContain(' %');
    expect(kept).toMatch(/^Premium Skin: 40[  ]% less pain$/u);
    // the space was the only change, and a text without a percent stays as it is
    expect(kept.length).toBe('Premium Skin: 40 % less pain'.length);
    expect(unbroken('Zero sugar.')).toBe('Zero sugar.');
    for (const ad of ADS) expect(unbroken(ad.slogan + ad.fine)).not.toContain(' %');
  });
});

describe('the wait for the next clone', () => {
  it('a bot waits as long as a Host who boots the moment the ad has run', () => {
    expect(BOT_RESPAWN_SECONDS).toBe(RESPAWN_SECONDS + AD_SECONDS);
  });

  it('a Host who watches the kill cam to its end loses no time to a bot: the sponsor break waits for it', () => {
    expect(REPLAY_SECONDS).toBeLessThanOrEqual(RESPAWN_SECONDS + 1e-9);
  });
});
