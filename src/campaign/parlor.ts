import { msg } from '../i18n/i18n';
import { CAMPAIGN, KESH } from '../music/lines';
import { Randomizer } from '../random';
import type { Campaign } from './campaign';
import { find } from './talks';

/**
 * The bar as a place to talk and to touch things in (docs/campaign/STORY.md, "The Gullet"): the
 * Host answers Kesh with one of two or three short answers, and the clone touches what stands
 * about. An answer is text, the reply is spoken. Nothing here is ever needed to go on with the
 * story, and nothing repeats: what was said stays said (`Campaign.bar`). Only what is decided
 * is here; the picture of it is world/loose's and view/parlor's.
 */

/** What the Gullet remembers of the Host. */
export interface BarMemory {
  /** What has been said and asked already. */
  said: Topic[];
  /** Bottles knocked off the counter so far; the third is thrown. */
  knocked: number;
  /** The jobs flown when the drunk's bottle was last taken (see bottleStands), -1 never. */
  took: number;
}
export const TOPICS = ['drink', 'cave', 'free', 'staring', 'night', 'dance'] as const;
export type Topic = (typeof TOPICS)[number];
export const freshBar = (): BarMemory => ({ said: [], knocked: 0, took: -1 });

/** The bar's memory as kept, whatever an edit made of it. */
export function barFrom(kept: unknown): BarMemory {
  const bar = (typeof kept === 'object' && kept !== null ? kept : {}) as Partial<Record<keyof BarMemory, unknown>>;
  const count = (value: unknown, least: number) => (Number.isInteger(value) && (value as number) >= least ? (value as number) : least);
  return { said: Array.isArray(bar.said) ? TOPICS.filter((topic) => (bar.said as unknown[]).includes(topic)) : [], knocked: count(bar.knocked, 0), took: count(bar.took, -1) };
}

/** A thrown bottle goes on the tab (☉). */
export const BOTTLE_TAB = 20;
/** How often a full bottle stands by the drunk: drawn anew after every job. */
export const BOTTLE_CHANCE = 0.45;

/** Whether the full bottle stands on the drunk's table now: by the jobs flown, so leaving and coming back never brings another. */
export function bottleStands({ flown, bar }: Pick<Campaign, 'flown' | 'bar'>): boolean {
  return bar.took !== flown && new Randomizer(7391 + flown * 977).nextFloat() < BOTTLE_CHANCE;
}

/** What happens in the room for an answer or a touch: a bottle falls or is thrown, the drunk's is taken, the screen looked at, a night or a dance goes by, or the lever in Rask's cellar is thrown. */
export type Happening = 'fall' | 'throw' | 'take' | 'night' | 'dance' | 'lever';

type Where = 'drink' | 'price' | 'hub' | 'cave' | 'since' | 'holes' | 'staring';
/** One answer the Host may give in a talk: its text, what is said back, where the talk goes from there. */
export interface Spoken {
  text: string;
  says: string[];
  to: string;
  happens?: Happening;
  /** What the Host thinks once it is said: a word with himself, written and never spoken. */
  thinks?: string;
}
/** A talk in a scene in person (see view/parlor): the answers open now, one given, the morning after a night, and whether it is over. */
export interface Talk {
  answers(): readonly Spoken[];
  pick(answer: Spoken): void;
  wake(): void;
  readonly over: boolean;
}

/** An answer at the bar. */
export interface Answer extends Spoken {
  to: Where;
  /** Said once and for all. */
  once?: Topic;
  /** Said once a visit. */
  visit?: boolean;
  when?(campaign: Campaign): boolean;
  /** What else it changes in the campaign. */
  keeps?(campaign: Campaign): void;
}

const knows = (campaign: Campaign, topic: Topic) => campaign.bar.said.includes(topic);

const TALK: Record<Where, readonly Answer[]> = {
  // the first drink, on the house
  drink: [
    { text: msg('A drink, then. And thank you.'), says: [KESH.manners], to: 'hub', once: 'drink' },
    { text: msg('On the house? What’s wrong with it?'), says: [KESH.coolant], to: 'hub', once: 'drink' },
    { text: msg('And what does the landlady cost?'), says: [KESH.price], to: 'price', once: 'drink' },
  ],
  price: [
    { text: msg('I could pay in instalments.'), says: [KESH.instalments], to: 'hub' },
    { text: msg('I’m told I’m worth it.'), says: [KESH.worth], to: 'hub' },
    { text: msg('Sorry. That was the clone talking.'), says: [KESH.cloneTalking], to: 'hub' },
  ],
  hub: [
    { text: msg('Shall we dance?'), says: [KESH.dance], to: 'hub', once: 'dance', happens: 'dance', when: (campaign) => campaign.done.includes('keshsCave') },
    { text: msg('How did you end up down here?'), says: [KESH.cave], to: 'cave', once: 'cave' },
    { text: msg('How much bigger a cave?'), says: [KESH.bigger], to: 'holes', visit: true, when: (campaign) => knows(campaign, 'cave') && !campaign.needs.found.includes('kesh') },
    { text: msg('About those long nights …'), says: [KESH.since], to: 'since', visit: true, when: (campaign) => knows(campaign, 'cave') && !knows(campaign, 'free') },
    { text: msg('I brought a good bottle.'), says: [KESH.night], to: 'hub', once: 'night', happens: 'night', when: (campaign) => knows(campaign, 'free') && campaign.kit.includes('bottle') },
    { text: msg('Same again tonight?'), says: [KESH.habit], to: 'hub', visit: true, when: (campaign) => knows(campaign, 'night') },
    { text: msg('That man over there is staring at me.'), says: [KESH.staring], to: 'staring', once: 'staring' },
  ],
  cave: [
    { text: msg('I’m sorry.'), says: [KESH.sorry], to: 'hub' },
    { text: msg('And since then?'), says: [KESH.since], to: 'since' },
  ],
  since: [
    { text: msg('I’ve got a night free.'), says: [KESH.free], to: 'hub', once: 'free' },
    { text: msg('That sounds lonely.'), says: [KESH.lonely], to: 'hub', thinks: msg('That was a hint. A hint the size of Ceres. And I say it sounds lonely.') },
  ],
  holes: [
    { text: msg('Then let’s finish it.'), says: [KESH.finish], to: 'hub', keeps: find('kesh') },
    { text: msg('Do you dance?'), says: [KESH.lowCeiling], to: 'hub' },
  ],
  // insulted for what he did, never for what he is
  staring: [
    { text: msg('Does your brother know you’re drinking his air?'), says: [KESH.quiet], to: 'hub' },
    { text: msg('I’ve scraped better company off a radiator.'), says: [KESH.radiator], to: 'hub' },
    { text: msg('Forget him. He’s not worth the trouble.'), says: [KESH.soft], to: 'hub' },
  ],
};

export type ThingId = 'bottle' | 'drunk' | 'can' | 'screen';
/** What the clone can look at or touch, by its name on screen. */
export const THINGS: Record<ThingId, string> = { bottle: msg('Bottles'), drunk: msg('The sleeper’s table'), can: msg('Colateral Cola'), screen: msg('The Ministry’s screen') };

/** What a talk needs of the game, the bar's and those of campaign/talks: the campaign, keeping a change to it, a line said, a thought of the Host's written, and what happens in the room. */
export interface ParlorPorts {
  readonly campaign: Campaign;
  keep(change: (campaign: Campaign) => void): void;
  say(lines: string[]): void;
  think(thought: string): void;
  happen(what: Happening): void;
}

/** A visit to the bar: what the Host can answer now, and what a touch does. */
export class Parlor implements Talk {
  /** The bar's talk has no end of its own: the Host leaves by the Gullet's plate. */
  readonly over = false;
  private at: Where;
  private readonly visited = new Set<Answer>();
  /** Whether the black picture is the dance's, else the night's (see wake). */
  private danced = false;

  constructor(private readonly ports: ParlorPorts) {
    this.at = knows(ports.campaign, 'drink') ? 'hub' : 'drink';
  }

  /** The answers open to the Host now, three at most; none once all is said. */
  answers(): Answer[] {
    const { campaign } = this.ports;
    // only the hub forgets nothing: within a talk every answer stands
    const open = (answer: Answer) => (this.at !== 'hub' || !answer.once || !knows(campaign, answer.once)) && !this.visited.has(answer) && (answer.when?.(campaign) ?? true);
    return TALK[this.at].filter(open).slice(0, 3);
  }

  /** The Host gives an answer (one of answers()). */
  pick(answer: Answer) {
    if (!this.answers().includes(answer)) return;
    const { ports } = this;
    if (answer.visit) this.visited.add(answer);
    ports.keep((campaign) => {
      if (answer.once && !knows(campaign, answer.once)) campaign.bar.said.push(answer.once);
      answer.keeps?.(campaign);
      if (answer.happens === 'night') campaign.kit.splice(campaign.kit.indexOf('bottle'), 1);
    });
    this.at = answer.to;
    this.danced = answer.happens === 'dance';
    if (answer.happens) ports.happen(answer.happens);
    ports.say(answer.says);
    if (answer.thinks) ports.think(answer.thinks);
  }

  /** The morning after, or the end of the dance, once the picture is back (see view/parlor). */
  wake() {
    this.ports.say(this.danced ? [KESH.danced, CAMPAIGN.barDance] : [KESH.morning, CAMPAIGN.barNight]);
  }

  /** The clone touches a thing. */
  touch(thing: ThingId) {
    const { ports } = this;
    const { campaign } = ports;
    switch (thing) {
      case 'bottle': {
        const knocked = campaign.bar.knocked;
        if (knocked > 2) return ports.say([KESH.hands]);
        ports.keep((kept) => {
          kept.bar.knocked++;
          if (knocked === 2) kept.coins -= Math.min(kept.coins, BOTTLE_TAB);
        });
        ports.happen(knocked === 2 ? 'throw' : 'fall');
        return ports.say([[KESH.watchIt, KESH.meanIt, KESH.tab][knocked]]);
      }
      case 'drunk':
        if (!bottleStands(campaign)) return ports.say([KESH.paidUp]);
        if (campaign.kit.includes('bottle')) return ports.say([CAMPAIGN.barTwo]);
        ports.keep((kept) => {
          kept.kit.push('bottle');
          kept.bar.took = kept.flown;
        });
        ports.happen('take');
        return ports.say([CAMPAIGN.barTaken]);
      case 'can':
        return ports.say([CAMPAIGN.barCan]);
      case 'screen':
        return ports.say([CAMPAIGN.barScreen]);
    }
  }
}
