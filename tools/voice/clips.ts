/**
 * How one clip of a sprite is made: a word or a line, spoken by espeak-ng, by Kokoro (English, or
 * a language Kokoro has no voice of in the phonemes espeak spells it in), or cut from a store of
 * clones, each trimmed of its silence and, for a cast member the game plays slower than rendered,
 * quickened by ffmpeg (see quicken). A clip is described by its recipe, everything that decides
 * its samples but the code of this file, whose hash is part of every clip's key in the build
 * cache (see clipcache.ts): a change here renders every clip again.
 */
import { spawnSync } from 'node:child_process';

/** The sample rate of every clip and sprite (Hz). */
export const SAMPLE_RATE = 22050;

export type Espeak = { voice: string; rate: number; pitch: number; range: number };

/** Everything that decides a clip's samples, besides this file and the engines' versions (see clipcache.ts). */
export type Recipe =
  /** espeak-ng speaking `text` with `settings` */
  | { engine: 'espeak'; settings: Espeak; text: string }
  /** Kokoro's `voice` at `speed` reading `text`: as English, or in the phonemes espeak's voice `spelledIn` spells it in; then made `tempo` times as fast */
  | { engine: 'kokoro'; model: string; revision: string; voice: string; speed: number; spelledIn: string | null; text: string; tempo: number }
  /** the samples `at` (start, length) of a store of clones at `sampleRate`, its audio named by its fingerprint `audio`; then made `tempo` times as fast */
  | { engine: 'clone'; audio: string; sampleRate: number; at: readonly [number, number]; tempo: number };

interface Worker {
  set_voice(voice: string): void;
  set_rate(rate: number): void;
  set_pitch(pitch: number): void;
  set_range(range: number): void;
  synthesize(text: string, callback: (samples: Int16Array | null) => void): void;
  synthesize_ipa(text: string): { ipa: string } | string;
}
export type EspeakModule = { eSpeakNGWorker: new () => Worker };
type Spoken = { audio: Float32Array; sampling_rate: number };
export interface Kokoro {
  generate(text: string, options: { voice: never; speed: number }): Promise<Spoken>;
  generate_from_ids(ids: never, options: { voice: never; speed: number }): Promise<Spoken>;
  tokenizer: (text: string, options: object) => { input_ids: unknown };
}

/** What makes the clips: ffmpeg, espeak's module, Kokoro (loaded only once a clip needs it) and the samples of a store of clones by its fingerprint (null where it cannot be decoded). */
export interface Engines {
  ffmpeg: string;
  espeak: EspeakModule;
  kokoro(): Promise<Kokoro>;
  clone(audio: string): Float32Array | null;
}

/** A clip's samples by its recipe; null for a clone whose store cannot be decoded. */
export async function makeClip(recipe: Recipe, engines: Engines): Promise<Int16Array | null> {
  switch (recipe.engine) {
    case 'espeak':
      return spoken(engines.espeak, recipe.settings, recipe.text);
    case 'kokoro':
      return quicken(engines.ffmpeg, await kokoroSays(engines, recipe), recipe.tempo);
    case 'clone': {
      const samples = engines.clone(recipe.audio);
      if (!samples) return null;
      const [start, length] = recipe.at;
      return quicken(engines.ffmpeg, trim(toPcm(resample(samples.subarray(start, start + length), recipe.sampleRate, SAMPLE_RATE))), recipe.tempo);
    }
  }
}

/** espeak speaking a text, with a fresh worker per clip: espeak keeps state between calls, this keeps every clip reproducible. */
function spoken(module: EspeakModule, settings: Espeak, text: string): Int16Array {
  const worker = new module.eSpeakNGWorker();
  worker.set_voice(settings.voice);
  worker.set_rate(settings.rate);
  worker.set_pitch(settings.pitch);
  worker.set_range(settings.range);
  const parts: Int16Array[] = [];
  worker.synthesize(text, (samples) => {
    if (samples?.length) parts.push(Int16Array.from(samples));
  });
  return trim(concat(parts));
}

/** A line in a voice of Kokoro: English as Kokoro reads it, any other language in the phonemes espeak spells it in. */
async function kokoroSays(engines: Engines, recipe: Extract<Recipe, { engine: 'kokoro' }>): Promise<Int16Array> {
  const kokoro = await engines.kokoro();
  const options = { voice: recipe.voice as never, speed: recipe.speed };
  let audio: Spoken;
  if (recipe.spelledIn === null) audio = await kokoro.generate(recipe.text, options);
  else {
    const spelled = new engines.espeak.eSpeakNGWorker();
    spelled.set_voice(recipe.spelledIn);
    const ipa = spelled.synthesize_ipa(recipe.text);
    // espeak joins a word's phonemes with "_" and marks unstressed words with "-"
    const phonemes = (typeof ipa === 'string' ? ipa : ipa.ipa).replace(/[_-]/g, '').replace(/\s+/g, ' ').trim();
    const { input_ids } = kokoro.tokenizer(phonemes, { truncation: true });
    audio = await kokoro.generate_from_ids(input_ids as never, options);
  }
  return trim(toPcm(resample(audio.audio, audio.sampling_rate, SAMPLE_RATE)));
}

/**
 * A line made `tempo` times as fast without its pitch changing (ffmpeg's atempo): a cast member
 * the game plays slower than rendered, for a deeper voice, is rendered shorter by as much as it
 * should not drag (see src/sound/castvoices.ts).
 */
function quicken(ffmpeg: string, samples: Int16Array, tempo: number): Int16Array {
  if (tempo === 1) return samples;
  const pcm = ['-f', 's16le', '-ar', String(SAMPLE_RATE), '-ac', '1'];
  const done = spawnSync(ffmpeg, ['-v', 'error', ...pcm, '-i', 'pipe:0', '-filter:a', `atempo=${tempo}`, ...pcm, 'pipe:1'], { input: Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength), maxBuffer: 1 << 28 });
  if (done.status !== 0) throw new Error('ffmpeg failed: ' + done.stderr);
  // copied into a buffer of its own, aligned for 16-bit samples
  return new Int16Array(new Uint8Array(done.stdout).buffer, 0, done.stdout.byteLength >> 1);
}

/** Linear resampling, good enough for speech that ends up as a 24 kbps MP3. */
function resample(samples: Float32Array, from: number, to: number): Float32Array {
  const result = new Float32Array(Math.floor((samples.length * to) / from));
  for (let i = 0; i < result.length; i++) {
    const x = (i * from) / to;
    const j = Math.floor(x);
    const next = samples[Math.min(j + 1, samples.length - 1)];
    result[i] = samples[j] + (next - samples[j]) * (x - j);
  }
  return result;
}

/** Float samples to 16 bit, normalized to a peak of 90 %. */
function toPcm(samples: Float32Array): Int16Array {
  const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 1e-6);
  return Int16Array.from(samples, (s) => Math.round((s / peak) * 0.9 * 32767));
}

export function concat(parts: Int16Array[]): Int16Array {
  const result = new Int16Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

/** Cuts the silence before and after a word, so it starts exactly on its beat. */
function trim(samples: Int16Array): Int16Array {
  const threshold = 300;
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < threshold) start++;
  while (end > start && Math.abs(samples[end - 1]) < threshold) end--;
  return samples.slice(Math.max(0, start - 20), Math.min(samples.length, end + 200));
}
