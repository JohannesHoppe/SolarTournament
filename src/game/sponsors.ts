import { AD_SECONDS } from './satire-ads';

/**
 * Sponsor breaks. In 2584 a Host's next clone only boots after the Host has watched an
 * advertisement. The ad comes from an AdProvider and stays inside its small slot; the button
 * to boot the clone appears once the ad has run. The button is separate from the ad, because
 * ad networks forbid rewarding clicks on the ads themselves. Around the ad the break reports
 * how the clone died, so the screen has content of its own (the screen: game/sponsorbreak).
 */
export interface AdProvider {
  /** Fills the slot with one ad; resolves once it has run long enough to count as watched. */
  render(slot: HTMLElement): Promise<void>;
  /** Stops what the ad still draws once the break is over (a hologram's frames). */
  stop?(): void;
}

/**
 * A clone's death takes RESPAWN_SECONDS before the next is printed; then a Host sits through
 * the sponsor break, whose ad runs AD_SECONDS before the clone can boot. The wait is the price
 * of dying. A bot's next clone waits as long as a Host's at the soonest, booted the moment the
 * button shows: BOT_RESPAWN_SECONDS.
 */
export const RESPAWN_SECONDS = 3;
export const BOT_RESPAWN_SECONDS = RESPAWN_SECONDS + AD_SECONDS;
