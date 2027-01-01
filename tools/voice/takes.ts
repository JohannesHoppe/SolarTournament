/**
 * The campaign's people as they are recorded: a voice of each one's own, designed from a
 * description of who they are (Qwen3-TTS), its audition chosen by the maintainer's ear, and every line
 * spoken in it. The takes of a speaker in a language are one store (an index and its audio, as the
 * clones' are, see nicole.ts), kept as assets of a release of their own and cut into the language's
 * sprite; the game plays them as they are (see Voice.recorded in src/music/band.ts). A line
 * without a take (new, not recorded yet) is spoken as the clone or Kokoro speaks it.
 */
import { createHash } from 'node:crypto';
import type { Locale } from '../../src/i18n/i18n.ts';
import type { Speaker } from './nicole.ts';

/** The release the takes are kept in. */
export const TAKES_TAG = 'voice-takes';

/** What the voices are designed and spoken with (Apache 2.0). */
export const DESIGNER = 'https://github.com/QwenLM/Qwen3-TTS';

/** Who is recorded, and in which languages. */
export const TAKES: Partial<Record<Speaker, readonly Locale[]>> = {
  rask: ['de'],
};
export const isRecorded = (speaker: Speaker, locale: Locale) => TAKES[speaker]?.includes(locale) ?? false;

/** The store of a speaker's takes in a language: its index `<name>.json`, its audio under its fingerprint (see audioName in nicole.ts). */
export const takesName = (speaker: Speaker, locale: Locale) => `take-${speaker}-${locale}`;

/** A take's name in its store: the line as it is spoken. */
export const takeKey = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);
