import type { Cast } from '../music/lines';

/**
 * How the people in a scene in person move (see view/stage): each stands, listens and talks in a
 * motion of Rocketbox's, the motions every figure shares (`public/assets/people/moves.glb`, by
 * tools/people/rocketbox.py); whoever speaks talks with their hands, the others listen to them,
 * and nobody stands still when no one speaks. The jaw moves with the speech and the eyes blink,
 * which no motion does.
 */

/** What a person is doing in a scene: standing about, listening to someone, or talking. */
export type Role = 'idle' | 'listen' | 'talk';

/** The motions a person stands, listens and talks in, as Rocketbox names them (a woman's f_, a man's m_). */
export type Motions = Readonly<Record<Role, string>>;

/** Each person met in the flesh: how they stand, listen and talk (Rask genial, Crisp excited, the President cool, Quill self-assured, Spare sad). */
export const MOTIONS: Readonly<Partial<Record<Cast, Motions>>> = {
  rask: { idle: 'm_idle_neutral_02', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_relaxed_01' },
  pim: { idle: 'f_idle_neutral_02', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_excited_01' },
  hedda: { idle: 'f_idle_neutral_01', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_cool' },
  quill: { idle: 'f_idle_neutral_01', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_self-assured_01' },
  spare: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_sad_01' },
  crisp: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_excited_01' },
  president: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_cool' },
  kesh: { idle: 'f_idle_neutral_02', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_relaxed_01' },
};

/** What a person in the room does while `talking` speaks (one of the people, or nobody). */
export function roleOf(who: Cast, talking: Cast | null): Role {
  if (talking === who) return 'talk';
  return talking ? 'listen' : 'idle';
}

/** How long one motion eases into the next (s). */
export const BLEND = 0.6;

/** How far the jaw drops on an open syllable (rad, about 9°), and how fast it follows (per second). */
export const JAW_OPEN = 0.16;
const JAW_RATE = 16;
/** A syllable's length (s): from a quick one to a drawn-out one. */
const SYLLABLE = [0.08, 0.24] as const;

/** A speaking mouth: syllables of random length and openness, now and then a closed pause, eased; shut when silent. */
export class Mouth {
  private open = 0;
  private target = 0;
  private left = 0;

  /** The jaw's opening after `dt` s (0 shut, 1 wide), while the person speaks or not. */
  step(dt: number, speaking: boolean, random: () => number): number {
    this.left -= dt;
    if (!speaking) this.target = 0;
    else if (this.left <= 0) {
      this.left = SYLLABLE[0] + (SYLLABLE[1] - SYLLABLE[0]) * random();
      // one syllable in six a closed consonant
      this.target = random() < 1 / 6 ? 0 : 0.25 + 0.75 * random();
    }
    this.open += (this.target - this.open) * Math.min(1, dt * JAW_RATE);
    return this.open;
  }
}

/** How far the upper lids turn down to close (rad, about 23°). */
export const LID_CLOSE = 0.4;
/** The time between blinks (s), and a blink's length (s). */
const BLINK_GAP = [2, 6] as const;
const BLINK_LENGTH = 0.16;

/** Eyes that blink every few seconds, each blink closing and opening again over a sixth of a second. */
export class Blink {
  private next: number;
  private at = 0;

  constructor(random: () => number) {
    this.next = BLINK_GAP[0] + (BLINK_GAP[1] - BLINK_GAP[0]) * random();
  }

  /** How far the lids are closed after `dt` s (0 open, 1 shut). */
  step(dt: number, random: () => number): number {
    this.at += dt;
    if (this.at < this.next) return 0;
    const into = this.at - this.next;
    if (into >= BLINK_LENGTH) {
      this.at = 0;
      this.next = BLINK_GAP[0] + (BLINK_GAP[1] - BLINK_GAP[0]) * random();
      return 0;
    }
    return 1 - Math.abs(2 * into / BLINK_LENGTH - 1);
  }
}
