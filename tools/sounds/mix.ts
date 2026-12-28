/** Mixes one cue (see cues.ts) from its recorded sounds: stereo samples, interleaved, at RATE. */
import { pow } from '../../src/detmath.ts';
import type { Cue, Layer } from './cues.ts';

export const RATE = 48000;
/** A sound's loudest moment is where the mean of its power over this long (s) peaks. */
const PEAK_WINDOW = 0.01;
/** What is left before the loudest moment when everything before it is cut off (s): the blow's own edge. */
const CUT_LEAD = 0.012;
/** Every layer fades in at least this long and by default fades out this long (s), so no edge clicks. */
const FADE_IN = 0.002;
const FADE_OUT = 0.25;
/** The silence closes in this long (s). */
const SILENCE_FADE = 0.006;

const frames = (seconds: number) => Math.round(seconds * RATE);

/** The frame of the samples' loudest moment. */
export function peakFrame(samples: Float32Array): number {
  const count = samples.length / 2;
  const window = Math.min(count, frames(PEAK_WINDOW));
  const power = (i: number) => samples[2 * i] * samples[2 * i] + samples[2 * i + 1] * samples[2 * i + 1];
  let sum = 0;
  let best = -1;
  let at = 0;
  for (let i = 0; i < count; i++) {
    sum += power(i) - (i >= window ? power(i - window) : 0);
    if (sum > best) {
      best = sum;
      at = i;
    }
  }
  return Math.max(0, at - (window >> 1));
}

/** The samples played `rate` times as fast, linearly between them. */
function resampled(samples: Float32Array, rate: number): Float32Array {
  const last = samples.length / 2 - 1;
  const out = new Float32Array(2 * Math.max(1, Math.floor(last / rate)));
  for (let i = 0; i < out.length / 2; i++) {
    const place = i * rate;
    const from = Math.floor(place);
    const share = place - from;
    for (let c = 0; c < 2; c++) out[2 * i + c] = samples[2 * from + c] * (1 - share) + samples[2 * Math.min(last, from + 1) + c] * share;
  }
  return out;
}

function add(mix: Float32Array, layer: Layer, recorded: Float32Array) {
  let samples = layer.rate ? resampled(recorded, layer.rate) : recorded;
  let start = frames(layer.at);
  if (layer.from !== 'start') {
    const peak = peakFrame(samples);
    if (layer.from === 'cut') samples = samples.subarray(2 * Math.max(0, peak - frames(CUT_LEAD)));
    else start -= peak;
  }
  if (layer.length) samples = samples.subarray(0, 2 * frames(layer.length));
  // what would sound before the mix begins is cut off
  if (start < 0) samples = samples.subarray(-2 * start);
  start = Math.max(0, start);
  const count = Math.min(samples.length / 2, mix.length / 2 - start);
  const fadeIn = frames(layer.fadeIn ?? FADE_IN);
  const fadeOut = Math.min(count >> 2, frames(layer.fadeOut ?? FADE_OUT));
  const level = pow(10, layer.db / 20);
  const pan = layer.pan ?? 0;
  const sides = [level * Math.min(1, 1 - pan), level * Math.min(1, 1 + pan)];
  for (let i = 0; i < count; i++) {
    const edge = Math.min(1, i / fadeIn, (count - i) / fadeOut);
    for (let c = 0; c < 2; c++) mix[2 * (start + i) + c] += samples[2 * i + c] * edge * sides[c];
  }
}

export function mixCue(cue: Cue, sound: (name: string) => Float32Array): Float32Array {
  const mix = new Float32Array(2 * frames(cue.length));
  for (const layer of cue.layers) add(mix, layer, sound(layer.sound));
  if (cue.silence) {
    const [from, to] = cue.silence.map(frames);
    const fade = frames(SILENCE_FADE);
    for (let i = from - fade; i < to; i++) {
      const left = Math.max(0, (from - i) / fade);
      for (let c = 0; c < 2; c++) mix[2 * i + c] *= left;
    }
  }
  return mix;
}
