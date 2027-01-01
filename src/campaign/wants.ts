import { msg } from '../i18n/i18n';
import type { Campaign, Mission, MissionId } from './campaign';
import { wallFull, warmthOf } from './memories';

/**
 * What the Host himself needs (docs/campaign/STORY.md): food and drink, thrill, company and
 * tenderness, drawn as a pyramid on the star map, and at its top a good feeling that nobody
 * demands. They fall by the jobs flown, never by the clock, and touch neither the flying nor the
 * ratings: the player flies, so what neglect costs comes from the Host himself. An empty need
 * warns first; left empty for another job, he helps himself in the most stupid way, on the
 * player's coins; with every need empty he goes on strike until one is met. Each is met again and
 * again by real people, and at least one way to each costs nothing (see waysTo). Solo only.
 */
export const WANTS = ['food', 'thrill', 'company', 'tenderness'] as const;
export type Want = (typeof WANTS)[number];

/** How much of a full need a job flown takes: thrill is gone after three, tenderness lasts seven. */
export const WANT_FALL: Record<Want, number> = { thrill: 0.34, food: 0.25, company: 0.2, tenderness: 0.15 };
/** The jobs a good deed glows for, and the share of the fall left while it does. */
export const GLOW_JOBS = 4;
export const GLOW_FALL = 0.5;
/** What the Host spends when he helps himself (☉): dearer than any proper way to meet the need. */
export const SPLURGE_PRICE: Record<Want, number> = { food: 280, thrill: 300, company: 190, tenderness: 120 };
/** How far his own stupid way fills the need: enough for peace, never enough to be worth it. */
export const SPLURGE_FILL = 0.4;
/** How far a job with a race, a fight for money or a clock in it fills the thrill, and a night in the Pit: a job is work all the same. */
export const THRILL_JOB = 0.7;
/** With every need he has at least this full, the Host haggles better: a job pays HAGGLE of its pay on top. */
export const CONTENT = 0.5;
export const HAGGLE = 0.1;

export interface Wants {
  /** How full each need is (0..1). */
  level: Record<Want, number>;
  /** The needs whose emptiness the Host has complained of: the next job left so, he helps himself. */
  warned: Want[];
  /** The jobs the good feeling still glows for. */
  glow: number;
  /** Tenderness has once run empty: Kesh has an address for him (Warm Hands, see campaign/missions). */
  lonely: boolean;
  /** The Commissioner has a poem of his that she has not yet read out to him. */
  poem: boolean;
}

/** What came of a job for the Host: the needs he now complains of, the one he helped himself to and what it cost, and whether he is on strike. */
export interface Mood {
  warns: Want[];
  splurged: Want | null;
  cost: number;
  strike: boolean;
}

export const freshWants = (): Wants => ({ level: { food: 1, thrill: 1, company: 1, tenderness: 1 }, warned: [], glow: 0, lonely: false, poem: false });

/** The needs as kept, whatever an edit made of them. */
export function wantsFrom(kept: unknown): Wants {
  const { level, warned, glow, lonely, poem } = (typeof kept === 'object' && kept !== null ? kept : {}) as Partial<Record<keyof Wants, unknown>>;
  const levels = (typeof level === 'object' && level !== null ? level : {}) as Partial<Record<Want, unknown>>;
  const wants = freshWants();
  for (const want of WANTS) {
    const value = levels[want];
    if (typeof value === 'number' && value >= 0 && value <= 1) wants.level[want] = value;
  }
  wants.warned = Array.isArray(warned) ? WANTS.filter((want) => warned.includes(want) && empty(wants, want)) : [];
  if (typeof glow === 'number' && Number.isInteger(glow) && glow >= 0 && glow <= GLOW_JOBS) wants.glow = glow;
  wants.lonely = lonely === true;
  wants.poem = poem === true;
  return wants;
}

export const empty = (wants: Wants, want: Want) => wants.level[want] <= 0;

/** Whether he could do with some of it: under this a need is offered to be met wherever it can be. */
export const APPETITE = 0.7;
export const wanting = (campaign: Pick<Campaign, 'wants'>, want: Want) => campaign.wants.level[want] < APPETITE;
/** How far a plate of whatever there is, a hand held or a call fills a need: well enough, a feast is something else. */
export const SOME = 0.7;

/** On strike: every need the Host has by now (`open`) is empty. */
export const onStrike = (wants: Wants, open: readonly Want[]) => open.length > 0 && open.every((want) => empty(wants, want));

/** A need met by `amount` of a full one; less than nothing leaves him worse off than before. */
export function satisfy(wants: Wants, want: Want, amount = 1) {
  wants.level[want] = Math.max(0, Math.min(1, wants.level[want] + amount));
  if (!empty(wants, want)) wants.warned = wants.warned.filter((other) => other !== want);
}

/** A good deed: the good feeling glows. */
export function glow(wants: Wants) {
  wants.glow = GLOW_JOBS;
}

/**
 * A job flown: the needs of `open` (those whose place the story has reached; the others wait, full)
 * fall. A need just run empty is complained of; the first one complained of before and still empty
 * the Host sees to himself, for what the `wallet` holds at most, one a job. `warmth` is the share
 * of the fall the memories on his wall leave (see campaign/memories).
 */
export function jobFlown(wants: Wants, open: readonly Want[], wallet: number, warmth = 1): Mood {
  const share = (wants.glow > 0 ? GLOW_FALL : 1) * warmth;
  wants.glow = Math.max(0, wants.glow - 1);
  for (const want of open) {
    const left = wants.level[want] - WANT_FALL[want] * share;
    // a rest of rounding is no need met
    wants.level[want] = left > 1e-6 ? left : 0;
  }
  // on strike he flies nothing, and buys nothing: the player has to see to him
  const strike = onStrike(wants, open);
  const splurged = strike ? null : (open.find((want) => empty(wants, want) && wants.warned.includes(want)) ?? null);
  const cost = splurged ? Math.min(Math.max(0, wallet), SPLURGE_PRICE[splurged]) : 0;
  if (splurged) satisfy(wants, splurged, SPLURGE_FILL);
  if (open.includes('tenderness') && empty(wants, 'tenderness')) wants.lonely = true;
  const warns = open.filter((want) => empty(wants, want) && !wants.warned.includes(want));
  wants.warned.push(...warns);
  return { warns, splurged, cost, strike };
}

/** From which job on a need is shown, by the first place that meets it: Patience's galley, and Kesh's bar with the Pit under it. */
const OPENS: Record<Want, MissionId> = { food: 'rheasilvia', company: 'rheasilvia', thrill: 'occator', tenderness: 'occator' };
/** The needs the story has opened so far. */
export const openWants = ({ done }: Pick<Campaign, 'done'>): Want[] => WANTS.filter((want) => done.includes(OPENS[want]));

/** Whether the Host has hung up his gloves: every need there is, open and empty. Before all of them are open he only grumbles. */
export const struck = (campaign: Pick<Campaign, 'done' | 'wants'>) => openWants(campaign).length === WANTS.length && onStrike(campaign.wants, WANTS);

/** Whether every need the Host has by now is met well enough for him to haggle (see HAGGLE). */
export const content = (campaign: Pick<Campaign, 'done' | 'wants'>) => {
  const open = openWants(campaign);
  return open.length > 0 && open.every((want) => campaign.wants.level[want] >= CONTENT);
};

/** Whether the Commissioner can be called from the galley: from her visit over Iapetus on, whatever the Host answered her there. */
export const quillKnown = ({ done }: Pick<Campaign, 'done'>) => done.includes('theRidge');

/**
 * A job behind the Host (see jobFlown): his needs fall, a job with a race, a fight for money or a
 * clock in it (`thrilling`) gives the thrill back, and what he spends on himself leaves the wallet.
 */
export function lived(campaign: Campaign, thrilling: boolean): Mood {
  const mood = jobFlown(campaign.wants, openWants(campaign), campaign.coins, warmthOf(campaign));
  // with every photograph on the wall the good feeling stays
  if (wallFull(campaign)) glow(campaign.wants);
  campaign.coins -= mood.cost;
  if (mood.splurged === 'tenderness' && quillKnown(campaign)) campaign.wants.poem = true;
  if (thrilling) satisfy(campaign.wants, 'thrill', THRILL_JOB);
  return { ...mood, warns: mood.warns.filter((want) => empty(campaign.wants, want)), strike: struck(campaign) };
}

/** A way to meet a need: what its button on the star map says, and the visit it leads to. */
export interface Way {
  label: string;
  to: 'galleyVisit' | 'gullet' | 'yelkasTable' | 'pit' | 'warmHands';
  /** Never there before: marked as new. */
  fresh?: boolean;
}

/**
 * Where a need is met now, best first; the first of them costs nothing and is open again after
 * every job (Kesh's last word on tenderness aside: Warm Hands, once, which warms nobody).
 */
export function waysTo(want: Want, campaign: Pick<Campaign, 'done' | 'wants'>): Way[] {
  const { done } = campaign;
  const galley = done.includes('rheasilvia');
  const bar = done.includes('occator');
  switch (want) {
    case 'food':
      return done.includes('goodNightMa') ? [{ label: msg('Soup at Yelka’s'), to: 'yelkasTable' }] : galley ? [{ label: msg('Down to the galley'), to: 'galleyVisit' }] : [];
    case 'company':
      return galley ? [{ label: msg('See who’s in the galley'), to: 'galleyVisit' }] : [];
    case 'thrill':
      return bar ? [{ label: msg('Down into the Pit'), to: 'pit' }] : [];
    case 'tenderness':
      return [
        ...(quillKnown(campaign) ? [{ label: msg('Call the Commissioner'), to: 'galleyVisit' } as const] : []),
        ...(bar ? [{ label: msg('Go and see Kesh'), to: 'gullet' } as const] : []),
        ...(campaign.wants.lonely && done.includes('swingShift') && !done.includes('warmHands') ? [{ label: 'Warm Hands', to: 'warmHands', fresh: true } as const] : []),
      ];
  }
}

export const WANT_NAMES: Record<Want, string> = { food: msg('Food and drink'), thrill: msg('Thrill'), company: msg('Company'), tenderness: msg('Tenderness') };

/** What the Host thinks of a need running low, and once it is empty. */
const LOW: Record<Want, string> = {
  food: msg('I could eat something.'),
  thrill: msg('It’s been a bit quiet lately.'),
  company: msg('I could do with somebody to talk to.'),
  tenderness: msg('A hand on my shoulder would be nice.'),
};
const WARNS: Record<Want, string> = {
  food: msg('If I see protein paste once more, something is going to happen.'),
  thrill: msg('When did I last feel my own pulse?'),
  company: msg('I’ve started saying good night to the coffee machine.'),
  tenderness: msg('Nobody has touched me in weeks. The seat belt doesn’t count.'),
};
/** What he owns up to after helping himself. */
const SPLURGES: Record<Want, string> = {
  food: msg('I only wanted one. It was fourteen. Andromeda Burgers. With everything.'),
  thrill: msg('There was a race last night. I was in front. Then there was a wall.'),
  company: msg('I spent three hours on the BodyPress hotline. Debbie understands me. Debbie costs extra.'),
  tenderness: msg('I wrote Kesh a poem at three in the morning. By express. She has pinned it up behind the bar.'),
};
const TO_QUILL = msg('I wrote the Commissioner a poem at three in the morning. By express. It has a file number now.');
const STRIKE = msg('That’s it. I’m not flying anywhere until somebody is nice to me.');
const GLOWS = msg('Today was a good day.');

/** What he thinks of a job behind him, in the order he would say it: what he did to himself, then what he misses. */
export function thoughtsOn(mood: Mood, campaign: Pick<Campaign, 'wants'>): string[] {
  if (mood.strike) return [STRIKE];
  const own = mood.splurged && (mood.splurged === 'tenderness' && campaign.wants.poem ? TO_QUILL : SPLURGES[mood.splurged]);
  return [...(own ? [own] : []), ...mood.warns.slice(0, 1).map((want) => WARNS[want])];
}

/** Under this he begins to think of a need. */
const LOW_LEVEL = 0.35;
/** What is on the Host's mind on the star map; null for nothing in particular. */
export function onHisMind(campaign: Pick<Campaign, 'done' | 'wants'>): string | null {
  if (struck(campaign)) return STRIKE;
  const { wants } = campaign;
  const [least] = openWants(campaign).sort((a, b) => wants.level[a] - wants.level[b]);
  if (least && empty(wants, least)) return WARNS[least];
  if (wants.glow > 0) return GLOWS;
  return least && wants.level[least] < LOW_LEVEL ? LOW[least] : null;
}

/** Whether a job's end counts for the Host's needs: work, never a visit between the jobs. */
export const isWork = (mission: Mission) => !mission.side || mission.pay > 0;
