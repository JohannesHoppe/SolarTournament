import { msg } from '../i18n/i18n';
import type { Randomizer } from '../random';
import type { Campaign } from './campaign';
import { earnStanding, type People } from './standing';

/**
 * The clone's kit (docs/campaign/STORY.md, "The clone's kit"): a clone is printed into a thin
 * pressure suit and printed slippers, and whatever more it wears the Host buys for it between
 * jobs. Kit dies with the clone, but the body stays where it died (see campaign/remains) until
 * BodyPress's reclamation drone tows it off, and what survived the death can be stripped off it.
 * Solo only: nothing of it reaches an online round, and no bot wears or loots any.
 *
 * - Boots: ordinary boots, a little chunky, with a sole of iron that the deck's magnets hold.
 *   Comfort and pride; they survive most deaths.
 * - Gloves: a back-room print's trembling hands (see campaign/campaign, BLACK_SHAKE) steadied to
 *   GLOVE_STEADY of their shake.
 * - Suit: a proper pressure suit with a gel lining, for the printed one: every push the clone
 *   feels counts GEL_EASE (see Perks.gel), so its g-strain builds a little slower.
 * - Bottle: good spirits. The Ministry bans alcohol in space and everyone drinks it anyway, so a
 *   bottle is worth more than it costs: whoever holds the debt takes it for BOTTLE_BRIBE off the
 *   paper (Rask, then Ma Tally), and Patience's crew warms to a bottle shared (BOTTLE_STANDING with
 *   the Rockborn, Hedda's people).
 */
export type Kit = 'boots' | 'gloves' | 'suit' | 'bottle';
export const KITS: readonly Kit[] = ['boots', 'gloves', 'suit', 'bottle'];
/** What each piece costs (☉). */
export const KIT_PRICES: Record<Kit, number> = { boots: 120, gloves: 80, suit: 600, bottle: 400 };
/** Who sells each piece: Rask over his counter, Pim from Patience's stores, Kesh behind hers. */
export const KIT_SELLERS: Record<Kit, 'rask' | 'pim' | 'kesh'> = { boots: 'rask', gloves: 'rask', suit: 'pim', bottle: 'kesh' };
export const KIT_NAMES: Record<Kit, string> = { boots: msg('Boots'), gloves: msg('Gloves'), suit: msg('Pressure suit'), bottle: msg('A bottle of good spirits') };
/** What each piece does, for the job board. */
export const KIT_EFFECTS: Record<Kit, string> = {
  boots: msg('an iron sole the deck holds; warm feet'),
  gloves: msg('a back-room clone’s hands tremble half as much'),
  suit: msg('a gel lining: every push felt {percent} % softer'),
  bottle: msg('banned, so worth more than it costs: a bribe or a round for the crew'),
};
export const GEL_EASE = 0.9;
export const GLOVE_STEADY = 0.5;
/** What a bottle takes off the debt in the holder's hands (☉): more than Kesh's price, for the holder resells it. */
export const BOTTLE_BRIBE = 600;
/** The standing a bottle shared with Patience's crew earns with the Rockborn (see campaign/standing). */
export const BOTTLE_STANDING = 3;
/** A piece looted off a body that the clone already wears goes over Rask's counter at this share of its price. */
export const RESALE = 0.5;

/** The pieces for sale now: Rask's from Lamplighter on (once he has named the debt), Pim's once Patience's crew is met, Kesh's once the Host has been to the Gullet; never one the clone already wears. */
export function kitOffer(campaign: Pick<Campaign, 'done' | 'gullet' | 'kit'>): Kit[] {
  const open: Record<Kit, boolean> = {
    boots: campaign.done.includes('lamplighter'),
    gloves: campaign.done.includes('lamplighter'),
    suit: campaign.done.includes('rheasilvia'),
    bottle: campaign.gullet,
  };
  return KITS.filter((kit) => open[kit] && !campaign.kit.includes(kit));
}

/** A piece bought for the clone, if it is on offer and the wallet holds its price. */
export function buyKit(campaign: Campaign, kit: Kit): boolean {
  if (!kitOffer(campaign).includes(kit) || campaign.coins < KIT_PRICES[kit]) return false;
  campaign.coins -= KIT_PRICES[kit];
  campaign.kit.push(kit);
  return true;
}

/** Whether the bottle can go to whoever holds the debt now (Rask or the Tallymen; the anonymous holder takes nothing, and nobody once it is paid). */
export const bribes = (campaign: Campaign) => campaign.kit.includes('bottle') && campaign.bond > 0 && !campaign.held;
/** Whether the bottle can be shared with Patience's crew (met at Rheasilvia). */
export const shares = (campaign: Campaign) => campaign.kit.includes('bottle') && campaign.done.includes('rheasilvia');

/** The bottle slipped to the holder: BOTTLE_BRIBE off the debt (never below nothing). What came off, or null when it cannot be. */
export function slipBottle(campaign: Campaign): number | null {
  if (!bribes(campaign)) return null;
  campaign.kit.splice(campaign.kit.indexOf('bottle'), 1);
  const off = Math.min(BOTTLE_BRIBE, campaign.bond);
  campaign.bond -= off;
  return off;
}

/** The bottle shared with Patience's crew (if it can be, see shares): the Rockborn's standing raised, and the tier reached if it rose (see campaign/standing). */
export function shareBottle(campaign: Campaign): { people: People; tier: number } | null {
  if (!shares(campaign)) return null;
  campaign.kit.splice(campaign.kit.indexOf('bottle'), 1);
  return earnStanding(campaign.standing, 'occator', BOTTLE_STANDING);
}

/**
 * What of the kit survives a death, by what killed the clone (see game/deaths, DeathCause, and
 * what struck it): a death that holes the body (a beam, a warhead, rock, a ram, a blast, a
 * comet's grit) bloodies the suit for good, and the rest survives by chance, the boots most
 * often (HOLED_KEEPS); a death that leaves the body whole (g, heat, the sun, a plume, air, the
 * Ministry's charge, a burnt-out drive) leaves all of it; a self-destruct or a nova leaves
 * nothing at all. `r` throws the chances (seeded, see campaign/remains).
 */
export const HOLED_KEEPS: Record<Exclude<Kit, 'suit'>, number> = { boots: 0.8, gloves: 0.5, bottle: 0.4 };
export type Body = 'holed' | 'whole' | 'none';
export function bodyAfter(cause: string | null): Body {
  switch (cause) {
    case 'self':
    case 'nova':
      return 'none';
    case 'air':
    case 'sun':
    case 'flare':
    case 'plume':
    case 'exhaust':
    case 'ministry':
    case 'burnout':
    case 'well':
      return 'whole';
    default:
      return 'holed';
  }
}
export function survivors(kit: readonly Kit[], body: Body, r: Randomizer): Kit[] {
  if (body === 'none') return [];
  if (body === 'whole') return [...kit];
  return kit.filter((piece) => piece !== 'suit' && r.nextFloat() < HOLED_KEEPS[piece]);
}

/** What a body's survivors come to once stripped: the pieces the clone takes back (those it does not wear yet), and the coins Rask pays for the rest (RESALE of their price). */
export function strip(campaign: Campaign, loot: readonly Kit[]): { worn: Kit[]; sold: number } {
  const worn: Kit[] = [];
  let sold = 0;
  for (const piece of loot) {
    if (campaign.kit.includes(piece)) sold += Math.round(KIT_PRICES[piece] * RESALE);
    else {
      campaign.kit.push(piece);
      worn.push(piece);
    }
  }
  campaign.coins += sold;
  return { worn, sold };
}
