import { msg } from '../i18n/i18n';
import type { ArenaId } from '../world/arenas';
import { AGAIN_SHARE, type Campaign, goldOf, hasMedal, MEDAL_SHARE, type Mission, MISSIONS, nextMission, PROLOGUE, rankProgress, ratingsOf, sideJobAt } from './campaign';
import { owesMemory } from './memories';

/**
 * The star map's figures as data (see view/board): where the story's next job is flown and in
 * which chapter, what a job pays and earns, its gold time and its stars. Where they stand on the star
 * map is campaign/starmap's; the words around them are the board's own.
 */

/**
 * The chapters of the story by the place their jobs are flown at (docs/campaign/STORY.md, "Acts
 * and chapters"): the Boneyard's jobs are chapter 1 (the prologue, Cold Boot, is 0, see
 * chapterOf), the Solar Wall is part of Occator's chapter 3, the Derelict of Triton's 14, and Haumea
 * and Eris, Lantern and Granary share theirs.
 */
export const CHAPTERS: Partial<Record<ArenaId, number>> = {
  boneyard: 1,
  rheasilvia: 2,
  occator: 3,
  wall: 3,
  phobos: 4,
  callisto: 5,
  europa: 6,
  io: 7,
  ganymede: 8,
  titan: 9,
  enceladus: 10,
  iapetus: 11,
  rings: 12,
  miranda: 13,
  triton: 14,
  derelict: 14,
  pluto: 15,
  haumea: 16,
  eris: 16,
  lantern: 17,
  granary: 17,
  hole: 18,
  ballroom: 19,
};

/**
 * Where a job is flown with the drill reached at `step`: that drill's place, else the first drill's
 * that names one (a scene or a line flown where the job's place is); a side job at the place it
 * names, a trial in the arena of its round.
 */
export function placeOf(mission: Mission, step = 0): ArenaId | null {
  const side = sideJobAt(mission);
  if (side) return side;
  const reached = mission.drills[Math.min(step, mission.drills.length - 1)]?.arena;
  return reached ?? mission.drills.find((drill) => drill.arena)?.arena ?? mission.trial?.arena ?? null;
}

/** The story's jobs in their order: neither side jobs, nor the Pit, nor a flight with no end of its own. */
const STORY = MISSIONS.filter((mission) => !mission.side && !mission.pit && !mission.open);

/** A place's chapter (see CHAPTERS), or null for a place outside the story. */
const placeChapter = (mission: Mission): number | null => {
  const place = placeOf(mission);
  return place ? (CHAPTERS[place] ?? null) : null;
};

/**
 * The chapter a job belongs to: the prologue's 0; a story job's the furthest its place or any
 * story job before it has reached, so a job flown back at an earlier place (the Games' first
 * round in the Rings) stays in the chapter the story is in; any other job its place's; null for
 * a place outside the story.
 */
export function chapterOf(mission: Mission): number | null {
  if (mission.id === PROLOGUE) return 0;
  const at = STORY.indexOf(mission);
  if (at < 0) return placeChapter(mission);
  let furthest: number | null = null;
  for (const job of STORY.slice(0, at + 1)) {
    const chapter = placeChapter(job);
    if (chapter !== null && job.id !== PROLOGUE) furthest = Math.max(furthest ?? 0, chapter);
  }
  return furthest;
}

/** A star of a job on the board: won, still open to win, or none to win at all. */
export type JobStar = 'won' | 'open' | null;
/** The stars' names, as the board and the payday card write them. */
export const STAR_NAMES = { medal: msg('Medal'), gold: msg('Gold time'), master: msg('Master') } as const;

/** How far the ratings are from their rank to the next (0 to 1), full past the last rank: the rank's bar. */
export function rankShare(ratings: number): number {
  const { from, next } = rankProgress(ratings);
  return next ? (ratings - from) / (next.from - from) : 1;
}

/** The three stars of a job (the medal for a clean run, the gold time, the master's run), as the campaign holds them. */
export function starsOf(mission: Mission, campaign: Campaign): { medal: JobStar; gold: JobStar; master: JobStar } {
  const star = (has: boolean, won: readonly string[]): JobStar => (!has ? null : won.includes(mission.id) ? 'won' : 'open');
  return { medal: star(hasMedal(mission), campaign.medals), gold: star(goldOf(mission) !== null, campaign.golds), master: star(hasMedal(mission), campaign.masters) };
}

/** What a medal, a gold time or a master's run pays on a job (☉): MEDAL_SHARE of its pay. */
export const bonusOf = (mission: Mission) => Math.round(mission.pay * MEDAL_SHARE);

/** What happened last and why the story goes on, in a line or two for each chapter, on the card of its next job: told to the Host, and never more than he knows by then. */
export const SO_FAR: Readonly<Record<number, string>> = {
  0: msg('You woke up in Rask’s cellar with a debt and without a name. The wreck in rack 7731 is how you pay it off.'),
  1: msg('The wreck flies. Now it has to earn, and Rask takes his cut of everything.'),
  2: msg('Captain Kroll has taken you aboard. Out here there is better work than Rask’s, and he still wants his money.'),
  3: msg('The miners on Vesta kept their rig. And an old recording in the rock had Nicole’s voice. She can’t remember making it.'),
  4: msg('Forty people made it over the wall. And your wreck was once a scout of the world ship.'),
  5: msg('Somebody has bought your debt and won’t say who they are. They want no money. They only want you to get famous.'),
  6: msg('People know your face from the show now. That brings better jobs, and people who shoot at it.'),
  7: msg('The voice in the old signals has a name: Nicole Aster. The Nicole aboard is her copy.'),
  8: msg('At Io the link to your clone broke off. We found his ship. We didn’t find him.'),
  9: msg('Hollow Jack is dead, and a cola pays your bills. In return it wants to see you race.'),
  10: msg('You won Crisp’s Circuit. Now he wants you beside his yacht, where the cameras are.'),
  11: msg('The grey pilot is your lost clone. He calls himself Spare, and he flies exactly like you.'),
  12: msg('The Commissioner has put you on the fast track. Four trials, and the Games are within reach.'),
  13: msg('You passed the trials. Before the last one, Spare wants to show you who he lives with.'),
  14: msg('The Loose still have their hideout, because you guarded the door. The Navy will remember that.'),
  15: msg('The world ship was no accident. The Navy shot it down on orders, and you carry its log.'),
  16: msg('Nobody gets this far out without fuel from the depots. And somebody has been helping you all along. Nobody does that for free.'),
  17: msg('It was the Ministry that bought your debt. It wants Nicole to show it the way.'),
  18: msg('You rode a comet out to the Ninth Planet. Nicole’s old course ends here.'),
  19: msg('You signed, and the Games have let you in. Now they want to see you smile.'),
};

/** The story's next job on the board's card: the job, its place and chapter, what it pays and earns, its gold time, and whether it is taken up where it was left. */
export interface StoryCard {
  mission: Mission;
  place: ArenaId | null;
  chapter: number | null;
  pay: number;
  ratings: number;
  gold: number | null;
  resumed: boolean;
}

/** The story's next job as the board's card shows it, or null once all that is built is flown. */
export function storyCard(campaign: Campaign): StoryCard | null {
  const mission = nextMission(campaign);
  if (!mission) return null;
  return { mission, place: placeOf(mission, campaign.step), chapter: chapterOf(mission), pay: mission.pay, ratings: mission.pay ? ratingsOf(mission, campaign) : 0, gold: goldOf(mission), resumed: campaign.step > 0 };
}

/**
 * What a job done pays when it is flown again (☉, before the yard's cut): its whole pay while it is
 * still owed (a fine took it), a side job's client's fee, else nothing but its stars.
 */
export function againPay(mission: Mission, campaign: Campaign): number {
  if (campaign.owed.includes(mission.id)) return mission.pay;
  return sideJobAt(mission) ? Math.round(mission.pay * AGAIN_SHARE) : 0;
}

/** The jobs done, in the story's order, to fly again; an errand is met once (see Mission.errand), or again while a photograph for the Host's wall is still to be had there. */
export const doneJobs = (campaign: Campaign): Mission[] => MISSIONS.filter((mission) => campaign.done.includes(mission.id) && (!mission.errand || owesMemory(mission.id, campaign)));
