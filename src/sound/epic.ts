import { START_AT } from '../game/opening';

/**
 * The recorded sounds of the big moments (a round's start, a fight's blows, a nova): one file of
 * finished mixes and an index of where each lies, made by tools/sounds. A build without the
 * recordings has neither, and the game is silent in those places.
 */
export interface Epic {
  buffer: AudioBuffer;
  /** Where each mix lies in the buffer (s) and how long it is (s). */
  cues: Record<string, readonly [start: number, length: number]>;
}

const FOLDER = 'assets/sounds/epic/';

export async function loadEpic(context: BaseAudioContext, get: typeof fetch = fetch): Promise<Epic | null> {
  try {
    const base = import.meta.env.BASE_URL + FOLDER;
    // the index is asked for anew, the mixes under its fingerprint of them, so a kept older file never plays a newer index's cuts
    const index = await get(base + 'epic.json', { cache: 'no-cache' });
    // a server without the file answers with an error or with a page
    if (!index.ok || !index.headers.get('content-type')?.includes('json')) return null;
    const { version, cues } = (await index.json()) as { version: string; cues: Epic['cues'] };
    const audio = await get(`${base}epic.mp3?v=${version}`);
    if (!audio.ok) return null;
    return { buffer: await context.decodeAudioData(await audio.arrayBuffer()), cues };
  } catch (error) {
    console.warn('The big moments go without their sounds', error);
    return null;
  }
}

/** The mix of a round's start plays along the round's own clock, its hit at START_AT: this far off (s) it is set right. */
export const SHOW_DRIFT = 0.1;
/** Past the hit it rings out by itself; whoever comes this late (s after it) does not hear it any more. */
export const SHOW_LATE = 0.2;

/** The show's light and drift are followed until so long (s) after the hit; its sound rings on by itself. */
export const START_RING = 1;

/** The breath of silence before the hit (s of the round), as the mix has it: the radio holds its breath with it. */
export const START_SILENCE: readonly [number, number] = [START_AT - 0.45, START_AT - 0.01];

/** Over the countdown's pull and the hit the radio stands back at this share, from so many seconds of the round until so many. */
export const START_BACK = { share: 0.25, from: START_AT - 3, until: START_AT + 0.9 };

/** How far the radio stands back behind each blow (share of its level) and for how long (s): the harder the blow, the farther. */
export const RADIO_BACK: Record<string, readonly [share: number, seconds: number]> = {
  launch: [0.6, 0.35],
  hit: [0.55, 0.3],
  hitDirt: [0.45, 0.4],
  hitHard: [0.3, 0.8],
  shove: [0.6, 0.4],
  kill: [0.35, 0.9],
  novaCharge: [0.5, 1.2],
  nova: [0.12, 2.6],
};

/** What to do with the start's mix at `t` seconds into the round, when it plays at `playing` seconds of itself (null: not at all). */
export function followStart(t: number, playing: number | null): 'play' | 'keep' {
  if (t < 0 || t > START_AT + SHOW_LATE) return 'keep';
  return playing === null || Math.abs(playing - t) > SHOW_DRIFT ? 'play' : 'keep';
}

/** The light over the countdown goes down to this share, and in the silence to this. */
const PULL_DARK = 0.35;
const SILENT_DARK = 0.03;
/** At the hit all the light comes on at once, this much of it, and settles within so many seconds. */
const HIT_LIGHT = 2.2;
const HIT_SETTLE = 0.7;
/** The light goes down over the last so many seconds before the silence. */
const PULL_SECONDS = 2.4;

/** How brightly the world is lit at `t` seconds into a round (1: as ever): down with the pull, black in the silence, everything on at the hit. One flash, left out where motion is to be reduced. */
export function startLight(t: number): number {
  const [silent] = START_SILENCE;
  if (t < silent - PULL_SECONDS || t > START_AT + HIT_SETTLE) return 1;
  if (t < silent) return 1 - (1 - PULL_DARK) * ((t - silent + PULL_SECONDS) / PULL_SECONDS);
  if (t < START_AT) return SILENT_DARK;
  const left = 1 - (t - START_AT) / HIT_SETTLE;
  return 1 + (HIT_LIGHT - 1) * left * left;
}
