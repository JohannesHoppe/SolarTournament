import { msg } from '../i18n/i18n';
import type { Campaign, MissionId } from './campaign';

/**
 * The Host's good memories (docs/campaign/STORY.md, "The wall of photographs"): one for every good
 * deed that lights the good feeling (see campaign/wants), each an instant photograph, so every one
 * of them is seen, counted and kept. A memory is read off what the campaign keeps anyway (a need
 * met, a choice, a job done), never kept itself. The moment it is won its photograph stands large
 * on the screen (view/memories); the star map shows all there are, the missing ones as empty
 * frames with a hint once the Host knows who it is about. Each makes his needs fall a little slower
 * for good, and with all of them the good feeling stays. None can be missed: what an errand offers
 * can be flown again while its photograph is missing (see boardrows, doneJobs).
 */
export const MEMORY_IDS = ['kesh', 'cake', 'pim', 'hedda', 'jack', 'rask', 'crisp', 'quill', 'tally', 'ma', 'spare', 'flight', 'home', 'vey', 'perihelion'] as const;
export type MemoryId = (typeof MEMORY_IDS)[number];

/** By how much each memory slows the fall of every need (a share of it). */
export const MEMORY_WARMTH = 0.02;

type Kept = Pick<Campaign, 'needs' | 'choices' | 'done'>;

export interface Memory {
  /** Written under the photograph. */
  name: string;
  /** What the Host remembers of it. */
  memory: string;
  /** Where the missing one is to be had. */
  hint: string;
  /** The job from which on the hint is shown: before it, nobody is named the Host has not met. */
  from: MissionId;
  /** The errand it is won in, flown again while it is missing. */
  errand?: MissionId;
  won(kept: Kept): boolean;
}

const met = (who: Campaign['needs']['met'][number]) => (kept: Kept) => kept.needs.met.includes(who);
const chose = (choice: Campaign['choices'][number]) => (kept: Kept) => kept.choices.includes(choice);

export const MEMORIES: Record<MemoryId, Memory> = {
  kesh: { name: msg('Room to Dance'), memory: msg('She wanted a bigger cave. Now she has one, and I have sore feet.'), hint: msg('Kesh dreams of more room. Ask her about it at the bar.'), from: 'occator', won: met('kesh') },
  cake: { name: msg('Berth Twelve'), memory: msg('Twelve plates, two people. I stayed anyway.'), hint: msg('An old dock clerk over Phobos has a birthday. Go there, and stay for the speech.'), from: 'grooveShoot', errand: 'tableForTwelve', won: chose('stayedForCake') },
  pim: { name: msg('Exactly There'), memory: msg('Her name is welded into the keel now. Nobody gets that off.'), hint: msg('Pim tags everything. Ask her why, in the galley.'), from: 'pilotEpisode', won: met('pim') },
  hedda: { name: msg('Off Duty'), memory: msg('For one evening she wasn’t the captain. She used to dance.'), hint: msg('When was Hedda last off duty? Ask her in the galley.'), from: 'swingShift', won: met('hedda') },
  jack: { name: msg('Anselm'), memory: msg('That was his name. It is on his harpoon now.'), hint: msg('Hollow Jack must have had another name once. Ask Hedda.'), from: 'harpoon', won: met('jack') },
  rask: { name: msg('Just Calling'), memory: msg('I asked the old crook how he was. He had no price for that.'), hint: msg('Call Rask from the galley, and want nothing from him.'), from: 'debtDay', won: met('rask') },
  crisp: { name: msg('Wet Battery'), memory: msg('I told him what his cola tastes like. He thanked me.'), hint: msg('Somebody has to tell Crisp the truth about his cola. Call him from the galley.'), from: 'swingShift', won: met('crisp') },
  quill: { name: msg('The First of Nine'), memory: msg('Nine bodies, and nobody had ever asked which one was her.'), hint: msg('The Commissioner has nine bodies. Ask her which one was her: The Ridge can be flown again.'), from: 'theRidge', won: met('quill') },
  tally: { name: msg('One Coin'), memory: msg('Nineteen years she looked for one missing coin. I had one in my pocket.'), hint: msg('What did Ma Tally ever want? Ask Hedda.'), from: 'lastTallymen', won: met('tally') },
  ma: { name: msg('Good Night, Ma'), memory: msg('There is light in her window, and soup on the stove.'), hint: msg('An old woman at Occator is asking for a pilot.'), from: 'theRidge', won: (kept) => kept.done.includes('goodNightMa') },
  spare: { name: msg('His Own Tune'), memory: msg('He whistles. I never could. That one is all his.'), hint: msg('What has Spare got that is only his? Call him from the galley.'), from: 'theSweep', won: met('spare') },
  flight: { name: msg('Once Round'), memory: msg('His ship stood there for three years. Today he sat in it for the first time.'), hint: msg('At the print point over Miranda a clone waits who has never flown. Show him.'), from: 'theSweep', errand: 'automaticRenewal', won: chose('flewHim') },
  home: { name: msg('No More Marks'), memory: msg('He has people now. He can stop scratching mornings into the wall.'), hint: msg('The clone at the print point needs a place to go. Fly with him first, then take him along.'), from: 'theSweep', errand: 'automaticRenewal', won: chose('tookHim') },
  vey: { name: msg('The Constance'), memory: msg('She leaked, and he was happy on her. Now two of us know.'), hint: msg('The old admiral has a story about his first ship. Call him, and stay on the line.'), from: 'theMemorial', won: met('vey') },
  perihelion: { name: msg('Get Up Anyway'), memory: msg('He was scared of it for eleven years, and nobody ever asked him.'), hint: msg('Perihelion has died for the first time. Call him from the galley, and do not cheer.'), from: 'firstDeath', won: met('perihelion') },
};

/** The memories won, in the wall's order. */
export const memoriesOf = (kept: Kept): MemoryId[] => MEMORY_IDS.filter((id) => MEMORIES[id].won(kept));
/** Whether the Host knows by now who a memory is about. */
export const hinted = (id: MemoryId, kept: Kept) => kept.done.includes(MEMORIES[id].from);
/** Whether every photograph is on the wall. */
export const wallFull = (kept: Kept) => memoriesOf(kept).length === MEMORY_IDS.length;
/** The share of a need's fall left with the memories won. */
export const warmthOf = (kept: Kept) => 1 - MEMORY_WARMTH * memoriesOf(kept).length;
/** Whether an errand done still holds a memory: it can be flown again. */
export const owesMemory = (errand: MissionId, kept: Kept) => MEMORY_IDS.some((id) => MEMORIES[id].errand === errand && !MEMORIES[id].won(kept));
