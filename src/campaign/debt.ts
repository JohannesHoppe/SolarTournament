import { msg } from '../i18n/i18n';
import { BOND, type Campaign, type Goal, goalsOf, goldOf, hasMedal, type Mission, MISSIONS } from './campaign';

/**
 * The debt as the Host lives with it (docs/campaign/STORY.md, "The cut"): who holds it and takes
 * the garnish (YARD_CUT of every payout), paying it down at the job board, and the payday card a
 * job's pay is shown on. No instalments and no clock: the debt may grow (a print, a fine, a crate)
 * and only the garnish and what the Host pays down of its own free will shrink it.
 */

/**
 * Who holds the debt: Rask, until he sells the paper to the Tallymen on the Ore Barge's flight
 * (RASK.soldDebt); the Tallymen until Debt Day; then the anonymous holder, who takes no cut;
 * nobody once admission settled it (The Deal, see campaign/missions).
 */
export type Holder = 'rask' | 'tally' | 'held' | 'free';
export function debtHolder(campaign: Pick<Campaign, 'held' | 'bond' | 'done'>): Holder {
  if (campaign.bond <= 0) return 'free';
  if (campaign.held) return 'held';
  return campaign.done.includes('oreBarge') ? 'tally' : 'rask';
}
/** How the board and the payday card name the holder (names stay; the anonymous one is a word). */
export const HOLDER_NAMES: Record<Holder, string> = { rask: 'Rask', tally: 'Ma Tally', held: msg('anonymous'), free: msg('nobody') };

/** Paying the debt down at the board: only while a holder takes the garnish; each PAYDOWN_PER_RATING ☉ paid earns a rating (the feeds like a Host who pays). */
export const PAYDOWN_PER_RATING = 50;
/** The sums the board offers to pay down (☉), and all the wallet holds. */
export const PAYDOWN_STEPS = [500, 1000] as const;
export const paysDown = (campaign: Pick<Campaign, 'held' | 'bond' | 'done'>) => debtHolder(campaign) === 'rask' || debtHolder(campaign) === 'tally';

/** `amount` paid down from the wallet (as far as the wallet and the debt reach): what was paid and the ratings it earned; null when nothing can be. */
export function payDown(campaign: Campaign, amount: number): { paid: number; ratings: number } | null {
  if (!paysDown(campaign)) return null;
  const paid = Math.min(Math.floor(amount), campaign.coins, campaign.bond);
  if (paid <= 0) return null;
  campaign.coins -= paid;
  campaign.bond -= paid;
  const ratings = Math.floor(paid / PAYDOWN_PER_RATING);
  campaign.ratings += ratings;
  return { paid, ratings };
}

/** A star of the payday card: won with this flight, won before, still open, or none for a job without it. */
export type Star = 'won' | 'had' | 'open' | null;

/** What a payday card shows (see view/payday): the job's pay and the cut, the wallet, the debt and the ratings before and after, the stars, what was met, and where the story goes next. */
export interface Payday {
  mission: string;
  /** The pay before the cut, the cut, and who took it. */
  paid: number;
  cut: number;
  holder: Holder;
  coins: readonly [number, number];
  bond: readonly [number, number];
  ratings: readonly [number, number];
  medal: Star;
  gold: Star;
  master: Star;
  /** Admission settled the debt: its bar burns to zero. */
  burnt: boolean;
  /** The goals of the way out met with this job (see goalsOf). */
  met: Goal[];
  /** The next job's name, or null: the board next. */
  next: string | null;
  /** Further lines under the figures: a rank reached, a people's standing, a bet settled. */
  notes: string[];
}

/** The campaign's figures a payday card compares: kept before the job is paid. */
export interface Before {
  coins: number;
  bond: number;
  ratings: number;
  medals: number;
  golds: number;
  masters: number;
  goals: Goal[];
}
export const beforeOf = (campaign: Campaign): Before => ({ coins: campaign.coins, bond: campaign.bond, ratings: campaign.ratings, medals: campaign.medals.length, golds: campaign.golds.length, masters: campaign.masters.length, goals: goalsOf(campaign).filter((goal) => goal.met).map((goal) => goal.goal) });

/**
 * The payday card of a job just paid: from what the campaign was (`before`) and is now, the job's
 * pay (`kept` and `cut`), the next job. Null when the job changed nothing a card shows (a scene's
 * job paying nothing, flown again for nothing).
 */
export function paydayOf(before: Before, campaign: Campaign, mission: Mission, pay: { kept: number; cut: number }, next: Mission | null, notes: string[] = []): Payday | null {
  const star = (has: boolean, list: readonly string[], count: number): Star => (!has ? null : !list.includes(mission.id) ? 'open' : list.length > count ? 'won' : 'had');
  const medalled = hasMedal(mission);
  const card: Payday = {
    mission: mission.name,
    paid: pay.kept + pay.cut,
    cut: pay.cut,
    holder: debtHolder({ ...campaign, bond: before.bond }),
    coins: [before.coins, campaign.coins],
    bond: [before.bond, campaign.bond],
    ratings: [before.ratings, campaign.ratings],
    medal: star(medalled, campaign.medals, before.medals),
    gold: star(medalled && goldOf(mission) !== null, campaign.golds, before.golds),
    master: star(medalled, campaign.masters, before.masters),
    // only admission burns a debt, and only one the anonymous holder has; one paid off is paid
    burnt: campaign.held && before.bond > 0 && campaign.bond <= 0,
    met: goalsOf(campaign).filter((goal) => goal.met && !before.goals.includes(goal.goal)).map((goal) => goal.goal),
    next: next?.name ?? null,
    notes,
  };
  const changed = card.paid > 0 || card.ratings[1] !== card.ratings[0] || card.coins[1] !== card.coins[0] || card.bond[1] !== card.bond[0] || card.met.length > 0 || [card.medal, card.gold, card.master].includes('won');
  return changed ? card : null;
}

/** The debt bar's scale: the bond as signed, or more while the debt has grown past it. */
export const debtScale = (bond: number) => Math.max(BOND, bond);

/** The first job of the story that pays: its payday is where Rask explains the garnish, once. */
export const FIRST_PAY = MISSIONS.find((mission) => mission.pay > 0 && !mission.side)!.id;
