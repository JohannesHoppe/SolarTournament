import { msg } from '../i18n/i18n';
import { ABEL, CAMPAIGN, CRISP, DOUBLE, FRESH, HEDDA, HOTLINE, KESH, PERIHELION, PIM, PRESIDENT, QUILL, RASK, SATIN, SPARE, TALLY, TOMA, VELVET, VEY, YELKA } from '../music/lines';
import type { Campaign, Choice } from './campaign';
import type { ParlorPorts, Spoken, Talk } from './parlor';
import { RETORTS } from './retorts';
import { glow, quillKnown, satisfy, SOME, type Want, wanting } from './wants';

/**
 * The talks in person besides the bar's (docs/campaign/STORY.md, "Talking back"): Commissioner
 * Quill's own word with the Host in Patience's galley, where she makes the first move; Hedda in
 * her galley between the jobs; Hedda's evening; and the few words in Rask's cellar the campaign
 * begins with, before he throws the lever. Every one of the campaign's people has a need
 * the Host can find out by asking and meet if it wants to (`Campaign.needs`); none is ever needed
 * for the story, and none is a task on a list. Quill's: to be asked which of her nine bodies was
 * she. Hedda's: one evening on which she is not the captain. Kesh's: the bigger cave her husband
 * wanted, room enough to dance in (a job of its own, `keshsCave` in campaign/missions; found out and
 * danced in at her bar, campaign/parlor). The others' are met from the galley, in a few words: Pim's
 * (her name on something that lasts), Hollow Jack's (his own name) and Ma Tally's (one coin, so her
 * books balance) after their deaths, and over the comm Rask's (somebody who calls and wants nothing),
 * Crisp's (the truth about his cola), Admiral Vey's (somebody who stays on the line), Spare's
 * (something only his) and Perihelion's (somebody who does not cheer). The President's alone, applause,
 * can never be met (`applause`). A no ends a flirt with a laugh and is
 * never held against anyone; the Host regrets it, in a word with himself, and the offer stands open
 * again on a later visit to the galley (`Campaign.missed`). Pim is never in the room for one.
 */

/** The people whose need the Host can find out and meet. */
export const NEEDS = ['quill', 'hedda', 'kesh', 'pim', 'rask', 'crisp', 'jack', 'tally', 'spare', 'vey', 'perihelion'] as const;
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
  if (campaign.needs.met.includes(who)) return;
  campaign.needs.met.push(who);
  glow(campaign.wants);
};
const choose = (choice: Choice) => (campaign: Campaign) => {
  if (!campaign.choices.includes(choice)) campaign.choices.push(choice);
};
/** What it does for the Host himself (see campaign/wants): a need of his met, or the good feeling. */
const fills = (want: Want, amount = 1) => (campaign: Campaign) => satisfy(campaign.wants, want, amount);
const feelsGood = (campaign: Campaign) => glow(campaign.wants);
/** The Host pays `coins` of what he has, never more. */
const pays = (coins: number) => (campaign: Campaign) => {
  campaign.coins -= Math.min(coins, campaign.coins);
};
const all = (...changes: ((campaign: Campaign) => void)[]) => (campaign: Campaign) => changes.forEach((change) => change(campaign));

export interface Line<Where extends string> extends Spoken {
  to: Where | 'over';
  /** Open only for a campaign like this. */
  when?(campaign: Campaign): boolean;
  /** Said once a visit. */
  visit?: boolean;
  /** What it changes in the campaign. */
  keeps?(campaign: Campaign): void;
}
/** A talk written down: where it starts, what its guest opens with (either by the campaign, where that decides it), the answers at each point ('over' ends it), and what is said the morning after a night. */
export interface Script<Where extends string = string> {
  start: Where;
  opening: string[] | ((campaign: Campaign) => string[]);
  morning: string[];
  /** What being there does for the Host, whatever he says. */
  brings?(campaign: Campaign): void;
  lines: Record<Where, readonly Line<Where>[]>;
}

const refused = (text: string, thinks: string) => ({ text, says: [QUILL.refused], to: 'over' as const, thinks, keeps: turnDown('quill') });

const quill: Script<'open' | 'form' | 'first'> = {
  start: 'open',
  opening: [QUILL.offRecord],
  morning: [QUILL.morning, CAMPAIGN.quillNight],
  lines: {
    open: [
      { text: msg('For you I’d fill in any form. Which one is it?'), says: [QUILL.noForm], to: 'form', thinks: msg('She checked. She actually checked.') },
      refused(msg('No, thank you, Commissioner.'), msg('“No, thank you, Commissioner.” Did I really just say that? Idiot.')),
      { text: msg('Which of the nine was you?'), says: [QUILL.which], to: 'first', keeps: meet('quill') },
    ],
    form: [{ text: msg('Then we do it without one.'), says: [HEDDA.notHere, QUILL.shuttle], to: 'over', happens: 'night', keeps: all(takeUp('quill'), fills('tenderness')) }, refused(msg('On second thought: no.'), msg('She meant it. And I back out. What is wrong with me?'))],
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

/** The night before the Long Ladder, Patience at Pluto's last dock: once, after her evening, Hedda is not the captain. */
const ladderEve = (campaign: Campaign) => after(campaign, 'lastLight') && !after(campaign, 'haumeaRing') && had(campaign) && !owed(campaign) && !campaign.choices.includes('herHand');

/** The Commissioner called from the galley, as often as the Host likes and whatever he once answered her: another line after every job, and his poem first, if she has one. */
const rings: Line<'line'>[] = [
  { text: msg('Can you put me through to the Commissioner?'), says: [HEDDA.putThrough, QUILL.poem], to: 'line', visit: true, when: (campaign) => quillKnown(campaign) && campaign.wants.poem, keeps: (campaign) => (fills('tenderness')(campaign), void (campaign.wants.poem = false)) },
  ...[[QUILL.callOne], [QUILL.callTwo], [QUILL.callThree], [QUILL.callFour, CAMPAIGN.quillAsks]].map(
    (says, n, calls): Line<'line'> => ({ text: msg('Can you put me through to the Commissioner?'), says: [HEDDA.putThrough, ...says], to: 'line', visit: true, when: (campaign) => quillKnown(campaign) && !campaign.wants.poem && campaign.flown % calls.length === n, keeps: fills('tenderness', SOME) }),
  ),
];
/** Her calls while the Host needs one, or while he does not. */
const calls = (needed: boolean): Line<'line'>[] => rings.map((ring) => ({ ...ring, when: (campaign) => ring.when!(campaign) && wanting(campaign, 'tenderness') === needed }));

type Counter = 'hub' | 'dinner' | 'eve' | 'hand' | 'duty' | 'call' | 'line' | 'ring' | 'pim' | 'keel' | 'jack' | 'tally' | 'rask' | 'crisp' | 'vey' | 'spare' | 'whistle' | 'perihelion' | 'died';

/** What does somebody good does the Host good, and is company besides. */
const cares = (who: Need) => all(meet(who), fills('company', SOME));
const unmet = (campaign: Campaign, who: Need) => !campaign.needs.met.includes(who);
const after = (campaign: Campaign, job: Campaign['done'][number]) => campaign.done.includes(job);
/** Whom Hedda can raise for the Host as the story stands, in the order they are offered: Rask once his debt is sold, Spare only while he is free. */
const REACHED = {
  rask: (campaign) => after(campaign, 'debtDay'),
  crisp: (campaign) => after(campaign, 'swingShift'),
  // from the Navy's hands on he cannot be reached, and again once the first round is flown
  spare: (campaign) => after(campaign, 'theSweep') && (!after(campaign, 'theDeal') || after(campaign, 'firstRound')),
  vey: (campaign) => after(campaign, 'theMemorial'),
  perihelion: (campaign) => after(campaign, 'firstDeath'),
} as const satisfies Partial<Record<Need, (campaign: Campaign) => boolean>>;
const reaches = (campaign: Campaign, who: keyof typeof REACHED) => REACHED[who](campaign) && unmet(campaign, who);
const raise = (who: keyof typeof REACHED, text: string, says: string): Line<Counter> => ({ text, says: [says], to: who, when: (campaign) => reaches(campaign, who), keeps: find(who) });

/** Hedda in her galley, Pim at the counter: nothing here flirts. It is over only when the evening begins. */
const galley: Script<Counter> = {
  start: 'hub',
  opening: [],
  brings: fills('company', SOME),
  // only a night in Quill's shuttle has a morning here
  morning: [QUILL.morning, CAMPAIGN.quillNight],
  lines: {
    hub: [
      { text: msg('You’re still up, Hedda.'), says: [HEDDA.stillUp], to: 'eve', visit: true, when: ladderEve },
      // what he needs most comes first, so nobody has to look for it
      { text: msg('What’s for dinner?'), says: [HEDDA.paste], to: 'dinner', visit: true, when: (campaign) => wanting(campaign, 'food'), keeps: fills('food', SOME) },
      ...calls(true),
      { text: msg('Is there room on the bench?'), says: [HEDDA.bench], to: 'hub', visit: true, when: (campaign) => had(campaign) && !owed(campaign) && wanting(campaign, 'tenderness'), keeps: fills('tenderness', SOME) },
      { text: msg('When were you last off duty, Captain?'), says: [HEDDA.offDuty], to: 'duty', visit: true, when: (campaign) => !knows(campaign) },
      { text: msg('I brought the bottle. Who has the watch?'), says: [HEDDA.bed, CAMPAIGN.watch], to: 'over', when: (campaign) => owed(campaign) && hasBottle(campaign) },
      { text: msg('About that evening off …'), says: [HEDDA.bottleFirst], to: 'hub', visit: true, when: (campaign) => owed(campaign) && !hasBottle(campaign) },
      { text: msg('Slept well, Captain?'), says: [HEDDA.onTheBridge], to: 'hub', visit: true, when: (campaign) => had(campaign) && !owed(campaign) },
      { text: msg('Has the Commissioner called again?'), says: [HEDDA.quillCalls], to: 'call', visit: true, when: (campaign) => missed(campaign, 'quill') },
      { text: msg('Can you put me through to somebody?'), says: [HEDDA.whoTo], to: 'ring', visit: true, when: (campaign) => (Object.keys(REACHED) as (keyof typeof REACHED)[]).some((who) => reaches(campaign, who)) },
      { text: msg('Pim, why do you tag everything?'), says: [PIM.tags], to: 'pim', visit: true, when: (campaign) => after(campaign, 'pilotEpisode') && unmet(campaign, 'pim'), keeps: find('pim') },
      { text: msg('What was Hollow Jack’s real name?'), says: [HEDDA.anselm], to: 'jack', visit: true, when: (campaign) => after(campaign, 'harpoon') && unmet(campaign, 'jack'), keeps: find('jack') },
      { text: msg('What did Ma Tally ever want?'), says: [HEDDA.herBooks], to: 'tally', visit: true, when: (campaign) => after(campaign, 'lastTallymen') && unmet(campaign, 'tally'), keeps: find('tally') },
      { text: msg('What is that creaking?'), says: [HEDDA.creak], to: 'hub', visit: true },
      ...calls(false),
    ],
    // praised, insulted or eaten in silence: he is fed whatever he says
    dinner: [
      { text: msg('Smells good.'), says: [HEDDA.seconds], to: 'hub' },
      { text: msg('Is that food, or did something die in there?'), says: [HEDDA.lastWeek], to: 'hub', thinks: msg('It moved. I ate it anyway.') },
      { text: msg('Say nothing.'), says: [HEDDA.justEat], to: 'hub' },
    ],
    eve: [
      { text: msg('Are you afraid?'), says: [HEDDA.notOfDying, HEDDA.herHand], to: 'hand' },
      { text: msg('We’ll make it.'), says: [HEDDA.spareMe, HEDDA.herHand], to: 'hand' },
    ],
    hand: [
      { text: msg('Leave it there.'), says: [HEDDA.twoMinutes], to: 'hub', keeps: all(choose('herHand'), fills('tenderness')) },
      { text: msg('Your hand’s cold.'), says: [HEDDA.coldHand], to: 'hub', keeps: all(choose('herHand'), fills('tenderness')) },
    ],
    pim: [
      { text: msg('Then put your name where no paint comes off.'), says: [PIM.keel], to: 'keel' },
      { text: msg('Paint is cheap.'), says: [], to: 'hub' },
    ],
    keel: [{ text: msg('Exactly there.'), says: [PIM.fumes], to: 'hub', keeps: cares('pim') }],
    jack: [
      { text: msg('Pim, can you put it on his harpoon?'), says: [PIM.onTheHook], to: 'hub', keeps: cares('jack') },
      { text: msg('Then I know it, too.'), says: [], to: 'hub' },
    ],
    tally: [
      { text: msg('Send her one of mine.'), says: [TALLY.oneCoin], to: 'hub', when: (campaign) => campaign.coins >= 1, keeps: all(cares('tally'), pays(1)) },
      { text: msg('She won’t get it from me.'), says: [], to: 'hub' },
    ],
    ring: [
      raise('rask', msg('Rask. I owe him nothing now.'), RASK.justCall),
      raise('crisp', msg('Crisp. Somebody has to tell him about his cola.'), CRISP.theTruth),
      raise('spare', msg('Spare. What has he got that’s his?'), SPARE.allYours),
      raise('vey', msg('The old admiral. What did he fly first?'), VEY.constance),
      raise('perihelion', msg('Perihelion.'), PERIHELION.noCheers),
    ],
    rask: [
      { text: msg('Nothing. How are you, you old crook?'), says: [RASK.myKnee], to: 'hub', keeps: cares('rask') },
      { text: msg('Wrong number.'), says: [], to: 'hub' },
    ],
    crisp: [
      { text: msg('It tastes like a wet battery.'), says: [CRISP.battery], to: 'hub', keeps: cares('crisp') },
      { text: msg('It’s … very red.'), says: [], to: 'hub' },
    ],
    vey: [
      { text: msg('I’ve got time. Go on.'), says: [VEY.stillThere, VEY.happy], to: 'hub', keeps: cares('vey') },
      { text: msg('I have to go, Admiral.'), says: [], to: 'hub' },
    ],
    spare: [
      { text: msg('There must be something that’s only yours.'), says: [SPARE.whistle], to: 'whistle' },
      { text: msg('Good taste, then.'), says: [], to: 'hub' },
    ],
    whistle: [{ text: msg('That one is yours.'), says: [SPARE.mine], to: 'hub', keeps: cares('spare') }],
    perihelion: [
      { text: msg('No. How are you?'), says: [PERIHELION.aSecond], to: 'died' },
      { text: msg('Wrong number.'), says: [], to: 'hub' },
    ],
    died: [{ text: msg('It never gets better. You get up anyway.'), says: [PERIHELION.getUp], to: 'hub', keeps: cares('perihelion') }],
    line: [
      { text: msg('I was thinking of you.'), says: [QUILL.blush, QUILL.goodNight], to: 'hub' },
      { text: msg('Good night, Commissioner.'), says: [QUILL.goodNight], to: 'hub' },
    ],
    call: [
      { text: msg('Put her through.'), says: [QUILL.calls], to: 'hub', happens: 'night', keeps: all(takeUp('quill'), fills('tenderness')) },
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
  brings: fills('company'),
  morning: [HEDDA.captainAgain, CAMPAIGN.watchOver],
  lines: {
    glass: [
      { text: msg('To the captain, off duty.'), says: [HEDDA.noSuchThing, HEDDA.stay], to: 'stay' },
      { text: msg('Who were you before Patience?'), says: [HEDDA.before, HEDDA.stay], to: 'stay' },
      { text: msg('You’re listening to the bolts again.'), says: [HEDDA.bolts, HEDDA.stay], to: 'stay' },
    ],
    stay: [
      { text: msg('I’d like that.'), says: [HEDDA.hatch], to: 'over', happens: 'night', keeps: fills('tenderness') },
      { text: msg('Let’s just sit here a while.'), says: [HEDDA.sit], to: 'over', keeps: fills('tenderness', SOME) },
      { text: msg('I’d better go, Hedda.'), says: [HEDDA.goodEvening], to: 'over', keeps: turnDown('hedda'), thinks: msg('She asks me to stay. And I go to bed. Alone. Unbelievable.') },
    ],
  },
};

/** The Host awake on couch 14 where nobody ever is (see campaign/missions, `awake`): whatever he asks, it ends with the lever, and five times Enter gets there. */
const cellar: Script<'awake' | 'owing' | 'blank' | 'dirt' | 'lever'> = {
  start: 'awake',
  opening: [RASK.stillHere, PIM.linkFailed, RASK.again],
  morning: [],
  lines: {
    awake: [
      { text: msg('Who are you, you fat bastard?'), says: [RASK.mister], to: 'owing' },
      { text: msg('Where are my trousers?'), says: [RASK.trousers], to: 'awake', visit: true },
      { text: msg('Let me out of here.'), says: [PIM.neverAwake], to: 'awake', visit: true },
    ],
    owing: [
      { text: msg('What debts? I can’t remember a thing.'), says: [RASK.memory], to: 'blank' },
      { text: msg('And who is the girl?'), says: [PIM.iWeld], to: 'owing', visit: true },
    ],
    blank: [{ text: msg('Oh, shit. Seriously? Is that normal? Does everybody get that?'), says: [PIM.firstTime], to: 'dirt' }],
    dirt: [{ text: msg('I think it’s because this place is filthy. Did you disinfect anything at all?'), says: [RASK.disinfect, RASK.couchFourteen], to: 'lever' }],
    lever: [
      { text: msg('What for?'), says: [RASK.forThis], to: 'over', happens: 'lever' },
      { text: msg('And if I don’t pay?'), says: [RASK.stay], to: 'lever', visit: true },
    ],
  },
};

/** What is in Yelka's jar (☉): what an old woman puts by in small coins. Nobody takes a cut of it. */
export const JAR = 46;

/**
 * "Good Night, Ma" (docs/campaign/STORY.md): old Yelka asks for a battery to be changed in her
 * son's ship, and lets the Host hear why. No line of it is a joke, and none of the Host's is unkind.
 */
const yelka: Script<'ask' | 'heard'> = {
  start: 'ask',
  opening: [YELKA.comeIn, YELKA.battery],
  morning: [],
  lines: {
    ask: [
      { text: msg('Whose ship is it?'), says: [YELKA.whose], to: 'ask', visit: true },
      { text: msg('What is in the jar?'), says: [YELKA.jar], to: 'ask', visit: true },
      { text: msg('I’ll go.'), says: [YELKA.listen, YELKA.calling, TOMA.goodNight, YELKA.goodNight], to: 'heard' },
    ],
    heard: [
      { text: msg('He sounds like a good son.'), says: [YELKA.himself, YELKA.thankYou], to: 'over' },
      { text: msg('You’ll hear him better tomorrow.'), says: [YELKA.thankYou], to: 'over' },
    ],
  },
};

/** The Wren's cabin: nobody there to talk to but Nicole, who tells the Host what it sees, and what can be done. Neither of the two is wrong. */
const wren: Script<'look' | 'choose'> = {
  start: 'look',
  opening: [CAMPAIGN.wrenSeat],
  morning: [],
  lines: {
    look: [
      { text: msg('But he answers her every evening.'), says: [CAMPAIGN.wrenMachine], to: 'look', visit: true },
      { text: msg('What happened to him?'), says: [CAMPAIGN.wrenHole], to: 'look', visit: true },
      { text: msg('What do we do?'), says: [CAMPAIGN.wrenWays], to: 'choose' },
    ],
    choose: [
      { text: msg('I’ll change the battery.'), says: [CAMPAIGN.wrenBattery], to: 'over' },
      { text: msg('We’re taking him home.'), says: [CAMPAIGN.wrenHome], to: 'over', keeps: choose('broughtToma') },
      { text: msg('Play her last message.'), says: [YELKA.message], to: 'choose', visit: true },
    ],
  },
};

const broughtHome = (campaign: Pick<Campaign, 'choices'>) => campaign.choices.includes('broughtToma');
/** Whether her evening call still finds his answering machine: the errand done, its battery changed. */
export const callsHim = (campaign: Pick<Campaign, 'done' | 'choices'>) => campaign.done.includes('goodNightMa') && !broughtHome(campaign);
/** Back at Yelka's: she hears it the way the Host chose it, and gives it soup either way. */
const supper: Script<'told' | 'table' | 'jar'> = {
  start: 'told',
  opening: (campaign) => (broughtHome(campaign) ? [YELKA.brought] : [YELKA.changed, YELKA.sawHim]),
  brings: all(fills('food'), fills('company'), feelsGood),
  morning: [],
  lines: {
    told: [
      { text: msg('Yes.'), says: [YELKA.knewHome, YELKA.myself, YELKA.sit], to: 'table', when: broughtHome },
      { text: msg('It was quick. He was on his way home.'), says: [YELKA.quick, YELKA.myself, YELKA.sit], to: 'table', when: broughtHome },
      { text: msg('Yes. I saw him.'), says: [YELKA.knew, YELKA.sit], to: 'table', when: (campaign) => !broughtHome(campaign) },
      { text: msg('It was quick. He was on his way home.'), says: [YELKA.quick, YELKA.knew, YELKA.sit], to: 'table', when: (campaign) => !broughtHome(campaign) },
    ],
    table: [
      { text: msg('I had forgotten that food can taste of something.'), says: [YELKA.more, YELKA.jarBack], to: 'jar' },
      { text: msg('Thank you, Yelka.'), says: [YELKA.more, YELKA.jarBack], to: 'jar' },
    ],
    jar: [
      { text: msg('Keep it. The soup is enough.'), says: [YELKA.keepIt], to: 'over', keeps: choose('leftJar') },
      {
        text: msg('Thank you. I can use it.'),
        says: [YELKA.keepIt],
        to: 'over',
        keeps: (campaign) => {
          campaign.coins += JAR;
        },
      },
    ],
  },
};

/** Soup at Yelka's, whenever the Host is passing: her door is open, and the bowl is filled without asking. */
const soup: Script<'hub'> = {
  start: 'hub',
  opening: (campaign) => [[YELKA.again], [YELKA.againTwo]][campaign.flown % 2],
  brings: all(fills('food'), fills('company')),
  morning: [],
  lines: {
    hub: [
      { text: msg('It smells good in here.'), says: [YELKA.hisChair, YELKA.tellMe], to: 'hub', visit: true, thinks: msg('The wall is damp and the chair wobbles. I like it here.') },
      { text: msg('Is there a little more?'), says: [YELKA.more, YELKA.heToo], to: 'hub', visit: true },
      { text: msg('Good night, Ma.'), says: [YELKA.goodNight], to: 'over' },
    ],
  },
};

/** What the app's two boxes cost together, and each one's half of the bill in The Bottleneck: two times three bites and the second cheapest wine (☉, see view/menucard). */
export const BOXES = 350;
export const HALF_THE_BILL = 500;
/**
 * "A Perfect Match" (docs/campaign/STORY.md): alone in the galley at night, the Host lets a dating
 * app look for somebody. Paying for both boxes finds nobody and costs the coins; clicking them away
 * finds the one who has everything in common with him.
 */
const app: Script<'free' | 'boxes' | 'sure' | 'found'> = {
  start: 'free',
  opening: [CAMPAIGN.matchApp],
  morning: [],
  lines: {
    free: [{ text: msg('Free is good. Find me someone.'), says: [CAMPAIGN.matchBoxes], to: 'boxes' }],
    boxes: [
      { text: msg('Goes without saying. Next.'), says: [CAMPAIGN.matchSure], to: 'sure' },
      { text: msg('And they charge extra for that? Crooks.'), says: [CAMPAIGN.matchWhy, CAMPAIGN.matchRemark], to: 'boxes', visit: true, keeps: pays(20) },
      {
        text: msg('Fine. Tick both. 350 ☉.'),
        says: [CAMPAIGN.matchNone],
        to: 'boxes',
        visit: true,
        when: (campaign) => campaign.coins >= BOXES,
        keeps: (campaign) => {
          campaign.coins -= BOXES;
        },
      },
    ],
    sure: [{ text: msg('Yes, yes. Next.'), says: [CAMPAIGN.matchFound], to: 'found' }],
    found: [{ text: msg('A hundred percent? I’m going.'), says: [CAMPAIGN.matchPlace], to: 'over' }],
  },
};

/** The bill halved, and an evening had in company. */
const eveningOut = all(pays(HALF_THE_BILL), choose('keptDate'), fills('company'), fills('food'));
/** At the small table in The Bottleneck: Spare, who did not pay for the photo either. He may be left sitting there; who stays has an evening with somebody who knows him. */
const date: Script<'you' | 'photo' | 'card' | 'helmet' | 'face' | 'company' | 'bottle' | 'nah' | 'bill'> = {
  start: 'you',
  opening: [SPARE.you],
  morning: [],
  lines: {
    you: [
      { text: msg('You didn’t pay for the photo either.'), says: [SPARE.coins], to: 'photo' },
      { text: msg('I’m waiting for somebody.'), says: [SPARE.soAmI], to: 'you', visit: true },
      { text: msg('I’m leaving.'), says: [SPARE.leaving], to: 'over', thinks: msg('A hundred percent. And I walk out on him.') },
    ],
    photo: [{ text: msg('Exactly.'), says: [SPARE.sit, SPARE.same], to: 'card' }],
    card: [
      { text: msg('Have you seen these prices? Are they insane?'), says: [SPARE.menu], to: 'card', visit: true },
      { text: msg('The cheapest red, then.'), says: [SPARE.wine, SPARE.dish], to: 'helmet' },
    ],
    helmet: [{ text: msg('You can’t eat with that on.'), says: [SPARE.dontStare], to: 'face', happens: 'helmet' }],
    face: [
      { text: msg('You look like shit.'), says: [SPARE.tired, SPARE.dinner], to: 'company' },
      { text: msg('Not bad, actually.'), says: [SPARE.handsome, SPARE.dinner], to: 'company' },
    ],
    company: [
      { text: msg('Me neither. Not like this.'), says: [SPARE.bottle], to: 'bottle' },
      { text: msg('You eat like a pig. Like me.'), says: [SPARE.bottle], to: 'bottle' },
    ],
    bottle: [{ text: msg('Should we … try it? The two of us?'), says: [SPARE.couldTry, SPARE.nah], to: 'nah' }],
    nah: [{ text: msg('Nah.'), says: [SPARE.split], to: 'bill' }],
    bill: [
      { text: msg('500 ☉ each.'), says: [SPARE.goodNight], to: 'over', when: (campaign) => campaign.coins >= HALF_THE_BILL, keeps: eveningOut },
      { text: msg('I don’t have that much.'), says: [SPARE.lend, SPARE.goodNight], to: 'over', when: (campaign) => campaign.coins < HALF_THE_BILL, keeps: eveningOut },
    ],
  },
};

const stayed = (campaign: Pick<Campaign, 'choices'>) => campaign.choices.includes('keptDate');
/** Back in the galley, everybody asleep: Nicole has an opinion, or the app has a question. */
const afterwards: Script<'tried' | 'but'> = {
  start: 'tried',
  opening: (campaign) => (stayed(campaign) ? [CAMPAIGN.matchTried] : [CAMPAIGN.matchHowWasIt]),
  morning: [],
  lines: {
    tried: [
      { text: msg('Yeah. I know.'), says: [CAMPAIGN.matchAnd], to: 'but', when: stayed },
      { text: msg('Good-looking. Bad company.'), says: [CAMPAIGN.matchStars], to: 'over', when: (campaign) => !stayed(campaign) },
      { text: msg('Delete it.'), says: [CAMPAIGN.matchStars], to: 'over', when: (campaign) => !stayed(campaign) },
    ],
    but: [{ text: msg('It’s like doing it by yourself. It doesn’t count.'), says: [CAMPAIGN.matchStars], to: 'over' }],
  },
};

/** What a week at Kesh's costs in the Host's name (☉). */
export const WEEKS_TAB = 1140;
/** A throw of rock, paper, scissors against oneself: whatever the Host shows, the other shows too, and Kesh says `then`. */
const thrown = <To extends string>(then: string, to: To): Line<To>[] => [
  { text: msg('Rock.'), says: [DOUBLE.rock, then], to },
  { text: msg('Paper.'), says: [DOUBLE.paper, then], to },
  { text: msg('Scissors.'), says: [DOUBLE.scissors, then], to },
];
/** "Two for One" (docs/campaign/STORY.md): a clone the Host took for dead has been drinking at Kesh's for a week, in the Host's name. They play for the bill, and nobody can win against himself. */
const double: Script<'who' | 'bill' | 'first' | 'second' | 'third' | 'pay' | 'him' | 'bye'> = {
  start: 'who',
  opening: [KESH.twoOfYou, DOUBLE.finally, KESH.yoursBuying],
  morning: [],
  lines: {
    who: [
      { text: msg('I thought you were dead.'), says: [DOUBLE.thirsty], to: 'who', visit: true },
      { text: msg('Have you done anything here but get plastered?'), says: [DOUBLE.cleaned, KESH.oneBottle], to: 'who', visit: true },
      { text: msg('How much is it?'), says: [KESH.tabSum], to: 'bill' },
    ],
    bill: [
      { text: msg('Like hell I’m paying for him.'), says: [DOUBLE.youAreHim, KESH.play], to: 'first' },
      { text: msg('1,140 ☉ for that swill? I wouldn’t pour it in my radiator.'), says: [KESH.swill], to: 'bill', visit: true, keeps: pays(10) },
    ],
    first: thrown(KESH.tie, 'second'),
    second: thrown(KESH.tieTwo, 'third'),
    third: thrown(KESH.tieThree, 'pay'),
    pay: [
      { text: msg('Fine. 1,140 ☉.'), says: [KESH.paid], to: 'him', when: (campaign) => campaign.coins >= WEEKS_TAB, keeps: pays(WEEKS_TAB) },
      { text: msg('Take what I have.'), says: [KESH.partPaid], to: 'him', when: (campaign) => campaign.coins < WEEKS_TAB, keeps: pays(WEEKS_TAB) },
    ],
    him: [
      { text: msg('You’re coming with me.'), says: [DOUBLE.work], to: 'him', visit: true },
      { text: msg('What do I call you?'), says: [DOUBLE.sameName], to: 'him', visit: true },
      { text: msg('Can he stay here?'), says: [KESH.stays], to: 'bye' },
    ],
    bye: [{ text: msg('Don’t drink so much.'), says: [DOUBLE.thought, DOUBLE.takeCare], to: 'over' }],
  },
};

/** What an hour costs at Warm Hands (☉). */
export const WARM_HOUR = 400;
const paidForIt = (campaign: Pick<Campaign, 'choices'>) => campaign.choices.includes('warmHands');
/** "Warm Hands" (docs/campaign/STORY.md): two hostesses who are robots at the second look. Whatever the Host does there, he goes home no warmer. */
const hands: Script<'door' | 'sit' | 'price' | 'rate' | 'out'> = {
  start: 'door',
  opening: [VELVET.evening],
  morning: [VELVET.rate],
  lines: {
    door: [{ text: msg('Warm Hands. Sounds good to me.'), says: [VELVET.heating], to: 'sit' }],
    sit: [
      { text: msg('You have a lovely smile.'), says: [VELVET.update], to: 'sit', visit: true },
      { text: msg('The sign says real girls.'), says: [SATIN.brand], to: 'sit', visit: true },
      { text: msg('What does it cost?'), says: [VELVET.price], to: 'price' },
    ],
    price: [
      { text: msg('Is that a cable in your back?'), says: [SATIN.cable], to: 'price', visit: true },
      { text: msg('All right. 400 ☉.'), says: [VELVET.thisWay], to: 'rate', happens: 'night', when: (campaign) => campaign.coins >= WARM_HOUR, keeps: (campaign) => (pays(WARM_HOUR)(campaign), choose('warmHands')(campaign)) },
      { text: msg('400 ☉? For a toaster?'), says: [SATIN.heard, VELVET.consulted], to: 'out', when: (campaign) => campaign.coins >= WARM_HOUR, keeps: pays(40) },
      { text: msg('I don’t have 400 ☉.'), says: [VELVET.free], to: 'out', when: (campaign) => campaign.coins < WARM_HOUR },
    ],
    rate: [
      { text: msg('Five stars. Where are my boots?'), says: [SATIN.nobody], to: 'out' },
      { text: msg('That was crap.'), says: [VELVET.feedback], to: 'out' },
    ],
    out: [
      { text: msg('Warm hands. Real girls. Two lies on one sign, and I pay for it.'), says: [SATIN.bye], to: 'over', when: paidForIt, thinks: msg('Never again. Really.') },
      { text: msg('Warm hands. Real girls. Two lies on one sign.'), says: [SATIN.bye], to: 'over', when: (campaign) => !paidForIt(campaign), thinks: msg('I saved 360 ☉. And I’m sitting alone in my cockpit again.') },
    ],
  },
};
/** Home again, and Hedda is still up: whatever he did there, it left him colder than he went. */
const oil: Script<'smell' | 'sit'> = {
  start: 'smell',
  brings: fills('tenderness', -0.3),
  opening: [HEDDA.chainOil],
  morning: [],
  lines: {
    smell: [
      { text: msg('I fixed something.'), says: [HEDDA.wrench, HEDDA.coffee], to: 'sit' },
      { text: msg('Don’t ask.'), says: [HEDDA.notAsking, HEDDA.coffee], to: 'sit' },
    ],
    sit: [{ text: msg('Thanks, Hedda.'), says: [HEDDA.washHands], to: 'over' }],
  },
};

/**
 * "Table for Twelve" (docs/campaign/STORY.md): Abel's birthday, twelve places and one guest. He is
 * paid the same whether he goes at once or stays for the speech, and nobody holds it against him.
 */
const party: Script<'come' | 'sit' | 'cake' | 'gift' | 'price'> = {
  start: 'come',
  opening: [ABEL.welcome, ABEL.top],
  morning: [],
  lines: {
    come: [
      { text: msg('Happy birthday.'), says: [ABEL.age], to: 'sit' },
      { text: msg('Who else is coming?'), says: [ABEL.nobody], to: 'sit' },
      { text: msg('I can’t stay.'), says: [ABEL.paid], to: 'over', thinks: msg('He had already paid me. And then those twelve plates.') },
    ],
    sit: [
      { text: msg('What did you do here?'), says: [ABEL.clerk], to: 'sit', visit: true },
      { text: msg('Who are the people in the pictures?'), says: [ABEL.guests], to: 'sit', visit: true },
      { text: msg('Is there a speech?'), says: [ABEL.speech, ABEL.friends, ABEL.noticed, ABEL.eat], to: 'cake', keeps: all(choose('stayedForCake'), fills('company'), fills('food'), feelsGood) },
    ],
    cake: [
      { text: msg('That was a good speech.'), says: [ABEL.practise, ABEL.gift], to: 'gift' },
      { text: msg('I would notice.'), says: [ABEL.kind, ABEL.gift], to: 'gift' },
    ],
    gift: [{ text: msg('A number?'), says: [ABEL.berth, ABEL.price], to: 'price' }],
    price: [
      { text: msg('The same as today.'), says: [ABEL.saving], to: 'over', thinks: msg('Berth twelve. The first parking space I ever owned.') },
      { text: msg('Nothing.'), says: [ABEL.nothing], to: 'over', thinks: msg('Berth twelve. The first parking space I ever owned.') },
      { text: msg('I can’t promise I’ll be here.'), says: [ABEL.anyway], to: 'over', thinks: msg('Berth twelve. The first parking space I ever owned.') },
    ],
  },
};

/**
 * "Automatic Renewal" (docs/campaign/STORY.md): the clone of the day waits for a Host who died three
 * years ago, and the company's contract line has an answer for everything. Cancelling stops the
 * printer; what becomes of him is up to the Host: to go, or to show him first what he was made for.
 */
const renewal: Script<'come' | 'sit' | 'phone' | 'died' | 'cancel' | 'after' | 'him' | 'fly'> = {
  start: 'come',
  opening: [FRESH.morning],
  morning: [],
  lines: {
    come: [
      { text: msg('Who?'), says: [FRESH.host], to: 'sit' },
      { text: msg('No. I’m only here to ask a few questions.'), says: [FRESH.firstDay], to: 'sit' },
    ],
    sit: [
      { text: msg('How long have you been waiting?'), says: [FRESH.since], to: 'sit', visit: true },
      { text: msg('What are the marks on the wall?'), says: [FRESH.marks], to: 'sit', visit: true, thinks: msg('More than a thousand. One for every morning.') },
      { text: msg('Call BodyPress.'), says: [HOTLINE.hello], to: 'phone' },
    ],
    phone: [{ text: msg('I want to cancel a contract.'), says: [HOTLINE.why], to: 'died' }],
    died: [{ text: msg('He died. Three years ago.'), says: [HOTLINE.sorry], to: 'cancel' }],
    cancel: [{ text: msg('Cancel it.'), says: [HOTLINE.cancelled], to: 'after' }],
    after: [{ text: msg('And what happens to him?'), says: [HOTLINE.else, FRESH.him], to: 'him' }],
    him: [
      { text: msg('No. Do you want to see how your ship flies?'), says: [FRESH.cantFly], to: 'fly' },
      { text: msg('No. I have to go.'), says: [FRESH.ready], to: 'over' },
    ],
    fly: [{ text: msg('You only have to sit.'), says: [FRESH.sit], to: 'over', keeps: all(choose('flewHim'), feelsGood) }],
  },
};
/** The same day, a quarter to six: his one question, and whether he comes along. */
const firstQuestion: Script<'ask' | 'six' | 'take'> = {
  start: 'ask',
  opening: [FRESH.question],
  morning: [],
  lines: {
    ask: [
      { text: msg('Whatever they like.'), says: [FRESH.like, CAMPAIGN.quarterToSix], to: 'six' },
      { text: msg('I don’t know either.'), says: [FRESH.both, CAMPAIGN.quarterToSix], to: 'six' },
      { text: msg('Wait, mostly.'), says: [FRESH.waiting, CAMPAIGN.quarterToSix], to: 'six' },
    ],
    six: [
      { text: msg('I know people who would take you in.'), says: [FRESH.findMe], to: 'take' },
      { text: msg('I have to go now.'), says: [FRESH.goodDay], to: 'over', thinks: msg('He was making his mark on the wall before I had closed the door.') },
    ],
    take: [
      { text: msg('He won’t call any more.'), says: [FRESH.noon], to: 'over', keeps: all(choose('tookHim'), feelsGood), thinks: msg('He left the marks on the wall. He said he hadn’t finished counting yet.') },
      { text: msg('I’ll leave him a note.'), says: [FRESH.note], to: 'over', keeps: all(choose('tookHim'), feelsGood), thinks: msg('He left the marks on the wall. He said he hadn’t finished counting yet.') },
    ],
  },
};

/**
 * The President on his dais wants applause, the one need in the game nobody can meet: every clap is
 * too little, and the only way out is to stop. He has forgotten the Host by the next guest, so
 * nothing of it is kept.
 */
const applause: Script<'asked' | 'louder' | 'longer' | 'forever'> = {
  start: 'asked',
  opening: [PRESIDENT.wellGoOn],
  morning: [],
  lines: {
    asked: [
      { text: msg('Clap.'), says: [PRESIDENT.thatWasIt], to: 'louder' },
      { text: msg('Keep your hands down.'), says: [PRESIDENT.noHands], to: 'over' },
    ],
    louder: [
      { text: msg('Clap louder.'), says: [PRESIDENT.louder], to: 'longer' },
      { text: msg('Stop clapping.'), says: [PRESIDENT.stopped], to: 'over' },
    ],
    longer: [
      { text: msg('Clap even louder.'), says: [PRESIDENT.dontStop], to: 'forever' },
      { text: msg('Stop clapping.'), says: [PRESIDENT.stopped], to: 'over' },
    ],
    // whoever only presses on gets out here; whoever wants to clap may do so for as long as he likes
    forever: [
      { text: msg('Stop clapping.'), says: [PRESIDENT.stopped], to: 'over', thinks: msg('My hands hurt. And he has forgotten me already.') },
      { text: msg('Keep clapping.'), says: [PRESIDENT.louder], to: 'forever' },
      { text: msg('Clap like the others.'), says: [PRESIDENT.dontStop], to: 'forever' },
    ],
  },
};

const SCRIPTS = { quill, galley, evening, cellar, yelka, wren, supper, soup, app, date, afterwards, double, hands, oil, party, renewal, firstQuestion, applause, ...RETORTS } as const;
export type TalkId = keyof typeof SCRIPTS;
/** What a drill opens for the Host to answer or to touch: a talk, or his own cabin (see campaign/cabin). */
export type VisitId = TalkId | 'cabin';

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
    if (this.script.brings) ports.keep(this.script.brings);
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
    const { opening } = this.script;
    return typeof opening === 'function' ? opening(this.ports.campaign) : opening;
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
