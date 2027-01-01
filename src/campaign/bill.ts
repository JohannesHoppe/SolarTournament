import type { Campaign } from './campaign';

/** The most the debt can grow to with what the yard fits on credit (☉). */
export const BOND_MAX = 100_000;
/** Coins put on the debt, as far as it may grow (BOND_MAX). */
export function addDebt(campaign: Pick<Campaign, 'bond'>, coins: number) {
  campaign.bond = Math.min(BOND_MAX, campaign.bond + coins);
}
/** A bill the Host runs up: on the debt, or once that is settled (no job pays one off then) out of the wallet, as far as it goes. */
export function charge(campaign: Pick<Campaign, 'bond' | 'coins'>, coins: number) {
  if (campaign.bond > 0) addDebt(campaign, coins);
  else campaign.coins = Math.max(0, campaign.coins - coins);
}
