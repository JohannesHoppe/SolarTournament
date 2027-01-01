import { msg } from '../i18n/i18n';
import { starsOf } from './boardrows';
import type { Campaign } from './campaign';
import { HUNT_PLACES, TAG_IDS } from './finds';
import { MISSIONS } from './missions';
import { MEMORY_IDS, memoriesOf } from './memories';
import { CARDS } from './prints';

/**
 * How much of the campaign the Host has seen: everything there is to finish or to collect, counted
 * with its total, so he always knows what is left. All of it done is the campaign played through.
 */
export interface Progress {
  name: string;
  done: number;
  total: number;
}

const STORY = MISSIONS.filter((mission) => !mission.side);
/** The side jobs and errands; a bar is a visit, never done with. */
const SIDE = MISSIONS.filter((mission) => mission.side && !mission.bar);

export function progressOf(campaign: Campaign): Progress[] {
  const flown = (missions: typeof MISSIONS) => missions.filter((mission) => campaign.done.includes(mission.id)).length;
  const stars = MISSIONS.flatMap((mission) => Object.values(starsOf(mission, campaign))).filter(Boolean);
  return [
    { name: msg('Story'), done: flown(STORY), total: STORY.length },
    { name: msg('Side jobs'), done: flown(SIDE), total: SIDE.length },
    { name: msg('Good memories'), done: memoriesOf(campaign).length, total: MEMORY_IDS.length },
    { name: msg('Stars'), done: stars.filter((star) => star === 'won').length, total: stars.length },
    { name: msg('Black boxes'), done: campaign.tags.length, total: TAG_IDS.length },
    { name: msg('Data chips'), done: campaign.chips.length, total: HUNT_PLACES.length },
    { name: msg('Death album'), done: campaign.album.length, total: CARDS.length },
  ];
}

/** The whole of it in percent, each kind counting alike: 100 only once nothing is left. */
export function playedThrough(campaign: Campaign): number {
  const rows = progressOf(campaign);
  if (rows.every(({ done, total }) => done >= total)) return 100;
  return Math.min(99, Math.floor((rows.reduce((sum, { done, total }) => sum + done / total, 0) / rows.length) * 100));
}
