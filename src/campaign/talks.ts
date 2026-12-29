import { msg } from '../i18n/i18n';
import { CAMPAIGN, HEDDA, PIM, QUILL, RASK } from '../music/lines';
import type { Campaign } from './campaign';
import type { ParlorPorts, Spoken, Talk } from './parlor';

/**
 * The talks in person besides the bar's (docs/campaign/STORY.md, "Talking back"): Commissioner
 * Quill's own word with the Host in Patience's galley, where she makes the first move; Hedda in
 * her galley between the jobs; Hedda's evening; and the few words in Rask's cellar the campaign
 * begins with, before he throws the lever. Every one of the campaign's people has a need
 * the Host can find out by asking and meet if it wants to (`Campaign.needs`); none is ever needed
 * for the story, and none is a task on a list. Quill's: to be asked which of her nine bodies was
 * she. Hedda's: one evening on which she is not the captain. Kesh's: the bigger cave her husband
 * wanted, room enough to dance in (a job of its own, `keshsCave` in campaign/missions; found out and
 * danced in at her bar, campaign/parlor). A no ends a flirt with a laugh and is
 * never held against anyone; the Host regrets it, in a word with himself, and the offer stands open
 * again on a later visit to the galley (`Campaign.missed`). Pim is never in the room for one.
 */

/** The people whose need the Host can find out and meet. */
export const NEEDS = ['quill', 'hedda', 'kesh'] as const;
export type Need = (typeof NEEDS)[number];
export interface Needs {
  found: Need[];
  met: Need[];
}
export const freshNeeds = (): Needs => ({ found: [], met: [] });

/** The needs as kept, whatever an edit made of them: known people, each once, and none met that was never found. */
export function needsFrom(kept: unknown): Needs {
  const { found, met } = (typeof kept === 'object' && kept !== null ? kept : {}) as Partial<Record<keyof Needs, unknown>>;
  const among = (list: unknown, all: readonly Need[]) => (Array.isArray(list) ? all.filter((who) => list.includes(who)) : []);
  const known = among(found, NEEDS);
  return { found: known, met: among(met, known) };
}

/** The people who make the Host an offer he can turn down. */
const SUITORS = ['quill', 'hedda'] as const;
export type Suitor = (typeof SUITORS)[number];
/** The offers the Host turned down, each open to him again, and the one he still kicks himself over (see brood). */
export interface Missed {
  offers: Suitor[];
  stewing: Suitor | null;
}
export const freshMissed = (): Missed => ({ offers: [], stewing: null });

/** The missed offers as kept, whatever an edit made of them. */
export function missedFrom(kept: unknown): Missed {
  const { offers, stewing } = (typeof kept === 'object' && kept !== null ? kept : {}) as Partial<Record<keyof Missed, unknown>>;
  const open = Array.isArray(offers) ? SUITORS.filter((who) => offers.includes(who)) : [];
  return { offers: open, stewing: open.find((who) => who === stewing) ?? null };
}

const missed = (campaign: Campaign, who: Suitor) => campaign.missed.offers.includes(who);
const turnDown = (who: Suitor) => (campaign: Campaign) => {
  if (!missed(campaign, who)) campaign.missed.offers.push(who);
  campaign.missed.stewing = who;
};
const takeUp = (who: Suitor) => (campaign: Campaign) => {
  campaign.missed.offers = campaign.missed.offers.filter((open) => open !== who);
  if (campaign.missed.stewing === who) campaign.missed.stewing = null;
};

const BROODING: Record<Suitor, string> = {
  quill: msg('Freshly printed, and still the same idiot. I should have gone with her.'),
  hedda: msg('A brand-new body, and I turned down a warm bunk with the last one. Well done.'),
};

/** What the Host thinks as the next clone is printed after an offer he turned down, once; null where there was none. */
export function brood(campaign: Campaign): string | null {
  const who = campaign.missed.stewing;
  campaign.missed.stewing = null;
  return who && BROODING[who];
}

/** Changes to the campaign: somebody's need found out, and met. */
export const find = (who: Need) => (campaign: Campaign) => {
  if (!campaign.needs.found.includes(who)) campaign.needs.found.push(who);
};
export const meet = (who: Need) => (campaign: Campaign) => {
  find(who)(campaign);
  if (!campaign.needs.met.includes(who)) campaign.needs.met.push(who);
};

interface Line<Where extends string> extends Spoken {
  to: Where | 'over';
  /** Open only for a campaign like this. */
  when?(campaign: Campaign): boolean;
  /** Said once a visit. */
  visit?: boolean;
  /** What it changes in the campaign. */
  keeps?(campaign: Campaign): void;
}
/** A talk written down: where it starts, what its guest opens with, the answers at each point ('over' ends it), and what is said the morning after a night. */
interface Script<Where extends string = string> {
  start: Where;
  opening: string[];
  morning: string[];
  lines: Record<Where, readonly Line<Where>[]>;
}

const refused = (text: string, thinks: string) => ({ text, says: [QUILL.refused], to: 'over' as const, thinks, keeps: turnDown('quill') });

const quill: Script<'open' | 'form' | 'first'> = {
  start: 'open',
  opening: [QUILL.offRecord],
  morning: [QUILL.morning, CAMPAIGN.quillNight],
  lines: {
    open: [
      { text: msg('Which form do I need for that?'), says: [QUILL.noForm], to: 'form' },
      refused(msg('No, thank you, Commissioner.'), msg('“No, thank you, Commissioner.” Did I really just say that? Idiot.')),
      { text: msg('Which of the nine was you?'), says: [QUILL.which], to: 'first', keeps: meet('quill') },
    ],
    form: [{ text: msg('Then we do it without one.'), says: [HEDDA.notHere, QUILL.shuttle], to: 'over', happens: 'night', keeps: takeUp('quill') }, refused(msg('On second thought: no.'), msg('She meant it. And I back out. What is wrong with me?'))],
    first: [
      { text: msg('Then say hello to her from me.'), says: [QUILL.toFirst], to: 'over' },
      { text: msg('And the ninth is nearly unused?'), says: [QUILL.noForm], to: 'form' },
    ],
  },
};

const hasBottle = (campaign: Campaign) => campaign.kit.includes('bottle');
const knows = (campaign: Campaign) => campaign.needs.found.includes('hedda');
const had = (campaign: Campaign) => campaign.needs.met.includes('hedda');
/** Whether Hedda's evening is still to come: never had, or ended with the Host going to bed alone. */
const owed = (campaign: Campaign) => knows(campaign) && (!had(campaign) || missed(campaign, 'hedda'));
/** The job after which Hedda knows the Host well enough to answer: Swing Shift, over Ganymede. */
const trusted = (campaign: Campaign) => campaign.done.includes('swingShift');

/** Hedda in her galley, Pim at the counter: nothing here flirts. It is over only when the evening begins. */
const galley: Script<'hub' | 'duty' | 'call'> = {
  start: 'hub',
  opening: [],
  // only a night in Quill's shuttle has a morning here
  morning: [QUILL.morning, CAMPAIGN.quillNight],
  lines: {
    hub: [
      { text: msg('When were you last off duty, Captain?'), says: [HEDDA.offDuty], to: 'duty', visit: true, when: (campaign) => !knows(campaign) },
      { text: msg('I brought the bottle. Who has the watch?'), says: [HEDDA.bed, CAMPAIGN.watch], to: 'over', when: (campaign) => owed(campaign) && hasBottle(campaign) },
      { text: msg('About that evening off …'), says: [HEDDA.bottleFirst], to: 'hub', visit: true, when: (campaign) => owed(campaign) && !hasBottle(campaign) },
      { text: msg('Slept well, Captain?'), says: [HEDDA.onTheBridge], to: 'hub', visit: true, when: (campaign) => had(campaign) && !owed(campaign) },
      { text: msg('Has the Commissioner called again?'), says: [HEDDA.quillCalls], to: 'call', visit: true, when: (campaign) => missed(campaign, 'quill') },
      { text: msg('What is that creaking?'), says: [HEDDA.creak], to: 'hub', visit: true },
    ],
    call: [
      { text: msg('Put her through.'), says: [QUILL.calls], to: 'hub', happens: 'night', keeps: takeUp('quill') },
      { text: msg('Tell her I’m out.'), says: [HEDDA.out], to: 'hub', thinks: msg('Out. I’m on a freighter. Where would I be, out for a walk?') },
    ],
    duty: [
      { text: msg('And if somebody else took the watch?'), says: [HEDDA.nobodyAsked], to: 'hub', when: trusted, keeps: find('hedda') },
      { text: msg('And if somebody else took the watch?'), says: [HEDDA.tooEarly], to: 'hub', when: (campaign) => !trusted(campaign) },
      { text: msg('Who do you talk to up there all night?'), says: [HEDDA.theShip], to: 'hub' },
    ],
  },
};

/** The evening: Pim long asleep, Nicole on watch; Hedda makes the move, and it ends well whatever is answered. */
const evening: Script<'glass' | 'stay'> = {
  start: 'glass',
  opening: [HEDDA.toTheWatch],
  morning: [HEDDA.captainAgain, CAMPAIGN.watchOver],
  lines: {
    glass: [
      { text: msg('To the captain, off duty.'), says: [HEDDA.noSuchThing, HEDDA.stay], to: 'stay' },
      { text: msg('Who were you before Patience?'), says: [HEDDA.before, HEDDA.stay], to: 'stay' },
      { text: msg('You’re listening to the bolts again.'), says: [HEDDA.bolts, HEDDA.stay], to: 'stay' },
    ],
    stay: [
      { text: msg('I’d like that.'), says: [HEDDA.hatch], to: 'over', happens: 'night' },
      { text: msg('Let’s just sit here a while.'), says: [HEDDA.sit], to: 'over' },
      { text: msg('I’d better go, Hedda.'), says: [HEDDA.goodEvening], to: 'over', keeps: turnDown('hedda'), thinks: msg('She asks me to stay. And I go to bed. Alone. Unbelievable.') },
    ],
  },
};

/** The Host awake on couch 14 where nobody ever is (see campaign/missions, `awake`): whatever he asks, it ends with the lever, and three times Enter gets there. */
const cellar: Script<'awake' | 'owing'> = {
  start: 'awake',
  opening: [RASK.stillHere, PIM.linkFailed, RASK.again],
  morning: [],
  lines: {
    awake: [
      { text: msg('What’s going on? Who am I?'), says: [RASK.couchFourteen], to: 'owing' },
      { text: msg('Where are my trousers?'), says: [RASK.trousers], to: 'awake', visit: true },
      { text: msg('Let me out of here.'), says: [PIM.neverAwake], to: 'awake', visit: true },
    ],
    owing: [
      { text: msg('What for?'), says: [RASK.forThis], to: 'over', happens: 'lever' },
      { text: msg('And if I don’t pay?'), says: [RASK.stay], to: 'owing', visit: true },
    ],
  },
};

const SCRIPTS = { quill, galley, evening, cellar } as const;
export type TalkId = keyof typeof SCRIPTS;

/** One of the talks as it runs. */
export class Conversation implements Talk {
  private readonly script: Script;
  private at: string;
  private readonly visited = new Set<string>();

  constructor(
    id: TalkId,
    private readonly ports: ParlorPorts,
  ) {
    this.script = SCRIPTS[id] as Script;
    this.at = this.script.start;
    // the bottle is opened and the evening had, whatever comes of it
    if (id === 'evening')
      ports.keep((campaign) => {
        if (hasBottle(campaign)) campaign.kit.splice(campaign.kit.indexOf('bottle'), 1);
        meet('hedda')(campaign);
        takeUp('hedda')(campaign);
      });
  }

  /** What the guest opens with; nothing where the Host speaks first. */
  get opening() {
    return this.script.opening;
  }

  answers(): readonly Line<string>[] {
    if (this.over) return [];
    const { campaign } = this.ports;
    return this.script.lines[this.at].filter((line) => !this.visited.has(line.text) && (line.when?.(campaign) ?? true)).slice(0, 3);
  }

  pick(answer: Spoken) {
    const line = this.answers().find((open) => open === answer);
    if (!line) return;
    if (line.visit) this.visited.add(line.text);
    if (line.keeps) this.ports.keep(line.keeps);
    this.at = line.to;
    if (line.happens) this.ports.happen(line.happens);
    this.ports.say(line.says);
    if (line.thinks) this.ports.think(line.thinks);
  }

  /** The morning after. */
  wake() {
    this.ports.say(this.script.morning);
  }

  get over() {
    return this.at === 'over';
  }
}
